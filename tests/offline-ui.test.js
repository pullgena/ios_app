/* Offline lifecycle test with a small DOM adapter. No browser or network required. */
const assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
const web=path.join(__dirname,"../소스코드/html");
const KEY="village-adventure-v1";
function open(store){
 const nodes=new Map(),make=id=>({id,hidden:["panelback","syncveil","adventure","targetactions","fishingui"].includes(id),dataset:{mode:id==="game"?"menu":undefined},style:{setProperty(){}},classList:{add(){},remove(){}},children:[],childNodes:[{textContent:""}],innerHTML:"",textContent:"",disabled:false,paused:true,play(){this.paused=false;return Promise.resolve()},pause(){this.paused=true},append(n){this.children.push(n)},remove(){},addEventListener(){},matches(){return false}});
 function node(s){let id=s.replace(/^#/,"");if(!nodes.has(id))nodes.set(id,make(id));return nodes.get(id)}
 const doc={hidden:false,querySelector:node,querySelectorAll:()=>[],createElement:()=>make("new"),addEventListener(){}};
 const ctx={console,document:doc,window:null,location:{protocol:"file:",origin:"null"},navigator:{onLine:false},localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)},Village:{setState(){},setMode(){},stopFishing(){}},setTimeout:()=>0,setInterval:()=>0,clearTimeout(){},addEventListener(){},matchMedia:()=>({matches:false}),Date,Math,Map,Set,JSON,Promise,URL,confirm:()=>true,crypto:require("node:crypto").webcrypto};ctx.window=ctx;ctx.globalThis=ctx;
 vm.createContext(ctx);for(let script of ["core.js","messages.js","app.js"])vm.runInContext(fs.readFileSync(path.join(web,script),"utf8"),ctx);
 return {nodes,node,ctx,click:id=>node("#"+id).onclick(),get:s=>vm.runInContext(s,ctx)};
}
const storage=new Map();
let a=open(storage);assert.equal(a.node("game").dataset.mode,"menu");
a.click("play");assert.equal(a.node("game").dataset.mode,"village");
a.click("start");assert.equal(a.node("game").dataset.mode,"adventure");
for(let i=0;i<4;i++)a.click("add");assert.equal(a.get("state.active.days"),4);assert.ok(storage.has(KEY));
a=open(storage);assert.equal(a.node("game").dataset.mode,"adventure");assert.equal(a.get("state.active.days"),4);assert.equal(a.node("adventure").hidden,false);
a.click("cancel");assert.equal(a.get("state.active.days"),3);a=open(storage);assert.equal(a.get("state.active.days"),3);
a.click("add");a.click("reset");a.click("yesreset");assert.equal(a.node("game").dataset.mode,"village");assert.equal(a.get("state.history[0].days"),4);
assert.equal(a.get("buyItem('fishing')"),true);assert.equal(a.get("state.buildings.fishing"),1);assert.equal(a.get("buyItem('fishing')"),false);
a=open(storage);assert.equal(a.node("game").dataset.mode,"menu");assert.equal(a.get("state.buildings.fishing"),1);assert.equal(a.get("state.history[0].days"),4);
const legacy=new Map([[KEY,JSON.stringify({events:[{id:"legacy-1",at:1,type:"start",data:{run:1}},{id:"legacy-2",at:2,type:"add",data:{run:1,epoch:"start1",target:2}}],settings:{url:"",key:"",notify:"20:00"}})]]);
a=open(legacy);assert.equal(a.node("game").dataset.mode,"adventure");assert.equal(a.get("state.active.days"),2);
a.click("add");assert.equal(a.get("state.active.days"),3);
console.log("PASS: offline launch, active-mode reload, add/cancel/reset, fishing unlock, old v0.1 save migration");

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
 console.log("PASS: five-character pairing UI, existing offline record retention and invalid-code handling");
})().catch(e=>{console.error(e);process.exitCode=1});
