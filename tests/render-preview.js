/* Renders the actual world canvas using a local native Canvas adapter (optional dev dependency). */
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm"),assert=require("node:assert/strict");
const {createCanvas,Image}=require("@napi-rs/canvas");
const web=path.join(__dirname,"../소스코드/html"),canvas=createCanvas(840,600),nodes=new Map();let next;
canvas.getBoundingClientRect=()=>({width:2016,height:1440});canvas.addEventListener=()=>{};
function node(id){if(id==="#world")return canvas;if(!nodes.has(id))nodes.set(id,{dataset:{mode:"village"},hidden:["#panelback","#syncveil","#sessionveil","#npcdialog"].includes(id),style:{},classList:{add(){},remove(){}},childNodes:[{}],addEventListener(){}});return nodes.get(id)}
class LocalImage extends Image{set src(v){super.src=fs.readFileSync(path.join(web,v))}get src(){return super.src}}
class Noon extends Date{constructor(...a){super(...(a.length?a:["2026-12-29T12:00:00"]))}}
const context={document:{querySelector:node},window:null,globalThis:null,Image:LocalImage,Date:Noon,Math,performance:{now:()=>0},requestAnimationFrame:fn=>next=fn,addEventListener(){}};
context.window=context;context.globalThis=context;vm.createContext(context);
for(const file of ["core.js","world.js"])vm.runInContext(fs.readFileSync(path.join(web,file),"utf8"),context);
vm.runInContext("Village.setState({buildings:{fishing:1},objects:[],mapHomes:0})",context);
setTimeout(()=>{next(1000);
const ctx=canvas.getContext("2d"),sample=ctx.getImageData(0,0,canvas.width,canvas.height).data;
assert.ok(sample.some((x,i)=>i%4!==3&&x!==0),"canvas must render pixels");
const pixel=(x,y)=>Array.from(ctx.getImageData(x,y,1,1).data);
const lake=pixel(100+105,76+275),sea=pixel(10,10),grass=pixel(100+250,76+90);
assert.ok(lake[2]>lake[0]&&sea[2]>sea[0]&&grass[1]>grass[2],"lagoon, sea, grass texture assets must load");
const preview=createCanvas(canvas.width*2,canvas.height*2),p=preview.getContext("2d");p.imageSmoothingEnabled=false;p.drawImage(canvas,0,0,preview.width,preview.height);
fs.writeFileSync(path.join(__dirname,"../미리보기_마을.png"),preview.toBuffer("image/png"));
console.log("PASS: actual map renderer produced a",preview.width,"×",preview.height,"pixel preview");},300);
