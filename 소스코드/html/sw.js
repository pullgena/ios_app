const CACHE="village-v0.3.4-1";
const FILES=["./", "index.html", "style.css", "core.js", "messages.js", "world.js", "app.js", "manifest.webmanifest", "assets/antenna.png", "assets/appicon.png", "assets/bag.png", "assets/bench.png", "assets/calendar.png", "assets/castle.png", "assets/check.png", "assets/coin.png", "assets/cottage.png", "assets/error.png", "assets/farm.png", "assets/fishing.png", "assets/flowers.png", "assets/fountain.png", "assets/gear.png", "assets/goldtree.png", "assets/grass0.png", "assets/grass1.png", "assets/grass2.png", "assets/grass3.png", "assets/grass4.png", "assets/hall.png", "assets/house.png", "assets/houseicon.png", "assets/info.png", "assets/lamp.png", "assets/minus.png", "assets/npc_down_0.png", "assets/npc_down_1.png", "assets/npc_down_2.png", "assets/npc_left_0.png", "assets/npc_left_1.png", "assets/npc_left_2.png", "assets/npc_right_0.png", "assets/npc_right_1.png", "assets/npc_right_2.png", "assets/npc_up_0.png", "assets/npc_up_1.png", "assets/npc_up_2.png", "assets/path0.png", "assets/path1.png", "assets/path2.png", "assets/pc.png", "assets/phone.png", "assets/player_down_0.png", "assets/player_down_1.png", "assets/player_down_2.png", "assets/player_left_0.png", "assets/player_left_1.png", "assets/player_left_2.png", "assets/player_right_0.png", "assets/player_right_1.png", "assets/player_right_2.png", "assets/player_up_0.png", "assets/player_up_1.png", "assets/player_up_2.png", "assets/plus.png", "assets/reset.png", "assets/server.png", "assets/shop.png", "assets/tree.png", "assets/trophy.png", "assets/village-bgm.mp3", "assets/warning.png", "assets/water0.png", "assets/water1.png", "assets/water2.png"];
self.addEventListener("install",e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith("village-v")&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
async function audioRange(request,response){
 const range=request.headers.get("Range");if(!range||!response||!request.url.endsWith(".mp3"))return response;
 const m=/^bytes=(\d*)-(\d*)$/.exec(range);const data=await response.arrayBuffer(),total=data.byteLength;
 if(!m||(!m[1]&&!m[2]))return new Response(null,{status:416,headers:{"Content-Range":"bytes */"+total}});
 const start=m[1]?Number(m[1]):Math.max(0,total-Number(m[2])),end=m[1]&&m[2]?Math.min(total-1,Number(m[2])):total-1;
 if(start>=total||end<start)return new Response(null,{status:416,headers:{"Content-Range":"bytes */"+total}});
 return new Response(data.slice(start,end+1),{status:206,headers:{"Content-Type":"audio/mpeg","Content-Length":String(end-start+1),"Content-Range":"bytes "+start+"-"+end+"/"+total,"Accept-Ranges":"bytes"}});
}
self.addEventListener("fetch",e=>{
 const u=new URL(e.request.url);if(e.request.method!=="GET"||u.origin!==self.location.origin||u.pathname.startsWith("/api/"))return;
 e.respondWith((async()=>{const cache=await caches.open(CACHE),saved=await cache.match(e.request,{ignoreVary:true});if(saved)return audioRange(e.request,saved);
 try{return await fetch(e.request)}catch{if(e.request.mode==="navigate")return (await cache.match("./"))||Response.error();return Response.error()}})());
});
