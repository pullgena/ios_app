const assert=require('node:assert/strict'),{calc,merge}=require('../소스코드/html/core');
const Core=require("../소스코드/html/core");
let t=Date.now(),n=0;const e=(type,data,at)=>({id:"test-event-"+String(++n).padStart(4,"0"),type,data,at:at||++t});
let start=e('start',{run:1}),a=e('add',{run:1,epoch:'start1',target:1}),b=e('add',{run:1,epoch:'start1',target:2}),a2=e('add',{run:1,epoch:'start1',target:1}),b2=e('add',{run:1,epoch:'start1',target:2}),c=e('add',{run:1,epoch:'start1',target:3});
let log=merge([start,a,b],[start,a2,b2,c]);let s=calc(log);assert.equal(s.active.days,3);assert.equal(s.coins,38);assert.equal(s.best,3);
let buy=e('buy',{item:'flowers',level:1});log=merge(log,[buy,buy]);s=calc(log);assert.equal(s.buildings.flowers,1);assert.equal(s.coins,33);
let cancel=e('cancel',{run:1,epoch:'start1'});let stale=e('add',{run:1,epoch:'start1',target:4});log=merge(log,[cancel,stale]);s=calc(log);assert.equal(s.active.days,2);assert.equal(s.coins,23);
let redo=e('add',{run:1,epoch:cancel.id,target:3});log=merge(log,[redo]);s=calc(log);assert.equal(s.active.days,3);assert.equal(s.coins,33);
let reset=e('reset',{run:1});log=merge(log,[reset,e('add',{run:1,epoch:cancel.id,target:4})]);s=calc(log);assert.equal(s.active,null);assert.equal(s.history[0].days,3);assert.equal(s.coins,33);assert.equal(s.buildings.flowers,1);
log=merge(log,[e('start',{run:2}),e('add',{run:2,epoch:'start2',target:1})]);s=calc(log);assert.equal(s.active.days,1);assert.equal(s.coins,48);assert.ok(s.achievements.restart);
console.log('PASS: simultaneous adds, dedupe, cancellation, purchase, reset, new run and achievements');

const size0=Core.villageSize({}), size6=Core.villageSize({cottage:3,house:3});
assert.equal(size0.houses,2);assert.equal(size0.residents,2);
assert.equal(size6.houses,8);assert.equal(size6.residents,14);
assert.equal(size6.width,1600);assert.equal(size6.height,736);
const pair=Core.connectionCode("http://192.168.0.15:8080/","abcdefghijklmnop1234");
assert.deepEqual(Core.parseConnectionCode(pair),{url:"http://192.168.0.15:8080",key:"abcdefghijklmnop1234"});
assert.throws(()=>Core.parseConnectionCode("VMA1|nope|x"));
assert.throws(()=>Core.connectionCode("javascript:alert(1)","abcdefghijklmnop1234"));
console.log("PASS: village growth and connection code");

assert.equal(Core.validShortCode("a7k2m"),true);assert.equal(Core.validShortCode("A7K2M"),false);assert.equal(Core.validShortCode("a7k2"),false);
