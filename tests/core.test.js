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

// Daily-only events: two devices can send different IDs for the same date,
// but the projection deterministically accepts at most one of each action.
const base=Date.parse("2026-12-27T23:59:50+09:00"),tomorrow=base+10000;
const oldStart=e("start",{run:1},base-86400000);
const oldAdd=e("add",{run:1,epoch:"start1",target:5},base-86399000);
const first=e("add",{run:1,epoch:"start1",target:6,daily:1},base);
const duplicate=e("add",{run:1,epoch:"start1",target:7,daily:1},base+1);
const del=e("cancel",{run:1,epoch:"start1",daily:1},base+2);
const duplicateDel=e("cancel",{run:1,epoch:del.id,daily:1},base+3);
const oldClient=e("add",{run:1,epoch:del.id,target:999},base+4);
let dailyLog=[oldStart,oldAdd,first,duplicate,del,duplicateDel,oldClient];
let daily=calc(dailyLog);
assert.equal(daily.active.days,5);assert.equal(daily.coins,58); // 50 days reward + milestone bonuses 8
assert.equal(daily.dailyRejected.size,3);assert.equal(Core.dailyAvailability(daily,base).add,false);assert.equal(Core.dailyAvailability(daily,base).cancel,false);
assert.equal(Core.dailyAvailability(daily,tomorrow).add,true);assert.equal(Core.dailyAvailability(daily,tomorrow).cancel,true);
const next=e("add",{run:1,epoch:"start1",target:6,daily:1},tomorrow);
daily=calc(merge(dailyLog,[next]));assert.equal(daily.active.days,6);assert.equal(daily.coins,68);
assert.equal(calc(merge([oldStart,oldAdd,duplicate,duplicateDel],[first,del,oldClient,next])).active.days,6);
const stop=e("reset",{run:1},base+5),restart=e("start",{run:2},base+6),bypass=e("add",{run:2,epoch:"start2",target:1,daily:1},base+7);
assert.equal(calc([...dailyLog,stop,restart,bypass]).active.days,0);
console.log("PASS: cross-device daily deduplication, legacy compatibility, old clients after policy, KST midnight, reset prevention");
