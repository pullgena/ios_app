const assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
const web=path.join(__dirname,"../소스코드/html");
const nodes=new Map();let callback;
const calls=[];const ctx2d=new Proxy({fillRect(){if(this.fillStyle)calls.push(this.fillStyle)},strokeRect(){calls.push(this.strokeStyle)}},{get:(obj,key)=>obj[key]??(()=>{})});
function node(id){if(!nodes.has(id))nodes.set(id,{dataset:{mode:"village"},hidden:["#panelback","#syncveil","#sessionveil","#npcdialog"].includes(id),style:{},classList:{add(){},remove(){}},childNodes:[{}],getContext:()=>ctx2d,getBoundingClientRect:()=>({width:320,height:210}),addEventListener(){}});return nodes.get(id)}
const ctx={document:{querySelector:node},window:null,globalThis:null,Image:class{},Date,Math,performance:{now:()=>0},requestAnimationFrame:fn=>callback=fn,addEventListener(){}};
ctx.window=ctx;ctx.globalThis=ctx;vm.createContext(ctx);
for(let file of ["core.js","world.js"])vm.runInContext(fs.readFileSync(path.join(web,file),"utf8"),ctx);
const run=s=>vm.runInContext(s,ctx);
assert.equal(run("Village.stats().population.length"),2);
run("Village.setState({buildings:{cottage:3,house:3}})");
let before=run("Village.stats()");
assert.equal(before.homeLocations.length,8);assert.equal(before.population.length,14);
assert.ok(before.homeLocations.some(h=>h.x>1000));
let max=Array(14).fill(0);
for(let i=1;i<=1200;i++){callback(i*50);calls.length=0;if(i%120===0){let now=run("Village.stats().population");now.forEach((n,j)=>{max[j]=Math.max(max[j],Math.hypot(n.x-before.population[j].x,n.y-before.population[j].y));assert.ok(n.x>=12&&n.x<=1588&&n.y>=26&&n.y<=726)})}}
assert.ok(max.filter(d=>d>150).length>=10,"most residents should travel far beyond their old patrol");
run("Village.setState({buildings:{}})");assert.equal(run("Village.stats().population.length"),2);
console.log("PASS: 8 physical houses, 14 residents, expanded navigation and long-distance roaming");

// Grid and green edit markings appear only while construction is enabled.
run('Village.setState({buildings:{flowers:1},mapHomes:0,objects:[{id:"editable-1",item:"flowers",x:320,y:344,quantity:1}]})');
calls.length=0;callback(60100);assert.ok(!calls.includes('#62efa8'));assert.ok(!calls.includes('rgba(156,230,255,.8)'));
run('Village.setBuild(true)');calls.length=0;callback(60150);assert.ok(calls.includes('#62efa8'));assert.ok(calls.includes('rgba(156,230,255,.8)'));
run('Village.setBuild(false)');calls.length=0;callback(60200);assert.ok(!calls.includes('#62efa8'));assert.ok(!calls.includes('rgba(156,230,255,.8)'));
console.log('PASS: blueprint and editable object colors only in build mode');
