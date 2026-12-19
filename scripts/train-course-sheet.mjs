// Supply the two annotated 4:3 sheets (color and linework). No images persisted.
import sharp from 'sharp';
import {readFileSync,writeFileSync} from 'node:fs';
import {blueprintVector} from '../shared/woodland/blueprint.js';
const files=process.argv.slice(2);
if(files.length!==2)throw Error('Expected the two Honey Bee course sheets');
const vectors=[];
for(const file of files)for(const q of [50,90])for(const offset of [0,3,6]){
 const jpeg=await sharp(file).resize(960,720).extract({left:offset,top:offset,width:960-offset*2,height:720-offset*2}).jpeg({quality:q}).toBuffer();
 const raw=await sharp(jpeg).resize(192,144).ensureAlpha().raw().toBuffer();
 vectors.push(blueprintVector(raw));
}
const sum=vectors[0].map((_,i)=>vectors.reduce((a,v)=>a+v[i],0));
const norm=Math.hypot(...sum),model=sum.map(n=>Number((n/norm).toFixed(6)));
const path='shared/woodland/blueprint.js';
writeFileSync(path,readFileSync(path,'utf8').replace(/const sheetModel=.*;/,'const sheetModel='+JSON.stringify(model)+';'));
