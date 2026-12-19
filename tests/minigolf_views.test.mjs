import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {unzipSync} from 'three/examples/jsm/libs/fflate.module.js';
import {angles,packViews,selected,tintModel} from '../shared/woodland/views.js';
import {buildPreview} from '../shared/woodland/course.js';
import {sculpt} from '../shared/woodland/mesh.js';
import willow from '../shared/woodland/willow.js';

test('Per-angle deletion and restoration control sheet selection and ZIP entries',()=>{
 const slots={Front:{},Back:null,Overview:null};
 assert.deepEqual(selected(slots),['Top','Front','Right','Left']);
 const zip=packViews(selected(slots).map(k=>[k,new Uint8Array([42])]));
 const data=unzipSync(zip);
 assert.deepEqual(Object.keys(data),['Top.png','Front.png','Right.png','Left.png']);
 delete slots.Back;assert(selected(slots).includes('Back'));
 assert.equal(selected(Object.fromEntries(Object.keys(angles).map(k=>[k,null]))).length,0)
});
test('Removing an uploaded view removes its GLB color contribution and metadata',()=>{
 const {course}=buildPreview(T,willow,sculpt),base=new WeakMap();
 const camera=()=>new T.OrthographicCamera(-30,30,30,-30,-50,50);
 const colors=()=>{const a=[];course.traverse(o=>{if(o.isMesh)a.push(o.material.color.getHex())});return a};
 const original=colors(),red={sample:()=>new T.Color(0xff0000)},blue={sample:()=>new T.Color(0x0000ff)};
 const apply=slots=>tintModel(T,course,slots,camera,base);
 apply({Front:red});const one=colors();assert.notDeepEqual(one,original);
 apply({Front:red,Left:blue});assert.notDeepEqual(colors(),one);
 apply({Front:red,Left:null});assert.deepEqual(colors(),one);
 assert.deepEqual(course.userData.colorReferences,['Front']);assert(!course.userData.views.includes('Left'));
 apply({Front:null,Left:null});assert.deepEqual(colors(),original);assert.deepEqual(course.userData.colorReferences,[]);
});
