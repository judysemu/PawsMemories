import {zipSync} from 'three/examples/jsm/libs/fflate.module.js';

export const angles={Top:[0,Math.PI/2-.001],Front:[0,.43],Right:[Math.PI/2,.43],Back:[Math.PI,.43],Left:[-Math.PI/2,.43],Overview:[.52,.91]};
export const selected=slots=>Object.keys(angles).filter(k=>slots[k]!==null);
export const packViews=entries=>zipSync(Object.fromEntries(entries.map(([k,data])=>[k+'.png',data])),{level:0});
const png=cv=>new Promise((resolve,reject)=>cv.toBlob(b=>b?resolve(b):reject(Error('PNG encoding failed')),'image/png'));
const canvas=(w,h=w)=>Object.assign(document.createElement('canvas'),{width:w,height:h});

// Rebuild from the original material each time so deleting a photo is reversible.
export function tintModel(T,root,slots,camera,base){
 root.updateMatrixWorld(true);
 const keys=selected(slots),manual=keys.filter(k=>slots[k]);
 root.userData.views=keys;root.userData.colorReferences=manual;
 const samples=manual.map(k=>[camera(k),slots[k].sample]);
 root.traverse(o=>{
  if(!o.isMesh||!o.material?.color)return;
  const color=o.material.color;
  if(!base.has(o))base.set(o,color.clone());
  color.copy(base.get(o));
  if(!samples.length||/flag|rim|cup/i.test(o.name))return;
  if(!o.geometry.boundingSphere)o.geometry.computeBoundingSphere();
  const center=o.geometry.boundingSphere.center.clone().applyMatrix4(o.matrixWorld);
  const sum=new T.Color(0,0,0);let count=0;
  for(const [cam,sample] of samples){
   const point=center.clone().project(cam);
   const rgb=sample((point.x+1)/2,(1-point.y)/2);
   if(rgb){sum.add(rgb);count++}
  }
  if(count)color.lerp(sum.multiplyScalar(1/count),.48)
 })
}

export function mountViews({T,$,render,camera,refresh,save}){
 let slots={},root,base=new WeakMap(),epoch=0;
 const grid=$('#viewGrid'),status=$('#viewStatus'),panel=$('#multi');
 const say=s=>status.textContent=s;
 const make=(k,size)=>{
  if(!slots[k])return render(k,size);
  const cv=canvas(size),img=slots[k].image;
  const s=Math.min(size/img.width,size/img.height);
  cv.getContext('2d').drawImage(img,(size-img.width*s)/2,(size-img.height*s)/2,img.width*s,img.height*s);
  return cv
 };
 const run=fn=>async()=>{try{await fn()}catch(e){say(e.message)}};
 function update(){
  epoch++;
  tintModel(T,root,slots,camera,base);refresh();
  const keys=selected(slots);
  $('#zipViews').disabled=!keys.length;$('#photo').disabled=!keys.length;
  for(const opt of $('#direction').options)opt.disabled=slots[opt.value]===null;
  if(slots[$('#direction').value]===null)$('#direction').value='Sheet';
  say(keys.length+' of 6 included · '+keys.filter(k=>slots[k]).length+' uploaded');
  if(panel.open)paint()
 }
 function paint(){
  grid.replaceChildren();
  for(const k of Object.keys(angles)){
   const card=document.createElement('article'),title=document.createElement('strong');
   title.textContent=k+' · '+(slots[k]===null?'Removed':slots[k]?'Uploaded':'Rendered');
   card.append(title);
   if(slots[k]!==null)card.append(make(k,280));
   const row=document.createElement('nav');card.append(row);grid.append(card);
   const action=(label,fn)=>{
    const b=document.createElement('button');b.textContent=label;b.setAttribute('aria-label',label+' '+k);b.onclick=run(fn);row.append(b)
   };
   const input=document.createElement('input');input.type='file';input.accept='image/png,image/jpeg,image/webp';input.hidden=true;row.append(input);
   input.onchange=run(async()=>{
    const f=input.files[0];if(!f)return;input.value='';
    if(f.size>15000000||!/^image\/(png|jpeg|webp)$/.test(f.type))throw Error('Choose a PNG, JPEG or WebP under 15 MB.');
    const version=epoch,url=URL.createObjectURL(f),img=new Image();
    try{img.src=url;await img.decode()}finally{URL.revokeObjectURL(url)}
    if(version!==epoch)return;
    if(img.width*img.height>40000000)throw Error('Choose a smaller image (40 MP maximum).');
    const scale=Math.min(1,2048/Math.max(img.width,img.height));
    const image=canvas(Math.max(1,Math.round(img.width*scale)),Math.max(1,Math.round(img.height*scale)));
    image.getContext('2d').drawImage(img,0,0,image.width,image.height);
    const swatch=canvas(128),ctx=swatch.getContext('2d'),s=128/Math.max(image.width,image.height);
    ctx.drawImage(image,(128-image.width*s)/2,(128-image.height*s)/2,image.width*s,image.height*s);
    const px=ctx.getImageData(0,0,128,128).data;
    slots[k]={image,sample:(x,y)=>{
     if(x<0||x>=1||y<0||y>=1)return null;
     const i=4*(Math.floor(x*128)+128*Math.floor(y*128));
     if(px[i+3]<128)return null;
     return new T.Color().setRGB(px[i]/255,px[i+1]/255,px[i+2]/255,T.SRGBColorSpace)
    }};update()
   });
   action(slots[k]?'Replace':'Upload',()=>input.click());
   if(slots[k]!==null){
    action('PNG',async()=>save(await png(slots[k]?.image||make(k,1536)),k+'.png'));
    action('Remove',()=>{slots[k]=null;update()})
   }
   if(slots[k]!==undefined)action('Restore render',()=>{delete slots[k];update()})
  }
 }
 panel.ontoggle=()=>{if(panel.open&&root)paint()};
 $('#zipViews').onclick=run(async()=>{
  const entries=[],version=epoch;
  for(const k of selected(slots)){
   const b=await png(slots[k]?.image||make(k,1536));
   if(epoch!==version)throw Error('Views changed. Download again.');
   entries.push([k,new Uint8Array(await b.arrayBuffer())])
  }
  if(entries.length)save(new Blob([packViews(entries)],{type:'application/zip'}),'views.zip')
 });
 $('#photo').onclick=run(async()=>{
  const choice=$('#direction').value;
  const keys=choice==='Sheet'?selected(slots):[choice];
  if(!keys.length)return;
  if(keys.length===1)return save(await png(slots[keys[0]]?.image||make(keys[0],1536)),keys[0]+'.png');
  const cols=Math.min(3,keys.length),cv=canvas(cols*1024,Math.ceil(keys.length/cols)*1024);
  keys.forEach((k,i)=>cv.getContext('2d').drawImage(make(k,1024),i%cols*1024,Math.floor(i/cols)*1024));
  save(await png(cv),'Sheet.png')
 });
 return (model,reset)=>{epoch++;root=model;if(reset)slots={};update()}
}
