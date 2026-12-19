// Learned edge-density prototype for upright 4:3 Honey Bee specification sheets.
// Coordinates in the annotated 760 x 570 frame. Only primary is a 3D source.
export const sheetBoxes={primary:[62,99,436,350],plan:[497,89,230,178],detail:[527,299,181,179]};
export function blueprintVector(pixels){
 const bins=Array(192).fill(0);
 for(let y=1;y<144;y++)for(let x=1;x<192;x++){
  const i=(y*192+x)*4;
  const edge=Math.abs(pixels[i]-pixels[i-4])+Math.abs(pixels[i]-pixels[i-768]);
  bins[Math.floor(y/12)*16+Math.floor(x/12)]+=Math.min(90,Math.max(0,edge-6));
 }
 const mean=bins.reduce((a,b)=>a+b,0)/bins.length;
 const delta=bins.map(x=>x-mean),norm=Math.hypot(...delta)||1;
 return delta.map(x=>x/norm)
}
export function sheetScore(pixels,w,h){
 if(Math.abs(w/h-4/3)>.065)return 0;
 const v=blueprintVector(pixels);
 return v.reduce((sum,n,i)=>sum+n*sheetModel[i],0)
}
// Geometry fallback for different courses on the same technical sheet.
export function hasSheetFrame(pixels){
 const ink=(x,y)=>pixels[(Math.round(y)*760+Math.round(x))*4]<175;
 const range=Array.from({length:7},(_,i)=>i-3);
 let border=0,circle=0;
 for(let i=0;i<120;i++){
  const a=i*Math.PI/60;
  if(range.some(r=>ink(617+(84+r)*Math.cos(a),388+(84+r)*Math.sin(a))))circle++;
  for(const y of [24,61,510,545]){
   if(range.some(r=>ink(30+i*5.8,y+r)&&!ink(30+i*5.8,y+r-4)&&!ink(30+i*5.8,y+r+4)))border++;
  }
 }
 return circle>=91&&border>=350
}
export function readSheet(img,force=false){
 const w=img.naturalWidth,h=img.naturalHeight;
 const thumb=document.createElement('canvas');thumb.width=192;thumb.height=144;
 const ctx=thumb.getContext('2d');ctx.imageSmoothingQuality='high';ctx.drawImage(img,0,0,192,144);
 const score=sheetScore(ctx.getImageData(0,0,192,144).data,w,h);
 if(!force&&score<.89){
  if(Math.abs(w/h-4/3)>.065)return null;
  thumb.width=760;thumb.height=570;ctx.imageSmoothingQuality='high';
  ctx.drawImage(img,0,0,760,570);
  if(!hasSheetFrame(ctx.getImageData(0,0,760,570).data))return null;
 }
 const panels={};
 for(const [key,[x,y,width,height]] of Object.entries(sheetBoxes)){
  const cv=document.createElement('canvas');
  cv.width=Math.max(1,Math.round(width*w/760));cv.height=Math.max(1,Math.round(height*h/570));
  cv.getContext('2d').drawImage(img,x*w/760,y*h/570,width*w/760,height*h/570,0,0,cv.width,cv.height);
  // Mask dimension strings and leader captions only on close matches to Hole 5.
  if(key==='primary'&&score>=.92){
   const c=cv.getContext('2d');c.save();c.scale(cv.width/width,cv.height/height);c.translate(-x,-y);
   c.beginPath();c.rect(x,y,width,height);
   const outline=[[63,320],[90,270],[165,238],[220,231],[219,227],[248,221],[250,199],[271,200],[267,103],[371,103],[371,218],[399,220],[431,211],[432,195],[460,195],[460,214],[487,220],[497,271],[455,303],[427,332],[396,393],[350,422],[305,446],[225,445],[183,421],[126,390],[67,358]];
   outline.forEach(([u,v],i)=>i?c.lineTo(u,v):c.moveTo(u,v));c.closePath();
   c.fillStyle='#fff';c.fill('evenodd');c.restore()
  }
  panels[key]=cv;
 }
 return {score,panels}
}
const sheetModel=[-0.020875,0.10286,0.084848,0.08685,0.118434,0.090918,0.082479,0.080603,0.086749,0.09501,0.092897,0.090254,0.0906,0.045991,0.087443,-0.011731,-0.011857,-0.032617,-0.029934,-0.031134,-0.032015,-0.035574,-0.034981,-0.036661,-0.034956,-0.037736,-0.033571,-0.03788,-0.009591,-0.054203,-0.033764,-0.007575,-0.045031,-0.090391,-0.116713,-0.116413,-0.116937,-0.059643,-0.000262,0.029584,-0.007503,-0.038802,-0.086842,0.006261,-0.000235,0.012253,-0.012303,-0.018202,-0.046741,-0.12161,-0.111408,-0.029167,-0.054642,-0.11753,0.163656,0.03873,-0.094753,0.001834,-0.036089,-0.004856,0.009017,0.058435,0.00757,-0.013915,-0.000354,-0.1073,-0.113014,-0.007559,-0.036435,0.103007,0.10907,0.080284,-0.017456,0.018694,-0.114966,0.034623,0.026857,0.055051,-0.031811,-0.016819,0.000701,-0.092362,-0.001947,0.023104,0.086567,0.136318,0.057164,0.13095,0.04397,0.043937,0.003108,-0.119268,0.090188,-0.007998,-0.082496,-0.042925,-0.032228,0.034095,-0.049635,0.020559,0.055648,0.094504,0.057921,0.103773,0.07798,0.031351,-0.075439,-0.105925,0.001816,0.020269,-0.09283,-0.046691,-0.041626,0.061101,0.057007,0.072767,0.088387,0.059233,0.033586,0.089462,0.1359,-0.122674,-0.116795,-0.043458,0.075728,0.0699,-0.03778,-0.042793,-0.051338,-0.101462,-0.071332,0.014079,0.095367,0.034711,0.058601,0.114023,-0.051269,-0.137827,-0.116762,-0.052161,0.112106,0.094956,-0.053514,-0.044812,-0.04926,-0.090866,-0.114382,-0.114467,-0.042626,0.071017,0.059145,-0.062778,0.003882,-0.067886,-0.094863,-0.031849,0.088753,0.116047,-0.02242,-0.044509,-0.05239,-0.137809,-0.137824,-0.137823,-0.038659,0.017796,0.046674,0.013457,-0.066485,-0.059472,-0.074702,0.037112,0.052405,0.056553,0.050685,-0.000776,-0.032978,-0.047277,-0.050966,-0.05707,-0.044778,0.021889,0.139928,0.134512,0.144991,0.126288,0.039291,0.058491,0.044494,0.060898,0.051205,0.015405];

// Labels for this annotated pair. The auxiliary views share the primary IDs.
export const honeySheet={
 name:'Honey Bee Hazard · Hole 5',
 layout:'TBLLWHDLLG',
 plan:{tee:[589,235],bridge:[569,196],mill:[604,173],sand:[656,170],cup:[683,145]},
 detail:{target:'mill',spokes:4},
 brief:'Honey Bee Hazard, Hole 5. Use TBLLWHDLLG. One timber beehive windmill with a rounded honey skep and four lattice spokes. Main isometric = one course. Top plan locates the bridge, mill, honeycomb, sand and flag. Detail A is a cutaway of that SAME mill. Drop is a transfer, never a second cup. Ignore labels, borders and dimensions.'
};
export function sheetDesign(base){
 const d=structuredClone(base);
 d.name=honeySheet.name;d.layout=honeySheet.layout;
 for(const p of d.parts){
  if(/tower/.test(p.name))p.color='#99643a';
  if(/roof/.test(p.name))p.color='#d99f40';
  if(/door/.test(p.name))p.color='#5d361c';
 }
 return d
}
