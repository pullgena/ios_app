#!/usr/bin/env python3
"""Village v0.2 private account event-sync server, Python standard library."""
import os, json, sqlite3, hashlib, re, threading, mimetypes, socket, sys, webbrowser, secrets, time, string
from pathlib import Path
from datetime import datetime, timezone, timedelta
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlsplit, unquote
HERE=Path(__file__).resolve().parent
DEFAULT_WEB=HERE/"web" if (HERE/"web").is_dir() else HERE.parent/"소스코드"/"html"
ROOT=Path(os.environ.get("WEB_ROOT",str(DEFAULT_WEB))).resolve()
DB=Path(os.environ.get("VILLAGE_DB",str(Path(__file__).resolve().parent/"village.sqlite3")))
PORT=int(os.environ.get("PORT","8080"))
MAX_BODY=12*1024*1024
MAX_EVENTS=50000
SESSION_TTL=120
LOCK=threading.Lock()
PAIR_LOCK=threading.Lock()
PAIR_TTL=300
PAIR_CODES={}
PAIR_ATTEMPTS=[]
PAIR_CREATIONS=[]
PAIR_ALPHABET=string.ascii_lowercase+string.digits

def pair_request(action,ip,key,code=None):
    # Pairing codes are temporary invitations, never the long-term account key.
    now=time.monotonic()
    with PAIR_LOCK:
        for c,(k,expiry) in list(PAIR_CODES.items()):
            if expiry<=now:del PAIR_CODES[c]
        attempts=PAIR_CREATIONS if action=="create" else PAIR_ATTEMPTS
        attempts[:]=[(ts,addr) for ts,addr in attempts if now-ts<60]
        limit=10 if action=="create" else 8
        if len(attempts)>=120 or sum(addr==ip for _,addr in attempts)>=limit:
            return 429,{"error":"too many attempts"}
        attempts.append((now,ip))
        if action=="create":
            if not isinstance(key,str) or not 16<=len(key)<=256:return 401,{"error":"valid shared key required"}
            # Invalidate previous unredeemed invitations for this account.
            for c,(k,_) in list(PAIR_CODES.items()):
                if secrets.compare_digest(k.encode(),key.encode()):del PAIR_CODES[c]
            while True:
                c="".join(secrets.choice(PAIR_ALPHABET) for _ in range(5))
                if c not in PAIR_CODES and any(x.isdigit() for x in c) and any(x.isalpha() for x in c):break
            PAIR_CODES[c]=(key,now+PAIR_TTL)
            return 200,{"code":c,"expiresIn":PAIR_TTL}
        if not isinstance(code,str) or not re.fullmatch(r"[a-z0-9]{5}",code):
            return 400,{"error":"invalid code"}
        entry=PAIR_CODES.pop(code,None)
        if not entry:return 404,{"error":"invalid or expired code"}
        return 200,{"key":entry[0]}
def network_address(port):
    # UDP connect only asks the OS routing table for the preferred local IPv4.
    # No network packet is sent to the example destination.
    explicit=os.getenv("VILLAGE_PUBLIC_URL","").strip().rstrip("/")
    if explicit:
        u=urlsplit(explicit)
        if u.scheme in ("http","https") and u.hostname and not u.username and not u.password and not u.query and not u.fragment:
            return explicit
    try:
        with socket.socket(socket.AF_INET,socket.SOCK_DGRAM) as sock:
            sock.connect(("192.0.2.1",9))
            address=sock.getsockname()[0]
            if not address.startswith("127.") and address!="0.0.0.0":return f"http://{address}:{port}"
    except OSError:pass
    try:
        for address in socket.gethostbyname_ex(socket.gethostname())[2]:
            if not address.startswith("127.") and address!="0.0.0.0":return f"http://{address}:{port}"
    except OSError:pass
    return ""
def connection():
    db=sqlite3.connect(DB,timeout=15)
    db.execute("PRAGMA journal_mode=WAL")
    db.execute("CREATE TABLE IF NOT EXISTS events(account TEXT NOT NULL,id TEXT NOT NULL,at INTEGER NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(account,id))")
    db.execute("CREATE TABLE IF NOT EXISTS sessions(account TEXT PRIMARY KEY,token TEXT NOT NULL,expires REAL NOT NULL)")
    db.execute("CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires)")
    return db
def int_between(x,lo,hi): return type(x) is int and lo<=x<=hi
def valid(e):
    if not isinstance(e,dict) or set(e)!={"id","type","at","data"}: return False
    if not isinstance(e["id"],str) or not re.fullmatch(r"[A-Za-z0-9_-]{8,100}",e["id"]): return False
    if not int_between(e["at"],1,4102444800000) or not isinstance(e["data"],dict):return False
    d=e["data"]; t=e["type"]
    if t in ("start","reset"):return int_between(d.get("run"),1,100000)
    if t in ("add","cancel"):
        if "daily" in d and not int_between(d["daily"],1,2):return False
        return int_between(d.get("run"),1,100000) and isinstance(d.get("epoch"),str) and len(d["epoch"])<=100 and (t=="cancel" or int_between(d.get("target"),1,100000))
    if t=="buy":return (d.get("item")=="fishing" and type(d.get("level")) is int and d.get("level")==1) or (d.get("item") in ("cottage","flowers","lamp","bench","farm","shop","house","fountain","hall","castle") and int_between(d.get("level"),1,3))
    if t=="purchase":return d.get("item") in ("cottage","flowers","lamp","bench","farm","shop","house","fountain","hall","castle") and int_between(d.get("level"),1,3)
    if t in ("place","move","store","sell"):
        if not all(isinstance(d.get(k),str) and re.fullmatch(r"[A-Za-z0-9_-]{8,100}",d[k]) for k in ("object","rev")):return False
        if t in ("store","sell"):return True
        if not (int_between(d.get("x"),0,1600) and int_between(d.get("y"),0,736)):return False
        return "grid" not in d or (int_between(d["grid"],16,16) and d["x"]%16==8 and d["y"]%16==8)
    if t=="message":return d.get("key") in ("first","early","mid","long","epic","cancel","reset","sync") and int_between(d.get("index"),0,99)
    if t=="goal":return isinstance(d.get("value"),str) and len(d["value"])<=80
    return False
KST=timezone(timedelta(hours=9))
def day_key(at):
    return datetime.fromtimestamp(at/1000,KST).date().isoformat()

def daily_projection(events,now=None):
    """Canonical daily action state, calculated over the entire merged audit log.
    Historical pre-upgrade events retain their original counts. New actions are
    restricted account-wide, not per device or adventure. Duplicate candidates
    remain in the log to make offline merges deterministic, but have no effect.
    """
    active=None; runs=0; usage={}; strict=0; rejected=[]
    for e in sorted(events,key=lambda e:(e["at"],e["id"])):
        t=e["type"];d=e["data"];day=day_key(e["at"])
        if t in ("add","cancel") and d.get("daily") in (1,2):strict=max(strict,d["daily"])
        used=usage.get(day,{})
        if t in ("add","cancel") and ((strict==1 and t in used) or (strict==2 and (used.get("credit")==1 if t=="add" else used.get("credit")!=1 or not active or used.get("addRun")!=active["run"]))):
            rejected.append(e["id"]);continue
        if t=="start" and active is None and d.get("run")==runs+1:
            active={"run":d["run"],"days":0,"epoch":"start"+str(d["run"])}
        elif t=="reset" and active and d.get("run")==active["run"]:
            active=None;runs+=1
        elif t=="add" and active and d.get("run")==active["run"] and int_between(d.get("target"),1,100000) and active["days"]<100000:
            if (strict==1 and d.get("daily")==1) or (d.get("epoch")==active["epoch"] and d["target"]>active["days"]):
                active["days"]=active["days"]+1 if strict else d["target"]
                usage.setdefault(day,{}).update(add=e["id"],credit=1,addRun=active["run"])
        elif t=="cancel" and active and d.get("run")==active["run"] and active["days"]>0:
            if (strict==1 and d.get("daily")==1) or d.get("epoch")==active["epoch"]:
                active["days"]-=1;active["epoch"]=e["id"]
                usage.setdefault(day,{}).update(cancel=e["id"],credit=0)
    today=day_key(now if now is not None else time.time_ns()//1000000)
    return {"date":today,"added":"add" in usage.get(today,{}),"cancelled":"cancel" in usage.get(today,{}),
            "activeDays":active["days"] if active else None,"rejected":rejected}

class Handler(BaseHTTPRequestHandler):
    server_version="Village/0.3.6"
    def header(self,code,content_type,length,cache="no-store",extra=None):
        self.send_response(code);self.send_header("Content-Type",content_type);self.send_header("Content-Length",str(length));self.send_header("Cache-Control",cache)
        # Native and standalone HTML can connect; authorization is an explicit secret, no cookies.
        self.send_header("Access-Control-Allow-Origin","*");self.send_header("Access-Control-Allow-Headers","Authorization, Content-Type");self.send_header("Access-Control-Allow-Methods","GET, POST, OPTIONS");self.send_header("X-Content-Type-Options","nosniff");
        for name,value in (extra or {}).items():self.send_header(name,value)
        self.end_headers()
    def answer(self,code,body):
        raw=json.dumps(body,ensure_ascii=False,separators=(",",":")).encode();self.header(code,"application/json; charset=utf-8",len(raw));self.wfile.write(raw)
    def do_OPTIONS(self):self.header(204,"text/plain",0)
    def do_GET(self):
        path=unquote(urlsplit(self.path).path)
        if path=="/api/health":return self.answer(200,{"ok":True,"version":"0.3.6"})
        if path=="/api/connection":
            # Only loopback clients need to learn the host's LAN address. Remote
            # browsers already know their own server URL; do not disclose internal IPs.
            addr=network_address(self.server.server_port) if self.client_address[0].startswith("127.") else ""
            return self.answer(200,{"address":addr})
        if path=="/":path="/index.html"
        f=(ROOT/path.lstrip("/")).resolve()
        if not f.is_relative_to(ROOT) or not f.is_file():return self.answer(404,{"error":"not found"})
        typ=mimetypes.guess_type(f.name)[0] or "application/octet-stream"
        if f.suffix==".webmanifest":typ="application/manifest+json"
        if typ.startswith("text/") or f.suffix in (".js",".json",".webmanifest"):typ+="; charset=utf-8"
        data=f.read_bytes()
        if f.suffix==".mp3":
            total=len(data);rng=self.headers.get("Range","")
            if rng:
                m=re.fullmatch(r"bytes=(\d*)-(\d*)",rng)
                if not m or not any(m.groups()):
                    self.header(416,typ,0,extra={"Content-Range":f"bytes */{total}"});return
                a,b=m.groups();start=int(a) if a else max(0,total-int(b));end=min(total-1,int(b)) if a and b else total-1
                if start>=total or end<start:
                    self.header(416,typ,0,extra={"Content-Range":f"bytes */{total}"});return
                self.header(206,typ,end-start+1,"no-cache",{"Accept-Ranges":"bytes","Content-Range":f"bytes {start}-{end}/{total}"});self.wfile.write(data[start:end+1]);return
            self.header(200,typ,total,"no-cache",{"Accept-Ranges":"bytes"});self.wfile.write(data);return
        self.header(200,typ,len(data),"no-cache");self.wfile.write(data)
    def do_POST(self):
        path=urlsplit(self.path).path
        if path in ("/api/pair/create","/api/pair/redeem"):
            try:
                length=int(self.headers.get("Content-Length","0"))
                if not 0<length<=1024:return self.answer(413,{"error":"payload too large"})
                body=json.loads(self.rfile.read(length))
                if not isinstance(body,dict):raise ValueError()
            except (ValueError,UnicodeError):return self.answer(400,{"error":"invalid JSON"})
            auth=self.headers.get("Authorization","")
            key=auth[7:] if auth.startswith("Bearer ") else None
            status,data=pair_request(path.rsplit("/",1)[-1],self.client_address[0],key,body.get("code"))
            return self.answer(status,data)
        actions={"/api/session/open":"open","/api/session/heartbeat":"heartbeat","/api/session/close":"close","/api/sync":"save"}
        action=actions.get(path)
        if not action:return self.answer(404,{"error":"not found"})
        auth=self.headers.get("Authorization","")
        if not auth.startswith("Bearer ") or not 16<=len(auth[7:])<=256:return self.answer(401,{"error":"valid shared key required"})
        account=hashlib.sha256(auth[7:].encode()).hexdigest()
        try:
            length=int(self.headers.get("Content-Length","0"))
            if not 0<length<=(1024 if action=="heartbeat" else MAX_BODY):return self.answer(413,{"error":"payload too large"})
            body=json.loads(self.rfile.read(length));token=body.get("session")
            if not isinstance(token,str) or not re.fullmatch(r"[a-zA-Z0-9_-]{32,128}",token):return self.answer(426,{"error":"session required","code":"update_required"})
            events=body.get("events",[])
            if not isinstance(events,list) or len(events)>MAX_EVENTS or not all(valid(e) and len(json.dumps(e,ensure_ascii=False))<=1024 for e in events):return self.answer(400,{"error":"invalid events"})
            if action=="heartbeat" and events:return self.answer(400,{"error":"heartbeat cannot include events"})
        except (ValueError,AttributeError,TypeError,UnicodeError):return self.answer(400,{"error":"invalid JSON"})
        try:
            with LOCK, connection() as db:
                # Acquire a transactional database lock, including across server processes.
                db.execute("BEGIN IMMEDIATE")
                now=time.time()
                db.execute("DELETE FROM sessions WHERE expires<=?",(now,))
                row=db.execute("SELECT token,expires FROM sessions WHERE account=?",(account,)).fetchone()
                if row and not secrets.compare_digest(row[0],token):
                    db.rollback();return self.answer(409,{"error":"account in use","code":"account_in_use","retryAfter":max(1,int(row[1]-now)+1)})
                if action!="open" and not row:
                    db.rollback();return self.answer(409,{"error":"session expired","code":"session_expired"})
                for e in events:
                    payload=json.dumps(e,ensure_ascii=False,separators=(",",":"),sort_keys=True)
                    old=db.execute("SELECT payload FROM events WHERE account=? AND id=?",(account,e["id"])).fetchone()
                    if old and old[0]!=payload:
                        db.rollback();return self.answer(409,{"error":"event id collision","code":"event_collision"})
                    if not old:db.execute("INSERT INTO events VALUES(?,?,?,?)",(account,e["id"],e["at"],payload))
                if events and db.execute("SELECT COUNT(*) FROM events WHERE account=?",(account,)).fetchone()[0]>MAX_EVENTS:
                    db.rollback();return self.answer(413,{"error":"account event limit"})
                if action=="close":
                    db.execute("DELETE FROM sessions WHERE account=? AND token=?",(account,token))
                else:
                    db.execute("INSERT INTO sessions(account,token,expires) VALUES(?,?,?) ON CONFLICT(account) DO UPDATE SET token=excluded.token,expires=excluded.expires",(account,token,now+SESSION_TTL))
                # Only entry reads the whole log. Saves acknowledge just changed IDs;
                # heartbeat checks the lease without loading or projecting game records.
                result={"ok":True,"accepted":[e["id"] for e in events],"leaseSeconds":0 if action=="close" else SESSION_TTL}
                if action=="open":
                    rows=db.execute("SELECT payload FROM events WHERE account=? ORDER BY at,id",(account,)).fetchall()
                    result["events"]=[json.loads(x[0]) for x in rows]
                db.commit()
            return self.answer(200,result)
        except sqlite3.Error:return self.answer(500,{"error":"database failure"})
def advertise(port):
    """Optional Bonjour announcement for iOS LAN discovery. No account key is advertised."""
    try:
        from zeroconf import Zeroconf, ServiceInfo, IPVersion
        import uuid
        address=urlsplit(network_address(port)).hostname
        packed=socket.inet_aton(address) if address else b""
        if not packed or address.startswith("127."):raise ValueError("no LAN address")
        suffix=uuid.uuid4().hex[:8]
        name="Village-"+suffix
        info=ServiceInfo("_village._tcp.local.",name+"._village._tcp.local.",
                         addresses=[packed],port=port,server=name+".local.")
        zc=Zeroconf(ip_version=IPVersion.V4Only)
        try:zc.register_service(info)
        except Exception:
            zc.close();raise
        print("iOS LAN discovery ready (Bonjour).",flush=True)
        return zc,info
    except Exception:
        print("LAN auto-discovery unavailable; enter the displayed LAN address in iOS once.",flush=True)
        return None

if __name__=="__main__":
    DB.parent.mkdir(parents=True,exist_ok=True)
    with connection():pass
    server=ThreadingHTTPServer(("0.0.0.0",PORT),Handler)
    url=f"http://localhost:{server.server_port}"
    address=network_address(server.server_port)
    print(f"Village server: {url} | web={ROOT} | db={DB}",flush=True)
    if address:print(f"Phone / LAN: {address}",flush=True)
    print("Open the game > Server connect > Create connection code.",flush=True)
    desktop=sys.platform in ("win32","darwin") or bool(os.getenv("DISPLAY") or os.getenv("WAYLAND_DISPLAY"))
    if "--no-browser" not in sys.argv and ("--open-browser" in sys.argv or desktop):
        threading.Thread(target=lambda:webbrowser.open(url),daemon=True).start()
    announcement=advertise(server.server_port) if ("--discover" in sys.argv or (desktop and "--no-browser" not in sys.argv)) and "--no-discover" not in sys.argv else None
    try:server.serve_forever()
    finally:
        if announcement:
            zc,info=announcement
            zc.unregister_service(info);zc.close()
        server.server_close()
