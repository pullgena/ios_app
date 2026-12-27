"use strict";
const $=s=>document.querySelector(s), esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const STORE="village-adventure-v1", native=window.webkit?.messageHandlers?.village;
// Choose the freshest valid local/native snapshot; keep the v0.1 storage key.
let db;try{let candidates=[];for(let raw of [window.__NATIVE_SAVE,(()=>{try{return localStorage.getItem(STORE)}catch{return null}})()]){try{let v=JSON.parse(raw||"null");if(v&&Array.isArray(v.events))candidates.push(v)}catch{}}db=candidates.sort((a,b)=>(b.savedAt||0)-(a.savedAt||0)||b.events.length-a.events.length)[0]}catch{}
if(!db||!Array.isArray(db.events))db={events:[],settings:{url:location.protocol.startsWith("http")?location.origin:"",key:"",notify:"20:00"},profiles:{}};
db.settings??={url:"",key:"",notify:"20:00"};db.profiles??={};db.settings.music??=true;db.settings.volume??=.32;
if(!native&&location.protocol.startsWith("http")&&!db.settings.url)db.settings.url=location.origin;
let state=Core.calc(db.events),panel=null,syncBusy=false,syncAgain=false,online=false,lastError="",lastSynced=0,storageError=false;
let entered=!!state.active,building=false,buildSelection=null;
const bgm=$("#bgm");
function applyMusic(){bgm.volume=Math.max(0,Math.min(1,Number(db.settings.volume)||0));if(db.settings.music&&!document.hidden)bgm.play().catch(()=>{});else bgm.pause()}
window.addEventListener("pointerdown",()=>{if(bgm.paused&&db.settings.music)applyMusic()},{passive:true});
window.addEventListener("keydown",()=>{if(bgm.paused&&db.settings.music)applyMusic()});
$("#play").onclick=()=>{entered=true;update();applyMusic();navigator.storage?.persist?.().catch(()=>{})};$("#returnmenu").onclick=()=>{if(state.active)return;entered=false;endBuild();Village.stopFishing();update()};
function persist(){db.savedAt=Date.now();let raw=JSON.stringify(db),ok=false;try{localStorage.setItem(STORE,raw);ok=true}catch{}if(native){try{native.postMessage({type:"save",data:raw});ok=true}catch{}}if(!ok){storageError=true;notice("error","기기 저장 실패","저장 공간을 확인하세요. 이번 변경을 취소합니다.");return false}storageError=false;return true}
const palette={success:["#258653","#ecf5e8","check"],warning:["#b97826","#fff2da","warning"],error:["#bb4541","#fce9e4","error"],info:["#447f9d","#e6f1f3","info"],reward:["#a77b27","#fff1ce","trophy"]};
function notice(kind,title,detail){const [color,bg,icon]=palette[kind]||palette.info,stack=$("#toaststack");while(stack.children.length>=10)stack.firstElementChild.remove();const node=document.createElement("div");node.className="toast";node.style.setProperty("--toast-color",color);node.style.setProperty("--toast-bg",bg);node.innerHTML='<img src="assets/'+icon+'.png" alt=""><div><b>'+esc(title)+'</b><small>'+esc(detail)+'</small></div>';stack.append(node);setTimeout(()=>{node.classList.add("out");setTimeout(()=>node.remove(),230)},2500)}
window.gameNotice=notice;
const date=v=>new Date(v).toLocaleString("ko-KR",{year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hour12:false});
function update(){
 state=Core.calc(db.events);if(state.active)entered=true;
 const mode=state.active?"adventure":entered?"village":"menu",game=$("#game"),previous=game.dataset.mode;
 if(previous!==mode){if(mode!=="village"&&building)endBuild();game.dataset.mode=mode;Village.setMode();if(mode==="adventure"||previous==="adventure")close()}
 Village.setState(state);
 $("#adventure").hidden=mode!=="adventure";$("#day").innerHTML=(state.active?.days??0)+"<span>일</span>";$("#daylabel").textContent="모험 중...";$("#goaltext").textContent=state.goal;$("#coins").textContent=state.coins;const village=Core.villageSize(state.buildings);$("#villagepopulation").textContent="집 "+village.houses+"채 · 주민 "+village.residents+"명";
 $("#startarea").hidden=!!state.active;refreshDailyControls();$("#reset").disabled=!state.active;
 $("#status").textContent=online?"● 서버 연결됨":syncBusy?"● 연결 중":"● 오프라인";$("#status").className="status "+(online?"":syncBusy?"connecting":"offline");
 $("#adventure-status").textContent=online?"서버와 연결됨 · 기록이 자동으로 저장됩니다":syncBusy?"기기에 저장됨 · 서버 확인 중":"오프라인 · 기기에 안전하게 기록됩니다";
 if(building){if(buildSelection&&!state.objects.some(o=>o.id===buildSelection)){buildSelection=null;Village.setBuild(true,null)}refreshBuild()}
 if(panel&&["shop","inventory","achievements","history"].includes(panel))showPanel(panel);
}
function actionTime(){return Math.max(Date.now(),...db.events.slice(-1).map(e=>e.at+1))}
function make(type,data){return{id:Core.uid(),type,data,at:actionTime()}}
function mergeTabRecords(){
 try{
  const saved=JSON.parse(localStorage.getItem(STORE)||"null");
  if(!saved||!Array.isArray(saved.events)||saved.settings?.url!==db.settings.url||saved.settings?.key!==db.settings.key)return;
  const merged=Core.merge(db.events,saved.events);if(merged.length>db.events.length){db.events=merged;persist();update()}
 }catch{}
}
window.addEventListener("storage",e=>{if(e.key===STORE)mergeTabRecords()});
function refreshDailyControls(){
 const d=Core.dailyAvailability(state,actionTime()),a=$("#add"),c=$("#cancel");
 a.disabled=!d.add;c.disabled=!d.cancel;
 a.title=d.add?"오늘 1일 추가 가능":d.added?"오늘 추가 완료 · 내일 00:00":"추가 불가";
 c.title=d.cancel?"오늘 1일 취소 가능":d.cancelled?"오늘 취소 완료 · 내일 00:00":"취소할 일수가 없어요";
 const label="오늘 추가 "+(d.added?"완료":d.add?"가능":"불가")+" · 취소 "+(d.cancelled?"완료":d.cancel?"가능":"불가")+" · 매일 00:00 초기화 (한국 시간)";if($("#daily-status").textContent!==label)$("#daily-status").textContent=label;
}
function messageEvent(key){const pool=MessagePools[key],used=state.messages[key]||[],cycle=used.slice(used.length-used.length%pool.length),last=used.at(-1);let choices=pool.map((_,i)=>i).filter(i=>!cycle.includes(i)&&i!==last);if(!choices.length)choices=pool.map((_,i)=>i).filter(i=>!cycle.includes(i));const index=key==="first"&&!used.length?0:choices[Math.floor(Math.random()*choices.length)];return {event:make("message",{key,index}),text:pool[index]}}
function commit(type,data,opts={}){const before=db.events,old=state,action=make(type,data);let events=[action],msg=opts.detail||"";if(opts.key){let m=messageEvent(opts.key);m.event.at=action.at+1;events.push(m.event);msg=m.text}db.events=Core.merge(db.events,events);if(!persist()){db.events=before;update();return false}update();if(!state.applied.has(action.id)){notice("warning","변경할 수 없어요","현재 기록 또는 코인 잔액을 확인하세요.");return false}notice(opts.kind||"success",opts.title||"기록 저장 완료",msg||"기기에 안전하게 기록했어요.");for(let a of Core.awards)if(!old.achievements[a.id]&&state.achievements[a.id])notice("reward","업적 달성!",a.name+" · +"+a.bonus+" 코인");sync(!opts.background);return true}
function start(){if(state.active)return;endBuild();Village.stopFishing();commit("start",{run:state.history.length+1},{title:"새로운 모험",detail:"0일차부터 새로운 모험을 시작합니다.",kind:"info"})}
$("#start").onclick=start;$("#add").onclick=()=>{mergeTabRecords();let a=state.active;if(!a)return;if(!Core.dailyAvailability(state,actionTime()).add){refreshDailyControls();notice("warning","오늘 일수 추가 완료","내일 00:00부터 다시 1일 추가할 수 있어요.");return}let n=a.days+1,key=n===1?"first":n<7?"early":n<30?"mid":n<100?"long":"epic";commit("add",{run:a.run,epoch:a.epoch,target:n,daily:1},{key,title:n+"일 달성 · +10 코인"})};
$("#cancel").onclick=()=>{mergeTabRecords();let a=state.active;if(!a?.days)return;if(!Core.dailyAvailability(state,actionTime()).cancel){refreshDailyControls();notice("warning","오늘 일수 취소 완료","내일 00:00부터 다시 1일 취소할 수 있어요.");return}commit("cancel",{run:a.run,epoch:a.epoch,daily:1},{key:"cancel",title:"일수 취소",kind:"info"})};
$("#reset").onclick=()=>{let a=state.active;if(!a)return;show("confirm","모험 종료",'<p class="learn">현재 <b>'+a.days+'일</b>의 모험을 종료할까요?<br>종료 날짜와 달성 일수가 기록됩니다. 코인·건축물·업적은 보존됩니다.</p><div class="buttonrow"><button class="pixel" id="noreset">계속 모험하기</button><button class="pixel danger" id="yesreset">모험 종료</button></div>');$("#noreset").onclick=close;$("#yesreset").onclick=()=>{close();commit("reset",{run:a.run},{key:"reset",title:"모험 기록 보관",kind:"warning"})}};
function show(type,title,html){panel=type;$("#paneltitle").textContent=title;$("#panelbody").innerHTML=html;$("#panelback").hidden=false}
function close(){panel=null;$("#panelback").hidden=true}
$("#closepanel").onclick=close;$("#panelback").addEventListener("click",e=>{if(e.target===$("#panelback"))close()});window.addEventListener("keydown",e=>{if(e.key==="Escape"){if(panel)close();else if(buildSelection){buildSelection=null;Village.setBuild(true,null);refreshBuild()}else if(building)endBuild()}});
function buyItem(id){
 const i=Core.items.find(x=>x.id===id);if(!i||state.active)return false;const l=Core.ownedCount(state,id);
 if(l>=i.limit)return false;if(state.coins<i.price*(l+1)){notice("warning","코인이 부족해요","목표를 달성하여 코인을 획득하세요.");return false}
 return commit(id==="fishing"?"buy":"purchase",{item:i.id,level:l+1},{title:id==="fishing"?"낚시터 개방 완료":"인벤토리에 구매 완료",detail:id==="fishing"?"철창이 열렸어요. 이제 낚시터를 이용할 수 있어요!":i.name+" · 건설 모드에서 원하는 위치에 설치하세요.",kind:"reward"});
}
const itemOf=o=>Core.items.find(i=>i.id===o.item);
function refreshBuild(){
 const o=state.objects.find(o=>o.id===buildSelection);
 $("#buildbar").hidden=!building;$("#buildhint").textContent=o?itemOf(o).name+" · 원하는 칸을 클릭/터치하세요.": "초록색 물건을 눌러 이동·회수·판매하세요.";
 $("#buildcancel").hidden=!o;
}
function beginBuild(id=null){
 if(state.active||$("#game").dataset.mode!=="village")return;
 close();document.activeElement?.blur?.();Village.stopFishing();building=true;buildSelection=id;$("#game").classList.add("building");Village.setBuild(true,id);refreshBuild();
}
function endBuild(){
 if(!building)return;
 document.activeElement?.blur?.();building=false;buildSelection=null;$("#game").classList.remove("building");Village.setBuild(false);refreshBuild();
}
$("#buildtoggle").onclick=()=>building?endBuild():beginBuild();
$("#buildinventory").onclick=()=>showPanel("inventory");
$("#buildexit").onclick=endBuild;
$("#buildcancel").onclick=()=>beginBuild();
function actObject(type,id,x,y){
 const o=state.objects.find(o=>o.id===id);if(!o||state.active)return false;
 const name=itemOf(o).name;
 if(type==="sell"&&!window.confirm(name+"을(를) "+Core.salePrice(o)+" 코인에 판매할까요?"))return false;
 if((type==="place"||type==="move")&&!Core.canPlaceGrid(state,o,x,y)){notice("warning","이곳에는 설치할 수 없어요","빈 칸을 선택하세요. 물, 시설, 다른 물건의 사용 칸과 겹칠 수 없어요.");return false}
 const data={object:id,rev:o.rev};if(type==="place"||type==="move"){data.x=x;data.y=y;data.grid=Core.GRID_SIZE}
 const titles={place:"설치 완료",move:"이동 완료",store:"인벤토리에 보관 완료",sell:"판매 완료"};
 return commit(type,data,{title:titles[type],detail:name+(type==="sell"?" · +"+Core.salePrice(o)+" 코인":""),background:true});
}
window.gamePlace=(id,x,y)=>{const o=state.objects.find(o=>o.id===id);if(building&&buildSelection===id&&o&&actObject(o.x===null?"place":"move",id,x,y))beginBuild()};
window.gameBuildSelect=id=>{
 const o=state.objects.find(o=>o.id===id);if(!building||!o||o.x===null)return;
 show("buildobject",itemOf(o).name,'<div class="item"><img src="assets/'+o.item+'.png" alt=""><div><b>'+esc(itemOf(o).name)+'</b><small>설치됨 · 판매가 '+Core.salePrice(o)+' 코인</small></div></div><div class="buttonrow"><button class="pixel primary" id="objmove">옮기기</button><button class="pixel" id="objstore">인벤토리에 넣기</button><button class="pixel danger" id="objsell">판매하기</button></div>');
 $("#objmove").onclick=()=>beginBuild(id);$("#objstore").onclick=()=>{if(actObject("store",id))beginBuild()};$("#objsell").onclick=()=>{if(actObject("sell",id))beginBuild()};
};
function showPanel(type){if(type==="connect"){showConnection();return}if(state.active)return;
 if(type==="shop"){show(type,"마을 상점",'<div class="summary"><span>구매한 물건은 인벤토리에 보관됩니다</span><strong>보유 코인 '+state.coins+'</strong></div><div class="buttonrow"><button class="pixel" id="shopinventory">인벤토리 열기</button></div>'+Core.items.map(i=>{let l=Core.ownedCount(state,i.id),p=i.price*(l+1);return '<div class="item"><img src="assets/'+i.asset+'.png" alt=""><div><b>'+i.name+'</b><small>'+(i.id==="fishing"?(l?"낚시 가능":"철창을 열고 낚시를 즐겨요"):"보유 "+l+"/"+i.limit+" · "+(["house","cottage"].includes(i.id)?"설치 시 주민 +2":"인벤토리에 추가"))+'</small></div><button class="pixel '+(state.coins>=p&&l<i.limit?"primary":"")+'" data-buy="'+i.id+'" '+(l>=i.limit||state.coins<p?"disabled":"")+'>'+(l>=i.limit?(i.id==="fishing"?"개방 완료":"보유 한도"):p+" 코인")+'</button></div>'}).join(""));document.querySelectorAll("[data-buy]").forEach(b=>b.onclick=()=>buyItem(b.dataset.buy));$("#shopinventory").onclick=()=>showPanel("inventory");}
 else if(type==="inventory"){
  const stored=state.objects.filter(o=>o.x===null);
  show(type,"건설 인벤토리",'<div class="summary"><strong>보관 '+stored.length+'개</strong><span>보유 코인 '+state.coins+'</span></div><div class="buttonrow"><button class="pixel primary" id="inventorybuild">건설 모드 열기</button><button class="pixel" id="inventoryshop">상점</button></div>'+(stored.length?stored.map(o=>'<div class="item inventoryitem"><img src="assets/'+o.item+'.png" alt=""><div><b>'+esc(itemOf(o).name)+(o.quantity>1?" Lv."+o.quantity:"")+'</b><small>판매가 '+Core.salePrice(o)+' 코인</small><div class="buttonrow"><button class="pixel primary" data-place="'+esc(o.id)+'">설치</button><button class="pixel danger" data-sell="'+esc(o.id)+'">판매</button></div></div></div>').join(""):'<p class="muted">보관 중인 물건이 없습니다. 상점에서 구매하거나 설치된 물건을 회수하세요.</p>'));
  $("#inventorybuild").onclick=()=>beginBuild();$("#inventoryshop").onclick=()=>showPanel("shop");
  document.querySelectorAll("[data-place]").forEach(b=>b.onclick=()=>beginBuild(b.dataset.place));document.querySelectorAll("[data-sell]").forEach(b=>b.onclick=()=>actObject("sell",b.dataset.sell));
 }
 else if(type==="achievements"){show(type,"모험 업적",'<div class="summary"><strong>'+Object.keys(state.achievements).length+' / '+Core.awards.length+' 달성</strong><span>최고 '+state.best+'일</span></div>'+Core.awards.map(a=>'<div class="item" style="opacity:'+(state.achievements[a.id]?1:.61)+'"><img src="assets/trophy.png" alt=""><div><b>'+a.name+'</b><small>'+a.desc+' · +'+a.bonus+' 코인'+(state.achievements[a.id]?'<br>'+date(state.achievements[a.id]):"")+'</small></div><small>'+(state.achievements[a.id]?"획득":"미달성")+'</small></div>').join(""))}
 else if(type==="history"){show(type,"모험 기록",'<div class="summary"><strong>최고 '+state.best+'일</strong><span>종료 '+state.history.length+'회</span></div>'+(state.active?'<div class="item"><img src="assets/calendar.png" alt=""><div><b>모험 '+state.active.run+' · '+state.active.days+'일</b><small>'+date(state.active.start)+' 시작 · 진행 중</small></div></div>':"")+(state.history.length?state.history.slice().reverse().map(h=>'<div class="item"><img src="assets/calendar.png" alt=""><div><b>모험 '+h.run+' · '+h.days+'일</b><small>시작 '+date(h.start)+'<br>종료 '+date(h.end)+'</small></div></div>').join(""):'<p class="muted">종료된 모험 기록이 없어요.</p>')+'<div class="sectionlabel">코인 내역</div>'+state.ledger.slice(-30).reverse().map(x=>'<div class="item"><div><b>'+esc(x.why)+'</b><small>'+date(x.at)+'</small></div><strong>'+(x.amount>0?"+":"")+x.amount+'</strong></div>').join(""))}
 else if(type==="settings"){show(type,"설정",'<label class="field">나의 목표<input id="goalinput" maxlength="80" placeholder="목표는 나중에 정해도 돼요" value="'+esc(state.goal)+'"></label><button class="pixel" id="savegoal">목표 저장</button><div class="sectionlabel">기기 동기화</div><button class="pixel primary" id="connectsettings"><img src="assets/antenna.png" alt="">서버 연결 / 연결 코드</button><p class="muted">'+(lastSynced?"최근 동기화 "+date(lastSynced):"연결 코드를 한 번만 입력하면 자동으로 동기화해요.")+'</p><div class="sectionlabel">매일 알림 (iOS)</div><label class="field">알림 시간<input type="time" id="notifytime" value="'+esc(db.settings.notify||"20:00")+'"></label><button id="savenotify" class="pixel">알림 설정</button><div class="sectionlabel">배경 음악</div><div class="soundsettings"><label><input type="checkbox" id="musicenabled" '+(db.settings.music?"checked":"")+'> BGM</label><input type="range" id="musicvolume" min="0" max="100" step="1" value="'+Math.round(db.settings.volume*100)+'"><output id="volumevalue">'+Math.round(db.settings.volume*100)+'%</output></div><div class="sectionlabel">백업</div><button id="backup" class="pixel">기록 JSON 내보내기</button><p class="muted">v0.3.4 · 목표당 +10 코인 · 격자형 건설 모드</p>');
 $("#musicenabled").onchange=()=>{db.settings.music=$("#musicenabled").checked;persist();applyMusic()};$("#musicvolume").oninput=()=>{db.settings.volume=Number($("#musicvolume").value)/100;$("#volumevalue").textContent=$("#musicvolume").value+"%";applyMusic()};$("#musicvolume").onchange=persist;$("#savegoal").onclick=()=>{commit("goal",{value:$("#goalinput").value.trim()},{title:"목표 저장 완료",detail:"목표를 변경했어요."});close()};$("#connectsettings").onclick=showConnection;$("#savenotify").onclick=()=>{let time=$("#notifytime").value;if(!time)return;db.settings.notify=time;persist();if(native){native.postMessage({type:"notify",time});}else notice("info","iOS 알림","매일 알림은 설치된 iOS 앱에서 지원돼요.")};$("#backup").onclick=()=>{let raw=JSON.stringify({events:db.events,version:1},null,2);if(native){native.postMessage({type:"export",data:raw});return}let u=URL.createObjectURL(new Blob([raw],{type:"application/json"})),a=document.createElement("a");a.href=u;a.download="village-backup.json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};}
}
function randomKey(){const bytes=new Uint8Array(24);crypto.getRandomValues(bytes);return Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("")}
function applyConnection(url,key,{keepCurrent=false,quiet=false}={}){
 try{url=Core.normalAddress(url);Core.connectionCode(url,key)}catch{notice("warning","연결 정보를 확인하세요","올바른 서버 주소와 연결 코드가 필요해요.");return false}
 const old=JSON.parse(JSON.stringify(db)),oldId=db.settings.url+"|"+db.settings.key,newId=url+"|"+key;
 if(db.settings.key&&oldId!==newId){
   db.profiles[oldId]=db.events;
   db.events=keepCurrent?Core.merge(db.profiles[newId]||[],db.events):db.profiles[newId]||[];
 }
 db.settings.url=url;db.settings.key=key;
 if(!persist()){db=old;update();return false}
 online=false;lastError="";if(!quiet)close();update();sync(true);return true;
}
async function copyCode(input){
 const text=input.value;if(!text)return;
 try{if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(text);notice("success","연결 코드 복사","다른 기기에 붙여 넣으세요.");return}}catch{}
 input.focus();input.select();try{if(document.execCommand("copy")){notice("success","연결 코드 복사","다른 기기에 붙여 넣으세요.");return}}catch{}
 notice("info","연결 코드 선택","선택된 코드를 복사하여 다른 기기에 옮겨 주세요.");
}
let pairGeneration=0;
function bridgeRequest(message){
 return new Promise((resolve,reject)=>{const id=Core.uid(),timer=setTimeout(()=>{nativeCalls.delete(id);reject(Error("응답 시간 초과"))},10000);nativeCalls.set(id,r=>{clearTimeout(timer);if(r.ok)resolve(r.data);else reject(Error(r.error||"연결 실패"))});native.postMessage({...message,id})});
}
async function requestPair(url,action,key,code){
 const body=action==="create"?{}:{code};
 if(native)return bridgeRequest({type:"pair",url,action,key,code});
 const headers={"Content-Type":"application/json"};if(key)headers.Authorization="Bearer "+key;
 const ctl=new AbortController,timer=setTimeout(()=>ctl.abort(),8000);
 try{const res=await fetch(url+"/api/pair/"+action,{method:"POST",headers,body:JSON.stringify(body),cache:"no-store",signal:ctl.signal});
 if(!res.ok)throw Error(res.status===429?"시도 횟수가 너무 많아요. 잠시 후 다시 시도하세요.":res.status===404?"코드가 만료되었거나 서버가 달라요.":"서버 응답 오류");return await res.json()}finally{clearTimeout(timer)}
}
function showConnection(){
 const generation=++pairGeneration;let defaultUrl=db.settings.url||(!native&&location.protocol.startsWith("http")?location.origin:"");
 show("connect","기기 연결",'<div class="connectintro"><img src="assets/antenna.png" alt=""><div><b>'+(online?"서버에 연결되어 있어요":"5자리 코드로 간편 연결")+'</b><small>웹과 iOS에서 같은 모험 기록을 사용합니다.</small></div></div><div class="sectionlabel">다른 기기에서 받은 코드</div><label class="field">연결 코드<input id="pairinput" maxlength="5" placeholder="a7k2m" autocomplete="off" autocapitalize="none" spellcheck="false" inputmode="text"></label><button class="pixel primary" id="pairapply">연결하기</button><label class="field">서버 주소<input id="pairaddress" inputmode="url" autocapitalize="none" placeholder="서버 주소 (최초 한 번)" value="'+esc(defaultUrl)+'"></label>'+(native?'<div class="buttonrow"><button class="pixel" id="findserver">같은 Wi-Fi 서버 찾기</button></div><select id="pairservers" hidden aria-label="발견된 서버"></select><p class="muted" id="findstatus"></p>':'')+'<div class="sectionlabel">다른 기기 연결하기</div><button class="pixel" id="pairmake">5자리 코드 만들기</button><div id="pairresult" hidden><label class="field">연결 코드<input id="pairoutput" readonly spellcheck="false"></label><button class="pixel primary" id="paircopy">코드 복사</button><p id="pairtimer" class="muted"></p><p id="pairhint" class="muted"></p></div><details class="connectadvanced"><summary>기존 공유 키로 직접 연결 (고급)</summary><label class="field">서버 주소<input id="serverurl" inputmode="url" autocapitalize="none" value="'+esc(defaultUrl)+'"></label><label class="field">공유 키<input type="password" id="synckey" autocomplete="off" value="'+esc(db.settings.key)+'"></label><div class="buttonrow"><button class="pixel" id="newkey">새 키 만들기</button><button class="pixel primary" id="saveserver">직접 연결</button></div></details><p class="muted">연결은 한 번만 필요해요. 오프라인 기록은 그대로 보존됩니다.</p>');
 const current=()=>panel==="connect"&&generation===pairGeneration;
 const confirmKeep=(url,key)=>!(db.settings.key&&db.events.length&&(db.settings.url!==url||db.settings.key!==key))||window.confirm("현재 기록을 유지하고 새 연결과 합칠까요? 취소하면 연결을 변경하지 않아요.");
 $("#pairinput").oninput=e=>{$("#pairinput").value=$("#pairinput").value.toLowerCase().replace(/[^a-z0-9]/g,"").slice(0,5)};
 async function discover(){
  const btn=$("#findserver");if(!btn||btn.disabled)return;btn.disabled=true;$("#findstatus").textContent="같은 Wi-Fi에서 서버를 찾는 중...";
  try{const result=await bridgeRequest({type:"discover"});if(!current())return;const urls=(result.addresses||[]).filter(x=>{try{Core.normalAddress(x);return true}catch{return false}});
   if(urls.length===1){$("#pairaddress").value=urls[0];$("#findstatus").textContent="서버를 찾았어요! 5자리 코드를 입력하세요."}
   else if(urls.length>1){$("#pairservers").innerHTML='<option value="">사용할 서버를 선택하세요</option>'+urls.map(u=>'<option value="'+esc(u)+'">'+esc(u)+'</option>').join("");$("#pairservers").hidden=false;$("#findstatus").textContent="서버가 여러 개 있습니다. PC의 서버 주소와 일치하는 것을 선택하세요."}
   else $("#findstatus").textContent="서버를 찾지 못했어요. PC에 표시된 주소를 한 번 입력하세요.";
  }catch{if(current())$("#findstatus").textContent="자동 탐색을 사용할 수 없어요. 서버 주소를 직접 입력하세요."}finally{btn.disabled=false}
 }
 if(native){$("#findserver").onclick=discover;$("#pairservers").onchange=()=>{if($("#pairservers").value)$("#pairaddress").value=$("#pairservers").value};if(!defaultUrl)discover()}
 $("#pairapply").onclick=async()=>{
  const btn=$("#pairapply");let code=$("#pairinput").value.trim();if(!Core.validShortCode(code)){notice("warning","연결 코드 확인","영문 소문자와 숫자로 된 5자리를 입력하세요.");return}
  let url;try{url=Core.normalAddress($("#pairaddress").value)}catch{notice("warning","서버 주소 확인","같은 Wi-Fi에서 서버를 찾거나 서버 주소를 입력하세요.");return}
  if(db.settings.key&&db.events.length&&!window.confirm("현재 기록을 새 연결과 합칠까요?"))return;
  btn.disabled=true;
  try{let result=await requestPair(url,"redeem",null,code);if(!current())return;Core.connectionCode(url,result.key);applyConnection(url,result.key,{keepCurrent:true})}
  catch(e){if(current())notice("warning","연결하지 못했어요",String(e.message||e))}
  finally{btn.disabled=false}
 };
 $("#pairmake").onclick=async()=>{
  const btn=$("#pairmake");btn.disabled=true;
  try{
   const url=Core.normalAddress($("#pairaddress").value),key=db.settings.key||randomKey();
   if(db.settings.key&&db.settings.url&&Core.normalAddress(db.settings.url)!==url&&!window.confirm("다른 서버에서 현재 기록의 연결 코드를 만들까요?"))return;
   const result=await requestPair(url,"create",key);
   if(!current())return;if(!Core.validShortCode(result.code))throw Error("코드 응답이 올바르지 않아요.");
   if((!db.settings.key||db.settings.url!==url)&&!applyConnection(url,key,{keepCurrent:true,quiet:true}))return;
   $("#pairoutput").value=result.code;$("#pairresult").hidden=false;
   let shareUrl=url;
   if(!native&&location.protocol.startsWith("http")&&new URL(url).origin===location.origin&&["localhost","127.0.0.1","[::1]"].includes(new URL(url).hostname)){
    try{const res=await fetch(location.origin+"/api/connection",{cache:"no-store",signal:AbortSignal.timeout(3000)});if(res.ok){const info=await res.json();if(info.address)shareUrl=Core.normalAddress(info.address)}}catch{}
   }
   if(!current())return;$("#pairhint").textContent="자동 탐색이 안 되면 서버 주소: "+shareUrl;
   const deadline=Date.now()+Math.min(300,Number(result.expiresIn)||300)*1000;
   function tick(){if(!current()||$("#pairoutput").value!==result.code)return;let left=Math.max(0,Math.ceil((deadline-Date.now())/1000));$("#pairtimer").textContent=left?"1회 사용 · 남은 시간 "+Math.floor(left/60)+":"+String(left%60).padStart(2,"0"):"만료됨 · 새 코드를 만들어 주세요";if(left)setTimeout(tick,1000);else $("#pairoutput").value=""}tick();
  }catch(e){if(current())notice("warning","코드를 만들지 못했어요",String(e.message||"서버 주소를 확인하세요."))}finally{btn.disabled=false}
 };
 $("#paircopy").onclick=()=>copyCode($("#pairoutput"));
 $("#newkey").onclick=()=>{$("#synckey").value=randomKey();$("#synckey").type="text"};
 $("#saveserver").onclick=()=>{try{let url=Core.normalAddress($("#serverurl").value),key=$("#synckey").value.trim();Core.connectionCode(url,key);if(confirmKeep(url,key))applyConnection(url,key,{keepCurrent:true})}catch{notice("warning","주소와 키를 확인하세요","올바른 서버 주소와 16자 이상의 키가 필요해요.")}};
}
const editable=target=>!!target?.closest?.("input:not([type=range]):not([type=checkbox]):not([type=radio]),textarea,[contenteditable=true]");
document.addEventListener("selectstart",e=>{if(!editable(e.target))e.preventDefault()});
document.addEventListener("contextmenu",e=>{if(!editable(e.target))e.preventDefault()});
document.addEventListener("dragstart",e=>{if(!editable(e.target))e.preventDefault()});
document.querySelectorAll("[data-panel]").forEach(b=>b.onclick=()=>showPanel(b.dataset.panel));$("#status").onclick=showConnection;$("#adventureconnect").onclick=showConnection;
window.gameTalk=()=>show("talk","마을 주민",'<div class="dialogspeech"><img src="assets/npc_down_0.png" alt="">'+(state.active?"오늘도 모험을 이어가는군요! 지금 "+state.active.days+"일째예요. 코인을 모아서 마을을 더 멋지게 만들어 볼까요?":"새로운 모험을 시작할 준비가 되셨나요? 마을은 언제나 열려 있어요.")+'</div><button id="closetalk" class="pixel primary">대화 마치기</button>');document.addEventListener("click",e=>{if(e.target.id==="closetalk")close()});
window.gameInteract=t=>{
 if(state.active)return;
 if(t.kind==="fishing"){show("facility","잠긴 낚시터",'<div class="dialogspeech"><img src="assets/fishing.png" alt="">철창으로 막혀 있어 아직 낚시할 수 없어요. 40코인을 사용해 낚시터를 개방해 보세요.</div><div class="summary"><span>보유 '+state.coins+' 코인</span></div><div class="buttonrow"><button id="unlockfish" class="pixel primary">40 코인 · 낚시터 개방</button><button class="pixel" id="closefacility">닫기</button></div>');$("#unlockfish").onclick=()=>{if(buyItem("fishing"))close()};$("#closefacility").onclick=close;return}
 const phrases={tree:"바람에 나뭇잎이 살랑거려요.",goldtree:"황금빛 잎사귀가 반짝입니다.",cottage:"따뜻한 불빛이 창문을 비추고 있어요. 안에는 들어가지 않아요.",house:"마을 사람의 보금자리예요. 문은 닫혀 있어요.",shop:"오늘도 마을을 꾸밀 물건이 기다리고 있어요.",hall:"마을의 모임이 이루어지는 장소예요.",castle:"웅장한 성벽이 마을을 지켜 줍니다.",farm:"작물들이 조금씩 자라나고 있어요.",fountain:"맑은 물이 소리 없이 흐르고 있어요.",flowers:"작고 예쁜 꽃들이 바람을 맞고 있어요.",lamp:"밤이 되면 길을 밝혀 줍니다.",bench:"잠시 쉬어 가기 좋은 벤치예요."};
 show("facility",t.name,'<div class="dialogspeech"><img src="assets/'+esc(t.asset)+'.png" alt="">'+esc(phrases[t.asset]||"마을 곳곳을 둘러보세요.")+'</div><div class="buttonrow">'+(t.asset==="shop"?'<button id="open-shop" class="pixel primary">상점 열기</button>':'')+'<button id="closefacility" class="pixel">돌아가기</button></div>');
 $("#closefacility").onclick=close;if($("#open-shop"))$("#open-shop").onclick=()=>showPanel("shop");
};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let nativeCalls=new Map;
window.nativeResponse=(id,response)=>{let fn=nativeCalls.get(id);if(fn){nativeCalls.delete(id);fn(response)}};
window.nativeNotice=(kind,title,detail)=>notice(kind,title,detail);
window.nativeResume=()=>{refreshDailyControls();applyMusic();sync(false)};
function requestSync(url,key,events){if(native){return new Promise((resolve,reject)=>{let id=Core.uid();let timer=setTimeout(()=>{nativeCalls.delete(id);reject(Error("서버 응답 시간 초과"))},9000);nativeCalls.set(id,r=>{clearTimeout(timer);if(r.ok)resolve(r.data);else reject(Error(r.error||"연결 실패"))});native.postMessage({type:"sync",id,url,key,events})})}const ctl=new AbortController,timer=setTimeout(()=>ctl.abort(),8500);return fetch(url+"/api/sync",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+key},body:JSON.stringify({events}),signal:ctl.signal,cache:"no-store"}).then(async r=>{if(!r.ok)throw Error("HTTP "+r.status);return r.json()}).finally(()=>clearTimeout(timer))}
function overlay(){let device=native||matchMedia("(pointer:coarse)").matches?"phone":"pc";$("#syncveil").classList.remove("fadeout");$("#syncveil").hidden=false;$("#synccontent").innerHTML='<h2>서버와 동기화 중</h2><div class="flow"><img src="assets/'+device+'.png" alt="기기"><div class="dots a"><i></i><i></i><i></i></div><img src="assets/antenna.png" alt="안테나"><div class="dots b"><i></i><i></i><i></i></div><img src="assets/server.png" alt="서버"></div><p>소중한 모험 기록을 연결하고 있어요.</p>'}
async function hideOverlay(){let v=$("#syncveil");v.classList.add("fadeout");await sleep(260);v.hidden=true;v.classList.remove("fadeout")}
async function sync(foreground=false){if(!db.settings.url||!db.settings.key||(!native&&navigator.onLine===false)){online=false;update();return}if(syncBusy){syncAgain=true;return}syncBusy=true;const url=db.settings.url,key=db.settings.key,show=foreground&&!lastError;let beforeOnline=online;update();if(show)overlay();const t=Date.now();
 try{let result=await requestSync(url,key,db.events);if(!Array.isArray(result.events))throw Error("서버 응답 오류");if(url!==db.settings.url||key!==db.settings.key)return;const previous=state,old=db.events;db.events=Core.merge(db.events,result.events);if(!persist()){db.events=old;throw Error("로컬 저장 실패")}online=true;lastError="";lastSynced=Date.now();update();if([...state.dailyRejected].some(id=>previous.applied.has(id)))notice("warning","오늘 중복 기록 정리","다른 기기의 오늘 기록과 합쳐 하루 한 번만 반영했어요.");if(previous.active?.days!==state.active?.days&&!show)notice("success","기록 동기화","다른 기기의 기록을 반영했어요.");if(show){await sleep(Math.max(0,2800-(Date.now()-t)));let m=messageEvent("sync"),oldEvents=db.events;db.events=Core.merge(db.events,[m.event]);if(!persist())db.events=oldEvents;$("#synccontent").innerHTML='<svg class="checkdraw" viewBox="0 0 80 80"><circle cx="40" cy="40" r="33" transform="rotate(-90 40 40)"/><path d="M23 40l12 12 23-25"/></svg><h2>동기화 완료!</h2><p>'+esc(m.text)+'</p>';await sleep(1350);await hideOverlay()}else if(!beforeOnline)notice("success","서버 연결 성공","오프라인 기록을 동기화했어요.")}
 catch(e){online=false;let error=String(e.message||e);if(show)await hideOverlay();if(beforeOnline||show||!lastError)notice("warning","오프라인 모드","서버에 연결하지 못했습니다. 기기 기록은 안전하게 보관됩니다.");lastError=error}
 finally{syncBusy=false;update();if(syncAgain){syncAgain=false;setTimeout(()=>sync(false),250)}}
}
window.addEventListener("online",()=>sync(false));window.addEventListener("offline",()=>{online=false;update();notice("warning","오프라인 모드","기기에 기록을 저장합니다.")});document.addEventListener("visibilitychange",()=>{applyMusic();if(!document.hidden){refreshDailyControls();sync(false)}});setInterval(()=>{if(!document.hidden)refreshDailyControls()},1000);setInterval(()=>{if(!document.hidden)sync(false)},12000);
if("serviceWorker" in navigator&&location.protocol.startsWith("http")&&!native){const hadController=!!navigator.serviceWorker.controller;let reloading=false;navigator.serviceWorker.addEventListener("controllerchange",()=>{if(hadController&&!reloading){reloading=true;notice("success","새 업데이트","새 버전을 불러옵니다. 기록은 보존돼요.");setTimeout(()=>location.reload(),900)}});navigator.serviceWorker.register("./sw.js",{updateViaCache:"none"}).then(r=>r.update()).catch(()=>{});}
update();applyMusic();if(db.settings.key)sync(!state.active);else setTimeout(()=>notice("info","마을에 오신 것을 환영해요","서버 연결 코드로 기기를 연결하거나 오프라인으로 시작하세요."),800);
if(native){native.postMessage({type:"notify",time:db.settings.notify||"20:00",silent:true})}
