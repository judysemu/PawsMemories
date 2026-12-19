import {kitSurface} from './course.js';
export class TestBall {
  constructor(c){this.Course={c};this.Reset()}
  get Radius(){return .112}
  get CupX(){return 0}
  get CupZ(){return this.Course.c.length}
  get CupRadius(){return .22}
  static Sand=3;static Water=4;
  Height(){return 0}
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
    this.lastX = this.x; this.lastZ = this.z; this.strokes++; this.state = 1; this.age = 0;
    const p = Math.max(0, Math.min(power, 1)), speed = .48 + 6.25 * p + 1.15 * p * p;
    this.vx = Math.sin(radians) * speed; this.vz = Math.cos(radians) * speed;
  }
  Reflect(nx, nz, bounce) {
    const dot = this.vx * nx + this.vz * nz;
    if (dot < 0) { this.vx -= (1 + bounce) * dot * nx; this.vz -= (1 + bounce) * dot * nz; }
  }
  Tick(dt) {
    this.rot = (this.rot + dt * .80) % (Math.PI * 2);
    if (this.state === 2 || this.state === 3) {
      this.fall += dt;
      if (this.fall > .60) { if (this.state === 2) { this.x = this.lastX; this.z = this.lastZ; this.state = 0; } else this.state = 4; }
      return;
    }
    if (this.state !== 1) return;
    this.age += dt;
    const e = this.Course.c.cell;
    const gx = (this.Height(this.x + e, this.z) - this.Height(this.x - e, this.z)) / (2 * e);
    const gz = (this.Height(this.x, this.z + e) - this.Height(this.x, this.z - e)) / (2 * e);
    let speed = Math.hypot(this.vx, this.vz), cls = this.ClassAt(this.x, this.z);
    let drag = (.55 + .035 * speed * speed) * dt;
    if (cls === TestBall.Sand) drag += 1.65 * dt; else if (cls === TestBall.Rough) drag += .65 * dt;
    if (speed > 0) { const k = Math.max(0, speed - drag) / speed; this.vx *= k; this.vz *= k; }
    let prevX = this.x, prevZ = this.z;
    this.x += this.vx * dt; this.z += this.vz * dt;
    const d = this.Wall(this.x, this.z);
    if (d < this.Radius) {
      let nx = this.Wall(this.x + e, this.z) - this.Wall(this.x - e, this.z);
      let nz = this.Wall(this.x, this.z + e) - this.Wall(this.x, this.z - e), m = Math.hypot(nx, nz);
      if (m > 1e-9) { nx /= m; nz /= m; this.x += nx * (this.Radius - d); this.z += nz * (this.Radius - d); this.Reflect(nx, nz, .62); }
    }
    const c = this.Course.c;
    if (this.x < c.x0 || this.z < c.z0 || this.x >= c.x0 + c.nx * c.cell || this.z >= c.z0 + c.nz * c.cell || this.Wall(this.x, this.z) < -.02) {
      this.x = prevX; this.z = prevZ; this.vx = this.vz = 0; this.state = 0; return;
    }
    if (this.ClassAt(this.x, this.z) === TestBall.Water) { this.penalties++; this.strokes++; this.state = 2; this.fall = 0; this.vx = this.vz = 0; return; }
    const dx = this.x - this.CupX, dz = this.z - this.CupZ, q = dx * dx + dz * dz, cr = this.CupRadius * this.CupRadius;
    if (q < cr && (speed < 3.4 || q < cr * .48)) { this.state = 3; this.fall = 0; this.vx = this.vz = 0; this.x = this.CupX; this.z = this.CupZ; return; }
    if (q < cr * .54 && speed >= 3.4 && dx * this.vx + dz * this.vz < 0) {
      const m = Math.sqrt(Math.max(.00001, q)); this.x = this.CupX + dx / m * this.CupRadius * .9; this.z = this.CupZ + dz / m * this.CupRadius * .9; this.Reflect(dx / m, dz / m, .32);
    }
    const slope = Math.hypot(gx, gz);
    if (this.age > 12 || speed < .035 || (speed < .065 && slope < .38) || (this.age > 8 && speed < .35)) { this.vx = this.vz = 0; this.state = 0; }
  }
}
