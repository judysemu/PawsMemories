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
export function buildPreview(T,d,sculpt){
 const course=new T.Group();course.name=d.name;
 const route=plotLoop(d.layout);if(!route.closed)throw Error('The exit and tee must connect.');
 let rotor,piece;const turf=0x81ad48,bank=0x426c30,wood=0x976238;
 for(const t of route.tiles){
  const tile=new T.Group();tile.position.set(t.x,0,-t.z);tile.rotation.y=-t.a;course.add(tile);
  tile.name='Section '+course.children.length+' '+t.k;
  tile.userData={section:t.k,entry:[0,0,2],exit:[2*t.turn,0,t.turn?0:-2],width:2.4};
  const {green,tee,box,cyl,surface}=makeCourseKit(T,tile);
  if(t.k==='G')green(turf,bank);
  else{
   box(tile,'Earth',0x6b482c,0,-.32,0,4,.56,4);box(tile,'Fringe',bank,0,-.051,0,4,.092,4);
   if(t.turn){
    const p=[],uv=[],ix=[];
    for(let j=0;j<=32;j++){
     const a=j*Math.PI/64;
     for(const r of [.8,3.2]){p.push(t.turn*(2-r*Math.cos(a)),.005,2-r*Math.sin(a));uv.push(j/32,(r-.8)/2.4)}
     const i=j*2;if(j<32)ix.push(i,i+1,i+2,i+2,i+1,i+3)
    }
    surface(tile,'Bend',turf,p,uv,ix);
    for(const r of [.73,3.27])for(let j=0;j<16;j++){
     const a=(j+.5)*Math.PI/32;
     box(tile,'Curb',wood,t.turn*(2-r*Math.cos(a)),.085,2-r*Math.sin(a),.14,.18,r*Math.PI/32+.012).rotation.y=-t.turn*a
    }
   }else for(let j=0;j<12;j++)box(tile,'Turf',j%2?turf:0x7aa545,0,-.01,(j-5.5)/3,2.4,.03,1/3);
  }
  if(!t.turn)for(const s of [-1,1])box(tile,'Curb',wood,s*1.27,.085,0,.14,.18,4);
  if(t.k==='T')tee();
  if(t.k==='W'){piece=tile;rotor=mountLandmark(T,tile,d,sculpt)}
  if(t.k==='B'){
   box(tile,'Brook',0x328697,0,.012,0,4,.01,1.86);
   for(let j=0;j<14;j++)box(tile,'Bridge',j%2?wood:0xb88756,0,.04,(j-6.5)*.146,1.54,.045,.137)
  }
  if(t.k==='H'){cyl(tile,'Pot',0xac5b2e,.6,.29,0,.32,.26,.58);cyl(tile,'Honey',0xffad15,.6,.59,0,.28,.28,.04)}
  if(t.k==='D')cyl(tile,'Bunker',0xe4be7e,-.65,.01,0,.5,.5,.02).scale.z=1.76;
  if(t.k==='S'){
   box(tile,'Cabin',wood,-1.58,.49,0,.84,.98,1.22);
   for(const s of [-1,1])box(tile,'Roof',0x6d3326,-1.58+s*.25,1.06,0,.69,.09,1.44).rotation.z=-s*.58
  }
  if(t.k==='O'||t.k==='S'){
   cyl(tile,'Oak trunk',0x69442a,1.68,.9,0,.14,.23,1.8);
   for(let j=0;j<7;j++){
    const crown=new T.Mesh(new T.SphereGeometry(.64,14,10),new T.MeshStandardMaterial({color:j%2?0x507b32:0x365f28}));
    crown.position.set(1.68+Math.cos(j)*.53,1.85+.32*Math.cos(j*2),Math.sin(j)*.55);tile.add(crown)
   }
  }
 }
 course.userData={layout:d.layout,units:'metres',loop:true,cupRadius:.22};
 return {course,piece,rotor,tiles:route.tiles}
}
