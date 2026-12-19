import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {sculpt,validateMesh} from '../shared/woodland/mesh.js';
import willow from '../shared/woodland/willow.js';
import {makePlanner} from '../server/minigolf-generator/m4.ts';
test('M4 loft fits the socket with closed two-sided edge incidence',()=>{
 const model=sculpt(T,willow),box=new T.Box3().setFromObject(model);
 assert.equal(box.min.y,0);assert(box.max.y<3.51);assert(model.children.length>10);
 for(const {geometry:g} of model.children){
  const edges=new Map(),ix=g.index.array;
  for(let i=0;i<ix.length;i+=3)for(let j=0;j<3;j++){
   const u=ix[i+j],v=ix[i+(j+1)%3],key=[Math.min(u,v),Math.max(u,v)].join();
   edges.set(key,(edges.get(key)||0)+1)
  }
  assert([...edges.values()].every(n=>n===2))
 }
});
test('unsafe geometry and layouts rejected',()=>{
 for(const layout of ['TLLLWG','TWWG','TFG'])assert.throws(()=>validateMesh({...willow,layout}));
 const bad=structuredClone(willow);bad.parts[0].rings[0][3]=5;assert.throws(()=>validateMesh(bad));
 assert.throws(()=>validateMesh({...willow,url:'external'}))
});
test('single M4 call for duplicate submissions and hard process limit',async()=>{
 let calls=0;
 const plan=makePlanner(async(url,init)=>{
  calls++;assert.equal(JSON.parse(init.body).model,'MiniMax-M4');
  return Response.json({choices:[{message:{content:JSON.stringify(willow)}}]})
 });
 const ask=(owner,key='mock')=>plan(owner,{prompt:'Willow Mill'},key,1);
 await assert.rejects(ask('a',''),/M4_DISABLED/);
 const [a,b]=await Promise.all([ask('a'),ask('a')]);
 assert.deepEqual(a.design,willow);assert(b.cached);await assert.rejects(ask('b'),/M4_LIMIT/);assert.equal(calls,1)
});
test('no retry or fallback on malformed output',async()=>{
 let calls=0;
 const plan=makePlanner(async()=>{calls++;return Response.json({choices:[{message:{content:'{}'}}]})});
 await assert.rejects(plan('alice',{prompt:'Bridge'},'mock',1));assert.equal(calls,1)
});

import {buildPreview,closeLoop,plotLoop} from '../shared/woodland/course.js';
test('Legacy layout input, open cup and detachable windmill spokes',()=>{
 for(const layout of ['TWG','TOWBRSG',willow.layout]){
  const loop=closeLoop(layout);
  assert(plotLoop(loop).closed);
  const {course,rotor}=buildPreview(T,{...willow,layout:loop},sculpt);
  course.updateMatrixWorld(true);
  const names=[];course.traverse(n=>names.push(n.name));
  for(const name of ['Tee box','Cup','Flagstick','Flag'])assert.equal(names.filter(n=>n===name).length,1);
  assert.equal(rotor.children.filter(n=>/^Spoke /.test(n.name)).length,4);
  const at=course.getObjectByName('Cup').getWorldPosition(new T.Vector3());
  const ray=new T.Raycaster(at.add(new T.Vector3(.13,1,0)),new T.Vector3(0,-1,0));
  assert.equal(ray.intersectObject(course,true)[0].object.name,'Cup bottom');
 }
 for(const bad of ['TTWG','TWGG','W'])assert.throws(()=>closeLoop(bad));
 for(const name of ['Second tee','Flagstick','Cup','flag'])assert.throws(()=>validateMesh({...willow,parts:[{...willow.parts[0],name}]}),/course supplies/);
});

import {sheetDesign,honeySheet,sheetBoxes,sheetScore} from '../shared/woodland/blueprint.js';
test('Honey Bee plan and detail resolve to one mill and a single target',()=>{
 const d=validateMesh(sheetDesign(willow));
 assert(plotLoop(d.layout).closed);
 const {course}=buildPreview(T,d,sculpt);
 const nodes=[];course.traverse(node=>nodes.push(node.name));
 for(const name of ['Rotor','Axle','Tee box','Cup','Flagstick','Flag'])assert.equal(nodes.filter(n=>n===name).length,1);
 assert.equal(nodes.filter(n=>n.startsWith('Spoke ')).length,honeySheet.detail.spokes);
 assert.equal(nodes.filter(n=>n.startsWith('Skep coil')).length,8);
 const [x,,w]=sheetBoxes.primary;
 assert(x+w<sheetBoxes.detail[0] && x+w<honeySheet.plan.mill[0]);
 assert.equal(sheetScore(new Uint8Array(192*144*4),760,570),0)
});

import {hasSheetFrame} from '../shared/woodland/blueprint.js';
test('A different course sheet requires both title rules and a detail circle',()=>{
 const pixels=new Uint8ClampedArray(760*570*4).fill(255);
 const mark=(x,y)=>{pixels[4*(Math.round(y)*760+Math.round(x))]=0};
 for(const y of [24,61,510,545])for(let x=24;x<730;x++)mark(x,y);
 assert.equal(hasSheetFrame(pixels),false);
 for(let n=0;n<720;n++)mark(617+84*Math.cos(n*Math.PI/360),388+84*Math.sin(n*Math.PI/360));
 assert.equal(hasSheetFrame(pixels),true);
});

import {kitCourse,kitSurface} from '../shared/woodland/course.js';
import {TestBall} from '../shared/woodland/shot.js';
test('Standalone split fairways block a straight shot and allow both approaches',()=>{
 for(const layout of [willow.layout,honeySheet.layout,'TWG','TBRRWHDRRG']){
  const c=kitCourse(layout);
  const length=r=>r.reduce((sum,[x,z],i)=>sum+Math.hypot(x-(r[i-1]?.[0]||0),z-(r[i-1]?.[1]||0)),0);
  assert(length(c.routes[0])>length(c.routes[1]));
  assert.equal(kitSurface(c,c.gate+.9*c.sign,c.m,true),4);
  const shoot=(ball,a,p)=>{
   const trial=Object.assign(new TestBall(c),ball);trial.Shoot(a,p);
   for(let i=0;i<1650&&trial.state!==4&&trial.state!==0;i++)trial.Tick(1/120);
   return trial
  };
  for(let n=1;n<=100;n++)assert(shoot(new TestBall(c),0,n/100).z<c.m);
  for(const route of c.routes){
   let b=new TestBall(c);
   for(const [x,z] of route){
    const a=Math.atan2(x-b.x,z-b.z);
    const dist=t=>Math.hypot(t.x-x,t.z-z);
    b=Array.from({length:100},(_,i)=>shoot(b,a,(i+1)/100)).sort((p,q)=>dist(p)-dist(q))[0]
   }
   assert.equal(b.state,4);assert.equal(b.penalties,0)
  }
 }
});
