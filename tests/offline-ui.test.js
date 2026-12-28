/* Offline lifecycle test with a small DOM adapter. No browser or network required. */
const assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
const web=path.join(__dirname,"../소스코드/html");
const KEY="village-adventure-v1";
const clock={now:Date.parse("2026-12-25T00:00:00+09:00")};
class FakeDate extends Date {constructor(...args){super(...(args.length?args:[clock.now]))}static now(){return clock.now}}
const nextDay=()=>clock.now+=86400000;
function open(store){
 const nodes=new Map(),make=id=>({id,hidden:["panelback","syncveil","sessionveil","adventure","targetactions","fishingui","npcdialog"].includes(id),dataset:{mode:id==="game"?"menu":undefined},style:{setProperty(){}},classList:{add(){},remove(){}},children:[],childNodes:[{textContent:""}],innerHTML:"",textContent:"",disabled:false,paused:true,play(){this.paused=false;return Promise.resolve()},pause(){this.paused=true},get firstElementChild(){return this.children[0]},append(n){this.children.push(n);n.parentNode=this},remove(){if(this.parentNode){let list=this.parentNode.children,i=list.indexOf(this);if(i>=0)list.splice(i,1)}},addEventListener(){},matches(){return false}});
 function node(s){let id=s.replace(/^#/,"");if(!nodes.has(id))nodes.set(id,make(id));return nodes.get(id)}
 const doc={hidden:false,querySelector:node,querySelectorAll:()=>[],createElement:()=>make("new"),addEventListener(){}};
 const ctx={console,document:doc,window:null,location:{protocol:"file:",origin:"null"},navigator:{onLine:false},localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)},Village:{setState(){},setMode(){},stopFishing(){},setBuild(){}},setTimeout:()=>0,setInterval:()=>0,clearTimeout(){},addEventListener(){},matchMedia:()=>({matches:false}),Date:FakeDate,Math,Map,Set,JSON,Promise,URL,confirm:()=>true,crypto:require("node:crypto").webcrypto};ctx.window=ctx;ctx.globalThis=ctx;
 vm.createContext(ctx);for(let script of ["core.js","messages.js","app.js"])vm.runInContext(fs.readFileSync(path.join(web,script),"utf8"),ctx);
 return {nodes,node,ctx,click:id=>node("#"+id).onclick(),get:s=>vm.runInContext(s,ctx)};
}
const storage=new Map();
let a=open(storage);assert.equal(a.node("game").dataset.mode,"menu");
a.click("play");assert.equal(a.node("game").dataset.mode,"village");
a.click("start");assert.equal(a.node("game").dataset.mode,"adventure");
a.click("add");assert.equal(a.get("state.active.days"),1);assert.ok(a.node("day").innerHTML.includes("roll-down"));assert.equal(a.node("add").disabled,true);
for(let i=0;i<4;i++)a.click("add");assert.equal(a.get("state.active.days"),1);
for(let i=0;i<3;i++){nextDay();a.get("refreshDailyControls()");assert.equal(a.node("add").disabled,false);a.click("add")}
assert.equal(a.get("state.active.days"),4);assert.ok(storage.has(KEY));
a=open(storage);assert.equal(a.node("game").dataset.mode,"adventure");assert.equal(a.get("state.active.days"),4);assert.equal(a.node("adventure").hidden,false);
a.click("cancel");assert.equal(a.get("state.active.days"),3);assert.ok(a.node("day").innerHTML.includes("roll-up"));assert.equal(a.node("cancel").disabled,true);a.click("cancel");assert.equal(a.get("state.active.days"),3);
a=open(storage);assert.equal(a.get("state.active.days"),3);assert.equal(a.node("add").disabled,false);assert.equal(a.node("cancel").disabled,true);
a.click("add");assert.equal(a.get("state.active.days"),4);a.click("cancel");assert.equal(a.get("state.active.days"),3);nextDay();a.get("refreshDailyControls()");assert.equal(a.node("cancel").disabled,true);a.click("cancel");assert.equal(a.get("state.active.days"),3);a.click("add");a.click("reset");a.click("yesreset");assert.equal(a.node("game").dataset.mode,"village");assert.equal(a.get("state.history[0].days"),4);
a.click("start");assert.equal(a.node("add").disabled,true);a.click("add");assert.equal(a.get("state.active.days"),0);a.click("reset");a.click("yesreset");
assert.equal(a.get("buyItem('fishing')"),true);assert.equal(a.get("state.buildings.fishing"),1);assert.equal(a.get("buyItem('fishing')"),false);
a=open(storage);assert.equal(a.node("game").dataset.mode,"menu");assert.equal(a.get("state.buildings.fishing"),1);assert.equal(a.get("state.history[0].days"),4);
// Construction UI can be entered directly, without the inventory panel.
a.click("play");a.get('gameTalk({id:1,name:"하루"})');assert.equal(a.node("npcdialog").hidden,false);assert.equal(a.node("npcname").textContent,"하루");a.click("npcnext");assert.ok(a.node("npcwords").textContent.length>5);a.click("npcnext");assert.equal(a.get("talk.page"),1);a.click("npcnext");a.click("npcnext");assert.equal(a.node("npcdialog").hidden,true);a.click("buildtoggle");assert.equal(a.get("building"),true);assert.equal(a.node("buildbar").hidden,false);
a.click("buildexit");assert.equal(a.get("building"),false);assert.equal(a.node("buildbar").hidden,true);
const rich=new Map([[KEY,JSON.stringify({events:[{id:"build-credit-1",at:1,type:"start",data:{run:1}},{id:"build-credit-2",at:2,type:"add",data:{run:1,epoch:"start1",target:30}},{id:"build-credit-3",at:3,type:"reset",data:{run:1}}],settings:{url:"",key:""}})]]);
a=open(rich);a.click("play");assert.equal(a.get("buyItem('flowers')"),true);assert.equal(a.get("state.objects[0].x"),null);
a.get("beginBuild(state.objects[0].id)");
a.get("(()=>{let o=state.objects[0];for(let x=200;x<440;x+=16)for(let y=184;y<370;y+=16)if(Core.canPlaceGrid(state,o,x,y)){gamePlace(o.id,x,y);return}})()");
assert.notEqual(a.get("state.objects[0].x"),null);
a.get("gameBuildSelect(state.objects[0].id)");a.click("objstore");assert.equal(a.get("state.objects[0].x"),null);
let beforeSale=a.get("state.coins");a.get("actObject('sell',state.objects[0].id)");assert.equal(a.get("state.coins"),beforeSale+9.5);
a=open(rich);assert.equal(a.get("state.objects.length"),0);assert.equal(a.get("state.coins"),beforeSale+9.5);
console.log("PASS: direct construction UI, purchase into inventory, placement, recovery, sale, reload");
const legacy=new Map([[KEY,JSON.stringify({events:[{id:"legacy-1",at:1,type:"start",data:{run:1}},{id:"legacy-2",at:2,type:"add",data:{run:1,epoch:"start1",target:2}}],settings:{url:"",key:"",notify:"20:00"}})]]);
a=open(legacy);assert.equal(a.node("game").dataset.mode,"adventure");assert.equal(a.get("state.active.days"),2);
a.click("add");assert.equal(a.get("state.active.days"),3);
console.log("PASS: offline daily limits, midnight unlock, reload, reset cannot bypass, fishing unlock, legacy data");

(async()=>{
 a.click("adventureconnect");
 a.get('requestPair=async(url,action,key,code)=>{if(code!=="a7k2m")throw Error("invalid");return {key:"test-private-key-1234"}}');
 a.node("pairinput").value="a7k2m";a.node("pairaddress").value="http://192.168.1.55:8080";await a.click("pairapply");
 assert.equal(a.get("db.settings.url"),"http://192.168.1.55:8080");
 assert.equal(a.get("db.settings.key"),"test-private-key-1234");
 assert.equal(a.get("state.active.days"),3);
 a=open(legacy);assert.equal(a.get("state.active.days"),3);
 assert.equal(a.get("db.settings.key"),"test-private-key-1234");
 a.click("adventureconnect");a.node("pairinput").value="invalid";await a.click("pairapply");
 assert.equal(a.get("db.settings.key"),"test-private-key-1234");
 // create UI uses returned short invitation, not the credential
 a.get('requestPair=async()=>({code:"n8a1x",expiresIn:300})');
 a.node("pairaddress").value="http://192.168.1.55:8080";await a.click("pairmake");
 assert.equal(a.node("pairoutput").value,"n8a1x");
 // Linked account must be authorized before editing, even with a local cache.
 assert.equal(a.get("canPlay()"),false);let before=a.get("state.active.days");a.click("cancel");assert.equal(a.get("state.active.days"),before);
 const server={owner:null,events:[],calls:[]};
 const bind=client=>{
  client.ctx.navigator.onLine=true;
  client.ctx.mockSession=async(url,key,action,events=[],token)=>{
   server.calls.push({action,events:events.length,token});
   if(server.owner&&server.owner!==token){let e=Error("busy");e.code="account_in_use";throw e}
   if(action==="open"){server.owner=token;server.events=Array.from(new Map([...server.events,...events].map(e=>[e.id,e])).values());return {events:server.events,leaseSeconds:120}}
   if(server.owner!==token){let e=Error("expired");e.code="session_expired";throw e}
   if(action==="close")server.owner=null;
   if(action==="save"||action==="close")server.events=Array.from(new Map([...server.events,...events].map(e=>[e.id,e])).values());
   return {accepted:events.map(e=>e.id),leaseSeconds:action==="close"?0:120};
  };
  client.get("requestSession=mockSession");
 };
 bind(a);await a.get("sync(true)");assert.equal(a.get("canPlay()"),true);assert.equal(a.node("sessionveil").hidden,true);
 const device2=open(new Map([[KEY,JSON.stringify({events:[],settings:{url:"http://192.168.1.55:8080",key:"test-private-key-1234"}})]]));bind(device2);await device2.get("sync(true)");
 assert.equal(device2.get("canPlay()"),false);assert.equal(device2.get("sessionReason"),"account_in_use");assert.equal(device2.node("sessionveil").hidden,false);
 const beforeEvents=server.events.length;a.get('commit("goal",{value:"new goal"})');await a.get("syncTask");assert.equal(server.events.length,beforeEvents+1);assert.equal(server.calls.at(-1).action,"save");assert.equal(server.calls.at(-1).events,1);
 await a.get("heartbeat()");assert.equal(server.calls.at(-1).action,"heartbeat");assert.equal(server.calls.at(-1).events,0);
 await a.get("disconnectSession(false)");assert.equal(a.get("canPlay()"),false);
 await device2.get("sync(true)");assert.equal(device2.get("canPlay()"),true);assert.equal(device2.get("state.goal"),"new goal");
 console.log("PASS: session gate, competing client, delta save, heartbeat and takeover after release");
 console.log("PASS: five-character pairing UI, existing offline record retention and invalid-code handling");
})().catch(e=>{console.error(e);process.exitCode=1});
