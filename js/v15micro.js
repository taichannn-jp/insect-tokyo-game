// 足元の世界。主人公の周り数mだけ、地面の質感・側溝・縁石・壁ぎわの設備・草や苔・落ちている物を実寸(m)で作る。
// 座標はすべて実寸。描く時は world.geoGroup の倍率(K)がかかる。当たりはゲーム内の座標に直して world へ渡す。
import * as THREE from 'three';
import { inRing, nearestOnLine, hashAt } from './v14geo.js';
import { prefabs } from './v15props.js';
import { HOLE } from './v14city.js';

/** 倍率ごとの作り方。tile は1区画の辺(m)、near は細かい物を置く半径、far は地面を敷く半径 */
const levelOf = (K, lite) => {
  if (K >= 100) return { tile: 1, near: lite ? 2 : 3, far: lite ? 4 : 6, grid: 16 };
  if (K >= 40) return { tile: 2, near: lite ? 4 : 6, far: lite ? 8 : 12, grid: 20 };
  if (K >= 15) return { tile: 4, near: lite ? 8 : 12, far: lite ? 16 : 24, grid: 20 };
  if (K >= 7) return { tile: 8, near: lite ? 0 : 16, far: lite ? 24 : 40, grid: 16 };
  return null;
};

export const LIFT = 0.004; // 地面の歩ける高さ(標高からの持ち上げ, m)
const GUTTER = { half: 0.12, depth: 0.2, unit: 0.5 };
const KIND = { asphalt: 0, concrete: 1, soil: 2, litter: 3, paint: 4, dark: 5 };

/* ── 地面の材質。1つの描画で6種類の質感を使い分ける ── */
let ground = null;
function groundMaterial() {
  if (ground) return ground;
  const loader = new THREE.TextureLoader();
  const tex = (name, srgb) => {
    const t = loader.load(`./assets/micro/${name}.webp`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const u = {
    tA: { value: tex('asphalt_d', true) }, tC: { value: tex('concrete_d', true) }, tS: { value: tex('soil_d', true) }, tL: { value: tex('litter', true) },
    nA: { value: tex('asphalt_n') }, nC: { value: tex('concrete_n') }, nS: { value: tex('soil_n') }, nL: { value: tex('litter_n') }
  };
  ground = new THREE.MeshStandardMaterial({ roughness: 0.93, vertexColors: true });
  ground.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float kind; attribute vec2 meter; varying float vKind; varying vec2 vMeter;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKind = kind; vMeter = meter;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D tA, tC, tS, tL, nA, nC, nS, nL;
varying float vKind; varying vec2 vMeter;`)
      .replace('#include <map_fragment>', `
int k = int(vKind + 0.5);
vec2 m = vMeter;
// 大きなむらを重ねて、同じ絵の繰り返しに見えないようにする
float big = texture2D(tS, m * 0.11).g;
vec3 alb;
if (k == 0) alb = texture2D(tA, m * 1.7).rgb * (0.8 + big * 0.9);
else if (k == 1) alb = texture2D(tC, m * 1.15).rgb * (0.85 + big * 0.6);
else if (k == 2) alb = texture2D(tS, m * 2.1).rgb;
else if (k == 3) alb = texture2D(tL, m * 1.6).rgb;
else if (k == 4) alb = vec3(0.74) * (0.75 + texture2D(tA, m * 3.0).g);
else alb = vec3(0.025);
// 虫の目の距離でもぼけないように、砂粒の細かい明暗を重ねる
if (k < 4) alb *= mix(1.0, clamp(texture2D(tA, m * 13.0).g / max(0.02, texture2D(tA, m * 13.0, 7.0).g), 0.45, 1.7), 0.55);
diffuseColor.rgb *= alb;`)
      .replace('#include <normal_fragment_maps>', `
{
  int kn = int(vKind + 0.5);
  vec2 mm = vMeter;
  vec3 t = vec3(0.5, 0.5, 1.0);
  if (kn == 0 || kn == 4) t = texture2D(nA, mm * 1.7).xyz;
  else if (kn == 1) t = texture2D(nC, mm * 1.15).xyz;
  else if (kn == 2) t = texture2D(nS, mm * 2.1).xyz;
  else if (kn == 3) t = texture2D(nL, mm * 1.6).xyz;
  t = t * 2.0 - 1.0;
  if (kn < 4) t.xy += (texture2D(nA, mm * 13.0).xy * 2.0 - 1.0) * 0.6;
  // 画面上の変化量から接線を作る(地面も壁もそのまま使える)
  vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
  vec2 st0 = dFdx(mm), st1 = dFdy(mm);
  vec3 q1p = cross(q1, normal), q0p = cross(normal, q0);
  vec3 T = q1p * st0.x + q0p * st1.x, B = q1p * st0.y + q0p * st1.y;
  float det = max(dot(T, T), dot(B, B));
  float s = det == 0.0 ? 0.0 : inversesqrt(det);
  normal = normalize(T * (t.x * s) + B * (t.y * s) + normal * t.z);
}`);
  };
  return ground;
}

/** 三角形を集める。kind と色は面ごと、meter は質感の貼り位置(m) */
class Patch {
  constructor() {
    this.pos = [];
    this.kind = [];
    this.meter = [];
    this.col = [];
  }

  /** a b c d は表から見て反時計回り。uv は m 単位 */
  quad(a, b, c, d, kind, uv, tint = 1) {
    const m = uv || [[a[0], a[2]], [b[0], b[2]], [c[0], c[2]], [d[0], d[2]]];
    for (const i of [0, 1, 2, 0, 2, 3]) {
      this.pos.push(...[a, b, c, d][i]);
      this.meter.push(...m[i]);
      this.kind.push(kind);
      this.col.push(tint, tint, tint);
    }
  }

  mesh() {
    if (!this.pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('kind', new THREE.Float32BufferAttribute(this.kind, 1));
    g.setAttribute('meter', new THREE.Float32BufferAttribute(this.meter, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, groundMaterial());
    m.receiveShadow = true;
    return m;
  }
}

const rand = (seed) => {
  let s = (Math.floor(seed) >>> 0) || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
};

/**
 * 道の両端の側溝の線。曲がり角は両側の線の交点でつなぐ(区切りごとにずらすと底が抜ける)。
 * 区画の近くの分だけ out に足す
 */
function gutterLines(r, cx, cz, size, out) {
  const pts = [];
  for (const p of r.pts) {
    const last = pts[pts.length - 1];
    if (!last || Math.hypot(p[0] - last[0], p[2] - last[1]) > 0.2) pts.push([p[0], p[2]]);
  }
  if (pts.length < 2) return;
  const pad = r.w / 2 + 3 + size;
  if (!pts.some((p, i) => i && Math.min(p[0], pts[i - 1][0]) - pad <= cx && Math.max(p[0], pts[i - 1][0]) + pad >= cx && Math.min(p[1], pts[i - 1][1]) - pad <= cz && Math.max(p[1], pts[i - 1][1]) + pad >= cz)) return;
  const normals = [];
  for (let i = 1; i < pts.length; i++) {
    const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    normals.push([-(pts[i][1] - pts[i - 1][1]) / l, (pts[i][0] - pts[i - 1][0]) / l]);
  }
  for (const side of [-1, 1]) {
    const off = side * (r.w / 2 - 0.2);
    const line = pts.map((p, i) => {
      const a = normals[Math.max(0, i - 1)];
      const b = normals[Math.min(normals.length - 1, i)];
      const d = 1 + a[0] * b[0] + a[1] * b[1];
      // 折り返すほど急な角は、片方の向きでそろえる
      return d < 0.4 ? [p[0] + a[0] * off, p[1] + a[1] * off] : [p[0] + ((a[0] + b[0]) / d) * off, p[1] + ((a[1] + b[1]) / d) * off];
    });
    for (let i = 1; i < line.length; i++) {
      const [ax, az] = line[i - 1];
      const [bx, bz] = line[i];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 0.05) continue;
      const dx = (bx - ax) / len;
      const dz = (bz - az) / len;
      // 角のくさび形のすき間を埋めるため、少しだけ重ねる
      out.push({ ax: ax - dx * 0.02, az: az - dz * 0.02, dx, dz, len: len + 0.04 });
    }
  }
}

/** なめらかな乱数(草むらや土のかたまりを作る) */
function noise(x, z) {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const f = (t) => t * t * (3 - 2 * t);
  const fx = f(x - xi);
  const fz = f(z - zi);
  const v = (i, j) => hashAt(i * 0.731 + 11.3, j * 1.137 + 5.9);
  return (v(xi, zi) * (1 - fx) + v(xi + 1, zi) * fx) * (1 - fz) + (v(xi, zi + 1) * (1 - fx) + v(xi + 1, zi + 1) * fx) * fz;
}

export class MicroWorld {
  constructor(world) {
    this.world = world;
    this.group = new THREE.Group();
    this.group.name = 'v15-micro';
    world.geoGroup.add(this.group);
    this.tiles = new Map();
    this.queue = [];
    this.dirty = false;
    this.cell = 1; // 当たりの索引の升目(m)
    this.index = new Map();
    this.pools = null;
    this.spots = [];
    this.time = 0;
  }

  get active() { return Boolean(this.level); }

  clear() {
    HOLE.value.z = -1;
    for (const t of this.tiles.values()) this._dispose(t);
    this.tiles.clear();
    this.queue = [];
    this.index.clear();
    this.spots = [];
    this.center = null;
    this.dirty = true;
    this._refill();
  }

  _dispose(t) {
    if (t.mesh) {
      this.group.remove(t.mesh);
      t.mesh.geometry.dispose();
    }
  }

  /** pos はゲーム内の座標。毎フレーム呼ぶ */
  update(pos, dt) {
    const w = this.world;
    const K = w.K;
    const level = levelOf(K, w.lite);
    if (this.K !== K) {
      this.K = K;
      this.level = level;
      this.clear();
    }
    this.level = level;
    if (!level) {
      HOLE.value.z = -1;
      return;
    }
    this.time += dt;
    const x = pos.x / K;
    const z = pos.z / K;
    const ci = Math.floor(x / level.tile);
    const cj = Math.floor(z / level.tile);
    // 読み込みが進んで道や建物が増えたら、作り直す
    let stamp = w.generation;
    for (const c of w.cells.values()) if (c.built && Math.abs((c.bounds.minX + c.bounds.maxX) / 2 - x) < 320 && Math.abs((c.bounds.minZ + c.bounds.maxZ) / 2 - z) < 320) stamp += `|${c.key}`;
    if (stamp !== this.stamp) {
      this.stamp = stamp;
      this.clear();
    }
    const key = `${ci},${cj}`;
    if (key !== this.center) {
      this.center = key;
      const R = Math.ceil(level.far / level.tile);
      const want = new Map();
      for (let i = -R; i <= R; i++) {
        for (let j = -R; j <= R; j++) {
          const d = Math.hypot((ci + i + 0.5) * level.tile - x, (cj + j + 0.5) * level.tile - z);
          if (d > level.far) continue;
          want.set(`${ci + i},${cj + j}`, { i: ci + i, j: cj + j, d, near: d < level.near + level.tile * 0.5 });
        }
      }
      for (const [k, t] of this.tiles) {
        const n = want.get(k);
        if (n && n.near === t.near) continue;
        if (!n) {
          this._dispose(t);
          this.tiles.delete(k);
          this.dirty = true;
        }
      }
      this.queue = [...want.entries()].filter(([k, n]) => this.tiles.get(k)?.near !== n.near).map(([k, n]) => ({ key: k, ...n })).sort((a, b) => a.d - b.d);
    }
    // 1回に作る量を絞って、引っかかりを防ぐ
    const t0 = performance.now();
    while (this.queue.length && performance.now() - t0 < (this.tiles.size < 9 ? 30 : 5)) {
      const q = this.queue.shift();
      const old = this.tiles.get(q.key);
      const tile = this._build(q);
      if (!tile) continue;
      if (old) this._dispose(old);
      this.tiles.set(q.key, tile);
      this.dirty = true;
    }
    if (this.dirty && (!this.queue.length || performance.now() - (this.filledAt || 0) > 250)) this._refill();
    // 区画がそろっている時だけ、足元の遠景を抜く
    if (!this.queue.length && this.tiles.size) HOLE.value.set(x, z, level.far - level.tile * 1.5);
    else if (Math.hypot(x - HOLE.value.x, z - HOLE.value.y) > level.tile * 1.5) HOLE.value.z = -1;
    this._spin(dt);
  }

  /* ── 1区画を作る ── */
  _context(minX, minZ, size) {
    const w = this.world;
    const cx = minX + size / 2;
    const cz = minZ + size / 2;
    const built = w.cellAt(cx * w.K, cz * w.K)?.built;
    if (!built) return null;
    const reach = size * 0.75 + 14;
    const roads = [];
    const lines = []; // 側溝を通す線
    const walls = [];
    for (const c of w.cells.values()) {
      const b = c.built;
      if (!b || c.bounds.minX - reach > cx || c.bounds.maxX + reach < cx || c.bounds.minZ - reach > cz || c.bounds.maxZ + reach < cz) continue;
      for (const r of b.roads) {
        if (r.motorway) continue;
        if (!r.path && r.w >= 3 && r.w <= 13) gutterLines(r, cx, cz, size, lines);
        for (let i = 1; i < r.pts.length; i++) {
          const a = r.pts[i - 1];
          const q = r.pts[i];
          const pad = r.w / 2 + 3 + size;
          if (Math.min(a[0], q[0]) - pad > cx || Math.max(a[0], q[0]) + pad < cx || Math.min(a[2], q[2]) - pad > cz || Math.max(a[2], q[2]) + pad < cz) continue;
          const len = Math.hypot(q[0] - a[0], q[2] - a[2]);
          if (len > 0.2) roads.push({ ax: a[0], az: a[2], dx: (q[0] - a[0]) / len, dz: (q[2] - a[2]) / len, len, w: r.w, path: r.path });
        }
      }
      for (const bd of b.buildings) {
        const m = bd.m;
        if (m.minX - size > cx || m.maxX + size < cx || m.minZ - size > cz || m.maxZ + size < cz) continue;
        walls.push(bd);
      }
    }
    const house = (x, z) => walls.some((b) => b.state !== 'collapsed' && x >= b.m.minX && x <= b.m.maxX && z >= b.m.minZ && z <= b.m.maxZ && inRing(x, z, b.m.poly));
    const water = (x, z) => built.water.some((ring) => inRing(x, z, ring));
    return { built, roads, lines, walls, house, water };
  }

  /** (x, z) の地面の種類と、道との関係 */
  _surface(ctx, x, z) {
    let best = null;
    let bd = Infinity;
    for (const s of ctx.roads) {
      const t = Math.max(0, Math.min(s.len, (x - s.ax) * s.dx + (z - s.az) * s.dz));
      const d = Math.hypot(x - s.ax - s.dx * t, z - s.az - s.dz * t) - s.w / 2;
      if (d < bd) {
        bd = d;
        best = s;
      }
    }
    if (best && bd < 0) {
      if (best.path) return { kind: KIND.soil, road: best, edge: bd };
      const centre = bd + best.w / 2;
      const along = (x - best.ax) * best.dx + (z - best.az) * best.dz;
      if (best.w >= 5.5 && centre < 0.07 && along % 6 < 3) return { kind: KIND.paint, road: best, edge: bd };
      if (best.w >= 8 && Math.abs(bd + 0.45) < 0.07) return { kind: KIND.paint, road: best, edge: bd };
      return { kind: KIND.asphalt, road: best, edge: bd };
    }
    if (ctx.built.green?.(x, z)) return { kind: noise(x * 1.3, z * 1.3) > 0.52 ? KIND.litter : KIND.soil, green: true, edge: bd };
    if (best && !best.path && best.w >= 6 && bd < 2.4) return { kind: KIND.concrete, road: best, walk: true, edge: bd };
    // 空き地や敷地の中: コンクリートと土がまだらに
    return { kind: noise(x * 0.35, z * 0.35) > 0.62 ? KIND.soil : KIND.concrete, edge: bd };
  }

  _build({ i, j, near }) {
    const level = this.level;
    const size = level.tile;
    const minX = i * size;
    const minZ = j * size;
    const ctx = this._context(minX, minZ, size);
    if (!ctx) return null;
    const w = this.world;
    const tile = { i, j, near, items: {}, solids: [], trenches: [], spots: [], mesh: null };
    const patch = new Patch();
    const seed = Math.floor(hashAt(minX * 1.77 + 3.1, minZ * 2.31 + 7.7) * 4e9);
    const rnd = rand(seed);
    const top = (x, z) => w.heightTerrain(x, z) + LIFT;

    this._gutters(tile, patch, ctx, minX, minZ, size, near, top);

    // 地面。側溝の所は開けておく
    const n = near ? level.grid : 6;
    const step = size / n;
    for (let a = 0; a < n; a++) {
      for (let b = 0; b < n; b++) {
        const x0 = minX + a * step;
        const z0 = minZ + b * step;
        const x = x0 + step / 2;
        const z = z0 + step / 2;
        if (ctx.water(x, z)) continue;
        const s = this._surface(ctx, x, z);
        const corner = [[x0, z0], [x0, z0 + step], [x0 + step, z0 + step], [x0 + step, z0]];
        if (ctx.gutters.length) {
          // 溝の上の地面は、溝の縁の外側だけ敷く
          if (this._inGutter(ctx, x, z, step * 0.72)) {
            this._cut(patch, ctx, corner, s.kind, top);
            continue;
          }
        }
        const p = corner.map(([px, pz]) => [px, top(px, pz), pz]);
        patch.quad(p[0], p[1], p[2], p[3], s.kind);
      }
    }

    if (near) {
      this._scatter(tile, ctx, rnd, minX, minZ, size, top);
      this._street(tile, patch, ctx, minX, minZ, size, top);
      this._walls(tile, ctx, minX, minZ, size, top);
    }
    tile.mesh = patch.mesh();
    if (tile.mesh) this.group.add(tile.mesh);
    return tile;
  }

  /** 溝にかかる地面の四角を細かく割って、溝の外の分だけ敷く */
  _cut(patch, ctx, c, kind, top) {
    const [a, , q] = c;
    const n = 4;
    const sx = (q[0] - a[0]) / n;
    const sz = (q[1] - a[1]) / n;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const x0 = a[0] + i * sx;
        const z0 = a[1] + j * sz;
        if (this._inGutter(ctx, x0 + sx / 2, z0 + sz / 2, 0)) continue;
        const p = [[x0, z0], [x0, z0 + sz], [x0 + sx, z0 + sz], [x0 + sx, z0]].map(([x, z]) => [x, top(x, z), z]);
        patch.quad(p[0], p[1], p[2], p[3], kind);
      }
    }
  }

  _inGutter(ctx, x, z, pad) {
    for (const g of ctx.gutters) {
      const t = (x - g.ax) * g.dx + (z - g.az) * g.dz;
      if (t < -pad || t > g.len + pad) continue;
      if (Math.abs((x - g.ax) * -g.dz + (z - g.az) * g.dx) < GUTTER.half + pad) return true;
    }
    return false;
  }

  /* ── 側溝。道の端に、コンクリートのU字の溝とフタ ── */
  _gutters(tile, patch, ctx, minX, minZ, size, near, top) {
    ctx.gutters = [];
    const inside = (x, z) => x >= minX && x < minX + size && z >= minZ && z < minZ + size;
    const U = GUTTER.unit;
    for (const s of ctx.lines) {
      // この区画にかかる分だけ
      const tc = (minX + size / 2 - s.ax) * s.dx + (minZ + size / 2 - s.az) * s.dz;
      if (tc < -size || tc > s.len + size || Math.abs((minX + size / 2 - s.ax) * -s.dz + (minZ + size / 2 - s.az) * s.dx) > size) continue;
      ctx.gutters.push(s);
      for (let k = Math.max(0, Math.floor((tc - size) / U)); k * U < Math.min(s.len, tc + size); k++) {
        const t0 = k * U;
        const t1 = Math.min(s.len, t0 + U);
        const mx = s.ax + s.dx * (t0 + t1) / 2;
        const mz = s.az + s.dz * (t0 + t1) / 2;
        if (!inside(mx, mz)) continue;
        // 交差点の下は、フタをした暗渠にして通す(抜くと地面に穴が開く)
        const crossing = ctx.roads.some((o) => Math.abs(o.dx * s.dx + o.dz * s.dz) < 0.9 && nearestOnLine(mx, mz, [[o.ax, o.az], [o.ax + o.dx * o.len, o.az + o.dz * o.len]]).d < o.w / 2);
        this._gutterUnit(tile, patch, s, t0, t1, crossing ? 0.3 : hashAt(mx * 3.7, mz * 5.3), top, near);
      }
    }
  }

  _gutterUnit(tile, patch, g, t0, t1, roll, top, near) {
    const { half, depth } = GUTTER;
    const at = (t, s) => [g.ax + g.dx * t - g.dz * s, g.az + g.dz * t + g.dx * s];
    const mid = at((t0 + t1) / 2, 0);
    // 両端の地面の高さに沿わせる(区画ごとに平らにすると、坂で段差のすき間があく)
    const e0 = top(...at(t0, 0));
    const e1 = top(...at(t1, 0));
    const ground = (t) => e0 + (e1 - e0) * ((t - t0) / (t1 - t0 || 1));
    const yTop = (e0 + e1) / 2;
    const yLow = yTop - depth;
    /** lift は地面の高さからの上下 */
    const v = (t, s, lift) => {
      const [x, z] = at(t, s);
      return [x, ground(t) + lift, z];
    };
    const uvWall = [[t0, 0], [t1, 0], [t1, depth], [t0, depth]];
    // 底(泥)と、内側の壁2枚
    patch.quad(v(t0, -half, -depth), v(t0, half, -depth), v(t1, half, -depth), v(t1, -half, -depth), KIND.soil, [[t0, 0], [t0, 0.24], [t1, 0.24], [t1, 0]], 0.55);
    patch.quad(v(t0, -half, 0), v(t0, -half, -depth), v(t1, -half, -depth), v(t1, -half, 0), KIND.concrete, uvWall, 0.6);
    patch.quad(v(t1, half, 0), v(t1, half, -depth), v(t0, half, -depth), v(t0, half, 0), KIND.concrete, uvWall, 0.6);
    // 縁の立ち上がり
    for (const s of [-1, 1]) {
      const a = s * half;
      const b = s * (half + 0.035);
      const q = [v(t0, a, 0.002), v(t1, a, 0.002), v(t1, b, 0.002), v(t0, b, 0.002)];
      if (s < 0) patch.quad(q[0], q[1], q[2], q[3], KIND.concrete, null, 1.05);
      else patch.quad(q[3], q[2], q[1], q[0], KIND.concrete, null, 1.05);
    }
    const rect = (s0, s1, a = t0, b = t1) => [at(a, s0), at(b, s0), at(b, s1), at(a, s1)];
    tile.trenches.push({ ax: g.ax + g.dx * t0, az: g.az + g.dz * t0, dx: g.dx, dz: g.dz, len: t1 - t0, half, depth, top: yTop });
    // 溝の側面は登れる
    for (const s of [-1, 1]) tile.solids.push({ poly: rect(s * half, s * (half + 0.012)), base: Math.min(e0, e1) - depth, roofY: yTop, kind: 'gutter' });

    const kind = roll < 0.66 ? 'lid' : roll < 0.9 ? 'grating' : 'open';
    if (kind === 'lid') {
      // コンクリートのフタ。指をかける穴が2つ
      const y = yTop + 0.003;
      const gap = 0.006;
      patch.quad(v(t0 + gap, -half - 0.01, 0.003), v(t0 + gap, half + 0.01, 0.003), v(t1 - gap, half + 0.01, 0.003), v(t1 - gap, -half - 0.01, 0.003), KIND.concrete, null, 0.92 + roll * 0.2);
      patch.quad(v(t1 - gap, -half, -0.027), v(t1 - gap, half, -0.027), v(t0 + gap, half, -0.027), v(t0 + gap, -half, -0.027), KIND.concrete, null, 0.5);
      for (const off of [-0.06, 0.06]) {
        const c = (t0 + t1) / 2;
        patch.quad(v(c - 0.028, off - 0.009, 0.0036), v(c - 0.028, off + 0.009, 0.0036), v(c + 0.028, off + 0.009, 0.0036), v(c + 0.028, off - 0.009, 0.0036), KIND.dark);
      }
      tile.solids.push({ poly: rect(-half - 0.01, half + 0.01, t0 + gap, t1 - gap), base: y - 0.03, roofY: y, kind: 'lid' });
      tile.spots.push({ type: 'culvert', x: mid[0], z: mid[1], y: yLow, r: 0.12 });
    } else if (kind === 'grating') {
      // 鉄の格子。虫はすき間から下りられる
      const mx = mid[0];
      const mz = mid[1];
      const ry = Math.atan2(g.dx, g.dz);
      (tile.items.grating ||= []).push({ p: [mx, yTop + 0.001, mz], ry, s: [1, 1, (t1 - t0) / 0.5] });
      tile.spots.push({ type: 'grating', x: mx, z: mz, y: yLow, r: 0.2 });
    } else {
      tile.spots.push({ type: 'open', x: mid[0], z: mid[1], y: yLow, r: 0.2 });
      // ふたの無い所には水がたまる
      if (near) (tile.items.puddle ||= []).push({ p: [mid[0], yLow + 0.004, mid[1]], ry: Math.atan2(g.dx, g.dz), s: [half * 1.7, 1, (t1 - t0) * 0.8] });
    }
    // 溝の中の落ち葉と泥の塊
    if (near) {
      const r = rand(roll * 1e9);
      for (let k = 0; k < 6; k++) {
        const [x, z] = at(t0 + r() * (t1 - t0), (r() - 0.5) * half * 1.6);
        (tile.items[k < 3 ? 'leaf' : 'pebble'] ||= []).push({ p: [x, yLow + 0.003 + r() * 0.004, z], ry: r() * 6.28, rx: (r() - 0.5) * 0.4, s: k < 3 ? 0.6 + r() * 0.5 : 0.6 + r(), tint: 0.55 + r() * 0.3 });
      }
    }
  }

  /* ── 草・苔・小石・落ち葉・落とし物 ── */
  _scatter(tile, ctx, rnd, minX, minZ, size, top) {
    const fine = this.world.K >= 40;
    const area = size * size;
    const put = (name, x, z, item) => {
      (tile.items[name] ||= []).push({ p: [x, (item.y ?? top(x, z)) + (item.up || 0), z], ry: rnd() * 6.28, ...item });
    };
    const pick = () => {
      for (let i = 0; i < 4; i++) {
        const x = minX + rnd() * size;
        const z = minZ + rnd() * size;
        if (!ctx.house(x, z) && !ctx.water(x, z) && !this._inGutter(ctx, x, z, 0.02)) return [x, z];
      }
      return null;
    };
    const budget = (perM2, cap) => Math.min(cap, Math.round(perM2 * area * (this.world.lite ? 0.5 : 1)));

    // 小石と砂粒。どこにでもある
    for (let k = budget(fine ? 130 : 30, 700); k > 0; k--) {
      const q = pick();
      if (!q) continue;
      const s = this._surface(ctx, ...q);
      const big = rnd() ** 4;
      put('pebble', q[0], q[1], { s: 0.25 + big * 1.7, rx: rnd() * 3, tint: s.kind === KIND.asphalt ? 0.35 + rnd() * 0.4 : 0.55 + rnd() * 0.6, up: -0.001 });
    }
    // 苔。日陰の隅・溝の縁・緑地にかたまる
    for (let k = budget(fine ? 110 : 25, 600); k > 0; k--) {
      const q = pick();
      if (!q) continue;
      const s = this._surface(ctx, ...q);
      const clump = noise(q[0] * 2.6 + 40, q[1] * 2.6 + 17);
      const edge = s.road && s.edge > -0.5 && s.edge < 0.05;
      if (!(s.green && clump > 0.45) && !(edge && clump > 0.55) && !(clump > 0.8)) continue;
      put('moss', q[0], q[1], { s: 0.35 + rnd() * rnd() * 1.6, up: -0.002, tint: 0.7 + rnd() * 0.5 });
    }
    // 草。緑地は森のように、舗装では割れ目にだけ
    for (let k = budget(fine ? 60 : 14, 420); k > 0; k--) {
      const q = pick();
      if (!q) continue;
      const s = this._surface(ctx, ...q);
      const clump = noise(q[0] * 1.9, q[1] * 1.9);
      const crack = s.road && s.edge > -0.42 && s.edge < 0.02 && clump > 0.68;
      if (!(s.green && clump > 0.38) && !crack && !(!s.road && clump > 0.86)) continue;
      const tall = s.green ? 0.6 + clump * clump * 1.7 : 0.45 + rnd() * 0.4;
      put('grass', q[0], q[1], { s: tall, up: -0.002, tint: 0.75 + rnd() * 0.45 });
      if (s.green && rnd() < 0.22) put('clover', q[0] + 0.03, q[1], { s: 0.7 + rnd() * 0.6, tint: 0.85 + rnd() * 0.3 });
    }
    // 葉の上に乗れる野草
    for (let k = budget(2.2, 12); k > 0; k--) {
      const q = pick();
      if (!q) continue;
      const s = this._surface(ctx, ...q);
      if (!s.green && !(s.road && s.edge > -0.3 && rnd() < 0.3)) continue;
      const h = 0.05 + rnd() * 0.09;
      const y = top(...q);
      const flower = rnd() < 0.55;
      put(flower ? 'dandelion' : 'broadleaf', q[0], q[1], { y, s: [h / 0.1, h / 0.1, h / 0.1], tint: 0.9 + rnd() * 0.2 });
      tile.solids.push({ stem: true, x: q[0], z: q[1], trunkRadius: 0.0025 * (h / 0.1), height: h, canopyY: y + h, canopyRadius: (flower ? 0.022 : 0.03) * (h / 0.1) });
      tile.spots.push({ type: flower ? 'flower' : 'leaftop', x: q[0], z: q[1], y: y + h, r: 0.04 });
    }
    // 落ち葉
    for (let k = budget(14, 110); k > 0; k--) {
      const q = pick();
      if (!q) continue;
      const s = this._surface(ctx, ...q);
      if (!s.green && rnd() > 0.12) continue;
      put('leaf', q[0], q[1], { s: 0.6 + rnd() * 0.9, rx: (rnd() - 0.5) * 0.35, up: 0.002 + rnd() * 0.006, tint: 0.75 + rnd() * 0.4 });
    }
    // 小枝
    for (let k = budget(2.5, 22); k > 0; k--) {
      const q = pick();
      if (q && this._surface(ctx, ...q).green) put('twig', q[0], q[1], { s: 0.6 + rnd(), up: 0.003 });
    }
    // 落とし物。虫から見れば家くらいの大きさ
    for (let k = budget(0.45, 6); k > 0; k--) {
      const q = pick();
      if (!q || rnd() > 0.75) continue;
      const type = ['can', 'cap', 'butt', 'butt', 'coin', 'receipt', 'straw', 'gum'][Math.floor(rnd() * 8)];
      const ry = rnd() * 6.28;
      put(type, q[0], q[1], { ry, s: 1, tint: 1 });
      const y = top(...q);
      const box = { can: [0.122, 0.066, 0.066], cap: [0.03, 0.014, 0.03], butt: [0.05, 0.008, 0.008], coin: [0.022, 0.0017, 0.022] }[type];
      if (box) {
        const c = Math.cos(ry);
        const sn = Math.sin(ry);
        const poly = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [q[0] + (a * box[0] * c + b * box[2] * sn) / 2, q[1] + (-a * box[0] * sn + b * box[2] * c) / 2]);
        tile.solids.push({ poly, base: y - 0.002, roofY: y + box[1], kind: type });
        tile.spots.push({ type, x: q[0], z: q[1], y: y + box[1], r: 0.06 });
      }
    }
  }

  /* ── 道の物: 縁石・マンホール・ひび ── */
  _street(tile, patch, ctx, minX, minZ, size, top) {
    const inside = (x, z) => x >= minX && x < minX + size && z >= minZ && z < minZ + size;
    for (const s of ctx.roads) {
      if (s.path) continue;
      const at = (t, o) => [s.ax + s.dx * t - s.dz * o, s.az + s.dz * t + s.dx * o];
      // 大きな道は車道と歩道の間に縁石
      if (s.w >= 8) {
        for (const side of [-1, 1]) {
          for (let k = 0; k * 0.6 < s.len; k++) {
            const [x, z] = at(k * 0.6 + 0.3, side * (s.w / 2 + 0.08));
            if (!inside(x, z) || ctx.house(x, z)) continue;
            if (ctx.roads.some((o) => o !== s && !o.path && nearestOnLine(x, z, [[o.ax, o.az], [o.ax + o.dx * o.len, o.az + o.dz * o.len]]).d < o.w / 2)) continue;
            const y = top(x, z);
            (tile.items.curb ||= []).push({ p: [x, y, z], ry: Math.atan2(s.dx, s.dz) });
            const poly = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + s.dx * b * 0.29 - s.dz * a * 0.075, z + s.dz * b * 0.29 + s.dx * a * 0.075]);
            tile.solids.push({ poly, base: y - 0.02, roofY: y + 0.1, kind: 'curb' });
          }
        }
      }
      // マンホール
      if (s.w >= 4) {
        for (let k = 0; k * 21 < s.len; k++) {
          const [x, z] = at(k * 21 + 6, s.w * 0.14);
          if (!inside(x, z)) continue;
          (tile.items.manhole ||= []).push({ p: [x, top(x, z) + 0.0016, z], ry: k });
          tile.spots.push({ type: 'manhole', x, z, y: top(x, z), r: 0.32 });
        }
      }
    }
    // 舗装の細いひび
    const r = rand(Math.floor(hashAt(minX * 9.1, minZ * 4.3) * 4e9));
    for (let c = 0; c < size * size * 0.5; c++) {
      let x = minX + r() * size;
      let z = minZ + r() * size;
      let a = r() * 6.28;
      if (this._surface(ctx, x, z).kind !== KIND.asphalt) continue;
      for (let k = 0; k < 14; k++) {
        a += (r() - 0.5) * 1.3;
        const nx = x + Math.cos(a) * 0.035;
        const nz = z + Math.sin(a) * 0.035;
        if (this._inGutter(ctx, nx, nz, 0.04) || this._surface(ctx, nx, nz).kind !== KIND.asphalt) break;
        const w = 0.0035 * (1 - k / 18);
        const px = -Math.sin(a) * w;
        const pz = Math.cos(a) * w;
        const y = top(x, z) + 0.0006;
        patch.quad([x + px, y, z + pz], [nx + px, y, nz + pz], [nx - px, y, nz - pz], [x - px, y, z - pz], KIND.dark);
        x = nx;
        z = nz;
        if (r() < 0.16) (tile.items.moss ||= []).push({ p: [x, y - 0.003, z], ry: r() * 6, s: 0.25 + r() * 0.3, tint: 0.8 });
      }
    }
  }

  /* ── 建物の壁ぎわ: 室外機・換気扇・雨どい・床下の通気口・植木鉢 ── */
  _walls(tile, ctx, minX, minZ, size, top) {
    const inside = (x, z) => x >= minX && x < minX + size && z >= minZ && z < minZ + size;
    for (const b of ctx.walls) {
      // 店の中の台や床、宙に浮いた上の階の当たりには設備を付けない
      if (b.state === 'collapsed' || b.micro || b.floating) continue;
      const poly = b.m.poly;
      for (let i = 0; i < poly.length; i++) {
        const [ax, az] = poly[i];
        const [bx, bz] = poly[(i + 1) % poly.length];
        const len = Math.hypot(bx - ax, bz - az);
        if (len < 0.8) continue;
        const dx = (bx - ax) / len;
        const dz = (bz - az) / len;
        // 外向きの法線(多角形の外)
        let nx = dz;
        let nz = -dx;
        if (inRing((ax + bx) / 2 + nx * 0.1, (az + bz) / 2 + nz * 0.1, poly)) {
          nx = -nx;
          nz = -nz;
        }
        const ry = Math.atan2(nx, nz);
        const place = (name, t, out, up, extra = {}) => {
          const x = ax + dx * t + nx * out;
          const z = az + dz * t + nz * out;
          if (!inside(x, z) || ctx.house(x, z) || this._inGutter(ctx, x, z, 0.05)) return null;
          const y = top(x, z);
          (tile.items[name] ||= []).push({ p: [x, y + up, z], ry, ...extra });
          return { x, z, y: y + up };
        };
        const boxSolid = (at, w, h, d, base, kind) => {
          const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, c]) => [at.x + dx * a * w / 2 + nx * c * d / 2, at.z + dz * a * w / 2 + nz * c * d / 2]);
          tile.solids.push({ poly: q, base: at.y + base, roofY: at.y + base + h, kind });
        };
        const r = rand(Math.floor(hashAt(ax * 3.3 + bx, az * 7.1 + bz) * 4e9));
        // 雨どい: 角から屋根まで登れる
        if (r() < 0.55) {
          const at = place('pipe', 0.12, 0.05, 0, { s: [1, b.m.height, 1] });
          if (at) {
            tile.solids.push({ stem: true, x: at.x, z: at.z, trunkRadius: 0.03, height: b.m.height, canopyY: at.y + b.m.height, canopyRadius: 0.06 });
            tile.spots.push({ type: 'pipe', x: at.x, z: at.z, y: at.y, r: 0.12 });
          }
        }
        for (let t = 0.7; t < len - 0.6; t += 1.5) {
          const roll = r();
          if (roll < 0.14) {
            // 室外機
            const at = place('aircon', t, 0.2, 0);
            if (!at) continue;
            boxSolid(at, 0.78, 0.56, 0.28, 0.05, 'aircon');
            (tile.items.fan ||= []).push({ p: [at.x + nx * 0.148, at.y + 0.33, at.z + nz * 0.148], ry, s: 1.6, spin: 9 });
            tile.spots.push({ type: 'aircon', x: at.x - nx * 0.15, z: at.z - nz * 0.15, y: at.y, r: 0.35 });
          } else if (roll < 0.22) {
            // 換気扇の吹き出し口
            const h = 0.18 + r() * 0.35;
            const at = place('vent', t, 0.06, h);
            if (!at) continue;
            (tile.items.fan ||= []).push({ p: [at.x + nx * 0.035, at.y + 0.13, at.z + nz * 0.035], ry, s: 0.95, spin: 5 });
            boxSolid(at, 0.34, 0.27, 0.12, 0, 'vent');
            tile.spots.push({ type: 'vent', x: at.x, z: at.z, y: at.y, r: 0.4 });
          } else if (roll < 0.34) {
            // 床下の通気口
            const at = place('underfloor', t, 0.008, 0.02);
            if (at) tile.spots.push({ type: 'underfloor', x: at.x, z: at.z, y: at.y, r: 0.16 });
          } else if (roll < 0.46) {
            const at = place(r() < 0.5 ? 'pot' : 'crate', t, 0.22, 0, { s: 0.8 + r() * 0.4 });
            if (at) boxSolid(at, 0.24, 0.2, 0.24, 0, 'pot');
          }
        }
      }
    }
  }

  /* ── まとめて描く ── */
  _refill() {
    this.dirty = false;
    this.filledAt = performance.now();
    if (!this.pools) {
      if (!this.level) return;
      this.pools = {};
      for (const [name, def] of Object.entries(prefabs())) {
        const mesh = new THREE.InstancedMesh(def.geo, def.mat, def.max);
        mesh.name = `v15-${name}`;
        mesh.count = 0;
        mesh.castShadow = Boolean(def.cast);
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        // 色の列は最初から持っておく(後から足すと作り直しになる)
        mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(def.max * 3).fill(1), 3);
        mesh.userData.v11Shadow = true;
        this.group.add(mesh);
        this.pools[name] = mesh;
      }
    }
    const tiles = [...this.tiles.values()];
    const d = new THREE.Object3D();
    const col = new THREE.Color();
    this.fans = [];
    for (const [name, mesh] of Object.entries(this.pools)) {
      let n = 0;
      for (const t of tiles) {
        for (const it of t.items[name] || []) {
          if (n >= mesh.instanceMatrix.count) break;
          d.position.set(it.p[0], it.p[1], it.p[2]);
          const s = it.s ?? 1;
          if (Array.isArray(s)) d.scale.set(s[0], s[1], s[2]);
          else d.scale.setScalar(s);
          d.rotation.set(it.rx || 0, it.ry || 0, it.rz || 0, 'YXZ');
          d.updateMatrix();
          mesh.setMatrixAt(n, d.matrix);
          mesh.setColorAt(n, col.setScalar(it.tint ?? 1));
          if (name === 'fan') this.fans.push({ n, it });
          n++;
        }
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
    }
    // 当たりと溝の索引を作り直す
    this.index.clear();
    this.spots = [];
    const add = (item, kind, minX, maxX, minZ, maxZ) => {
      const c = this.cell;
      for (let i = Math.floor(minX / c); i <= Math.floor(maxX / c); i++) {
        for (let j = Math.floor(minZ / c); j <= Math.floor(maxZ / c); j++) {
          const k = `${i},${j}`;
          let e = this.index.get(k);
          if (!e) this.index.set(k, (e = { solids: [], stems: [], trenches: [] }));
          e[kind].push(item);
        }
      }
    };
    for (const t of tiles) {
      this.spots.push(...t.spots);
      for (const g of t.trenches) add(g, 'trenches', Math.min(g.ax, g.ax + g.dx * g.len) - g.half, Math.max(g.ax, g.ax + g.dx * g.len) + g.half, Math.min(g.az, g.az + g.dz * g.len) - g.half, Math.max(g.az, g.az + g.dz * g.len) + g.half);
      for (const s of t.solids) {
        if (s.stem) {
          add(s, 'stems', s.x - s.canopyRadius, s.x + s.canopyRadius, s.z - s.canopyRadius, s.z + s.canopyRadius);
          continue;
        }
        const item = (s.item ||= this._record(s));
        add(item, 'solids', item.m.minX, item.m.maxX, item.m.minZ, item.m.maxZ);
      }
    }
  }

  /** 虫が登れる小さな物を、建物と同じ形の記録にする(登り方は建物と共通) */
  _record(s) {
    const xs = s.poly.map((p) => p[0]);
    const zs = s.poly.map((p) => p[1]);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minZ = Math.min(...zs);
    const maxZ = Math.max(...zs);
    const item = { poly: s.poly, x: (minX + maxX) / 2, z: (minZ + maxZ) / 2, minX, maxX, minZ, maxZ, width: maxX - minX, depth: maxZ - minZ, base: s.base, roofY: s.roofY, height: s.roofY - s.base, name: s.kind, category: 'micro', state: 'pristine', isProp: true, micro: true };
    return this.world._scaleRecord(item);
  }

  _spin(dt) {
    const mesh = this.pools?.fan;
    if (!mesh || !this.fans?.length) return;
    const d = new THREE.Object3D();
    for (const { n, it } of this.fans) {
      it.rz = ((it.rz || 0) + it.spin * dt) % (Math.PI * 2);
      d.position.set(it.p[0], it.p[1], it.p[2]);
      d.scale.setScalar(it.s);
      d.rotation.set(0, it.ry, it.rz, 'YXZ');
      d.updateMatrix();
      mesh.setMatrixAt(n, d.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  /* ── 当たり(実寸で受ける) ── */
  _at(x, z) {
    return this.index.get(`${Math.floor(x / this.cell)},${Math.floor(z / this.cell)}`);
  }

  /** 溝の深さ(m)。溝の外は 0 */
  dig(x, z) {
    if (!this.level) return 0;
    const e = this._at(x, z);
    if (!e) return 0;
    for (const g of e.trenches) {
      const t = (x - g.ax) * g.dx + (z - g.az) * g.dz;
      if (t >= -0.001 && t <= g.len + 0.001 && Math.abs((x - g.ax) * -g.dz + (z - g.az) * g.dx) < g.half) return g.depth;
    }
    return 0;
  }

  /** 半径 r(m)の中の登れる物(ゲーム内の寸法の記録) */
  solids(x, z, r, out) {
    if (!this.level) return out;
    const c = this.cell;
    const seen = new Set();
    for (let i = Math.floor((x - r) / c); i <= Math.floor((x + r) / c); i++) {
      for (let j = Math.floor((z - r) / c); j <= Math.floor((z + r) / c); j++) {
        for (const s of this.index.get(`${i},${j}`)?.solids || []) {
          if (seen.has(s)) continue;
          seen.add(s);
          out.push(s);
        }
      }
    }
    return out;
  }

  /** 茎(草や雨どい)。world の木と同じ形(実寸) */
  stems(x, z) {
    return (this.level && this._at(x, z)?.stems) || [];
  }
}
