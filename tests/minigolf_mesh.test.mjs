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
