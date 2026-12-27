(function(root){
"use strict";
const items=[
{id:"cottage",name:"작은 오두막",price:30,x:322,y:214,asset:"cottage",limit:3},
{id:"flowers",name:"들꽃 정원",price:10,x:190,y:270,asset:"flowers",limit:3},
{id:"lamp",name:"가로등",price:20,x:266,y:246,asset:"lamp",limit:3},
{id:"bench",name:"나무 벤치",price:25,x:306,y:302,asset:"bench",limit:3},
{id:"farm",name:"작은 농장",price:50,x:410,y:299,asset:"farm",limit:3},
{id:"shop",name:"마을 상점",price:70,x:482,y:211,asset:"shop",limit:3},
{id:"house",name:"여행자의 집",price:100,x:130,y:196,asset:"house",limit:3},
{id:"fountain",name:"광장 분수",price:120,x:320,y:260,asset:"fountain",limit:3},
{id:"hall",name:"마을 회관",price:180,x:512,y:248,asset:"hall",limit:3},
{id:"castle",name:"작은 성",price:365,x:322,y:120,asset:"castle",limit:3},
{id:"fishing",name:"낚시터 개방",price:40,x:185,y:278,asset:"fishing",limit:1}
];
const milestones=[1,3,7,14,30,100,365], names=["첫 번째 발걸음","작은 시작","일주일의 기적","마을의 희망","꾸준한 모험가","위대한 모험가","전설의 시작"];
const awards=milestones.map((n,i)=>({id:"day"+n,name:names[i],desc:n+"일 달성",bonus:[3,5,10,15,30,70,200][i]})).concat([{id:"restart",name:"다시 일어서기",desc:"새 모험에서 1일 달성",bonus:5},{id:"builder",name:"첫 번째 건축가",desc:"건축물 첫 구매",bonus:5},{id:"guardian",name:"마을의 수호자",desc:"건축물 5개 구매",bonus:20}]);
const uid=()=>typeof crypto!=="undefined"&&crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+"-"+Math.random().toString(36).slice(2)+"-"+Math.random().toString(36).slice(2);
const merge=(a,b)=>[...new Map([...a,...b].map(e=>[e.id,e])).values()].sort((a,b)=>a.at-b.at||(a.id<b.id?-1:a.id>b.id?1:0));
// All devices share Korea's calendar day; a new date starts at KST 00:00.
const dayKey=at=>new Date(at+9*60*60*1000).toISOString().slice(0,10);
function dailyAvailability(s,at=Date.now()){
 const day=dayKey(at),used=s.dailyUsage[day]||{};
 return {day,add:!!s.active&&s.active.days<100000&&!used.add,cancel:!!s.active&&s.active.days>0&&!used.cancel,added:!!used.add,cancelled:!!used.cancel};
}
function calc(events){
 const s={active:null,history:[],coins:0,best:0,buildings:{},achievements:{},ledger:[],messages:{},goal:"",applied:new Set(),dailyUsage:{},dailyPolicy:false,dailyRejected:new Set()};
 const reward=(e,amount,why)=>{s.coins+=amount;s.ledger.push({at:e.at,amount,why});};
 const award=(e,id)=>{if(s.achievements[id])return;let a=awards.find(x=>x.id===id);s.achievements[id]=e.at;reward(e,a.bonus,a.name+" 보너스");};
 for(const e of merge([],events)){
  const d=e.data||{}, a=s.active;
  const day=dayKey(e.at),isDayAction=e.type==="add"||e.type==="cancel";
  // Old history is replayed as it was. The first upgraded action enables the
  // policy for every subsequent event, including events from an old client.
  if(isDayAction&&d.daily===1)s.dailyPolicy=true;
  const daily=s.dailyPolicy,used=s.dailyUsage[day]||{};
  if(isDayAction&&daily&&used[e.type]){s.dailyRejected.add(e.id);continue}
  switch(e.type){
   case "start":if(!a&&d.run===s.history.length+1){s.active={run:d.run,start:e.at,days:0,epoch:"start"+d.run};s.applied.add(e.id);}break;
   case "add":if(a&&d.run===a.run&&Number.isInteger(d.target)&&d.target>=1&&d.target<=100000&&a.days<100000&&(daily&&d.daily===1||(d.epoch===a.epoch&&d.target>a.days))){
    const next=daily?a.days+1:d.target;
    reward(e,(next-a.days)*10,"목표 달성");a.days=next;
    (s.dailyUsage[day]??={}).add=e.id;
    s.best=Math.max(s.best,a.days);milestones.forEach(n=>{if(a.days>=n)award(e,"day"+n);});if(a.run>1)award(e,"restart");s.applied.add(e.id);
   }break;
   case "cancel":if(a&&d.run===a.run&&a.days>0&&(daily&&d.daily===1||d.epoch===a.epoch)){
    a.days--;a.epoch=e.id;reward(e,-10,"일수 취소");(s.dailyUsage[day]??={}).cancel=e.id;s.applied.add(e.id);
   }break;
   case "reset":if(a&&d.run===a.run){s.history.push({...a,end:e.at});s.active=null;s.applied.add(e.id);}break;
   case "buy":{let item=items.find(x=>x.id===d.item),level=s.buildings[d.item]||0;if(item&&d.level===level+1&&level<item.limit&&s.coins>=item.price*(level+1)){s.buildings[item.id]=level+1;reward(e,-item.price*(level+1),item.name+" Lv."+d.level);if(item.id!=="fishing"){award(e,"builder");if(Object.keys(s.buildings).filter(k=>k!=="fishing").length>=5)award(e,"guardian");}s.applied.add(e.id);}break;}
   case "message":if(typeof d.key==="string"&&Number.isInteger(d.index)){(s.messages[d.key]??=[]).push(d.index);s.applied.add(e.id);}break;
   case "goal":if(typeof d.value==="string"){s.goal=d.value.slice(0,80);s.applied.add(e.id);}break;
  }
 }
 return s;
}
// Every residential purchase/upgrade places a real home; no new event types needed.
function villageSize(buildings={}){
 const homes=[...Array.from({length:Math.min(3,Math.max(0,Number(buildings.cottage)||0))},()=>"cottage"),...Array.from({length:Math.min(3,Math.max(0,Number(buildings.house)||0))},()=>"house")];
 return {homes,houses:2+homes.length,residents:2+2*homes.length,width:640+160*homes.length,height:448+48*homes.length};
}
function normalAddress(value){
 let u=new URL(String(value).trim());if(!["http:","https:"].includes(u.protocol)||u.username||u.password||u.search||u.hash)throw Error("invalid address");
 return u.href.replace(/\/+$/,"");
}
function connectionCode(url,key){
 if(typeof key!=="string"||key.length<16||key.length>256)throw Error("invalid key");
 return "VMA1|"+encodeURIComponent(normalAddress(url))+"|"+encodeURIComponent(key);
}
function parseConnectionCode(code){
 let parts=String(code).trim().split("|");if(parts.length!==3||parts[0]!=="VMA1")throw Error("invalid code");
 let url=normalAddress(decodeURIComponent(parts[1])),key=decodeURIComponent(parts[2]);connectionCode(url,key);return {url,key};
}
const validShortCode=code=>typeof code==="string"&&/^[a-z0-9]{5}$/.test(code);
const api={items,awards,uid,merge,calc,dayKey,dailyAvailability,villageSize,normalAddress,connectionCode,parseConnectionCode,validShortCode};if(typeof module!=="undefined")module.exports=api;else root.Core=api;
})(globalThis);
