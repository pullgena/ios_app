import os, json, subprocess, tempfile, time, urllib.request, urllib.error, pathlib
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
  assert json.load(urllib.request.urlopen(base+"/api/health"))["version"]=="0.3.0"
  assert json.load(urllib.request.urlopen(base+"/api/connection"))["address"]=="http://192.168.1.55:18765"
  def sync(key,events):
   req=urllib.request.Request(base+"/api/sync",data=json.dumps({"events":events}).encode(),headers={"Authorization":"Bearer "+key,"Content-Type":"application/json"})
   with urllib.request.urlopen(req) as r:return json.load(r)["events"]
  a={"id":"event-test-0001","at":100,"type":"start","data":{"run":1}}
  b={"id":"event-test-0002","at":101,"type":"add","data":{"run":1,"epoch":"start1","target":1}}
  key="test-account-private-123"
  assert len(sync(key,[a,b]))==2
  assert len(sync(key,[a,b]))==2
  assert len(sync(key,[]))==2
  assert len(sync("different-private-key-456",[]))==0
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
