const Village=(()=>{
 const c=document.querySelector('#world'),ctx=c.getContext('2d',{alpha:false}),W=640,H=448;
 const sprites={}, names=[...Array.from({length:5},(_,i)=>"grass"+i),...Array.from({length:3},(_,i)=>"path"+i),...Array.from({length:3},(_,i)=>"water"+i),"tree","goldtree","cottage","shop","house","hall","castle","fountain","farm","lamp","flowers","bench"];
 for(const who of ["player","npc"])for(const d of ["down","up","left","right"])for(let f=0;f<3;f++)names.push(who+"_"+d+"_"+f);
 names.forEach(n=>{const i=new Image;i.src="assets/"+n+".png";sprites[n]=i});
 let player={x:320,y:342,dir:"up"},npc={x:275,y:300},keys=new Set,joy={x:0,y:0}, state={buildings:{}},last=0,moving=false,cam={x:0,y:0}, sceneTime="",frame=0;
 const rand=(x,y)=>{let n=Math.sin(x*127.1+y*311.7+12.8)*43758.5453;return n-Math.floor(n)};
 const trees=[];
 for(let y=27;y<H-10;y+=36)for(let x=18;x<W;x+=39){if(x<75||x>570||y<47||y>398||(x<145&&y<125)||(x>525&&y<150)){let v=rand(x,y);if(v>.2)trees.push({x:x+Math.floor(v*11),y:y+Math.floor(v*8),asset:v>.85?"goldtree":"tree",solid:true})}}
 const decorative=[{x:217,y:174,asset:"flowers"},{x:359,y:175,asset:"flowers"},{x:375,y:325,asset:"flowers"},{x:245,y:328,asset:"flowers"},{x:181,y:300,asset:"bench"},{x:290,y:186,asset:"lamp"},{x:351,y:186,asset:"lamp"},{x:290,y:322,asset:"lamp"},{x:351,y:322,asset:"lamp"},{x:98,y:315,asset:"tree",solid:true},{x:550,y:325,asset:"tree",solid:true},{x:235,y:115,asset:"tree",solid:true},{x:408,y:114,asset:"goldtree",solid:true},{x:156,y:365,asset:"flowers"}];
 const starter=[{x:226,y:211,asset:"cottage",solid:true},{x:400,y:211,asset:"house",solid:true}];
 const water=(x,y)=>{let q=((x-105)/77)**2+((y-275)/79)**2;return q<.69};
 const path=(x,y)=>((x>292&&x<348&&y>82&&y<412)||(y>228&&y<274&&x>170&&x<558)||(y>180&&y<208&&x>205&&x<510)||(y>324&&y<348&&x>175&&x<510));
 function objects(){return [...trees,...decorative,...starter,...Core.items.filter(i=>state.buildings[i.id]).map(i=>({...i,level:state.buildings[i.id],solid:["cottage","shop","house","hall","castle","farm","fountain"].includes(i.id)}))]}
 function can(x,y){if(x<12||x>W-12||y<26||y>H-10||water(x,y))return false;return !objects().some(o=>o.solid&&Math.abs(x-o.x)<(["tree","goldtree"].includes(o.asset)?8:o.asset==="farm"?23:25)&&y>o.y-12&&y<o.y+5)}
 function resize(){let b=c.getBoundingClientRect(),scale=Math.max(1.25,Math.min(2.4,b.width/320,b.height/210));c.width=Math.max(1,Math.floor(b.width/scale));c.height=Math.max(1,Math.floor(b.height/scale));ctx.imageSmoothingEnabled=false}
 window.addEventListener("resize",resize);resize();
 function draw(n,x,y,w,h){let i=sprites[n];if(i?.complete&&i.naturalWidth)ctx.drawImage(i,Math.round(x),Math.round(y),w||i.width,h||i.height)}
 const blocked=()=>!document.querySelector("#panelback").hidden||!document.querySelector("#syncveil").hidden;
 window.addEventListener("keydown",e=>{if(e.target.matches("input,textarea"))return;const k=e.key.toLowerCase();if(["arrowup","arrowdown","arrowleft","arrowright","w","a","s","d"," "].includes(k))e.preventDefault();keys.add(k);if(k==="e"&&!blocked())interact()});window.addEventListener("keyup",e=>keys.delete(e.key.toLowerCase()));window.addEventListener("blur",()=>{keys.clear();joy={x:0,y:0}});
 const js=document.querySelector("#joystick"),stick=document.querySelector("#stick");
 function setJoy(e){const r=js.getBoundingClientRect();let dx=(e.clientX-r.left-r.width/2)/30,dy=(e.clientY-r.top-r.height/2)/30,l=Math.max(1,Math.hypot(dx,dy));joy={x:dx/l,y:dy/l};stick.style.transform="translate("+joy.x*26+"px,"+joy.y*26+"px)"}
 js.addEventListener("pointerdown",e=>{js.setPointerCapture(e.pointerId);setJoy(e)});js.addEventListener("pointermove",e=>{if(js.hasPointerCapture(e.pointerId))setJoy(e)});for(let ev of ["pointerup","pointercancel","lostpointercapture"])js.addEventListener(ev,()=>{joy={x:0,y:0};stick.style.transform=""});
 function interact(){if(Math.hypot(player.x-npc.x,player.y-npc.y)<55)window.gameTalk?.();else window.gameNotice?.("info","마을 주민","주민에게 조금 더 가까이 다가가 보세요.")}
 document.querySelector("#talk").onclick=interact;c.addEventListener("click",e=>{let r=c.getBoundingClientRect(),x=(e.clientX-r.left)*c.width/r.width+cam.x,y=(e.clientY-r.top)*c.height/r.height+cam.y;if(Math.hypot(x-npc.x,y-npc.y)<20)interact()});
 function lights(){let date=new Date,hr=date.getHours()+date.getMinutes()/60,label=hr>=6&&hr<9?"아침":hr>=9&&hr<17?"낮":hr>=17&&hr<19?"저녁":"밤";const time=label+" · "+date.toLocaleTimeString("ko-KR",{hour:"2-digit",minute:"2-digit",hour12:false});if(time!==sceneTime){sceneTime=time;document.querySelector("#worldtime").textContent=time;}
 const night=hr<5.5||hr>=19.5?0.48:hr<8?0.48*(8-hr)/2.5:hr>16.5?0.48*(hr-16.5)/3:0;const warm=hr>=5.5&&hr<9?.12*Math.sin((hr-5.5)/3.5*Math.PI):hr>=16&&hr<20?.16*Math.sin((hr-16)/4*Math.PI):0;return {night,warm}}
 function loop(t){let dt=Math.min(0.05,(t-last)/1000||0);last=t;let vx=joy.x+(keys.has("d")||keys.has("arrowright")?1:0)-(keys.has("a")||keys.has("arrowleft")?1:0),vy=joy.y+(keys.has("s")||keys.has("arrowdown")?1:0)-(keys.has("w")||keys.has("arrowup")?1:0);moving=!blocked()&&Math.hypot(vx,vy)>.12;if(moving){let len=Math.max(1,Math.hypot(vx,vy));vx/=len;vy/=len;player.dir=Math.abs(vx)>Math.abs(vy)?(vx>0?"right":"left"):(vy>0?"down":"up");let speed=76;if(can(player.x+vx*speed*dt,player.y))player.x+=vx*speed*dt;if(can(player.x,player.y+vy*speed*dt))player.y+=vy*speed*dt;frame=Math.floor(t/125)%3}else frame=0;
 cam.x=Math.round(Math.max(0,Math.min(W-c.width,player.x-c.width/2)));cam.y=Math.round(Math.max(0,Math.min(H-c.height,player.y-c.height/2)));
 if(c.width>W)cam.x=Math.round((W-c.width)/2);if(c.height>H)cam.y=Math.round((H-c.height)/2);
 ctx.fillStyle="#5b7e48";ctx.fillRect(0,0,c.width,c.height);ctx.save();ctx.translate(-cam.x,-cam.y);
 for(let y=0;y<H;y+=16)for(let x=0;x<W;x+=16){let r=rand(x,y),q=((x+8-105)/77)**2+((y+8-275)/79)**2;if(q<.86){draw("water"+((Math.floor(t/650)+Math.floor(r*3))%3),x,y);if(q>.65){ctx.fillStyle="#779c77";ctx.fillRect(x,y,16,2);ctx.fillStyle="#a2b888";ctx.fillRect(x,y,3,3)}}else if(path(x+8,y+8)){draw("path"+Math.floor(r*3),x,y)}else draw("grass"+Math.floor(r*5),x,y)}
 // hand drawn stepping stones, reeds and bridge
 for(let i=0;i<5;i++){ctx.fillStyle="#7e7256";ctx.fillRect(152+i*9,265,8,23);ctx.fillStyle="#b89562";ctx.fillRect(153+i*9,266,7,19)}
 for(let y=219;y<327;y+=20){ctx.fillStyle="#457e4a";ctx.fillRect(46+(y%3)*6,y,2,7);ctx.fillRect(49+(y%3)*6,y+2,2,5)}
 let objs=objects();objs.push({x:player.x,y:player.y,asset:"player_"+player.dir+"_"+frame},{x:npc.x,y:npc.y,asset:"npc_down_"+(Math.floor(t/1100)%2)});objs.sort((a,b)=>a.y-b.y);for(let o of objs){let i=sprites[o.asset];if(i?.complete&&i.naturalWidth){draw(o.asset,o.x-i.width/2,o.y-i.height);if(o.level>1){for(let k=0;k<o.level-1;k++){ctx.fillStyle="#6b513a";ctx.fillRect(Math.round(o.x-6+k*7),Math.round(o.y-i.height-5),5,6);ctx.fillStyle="#f2d178";ctx.fillRect(Math.round(o.x-5+k*7),Math.round(o.y-i.height-5),3,4)}}}}
 let {night,warm}=lights();if(night>0){ctx.fillStyle="rgba(25,37,82,"+night+")";ctx.fillRect(0,0,W,H);for(let o of objs.filter(o=>["lamp","cottage","shop","house","hall","castle"].includes(o.asset))){let iy=o.asset==="lamp"?o.y-34:o.y-27;ctx.fillStyle="rgba(247,190,91,"+(night*.27)+")";ctx.fillRect(o.x-12,iy-7,24,17);ctx.fillStyle="rgba(255,218,133,"+(night*.56)+")";ctx.fillRect(o.x-4,iy-3,8,8)}}
 if(warm){ctx.fillStyle="rgba(251,152,66,"+warm+")";ctx.fillRect(0,0,W,H)}
 if(Math.hypot(player.x-npc.x,player.y-npc.y)<55){ctx.fillStyle="#f7e9bf";ctx.fillRect(npc.x-8,npc.y-39,16,9);ctx.fillRect(npc.x-2,npc.y-30,4,2);ctx.fillStyle="#5e694e";for(let k=0;k<3;k++)ctx.fillRect(npc.x-5+k*4,npc.y-35,2,2)}
 ctx.restore();requestAnimationFrame(loop)}
 requestAnimationFrame(loop);
 return {setState(s){state=s},player};
})();
