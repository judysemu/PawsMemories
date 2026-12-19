// Shared by the authoring tool and the course player. Never execute model output.
export const meshInstruction = `Design an original, richly detailed woodland mini golf landmark. Output JSON only:
{"name":"title","layout":"TWRBROHFRDRG","parts":[{"name":"part","color":"#966334","rings":[[0,0,0,0.7,0.6],[0,1,0,0.4,0.4]]}]}.
For technical sheets reconstruct only the main isometric. Top views locate pieces. Cutaways and inset views describe the same object, never extra copies. Do not construct labels or dimension lines. A transfer drain is not a scoring cup. Two unequal routes around a solid central obstacle with only perimeter rails, one tee, one sunken cup and one flagstick with a single flag are supplied by the engine. Never include any tee, hole, cup, flagstick, flag or green among the parts. For windmills use a tapered lighthouse tower with a lantern and conical roof. Name its tower, door and roof materials explicitly. Four lattice spokes and an axle are separate engine parts. Use 8 to 24 parts, each a closed loft of 2 to 12 elliptical horizontal rings [x,y,z,xRadius,zRadius] in metres. Y up, front +Z. Strictly increasing y from 0 to 3.5 per part, radii at least 0.01. Keep abs(x)+xRadius and abs(z)+zRadius <=1. At least one part rests on y=0. Build an inventive silhouette with layered details, warm timber, moss, amber glazing, weathered stone or copper as appropriate. No external assets. Names 1–48 characters. One W socket receives the entire custom landmark above an automatic turf underpass. Do not model the base, turf or course in parts. Layout is T tee, 1–16 intermediate letters including exactly one W, G cup. Other letters F straight, L left, R right, B bridge, O oak, H honey, S shack, D sand. Never close a loop. Use a wide longer fairway and a shorter hazardous bridge to the same distant cup. Use compact JSON and leading zeros for decimals.`;
export function validateMesh(input){
 const fail=msg=>{throw Error(msg)};
 const keys=(a,list)=>{if(!a||typeof a!=='object'||Object.keys(a).sort().join()!==list)fail('Unexpected design fields')};
 const name=s=>{if(typeof s!=='string'||!s.trim()||s.length>48||/[<>\x00-\x1f]/.test(s))fail('Invalid name')};
 keys(input,'layout,name,parts');name(input.name);
 const {layout,parts}=input;
 if(typeof layout!=='string'||!/^T[FLRBOWHSD]{1,16}G$/.test(layout)||layout.split('W').length!==2)fail('Include exactly one landmark socket');
 let x=0,z=0,a=0;const cells=new Set();
 for(const k of layout){
  const key=x+','+z;if(cells.has(key))fail('Track crosses itself');cells.add(key);
  a+=(k==='R'?1:k==='L'?-1:0)*Math.PI/2;
  x+=Math.round(Math.sin(a));z+=Math.round(Math.cos(a))
 }
 if(!Array.isArray(parts)||!parts.length||parts.length>32)fail('Expected 1–32 parts');
 let grounded=false;
 for(const p of parts){
  keys(p,'color,name,rings');name(p.name);
  if(/(?:^|[^a-z])(?:flag(?:stick|pole)?|pennant|cup|hole|tee(?:box)?|green)(?:[^a-z]|$)/i.test(p.name))fail('The course supplies its own tee, cup and flag. Remove '+p.name);
  if(typeof p.color!=='string'||!/^#[a-f0-9]{6}$/i.test(p.color)||!Array.isArray(p.rings)||p.rings.length<2||p.rings.length>12)fail('Invalid color or ring count');
  let last=-1;
  for(const r of p.rings){
   if(!Array.isArray(r)||r.length!==5||!r.every(Number.isFinite))fail('Invalid coordinates');
   const [x,y,z,u,v]=r;
   if(y<0||y>3.5||y-last<.0001||u<.01||v<.01||Math.abs(x)+u>1.000001||Math.abs(z)+v>1.000001)fail('Outside socket or unordered rings in '+p.name);
   last=y;if(y===0)grounded=true;
  }
 }
 if(!grounded)fail('Landmark floats above base');
 return input
}
export function loft(rings,n=32){
 const vertices=[],indices=[];
 for(let i=0;i<rings.length;i++){
  const [x,y,z,u,v]=rings[i];
  for(let j=0;j<n;j++){
   const a=j*Math.PI*2/n,b=i*n+j,c=i*n+(j+1)%n;
   vertices.push(x+u*Math.cos(a),y,z+v*Math.sin(a));
   if(i)indices.push(b-n,b,c,c,c-n,b-n);
  }
 }
 const end=(rings.length-1)*n;
 for(let j=1;j<n-1;j++)indices.push(0,j,j+1,end,end+j+1,end+j);
 return {vertices,indices}
}
export function sculpt(T,design){
 validateMesh(design);
 const group=new T.Group();group.name=design.name;
 for(const part of design.parts){
  const {vertices,indices}=loft(part.rings);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.setIndex(indices);geo.computeVertexNormals();
  geo.userData.temp=true;
  const m=new T.Mesh(geo,new T.MeshStandardMaterial({color:part.color,roughness:.78}));
  m.name=part.name;m.castShadow=m.receiveShadow=true;group.add(m);
 }
 return group
}
