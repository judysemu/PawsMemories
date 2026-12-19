import {meshInstruction,validateMesh,sculpt} from './mesh.js';
import willow from './willow.js';

// Same private preview on Pawsome3D and in Millbrook. No network on mount.
export function mountStudio(root,T,Exporter,openCourse,generate=null){
 const ui=root.attachShadow?root.shadowRoot||root.attachShadow({mode:'open'}):root;
 ui.innerHTML=`<style>
 *{box-sizing:border-box}section{background:#132b26;color:#fff6df;max-width:900px;margin:auto;padding:18px;border-radius:20px;font:15px/1.4 system-ui}
 h2{font:600 30px Georgia;margin:0}header,nav{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
 p{margin:5px 0 12px;color:#c0d6c8}button,label{background:#295046;color:white;font:600 14px system-ui;border:none;padding:12px;border-radius:9px;cursor:pointer}button:disabled{opacity:.5}
 textarea{display:block;width:100%;background:#0e211e;border:1px solid #59796d;border-radius:10px;font:16px system-ui;color:ivory;padding:10px;resize:vertical;margin:9px 0}
 canvas{width:100%;height:clamp(250px,40vh,420px);border-radius:14px;display:block;touch-action:none;cursor:grab}
 #go,#copy{background:#f5c46b;color:#172b24}summary{cursor:pointer;padding:10px 0}
 output{display:block;color:#ffd689;margin:10px 0;overflow-wrap:anywhere}small{color:#bad4c9}
 </style><section><header><h2>Willow workshop</h2><small>PAWSOME3D / MINI GOLF</small></header>
 <p>Design a landmark over a playable turf tunnel. Drag to rotate.</p>
 <canvas aria-label="3D landmark preview"></canvas><output></output>
 <nav><button id="go">Build in Millbrook</button><button id="glb">Piece GLB</button><button id="save">Save JSON</button></nav>
 <textarea rows="2" maxlength="480" aria-label="Landmark brief">A honeycomb windmill with ivory sails and a cedar roof, followed by a bridge and a right turn.</textarea>
 <nav><button id="copy">Copy M4 prompt</button><label>Load JSON<input type="file" accept=".json" hidden></label><button id="reset">Willow sample</button></nav>
 <p>Paste the prompt into MiniMax Code and bring its JSON back here. Preview, edits and exports run locally.</p>
 <details><summary>Paste or edit mesh data</summary><textarea rows="6" maxlength="24000" aria-label="Mesh JSON"></textarea><button id="apply">Validate and preview</button></details>
 </section>`;
 const $=q=>ui.querySelector(q),out=$('output'),cv=$('canvas'),brief=$('textarea'),data=$('details textarea');
 const scene=new T.Scene(),cam=new T.OrthographicCamera(-3,3,3,-3,.1,80),renderer=new T.WebGLRenderer({canvas:cv,antialias:true});
 renderer.setPixelRatio(Math.min(2,window.devicePixelRatio));scene.background=new T.Color(0xcee1d7);
 const light=new T.DirectionalLight(0xffe5b4,2.4);light.position.set(4,7,3);
 scene.add(light,new T.HemisphereLight(0xfff9ee,0x8f9683,1.9));
 let design,group,yaw=.47,pitch=.29,drag=null,alive=true;
 function draw(){
  const w=cv.clientWidth,h=cv.clientHeight;if(!h||!w||!alive)return;
  renderer.setSize(w,h,false);const half=Math.max(3,3.2*h/w);
  Object.assign(cam,{left:-half*w/h,right:half*w/h,top:half,bottom:-half});
  cam.position.set(12*Math.sin(yaw)*Math.cos(pitch),1.7+12*Math.sin(pitch),12*Math.cos(yaw)*Math.cos(pitch));cam.lookAt(0,1.7,0);cam.updateProjectionMatrix();renderer.render(scene,cam)
 }
 function dispose(){if(group){scene.remove(group);group.traverse(o=>{o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose()})}}
 function load(d){
  const model=sculpt(T,validateMesh(d));dispose();design=d;group=new T.Group();scene.add(group);
  const maps=new Map();
  function grain(wood){
   if(maps.has(wood))return maps.get(wood);
   const img=document.createElement('canvas');img.width=img.height=256;
   const g=img.getContext('2d');g.fillStyle='#f6f6f6';g.fillRect(0,0,256,256);
   let state=119;const random=()=>((state=state*16807%2147483647)/2147483647);
   for(let i=0;i<18000;i++){
    g.fillStyle=random()>.5?'#ffffff4d':'#37251835';
    g.fillRect(random()*256,random()*256,wood?random()*39:1,wood?.5:random()*5)
   }
   const map=new T.CanvasTexture(img);map.colorSpace=T.SRGBColorSpace;maps.set(wood,map);return map
  }
  function block(color,x,y,z,w,h,l){
   const obj=new T.Mesh(new T.BoxGeometry(w,h,l),new T.MeshStandardMaterial({color,map:grain(h>.07)}));obj.position.set(x,y,z);group.add(obj)
  }
  block(0x654028,0,-.23,0,4,.4,4);block(0x436531,0,-.04,0,4,.06,4);
  for(let j=0;j<16;j++)block(j%2?0x76a541:0x80ae4a,0,-.015,(j-7.5)/4,2.4,.03,.25);
  for(const x of [-1,1]){
   block(0x81512a,1.27*x,.09,0,.14,.18,4);
   block(0x75513a,x,.48,0,.5,.96,.84);
   block(0x98592c,x,.12,0,.56,.24,.92)
  }
  for(let j=0;j<12;j++)block(j%2?0xaa6836:0x95512d,0,1,(j-5.5)*.17,2.52,.25,.168);
  for(const x of [-1,1]){
   for(let i=0;i<6;i++)block(i%2?0xb2a18a:0x99866c,x,.31+i*.12,0,.53,.113,.89);
   for(let j=0;j<8;j++)block(0xb17a41,x*1.27,.12,(j-3.5)*.49,.16,.22,.053)
  }
  model.position.y=1.125;group.add(model);
  group.name=d.name;group.userData={layout:d.layout,units:'m',entry:[0,0,2],exit:[0,0,-2],width:2.4,clearWidth:1.5};
  data.value=JSON.stringify(d,null,2);out.textContent=d.name+' · '+d.parts.length+' custom parts · '+d.layout+' · 4 m × 4 m';draw()
 }
 function apply(raw){try{if(raw.length>24000)throw Error('JSON exceeds 24 KB');load(JSON.parse(raw.trim().replace(/^```json\s*|\s*```$/gi,'')))}catch(e){out.textContent='Kept previous model. '+e.message}}
 function save(blob,ext){
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=design.name.replace(/[^a-z0-9-]/gi,'-')+'.'+ext;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }
 $('#save').onclick=()=>save(new Blob([JSON.stringify(design)],{type:'application/json'}),'json');
 $('#glb').onclick=async()=>{try{const file=await new Exporter().parseAsync(group,{binary:true});save(new Blob([file],{type:'model/gltf-binary'}),'glb');out.textContent='Exported '+Math.ceil(file.byteLength/1024)+' KB'}catch(e){out.textContent=e.message}};
 $('#go').onclick=()=>openCourse(design);
 $('#apply').onclick=()=>apply(data.value);$('#reset').onclick=()=>load(willow);
 $('input').onchange=async e=>{const file=e.target.files[0];if(file&&file.size<=24000)apply(await file.text());else out.textContent='Select JSON under 24 KB';e.target.value=''};
 $('#copy').onclick=async()=>{
  const text=meshInstruction+'\nBrief: '+brief.value;
  try{await navigator.clipboard.writeText(text);out.textContent='Prompt copied. Run it in MiniMax Code.'}
  catch{const tmp=document.createElement('textarea');tmp.value=text;$('section').append(tmp);tmp.select();out.textContent='Copy the selected prompt.'}
 };
 if(generate){
  const b=document.createElement('button');b.textContent='Generate with M4 API · separate billing';$('section').append(b);
  b.onclick=async()=>{
   if(!confirm('Send the brief to MiniMax for one potentially billable API request? Desktop credits are separate.'))return;
   b.disabled=true;out.textContent='Requesting one design…';
   try{const result=await generate(brief.value);if(alive){load(result.design);if(result.cached)out.textContent+=' · cached'}}
   catch(e){out.textContent=e.message}finally{b.disabled=false}
  }
 }
 cv.onpointerdown=e=>{cv.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,yaw,pitch]};
 cv.onpointermove=e=>{if(drag){yaw=drag[2]-(e.clientX-drag[0])*.012;pitch=Math.max(.04,Math.min(1.38,drag[3]+(e.clientY-drag[1])*.009));draw()}};
 cv.onpointerup=cv.onpointercancel=()=>drag=null;
 load(willow);const ro=new ResizeObserver(draw);ro.observe(cv);
 return ()=>{alive=false;ro.disconnect();dispose();renderer.dispose();ui.replaceChildren()}
}
