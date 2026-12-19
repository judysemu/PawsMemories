// The last socket must meet the tee from behind, with matching tangents.
export function plotLoop(layout){
 if(typeof layout!=='string'||!/^T[FLRWBSOHD]{1,16}G$/.test(layout))throw Error('Use one tee and one green with 1–16 sections between them.');
 const tiles=[],used=new Set();
 let x=0,z=0,a=0;
 for(const k of layout){
  const key=x+','+z;
  if(used.has(key))throw Error('Track crosses itself. Change a turn.');
  used.add(key);
  const turn=k==='R'?1:k==='L'?-1:0;
  tiles.push({x,z,k,a,turn,c:Math.round(Math.cos(a)),s:Math.round(Math.sin(a))});
  a+=turn*Math.PI/2;x+=4*Math.round(Math.sin(a));z+=4*Math.round(Math.cos(a));
 }
 return {tiles,closed:x===0&&z===0&&tiles.at(-1).c===1}
}
export function closeLoop(layout){
 if(typeof layout!=='string'||!/^T[FLRWBSOHD]{0,16}G$/.test(layout))throw Error('Use exactly one tee and one green.');
 try{if(plotLoop(layout).closed)return layout}catch{}
 const wanted=layout.slice(1,-1);
 // Find a short, simple circuit preserving the requested sections in order.
 const seen=new Set([0,-1]),dx=[0,1,0,-1],dz=[1,0,-1,0];
 let budget=120000;
 function extend(x,z,dir,left,i){
  if(left===0)return x===0&&z===-1&&dir===0&&i===wanted.length?'G':null;
  if(--budget<0||Math.abs(x)+Math.abs(z+1)>left||wanted.length-i>left)return null;
  const key=x*100+z;
  if(seen.has(key))return null;
  seen.add(key);
  for(const k of new Set([wanted[i],'R','L','F'])){
   if(!k)continue;
   const a=(dir+(k==='R'?1:k==='L'?3:0))%4;
   const rest=extend(x+dx[a],z+dz[a],a,left-1,i+Number(wanted[i]===k));
   if(rest){seen.delete(key);return k+rest}
  }
  seen.delete(key);return null
 }
 for(let n=8;n<=16;n+=2){
  const path=extend(0,1,0,n,0);if(path)return 'T'+path
 }
 throw Error('No loop fits those sections. Try fewer pieces or turns.')
}
export function makeCourseKit(T,parent){
 const group=(name,x=0,y=0,z=0,at=parent)=>{const g=new T.Group();g.name=name;g.position.set(x,y,z);at.add(g);return g};
 function add(at,name,geo,color,x=0,y=0,z=0){
  const mat=color?.isMaterial?color:new T.MeshStandardMaterial({color,roughness:.83});
  if(!color?.isMaterial)mat.userData.disposable=true;
  const m=new T.Mesh(geo,mat);m.name=name;geo.userData.temp=true;m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;at.add(m);return m
 }
 const box=(at,name,color,x,y,z,w,h,d)=>add(at,name,new T.BoxGeometry(w,h,d),color,x,y,z);
 const cyl=(at,name,color,x,y,z,top,base,h)=>add(at,name,new T.CylinderGeometry(top,base,h,48),color,x,y,z);
 function surface(at,name,color,pts,uv,ix){
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pts,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(ix);geo.computeVertexNormals();
  const m=add(at,name,geo,color);m.material.side=2;return m
 }
 function green(turf,edge){
  // The grass is an annulus with a rectangular outside boundary. No cap spans the mouth.
  const cup=group('Cup');cup.userData={radius:.22,depth:.38};
  function ring(at,name,col,r0,y0,r1,y1,rect=false){
   const pts=[],uv=[],ix=[];
   const corner=Math.atan2(2,1.2);
   const angles=Array.from({length:64},(_,j)=>j*Math.PI/32).concat([corner,Math.PI-corner,Math.PI+corner,2*Math.PI-corner]).sort((a,b)=>a-b);
   for(let j=0;j<=angles.length;j++){
    const a=angles[j%angles.length],c=Math.cos(a),s=Math.sin(a);
    for(const [r,y] of [[r0,y0],[rect?Math.min(1.2/Math.abs(c),2/Math.abs(s)):r1,y1]]){
     pts.push(c*r,y,s*r);uv.push(.5+c*r/2.4,.5+s*r/4)
    }
    const i=j*2;if(j<angles.length)ix.push(i,i+2,i+1,i+2,i+3,i+1)
   }
   surface(at,name,col,pts,uv,ix)
  }
  box(parent,'Green foundation',0x674629,0,-.492,0,4,.22,4);
  for(const s of [-1,1])box(parent,'Fringe',edge,1.6*s,-.19,0,.8,.38,4);
  for(const s of [-1,1])box(parent,'Support',0x564124,s*.7,-.2,0,.96,.39,4);
  for(const s of [-1,1])box(parent,'Support',0x564124,0,-.2,s*1.11,.44,.39,1.78);
  ring(parent,'Putting green',turf,.265,.005,0,.005,true);
  ring(cup,'Porcelain rim',0xfff8df,.22,.006,.265,.006);
  ring(cup,'Cup liner',0x263836,.22,-.38,.22,.006);
  cyl(cup,'Cup bottom',0x101a17,0,-.38,0,.22,.22,.01);
  const pole=group('Flagstick',0,0,0,cup);
  cyl(pole,'Pole',0xfffaf0,0,.94,0,.024,.032,2.60);
  for(const y of [.35,.95,1.55])cyl(pole,'Band',0x243a35,0,y,0,.033,.033,.24);
  cyl(pole,'Finial',0xe3ae3f,0,2.26,0,.055,.055,.08);
  const pts=[],uv=[],ix=[];
  for(let i=0;i<=12;i++){
   const t=i/12,j=i*2;
   for(const k of [0,1]){pts.push(.022+t*.9,2.19-.49*k-.09*t+.04*Math.sin(6*t),.12*Math.sin(7*t));uv.push(t,k)}
   if(i<12)ix.push(j,j+1,j+2,j+1,j+3,j+2)
  }
  surface(pole,'Flag',0xe62917,pts,uv,ix)
 }
 function tee(){
  const t=group('Tee box');
  box(t,'Tee mat',0x3f7135,0,.009,0,1.8,.01,1.52);
  box(t,'Aim line',0xffefbc,0,.018,.28,1.42,.01,.04);
  for(const s of [-1,1])cyl(t,'Tee marker',0xffbd37,s*.76,.07,.28,.08,.095,.14)
 }
 function lighthouse(colors={}){
  const tower=group('Lighthouse mill',0,1.125,0);
  const stone=colors.stone||0xede0bb,oak=colors.oak||0x714124,roof=colors.roof||0x9b3921;
  cyl(tower,'Stone footing',0x847663,0,.15,0,.85,.93,.3);
  cyl(tower,'Tapered tower',stone,0,1.21,0,.49,.83,2.08);
  for(const y of [.55,1.68]){
   const radius=.83-(y-.17)*.34/2.08;
   cyl(tower,'Painted course',roof,0,y,0,radius-.014,radius+.04,.32)
  }
  for(let i=0;i<8;i++){
   const a=i*Math.PI/4;
   const pane=group('Window',0,1.12,0,tower);pane.rotation.y=a;
   box(pane,'Oak frame',oak,0,0,.68,.24,.4,.085);
   box(pane,'Amber glass',0xffc661,0,0,.73,.16,.3,.025);
   box(pane,'Mullion',oak,0,0,.75,.025,.31,.024)
  }
  cyl(tower,'Gallery',oak,0,2.25,0,.72,.72,.12);
  if(colors.hive){
   for(let i=0;i<8;i++){
    const r=.66*Math.sqrt(1-(i/8)**2);
    cyl(tower,'Skep coil '+(i+1),i%2?roof:0xf0bc58,0,2.36+i*.125,0,r-.038,r+.018,.138)
   }
  }else{
  cyl(tower,'Lantern',0xffc557,0,2.55,0,.42,.42,.53);
  for(let i=0;i<12;i++){
   const a=i*Math.PI/6;
   cyl(tower,'Lantern frame',oak,.43*Math.sin(a),2.55,.43*Math.cos(a),.028,.028,.54)
  }
  cyl(tower,'Conical roof',roof,0,3.06,0,.045,.69,.58);
  cyl(tower,'Roof cap',0xe6ac44,0,3.38,0,.048,.09,.14);
  }
  const axle=cyl(tower,'Axle',oak,0,1.87,.76,.115,.115,.84);axle.rotation.x=Math.PI/2;
  const rotor=group('Rotor',0,1.87,1.12,tower);rotor.userData={axis:'Z',radiansPerSecond:.65};
  for(let i=0;i<4;i++){
   const arm=group('Spoke '+(i+1),0,0,0,rotor);arm.rotation.z=i*Math.PI/2+.65;
   box(arm,'Spar',oak,0,.86,0,.083,1.72,.09);
   box(arm,'Outer rail',oak,.31,1.09,0,.046,1.21,.06);
   for(let j=0;j<7;j++)box(arm,'Lattice',0xb07b44,.155,.49+j*.2,0,.35,.041,.055);
   box(arm,'Sail cloth',0xf5ddac,.155,1.07,-.038,.264,1.14,.024)
  }
  cyl(rotor,'Hub',0xd29836,0,0,.065,.145,.145,.23).rotation.x=Math.PI/2;
  return rotor
 }
 return {green,tee,lighthouse,box,cyl,group,surface}
}
export function mountLandmark(T,tile,design,sculpt){
 const kit=makeCourseKit(T,tile),{box}=kit;
 for(const s of [-1,1]){
  box(tile,'Masonry',0x645043,s*1,.48,0,.5,.96,.84);
  for(let j=0;j<6;j++)box(tile,'Stone',j%2?0xb2a18a:0x99866c,s, .08+j*.155,0,.5,.143,.89);
 }
 for(let j=0;j<12;j++)box(tile,'Deck',j%2?0xaa6836:0x95512d,0,1,(j-5.5)*.17,2.52,.25,.168);
 const mill=!design||/mill\b|lighthouse/i.test(design.name)||design.parts.some(p=>/mill\b|sail|spoke|blade|rotor/i.test(p.name));
 if(mill){
  const shade=r=>design?.parts.find(p=>r.test(p.name))?.color;
  return kit.lighthouse({hive:/beehive|honey bee|skep/i.test(design?.name||''),stone:shade(/tower|body/i),roof:shade(/roof|cap/i),oak:shade(/door|timber/i)})
 }
 const obj=sculpt(T,design);obj.position.y=1.125;tile.add(obj);
 for(const child of obj.children)child.material.userData.disposable=true;
 return null
}
// World space +Z points from the tee to the cup. All renderer positions reflect Z.
const forks=['','TWRBROHFRDRG','TDBLWLFLROFLLG','TOHRBRSRLDFRRG'];
export function kitCourse(layout){
 if(typeof layout!=='string'||!/^T[FLRWBSOHD]{1,16}G$/.test(layout))throw Error('Use a tee, 1–16 sections and a green.');
 const sign=layout.indexOf('L')>=0&&(!layout.includes('R')||layout.indexOf('L')<layout.indexOf('R'))?-1:1;
 const length=14+2*(layout.length%3),m=length/2,gate=sign*(2.6+(layout.length%3)*.3);
 const safe=-sign*5.55;
 const routes=[[[safe,m-3],[safe,m+3],[0,length]],[[gate,m-2.3],[gate,m+2.3],[0,length]]];
 const rocks=[[-sign,m,2.8],[-sign*3.2,m-1,.85],[-sign*3.2,m+1,.85]];
 const used={},tiles=[...layout].map((k,i)=>{
  let x=0,z=length*i/(layout.length-1);
  const n=used[k]=(used[k]||0)+1;
  if(k==='W'||k==='B'){x=gate;z=m}
  else if('OHSD'.includes(k)){x=sign*(n%2?5.65:-6.85);z=1+((i*3)%Math.floor(length-1))}
  else if(!'TG'.includes(k))x=safe;
  return {k,x,z,a:0,turn:0,c:1,s:0}
 });
 const objects=tiles.filter(t=>'OHSD'.includes(t.k));
 // Give each prop a distinct outside slot, clear of both suggested lines.
 const taken=new Set();
 for(const t of objects){
  for(let j=0;j<20;j++){
   const slot=(Math.floor(t.z/2)+j)%20;
   if(taken.has(slot))continue;
   taken.add(slot);t.x=sign*(slot<10?6.25:-7.25);t.z=-1+slot%10*(length+2)/9;break
  }
 }
 if(layout===forks[3])objects.push({k:'H',x:gate+sign*.95,z:m+2.25});
 return {layout,tiles,objects,routes,rocks,gate,m,sign,length,open:true,closed:false,x0:-80,z0:-80,cell:.02,nx:8000,nz:8000,teeX:0,teeZ:0,cupX:0,cupZ:length,cupR:.22};
}
export function kitSurface(c,x,z,lie=false){
 const u=x-c.gate,v=z-c.m;
 if(lie){
  if(x*c.sign>1.4&&Math.abs(v)<1.45&&Math.abs(u)>.68)return 4;
  if(c.objects.some(t=>t.k==='D'&&Math.hypot((x-t.x)/.72,(z-t.z)/.88)<1))return 3;
  return 1
 }
 let d=Math.min(8-Math.abs(x),z+2,c.length+2-z);
 for(const [a,b,r] of c.rocks)d=Math.min(d,Math.hypot(x-a,z-b)-r);
 if(c.layout.includes('W'))for(const s of [-1,1]){
  const a=Math.abs(u-s)-.25,b=Math.abs(v)-.445;
  d=Math.min(d,Math.hypot(Math.max(a,0),Math.max(b,0))+Math.min(0,Math.max(a,b)))
 }
 for(const t of c.objects)if(t.k!=='D')d=Math.min(d,Math.hypot(x-t.x,z-t.z)-({H:.34,O:.26,S:.66})[t.k]);
 return d
}
function forkMesh(T,c,design,sculpt){
 const root=new T.Group(),kit=makeCourseKit(T,root),{box,cyl,group}=kit;
 const {m,length:L,gate:g,sign:s}=c;
 const block=(name,col,x,y,z,w,h,d)=>box(root,name,col,x,y,-z,w,h,d);
 for(const a of [-1,1]){
  block('Outer bank',0x587f37,5*a,-.3,m,6,.6,L+4);
  block('Perimeter',0x874f2c,8.1*a,.14,m,.2,.28,L+4);
  block('Perimeter',0x874f2c,0,.14,m+a*(m+2.1),16.4,.28,.2);
 }
 block('Meadow',0x587f37,0,-.3,m-2,4,.6,L);
 const green=group('Green',0,0,-L);makeCourseKit(T,green).green(0x93bc51,0x587f37);
 kit.tee();
 for(const [i,route] of c.routes.entries()){
  let x=0,z=0;
  for(const [a,b] of route){
   const width=i?1.4:2.85;
   const strip=block(i?'Shortcut':'Scenic fairway',i?0xabc35b:0x88af49,(x+a)/2,.001,(z+b)/2,width,.003,Math.hypot(a-x,b-z));
   strip.rotation.y=-Math.atan2(a-x,b-z);
   if(b===L){const len=Math.hypot(a-x,b-z);strip.scale.z=(len-1.2)/len;strip.position.x-=.6*(a-x)/len;strip.position.z+=.6*(b-z)/len}
   if(b!==L)cyl(root,'Apron',i?0xabc35b:0x88af49,a,.001,-b,width/2,width/2,.004);
   x=a;z=b;
  }
 }
 block('Creek',0x388fa4,4.7*s,.006,m,6.6,.006,2.9);
 for(let i=0;i<19;i++)block('Bridge deck',i%2?0xa46b3c:0xc38a55,g,.022,m+(i-9)*.16,1.36,.03,.153);
 for(const [x,z,r] of c.rocks){
  cyl(root,'Granite',0x807e71,x,r*.23,-z,r*.82,r,r*.46);
  cyl(root,'Moss',0x456634,x,r*.49,-z,r*.65,r*.82,r*.08)
 }
 let piece=group('Crossing',g,0,-m),rotor;
 if(c.layout.includes('W'))rotor=mountLandmark(T,piece,design,sculpt);
 for(const {k,x,z} of c.objects){
  if(k==='D')cyl(root,'Sand',0xe8bc79,x,.006,-z,.72,.72,.01).scale.z=.88/.72;
  if(k==='H'){cyl(root,'Honey pot',0xa85422,x,.32,-z,.34,.34,.64);cyl(root,'Honey',0xffbd23,x,.65,-z,.29,.29,.035)}
  if(k==='O'){cyl(root,'Oak',0x644326,x,.94,-z,.19,.26,1.88);for(let j=0;j<3;j++)cyl(root,'Crown',0x386338,x,1.7+j*.4,-z,.63-j*.18,1-j*.18,.75)}
  if(k==='S'){cyl(root,'Cabin',0x966036,x,.54,-z,.66,.66,1.08);cyl(root,'Roof',0x743c25,x,1.34,-z,.06,.85,.58)}
 }
 root.name=design.name;
 root.userData={layout:c.layout,routes:c.routes,collision:{coordinates:'X right, Z forward, negate Z for GLB',perimeter:[-8,8,-2,c.length+2],rocks:c.rocks,objects:c.objects,bridgeCenter:[c.gate,c.m],bridgeWidth:1.36,creekDepth:2.9,creekSide:c.sign,cup:[0,c.length,.22],tee:[0,0]},units:'metres'};
 return {course:root,piece,rotor,tiles:[...c.tiles,{x:-8,z:-2},{x:8,z:L+2}]}
}

export function buildPreview(T,d,sculpt){return forkMesh(T,kitCourse(d.layout),d,sculpt)}
