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
let shownDay=null,shownRun=null,rollTimer=null;
let talk=null,talkTimer=null,talkAudio=null;const talkHistory=new Map();
// This token is unique to a page/app instance, not a shared localStorage identity.
let sessionToken=randomKey(),sessionUntil=0,sessionReason="connecting",manualStop=false,syncTask=null,acknowledged=new Set(),sessionRequest=0,closing=false;
const linked=()=>!!(db.settings.url&&db.settings.key);
const canPlay=()=>!linked()||(!manualStop&&online&&(native||navigator.onLine!==false)&&Date.now()<sessionUntil);
function requireSession(){if(canPlay())return true;refreshSessionUI();return false}

const bgm=$("#bgm");
function applyMusic(){bgm.volume=Math.max(0,Math.min(1,Number(db.settings.volume)||0));if(db.settings.music&&!document.hidden)bgm.play().catch(()=>{});else bgm.pause()}
window.addEventListener("pointerdown",()=>{if(bgm.paused&&db.settings.music)applyMusic()},{passive:true});
window.addEventListener("keydown",()=>{if(bgm.paused&&db.settings.music)applyMusic()});
$("#play").onclick=()=>{if(!requireSession())return;entered=true;update();applyMusic();navigator.storage?.persist?.().catch(()=>{})};$("#returnmenu").onclick=()=>{if(state.active)return;entered=false;endBuild();Village.stopFishing();update()};
function persist(){db.savedAt=Date.now();let raw=JSON.stringify(db),ok=false;try{localStorage.setItem(STORE,raw);ok=true}catch{}if(native){try{native.postMessage({type:"save",data:raw});ok=true}catch{}}if(!ok){storageError=true;notice("error","기기 저장 실패","저장 공간을 확인하세요. 이번 변경을 취소합니다.");return false}storageError=false;return true}
const palette={success:["#258653","#ecf5e8","check"],warning:["#b97826","#fff2da","warning"],error:["#bb4541","#fce9e4","error"],info:["#447f9d","#e6f1f3","info"],reward:["#a77b27","#fff1ce","trophy"]};
function notice(kind,title,detail){const [color,bg,icon]=palette[kind]||palette.info,stack=$("#toaststack");while(stack.children.length>=10)stack.firstElementChild.remove();const node=document.createElement("div");node.className="toast";node.style.setProperty("--toast-color",color);node.style.setProperty("--toast-bg",bg);node.innerHTML='<img src="assets/'+icon+'.png" alt=""><div><b>'+esc(title)+'</b><small>'+esc(detail)+'</small></div>';stack.append(node);setTimeout(()=>{node.classList.add("out");setTimeout(()=>node.remove(),230)},2500)}
window.gameNotice=notice;
const date=v=>new Date(v).toLocaleString("ko-KR",{year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hour12:false});
function renderDay(){
 const n=state.active?.days??0,run=state.active?.run??null,el=$("#day");
 if(n===shownDay&&run===shownRun)return;
 const old=shownDay,animated=old!==null&&run!==null&&run===shownRun&&Math.abs(n-old)===1;
 shownDay=n;shownRun=run;clearTimeout(rollTimer);
 el.innerHTML=animated?'<span class="day-roll '+(n>old?'roll-down':'roll-up')+'"><b class="roll-old">'+old+'</b><b class="roll-new">'+n+'</b></span><span class="day-unit">일</span>':'<span class="day-roll"><b>'+n+'</b></span><span class="day-unit">일</span>';
 if(animated)rollTimer=setTimeout(()=>{if(shownDay===n&&shownRun===run)el.innerHTML='<span class="day-roll"><b>'+n+'</b></span><span class="day-unit">일</span>'},340);
}
function update(){
 state=Core.calc(db.events);if(state.active)entered=true;
 const mode=state.active?"adventure":entered?"village":"menu",game=$("#game"),previous=game.dataset.mode;
 if(previous!==mode){closeTalk();if(mode!=="village"&&building)endBuild();game.dataset.mode=mode;Village.setMode();if(mode==="adventure"||previous==="adventure")close()}
 Village.setState(state);
 $("#adventure").hidden=mode!=="adventure";renderDay();$("#daylabel").textContent="모험 중...";$("#goaltext").textContent=state.goal;$("#coins").textContent=state.coins;const village=Core.villageSize(state.buildings);$("#villagepopulation").textContent="집 "+village.houses+"채 · 주민 "+village.residents+"명";
 $("#startarea").hidden=!!state.active;refreshDailyControls();$("#reset").disabled=!state.active;
 $("#status").textContent=canPlay()&&linked()?"● 단독 접속 중":syncBusy?"● 연결 중":linked()?"● 접속 대기":"● 오프라인";$("#status").className="status "+(online?"":syncBusy?"connecting":"offline");
 $("#adventure-status").textContent=linked()?(canPlay()?"단독 접속 · 변경 기록만 서버에 저장됩니다":"서버 접속이 필요합니다"):"오프라인 · 기기에 안전하게 기록됩니다";
 refreshSessionUI();
 if(building){if(buildSelection&&!state.objects.some(o=>o.id===buildSelection)){buildSelection=null;Village.setBuild(true,null)}refreshBuild()}
 if(panel&&["shop","inventory","achievements","history"].includes(panel))showPanel(panel);
}
function actionTime(){return Math.max(Date.now(),...db.events.slice(-1).map(e=>e.at+1))}
function make(type,data){return{id:Core.uid(),type,data,at:actionTime()}}
function mergeTabRecords(){
 if(linked())return; // Linked accounts never merge live browser-tab snapshots.
 try{
  const saved=JSON.parse(localStorage.getItem(STORE)||"null");
  if(!saved||!Array.isArray(saved.events)||saved.settings?.url!==db.settings.url||saved.settings?.key!==db.settings.key)return;
  const merged=Core.merge(db.events,saved.events);if(merged.length>db.events.length){db.events=merged;persist();update()}
 }catch{}
}
window.addEventListener("storage",e=>{if(e.key===STORE)mergeTabRecords()});
function refreshDailyControls(){
 const d=Core.dailyAvailability(state,actionTime()),a=$("#add"),c=$("#cancel");
 a.disabled=!d.add||!canPlay();c.disabled=!d.cancel||!canPlay();
 a.title=d.add?"오늘 1일 추가 가능":d.added?"오늘 최대 1일 도달":"추가 불가";
 c.title=d.cancel?"오늘 추가한 1일 취소":"오늘 추가한 일수만 취소할 수 있어요";
 const label="오늘 범위 "+d.min+"일 ~ "+d.max+"일 · "+(d.cancel?"오늘 추가한 1일 취소 가능":d.add?"1일 추가 가능":"오늘 추가 한도 도달")+" · 한국 시간 00:00 초기화";if($("#daily-status").textContent!==label)$("#daily-status").textContent=label;
}
function messageEvent(key){const pool=MessagePools[key],used=state.messages[key]||[],cycle=used.slice(used.length-used.length%pool.length),last=used.at(-1);let choices=pool.map((_,i)=>i).filter(i=>!cycle.includes(i)&&i!==last);if(!choices.length)choices=pool.map((_,i)=>i).filter(i=>!cycle.includes(i));const index=key==="first"&&!used.length?0:choices[Math.floor(Math.random()*choices.length)];return {event:make("message",{key,index}),text:pool[index]}}
function commit(type,data,opts={}){if(!requireSession())return false;const before=db.events,old=state,action=make(type,data);let events=[action],msg=opts.detail||"";if(opts.key){let m=messageEvent(opts.key);m.event.at=action.at+1;events.push(m.event);msg=m.text}db.events=Core.merge(db.events,events);if(!persist()){db.events=before;update();return false}update();if(!state.applied.has(action.id)){notice("warning","변경할 수 없어요","현재 기록 또는 코인 잔액을 확인하세요.");return false}notice(opts.kind||"success",opts.title||"기록 저장 완료",msg||"기기에 안전하게 기록했어요.");for(let a of Core.awards)if(!old.achievements[a.id]&&state.achievements[a.id])notice("reward","업적 달성!",a.name+" · +"+a.bonus+" 코인");sync(false);return true}
function start(){if(state.active||!requireSession())return;endBuild();Village.stopFishing();commit("start",{run:state.history.length+1},{title:"새로운 모험",detail:"0일차부터 새로운 모험을 시작합니다.",kind:"info"})}
$("#start").onclick=start;$("#add").onclick=()=>{mergeTabRecords();let a=state.active;if(!a)return;if(!Core.dailyAvailability(state,actionTime()).add){refreshDailyControls();notice("warning","오늘 일수 추가 완료","오늘 추가한 1일을 취소하면 다시 추가할 수 있어요.");return}let n=a.days+1,key=n===1?"first":n<7?"early":n<30?"mid":n<100?"long":"epic";commit("add",{run:a.run,epoch:a.epoch,target:n,daily:2},{key,title:n+"일 달성 · +10 코인"})};
$("#cancel").onclick=()=>{mergeTabRecords();let a=state.active;if(!a?.days)return;if(!Core.dailyAvailability(state,actionTime()).cancel){refreshDailyControls();notice("warning","취소할 일수가 없어요","오늘 추가한 1일만 취소할 수 있어요.");return}commit("cancel",{run:a.run,epoch:a.epoch,daily:2},{key:"cancel",title:"일수 취소",kind:"info"})};
$("#reset").onclick=()=>{let a=state.active;if(!a)return;show("confirm","모험 종료",'<p class="learn">현재 <b>'+a.days+'일</b>의 모험을 종료할까요?<br>종료 날짜와 달성 일수가 기록됩니다. 코인·건축물·업적은 보존됩니다.</p><div class="buttonrow"><button class="pixel" id="noreset">계속 모험하기</button><button class="pixel danger" id="yesreset">모험 종료</button></div>');$("#noreset").onclick=close;$("#yesreset").onclick=()=>{close();commit("reset",{run:a.run},{key:"reset",title:"모험 기록 보관",kind:"warning"})}};
function show(type,title,html){closeTalk();panel=type;$("#paneltitle").textContent=title;$("#panelbody").innerHTML=html;$("#panelback").hidden=false}
function close(){panel=null;$("#panelback").hidden=true}
$("#closepanel").onclick=close;$("#panelback").addEventListener("click",e=>{if(e.target===$("#panelback"))close()});window.addEventListener("keydown",e=>{if(e.key==="Escape"){if(talk)closeTalk();else if(panel)close();else if(buildSelection){buildSelection=null;Village.setBuild(true,null);refreshBuild()}else if(building)endBuild()}});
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
 if(!requireSession()||state.active||$("#game").dataset.mode!=="village")return;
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
function showPanel(type){if(type==="connect"){showConnection();return}if(state.active||!requireSession())return;
 if(type==="shop"){show(type,"마을 상점",'<div class="summary"><span>구매한 물건은 인벤토리에 보관됩니다</span><strong>보유 코인 '+state.coins+'</strong></div><div class="buttonrow"><button class="pixel" id="shopinventory">인벤토리 열기</button></div>'+Core.items.map(i=>{let l=Core.ownedCount(state,i.id),p=i.price*(l+1);return '<div class="item"><img src="assets/'+i.asset+'.png" alt=""><div><b>'+i.name+'</b><small>'+(i.id==="fishing"?(l?"낚시 가능":"철창을 열고 낚시를 즐겨요"):"보유 "+l+"/"+i.limit+" · "+(["house","cottage"].includes(i.id)?"설치 시 주민 +2":"인벤토리에 추가"))+'</small></div><button class="pixel '+(state.coins>=p&&l<i.limit?"primary":"")+'" data-buy="'+i.id+'" '+(l>=i.limit||state.coins<p?"disabled":"")+'>'+(l>=i.limit?(i.id==="fishing"?"개방 완료":"보유 한도"):p+" 코인")+'</button></div>'}).join(""));document.querySelectorAll("[data-buy]").forEach(b=>b.onclick=()=>buyItem(b.dataset.buy));$("#shopinventory").onclick=()=>showPanel("inventory");}
 else if(type==="inventory"){
  const stored=state.objects.filter(o=>o.x===null);
  show(type,"건설 인벤토리",'<div class="summary"><strong>보관 '+stored.length+'개</strong><span>보유 코인 '+state.coins+'</span></div><div class="buttonrow"><button class="pixel primary" id="inventorybuild">건설 모드 열기</button><button class="pixel" id="inventoryshop">상점</button></div>'+(stored.length?stored.map(o=>'<div class="item inventoryitem"><img src="assets/'+o.item+'.png" alt=""><div><b>'+esc(itemOf(o).name)+(o.quantity>1?" Lv."+o.quantity:"")+'</b><small>판매가 '+Core.salePrice(o)+' 코인</small><div class="buttonrow"><button class="pixel primary" data-place="'+esc(o.id)+'">설치</button><button class="pixel danger" data-sell="'+esc(o.id)+'">판매</button></div></div></div>').join(""):'<p class="muted">보관 중인 물건이 없습니다. 상점에서 구매하거나 설치된 물건을 회수하세요.</p>'));
  $("#inventorybuild").onclick=()=>beginBuild();$("#inventoryshop").onclick=()=>showPanel("shop");
  document.querySelectorAll("[data-place]").forEach(b=>b.onclick=()=>beginBuild(b.dataset.place));document.querySelectorAll("[data-sell]").forEach(b=>b.onclick=()=>actObject("sell",b.dataset.sell));
 }
 else if(type==="achievements"){show(type,"모험 업적",'<div class="summary"><strong>'+Object.keys(state.achievements).length+' / '+Core.awards.length+' 달성</strong><span>최고 '+state.best+'일</span></div>'+Core.awards.map(a=>'<div class="item" style="opacity:'+(state.achievements[a.id]?1:.61)+'"><img src="assets/trophy.png" alt=""><div><b>'+a.name+'</b><small>'+a.desc+' · +'+a.bonus+' 코인'+(state.achievements[a.id]?'<br>'+date(state.achievements[a.id]):"")+'</small></div><small>'+(state.achievements[a.id]?"획득":"미달성")+'</small></div>').join(""))}
 else if(type==="history"){show(type,"모험 기록",'<div class="summary"><strong>최고 '+state.best+'일</strong><span>종료 '+state.history.length+'회</span></div>'+(state.active?'<div class="item"><img src="assets/calendar.png" alt=""><div><b>모험 '+state.active.run+' · '+state.active.days+'일</b><small>'+date(state.active.start)+' 시작 · 진행 중</small></div></div>':"")+(state.history.length?state.history.slice().reverse().map(h=>'<div class="item"><img src="assets/calendar.png" alt=""><div><b>모험 '+h.run+' · '+h.days+'일</b><small>시작 '+date(h.start)+'<br>종료 '+date(h.end)+'</small></div></div>').join(""):'<p class="muted">종료된 모험 기록이 없어요.</p>')+'<div class="sectionlabel">코인 내역</div>'+state.ledger.slice(-30).reverse().map(x=>'<div class="item"><div><b>'+esc(x.why)+'</b><small>'+date(x.at)+'</small></div><strong>'+(x.amount>0?"+":"")+x.amount+'</strong></div>').join(""))}
 else if(type==="settings"){show(type,"설정",'<label class="field">나의 목표<input id="goalinput" maxlength="80" placeholder="목표는 나중에 정해도 돼요" value="'+esc(state.goal)+'"></label><button class="pixel" id="savegoal">목표 저장</button><div class="sectionlabel">기기 동기화</div><button class="pixel primary" id="connectsettings"><img src="assets/antenna.png" alt="">서버 연결 / 연결 코드</button><p class="muted">'+(lastSynced?"최근 동기화 "+date(lastSynced):"연결 코드를 한 번만 입력하면 자동으로 동기화해요.")+'</p><div class="sectionlabel">매일 알림 (iOS)</div><label class="field">알림 시간<input type="time" id="notifytime" value="'+esc(db.settings.notify||"20:00")+'"></label><button id="savenotify" class="pixel">알림 설정</button><div class="sectionlabel">배경 음악</div><div class="soundsettings"><label><input type="checkbox" id="musicenabled" '+(db.settings.music?"checked":"")+'> BGM</label><input type="range" id="musicvolume" min="0" max="100" step="1" value="'+Math.round(db.settings.volume*100)+'"><output id="volumevalue">'+Math.round(db.settings.volume*100)+'%</output></div><div class="sectionlabel">백업</div><button id="backup" class="pixel">기록 JSON 내보내기</button><p class="muted">v0.3.6 · 목표당 +10 코인 · 격자형 건설 모드</p>');
 $("#musicenabled").onchange=()=>{db.settings.music=$("#musicenabled").checked;persist();applyMusic()};$("#musicvolume").oninput=()=>{db.settings.volume=Number($("#musicvolume").value)/100;$("#volumevalue").textContent=$("#musicvolume").value+"%";applyMusic()};$("#musicvolume").onchange=persist;$("#savegoal").onclick=()=>{commit("goal",{value:$("#goalinput").value.trim()},{title:"목표 저장 완료",detail:"목표를 변경했어요."});close()};$("#connectsettings").onclick=showConnection;$("#savenotify").onclick=()=>{let time=$("#notifytime").value;if(!time)return;db.settings.notify=time;persist();if(native){native.postMessage({type:"notify",time});}else notice("info","iOS 알림","매일 알림은 설치된 iOS 앱에서 지원돼요.")};$("#backup").onclick=()=>{let raw=JSON.stringify({events:db.events,version:1},null,2);if(native){native.postMessage({type:"export",data:raw});return}let u=URL.createObjectURL(new Blob([raw],{type:"application/json"})),a=document.createElement("a");a.href=u;a.download="village-backup.json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};}
}
function randomKey(){const bytes=new Uint8Array(24);crypto.getRandomValues(bytes);return Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("")}
async function applyConnection(url,key,{keepCurrent=false,quiet=false}={}){
 try{url=Core.normalAddress(url);Core.connectionCode(url,key)}catch{notice("warning","연결 정보를 확인하세요","올바른 서버 주소와 연결 코드가 필요해요.");return false}
 if(linked()&&(db.settings.url!==url||db.settings.key!==key))await disconnectSession(false);
 const old=JSON.parse(JSON.stringify(db)),oldId=db.settings.url+"|"+db.settings.key,newId=url+"|"+key;
 if(db.settings.key&&oldId!==newId){
   db.profiles[oldId]=db.events;
   db.events=keepCurrent?Core.merge(db.profiles[newId]||[],db.events):db.profiles[newId]||[];
 }
 db.settings.url=url;db.settings.key=key;
 if(!persist()){db=old;update();return false}
 online=false;sessionUntil=0;manualStop=false;sessionReason="connecting";acknowledged.clear();lastError="";if(!quiet)close();update();sync(true);return true;
}
async function copyCode(input){
 const text=input.value;if(!text)return;
 try{if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(text);notice("success","연결 코드 복사","다른 기기에 붙여 넣으세요.");return}}catch{}
 input.focus();input.select();try{if(document.execCommand("copy")){notice("success","연결 코드 복사","다른 기기에 붙여 넣으세요.");return}}catch{}
 notice("info","연결 코드 선택","선택된 코드를 복사하여 다른 기기에 옮겨 주세요.");
}
let pairGeneration=0;
function bridgeRequest(message){
 return new Promise((resolve,reject)=>{const id=Core.uid(),timer=setTimeout(()=>{nativeCalls.delete(id);reject(Error("응답 시간 초과"))},10000);nativeCalls.set(id,r=>{clearTimeout(timer);if(r.ok)resolve(r.data);else {let e=Error(r.error||"연결 실패");e.code=r.code;e.status=r.status;reject(e)}});native.postMessage({...message,id})});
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
 show("connect","기기 연결",'<div class="connectintro"><img src="assets/antenna.png" alt=""><div><b>'+(online?"서버에 연결되어 있어요":"5자리 코드로 간편 연결")+'</b><small>같은 계정은 한 번에 한 기기만 접속할 수 있어요.</small></div></div>'+(linked()?'<div class="buttonrow"><button id="sessionlogout" class="pixel danger">접속 종료</button><button id="sessionlogin" class="pixel primary">다시 접속</button></div>':'')+'<div class="sectionlabel">다른 기기에서 받은 코드</div><label class="field">연결 코드<input id="pairinput" maxlength="5" placeholder="a7k2m" autocomplete="off" autocapitalize="none" spellcheck="false" inputmode="text"></label><button class="pixel primary" id="pairapply">연결하기</button><label class="field">서버 주소<input id="pairaddress" inputmode="url" autocapitalize="none" placeholder="서버 주소 (최초 한 번)" value="'+esc(defaultUrl)+'"></label>'+(native?'<div class="buttonrow"><button class="pixel" id="findserver">같은 Wi-Fi 서버 찾기</button></div><select id="pairservers" hidden aria-label="발견된 서버"></select><p class="muted" id="findstatus"></p>':'')+'<div class="sectionlabel">다른 기기 연결하기</div><button class="pixel" id="pairmake">5자리 코드 만들기</button><div id="pairresult" hidden><label class="field">연결 코드<input id="pairoutput" readonly spellcheck="false"></label><button class="pixel primary" id="paircopy">코드 복사</button><p id="pairtimer" class="muted"></p><p id="pairhint" class="muted"></p></div><details class="connectadvanced"><summary>기존 공유 키로 직접 연결 (고급)</summary><label class="field">서버 주소<input id="serverurl" inputmode="url" autocapitalize="none" value="'+esc(defaultUrl)+'"></label><label class="field">공유 키<input type="password" id="synckey" autocomplete="off" value="'+esc(db.settings.key)+'"></label><div class="buttonrow"><button class="pixel" id="newkey">새 키 만들기</button><button class="pixel primary" id="saveserver">직접 연결</button></div></details><p class="muted">다른 기기에서 플레이하려면 현재 기기의 접속을 종료하세요. 연결 정보와 저장 기록은 유지됩니다.</p>');
 if(linked()){$("#sessionlogout").onclick=()=>disconnectSession(true);$("#sessionlogin").onclick=()=>retrySession()}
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
  try{let result=await requestPair(url,"redeem",null,code);if(!current())return;Core.connectionCode(url,result.key);await applyConnection(url,result.key,{keepCurrent:true})}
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
   if((!db.settings.key||db.settings.url!==url)&&!await applyConnection(url,key,{keepCurrent:true,quiet:true}))return;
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
const npcStories=[
 ["안녕하세요! 바닷바람이 참 좋은 날이에요.","서쪽 해안으로 산책을 가 보세요. 물결이 반짝이는 모습이 아름다워요."],
 ["마을의 돌길을 따라 걷는 걸 좋아해요.","나무 그늘 아래에서 잠깐 쉬어 가는 것도 좋답니다."],
 ["저는 들꽃을 보면 기분이 좋아져요.","언젠가 마을 곳곳을 꽃밭으로 꾸미고 싶어요."],
 ["작은 집들이 늘어나면 마을도 활기차질 거예요.","상점에서 산 시설은 인벤토리에 들어가니 원하는 곳에 설치해 보세요."],
 ["연못에서 물고기가 튀어 오르는 걸 본 적 있나요?","낚시터가 열리면 조용히 앉아 물결을 구경해 보세요."],
 ["어젯밤에는 별을 세다가 잠이 들었어요.","오늘은 어떤 새로운 이야기가 생길지 기대되네요."],
 ["해안가에 조개껍데기가 반짝이더라고요.","바다가 보이는 이 마을은 참 특별한 곳 같아요."],
 ["서로 다른 길을 걸어도 마을 광장에서 만날 수 있죠.","다음에 또 이야기해 주세요!"],
 ["모험은 하루하루 쌓아 가는 거라고 생각해요.","천천히 걸어도 괜찮아요. 늘 응원하고 있을게요."],
 ["오늘은 정원에 물을 주고 왔어요.","푸른 잎들 사이로 작은 꽃이 피었답니다."],
 ["새로운 건물을 어디에 놓을지 생각하는 건 재미있어요.","건설 모드에서는 격자를 보면서 위치를 잡을 수 있대요."],
 ["조금 쉬었다가 다시 출발해도 괜찮아요.","마을은 언제나 모험가님을 기다리고 있답니다."]
];
function talkSound(index){
 try{if(!talkAudio||talkAudio.state!=="running")return;
 const o=talkAudio.createOscillator(),g=talkAudio.createGain(),now=talkAudio.currentTime;
 o.type="triangle";o.frequency.setValueAtTime(420+(index%5)*35,now);g.gain.setValueAtTime(.045,now);g.gain.exponentialRampToValueAtTime(.001,now+.04);o.connect(g);g.connect(talkAudio.destination);o.start(now);o.stop(now+.045);
 }catch{}
}
function closeTalk(){clearTimeout(talkTimer);talk=null;$("#npcdialog").hidden=true;$("#game").classList.remove("talking")}
function typePage(){
 clearTimeout(talkTimer);if(!talk)return;const current=talk;current.chars=Array.from(current.pages[current.page]);current.index=0;$("#npcwords").textContent="";$("#npcnext").textContent="건너뛰기 ▾";
 function tick(){if(talk!==current)return;if(current.index<current.chars.length){const ch=current.chars[current.index++];$("#npcwords").textContent+=ch;if(ch.trim())talkSound(current.index+current.id);talkTimer=setTimeout(tick,33)}else $("#npcnext").textContent=current.page===current.pages.length-1?"대화 마치기 ✓":"계속 ▾"}
 tick();
}
window.gameTalkAdvance=()=>{if(!talk)return;clearTimeout(talkTimer);if(talk.index<talk.chars.length){talk.index=talk.chars.length;$("#npcwords").textContent=talk.chars.join("");$("#npcnext").textContent=talk.page===talk.pages.length-1?"대화 마치기 ✓":"계속 ▾";return}if(++talk.page>=talk.pages.length){closeTalk();return}typePage()};
window.gameTalk=(target={id:1,name:"마을 주민"})=>{
 if(!requireSession()||$("#game").dataset.mode!=="village"||building||talk)return;
 try{const AC=window.AudioContext||window.webkitAudioContext;if(AC){talkAudio??=new AC();talkAudio.resume().catch(()=>{})}}catch{}
 const id=target.id||1,last=talkHistory.get(id)??-1;let index=last<0?(id-1)%npcStories.length:(last+1+Math.floor(Math.random()*(npcStories.length-1)))%npcStories.length;
 talkHistory.set(id,index);talk={id,pages:npcStories[index],page:0};$("#npcname").textContent=target.name;$("#npcportrait").src="assets/portrait"+((id-1)%4)+".png";$("#npcdialog").hidden=false;$("#game").classList.add("talking");typePage();
};
$("#npcnext").onclick=window.gameTalkAdvance;$("#npcclose").onclick=closeTalk;$("#npcwords").onclick=window.gameTalkAdvance;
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
// No periodic full-record sync. Open once, save only unacknowledged events,
// and send a tiny lease heartbeat while the game stays in the foreground.
function refreshSessionUI(){
 if(talk&&!canPlay())closeTalk();
 const gate=$("#sessionveil"),locked=linked()&&!canPlay();gate.hidden=!locked;
 if(!locked)return;
 if(panel&&panel!=="connect")close();
 $("#sessiontitle").textContent=manualStop?"접속 종료됨":sessionReason==="account_in_use"?"다른 기기에서 이용 중":syncBusy?"서버에 접속 중":"서버 접속 필요";
 $("#sessiondetail").textContent=manualStop?"다른 기기에서 접속할 수 있어요. 다시 접속하려면 아래 버튼을 누르세요.":sessionReason==="account_in_use"?"같은 계정은 한 기기만 이용할 수 있습니다. 다른 기기에서 접속을 종료한 뒤 다시 시도하세요.":sessionReason==="update_required"?"서버와 앱을 모두 v0.3.6 이상으로 업데이트하세요.":syncBusy?"접속 상태와 저장 기록을 확인하고 있어요.":"저장 기록은 보존됩니다. 서버 연결을 확인하고 다시 접속하세요.";
 $("#sessionretry").disabled=syncBusy||closing;
}
$("#sessionretry").onclick=()=>retrySession();
$("#sessionsettings").onclick=showConnection;
function pendingEvents(){return db.events.filter(e=>!acknowledged.has(e.id))}
async function requestSession(url,key,action,events=[],token=sessionToken,keepalive=false){
 const endpoint=action==="save"?"/api/sync":"/api/session/"+action;
 const body={session:token};if(action!=="heartbeat")body.events=events;
 if(native)return bridgeRequest({type:"session",action,url,key,body});
 const ctl=new AbortController,timer=setTimeout(()=>ctl.abort(),8500);
 try{
  const res=await fetch(url+endpoint,{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+key},body:JSON.stringify(body),signal:ctl.signal,cache:"no-store",keepalive});
  let json;try{json=await res.json()}catch{json={}}
  if(!res.ok){let e=Error(json.error||"HTTP "+res.status);e.code=json.code||(res.status===404||res.status===426?"update_required":null);e.status=res.status;throw e}
  return json;
 }finally{clearTimeout(timer)}
}
function clearAccess(reason){online=false;sessionUntil=0;sessionReason=reason||"offline";lastError=sessionReason;update()}
function renew(result,started){
 if(!Number.isFinite(result.leaseSeconds)||result.leaseSeconds<=0)throw Error("invalid lease");
 // Use request-start time as a conservative bound; server expiry starts later.
 sessionUntil=started+result.leaseSeconds*1000-1000;online=true;sessionReason="";lastError="";
}
function sync(foreground=false){
 if(!linked()||manualStop||closing)return Promise.resolve(false);
 if(!native&&navigator.onLine===false){clearAccess("offline");return Promise.resolve(false)}
 if(syncTask){syncAgain=true;return syncTask}
 const url=db.settings.url,key=db.settings.key,token=sessionToken,opening=!canPlay(),started=Date.now();
 const events=opening?db.events.slice():pendingEvents();
 if(!opening&&!events.length)return Promise.resolve(true);
 const request=++sessionRequest;syncBusy=true;update();
 syncTask=Promise.resolve().then(async()=>{
  try{
   let result=await requestSession(url,key,opening?"open":"save",events,token);
   if(request!==sessionRequest||url!==db.settings.url||key!==db.settings.key||token!==sessionToken)return false;
   if(opening){
    if(!Array.isArray(result.events))throw Error("invalid server records");
    const old=db.events;db.events=Core.merge(db.events,result.events);
    if(!persist()){db.events=old;throw Error("local storage failed")}
    acknowledged=new Set(result.events.map(e=>e.id));
   }else{
    if(!Array.isArray(result.accepted)||events.some(e=>!result.accepted.includes(e.id)))throw Error("invalid save acknowledgment");
    result.accepted.forEach(id=>acknowledged.add(id));
   }
   renew(result,started);lastSynced=Date.now();if(opening&&!manualStop)notice("success","접속 완료","이 기기만 이용할 수 있어요.");return true;
  }catch(e){
   if(request===sessionRequest)clearAccess(e.code||"offline");return false;
  }finally{
   if(request===sessionRequest){syncBusy=false;syncTask=null;const again=syncAgain;syncAgain=false;update();if(again&&canPlay()&&linked()&&pendingEvents().length&&!closing)sync(false)}
  }
 });
 return syncTask;
}
async function heartbeat(){
 if(!linked()||manualStop||closing||syncTask||document.hidden)return;
 if(!canPlay()){if(online)clearAccess("session_expired");return}
 if(pendingEvents().length){await sync(false);return}
 const request=sessionRequest,token=sessionToken,started=Date.now();
 try{
  const result=await requestSession(db.settings.url,db.settings.key,"heartbeat",[],token);
  if(request===sessionRequest&&token===sessionToken&&!closing&&!manualStop)renew(result,started);
 }catch(e){if(request===sessionRequest&&!closing&&!manualStop)clearAccess(e.code||"offline")}
 refreshSessionUI();
}
function retrySession(){if(!linked()||closing)return;manualStop=false;sessionReason="connecting";close();sync(true)}
async function disconnectSession(showNotice=true){
 if(!linked()||closing)return;
 closing=true;manualStop=true;refreshSessionUI();
 // Finish the active save before releasing; include any remaining changed records.
 if(syncTask)await syncTask;
 const url=db.settings.url,key=db.settings.key,token=sessionToken,events=pendingEvents();
 try{const result=await requestSession(url,key,"close",events,token);(result.accepted||[]).forEach(id=>acknowledged.add(id));if(showNotice)notice("success","접속 종료","다른 기기에서 접속할 수 있어요.")}
 catch(e){if(showNotice)notice("warning","접속 종료 요청",e.code==="account_in_use"?"이 계정은 다른 기기에서 이용 중입니다.":"서버에 연결되지 않으면 마지막 접속 요청 후 최대 2분 뒤 잠금이 해제됩니다.")}
 finally{sessionRequest++;closing=false;syncBusy=false;syncTask=null;syncAgain=false;online=false;sessionUntil=0;sessionReason="closed";sessionToken=randomKey();if(showNotice)close();update()}
}
function resumeSession(){
 refreshDailyControls();applyMusic();if(!linked()||manualStop||closing)return;
 if(canPlay())heartbeat();else if(sessionReason!=="account_in_use")sync(false);
}
window.nativeResume=resumeSession;
window.addEventListener("online",()=>{if(!manualStop&&sessionReason!=="account_in_use")sync(false)});
window.addEventListener("offline",()=>{if(linked())clearAccess("offline")});
document.addEventListener("visibilitychange",()=>{applyMusic();if(!document.hidden)resumeSession()});
window.addEventListener("pagehide",()=>{
 if(!linked()||manualStop)return;
 const body={session:sessionToken,events:pendingEvents()};
 // Small best-effort release; if the OS kills the process the lease expires.
 if(native)native.postMessage({type:"session",id:Core.uid(),action:"close",url:db.settings.url,key:db.settings.key,body});
 else{const payload=JSON.stringify(body);if(payload.length<48000)fetch(db.settings.url+"/api/session/close",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+db.settings.key},body:payload,keepalive:true}).catch(()=>{})}
 online=false;sessionUntil=0;sessionReason="closed";sessionRequest++;syncBusy=false;syncTask=null;syncAgain=false;sessionToken=randomKey();
});
window.addEventListener("pageshow",e=>{if(e.persisted)resumeSession()});
setInterval(()=>{if(!document.hidden){refreshDailyControls();if(linked()&&!canPlay())refreshSessionUI()}},1000);
setInterval(()=>heartbeat(),60000);
if("serviceWorker" in navigator&&location.protocol.startsWith("http")&&!native){const hadController=!!navigator.serviceWorker.controller;let reloading=false;navigator.serviceWorker.addEventListener("controllerchange",()=>{if(hadController&&!reloading){reloading=true;notice("success","새 업데이트","새 버전을 불러옵니다. 기록은 보존돼요.");setTimeout(()=>location.reload(),900)}});navigator.serviceWorker.register("./sw.js",{updateViaCache:"none"}).then(r=>r.update()).catch(()=>{});}
update();applyMusic();if(db.settings.key)sync(!state.active);else setTimeout(()=>notice("info","마을에 오신 것을 환영해요","서버 연결 코드로 기기를 연결하거나 오프라인으로 시작하세요."),800);
if(native){native.postMessage({type:"notify",time:db.settings.notify||"20:00",silent:true})}
