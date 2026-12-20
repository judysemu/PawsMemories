import {zipSync,strToU8} from 'three/examples/jsm/libs/fflate.module.js';
import {lies,motion} from './play.js';
import {mountViews,angles} from './views.js';
import {readSheet,honeySheet,sheetDesign} from './blueprint.js';
import {TestBall} from './shot.js';
import {kitCourse,buildPreview} from './course.js';
import {meshInstruction,validateMesh,sculpt} from './mesh.js';
import willow from './willow.js';

// Same private preview on Pawsome3D and in Millbrook. No network on mount.
export function mountStudio(root,T,Exporter,openCourse,generate=null,runtime=""){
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
 fieldset{border:1px solid #557762;border-radius:12px}input[type=number]{width:68px;font:inherit;padding:5px}#package,#swing{background:#ffcb6b;color:#183329} #multi{background:#0e211e;padding:6px 12px;border-radius:12px;margin:10px 0}#multi summary{font-weight:700;color:#ffd689}
 </style><section><header><h2>Willow workshop</h2><small>PAWSOME3D / MINI GOLF</small></header>
 <p>Take the wide fairway or risk the narrow bridge. Drag to rotate.</p>
 <nav><select id="view" aria-label="Preview"><option value="all">Whole course</option><option value="W">Landmark</option><option value="G">Cup and flag</option></select>
 <select id="direction" aria-label="Reference view"><option value="Sheet">Selected views</option><option>Overview</option><option>Top</option><option>Front</option><option>Right</option><option>Back</option><option>Left</option></select><button id="photo">Reference PNG</button></nav>
 <canvas aria-label="3D course preview"></canvas><output></output>
 <details id="multi"><summary>Multiviews · Upload, remove or download</summary>
 <p>Match each angle to its render. Uploaded images guide surface colors in the preview and GLB. Geometry stays fixed. Remove a view to exclude its colors and image. Restore brings back the generated angle.</p>
 <nav><span id="viewStatus" role="status"></span><button id="zipViews">Download selected ZIP</button></nav>
 <div id="viewGrid"></div><p>Images stay on this device. Save the ZIP before changing designs or leaving. JSON saves the base design and hole settings.</p></details>
 <fieldset id="rules"><legend>Hole settings</legend>
 <nav><label>Crossing <select id="crossing"><option value="windmill">Windmill</option><option value="watermill">Watermill</option><option value="drawbridge">Drawbridge</option><option value="fixed">Open bridge</option></select></label>
 <label>Side hazard <select id="special"><option value="pipe">Underground pipe</option><option value="loop">Loop track</option><option value="false">False cup</option><option value="none">None</option></select></label>
 <label>Par <select id="par"><option>2</option><option selected>3</option><option>4</option><option>5</option><option>6</option><option>7</option></select></label></nav>
 <nav><label>Hill (m) <input type="number" min="0" max=".36" step=".01" id="hill" value=".16"></label>
 <label>Grain (%) <input type="number" min="-35" max="35" id="grain" value="13"></label>
 <label>Max m/s <input type="number" id="maxSpeed" min="5" max="11" step=".01" value="7.88"></label></nav></fieldset>
 <p>Positive grain favors shots toward the green. A water miss costs one penalty stroke. Adjust aim from straight ahead, then putt again from your lie.</p>
 <nav><label>Aim ° <input id="bearing" type="number" min="-180" max="180" value="0"></label>
 <label>Power <input id="strength" type="range" min="1" max="100" value="55"><span id="percent">55%</span></label>
 <button id="swing">Putt</button><button id="waitGate">Wait 1 s</button><button id="restart">Back to tee</button></nav>
 <nav><button id="longShot">Test wide route</button><button id="shortShot">Test shortcut</button><button id="straight">Test direct shot</button></nav>
 <p>Course GLB includes terrain, animated hazards and rule data. Course ZIP adds the physics engine and example. Millbrook uses its original layout.</p>
 <nav><button id="go">Open legacy Millbrook layout</button><button id="package">Course ZIP</button><button id="glb">Course GLB</button><button id="piece">Piece GLB</button><button id="save">Save JSON</button></nav>
 <details><summary>Read a course blueprint or match photo colors</summary>
 <p>Use a full, upright Honey Bee technical sheet. For similar layouts, check the three crops before using the main view. Tap a photo to sample colors. Images stay local.</p>
 <nav><label>Choose blueprint or photo<input id="source" type="file" accept="image/jpeg,image/png,image/webp" hidden></label>
 <select id="material"><option value="tower|body">Tower</option><option value="roof|cap">Roof</option><option value="door|timber">Wood</option></select></nav>
 <canvas id="image" hidden></canvas>
 <button id="split" hidden>Split 4:3 sheet</button><p id="report" role="status"></p><div id="panels" hidden></div>
 <button hidden id="primary">Save main view PNG</button> <button hidden id="use">Preview Honey Bee template</button> <button id="clearSheet" hidden>Clear reference</button></details>
 <textarea rows="2" maxlength="480" aria-label="Landmark brief">A tapered stone lighthouse mill with a cedar roof and separate lattice spokes, a bridge over water and two routes through woodland.</textarea>
 <nav><button id="parse">Apply hole settings from brief</button><button id="copy">Copy M4 prompt</button><label>Load JSON<input type="file" accept=".json" hidden></label><button id="reset">Willow sample</button></nav>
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
 let animation=0,map,player;
 const options=()=>({crossing:$('#crossing').value,special:$('#special').value,par:+$('#par').value,hill:+$('#hill').value,grain:+$('#grain').value/100,maxSpeed:+$('#maxSpeed').value});
 function showPlayer(){
  const b=player,c=map.config;
  marble.visible=b.state!==4;
  marble.position.set(b.x,b.state===5?b.trackY:b.Height(b.x,b.z)+.14-b.fall,-b.z);
  map.animate(b.clock);
  const delta=b.strokes-c.rules.par;
  const text=b.state===4?'Holed · '+(delta===0?'Even par':(delta>0?'+':'')+delta):b.state===5?c.rules.special:lies[b.ClassAt(b.x,b.z)];
  out.textContent=text+' · '+b.strokes+' strokes · Par '+c.rules.par+' · '+Math.hypot(b.vx,b.vz).toFixed(2)+' m/s · '+(motion(c,b.clock).blocked?'Closed':'Open')+' · '+b.event;
  draw()
 }
 $('#strength').oninput=()=>$('#percent').textContent=$('#strength').value+'%';
 $('#restart').onclick=()=>{stopShot();player.Reset();showPlayer()};
 $('#waitGate').onclick=()=>{if(player.state===0){stopShot();player.clock++;showPlayer()}};
 $('#swing').onclick=()=>{
  if(player.state!==0)return;
  stopShot();$('#view').value='all';$('#view').onchange();
  player.Shoot(+$('#bearing').value*Math.PI/180,+$('#strength').value/100);
  let last=performance.now(),debt=0;
  function tick(now){
   debt+=Math.min(.1,(now-last)/1000);last=now;
   while(debt>=1/120){player.Tick(1/120);debt-=1/120}
   showPlayer();if(player.state!==0&&player.state!==4)animation=requestAnimationFrame(tick)
  }
  animation=requestAnimationFrame(tick)
 };
 $('#rules').onchange=()=>{for(const e of ui.querySelectorAll('#rules input'))if(!e.reportValidity())return;load(design,false)};

 const marble=new T.Mesh(new T.SphereGeometry(.112,20,16),new T.MeshStandardMaterial({color:0xffffff}));
 scene.add(marble);marble.visible=false;
 function stopShot(){cancelAnimationFrame(animation);if(player&&player.state!==0&&player.state!==4)player.Reset();marble.visible=false;map?.animate(0)}
 function demo(index){
  stopShot();$('#view').value='all';$('#view').onchange();
  const c=map.config,ball=new TestBall(c);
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
    ball.Tick(1/120);frames.push([ball.x,ball.state===5?ball.trackY:ball.Height(ball.x,ball.z)+.14-ball.fall,-ball.z,ball.clock])
   }
  }
  const start=performance.now();marble.visible=true;out.textContent='Simulating shot…';
  function step(now){
   const i=Math.max(0,Math.floor((now-start)*.48));
   if(i<frames.length){marble.position.set(...frames[i]);map.animate(frames[i][3]);draw();animation=requestAnimationFrame(step)}
   else{marble.visible=false;draw();out.textContent=index===2?(ball.z<c.m?'Direct shot blocked':'Check barrier'):(ball.state===4?'Holed in '+ball.strokes+' · '+ball.penalties+' penalties':'Route needs review')}
  }
  animation=requestAnimationFrame(step)
 }
 ;['longShot','shortShot','straight'].forEach((id,i)=>$('#'+id).onclick=()=>demo(i));
 function dispose(){stopShot();if(group){scene.remove(group);group.traverse(o=>{o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose()})}}
 function load(d,reset=true){
  validateMesh(d);
  const adjusted=d;
  const built=buildPreview(T,adjusted,sculpt,options());
  dispose();map=built;player=new TestBall(map.config);design=adjusted;group=built.course;piece=built.piece;rotor=built.rotor;tiles=built.tiles;scene.add(group);
  data.value=JSON.stringify(design);
  out.textContent=design.name+' · Par '+map.config.rules.par+' · Two routes · 1 tee · 1 cup · 1 flag';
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
 function setRules(o){
  for(const k of Object.keys(options())){
   if(o[k]===undefined)continue;
   const el=$('#'+k),prior=el.value;
   el.value=String(k==='grain'?Math.round(o[k]*100):o[k]);
   if(!el.value||!el.validity.valid)el.value=prior
  }
 }
 function readBrief(){
  const text=brief.value.toLowerCase(),opts={};
  if(/water[ -]?mill/.test(text))opts.crossing='watermill';
  else if(/draw[ -]?bridge/.test(text))opts.crossing='drawbridge';
  else if(/wind[ -]?mill/.test(text))opts.crossing='windmill';
  if(/false (hole|cup)/.test(text))opts.special='false';
  else if(/loop(ed)? track|loop.the.loop/.test(text))opts.special='loop';
  else if(/pipe|underground|drop hole/.test(text))opts.special='pipe';
  const par=text.match(/par[ -]?([2-7])/);if(par)opts.par=Number(par[1]);
  if(/flat/.test(text))opts.hill=0;else if(/hilly|steep/.test(text))opts.hill=.3;
  if(/against the grain/.test(text))opts.grain=-.2;else if(/with the grain/.test(text))opts.grain=.2;
  setRules(opts)
 }
 $('#parse').onclick=()=>{readBrief();load(design,false)};
 function apply(raw){try{
  if(raw.length>32000)throw Error('JSON exceeds 32 KB');
  const parsed=JSON.parse(raw.trim().replace(/^```json\s*|\s*```$/gi,''));
  if(parsed.format==='pawsome3d.hole/1'){validateMesh(parsed.design);setRules(parsed.settings);load(parsed.design)}
  else load(parsed)
 }catch(e){out.textContent='Kept previous model. '+e.message}}
 function save(blob,ext){
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=design.name.replace(/[^a-z0-9-]/gi,'-')+'.'+ext;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }
 $('#save').onclick=()=>save(new Blob([JSON.stringify({format:'pawsome3d.hole/1',design,settings:options()})],{type:'application/json'}),'json');
 for(const id of ['glb','piece','package'])$('#'+id).onclick=async()=>{try{
  stopShot();draw();
  const target=id==='piece'?piece.clone():group;
  if(id==='piece'&&!piece.children.length)throw Error('Open bridge has no landmark. Export the complete course.');
  if(id==='piece'){target.position.set(0,0,0);target.rotation.set(0,0,0)}
  const file=await new Exporter().parseAsync(target,{binary:true,animations:id==='piece'?[]:map.animations});
  if(id==='package'){
   const bytes=zipSync({'course.glb':new Uint8Array(file),'course.json':strToU8(JSON.stringify(map.config,null,2)),'play.mjs':strToU8(runtime),
    'example.mjs':strToU8("import {readFileSync} from 'node:fs';import {TestBall} from './play.mjs';const c=JSON.parse(readFileSync(new URL('./course.json',import.meta.url)));const b=new TestBall(c);b.Shoot(0,.7);for(let i=0;i<1800&&b.state!==0&&b.state!==4;i++)b.Tick(c.rules.step);console.log('First shot',b.x,b.z,b.strokes,b.event);"),
    'README.txt':strToU8("Run node example.mjs to simulate a shot. Import TestBall from play.mjs and construct with course.json or the root miniGolf extras. Shoot(angleRadians, power0to1) when resting. Zero aims toward the flag. Tick at 120 Hz. World position is [x, state===5 ? trackY : Height(x,z)+Radius-fall, -z]. States 0 rest, 1 rolling, 2 water, 3 sinking, 4 finished, 5 transfer. Strokes include penalties. Score relative to rules.par. Sync the Crossing clip to clock in seconds. A GLB viewer alone only renders the course.")
   },{level:1});
   save(new Blob([bytes],{type:'application/zip'}),'course.zip');out.textContent='Course ZIP ready · GLB, rules, simulation and example';return
  }
  save(new Blob([file],{type:'model/gltf-binary'}),id==='piece'?'piece.glb':'glb');out.textContent='Exported '+Math.ceil(file.byteLength/1024)+' KB'}catch(e){out.textContent=e.message}};
 $('#go').onclick=()=>openCourse(design);
 $('#apply').onclick=()=>apply(data.value);$('#reset').onclick=()=>{clearSheet();brief.value=brief.defaultValue;load(willow)};
 $('input[accept=".json"]').onchange=async e=>{const file=e.target.files[0];if(file&&file.size<=32000)apply(await file.text());else out.textContent='Select JSON under 32 KB';e.target.value=''};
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
   try{const result=await generate(brief.value);if(alive){readBrief();load(sheet?.score>=.89&&brief.value===honeySheet.brief?{...result.design,name:honeySheet.name,layout:honeySheet.layout}:result.design);if(result.cached)out.textContent+=' · cached'}}
   catch(e){out.textContent=e.message}finally{b.disabled=false}
  }
 }
 cv.onpointerdown=e=>{cv.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,yaw,pitch]};
 cv.onpointermove=e=>{if(drag){yaw=drag[2]-(e.clientX-drag[0])*.012;pitch=Math.max(.04,Math.min(1.38,drag[3]+(e.clientY-drag[1])*.009));draw()}};
 cv.onpointerup=cv.onpointercancel=()=>drag=null;
 load(willow);const ro=new ResizeObserver(draw);ro.observe(cv);
 return ()=>{alive=false;ro.disconnect();dispose();marble.geometry.dispose();marble.material.dispose();renderer.dispose();ui.replaceChildren()}
}
