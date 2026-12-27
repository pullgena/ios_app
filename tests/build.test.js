const assert=require('node:assert/strict'),Core=require('../소스코드/html/core');
let n=0;const e=(type,data)=>({id:'build-test-'+String(++n).padStart(4,'0'),at:1000+n,type,data});
let log=[e('start',{run:1}),e('add',{run:1,epoch:'start1',target:30}),e('reset',{run:1})],s=Core.calc(log);
const commit=(type,data)=>{const event=e(type,data);log.push(event);s=Core.calc(log);return event};
let balance=s.coins;
let buy=commit('purchase',{item:'flowers',level:1});assert.equal(s.coins,balance-10+5);assert.equal(s.buildings.flowers,undefined);assert.equal(s.objects[0].x,null);
const point=(o,skip=0)=>{for(let y=80;y<410;y+=4)for(let x=80;x<580;x+=4)if(Core.canPlace(s,o,x,y)&&skip--<=0)return {x,y};throw Error('No land')};
const data=()=>({object:buy.id,rev:s.objects.find(o=>o.id===buy.id).rev});
let p=point(s.objects[0]);let place=commit('place',{...data(),...p});assert.ok(s.applied.has(place.id));assert.equal(s.buildings.flowers,1);
let invalid=commit('move',{...data(),x:105,y:275});assert.ok(!s.applied.has(invalid.id));
let move=commit('move',{...data(),...point(s.objects[0],25)});assert.ok(s.applied.has(move.id));
let stale=commit('sell',{object:buy.id,rev:place.id});assert.ok(!s.applied.has(stale.id));
commit('store',data());assert.equal(s.objects[0].x,null);assert.equal(s.buildings.flowers,undefined);
let pre=s.coins;const sale=commit('sell',data());assert.equal(s.coins,pre+9.5);assert.equal(s.objects.length,0);
commit('sell',{object:buy.id,rev:sale.id});assert.equal(s.coins,pre+9.5);
assert.deepEqual(Core.calc(Core.merge(log,log)).objects,s.objects);
let h=commit('purchase',{item:'cottage',level:1});let home=s.objects[0];assert.equal(Core.villageSize(s.buildings).residents,2);
commit('place',{object:h.id,rev:h.id,...point(home)});assert.equal(Core.villageSize(s.buildings,s.mapHomes).residents,4);
commit('store',{object:h.id,rev:s.objects[0].rev});assert.equal(Core.villageSize(s.buildings,s.mapHomes).residents,2);assert.equal(Core.villageSize(s.buildings,s.mapHomes).width,800);
console.log('PASS: inventory, place, invalid move, move, stale revision, store, exact 95%, double sale prevention, merge and home growth');

// New grid events are anchored by cell centers, cover multiple cells, and
// cannot overlap any fixed or purchased object's occupied cells.
assert.deepEqual(Core.snapGrid(17,31),{x:24,y:24});
assert.deepEqual(Core.snapGrid(16,32),{x:24,y:40});
const gridPoint=(o)=>{for(let y=72;y<424;y+=16)for(let x=72;x<632;x+=16)if(Core.canPlaceGrid(s,o,x,y))return {x,y};throw Error('No grid land')};
let g=commit('purchase',{item:'lamp',level:1}),go=s.objects.find(o=>o.id===g.id),gp=gridPoint(go);
const nonaligned=commit('place',{object:g.id,rev:g.id,x:gp.x+1,y:gp.y,grid:16});assert.ok(!s.applied.has(nonaligned.id));
let valid=commit('place',{object:g.id,rev:g.id,...gp,grid:16});assert.ok(s.applied.has(valid.id));assert.equal(s.objects.find(o=>o.id===g.id).x,gp.x);
const rect=Core.gridFootprint('house',gp.x,gp.y);assert.ok(rect.w>16&&rect.h>16&&rect.x%16===0&&rect.y%16===0);
let g2=commit('purchase',{item:'lamp',level:2}),o2=s.objects.find(o=>o.id===g2.id);
assert.ok(!Core.canPlaceGrid(s,o2,gp.x,gp.y));assert.ok(!Core.canPlaceGrid(s,o2,104,280));
let gridMove=commit('move',{object:g.id,rev:valid.id,...gridPoint(go),grid:16});assert.ok(s.applied.has(gridMove.id));
assert.deepEqual(Core.calc(Core.merge(log,log)).objects,s.objects);
console.log('PASS: blueprint grid centers, multi-cell footprints, overlap rejection, old-event compatibility and replay');
