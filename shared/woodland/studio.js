import {mountViews,angles} from './views.js';
import {readSheet,honeySheet,sheetDesign} from './blueprint.js';
import {TestBall} from './shot.js';
import {kitCourse,buildPreview} from './course.js';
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
 select{padding:10px;border-radius:8px;background:#25473a;color:white;font-size:14px;border:1px solid #648b70}
 #image{height:auto;width:min(100%,430px);cursor:crosshair;margin:8px auto}#image[hidden],#panels[hidden],button[hidden]{display:none}
 #panels{display:grid;grid-template-columns:2fr 1fr;gap:10px;padding:8px 0}figure{margin:0}figure:first-child{grid-row:span 2}figcaption{font-size:13px;color:#ffda8e}#panels canvas{height:auto;cursor:default;max-height:340px;object-fit:contain}
 nav{margin:7px 0}#photo{background:#e0efda;color:#214335}
 #viewGrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:10px}
 #viewGrid article{background:#203f36;padding:10px;border-radius:12px}#viewGrid canvas{height:auto;cursor:default;margin:8px 0}#viewGrid button{padding:8px;font-size:12px}#viewGrid nav{justify-content:flex-start}
 #multi{background:#0e211e;padding:6px 12px;border-radius:12px;margin:10px 0}#multi summary{font-weight:700;color:#ffd689}
 </style><section><header><h2>Willow workshop</h2><small>PAWSOME3D / MINI GOLF</small></header>
 <p>Take the wide fairway or risk the narrow bridge. Drag to rotate.</p>
 <nav><select id="view" aria-label="Preview"><option value="all">Whole course</option><option value="W">Landmark</option><option value="G">Cup and flag</option></select>
 <select id="direction" aria-label="Reference view"><option value="Sheet">Selected views</option><option>Overview</option><option>Top</option><option>Front</option><option>Right</option><option>Back</option><option>Left</option></select><button id="photo">Reference PNG</button></nav>
 <canvas aria-label="3D course preview"></canvas><output></output>
 <details id="multi"><summary>Multiviews · Upload, remove or download</summary>
 <p>Match each angle to its render. Uploaded images guide surface colors in the preview and GLB. Geometry stays fixed. Remove a view to exclude its colors and image. Restore brings back the generated angle.</p>
 <nav><span id="viewStatus" role="status"></span><button id="zipViews">Download selected ZIP</button></nav>
 <div id="viewGrid"></div><p>Images stay on this device. Save the ZIP before changing designs or leaving. JSON only saves the base design.</p></details>
 <nav><button id="longShot">Test wide route</button><button id="shortShot">Test shortcut</button><button id="straight">Test direct shot</button></nav>
 <p>Tests use the standalone map. Millbrook uses its original layout. Export Course GLB for the split fairways.</p>
 <nav><button id="go">Open legacy Millbrook layout</button><button id="glb">Course GLB</button><button id="piece">Piece GLB</button><button id="save">Save JSON</button></nav>
 <details><summary>Read a course blueprint or match photo colors</summary>
 <p>Use a full, upright Honey Bee technical sheet. For similar layouts, check the three crops before using the main view. Tap a photo to sample colors. Images stay local.</p>
 <nav><label>Choose blueprint or photo<input id="source" type="file" accept="image/jpeg,image/png,image/webp" hidden></label>
 <select id="material"><option value="tower|body">Tower</option><option value="roof|cap">Roof</option><option value="door|timber">Wood</option></select></nav>
 <canvas id="image" hidden></canvas>
 <button id="split" hidden>Split 4:3 sheet</button><p id="report" role="status"></p><div id="panels" hidden></div>
 <button hidden id="primary">Save main view PNG</button> <button hidden id="use">Preview Honey Bee template</button> <button id="clearSheet" hidden>Clear reference</button></details>
 <textarea rows="2" maxlength="480" aria-label="Landmark brief">A tapered stone lighthouse mill with a cedar roof and separate lattice spokes, a bridge over water and two routes through woodland.</textarea>
 <nav><button id="copy">Copy M4 prompt</button><label>Load JSON<input type="file" accept=".json" hidden></label><button id="reset">Willow sample</button></nav>
 <p>Paste the prompt into MiniMax Code and bring its JSON back here. Preview, edits and exports run locally.</p>
 <details><summary>Paste or edit mesh data</summary><textarea rows="6" maxlength="24000" aria-label="Mesh JSON"></textarea><button id="apply">Validate and preview</button></details>
 </section>`;
 const $=q=>ui.querySelector(q),out=$('output'),cv=$('canvas'),brief=$('section > textarea'),data=$('details textarea');
 const scene=new T.Scene(),cam=new T.OrthographicCamera(-3,3,3,-3,.1,80),renderer=new T.WebGLRenderer({canvas:cv,antialias:true});
 renderer.setPixelRatio(Math.min(2,window.devicePixelRatio));scene.background=new T.Color(0xcee1d7);
 const light=new T.DirectionalLight(0xffe5b4,2.4);light.position.set(4,7,3);
 scene.add(light,new T.HemisphereLight(0xfff9ee,0x8f9683,1.9));
 let design,group,rotor,piece,tiles,yaw=.35,pitch=.92,drag=null,alive=true;
 function frame(az,el,width,height,focus='all'){
  const c=Math.cos(az),s=Math.sin(az),sn=Math.sin(el),cs=Math.cos(el);
  const points=focus==='all'?tiles:[tiles.find(t=>t.k===focus)];
  const xs=points.map(t=>t.x),zs=points.map(t=>-t.z);
  const mid=v=>(Math.min(...v)+Math.max(...v))/2;
  const x=mid(xs),z=mid(zs),y=focus==='W'?1.88:focus==='G'?.94:1.45;
  let h=0;
  for(const t of points){
   const u=t.x-x,v=-t.z-z;
   h=Math.max(h,(Math.abs(u*c-v*s)+2.9)*height/width,Math.abs(u*s+v*c)*sn+2.85*sn+3.35*cs)
  }
  if(focus!=='all')h=Math.max(focus==='G'?2.7:3.65,2.9*height/width);
  Object.assign(cam,{left:-h*width/height,right:h*width/height,top:h,bottom:-h});
  cam.position.set(x+35*s*cs,y+35*sn,z+35*c*cs);cam.lookAt(x,y,z);cam.updateProjectionMatrix();
 }
 function draw(){
  const w=cv.clientWidth,h=cv.clientHeight;if(!h||!w||!alive||!group)return;
  if(cv.width!==Math.floor(w*renderer.getPixelRatio())||cv.height!==Math.floor(h*renderer.getPixelRatio()))renderer.setSize(w,h,false);
  frame(yaw,pitch,w,h,$('#view').value);renderer.render(scene,cam)
 }
 let animation=0;
 const marble=new T.Mesh(new T.SphereGeometry(.16,20,16),new T.MeshStandardMaterial({color:0xffffff}));
 scene.add(marble);marble.visible=false;
 function stopShot(){cancelAnimationFrame(animation);marble.visible=false}
 function demo(index){
  stopShot();$('#view').value='all';$('#view').onchange();
  const c=kitCourse(design.layout),ball=new TestBall(c);
  const route=index===2?[[0,c.length]]:c.routes[index];
  const frames=[];
  for(const [x,z] of route){
   let best=Infinity,chosen;
   const angle=Math.atan2(x-ball.x,z-ball.z);
   for(let n=1;n<=100;n++){
    const trial=Object.assign(new TestBall(c),ball);
    trial.Shoot(angle,n/100);
    for(let i=0;i<1650&&trial.state!==4&&trial.state!==0;i++)trial.Tick(1/120);
    const error=Math.hypot(trial.x-x,trial.z-z);
    if(error<best){best=error;chosen=n/100}
   }
   ball.Shoot(angle,index===2?.8:chosen);
   for(let i=0;i<1650&&ball.state!==4&&ball.state!==0;i++){
    ball.Tick(1/120);frames.push([ball.x,.17-ball.fall,-ball.z])
   }
  }
  const start=performance.now();marble.visible=true;out.textContent='Simulating shot…';
  function step(now){
   const i=Math.max(0,Math.floor((now-start)*.48));
   if(i<frames.length){marble.position.set(...frames[i]);draw();animation=requestAnimationFrame(step)}
   else{marble.visible=false;draw();out.textContent=index===2?(ball.z<c.m?'Direct shot blocked':'Check barrier'):(ball.state===4?'Holed in '+ball.strokes+' · '+ball.penalties+' penalties':'Route needs review')}
  }
  animation=requestAnimationFrame(step)
 }
 ;['longShot','shortShot','straight'].forEach((id,i)=>$('#'+id).onclick=()=>demo(i));
 function dispose(){stopShot();if(group){scene.remove(group);group.traverse(o=>{o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose()})}}
 function load(d,reset=true){
  validateMesh(d);
  const adjusted=d;
  const built=buildPreview(T,adjusted,sculpt);
  dispose();design=adjusted;group=built.course;piece=built.piece;rotor=built.rotor;tiles=built.tiles;scene.add(group);
  data.value=JSON.stringify(design);
  out.textContent=design.name+' · '+tiles.length+' sections · Two routes · 1 tee · 1 cup · 1 flag';
  $('#view').onchange=()=>{const v=$('#view').value;yaw=v==='W'?.34+piece.rotation.y:v==='G'?-.52:.35;pitch=v==='all'?.92:v==='W'?.31:.59;draw()};
  updateViews(group,reset);$('#view').onchange()
 }
 const updateViews=mountViews({T,$,save,refresh:draw,
  camera(k){frame(...angles[k],128,128);cam.updateMatrixWorld(true);return cam.clone()},
  render(k,size){
   stopShot();
   const ratio=renderer.getPixelRatio(),copy=document.createElement('canvas');
   copy.width=copy.height=size;
   try{
    renderer.setPixelRatio(1);renderer.setSize(size,size,false);
    frame(...angles[k],size,size);renderer.render(scene,cam);
    copy.getContext('2d').drawImage(cv,0,0);return copy
   }finally{renderer.setPixelRatio(ratio);draw()}
  }
 });
 const photo=$('#source'),image=$('#image');
 let sourceImage=null,sheet=null;
 function clearSheet(){
  if(brief.value===honeySheet.brief)brief.value=brief.defaultValue;
  sourceImage=null;sheet=null;photo.value='';image.hidden=true;
  for(const id of ['split','panels','use','primary','clearSheet'])$('#'+id).hidden=true;
  $('#panels').replaceChildren();$('#report').textContent='';
 }
 $('#clearSheet').onclick=clearSheet;
 function split(force){
  sheet=readSheet(sourceImage,force);
  if(!sheet){$('#split').hidden=false;out.textContent='Photo mode · Tap a color or split a technical sheet.';return}
  $('#split').hidden=true;$('#panels').hidden=false;$('#primary').hidden=false;
  const known=sheet.score>=.89;
  $('#use').hidden=!known;
  $('#report').textContent=known?'Honey Bee Hazard · Hole 5. One tee, one mill, one flag. The drop is a transfer. Preview uses a split fairway without the underground tunnel.':'Technical sheet · Verify all three crops. Only the main view goes into the model.';
  for(const [key,label] of [['primary','Main · one model'],['plan','Plan · placement only'],['detail',known?'Detail A · same windmill':'Detail A · existing object']]){
   const f=document.createElement('figure'),cap=document.createElement('figcaption');cap.textContent=label;
   f.append(sheet.panels[key],cap);$('#panels').append(f)
  }
  if(known)brief.value=honeySheet.brief;
  out.textContent='Sheet separated · 1 model input · 2 supporting views';
 }
 $('#split').onclick=()=>split(true);
 $('#use').onclick=()=>load(sheetDesign(willow));
 $('#primary').onclick=()=>sheet.panels.primary.toBlob(b=>{if(b)save(b,'primary.png')});
 photo.onchange=async()=>{
  const f=photo.files[0];if(!f)return;clearSheet();
  if(f.size>15000000||!/^image\/(png|jpeg|webp)$/.test(f.type)){out.textContent='Choose a PNG, JPEG or WebP under 15 MB.';return}
  const url=URL.createObjectURL(f);
  try{const img=new Image();img.src=url;await img.decode();if(img.naturalWidth*img.naturalHeight>40000000)throw Error();
   image.width=640;image.height=Math.max(1,Math.min(960,Math.round(640*img.height/img.width)));
   image.getContext('2d').drawImage(img,0,0,image.width,image.height);image.hidden=false;
   sourceImage=img;$('#clearSheet').hidden=false;split(false)
  }catch{out.textContent='Image could not be read.'}finally{URL.revokeObjectURL(url)}
 };
 image.onclick=e=>{
  const rect=image.getBoundingClientRect(),ctx=image.getContext('2d');
  const rgb=ctx.getImageData((e.clientX-rect.left)*image.width/rect.width,(e.clientY-rect.top)*image.height/rect.height,1,1).data;
  const color='#'+[...rgb.slice(0,3)].map(n=>n.toString(16).padStart(2,'0')).join('');
  const d=structuredClone(design),r=new RegExp($('#material').value,'i');
  let found=false;
  for(const p of d.parts)if(r.test(p.name)){p.color=color;found=true}
  if(found){load(d,false);out.textContent='Sampled '+color+' · Preview and export updated.'}else out.textContent='This design has no matching material.'
 };
 function apply(raw){try{if(raw.length>24000)throw Error('JSON exceeds 24 KB');load(JSON.parse(raw.trim().replace(/^```json\s*|\s*```$/gi,'')))}catch(e){out.textContent='Kept previous model. '+e.message}}
 function save(blob,ext){
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=design.name.replace(/[^a-z0-9-]/gi,'-')+'.'+ext;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }
 $('#save').onclick=()=>save(new Blob([JSON.stringify(design)],{type:'application/json'}),'json');
 for(const id of ['glb','piece'])$('#'+id).onclick=async()=>{try{
  const target=id==='piece'?piece.clone():group;
  if(id==='piece'){target.position.set(0,0,0);target.rotation.set(0,0,0)}
  const file=await new Exporter().parseAsync(target,{binary:true});save(new Blob([file],{type:'model/gltf-binary'}),id==='piece'?'piece.glb':'glb');out.textContent='Exported '+Math.ceil(file.byteLength/1024)+' KB'}catch(e){out.textContent=e.message}};
 $('#go').onclick=()=>openCourse(design);
 $('#apply').onclick=()=>apply(data.value);$('#reset').onclick=()=>{clearSheet();brief.value=brief.defaultValue;load(willow)};
 $('input[accept=".json"]').onchange=async e=>{const file=e.target.files[0];if(file&&file.size<=24000)apply(await file.text());else out.textContent='Select JSON under 24 KB';e.target.value=''};
 $('#copy').onclick=async()=>{
  const text=meshInstruction+(sheet?' Only reconstruct the main isometric. A plan is placement guidance. A detail, inset or cutaway is the SAME object. Never copy legends, callouts, dimensions or title blocks.':'')+'\nBrief: '+brief.value+(!image.hidden?' Use attached photo for materials and silhouette. Keep the course constraints.':'');
  try{await navigator.clipboard.writeText(text);out.textContent='Prompt copied. Run it in MiniMax Code.'}
  catch{const tmp=document.createElement('textarea');tmp.value=text;$('section').append(tmp);tmp.select();out.textContent='Copy the selected prompt.'}
 };
 if(generate){
  const b=document.createElement('button');b.textContent='Generate with M4 API · separate billing';$('section').append(b);
  b.onclick=async()=>{
   if(!confirm('Send the brief to MiniMax for one potentially billable API request? Desktop credits are separate.'))return;
   b.disabled=true;out.textContent='Requesting one design…';
   try{const result=await generate(brief.value);if(alive){load(sheet?.score>=.89&&brief.value===honeySheet.brief?{...result.design,name:honeySheet.name,layout:honeySheet.layout}:result.design);if(result.cached)out.textContent+=' · cached'}}
   catch(e){out.textContent=e.message}finally{b.disabled=false}
  }
 }
 cv.onpointerdown=e=>{cv.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,yaw,pitch]};
 cv.onpointermove=e=>{if(drag){yaw=drag[2]-(e.clientX-drag[0])*.012;pitch=Math.max(.04,Math.min(1.38,drag[3]+(e.clientY-drag[1])*.009));draw()}};
 cv.onpointerup=cv.onpointercancel=()=>drag=null;
 load(willow);const ro=new ResizeObserver(draw);ro.observe(cv);
 return ()=>{alive=false;ro.disconnect();dispose();marble.geometry.dispose();marble.material.dispose();renderer.dispose();ui.replaceChildren()}
}
