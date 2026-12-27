import os, json, subprocess, tempfile, time, urllib.request, urllib.error, pathlib, re, importlib.util
root=pathlib.Path(__file__).resolve().parent.parent
with tempfile.TemporaryDirectory() as td:
 env=dict(os.environ,PORT="18765",VILLAGE_DB=td+"/test.db",VILLAGE_PUBLIC_URL="http://192.168.1.55:18765")
 p=subprocess.Popen(["python3",str(root/"서버"/"server.py")],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
 try:
  base="http://127.0.0.1:18765"
  
  for _ in range(30):
   try:
    urllib.request.urlopen(base+"/api/health");break
   except OSError:time.sleep(.1)
  assert json.load(urllib.request.urlopen(base+"/api/health"))["version"]=="0.3.4"
  assert json.load(urllib.request.urlopen(base+"/api/connection"))["address"]=="http://192.168.1.55:18765"
  def sync(key,events):
   req=urllib.request.Request(base+"/api/sync",data=json.dumps({"events":events}).encode(),headers={"Authorization":"Bearer "+key,"Content-Type":"application/json"})
   with urllib.request.urlopen(req) as r:return json.load(r)["events"]
  a={"id":"event-test-0001","at":100,"type":"start","data":{"run":1}}
  b={"id":"event-test-0002","at":101,"type":"add","data":{"run":1,"epoch":"start1","target":1}}
  key="test-account-private-123"
  assert len(sync(key,[a,b]))==2
  def pair(action,payload,key=None):
   heads={"Content-Type":"application/json"}
   if key:heads["Authorization"]="Bearer "+key
   req=urllib.request.Request(base+"/api/pair/"+action,data=json.dumps(payload).encode(),headers=heads)
   try:
    with urllib.request.urlopen(req) as r:return r.status,json.load(r)
   except urllib.error.HTTPError as e:return e.code,json.load(e)
  status,result=pair("create",{},key)
  assert status==200 and re.fullmatch(r"[a-z0-9]{5}",result["code"]) and result["expiresIn"]==300
  code=result["code"]
  assert any(c.isalpha() for c in code) and any(c.isdigit() for c in code)
  status,received=pair("redeem",{"code":code})
  assert status==200 and received["key"]==key and len(sync(received["key"],[]))==2
  assert pair("redeem",{"code":code})[0]==404
  assert pair("redeem",{"code":"A7k2m"})[0]==400
  assert pair("create",{})[0]==401
  for _ in range(5):assert pair("redeem",{"code":"zzzzz"})[0]==404
  assert pair("redeem",{"code":"zzzzz"})[0]==429
  buildkey="build-account-private-456"
  be=[{"id":"build-api-buy","at":100,"type":"purchase","data":{"item":"flowers","level":1}},
      {"id":"build-api-place","at":101,"type":"place","data":{"object":"build-api-buy","rev":"build-api-buy","x":248,"y":200,"grid":16}},
      {"id":"build-api-move","at":102,"type":"move","data":{"object":"build-api-buy","rev":"build-api-place","x":280,"y":200,"grid":16}},
      {"id":"build-api-store","at":103,"type":"store","data":{"object":"build-api-buy","rev":"build-api-move"}},
      {"id":"build-api-sell","at":104,"type":"sell","data":{"object":"build-api-buy","rev":"build-api-store"}}]
  assert len(sync(buildkey,be[:2]))==2 and len(sync(buildkey,be[2:]))==5 and len(sync(buildkey,[]))==5
  bad={"id":"build-api-invalid","at":105,"type":"place","data":{"object":"build-api-buy","rev":"build-api-buy","x":249,"y":200,"grid":16}}
  try:
   sync(buildkey,[bad]);raise AssertionError("unaligned grid event accepted")
  except urllib.error.HTTPError as ex:assert ex.code==400
  print("PASS: construction events sync across device batches")
  print("PASS: five-character pairing, real account sync, one-time redemption and rate limit")
  assert len(sync(key,[a,b]))==2
  assert len(sync(key,[]))==2
  assert len(sync("different-private-key-456",[]))==0
  # Independent device batches for one day, with different IDs.
  dkey="daily-account-private-123"
  now=int(time.time()*1000)
  st={"id":"daily-api-start","at":now-5000,"type":"start","data":{"run":1}}
  plus1={"id":"daily-api-add1","at":now-4000,"type":"add","data":{"run":1,"epoch":"start1","target":1,"daily":1}}
  plus2={"id":"daily-api-add2","at":now-3000,"type":"add","data":{"run":1,"epoch":"start1","target":2,"daily":1}}
  # Use a stable calendar day even when the CI clock is exactly midnight.
  for i,e in enumerate((st,plus1,plus2)):e["at"]=1798333200000+i
  sync(dkey,[st,plus1]);sync(dkey,[st,plus2])
  req=urllib.request.Request(base+"/api/sync",data=b'{"events":[]}',headers={"Authorization":"Bearer "+dkey,"Content-Type":"application/json"})
  with urllib.request.urlopen(req) as response:
   result=json.load(response)
   assert result["daily"]["activeDays"]==1 and "daily-api-add2" in result["daily"]["rejected"]
   assert len(result["events"])==3
  print("PASS: server merges competing devices without granting duplicate days")

  assert b"canvas" in urllib.request.urlopen(base+"/").read()
  assert urllib.request.urlopen(base+"/assets/cottage.png").status==200
  req=urllib.request.Request(base+"/assets/village-bgm.mp3",headers={"Range":"bytes=0-99"})
  with urllib.request.urlopen(req) as rr:
   assert rr.status==206 and len(rr.read())==100
  c={"id":"event-test-0003","at":102,"type":"buy","data":{"item":"fishing","level":1}}
  assert len(sync(key,[c]))==3
  p.terminate();p.wait()
  p=subprocess.Popen(["python3",str(root/"서버"/"server.py")],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
  for _ in range(30):
   try:
    if len(sync(key,[]))==3:break
   except OSError:time.sleep(.1)
  else:raise AssertionError("data not persisted after restart")
  print("PASS: API, account isolation, event deduplication, static assets and persistence after restart")
 finally:
  p.terminate();p.wait()

# Test expiry without sleeping for five minutes.
spec=importlib.util.spec_from_file_location("village_server",root/"서버"/"server.py")
module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
module.PAIR_TTL=-1
status,result=module.pair_request("create","test-host","test-account-private-123")
assert status==200 and module.pair_request("redeem","test-host",None,result["code"])[0]==404
print("PASS: expired connection code rejected")

# Server independently calculates the effective record and daily duplicates.
from datetime import datetime
base=int(datetime.fromisoformat("2026-12-27T23:59:50+09:00").timestamp()*1000)
def ev(n,t,d,at):return {"id":"daily-test-"+str(n),"type":t,"data":d,"at":at}
log=[ev(1,"start",{"run":1},base-100000),ev(2,"add",{"run":1,"epoch":"start1","target":5,"daily":1},base),ev(3,"add",{"run":1,"epoch":"start1","target":6,"daily":1},base+1),ev(4,"cancel",{"run":1,"epoch":"start1","daily":1},base+2),ev(5,"cancel",{"run":1,"epoch":"daily-test-4","daily":1},base+3)]
assert all(module.valid(e) for e in log)
result=module.daily_projection(log,base)
assert result["activeDays"]==0 and result["added"] and result["cancelled"]
assert result["rejected"]==["daily-test-3","daily-test-5"]
log.append(ev(6,"add",{"run":1,"epoch":"start1","target":99,"daily":1},base+10000))
assert module.daily_projection(log,base+10000)["activeDays"]==1
print("PASS: server daily projection limits and Korea midnight")
