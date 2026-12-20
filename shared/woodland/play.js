// Distances in metres, time in seconds. Simulation +Z maps to glTF -Z.
export function configure(c,o={}){
 const number=(n,f,lo,hi)=>Number.isFinite(n)?Math.max(lo,Math.min(hi,n)):f;
 const {m,sign:s,gate:g}=c;
 const par=Math.round(number(o.par,c.length>16?4:3,2,7));
 c.rules={version:1,par,step:1/120,radius:.112,grain:number(o.grain,.13,-.35,.35),hill:number(o.hill,.16,0,.36),
  maxSpeed:number(o.maxSpeed,7.88,5,11),penalty:1,captureSpeed:2.4,drag:[0,.55,1.2,2.2,.55,.55,.43],
  crossing:['windmill','watermill','drawbridge','fixed'].includes(o.crossing)?o.crossing:'windmill',
  special:['pipe','loop','false','none'].includes(o.special)?o.special:'pipe'};
 const r=c.rules;
 if(!c.objects.some(t=>t.k==='D'))c.objects.push({k:'D',x:-4.75*s,z:m+2});
 else Object.assign(c.objects.find(t=>t.k==='D'),{x:-4.75*s,z:m+2});
 const x=-6.66*s;
 c.transfer={kind:r.special,x,z:m-3.5,end:m+3.5,radius:.32,duration:1.45,minSpeed:3.6};
 c.hazard={x:g,z:m-(r.crossing==="drawbridge"?1.5:1.12),period: r.crossing==='drawbridge'?6:4,halfWidth:.68};
 return c
}
export function height(c,x,z){
 if(z<=1||z>=4)return 0;
 return c.rules.hill*Math.sin(Math.PI*(z-1)/3)**2
}
export const lies=['Wall','Fairway','Rough','Bunker','Water','Tee','Green'];
export function motion(c,time){
 const angle=time*2*Math.PI/c.hazard.period;
 const lift=Math.max(0,Math.min(1,(-Math.cos(angle)-.2)*5));
 return {angle,lift,blocked:c.rules.crossing!=='fixed'&&lift>.25}
}
export function transit(c,t){
 const {x,z,end,kind}=c.transfer;
 if(kind==='loop'){
  const a=2*Math.PI*t;
  return [x,.112+.83*(1-Math.cos(a)),z+1.2*t+.83*Math.sin(a)]
 }
 return [x,.112-.85*Math.sin(t*Math.PI),z+(end-z)*(.5-.5*Math.cos(t*Math.PI))]
}
export function kitSurface(c,x,z,lie=false){
 const u=x-c.gate,v=z-c.m;
 if(lie){
  if(x*c.sign>1.4&&Math.abs(v)<1.45&&Math.abs(u)>.68)return 4;
  if(c.objects.some(t=>t.k==='D'&&Math.hypot((x-t.x)/.72,(z-t.z)/.88)<1))return 3;
  if(Math.hypot(x,z)<1)return 5;
  if(Math.hypot(x,z-c.length)<1.65)return 6;
  for(const [i,route] of c.routes.entries()){
   let a=0,b=0;
   for(const [X,Z] of route){
    const dx=X-a,dz=Z-b,t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz)));
    if(Math.hypot(x-a-t*dx,z-b-t*dz)<(i?.7:1.425))return 1;
    a=X;b=Z
   }
  }
  return 2
 }
 let d=Math.min(8-Math.abs(x),z+2,c.length+2-z);
 for(const [a,b,r] of c.rocks)d=Math.min(d,Math.hypot(x-a,z-b)-r);
 if(['windmill','watermill'].includes(c.rules.crossing))for(const s of [-1,1]){
  const a=Math.abs(u-s)-.25,b=Math.abs(v)-.445;
  d=Math.min(d,Math.hypot(Math.max(a,0),Math.max(b,0))+Math.min(0,Math.max(a,b)))
 }
 for(const t of c.objects)if(t.k!=='D')d=Math.min(d,Math.hypot(x-t.x,z-t.z)-({H:.34,O:.26,S:.66})[t.k]);
 return d
}
export class TestBall {
  constructor(c){this.Course={c};this.Reset()}
  get Radius(){return .112}
  get CupX(){return 0}
  get CupZ(){return this.Course.c.length}
  get CupRadius(){return .22}
  static Rough=2;static Sand=3;static Water=4;
  Height(x,z){return height(this.Course.c,x,z)}
  Wall(x,z){return kitSurface(this.Course.c,x,z)}
  ClassAt(x,z){return kitSurface(this.Course.c,x,z,true)}
  Reset() {
    const c = this.Course.c;

    this.x = this.lastX = c.teeX; this.z = this.lastZ = c.teeZ;
    this.vx = this.vz = this.angle = this.fall = this.rot = this.age = 0;
    this.strokes = this.state = this.penalties = 0;
  }
  Shoot(radians, power) {
    if (this.state !== 0) return;
    const lie=this.ClassAt(this.x,this.z);
    this.event=lies[lie];this.elapsed=0;
    this.lastX = this.x; this.lastZ = this.z; this.strokes++; this.state = 1; this.age = 0;
    const p = Math.max(0, Math.min(power, 1)), speed = (.48 + 6.25 * p + 1.15 * p * p)*this.Course.c.rules.maxSpeed/7.88*(lie===3?.68:lie===2?.88:1);
    this.vx = Math.sin(radians) * speed; this.vz = Math.cos(radians) * speed;
  }
  Reflect(nx, nz, bounce) {
    const dot = this.vx * nx + this.vz * nz;
    if (dot < 0) { this.vx -= (1 + bounce) * dot * nx; this.vz -= (1 + bounce) * dot * nz; }
  }
  Tick(dt) {
    const c=this.Course.c,r=c.rules,h=c.hazard,t=c.transfer;
    this.clock+=dt;this.cooldown=Math.max(0,this.cooldown-dt);
    if(this.state===5){
      this.elapsed+=dt;
      const u=Math.min(1,this.elapsed/t.duration);
      [this.x,this.trackY,this.z]=transit(c,u);
      if(u===1){this.state=1;this.cooldown=.7;this.vx=0;this.vz=t.kind==='loop'?this.entrySpeed*.75:1.6}
      return
    }
    if (this.state === 2 || this.state === 3) {
      this.fall += dt;
      if (this.fall > .60) { if (this.state === 2) { this.x = this.lastX; this.z = this.lastZ; this.fall=0; this.state = 0; } else this.state = 4; }
      return;
    }
    if (this.state !== 1) return;
    this.age += dt;
    const e = this.Course.c.cell;
    const gx = (this.Height(this.x + e, this.z) - this.Height(this.x - e, this.z)) / (2 * e);
    const gz = (this.Height(this.x, this.z + e) - this.Height(this.x, this.z - e)) / (2 * e);
    let speed = Math.hypot(this.vx, this.vz), cls = this.ClassAt(this.x, this.z);
    this.vx-=gx*6.8*dt;this.vz-=gz*6.8*dt;
    speed=Math.hypot(this.vx,this.vz);
    const grain=cls===3?0:r.grain*this.vz/(speed||1);
    const drag=(r.drag[cls]*(1-grain)+.035*speed*speed)*dt;
    if (speed > 0) { const k = Math.max(0, speed - drag) / speed; this.vx *= k; this.vz *= k; }
    let prevX = this.x, prevZ = this.z;
    this.x += this.vx * dt; this.z += this.vz * dt;
    if(r.crossing==='drawbridge'&&motion(c,this.clock).blocked&&Math.abs(this.x-h.x)<h.halfWidth&&Math.abs(this.z-c.m)<1.45){
      this.event="Raised bridge · replay";this.penalties+=r.penalty;this.strokes+=r.penalty;this.state=2;this.fall=0;this.vx=this.vz=0;return
    }
    if(Math.abs(this.x-h.x)<h.halfWidth && motion(c,this.clock).blocked &&
       (prevZ-h.z)*(this.z-h.z)<=0 && this.vz!==0){
      this.z=prevZ;this.vz*=-.62;this.event=r.crossing+' blocked'
    }
    if(!this.cooldown&&t.kind!=='none'&&Math.hypot(this.x-t.x,this.z-t.z)<t.radius){
      this.event=t.kind;
      if(t.kind==='false'||(t.kind==='loop'&&speed<t.minSpeed)){
        this.vx=0;this.vz=-1.65;this.cooldown=.8;this.event=t.kind==='false'?'False cup · return':'Loop · too slow'
      }else{
        this.state=5;this.entrySpeed=speed;this.elapsed=0;this.trackY=.112;this.vx=this.vz=0;return
      }
    }
    const d = this.Wall(this.x, this.z);
    if (d < this.Radius) {
      let nx = this.Wall(this.x + e, this.z) - this.Wall(this.x - e, this.z);
      let nz = this.Wall(this.x, this.z + e) - this.Wall(this.x, this.z - e), m = Math.hypot(nx, nz);
      if (m > 1e-9) { nx /= m; nz /= m; this.x += nx * (this.Radius - d); this.z += nz * (this.Radius - d); this.Reflect(nx, nz, .62); }
    }
    if (this.x < c.x0 || this.z < c.z0 || this.x >= c.x0 + c.nx * c.cell || this.z >= c.z0 + c.nz * c.cell || this.Wall(this.x, this.z) < -.02) {
      this.x = prevX; this.z = prevZ; this.vx = this.vz = 0; this.state = 0; return;
    }
    if (this.ClassAt(this.x, this.z) === TestBall.Water) { this.event="Water · replay";this.penalties+=r.penalty; this.strokes+=r.penalty; this.state = 2; this.fall = 0; this.vx = this.vz = 0; return; }
    const dx = this.x - this.CupX, dz = this.z - this.CupZ, q = dx * dx + dz * dz, cr = this.CupRadius * this.CupRadius;
    if (q < cr && speed < r.captureSpeed) { this.event="Holed";this.state = 3; this.fall = 0; this.vx = this.vz = 0; this.x = this.CupX; this.z = this.CupZ; return; }
    if (q < cr * .54 && speed >= r.captureSpeed && dx * this.vx + dz * this.vz < 0) {
      const m = Math.sqrt(Math.max(.00001, q)); this.x = this.CupX + dx / m * this.CupRadius * .9; this.z = this.CupZ + dz / m * this.CupRadius * .9; this.Reflect(dx / m, dz / m, .32);
    }
    const slope = Math.hypot(gx, gz);
    if (this.age > 12 || speed < .035 || (speed < .065 && slope < .38) || (this.age > 8 && speed < .35)) { this.vx = this.vz = 0; this.state = 0; }
  }
}
