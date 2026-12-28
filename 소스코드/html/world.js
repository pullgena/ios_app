const Village=(()=>{
 const $=s=>document.querySelector(s), c=$("#world"),ctx=c.getContext('2d',{alpha:false}),BASE_W=640,BASE_H=448;
 let W=BASE_W,H=BASE_H;
 const sprites={}, names=[...Array.from({length:5},(_,i)=>"grass"+i),...Array.from({length:3},(_,i)=>"path"+i),...Array.from({length:3},(_,i)=>"water"+i),"sand0","sand1","sand2","lagoon","tree","goldtree","cottage","shop","house","hall","castle","fountain","farm","lamp","flowers","bench","fishing"];
 for(const who of ["player","npc"])for(const d of ["down","up","left","right"])for(let f=0;f<3;f++)names.push(who+"_"+d+"_"+f);
 names.forEach(n=>{const i=new Image;i.src="assets/"+n+".png";sprites[n]=i});
 let player={x:320,y:342,dir:"up"},residents=[],layoutKey="",layout=[],nav=null,keys=new Set,joy={x:0,y:0},state={buildings:{}},last=0,moving=false,cam={x:0,y:0},sceneTime="",frame=0,fishing=false,fishStart=0,near=null,nearKey="",buildMode=false,selected=null,hover=null;
 const rand=(x,y)=>{let n=Math.sin(x*127.1+y*311.7+12.8)*43758.5453;return n-Math.floor(n)}
 const labels={tree:"나무",goldtree:"황금빛 나무",cottage:"마을 오두막",house:"마을 주택",shop:"마을 상점",hall:"마을 회관",castle:"작은 성",farm:"농장",fountain:"분수대",flowers:"들꽃",lamp:"가로등",bench:"나무 벤치"};
 const trees=[];
 for(let y=27;y<BASE_H-10;y+=36)for(let x=18;x<BASE_W;x+=39){if(x<75||x>570||y<47||y>398||(x<145&&y<125)||(x>525&&y<150)){let v=rand(x,y);if(v>.2)trees.push({x:x+Math.floor(v*11),y:y+Math.floor(v*8),asset:v>.85?"goldtree":"tree",solid:true})}}
 const decorative=[{x:217,y:174,asset:"flowers"},{x:359,y:175,asset:"flowers"},{x:375,y:325,asset:"flowers"},{x:245,y:328,asset:"flowers"},{x:215,y:304,asset:"bench"},{x:290,y:186,asset:"lamp"},{x:351,y:186,asset:"lamp"},{x:290,y:322,asset:"lamp"},{x:351,y:322,asset:"lamp"},{x:98,y:315,asset:"tree",solid:true},{x:550,y:325,asset:"tree",solid:true},{x:235,y:115,asset:"tree",solid:true},{x:408,y:114,asset:"goldtree",solid:true},{x:156,y:365,asset:"flowers"}];
 const starter=[{x:226,y:211,asset:"cottage",solid:true},{x:400,y:211,asset:"house",solid:true}];
 const unlocked=()=>!!state.buildings.fishing;
 const water=Core.pondWater;
 // Irregular but deterministic shoreline. Only the sand extends past the
 // original buildable rectangle; saved grid coordinates never shift.
 const coastCache=new Map();
 function coastInfo(x,y){
  const dx=Math.max(-x,x-W,0),dy=Math.max(-y,y-H,0),dist=dx||dy?Math.hypot(dx,dy):-Math.min(x,W-x,y,H-y);
  const depth=29+12*Math.sin(x*.023+y*.019)+8*Math.sin(x*.045-y*.049+1.8);
  return {dist,depth,kind:dist>depth?"sea":dist> -9-6*Math.sin(x*.041+y*.027)?"sand":"land"};
 }
 const coast=(x,y)=>coastInfo(x,y).kind;
 const coastTile=(x,y)=>coast(x+8,y+8);
 function coastRuns(x,y,base){
  if(x>32&&y>32&&x<W-48&&y<H-48||x<-80||y<-80||x>W+64||y>H+64)return [];
  const key=x+","+y;if(coastCache.has(key))return coastCache.get(key);
  const runs=[],colors={sea:"#317e99",sand:"#e4c891",land:"#80a85c",foam:"#dcebd3",shallow:"#70b7b7",wet:"#c3b37d"};
  for(let iy=0;iy<16;iy++){let prev="",start=0;for(let ix=0;ix<=16;ix++){
   let color="";if(ix<16){let p=coastInfo(x+ix+.5,y+iy+.5),d=p.dist-p.depth;
    color=d>0&&d<1.5?"foam":d>=1.5&&d<5?"shallow":d<=0&&d> -2?"wet":p.kind===base?"":p.kind;
   }if(color!==prev){if(prev)runs.push([x+start,y+iy,ix-start,colors[prev]]);prev=color;start=ix}
  }}
  coastCache.set(key,runs);return runs;
 }
 const path=(x,y)=>((x>292&&x<348&&y>82&&y<Math.max(412,H-36))||(y>228&&y<274&&x>170&&x<(W>BASE_W?W-20:558))||(y>180&&y<208&&x>205&&x<510)||(y>324&&y<348&&x>175&&x<510)||(x>=BASE_W&&Math.abs((x-BASE_W)%160-80)<16&&y>68&&y<H-25)||(W>BASE_W&&x>315&&x<W-20&&y>H-72&&y<H-40));
 function objects(){return layout}
 function can(x,y){if(coast(x,y)==="sea"||water(x,y))return false;if(!unlocked()&&x<205&&x>170&&y>260&&y<293)return false;return !layout.some(o=>o.solid&&Math.abs(x-o.x)<(["tree","goldtree"].includes(o.asset)?9:o.asset==="farm"?23:25)&&y>o.y-12&&y<o.y+5)}
 // Each lot has a connected street, a house and forest/garden details.
 function rebuild(){
  const stats=Core.villageSize(state.buildings,state.mapHomes),key=JSON.stringify([state.buildings,state.objects,state.mapHomes]);
  if(key===layoutKey)return;layoutKey=key;W=stats.width;H=stats.height;coastCache.clear();
  if(Array.isArray(state.objects)){
   const purchased=state.objects.filter(o=>o.x!==null).map(o=>({x:o.x,y:o.y,asset:o.item,name:labels[o.item],objectId:o.id,level:o.quantity,solid:["house","cottage","shop","hall","castle","farm","fountain"].includes(o.item)}));
   layout=[...Core.fixedObjects(W,H),...purchased];
  }else{
  layout=[...trees.filter(o=>W===BASE_W||!(o.x>525&&o.y>219&&o.y<283)),...decorative,...starter,...Core.items.filter(i=>!["fishing","house","cottage"].includes(i.id)&&state.buildings[i.id]).map(i=>({...i,level:state.buildings[i.id],solid:["shop","hall","castle","farm","fountain"].includes(i.id)}))];
  stats.homes.forEach((asset,i)=>{
   const x=BASE_W+80+i*160,y=i%2?354:166;
   layout.push({x,y,asset,solid:true,name:labels[asset]+" "+(i+3)},{x:x-36,y:y+33,asset:"flowers"},{x:x+42,y:y+18,asset:"bench"},{x:x-22,y:250,asset:"lamp"},{x:x+53,y:108,asset:"goldtree",solid:true},{x:x-54,y:105,asset:"tree",solid:true});
  });
  for(let y=BASE_H+22;y<H-12;y+=42)for(let x=35;x<W-15;x+=47)if(!path(x,y)&&rand(x,y)>.72)layout.push({x,y,asset:rand(y,x)>.9?"goldtree":"tree",solid:true});
  }
  layout=layout.filter(o=>o.objectId||!["tree","goldtree"].includes(o.asset)||!water(o.x,o.y));
  // Grid routes cover the entire explored map. Trace every edge to avoid narrow obstacles.
  const step=16,cols=Math.floor((W-24)/step)+1,rows=Math.floor((H-37)/step)+1,points=[],open=[];
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){let x=12+i*step,y=26+j*step;let a={x,y,ok:can(x,y)};points.push(a);if(a.ok)open.push(points.length-1)}
  const edges=points.map((a,i)=>{if(!a.ok)return [];return [i%cols>0?i-1:-1,i%cols<cols-1?i+1:-1,i-cols,i+cols].filter(j=>points[j]?.ok&&can((a.x+points[j].x)/2,(a.y+points[j].y)/2)&&can(a.x+(points[j].x-a.x)/4,a.y+(points[j].y-a.y)/4)&&can(a.x+(points[j].x-a.x)*.75,a.y+(points[j].y-a.y)*.75))});
  nav={points,open,edges};
  while(residents.length<stats.residents){let i=residents.length,homes=layout.filter(o=>o.objectId&&["house","cottage"].includes(o.asset)),home=i<2?starter[i]:homes[Math.floor((i-2)/2)]||{x:BASE_W+80+Math.floor((i-2)/2)*160,y:Math.floor((i-2)/2)%2?354:166};let pos=closest(home.x+(i%2?20:-20),home.y+35);residents.push({x:pos.x,y:pos.y,dir:"down",route:[],wait:0,speed:23+(i%4)*4,id:i+1})}
  residents.length=stats.residents;
  for(let r of residents){const pos=closest(r.x,r.y);r.x=pos.x;r.y=pos.y;r.route=[];r.wait=0}
  if(!can(player.x,player.y)){let pos=closest(player.x,player.y);player.x=pos.x;player.y=pos.y}
 }
 function closest(x,y){let {points,open}=nav;let i=open[0],d=Infinity;for(let j of open){let p=points[j],q=(x-p.x)**2+(y-p.y)**2;if(q<d){d=q;i=j}}return {...points[i],i}}
 function plan(r){
  const {points,edges,open}=nav,from=closest(r.x,r.y).i;
  // Breadth-first search chooses a reachable destination far from the current point.
  let prev=new Int32Array(points.length);prev.fill(-2);prev[from]=-1;let queue=[from];
  for(let i=0;i<queue.length;i++)for(let j of edges[queue[i]])if(prev[j]===-2){prev[j]=queue[i];queue.push(j)}
  let far=queue.filter(j=>Math.hypot(points[j].x-r.x,points[j].y-r.y)>Math.min(280,W*.30)),pool=far.length?far:queue;
  let goal=pool[Math.floor(Math.random()*pool.length)],route=[];for(let at=goal;at>=0;at=prev[at])route.push(points[at]);r.route=route.reverse();
 }
 function moveResidents(dt){
  for(let r of residents){r.moving=false;if(r.wait>0){r.wait-=dt;continue}if(!r.route.length){plan(r);if(!r.route.length){r.wait=2;continue}}
   let p=r.route[0],dx=p.x-r.x,dy=p.y-r.y,d=Math.hypot(dx,dy),step=r.speed*dt;
   if(d<=step){r.x=p.x;r.y=p.y;r.route.shift();if(!r.route.length)r.wait=.7+Math.random()*2.5;continue}
   r.dir=Math.abs(dx)>Math.abs(dy)?(dx>0?"right":"left"):(dy>0?"down":"up");
   r.x+=dx/d*step;r.y+=dy/d*step;r.moving=true;
  }
 }
 rebuild();
 function resize(){let b=c.getBoundingClientRect(),scale=Math.max(1.25,Math.min(2.4,b.width/320,b.height/210));c.width=Math.max(1,Math.floor(b.width/scale));c.height=Math.max(1,Math.floor(b.height/scale));ctx.imageSmoothingEnabled=false}
 window.addEventListener("resize",resize);resize();
 function draw(n,x,y,w,h){let i=sprites[n];if(i?.complete&&i.naturalWidth)ctx.drawImage(i,Math.round(x),Math.round(y),w||i.width,h||i.height)}
 const mode=()=>$("#game").dataset.mode;
 const blocked=()=>mode()!=="village"||!$("#panelback").hidden||!$("#syncveil").hidden||!$("#sessionveil").hidden||!$("#npcdialog").hidden||fishing;
 const rect=(x,y,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(Math.round(x),Math.round(y),w,h)};
 function clearControl(){keys.clear();joy={x:0,y:0};$("#stick").style.transform=""}
 window.addEventListener("keydown",e=>{if(e.target.matches?.("input,textarea,select,button"))return;const k=e.key.toLowerCase();if(["arrowup","arrowdown","arrowleft","arrowright","w","a","s","d"," "].includes(k))e.preventDefault();if(!$("#npcdialog").hidden){if(!e.repeat&&(k==="e"||k===" "||k==="enter")){e.preventDefault();window.gameTalkAdvance?.()}return}if(k==="e"&&!e.repeat){if(fishing)stopFishing();else if(!blocked())interact()}if(!blocked())keys.add(k)});
 window.addEventListener("keyup",e=>keys.delete(e.key.toLowerCase()));window.addEventListener("blur",clearControl);
 const js=$("#joystick"),stick=$("#stick");
 function setJoy(e){const r=js.getBoundingClientRect();let dx=(e.clientX-r.left-r.width/2)/(r.width*.34),dy=(e.clientY-r.top-r.height/2)/(r.height*.34),l=Math.max(1,Math.hypot(dx,dy));joy={x:dx/l,y:dy/l};stick.style.transform="translate("+joy.x*23+"px,"+joy.y*23+"px)"}
 js.addEventListener("pointerdown",e=>{if(blocked())return;js.setPointerCapture(e.pointerId);setJoy(e)});js.addEventListener("pointermove",e=>{if(js.hasPointerCapture(e.pointerId))setJoy(e)});for(let ev of ["pointerup","pointercancel","lostpointercapture"])js.addEventListener(ev,()=>{joy={x:0,y:0};stick.style.transform=""});
 function targets(){return [...residents.map(r=>({kind:"npc",x:r.x,y:r.y,id:r.id,name:["하루","소라","유진","다온","이든","나래","봄","마루","여울","솔","가람","다래","별","해온"][r.id-1]||"마을 주민 "+r.id})),{kind:"fishing",x:unlocked()?181:205,y:278,name:unlocked()?"낚시터":"잠긴 낚시터"},...objects().map(o=>({...o,kind:"object",name:o.name||labels[o.asset]||"마을 시설"}))]}
 function nearest(){let t=targets().map(o=>({...o,dist:Math.hypot(player.x-o.x,player.y-o.y)})).filter(o=>o.dist<(o.kind==="npc"?37:o.kind==="fishing"?40:30)).sort((a,b)=>a.dist-b.dist);return t[0]||null}
 function updateTarget(){let t=blocked()||buildMode?null:nearest();near=t;let key=t?t.kind+"|"+t.name:"";if(key===nearKey)return;nearKey=key;$("#targetactions").hidden=!t;$("#talk").hidden=t?.kind!=="npc";$("#interact").hidden=!t||t.kind==="npc";$("#targetlabel").textContent=t?.name||"";$("#interact").childNodes[0].textContent=t?.kind==="fishing"?(unlocked()?"낚시하기 ":"개방하기 "):"상호작용 "}
 function interact(){if(blocked()||buildMode)return;const t=nearest();if(!t)return;if(t.kind==="npc"){clearControl();window.gameTalk?.(t);return}if(t.kind==="fishing"&&unlocked()){startFishing();return}clearControl();window.gameInteract?.(t)}
 $("#talk").onclick=interact;$("#interact").onclick=interact;
 function mapPoint(e){const r=c.getBoundingClientRect();return {x:(e.clientX-r.left)*c.width/r.width+cam.x,y:(e.clientY-r.top)*c.height/r.height+cam.y}}
 function snap(p){return Core.snapGrid(p.x,p.y)}
 c.addEventListener("pointermove",e=>{if(buildMode)hover=snap(mapPoint(e))});
 c.addEventListener("pointerdown",e=>{if(buildMode)hover=snap(mapPoint(e))});
 c.addEventListener("pointerleave",()=>{hover=null});
 c.addEventListener("click",e=>{if(blocked())return;let p=mapPoint(e);
  if(buildMode){
   if(selected){let q=snap(p);hover=q;window.gamePlace?.(selected,q.x,q.y);return}
   const hit=layout.filter(o=>o.objectId).sort((a,b)=>b.y-a.y).find(o=>{const i=sprites[o.asset];const f=Core.gridFootprint(o.asset,o.x,o.y);return (p.x>=f.x&&p.x<f.x+f.w&&p.y>=f.y&&p.y<f.y+f.h)||(Math.abs(p.x-o.x)<(i?.width||32)/2+5&&p.y>=o.y-(i?.height||32)-4&&p.y<=o.y+7)});
   if(hit)window.gameBuildSelect?.(hit.objectId);return
  }
  let t=nearest();if(t&&Math.hypot(p.x-t.x,p.y-t.y)<45)interact()
 });
 function startFishing(){if(!unlocked()||mode()!=="village")return false;clearControl();fishing=true;fishStart=performance.now();player.x=183;player.y=278;player.dir="left";$("#game").classList.add("fishing");$("#fishingui").hidden=false;updateTarget();return true}
 function stopFishing(){if(!fishing)return;fishing=false;clearControl();$("#game").classList.remove("fishing");$("#fishingui").hidden=true;player.x=210;player.y=278;updateTarget()}
 $("#stopfish").onclick=stopFishing;
 function lights(){let date=new Date,hr=date.getHours()+date.getMinutes()/60,label=hr>=6&&hr<9?"아침":hr>=9&&hr<17?"낮":hr>=17&&hr<19?"저녁":"밤";const time=label+" · "+date.toLocaleTimeString("ko-KR",{hour:"2-digit",minute:"2-digit",hour12:false});if(time!==sceneTime){sceneTime=time;$("#worldtime").textContent=time;}
 const night=hr<5.5||hr>=19.5?0.27:hr<8?0.27*(8-hr)/2.5:hr>16.5?0.27*(hr-16.5)/3:0;const warm=hr>=5.5&&hr<9?.12*Math.sin((hr-5.5)/3.5*Math.PI):hr>=16&&hr<20?.16*Math.sin((hr-16)/4*Math.PI):0;return {night,warm}}
 function drawFence(){if(unlocked())return; // lockable iron gate at the pier, with rail posts and hinge
 for(let y=253;y<=301;y+=8){rect(195,y,3,8,"#39484a");rect(197,y,1,6,"#718180")}
 for(let y=254;y<=302;y+=24){rect(192,y,7,4,"#344247");rect(193,y,5,2,"#82908a")}
 rect(193,266,5,23,"#778784");rect(191,270,9,2,"#344247");rect(191,285,9,2,"#344247");
 rect(190,274,9,9,"#7b5d31");rect(191,275,7,6,"#e3bb5a");rect(193,277,2,3,"#684a32")}
 function cloud(t){if(mode()==="adventure")return;ctx.save();for(let k=0;k<3;k++){let x=(t*.006+190*k)%790-90,y=55+Math.sin(k*2)*65+k*85;ctx.globalAlpha=.07;rect(x,y,68,15,"#fff7cf");rect(x+8,y-8,39,8,"#fff7cf");rect(x+18,y-15,19,7,"#fff7cf");rect(x+58,y+3,15,8,"#fff7cf")}ctx.restore()}
 function drawFishing(t){const elapsed=(t-fishStart)/1000,cast=Math.min(1,elapsed/1.1),bob=Math.round(Math.sin(t*.008)*1.4),tipX=player.x-13-Math.round(cast*10),tipY=player.y-23-Math.round(Math.sin(cast*Math.PI)*10);ctx.strokeStyle="#624b36";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(player.x-3,player.y-13);ctx.lineTo(tipX,tipY);ctx.stroke();let bx=player.x-12-cast*28,by=player.y-2+bob;ctx.strokeStyle="#d5d3b4";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(tipX,tipY);ctx.lineTo(bx,by);ctx.stroke();rect(bx-2,by-2,4,3,"#f4e7c7");rect(bx-2,by+1,4,2,"#b75c46");let r=(t%1400)/1400*12;ctx.strokeStyle="rgba(211,239,211,"+(.7-r/17)+")";ctx.strokeRect(Math.round(bx-r),Math.round(by-r*.4),Math.round(r*2),Math.round(r*.8));}
 function cellArea(r,fill,stroke){
  rect(r.x,r.y,r.w,r.h,fill);ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.strokeRect(r.x+.5,r.y+.5,r.w-1,r.h-1);
  for(let x=r.x+Core.GRID_SIZE;x<r.x+r.w;x+=Core.GRID_SIZE)rect(x,r.y,1,r.h,stroke);
  for(let y=r.y+Core.GRID_SIZE;y<r.y+r.h;y+=Core.GRID_SIZE)rect(r.x,y,r.w,1,stroke);
 }
 function blueprint(){
  const g=Core.GRID_SIZE,x0=Math.max(0,Math.floor(cam.x/g)*g),y0=Math.max(0,Math.floor(cam.y/g)*g),x1=Math.min(W,cam.x+c.width+g),y1=Math.min(H,cam.y+c.height+g);
  rect(0,0,W,H,"rgba(9,44,75,.48)");
  for(let x=x0;x<=x1;x+=g)rect(x,y0,1,y1-y0,x%(g*4)===0?"rgba(156,230,255,.8)":"rgba(150,217,245,.42)");
  for(let y=y0;y<=y1;y+=g)rect(x0,y,x1-x0,1,y%(g*4)===0?"rgba(156,230,255,.8)":"rgba(150,217,245,.42)");
  for(const o of layout.filter(o=>o.objectId&&o.x>=x0-64&&o.x<=x1+64&&o.y>=y0-64&&o.y<=y1+64)){
   const picked=o.objectId===selected;cellArea(Core.gridFootprint(o.asset,o.x,o.y),picked?"rgba(255,221,96,.25)":"rgba(63,231,147,.22)",picked?"#ffe080":"#62efa8");
  }
  const o=state.objects?.find(o=>o.id===selected);
  if(hover&&hover.x>=0&&hover.x<W&&hover.y>=0&&hover.y<H){
   const f=o?Core.gridFootprint(o.item,hover.x,hover.y):{x:hover.x-g/2,y:hover.y-g/2,w:g,h:g};
   const ok=o?Core.canPlaceGrid(state,o,hover.x,hover.y):true;
   cellArea(f,ok?"rgba(64,239,157,.30)":"rgba(255,91,106,.40)",ok?"#91ffbc":"#ff7785");
   rect(hover.x-1,hover.y-1,3,3,"#fff7e2");
  }
 }
 function loop(t){let dt=Math.min(.05,(t-last)/1000||0);last=t;let vx=joy.x+(keys.has("d")||keys.has("arrowright")?1:0)-(keys.has("a")||keys.has("arrowleft")?1:0),vy=joy.y+(keys.has("s")||keys.has("arrowdown")?1:0)-(keys.has("w")||keys.has("arrowup")?1:0);moving=!blocked()&&Math.hypot(vx,vy)>.12;if(moving){let len=Math.max(1,Math.hypot(vx,vy));vx/=len;vy/=len;player.dir=Math.abs(vx)>Math.abs(vy)?(vx>0?"right":"left"):(vy>0?"down":"up");let speed=76;if(can(player.x+vx*speed*dt,player.y))player.x+=vx*speed*dt;if(can(player.x,player.y+vy*speed*dt))player.y+=vy*speed*dt;frame=[0,1,0,2][Math.floor(t/110)%4]}else frame=0;
 if($("#npcdialog").hidden)moveResidents(dt);
 const ambience=mode()==="menu"?1:mode()==="adventure"?.25:0, cx=player.x+ambience*Math.sin(t*.00023)*80,cy=player.y+ambience*Math.cos(t*.00019)*47;
 cam.x=Math.round(Math.max(-96,Math.min(W+96-c.width,cx-c.width/2)));cam.y=Math.round(Math.max(-96,Math.min(H+96-c.height,cy-c.height/2)));if(c.width>W)cam.x=Math.round((W-c.width)/2);if(c.height>H)cam.y=Math.round((H-c.height)/2);
 ctx.fillStyle="#5b7e48";ctx.fillRect(0,0,c.width,c.height);ctx.save();ctx.translate(-cam.x,-cam.y);
 // Integer-aligned 16px tiles: no fractional scaling or gaps between neighbors.
 for(let y=Math.floor(cam.y/16)*16;y<cam.y+c.height+16;y+=16)for(let x=Math.floor(cam.x/16)*16;x<cam.x+c.width+16;x+=16){
  const r=rand(x,y),terrain=coastTile(x,y),sea=terrain==="sea",beach=terrain==="sand";
  if(sea){draw("water"+((Math.floor(t/780)+Math.floor(r*3))%3),x,y);

  }else if(beach){draw("sand"+Math.floor(r*3),x,y);if(r>.86){rect(x+5,y+8,6,3,"#bba77c");rect(x+6,y+7,4,2,"#e9d4a6");rect(x+9,y+9,2,1,"#9d936e")}}
  else if(path(x+8,y+8)){draw("path"+Math.floor(r*3),x,y);
   if(!path(x-8,y+8))rect(x,y,1,16,"#8f8b59");if(!path(x+24,y+8))rect(x+15,y,1,16,"#8f8b59");
   if(!path(x+8,y-8))rect(x,y,16,1,"#8f8b59");if(!path(x+8,y+24))rect(x,y+15,16,1,"#8f8b59");
  }else{draw("grass"+Math.floor(r*5),x,y);if(r>.86){const sway=Math.sin(t*.002+x*.07+y*.06)>.25?1:-1;rect(x+5,y+11,1,3,"#4d8244");rect(x+5+sway,y+10,1,2,"#a0c275")}}
  for(const [rx,ry,rw,color] of coastRuns(x,y,terrain))rect(rx,ry,rw,1,color);
 }
 draw("lagoon",16,176);
 // Small ground details, stable by world coordinates. These remain below
 // objects and never reserve cells or affect navigation/build history.
 for(let y=Math.max(16,Math.floor(cam.y/24)*24);y<Math.min(H-12,cam.y+c.height+24);y+=24)for(let x=Math.max(16,Math.floor(cam.x/24)*24);x<Math.min(W-12,cam.x+c.width+24);x+=24){
  const v=rand(x+31,y+11);if(v<.79||path(x,y)||coast(x,y)!=="land"||((x-105)/77)**2+((y-275)/79)**2<1.1)continue;
  const px=x+Math.floor(v*5),py=y+Math.floor(rand(y,x)*5);
  if(v>.95){rect(px,py,6,3,"#608b49");rect(px+1,py-1,4,2,"#b0c574");rect(px+2,py,2,1,"#d9e0b3")}
  else{rect(px,py,1,4,"#4e8548");rect(px+2,py+1,1,3,"#5c944b");rect(px-1,py-1,3,1,v>.9?"#f6dc91":"#e3a6a4");rect(px+2,py,2,1,"#f8e8bb")}
 }

 // Ripples animate only inside the shared collision-water boundary.
 for(let y=224;y<331;y+=12)for(let x=58;x<154;x+=19){const r=rand(x,y),xx=x+Math.floor(Math.sin(t*.0015+r*8)*3);if(water(xx-4,y)&&water(xx+5,y)){rect(xx-3,y,7,1,"#61aeb8");rect(xx,y+1,4,1,"#438fa8")}}
 for(let i=0;i<6;i++){rect(152+i*9,265,8,23,"#7e7256");rect(153+i*9,266,7,19,"#b89562");rect(154+i*9,270,4,1,"#caa978")}
 for(let y=219;y<327;y+=20){let s=Math.sin(t*.002+y)>.1?1:-1;rect(38+(y%3)*6,y,2,7,"#457e4a");rect(41+(y%3)*6+s,y+2,2,5,"#457e4a")}
 drawFence();
 if(buildMode)blueprint();
 let objs=objects().filter(o=>o.x>=cam.x-90&&o.x<=cam.x+c.width+90&&o.y>=cam.y-40&&o.y<=cam.y+c.height+100);let pf=moving?frame:0;objs.push({x:player.x,y:player.y,asset:"player_"+player.dir+"_"+pf,character:true,bob:fishing?0:moving?Math.floor(t/110)%2:Math.floor(t/650)%2},...residents.filter(r=>r.x>=cam.x-40&&r.x<=cam.x+c.width+40&&r.y>=cam.y-20&&r.y<=cam.y+c.height+40).map(r=>({x:r.x,y:r.y,asset:"npc_"+r.dir+"_"+(r.moving?[0,1,0,2][Math.floor(t/155)%4]:0),character:true,bob:r.moving?Math.floor(t/150)%2:Math.floor(t/700)%2})));objs.sort((a,b)=>a.y-b.y);
 for(let o of objs){let i=sprites[o.asset];if(i?.complete&&i.naturalWidth){let x=Math.round(o.x-i.width/2),y=Math.round(o.y-i.height);if(["tree","goldtree"].includes(o.asset)){let sway=Math.round(Math.sin(t*.0016+o.x)*1);ctx.drawImage(i,0,0,i.width,40,x+sway,y,i.width,40);ctx.drawImage(i,0,40,i.width,i.height-40,x,y+40,i.width,i.height-40)}else draw(o.asset,x,y-(o.bob||0));if(o.asset==="fountain"){let z=Math.floor(t/160)%5;rect(o.x-3+z,o.y-31-z,2,2,"#e2f2d0");rect(o.x+5-z,o.y-23-z,2,2,"#d6f1e5")}if(o.level>1){for(let k=0;k<o.level-1;k++){rect(o.x-6+k*7,o.y-i.height-5,5,6,"#6b513a");rect(o.x-5+k*7,o.y-i.height-5,3,4,"#f2d178")}}}}
 if(fishing)drawFishing(t);
 if(buildMode){
  // Only purchased/editable objects get colored outlines and badges.
  for(const o of objs.filter(o=>o.objectId)){
   let i=sprites[o.asset],w=i?.width||32,h=i?.height||32,color=o.objectId===selected?"#ffe080":"#62efa8";
   rect(o.x-w/2,o.y-h,w,h,o.objectId===selected?"rgba(255,224,128,.13)":"rgba(98,239,168,.12)");
   ctx.strokeStyle=color;ctx.lineWidth=1;ctx.strokeRect(o.x-w/2-1,o.y-h-1,w+2,h+2);
   rect(o.x-5,o.y-h-9,10,6,color);rect(o.x-3,o.y-h-7,6,2,"#174b3b");
  }
  const o=state.objects?.find(o=>o.id===selected);
  if(o&&hover&&hover.x>=0&&hover.x<W&&hover.y>=0&&hover.y<H){let i=sprites[o.item],ok=Core.canPlaceGrid(state,o,hover.x,hover.y);ctx.save();ctx.globalAlpha=.65;draw(o.item,hover.x-(i?.width||32)/2,hover.y-(i?.height||32));ctx.restore();ctx.strokeStyle=ok?"#91ffbc":"#ff7785";ctx.lineWidth=1;ctx.strokeRect(hover.x-(i?.width||32)/2,hover.y-(i?.height||32),(i?.width||32),(i?.height||32));}
 }
 let {night,warm}=lights();if(!buildMode){if(night>0){rect(0,0,W,H,"rgba(25,37,82,"+night+")");for(let o of objs.filter(o=>["lamp","cottage","shop","house","hall","castle"].includes(o.asset))){let iy=o.asset==="lamp"?o.y-34:o.y-27;rect(o.x-12,iy-7,24,17,"rgba(247,190,91,"+(night*.27)+")");rect(o.x-4,iy-3,8,8,"rgba(255,218,133,"+(night*.56)+")")}}if(warm)rect(0,0,W,H,"rgba(251,152,66,"+warm+")");cloud(t);}
 updateTarget();if(near&&!blocked()){let h=near.kind==="npc"?31:near.kind==="fishing"?18:Math.min(36,sprites[near.asset]?.height||22);let bob=Math.round(Math.sin(t*.005)*2);let x=near.x,y=near.y-h-10+bob;rect(x-6,y,12,7,"#f8e9bf");rect(x-2,y+7,4,2,"#f8e9bf");for(let k=0;k<3;k++)rect(x-4+k*3,y+3,2,2,"#566b50")}
 ctx.restore();requestAnimationFrame(loop)}
 requestAnimationFrame(loop);
 return {setBuild(on,id=null){buildMode=on;selected=id;hover=null;clearControl();updateTarget()},setState(s){state=s;rebuild();if(fishing&&(!unlocked()||s.active))stopFishing()},setMode(){clearControl();if(mode()!=="village")stopFishing();updateTarget()},player,startFishing,stopFishing,nearest,stats:()=>({...Core.villageSize(state.buildings,state.mapHomes),population:residents.map(({x,y,id})=>({x,y,id})),homeLocations:layout.filter(o=>["cottage","house"].includes(o.asset)).map(({x,y,asset})=>({x,y,asset}))})};
})();
