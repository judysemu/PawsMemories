/**
 * Mini-golf course domain contract and deterministic playability validator.
 *
 * M4-designed domain rules, isolated from pet reconstruction and the existing
 * accessory/hard-surface plan. The output is a declarative plan only.
 *
 * COMPILER WORK REQUIRED:
 * - Add deterministic Blender compilation for terrain patches, swept path
 *   ribbons, cup openings, collision volumes, and course material presets.
 * - Connect the planner/provider to MINIGOLF_COURSE_PLANNER_SYSTEM_PROMPT.
 * - Keep generation disabled until compiler/export review gates pass.
 */
import { z } from "zod";

export const MINI_GOLF_SCHEMA = "pawsome3d.minigolf.course/1" as const;
export const MINI_GOLF_LIMITS = {
  maxHoles: 1,
  maxPropPrimitivesPerHole: 40,
  maxTerrainPatchesPerHole: 8,
  maxGridPerAxis: 8,
  maxRibbonsPerHole: 10,
  maxRibbonNodes: 12,
  minCorridorM: 0.6,
  maxRibbonWidthM: 2.5,
  maxSlopeDeg: 20,
  maxBankDeg: 10,
  maxHazardFraction: 0.6,
  ballRadiusM: 0.03,
  routeMarginM: 0.05,
  routeGridM: 0.05,
  clearRadiusM: 0.3,
  maxGridCells: 250_000,
  supportToleranceM: 0.02,
  joinToleranceM: 0.001,
} as const;

const themes = ["backyard_summer", "desert_dunes", "pirate_cove", "snowy_village", "neon_arcade", "garden_party"] as const;
const mats = ["tee_mat", "fairway", "green", "rough", "sand", "water", "wood_plank", "stone", "metal"] as const;
const presets = ["turf_fairway", "turf_green", "turf_rough", "sand", "water_still", "wood", "rubber", "stone", "metal_painted"] as const;
const v = z.number().finite();
const vec2 = z.tuple([v, v] as const).transform((value): [number, number] => [value[0]!, value[1]!]);
const vec3 = z.tuple([v, v, v] as const).transform((value): [number, number, number] => [value[0]!, value[1]!, value[2]!]);
const id = z.string().min(1).max(32).regex(/^[a-z0-9_]+$/);
const matId = z.enum(mats);

const ribbonSchema = z.object({
  id,
  type: z.enum(["ribbon", "ramp", "bridge"]),
  nodes: z.array(vec3).min(2).max(MINI_GOLF_LIMITS.maxRibbonNodes),
  width: v.min(0.01).max(10),
  bankDeg: v.min(-360).max(360).default(0),
  matId,
}).strict();

const greenSchema = z.object({
  center: vec3,
  size: vec2,
  matId: z.literal("green"),
}).strict();

const terrainSchema = z.object({
  id,
  kind: z.enum(["rough", "sand", "water", "fairway", "green"]),
  min: vec2,
  max: vec2,
  z: v,
  grid: z.tuple([z.number().int().min(1).max(64), z.number().int().min(1).max(64)] as const).transform((value): [number, number] => [value[0]!, value[1]!]),
  matId,
  penalty: z.enum(["reset_to_tee", "reset_to_last_segment"]).optional(),
}).strict();

const obstacleSchema = z.object({
  id,
  kind: z.enum(["barrier", "bumper", "rock", "windmill", "sign", "prop", "post"]),
  shape: z.enum(["circle", "box"]),
  center: vec3,
  radius: v.positive().max(5).optional(),
  size: vec2.optional(),
  rotationDeg: v.min(-360).max(360).default(0),
  sweepRadius: v.nonnegative().max(5).default(0),
  height: v.positive().max(10),
  material: matId.optional(),
  primitiveCount: z.number().int().min(1).max(40).optional(),
}).strict();

const surfaceRoles = {
  tee_mat: "play", fairway: "play", green: "play", rough: "play_slow",
  sand: "play_slow_trap", water: "hazard_reset", wood_plank: "play",
  stone: "play", metal: "play",
} as const;
const obstacleRoles = {
  barrier: "solid", bumper: "bounce", rock: "solid", windmill: "solid_dynamic",
  sign: "solid", prop: "solid", post: "solid",
} as const;

const holeSchema = z.object({
  id,
  name: z.string().min(1).max(40),
  par: z.number().int().min(1).max(6),
  tee: z.object({ position: vec3, facingDeg: v.min(-360).max(360), matId: z.literal("tee_mat") }).strict(),
  cup: z.object({ position: vec3, radius: v.min(0.01).max(0.5), depth: v.min(0.01).max(0.5) }).strict(),
  ribbons: z.array(ribbonSchema).max(64),
  green: greenSchema,
  terrain: z.array(terrainSchema).max(64),
  obstacles: z.array(obstacleSchema).max(200),
  collision: z.object({
    surfaceRoles: z.record(z.string(), z.enum(["play", "play_slow", "play_slow_trap", "hazard_reset"])),
    obstacleRoles: z.record(z.string(), z.enum(["solid", "bounce", "solid_dynamic", "bounce_dynamic"])),
  }).strict(),
}).strict();

export const MiniGolfCoursePlanSchema = z.object({
  schema: z.literal(MINI_GOLF_SCHEMA),
  units: z.literal("meters"),
  theme: z.object({
    id: z.enum(themes),
    palette: z.literal("theme_default"),
    timeOfDay: z.enum(["day", "dusk", "night"]),
  }).strict(),
  envelope: z.object({ min: vec3, max: vec3, playArea: z.object({ min: vec2, max: vec2 }).strict() }).strict(),
  course: z.object({ holeCount: z.number().int().min(1).max(MINI_GOLF_LIMITS.maxHoles), holes: z.array(holeSchema).min(1).max(MINI_GOLF_LIMITS.maxHoles) }).strict(),
}).strict();

export type MiniGolfCoursePlan = z.infer<typeof MiniGolfCoursePlanSchema>;
export type MiniGolfHole = z.infer<typeof holeSchema>;
export type MiniGolfRibbon = z.infer<typeof ribbonSchema>;
export type MiniGolfObstacle = z.infer<typeof obstacleSchema>;

export interface MiniGolfValidationIssue {
  code: string;
  path: Array<string | number>;
  message: string;
  measured?: number;
  required?: number;
}

const issue = (code: string, path: Array<string | number>, message: string, measured?: number, required?: number): MiniGolfValidationIssue => ({
  code, path, message,
  ...(measured === undefined ? {} : { measured }),
  ...(required === undefined ? {} : { required }),
});
const distance = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!);
const roleFor = (mat: string) => surfaceRoles[mat as keyof typeof surfaceRoles] ?? null;
const obstacleCost: Record<string, number> = { barrier: 1, bumper: 1, rock: 1, windmill: 5, sign: 2, prop: 3, post: 1 };

function closestPoint(x: number, y: number, a: readonly number[], b: readonly number[]) {
  const dx = b[0]! - a[0]!, dy = b[1]! - a[1]!;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - a[0]!) * dx + (y - a[1]!) * dy) / len2));
  return { x: a[0]! + dx * t, y: a[1]! + dy * t, z: a[2]! + (b[2]! - a[2]!) * t, t };
}
function ribbonSurface(hole: MiniGolfHole, x: number, y: number, skipRibbonId?: string) {
  for (const ribbon of hole.ribbons) {
    if (ribbon.id === skipRibbonId) continue;
    for (let i = 0; i + 1 < ribbon.nodes.length; i++) {
      const p = closestPoint(x, y, ribbon.nodes[i]!, ribbon.nodes[i + 1]!);
      if (Math.hypot(x - p.x, y - p.y) <= ribbon.width / 2) return { z: p.z, role: roleFor(ribbon.matId) };
    }
  }
  const g = hole.green;
  if (Math.abs(x - g.center[0]) <= g.size[0] / 2 && Math.abs(y - g.center[1]) <= g.size[1] / 2) return { z: g.center[2], role: "play" };
  for (const patch of hole.terrain) {
    if (x >= patch.min[0] && x <= patch.max[0] && y >= patch.min[1] && y <= patch.max[1]) {
      return { z: patch.z, role: roleFor(patch.matId) };
    }
  }
  return null;
}
function obstacleRadius(o: MiniGolfObstacle) {
  const base = o.shape === "circle" ? (o.radius ?? 0) : Math.hypot((o.size?.[0] ?? 0) / 2, (o.size?.[1] ?? 0) / 2);
  return Math.max(base, o.sweepRadius);
}
function isBlocked(hole: MiniGolfHole, x: number, y: number, inflate: number) {
  for (const o of hole.obstacles) {
    const r = obstacleRadius(o) + inflate;
    if (distance([x, y], o.center) < r) return true;
  }
  return false;
}
function pointOnWalkable(hole: MiniGolfHole, x: number, y: number) {
  const s = ribbonSurface(hole, x, y);
  if (!s || s.role === "hazard_reset") return false;
  for (const p of hole.terrain) {
    if (p.kind === "water" && x >= p.min[0] && x <= p.max[0] && y >= p.min[1] && y <= p.max[1]) return false;
  }
  return true;
}
function routeConnected(hole: MiniGolfHole, bounds: MiniGolfCoursePlan["envelope"]["playArea"]) {
  const res = MINI_GOLF_LIMITS.routeGridM;
  const nx = Math.ceil((bounds.max[0] - bounds.min[0]) / res);
  const ny = Math.ceil((bounds.max[1] - bounds.min[1]) / res);
  if (nx <= 0 || ny <= 0 || nx * ny > MINI_GOLF_LIMITS.maxGridCells) return { ok: false, tooLarge: true };
  const index = (x: number, y: number) => {
    const ix = Math.floor((x - bounds.min[0]) / res), iy = Math.floor((y - bounds.min[1]) / res);
    return ix < 0 || iy < 0 || ix >= nx || iy >= ny ? -1 : iy * nx + ix;
  };
  const start = index(hole.tee.position[0], hole.tee.position[1]), goal = index(hole.cup.position[0], hole.cup.position[1]);
  const walkable = (idx: number) => {
    if (idx < 0) return false;
    const x = bounds.min[0] + ((idx % nx) + 0.5) * res;
    const y = bounds.min[1] + (Math.floor(idx / nx) + 0.5) * res;
    return pointOnWalkable(hole, x, y) && !isBlocked(hole, x, y, MINI_GOLF_LIMITS.ballRadiusM + MINI_GOLF_LIMITS.routeMarginM);
  };
  if (!walkable(start) || !walkable(goal)) return { ok: false, tooLarge: false };
  const visited = new Uint8Array(nx * ny), queue = new Int32Array(nx * ny);
  let head = 0, tail = 0;
  queue[tail++] = start; visited[start] = 1;
  while (head < tail) {
    const cur = queue[head++]!;
    if (cur === goal) return { ok: true, tooLarge: false };
    const x = cur % nx, y = Math.floor(cur / nx);
    const ns = [x + 1 < nx ? cur + 1 : -1, x > 0 ? cur - 1 : -1, y + 1 < ny ? cur + nx : -1, y > 0 ? cur - nx : -1];
    for (const n of ns) if (n >= 0 && visited[n] === 0 && walkable(n)) { visited[n] = 1; queue[tail++] = n; }
  }
  return { ok: false, tooLarge: false };
}

/** Empty issues means schema-valid and route-connected. This does not compile geometry. */
export function validateMiniGolfCourse(input: unknown): MiniGolfValidationIssue[] {
  const parsed = MiniGolfCoursePlanSchema.safeParse(input);
  if (!parsed.success) return parsed.error.issues.map(e => issue("V-SCHEMA", e.path.filter((part): part is string | number => typeof part === "string" || typeof part === "number"), e.message));
  const plan = parsed.data, out: MiniGolfValidationIssue[] = [];
  const env = plan.envelope;
  const spanX = env.playArea.max[0] - env.playArea.min[0];
  const spanY = env.playArea.max[1] - env.playArea.min[1];
  if (spanX <= 0 || spanY <= 0 || spanX > 60 || spanY > 60 || env.playArea.min[0] < env.min[0] || env.playArea.min[1] < env.min[1] || env.playArea.max[0] > env.max[0] || env.playArea.max[1] > env.max[1]) out.push(issue("V-ENVELOPE", ["envelope", "playArea"], "Play area must be positive and contained within the envelope, with each span at most 60 m."));
  if (plan.course.holeCount !== plan.course.holes.length || plan.course.holes.length > MINI_GOLF_LIMITS.maxHoles) {
    out.push(issue("V-HOLE-COUNT", ["course"], "holeCount must match holes.length and be exactly 1.", plan.course.holes.length, MINI_GOLF_LIMITS.maxHoles));
  }
  for (const [axis, i] of [["x", 0], ["y", 1], ["z", 2]] as const) {
    if (env.min[i] >= env.max[i]) out.push(issue("V-ENVELOPE", ["envelope", axis], "Envelope minimum must be below maximum."));
  }
  for (let h = 0; h < plan.course.holes.length; h++) {
    const hole = plan.course.holes[h]!;
    const base = ["course", "holes", h] as Array<string | number>;
    const ids = [hole.id, ...hole.ribbons.map(r => r.id), ...hole.terrain.map(t => t.id), ...hole.obstacles.map(o => o.id)];
    if (new Set(ids).size !== ids.length) out.push(issue("V-ID-UNIQUE", base, "Ids must be unique within each hole."));
    if (hole.ribbons.length > MINI_GOLF_LIMITS.maxRibbonsPerHole) out.push(issue("V-BUDGET-RIBBONS", [...base, "ribbons"], "Too many terrain ribbons.", hole.ribbons.length, MINI_GOLF_LIMITS.maxRibbonsPerHole));
    if (hole.terrain.length > MINI_GOLF_LIMITS.maxTerrainPatchesPerHole) out.push(issue("V-BUDGET-TERRAIN", [...base, "terrain"], "Too many terrain patches.", hole.terrain.length, MINI_GOLF_LIMITS.maxTerrainPatchesPerHole));
    let propCount = hole.obstacles.reduce((n, o) => n + (o.primitiveCount ?? obstacleCost[o.kind]!), 0);
    propCount += hole.ribbons.filter(r => r.type === "bridge").length * 0;
    if (propCount > MINI_GOLF_LIMITS.maxPropPrimitivesPerHole) out.push(issue("V-BUDGET-PROPS", [...base, "obstacles"], "Prop primitive budget exceeded.", propCount, MINI_GOLF_LIMITS.maxPropPrimitivesPerHole));
    for (let t = 0; t < hole.terrain.length; t++) {
      const p = hole.terrain[t]!;
      if (Math.max(...p.grid) > MINI_GOLF_LIMITS.maxGridPerAxis) out.push(issue("V-BUDGET-TERRAIN-GRID", [...base, "terrain", t, "grid"], "Terrain grid exceeds 8 by 8."));
      if (p.min[0] >= p.max[0] || p.min[1] >= p.max[1]) out.push(issue("V-TERRAIN-BOUNDS", [...base, "terrain", t], "Patch min must be below max."));
      if ((p.kind === "water") !== (roleFor(p.matId) === "hazard_reset")) out.push(issue("V-COLLISION-ROLE", [...base, "terrain", t, "matId"], "Water alone must use hazard_reset semantics."));
      if (p.kind === "water" && !p.penalty) out.push(issue("V-HAZARD-PENALTY", [...base, "terrain", t], "Water must declare a reset penalty."));
    }
    for (const [key, expected] of Object.entries(surfaceRoles)) if (hole.collision.surfaceRoles[key] !== expected) out.push(issue("V-COLLISION-ROLE", [...base, "collision", "surfaceRoles", key], "Surface collision role differs from canonical role."));
    for (const key of Object.keys(hole.collision.surfaceRoles)) if (!(key in surfaceRoles)) out.push(issue("V-COLLISION-ROLE", [...base, "collision", "surfaceRoles", key], "Unknown surface collision role key."));
    for (const [key, expected] of Object.entries(obstacleRoles)) if (hole.collision.obstacleRoles[key] !== expected) out.push(issue("V-COLLISION-ROLE", [...base, "collision", "obstacleRoles", key], "Obstacle collision role differs from canonical role."));
    for (const key of Object.keys(hole.collision.obstacleRoles)) if (!(key in obstacleRoles)) out.push(issue("V-COLLISION-ROLE", [...base, "collision", "obstacleRoles", key], "Unknown obstacle collision role key."));
    for (let r = 0; r < hole.ribbons.length; r++) {
      const ribbon = hole.ribbons[r]!;
      if (ribbon.nodes.length > MINI_GOLF_LIMITS.maxRibbonNodes) out.push(issue("V-BUDGET-RIBBON-NODES", [...base, "ribbons", r], "Ribbon node budget exceeded."));
      if (ribbon.width < MINI_GOLF_LIMITS.minCorridorM || ribbon.width > MINI_GOLF_LIMITS.maxRibbonWidthM) out.push(issue("V-RIBBON-WIDTH", [...base, "ribbons", r, "width"], "Ribbon width must be 0.6–2.5 m.", ribbon.width, MINI_GOLF_LIMITS.minCorridorM));
      if (ribbon.type === "ramp" && ribbon.nodes.length >= 2) {
        const a = ribbon.nodes[0]!, b = ribbon.nodes[ribbon.nodes.length - 1]!;
        const run = distance(a, b), rise = Math.abs(a[2] - b[2]);
        const slope = run === 0 ? 90 : Math.atan2(rise, run) * 180 / Math.PI;
        if (slope > MINI_GOLF_LIMITS.maxSlopeDeg) out.push(issue("V-RAMP-SLOPE", [...base, "ribbons", r], "Ramp exceeds 20 degrees.", slope, MINI_GOLF_LIMITS.maxSlopeDeg));
      }
      if (ribbon.type !== "ramp") {
        const heights = ribbon.nodes.map(n => n[2]);
        const run = distance(ribbon.nodes[0]!, ribbon.nodes[ribbon.nodes.length - 1]!);
        const slope = run === 0 ? 0 : Math.atan2(Math.max(...heights) - Math.min(...heights), run) * 180 / Math.PI;
        if (slope > MINI_GOLF_LIMITS.maxSlopeDeg) out.push(issue("V-RIBBON-SLOPE", [...base, "ribbons", r], "Non-ramp ribbon exceeds max slope.", slope, MINI_GOLF_LIMITS.maxSlopeDeg));
      }
      for (let n = 1; n < ribbon.nodes.length; n++) {
        if (distance(ribbon.nodes[n - 1]!, ribbon.nodes[n]!) < MINI_GOLF_LIMITS.joinToleranceM) out.push(issue("V-RIBBON-JOIN", [...base, "ribbons", r, "nodes", n], "Adjacent ribbon nodes must be distinct."));
      }
      if (r > 0) {
        const prev = hole.ribbons[r - 1]!, p = prev.nodes[prev.nodes.length - 1]!, q = ribbon.nodes[0]!;
        if (Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > MINI_GOLF_LIMITS.joinToleranceM) out.push(issue("V-RIBBON-ORDER", [...base, "ribbons", r], "Ribbons must connect in tee-to-cup order."));
      }
    }
    const first = hole.ribbons[0]?.nodes[0];
    const last = hole.ribbons[hole.ribbons.length - 1]?.nodes.at(-1);
    if (!first || distance(first, hole.tee.position) > 0.25) out.push(issue("V-TEE-START", [...base, "tee"], "First ribbon must start within 0.25 m of tee."));
    if (!last || Math.abs(last[0] - hole.green.center[0]) > hole.green.size[0] / 2 || Math.abs(last[1] - hole.green.center[1]) > hole.green.size[1] / 2) out.push(issue("V-GREEN-END", [...base, "green"], "Last ribbon must end on the green."));
    if (distance(hole.tee.position, hole.cup.position) < 2) out.push(issue("V-TEE-CUP-DISTANCE", [...base, "cup"], "Tee and cup must be at least 2 m apart."));
    if (distance(hole.cup.position, hole.green.center) > Math.hypot(hole.green.size[0], hole.green.size[1]) / 2) out.push(issue("V-CUP-ON-GREEN", [...base, "cup"], "Cup must lie on the green."));
    for (let o = 0; o < hole.obstacles.length; o++) {
      const obstacle = hole.obstacles[o]!;
      if (obstacle.shape === "circle" && obstacle.radius === undefined) out.push(issue("V-OBSTACLE-SHAPE", [...base, "obstacles", o], "Circle obstacle requires radius."));
      if (obstacle.shape === "box" && obstacle.size === undefined) out.push(issue("V-OBSTACLE-SHAPE", [...base, "obstacles", o], "Box obstacle requires size."));
      if (obstacle.shape === "box" && obstacle.size && (obstacle.size[0] <= 0 || obstacle.size[1] <= 0)) out.push(issue("V-OBSTACLE-SHAPE", [...base, "obstacles", o], "Box dimensions must be positive."));
      const support = ribbonSurface(hole, obstacle.center[0], obstacle.center[1]);
      if (!support || Math.abs(support.z - obstacle.center[2]) > MINI_GOLF_LIMITS.supportToleranceM) out.push(issue("V-OBSTACLE-SUPPORT", [...base, "obstacles", o], "Obstacle base must rest on a course surface.", support ? Math.abs(support.z - obstacle.center[2]) : undefined, MINI_GOLF_LIMITS.supportToleranceM));
      if (obstacle.kind === "windmill" && obstacle.sweepRadius <= 0) out.push(issue("V-OBSTACLE-SWEEP", [...base, "obstacles", o], "Windmill requires a positive full-rotation sweep radius."));
      if (obstacle.kind !== "windmill" && obstacle.sweepRadius > 0) out.push(issue("V-OBSTACLE-SWEEP", [...base, "obstacles", o], "Only windmills may declare a rotating sweep."));
    }
    for (let r = 0; r < hole.ribbons.length; r++) {
      const ribbon = hole.ribbons[r]!;
      const half = ribbon.width / 2;
      for (let n = 0; n + 1 < ribbon.nodes.length; n++) {
        const a = ribbon.nodes[n]!, b = ribbon.nodes[n + 1]!;
        const len = distance(a, b);
        const steps = Math.max(1, Math.ceil(len / 0.25));
        for (let k = 0; k <= steps; k++) {
          const t = k / steps, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
          const dx = b[0] - a[0], dy = b[1] - a[1], planar = Math.hypot(dx, dy);
          if (planar <= 1e-9) continue;
          const nx = -dy / planar, ny = dx / planar;
          let hazardSamples = 0, run = 0, bestRun = 0;
          const samples = 41;
          for (let q = 0; q < samples; q++) {
            const offset = -half + (2 * half * q) / (samples - 1);
            const px = x + nx * offset, py = y + ny * offset;
            const hazard = hole.terrain.some(p => (p.kind === "water" || p.kind === "sand") && px >= p.min[0] && px <= p.max[0] && py >= p.min[1] && py <= p.max[1]);
            if (hazard) hazardSamples++;
            const blocked = isBlocked(hole, px, py, MINI_GOLF_LIMITS.ballRadiusM);
            if (!blocked) { run++; bestRun = Math.max(bestRun, run); } else run = 0;
          }
          if (hazardSamples / samples > MINI_GOLF_LIMITS.maxHazardFraction) out.push(issue("V-HAZARD-COVERAGE", [...base, "ribbons", r], "Hazards may cover no more than 60% of the ribbon width."));
          const freeWidth = (bestRun / samples) * ribbon.width;
          if (freeWidth < MINI_GOLF_LIMITS.minCorridorM) out.push(issue("V-COLLISION-CORRIDOR", [...base, "ribbons", r], "Collision footprints reduce the free ball corridor below 0.6 m.", freeWidth, MINI_GOLF_LIMITS.minCorridorM));
          if (ribbon.type === "bridge") {
            const atGlobalStart = n === 0 && k === 0;
            const atGlobalEnd = n === ribbon.nodes.length - 2 && k === steps;
            if (atGlobalStart || atGlobalEnd) {
              const landing = ribbonSurface(hole, x, y, ribbon.id);
              if (!landing || landing.role === "hazard_reset") out.push(issue("V-BRIDGE-ENDS", [...base, "ribbons", r], "Bridge ends must land on play surfaces."));
            } else {
              const below = ribbonSurface(hole, x, y, ribbon.id);
              if (below && below.role !== "hazard_reset") out.push(issue("V-BRIDGE-SPAN", [...base, "ribbons", r], "Bridge may span only water or void."));
            }
          }
        }
      }
    }
    const route = routeConnected(hole, env.playArea);
    if (route.tooLarge) out.push(issue("V-GRID-TOO-LARGE", base, "Course route grid exceeds the deterministic cell cap."));
    else if (!route.ok) out.push(issue("V-ROUTE-CONNECTED", base, "No ball-clear route from tee to cup; collision sweep or hazard blocks the path."));
    const clear = MINI_GOLF_LIMITS.clearRadiusM;
    for (let o = 0; o < hole.obstacles.length; o++) {
      if (distance(hole.obstacles[o]!.center, hole.tee.position) < obstacleRadius(hole.obstacles[o]!) + clear) out.push(issue("V-TEE-CLEAR", [...base, "obstacles", o], "Obstacle intrudes on tee clearance."));
      if (distance(hole.obstacles[o]!.center, hole.cup.position) < obstacleRadius(hole.obstacles[o]!) + clear) out.push(issue("V-CUP-CLEAR", [...base, "obstacles", o], "Obstacle intrudes on cup clearance."));
    }
  }
  return out.sort((a, b) => JSON.stringify(a.path).localeCompare(JSON.stringify(b.path)) || a.code.localeCompare(b.code));
}

export const MINIGOLF_COURSE_PLANNER_SYSTEM_PROMPT = [
  "Generate a Pawsome3D mini-golf course plan as strict JSON matching pawsome3d.minigolf.course/1.",
  "Create exactly one hole with a single tee box, a blocked direct shot, a wide longer route and a narrow shorter bridge route joining at a distant green, perimeter walls only, and one cup. The renderer supplies one flagstick and one flag. Windmills use separate lattice spokes mounted on a lighthouse tower.",
  "Use meters and axes X right, Y forward, Z up. Describe tee, cup, ordered fairway terrain ribbons, green, hazards, collision roles, and obstacles.",
  "Keep each hole playable: at most 10 ribbons, 12 nodes per ribbon, 8 terrain patches, 8x8 terrain grid, 40 prop primitives, minimum path width 0.6 m, ramp slope at most 20 degrees.",
  "Leave both routes open around the central rock barrier. Rotating obstacle collision must reserve its complete sweep radius. Water is hazard_reset; sand is play_slow_trap.",
  "Return only JSON. Unknown fields, non-allowlisted values, disconnected routes, and undeclared materials are invalid.",
  "User brief: {{user_brief}}",
].join("\n");
