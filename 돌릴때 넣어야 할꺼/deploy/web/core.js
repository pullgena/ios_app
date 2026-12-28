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
 const credit=used.credit===1, sameRun=credit&&used.addRun===s.active?.run;
 return {day,add:!!s.active&&s.active.days<100000&&!credit,cancel:!!s.active&&s.active.days>0&&sameRun,added:credit,cancelled:!credit&&!!used.cancel,min:s.active? s.active.days-(sameRun?1:0):0,max:s.active? s.active.days+(credit?0:1):0};
}
function calc(events){
 const s={active:null,history:[],coins:0,best:0,buildings:{},objects:[],mapHomes:0,buildPolicy:false,achievements:{},ledger:[],messages:{},goal:"",applied:new Set(),dailyUsage:{},dailyPolicy:0,dailyRejected:new Set()};
 const reward=(e,amount,why)=>{s.coins=Math.round((s.coins+amount)*100)/100;s.ledger.push({at:e.at,amount,why});};
 const award=(e,id)=>{if(s.achievements[id])return;let a=awards.find(x=>x.id===id);s.achievements[id]=e.at;reward(e,a.bonus,a.name+" 보너스");};
 for(const e of merge([],events)){
  const d=e.data||{}, a=s.active;
  const day=dayKey(e.at),isDayAction=e.type==="add"||e.type==="cancel";
  // Old history is replayed as it was. The first upgraded action enables the
  // policy for every subsequent event, including events from an old client.
  if(isDayAction&&[1,2].includes(d.daily))s.dailyPolicy=Math.max(s.dailyPolicy,d.daily);
  const daily=s.dailyPolicy,used=s.dailyUsage[day]||{};
  if(isDayAction&&((daily===1&&used[e.type])||(daily===2&&(e.type==="add"?used.credit===1:used.credit!==1||used.addRun!==a?.run)))){s.dailyRejected.add(e.id);continue}
  switch(e.type){
   case "start":if(!a&&d.run===s.history.length+1){s.active={run:d.run,start:e.at,days:0,epoch:"start"+d.run};s.applied.add(e.id);}break;
   case "add":if(a&&d.run===a.run&&Number.isInteger(d.target)&&d.target>=1&&d.target<=100000&&a.days<100000&&(daily===1&&d.daily===1||(d.epoch===a.epoch&&d.target>a.days))){
    const next=daily?a.days+1:d.target;
    reward(e,(next-a.days)*10,"목표 달성");a.days=next;
    Object.assign(s.dailyUsage[day]??={}, {add:e.id,credit:1,addRun:a.run});
    s.best=Math.max(s.best,a.days);milestones.forEach(n=>{if(a.days>=n)award(e,"day"+n);});if(a.run>1)award(e,"restart");s.applied.add(e.id);
   }break;
   case "cancel":if(a&&d.run===a.run&&a.days>0&&(daily===1&&d.daily===1||d.epoch===a.epoch)){
    a.days--;a.epoch=e.id;reward(e,-10,"일수 취소");Object.assign(s.dailyUsage[day]??={}, {cancel:e.id,credit:0});s.applied.add(e.id);
   }break;
   case "reset":if(a&&d.run===a.run){s.history.push({...a,end:e.at});s.active=null;s.applied.add(e.id);}break;
   case "buy":case "purchase":{
    const item=items.find(x=>x.id===d.item),level=ownedCount(s,d.item),price=item?.price*(level+1);
    if(!item||d.level!==level+1||level>=item.limit||s.coins<price)break;
    if(e.type==="purchase"&&(item.id==="fishing"||a))break;
    if(item.id==="fishing")s.buildings.fishing=1;
    else if(e.type==="purchase"){s.buildPolicy=true;s.objects.push({id:e.id,item:item.id,cost:price,quantity:1,x:null,y:null,rev:e.id});}
    else {
     const home=["house","cottage"].includes(item.id),old=!home&&s.objects.find(o=>o.item===item.id&&o.legacy&&o.x!==null);
     if(old){old.quantity++;old.cost+=price;old.rev=e.id}
     else s.objects.push({id:e.id,item:item.id,cost:price,quantity:1,x:home?640+80+s.mapHomes*160:item.x,y:home?(s.mapHomes%2?354:166):item.y,legacy:true,rev:e.id});
     if(!s.buildPolicy){let hs=s.objects.filter(o=>["house","cottage"].includes(o.item)).sort((a,b)=>Number(a.item==="house")-Number(b.item==="house"));hs.forEach((o,i)=>{o.x=720+i*160;o.y=i%2?354:166})}
     recount(s);
    }
    reward(e,-price,item.name+" 구매");if(item.id!=="fishing"){award(e,"builder");if(new Set(s.objects.map(o=>o.item)).size>=5)award(e,"guardian");}s.applied.add(e.id);break;
   }
   case "place":case "move":case "store":case "sell":{
    const o=s.objects.find(o=>o.id===d.object);if(!o||a||o.rev!==d.rev)break;
    if(e.type==="place"||e.type==="move"){
     if((e.type==="place")!==(o.x===null)||!(d.grid===undefined?canPlace(s,o,d.x,d.y):d.grid===GRID_SIZE&&canPlaceGrid(s,o,d.x,d.y)))break;
     o.x=d.x;o.y=d.y;
    }else if(e.type==="store"){if(o.x===null)break;o.x=o.y=null}
    else {reward(e,salePrice(o),items.find(i=>i.id===o.item).name+" 판매");s.objects=s.objects.filter(x=>x!==o)}
    o.rev=e.id;s.buildPolicy=true;recount(s);s.applied.add(e.id);break;
   }
   case "message":if(typeof d.key==="string"&&Number.isInteger(d.index)){(s.messages[d.key]??=[]).push(d.index);s.applied.add(e.id);}break;
   case "goal":if(typeof d.value==="string"){s.goal=d.value.slice(0,80);s.applied.add(e.id);}break;
  }
 }
 return s;
}
// Every residential purchase/upgrade places a real home; no new event types needed.
const BASE_W=640,BASE_H=448;
const pondWater=(x,y)=>((x-105)/77)**2+((y-275)/79)**2<.69;
 const rand=(x,y)=>{let n=Math.sin(x*127.1+y*311.7+12.8)*43758.5453;return n-Math.floor(n)}
 const trees=[];
 for(let y=27;y<BASE_H-10;y+=36)for(let x=18;x<BASE_W;x+=39){if(x<75||x>570||y<47||y>398||(x<145&&y<125)||(x>525&&y<150)){let v=rand(x,y);if(v>.2)trees.push({x:x+Math.floor(v*11),y:y+Math.floor(v*8),asset:v>.85?"goldtree":"tree",solid:true})}}
 const decorative=[{x:217,y:174,asset:"flowers"},{x:359,y:175,asset:"flowers"},{x:375,y:325,asset:"flowers"},{x:245,y:328,asset:"flowers"},{x:215,y:304,asset:"bench"},{x:290,y:186,asset:"lamp"},{x:351,y:186,asset:"lamp"},{x:290,y:322,asset:"lamp"},{x:351,y:322,asset:"lamp"},{x:98,y:315,asset:"tree",solid:true},{x:550,y:325,asset:"tree",solid:true},{x:235,y:115,asset:"tree",solid:true},{x:408,y:114,asset:"goldtree",solid:true},{x:156,y:365,asset:"flowers"}];
 const starter=[{x:226,y:211,asset:"cottage",solid:true},{x:400,y:211,asset:"house",solid:true}];

function fixedObjects(width=640,height=448){
 const result=[...trees.filter(o=>width===BASE_W||!(o.x>525&&o.y>219&&o.y<283)),...decorative,...starter];
 for(let i=0;i<(width-640)/160;i++){const x=720+i*160,y=i%2?354:166;result.push({x:x-36,y:y+33,asset:"flowers"},{x:x+42,y:y+18,asset:"bench"},{x:x-22,y:250,asset:"lamp"},{x:x+53,y:108,asset:"goldtree",solid:true},{x:x-54,y:105,asset:"tree",solid:true})}
 const path=(x,y)=>((x>292&&x<348&&y>82&&y<Math.max(412,height-36))||(y>228&&y<274&&x>170&&x<(width>BASE_W?width-20:558))||(y>180&&y<208&&x>205&&x<510)||(y>324&&y<348&&x>175&&x<510)||(x>=BASE_W&&Math.abs((x-BASE_W)%160-80)<16&&y>68&&y<height-25)||(width>BASE_W&&x>315&&x<width-20&&y>height-72&&y<height-40));
 for(let y=BASE_H+22;y<height-12;y+=42)for(let x=35;x<width-15;x+=47)if(!path(x,y)&&rand(x,y)>.72)result.push({x,y,asset:rand(y,x)>.9?"goldtree":"tree",solid:true});
 return result;
}
const ownedCount=(s,id)=>id==="fishing"?(s.buildings.fishing||0):s.objects.filter(o=>o.item===id).reduce((sum,o)=>sum+o.quantity,0);
const salePrice=o=>Math.round(o.cost*95)/100;
function recount(s){
 const b={};if(s.buildings.fishing)b.fishing=1;
 for(const o of s.objects)if(o.x!==null)b[o.item]=(b[o.item]||0)+o.quantity;
 s.buildings=b;s.mapHomes=Math.max(s.mapHomes,(b.house||0)+(b.cottage||0));
}
const footprint={cottage:[34,19],house:[38,20],castle:[48,27],hall:[38,21],shop:[35,19],farm:[36,24],fountain:[24,18],lamp:[8,8],flowers:[12,9],bench:[16,9],tree:[12,10],goldtree:[12,10]};
function canPlace(s,o,x,y){
 if(!Number.isInteger(x)||!Number.isInteger(y))return false;
 const {width,height}=villageSize(s.buildings,s.mapHomes),[rx,ry]=footprint[o.item]||[20,14];
 if(x-rx<8||x+rx>width-8||y-ry<25||y+ry>height-8)return false;
 // Reserve the pond, pier and gate, regardless of unlock state.
 const nx=Math.max(x-rx,Math.min(x+rx,105)),ny=Math.max(y-ry,Math.min(y+ry,275));
 if(((nx-105)/77)**2+((ny-275)/79)**2<.88)return false;
 if(x+rx>152&&x-rx<205&&y+ry>250&&y-ry<303)return false;
 const others=[...fixedObjects(width,height),...s.objects.filter(p=>p.id!==o.id&&p.x!==null).map(p=>({...p,asset:p.item}))];
 return !others.some(p=>{const [px,py]=footprint[p.asset]||[12,10];return Math.abs(x-p.x)<rx+px&&Math.abs(y-p.y)<ry+py});
}
// Blueprint cells are 16x16 world pixels. The anchor is always the cell center.
const GRID_SIZE=16;
function snapGrid(x,y){
 return {x:Math.floor(x/GRID_SIZE)*GRID_SIZE+GRID_SIZE/2,y:Math.floor(y/GRID_SIZE)*GRID_SIZE+GRID_SIZE/2};
}
function gridFootprint(asset,x,y){
 const [rx,ry]=footprint[asset]||[20,14];
 const left=Math.floor((x-rx)/GRID_SIZE)*GRID_SIZE,top=Math.floor((y-ry)/GRID_SIZE)*GRID_SIZE;
 const right=Math.ceil((x+rx)/GRID_SIZE)*GRID_SIZE,bottom=Math.ceil((y+ry)/GRID_SIZE)*GRID_SIZE;
 return {x:left,y:top,w:right-left,h:bottom-top};
}
function canPlaceGrid(s,o,x,y){
 if(!Number.isInteger(x)||!Number.isInteger(y)||x%GRID_SIZE!==GRID_SIZE/2||y%GRID_SIZE!==GRID_SIZE/2||!canPlace(s,o,x,y))return false;
 const r=gridFootprint(o.item,x,y),{width,height}=villageSize(s.buildings,s.mapHomes);
 if(r.x<0||r.y<0||r.x+r.w>width||r.y+r.h>height)return false;
 const overlaps=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
 const nx=Math.max(r.x,Math.min(r.x+r.w,105)),ny=Math.max(r.y,Math.min(r.y+r.h,275));
 if(((nx-105)/77)**2+((ny-275)/79)**2<.88||overlaps(r,{x:152,y:250,w:53,h:53}))return false;
 return ![...fixedObjects(width,height),...s.objects.filter(p=>p.id!==o.id&&p.x!==null).map(p=>({...p,asset:p.item}))].some(p=>overlaps(r,gridFootprint(p.asset,p.x,p.y)));
}
function villageSize(buildings={},mapHomes=0){
 const homes=[...Array.from({length:Math.min(3,Math.max(0,Number(buildings.cottage)||0))},()=>"cottage"),...Array.from({length:Math.min(3,Math.max(0,Number(buildings.house)||0))},()=>"house")];
 return {homes,houses:2+homes.length,residents:2+2*homes.length,width:640+160*Math.max(mapHomes,homes.length),height:448+48*Math.max(mapHomes,homes.length)};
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
const api={items,awards,uid,merge,calc,dayKey,dailyAvailability,villageSize,ownedCount,salePrice,canPlace,GRID_SIZE,pondWater,snapGrid,gridFootprint,canPlaceGrid,fixedObjects,normalAddress,connectionCode,parseConnectionCode,validShortCode};if(typeof module!=="undefined")module.exports=api;else root.Core=api;
})(globalThis);
