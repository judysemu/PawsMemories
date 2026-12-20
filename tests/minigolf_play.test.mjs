import test from 'node:test';
import assert from 'node:assert/strict';
import {kitCourse} from '../shared/woodland/course.js';
import {TestBall,motion} from '../shared/woodland/play.js';
import willow from '../shared/woodland/willow.js';
const make=o=>kitCourse(willow.layout,o);
function tick(b,n=1){for(let i=0;i<n;i++)b.Tick(1/120)}
function moving(c,x,z,speed){
 const b=new TestBall(c);b.x=x;b.z=z;b.Shoot(0,.5);b.vz=speed;return b
}
test('Tee, fairway, bunker, rough and green use distinct lies',()=>{
 const c=make({par:5}),b=new TestBall(c);
 assert.equal(c.rules.par,5);assert.equal(b.ClassAt(0,0),5);
 assert.equal(b.ClassAt(0,c.length),6);assert.equal(b.ClassAt(-5.55,c.m),1);
 assert.equal(b.ClassAt(5,1),2);
 const d=c.objects.find(t=>t.k==='D');assert.equal(b.ClassAt(d.x,d.z),3);
 b.Shoot(0,.6);const launch=b.vz;b.Reset();b.x=d.x;b.z=d.z;b.Shoot(0,.6);assert(b.vz<launch);
 const uphill=moving(c,0,1.8,2),downhill=moving(c,0,3.2,2);
 tick(uphill);tick(downhill);assert(uphill.vz<downhill.vz);
 const a=moving(make({grain:.25}),0,0,2),z=moving(make({grain:-.25}),0,0,2);
 tick(a);tick(z);assert(a.vz>z.vz)
});
test('Water charges one penalty and restores the last lie',()=>{
 const c=make({crossing:'fixed'}),b=moving(c,4.2,c.m-1.46,3);
 tick(b,100);assert.equal(b.penalties,1);assert.equal(b.strokes,2);assert.equal(b.state,0);assert.equal(b.z,b.lastZ)
});
test('Each timed hazard has passable and blocked phases',()=>{
 for(const crossing of ['windmill','watermill','drawbridge']){
  const c=make({crossing});
  for(const clock of [0,c.hazard.period/2]){
   const b=moving(c,c.gate,c.hazard.z-.01,3);b.clock=clock;tick(b);
   assert.equal(b.vz<0,motion(c,clock).blocked)
  }
 }
});
test('Pipe and loop carry a ball, false cup and slow loop reject it',()=>{
 for(const special of ['pipe','loop','false']){
  const c=make({special}),t=c.transfer,b=moving(c,t.x,t.z-.1,5);
  tick(b);
  if(special==='false'){assert(b.vz<0);assert.equal(b.state,1);continue}
  assert.equal(b.state,5);tick(b,90);
  if(special==='loop')assert(b.trackY>1.5);else assert(b.trackY<0);
  tick(b,90);assert.equal(b.state,1);assert(b.z>t.z+1);
  if(special==='loop'){const slow=moving(c,t.x,t.z-.1,1);tick(slow);assert(slow.vz<0)}
 }
});
test('Fast putts rebound at the pin, slow putts finish',()=>{
 const c=make(),fast=moving(c,0,c.length-.17,5),slow=moving(c,0,c.length-.17,1);
 tick(fast);assert(fast.vz<0);tick(slow,90);assert.equal(slow.state,4)
})
