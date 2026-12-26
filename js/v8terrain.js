// V8: 「世界が続いている」ための地形レイヤー。
// 起伏(丘・谷・川)、田畑・森・集落・道路網、地図の外の山並みと水平線の遠景を、既存の配置を避けて足す。
import * as THREE from 'three';
import { JAPAN_REGIONS, JAPAN_LANDMARKS, WORLD_BOUNDS } from './constants.js';
import { COASTLINES, CITIES, RAILWAYS, MOUNTAIN_RANGES } from './japanGeo.js';

const CELL = 10;
const TILE_CELLS = 20;
const TILE = CELL * TILE_CELLS;
const NX = Math.round(WORLD_BOUNDS.width / CELL) + 1;
const NZ = Math.round(WORLD_BOUNDS.depth / CELL) + 1;

// 東京コアと北の大森林(V7)は作り込み済みなので地形を触らない
const CORE = { minX: -340, maxX: 330, minZ: -400, maxZ: 340 };
// 既存の地面レイヤー(関東・北森・西の田園・南の郊外・東の埠頭)
const BASE_RECTS = [[-440, 480, -420, 660], [-420, 340, -1170, -330], [-1120, -360, -290, 570], [-280, 300, 310, 730], [250, 670, -180, 500]];
// 水面(地形を盛らない) [x, z, 半径]
const WATERS = [[-1260, 140, 125], [845, -860, 105], [-1580, 740, 80]];
const RIVERS = [
  [[-1000, -1140], [-760, -900], [-520, -800], [-300, -560], [-330, -430]],
  [[-1100, -250], [-900, -60], [-820, 140], [-640, 250], [-450, 300], [-330, 320]],
  [[1150, -1600], [1000, -1520], [860, -1440], [640, -1300]],
  [[560, -1050], [520, -850], [380, -620], [330, -380], [380, -180]],
  [[-1500, 260], [-1650, 380], [-1780, 500]],
  [[-2100, 250], [-2300, 320], [-2420, 500]],
  [[-60, 420], [-200, 520], [-260, 700]]
];
const ROAD_HUBS = [[-330, 10], [330, 160], [0, -400], [0, 340]];

const BIOMES = {
  snow: { amp: 46, fields: [0xe8eef4, 0xd9e4ee, 0xf2f5f8, 0xbfd0c4], tree: 0x2f5a44, roof: 0x8a3b32 },
  cool_forest: { amp: 36, fields: [0x6f9c45, 0x8fb04c, 0x4f8038, 0xb9a85a, 0x7c6a44], tree: 0x2f6b30, roof: 0x3d4f66 },
  urban_temperate: { amp: 18, fields: [0x86a857, 0xa3b86a, 0x9a9f8e, 0xc2b069, 0x6f9450], tree: 0x3f7a35, roof: 0x55606e },
  alpine: { amp: 52, fields: [0x739950, 0x96ae58, 0x567f3d, 0xa99a63], tree: 0x2a5b36, roof: 0x6b3f34 },
  laurel: { amp: 32, fields: [0x78a648, 0xa6bc55, 0x548a3a, 0xc9b25c, 0x8a6f48], tree: 0x2f7236, roof: 0x3f4752 },
  volcanic: { amp: 42, fields: [0x748a45, 0x9a9455, 0x5d6b3c, 0x8a735a], tree: 0x37632f, roof: 0x7a3d2c },
  subtropical: { amp: 22, fields: [0x8fbf4f, 0xd8cc8c, 0x55a04a, 0xc9a866], tree: 0x2f8a46, roof: 0xb0452f }
};

const smooth = (t) => {
  const v = Math.max(0, Math.min(1, t));
  return v * v * (3 - 2 * v);
};
function hash(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function noise(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = smooth(x - ix);
  const fz = smooth(z - iz);
  const a = hash(ix, iz);
  const b = hash(ix + 1, iz);
  const c = hash(ix, iz + 1);
  const d = hash(ix + 1, iz + 1);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}

function inPolygon(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

function segDist(x, z, a, b) {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
}

const inCore = (x, z) => x > CORE.minX && x < CORE.maxX && z > CORE.minZ && z < CORE.maxZ;

const COAST_BOXES = COASTLINES.map((r) => {
  const xs = r.map((p) => p[0]);
  const zs = r.map((p) => p[1]);
  return { r, minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
});

/** 海岸線の内側でなくても陸にする場所(既存の建物・基準点・橋のたもと) */
const PADS = [
  ...JAPAN_LANDMARKS.filter((l) => l.type !== 'coral_reef' && l.type !== 'whirlpool').map((l) => [l.x, l.z, 75]),
  [760, -1550, 90], [-2910, 2135, 70], [600, -1095, 45], [565, -1255, 45], [-1930, 550, 40], [-1870, 755, 40],
  [-1550, 595, 40], [-1580, 770, 45], [-2390, 555, 40], [-2485, 655, 45],
  // 東京周辺の地盤(矩形)の縁を入り組んだ海岸にする
  ...BASE_RECTS.flatMap(([x0, x1, z0, z1]) => {
    const out = [];
    for (let x = x0; x <= x1; x += 45) out.push([x, z0, 38], [x, z1, 38]);
    for (let z = z0; z <= z1; z += 45) out.push([x0, z, 38], [x1, z, 38]);
    return out;
  })
];

function biomeOf(x, z) {
  let near = null;
  for (const r of JAPAN_REGIONS) {
    if (inPolygon(x, z, r.polygon)) return r.biome;
    const d = Math.hypot(x - r.center.x, z - r.center.z);
    if (!near || d < near.d) near = { d, biome: r.biome };
  }
  return near.biome;
}

/** グリッド1行(同じz)で使う海岸線の交点とパッドだけを前計算する */
let row = null;
function rowOf(z) {
  if (row?.z === z) return row;
  const coasts = [];
  for (const { r, minZ, maxZ } of COAST_BOXES) {
    if (z < minZ || z > maxZ) continue;
    const xs = [];
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [xi, zi] = r[i];
      const [xj, zj] = r[j];
      if (zi > z !== zj > z) xs.push(((xj - xi) * (z - zi)) / (zj - zi) + xi);
    }
    if (xs.length) coasts.push(xs);
  }
  const pads = PADS.filter(([, pz, r]) => Math.abs(z - pz) < r * 1.15);
  return (row = { z, coasts, pads });
}

/** 各点の陸地区分(null=海) */
function landKindAt(x, z) {
  let land = BASE_RECTS.some(([x0, x1, z0, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1);
  if (!land) {
    const { coasts, pads } = rowOf(z);
    // inPolygon と同じ判定: 右側の交点が奇数なら内側
    land = coasts.some((xs) => {
      let n = 0;
      for (const cx of xs) if (x < cx) n++;
      return n % 2 === 1;
    });
    // 半径は r*0.75〜r*1.15 で揺れる。ノイズは縁の帯に入った時だけ計算する(起動時間の大半を占めていた)
    let n = -1;
    land ||= pads.some(([px, pz, r]) => {
      const dx = x - px;
      const dz = z - pz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= r * r * 1.3225) return false;
      if (d2 < r * r * 0.5625) return true;
      if (n < 0) n = noise(x / 40, z / 40);
      return Math.sqrt(d2) < r * (0.75 + 0.4 * n);
    });
  }
  return land ? biomeOf(x, z) : null;
}

/** 0=距離0の種、ほかは最寄りの種までの距離(チャンファー2パス) */
function distanceField(seed) {
  const d = new Float32Array(NX * NZ);
  for (let i = 0; i < d.length; i++) d[i] = seed[i] ? 0 : 1e6;
  const D = CELL * 1.414;
  const relax = (i, j, v) => {
    if (d[j] + v < d[i]) d[i] = d[j] + v;
  };
  for (let z = 0; z < NZ; z++) {
    for (let x = 0; x < NX; x++) {
      const i = z * NX + x;
      if (x > 0) relax(i, i - 1, CELL);
      if (z > 0) {
        relax(i, i - NX, CELL);
        if (x > 0) relax(i, i - NX - 1, D);
        if (x < NX - 1) relax(i, i - NX + 1, D);
      }
    }
  }
  for (let z = NZ - 1; z >= 0; z--) {
    for (let x = NX - 1; x >= 0; x--) {
      const i = z * NX + x;
      if (x < NX - 1) relax(i, i + 1, CELL);
      if (z < NZ - 1) {
        relax(i, i + NX, CELL);
        if (x > 0) relax(i, i + NX - 1, D);
        if (x < NX - 1) relax(i, i + NX + 1, D);
      }
    }
  }
  return d;
}

/** 頂点色の三角形を溜めて1メッシュにする */
class Batch {
  constructor() {
    this.pos = [];
    this.col = [];
    this.nor = [];
    this.uv = [];
  }
  /** 窓テクスチャを貼る壁(横 w / 高さ h を1区画=4m×3.2mで繰り返す) */
  wall(a, b, c, d, color, w, h) {
    this.quad(a, b, c, d, color);
    const u = Math.max(1, Math.round(w / 4));
    const v = Math.max(1, Math.round(h / 3.2));
    this.uv.push(0, 0, u, 0, u, v, 0, 0, u, v, 0, v);
  }
  tri(a, b, c, color, n) {
    let nx;
    let ny;
    let nz;
    if (n) {
      [nx, ny, nz] = n;
    } else {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      nx = uy * vz - uz * vy;
      ny = uz * vx - ux * vz;
      nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l;
      ny /= l;
      nz /= l;
    }
    for (const p of [a, b, c]) {
      this.pos.push(p[0], p[1], p[2]);
      this.col.push(color.r, color.g, color.b);
      this.nor.push(nx, ny, nz);
    }
  }
  quad(a, b, c, d, color, n) {
    this.tri(a, b, c, color, n);
    this.tri(a, c, d, color, n);
  }
  /** 角柱/角錐。top=上面半径(0で尖る) */
  prism(x, y, z, r, top, h, sides, color, rot = 0) {
    for (let i = 0; i < sides; i++) {
      const a0 = rot + (i / sides) * Math.PI * 2;
      const a1 = rot + ((i + 1) / sides) * Math.PI * 2;
      const p0 = [x + Math.cos(a0) * r, y, z + Math.sin(a0) * r];
      const p1 = [x + Math.cos(a1) * r, y, z + Math.sin(a1) * r];
      const q0 = [x + Math.cos(a0) * top, y + h, z + Math.sin(a0) * top];
      const q1 = [x + Math.cos(a1) * top, y + h, z + Math.sin(a1) * top];
      this.tri(p0, q0, p1, color);
      if (top > 0) this.tri(p1, q0, q1, color);
    }
  }
  mesh(material, uvScale = 0) {
    if (!this.pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    if (this.uv.length) {
      g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    } else if (uvScale) {
      const uv = new Float32Array((this.pos.length / 3) * 2);
      for (let i = 0, j = 0; i < this.pos.length; i += 3, j += 2) {
        uv[j] = this.pos[i] / uvScale;
        uv[j + 1] = this.pos[i + 2] / uvScale;
      }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    }
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, material);
    m.matrixAutoUpdate = false;
    return m;
  }
}

const colorCache = new Map();
const col = (hex) => {
  let c = colorCache.get(hex);
  if (!c) colorCache.set(hex, (c = new THREE.Color(hex)));
  return c;
};

function detailTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const c = cv.getContext('2d');
  c.fillStyle = '#d8d8d8';
  c.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5200; i++) {
    const v = 150 + Math.floor(hash(i, 3) * 105);
    c.fillStyle = `rgb(${v},${v},${v})`;
    c.fillRect(hash(i, 1) * 256, hash(i, 2) * 256, 1 + hash(i, 4) * 3, 2 + hash(i, 5) * 6);
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** 道路用の舗装テクスチャ。虫の目線でも灰色の無地にならないよう、砂利とひび割れを描く */
function asphaltTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const c = cv.getContext('2d');
  c.fillStyle = '#c4c4c4';
  c.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    const v = 90 + Math.floor(hash(i, 13) * 165);
    c.fillStyle = `rgb(${v},${v},${v - 6})`;
    c.beginPath();
    c.arc(hash(i, 11) * 256, hash(i, 12) * 256, 0.8 + hash(i, 14) ** 3 * 5, 0, Math.PI * 2);
    c.fill();
  }
  c.strokeStyle = '#55555a';
  c.lineWidth = 1.5;
  for (let i = 0; i < 7; i++) {
    let x = 20 + hash(i, 21) * 216;
    let y = 20 + hash(i, 22) * 216;
    c.beginPath();
    c.moveTo(x, y);
    for (let j = 0; j < 5; j++) {
      x += (hash(i * 7 + j, 23) - 0.5) * 34;
      y += (hash(i * 7 + j, 24) - 0.5) * 34;
      c.lineTo(x, y);
    }
    c.stroke();
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function windowTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const c = cv.getContext('2d');
  c.fillStyle = '#f2f2ee';
  c.fillRect(0, 0, 64, 64);
  c.fillStyle = '#5d7f9e';
  c.fillRect(8, 14, 21, 32);
  c.fillRect(36, 14, 21, 32);
  c.fillStyle = '#a9c6da';
  c.fillRect(10, 16, 8, 12);
  c.fillRect(38, 16, 8, 12);
  c.fillStyle = '#c9c9c2';
  c.fillRect(0, 56, 64, 8);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function nameSign(text) {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 80;
  const c = cv.getContext('2d');
  c.fillStyle = '#1f5fae';
  c.fillRect(0, 0, 256, 80);
  c.strokeStyle = '#ffffff';
  c.lineWidth = 5;
  c.strokeRect(5, 5, 246, 70);
  c.fillStyle = '#ffffff';
  c.font = 'bold 40px sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(text, 128, 42, 232);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.8), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide }));
  return m;
}

export function installV8Terrain(world) {
  const H = new Float32Array(NX * NZ);
  const kinds = new Array(NX * NZ).fill(null);
  const worldX = (i) => WORLD_BOUNDS.minX + i * CELL;
  const worldZ = (k) => WORLD_BOUNDS.minZ + k * CELL;
  for (let k = 0; k < NZ; k++) {
    for (let i = 0; i < NX; i++) kinds[k * NX + i] = landKindAt(worldX(i), worldZ(k));
  }

  const heightAt = (x, z) => {
    const fx = (x - WORLD_BOUNDS.minX) / CELL;
    const fz = (z - WORLD_BOUNDS.minZ) / CELL;
    const i = Math.floor(fx);
    const k = Math.floor(fz);
    if (i < 0 || k < 0 || i >= NX - 1 || k >= NZ - 1) return 0;
    const u = fx - i;
    const v = fz - k;
    const a = H[k * NX + i];
    const b = H[k * NX + i + 1];
    const c = H[(k + 1) * NX + i];
    const d = H[(k + 1) * NX + i + 1];
    // メッシュと同じ三角形分割(a-c-b / b-c-d)
    return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
  };

  // ---- 平らに保つ場所 ----
  const blocked = new Uint8Array(NX * NZ);
  const blockRect = (x0, x1, z0, z1) => {
    const i0 = Math.max(0, Math.floor((x0 - WORLD_BOUNDS.minX) / CELL));
    const i1 = Math.min(NX - 1, Math.ceil((x1 - WORLD_BOUNDS.minX) / CELL));
    const k0 = Math.max(0, Math.floor((z0 - WORLD_BOUNDS.minZ) / CELL));
    const k1 = Math.min(NZ - 1, Math.ceil((z1 - WORLD_BOUNDS.minZ) / CELL));
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) blocked[k * NX + i] = 1;
  };
  const blockCircle = (x, z, r) => blockRect(x - r * 0.9, x + r * 0.9, z - r * 0.9, z + r * 0.9);
  blockRect(CORE.minX, CORE.maxX, CORE.minZ, CORE.maxZ);
  for (const list of [world.climbableBuildings, world.destructibleBuildings, world.destructibleProps]) {
    for (const b of list || []) if (b.minX !== undefined) blockRect(b.minX - 3, b.maxX + 3, b.minZ - 3, b.maxZ + 3);
  }
  for (const t of world.climbableTrees) blockCircle(t.x, t.z, t.trunkRadius + 5);
  for (const lm of JAPAN_LANDMARKS) blockCircle(lm.x, lm.z, lm.type === 'mountain' || lm.type === 'volcano' || lm.type === 'caldera' ? (lm.radius || 110) * 0.8 : 55);
  for (const p of world._skylineProxiesMeta || []) blockCircle(p.x, p.z, 30);
  for (const p of world.undergroundPortals || []) blockRect(p.minX - 14, p.maxX + 14, p.minZ - 14, p.maxZ + 14);
  for (const br of world.straitBridges || []) {
    for (let t = 0; t <= 1; t += 0.05) blockCircle(br.x1 + (br.x2 - br.x1) * t, br.z1 + (br.z2 - br.z1) * t, br.w + 14);
  }
  for (const [x, z, r] of WATERS) blockCircle(x, z, r);

  // ---- 川と道 ----
  const towns = CITIES.filter(([, x, z]) => !inCore(x, z)).map(([name, x, z, size]) => ({ name, x, z, size, r: 34 + size * 17 }));
  const marks = [...JAPAN_LANDMARKS.map((l) => [l.x, l.z]), ...towns.map((t) => [t.x, t.z])];
  const roads = [];
  const nodes = [...ROAD_HUBS];
  const rest = [...marks];
  while (rest.length) {
    // 近い順につなぐ(最小全域木)。海を大きく越える区間は道にしない
    let best = null;
    for (const r of rest) {
      for (const n of nodes) {
        const d = Math.hypot(r[0] - n[0], r[1] - n[1]);
        if (!best || d < best.d) best = { d, r, n };
      }
    }
    rest.splice(rest.indexOf(best.r), 1);
    nodes.push(best.r);
    const [a, b] = [best.n, best.r];
    const steps = Math.ceil(best.d / 24);
    const len = best.d || 1;
    const pts = [];
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const bend = Math.sin(t * Math.PI) * (noise(a[0] / 90 + t * 3, b[1] / 90) - 0.5) * Math.min(150, len * 0.3);
      pts.push([a[0] + (b[0] - a[0]) * t - ((b[1] - a[1]) / len) * bend, a[1] + (b[1] - a[1]) * t + ((b[0] - a[0]) / len) * bend]);
    }
    roads.push(pts);
  }
  // 隣り合う町どうしも道で結び、網の目にする
  for (const a of towns) {
    const near = towns.filter((b) => b !== a).map((b) => ({ b, d: Math.hypot(a.x - b.x, a.z - b.z) })).sort((p, q) => p.d - q.d).slice(0, 2);
    for (const { b, d } of near) {
      if (d > 330 || a.name > b.name) continue;
      const n = Math.ceil(d / 24);
      const pts = [];
      for (let s = 0; s <= n; s++) {
        const t = s / n;
        const bend = Math.sin(t * Math.PI) * (noise(a.x / 70, b.z / 70 + t * 2) - 0.5) * d * 0.25;
        pts.push([a.x + (b.x - a.x) * t - ((b.z - a.z) / d) * bend, a.z + (b.z - a.z) * t + ((b.x - a.x) / d) * bend]);
      }
      roads.push(pts);
    }
  }
  // 鉄道(実在の新幹線・在来線の駅順)
  const rails = RAILWAYS.map(([name, fast, stops]) => {
    const pts = [stops[0]];
    for (let s = 1; s < stops.length; s++) {
      const [ax, az] = stops[s - 1];
      const [bx, bz] = stops[s];
      const len = Math.hypot(bx - ax, bz - az) || 1;
      const n = Math.ceil(len / 20);
      for (let j = 1; j <= n; j++) {
        const t = j / n;
        const bend = Math.sin(t * Math.PI) * (fast ? 7 : 16);
        pts.push([ax + (bx - ax) * t - ((bz - az) / len) * bend, az + (bz - az) * t + ((bx - ax) / len) * bend]);
      }
    }
    return { name, fast, pts };
  });
  const nearLine = (lines, reach) => {
    const out = new Float32Array(NX * NZ).fill(1e6);
    for (const line of lines) {
      for (let s = 0; s + 1 < line.length; s++) {
        const a = line[s];
        const b = line[s + 1];
        const i0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - reach - WORLD_BOUNDS.minX) / CELL));
        const i1 = Math.min(NX - 1, Math.ceil((Math.max(a[0], b[0]) + reach - WORLD_BOUNDS.minX) / CELL));
        const k0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - reach - WORLD_BOUNDS.minZ) / CELL));
        const k1 = Math.min(NZ - 1, Math.ceil((Math.max(a[1], b[1]) + reach - WORLD_BOUNDS.minZ) / CELL));
        for (let k = k0; k <= k1; k++) {
          for (let i = i0; i <= i1; i++) {
            const d = segDist(worldX(i), worldZ(k), a, b);
            if (d < out[k * NX + i]) out[k * NX + i] = d;
          }
        }
      }
    }
    return out;
  };
  const riverD = nearLine(RIVERS, 90);
  const roadD = nearLine(roads, 60);
  const railD = nearLine(rails.map((r) => r.pts), 60);
  const rangeLift = new Float32Array(NX * NZ);
  for (const [, high, line] of MOUNTAIN_RANGES) {
    const d = nearLine([line], 110);
    for (let i = 0; i < d.length; i++) {
      if (d[i] < 110) rangeLift[i] = Math.max(rangeLift[i], high * (1 - d[i] / 110) ** 1.3);
    }
  }

  // ---- 集落: 陸地のどこを歩いても里がある間隔で置く ----
  const villages = [];
  const HAMLET = 68;
  for (let gz = WORLD_BOUNDS.minZ + 50; gz < WORLD_BOUNDS.maxZ - 50; gz += HAMLET) {
    for (let gx = WORLD_BOUNDS.minX + 50; gx < WORLD_BOUNDS.maxX - 50; gx += HAMLET) {
      const x = gx + (hash(gx, gz) - 0.5) * HAMLET * 0.6;
      const z = gz + (hash(gz, gx) - 0.5) * HAMLET * 0.6;
      const idx = Math.round((z - WORLD_BOUNDS.minZ) / CELL) * NX + Math.round((x - WORLD_BOUNDS.minX) / CELL);
      if (!kinds[idx] || blocked[idx] || riverD[idx] < 40 || railD[idx] < 22 || inCore(x, z)) continue;
      if (rangeLift[idx] > 24 || towns.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + 24)) continue;
      villages.push({ x, z, biome: kinds[idx] });
    }
  }

  // ---- 高さ ----
  const sea = new Uint8Array(NX * NZ);
  for (let i = 0; i < sea.length; i++) sea[i] = kinds[i] ? 0 : 1;
  const flatSeed = blocked.slice();
  for (const v of villages) {
    for (let dz = -40; dz <= 40; dz += CELL) {
      for (let dx = -40; dx <= 40; dx += CELL) {
        if (Math.hypot(dx, dz) > 44) continue;
        const i = Math.round((v.x + dx - WORLD_BOUNDS.minX) / CELL);
        const k = Math.round((v.z + dz - WORLD_BOUNDS.minZ) / CELL);
        if (i >= 0 && k >= 0 && i < NX && k < NZ) flatSeed[k * NX + i] = 1;
      }
    }
  }
  for (const t of towns) {
    for (let dz = -t.r; dz <= t.r; dz += CELL) {
      for (let dx = -t.r; dx <= t.r; dx += CELL) {
        if (Math.hypot(dx, dz) > t.r) continue;
        const i = Math.round((t.x + dx - WORLD_BOUNDS.minX) / CELL);
        const k = Math.round((t.z + dz - WORLD_BOUNDS.minZ) / CELL);
        if (i >= 0 && k >= 0 && i < NX && k < NZ) flatSeed[k * NX + i] = 1;
      }
    }
  }
  const coastDist = distanceField(sea);
  const flatDist = distanceField(flatSeed);
  for (let k = 0; k < NZ; k++) {
    for (let i = 0; i < NX; i++) {
      const idx = k * NX + i;
      if (!kinds[idx]) continue;
      const x = worldX(i);
      const z = worldZ(k);
      const amp = BIOMES[kinds[idx]].amp;
      const broad = noise(x / 260, z / 260);
      const ridge = 1 - Math.abs(noise(x / 150 + 40, z / 150 + 40) * 2 - 1);
      const h = 3 + amp * (broad * broad * 0.6 + ridge * ridge * 0.35 * broad) + noise(x / 55, z / 55) * 3.5
        + rangeLift[idx] * (0.55 + ridge * 0.75);
      const ramp = smooth((flatDist[idx] - 6) / 75) * smooth((coastDist[idx] - 4) / 50) * smooth((riverD[idx] - 9) / 65);
      H[idx] = h * ramp * (roadD[idx] < 45 ? 0.55 + 0.45 * smooth(roadD[idx] / 45) : 1) * smooth((railD[idx] - 5) / 40);
    }
  }

  // ---- メッシュ ----
  const group = new THREE.Group();
  group.name = 'v8_terrain';
  world.rootGroup.add(group);
  const groundMat = new THREE.MeshLambertMaterial({ map: detailTexture(), vertexColors: true });
  const sceneryMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const roadMat = new THREE.MeshLambertMaterial({ map: asphaltTexture(), vertexColors: true });
  const tiles = new Map();
  const tileAt = (x, z) => {
    const tx = Math.floor((x - WORLD_BOUNDS.minX) / TILE);
    const tz = Math.floor((z - WORLD_BOUNDS.minZ) / TILE);
    const key = `${tx}_${tz}`;
    let t = tiles.get(key);
    if (!t) {
      t = { cx: WORLD_BOUNDS.minX + (tx + 0.5) * TILE, cz: WORLD_BOUNDS.minZ + (tz + 0.5) * TILE, ground: new Batch(), road: new Batch(), scenery: new Batch(), urban: new Batch() };
      tiles.set(key, t);
    }
    return t;
  };

  const rock = col(0x8d8a80);
  const snow = col(0xf4f7fb);
  const sand = col(0xd9cb9a);
  const water = col(0x3f9fc4);
  const ridgeLine = col(0x8a7650);
  const roadColor = col(0x7d7f82);
  const paddy = col(0x79a9a0);
  const tint = new THREE.Color();
  const greenhouse = col(0xdfeef0);
  const normalAt = (i, k) => {
    const l = H[k * NX + Math.max(0, i - 1)];
    const r = H[k * NX + Math.min(NX - 1, i + 1)];
    const u = H[Math.max(0, k - 1) * NX + i];
    const d = H[Math.min(NZ - 1, k + 1) * NX + i];
    const len = Math.hypot(l - r, CELL * 2, u - d);
    return [(l - r) / len, (CELL * 2) / len, (u - d) / len];
  };

  for (let k = 0; k < NZ - 1; k++) {
    for (let i = 0; i < NX - 1; i++) {
      const idx = k * NX + i;
      const kind = kinds[idx] || kinds[idx + 1] || kinds[idx + NX] || kinds[idx + NX + 1];
      if (!kind) continue;
      const x = worldX(i);
      const z = worldZ(k);
      const mx = x + CELL / 2;
      const mz = z + CELL / 2;
      if (inCore(mx, mz)) continue;
      const biome = BIOMES[kind];
      const t = tileAt(mx, mz);
      const ys = [idx, idx + 1, idx + NX + 1, idx + NX].map((j) => (kinds[j] ? H[j] - 0.008 : -0.6));
      const mid = (ys[0] + ys[1] + ys[2] + ys[3]) / 4;
      const slope = (Math.max(...ys) - Math.min(...ys)) / CELL;
      // 田畑のパッチワーク(区画をノイズで歪める)
      const fx = Math.floor((mx + noise(mx / 90, mz / 90) * 45) / 40);
      const fz = Math.floor((mz + noise(mz / 90, mx / 90) * 45) / 30);
      let color = col(biome.fields[Math.floor(hash(fx, fz) * biome.fields.length)]);
      if (coastDist[idx] < 16) color = sand;
      else if (slope > 0.55) color = rock;
      else if (mid > 30 && (kind === 'snow' || kind === 'alpine')) color = snow;
      else if (mid > 16) color = col(biome.fields[2]);
      else if (kind !== 'snow' && hash(fz, fx) < 0.12) color = paddy;
      tint.copy(color).multiplyScalar(0.92 + hash(i, k) * 0.12 + Math.min(0.12, mid * 0.004));
      const a = [x, ys[0], z];
      const b = [x + CELL, ys[1], z];
      const c = [x + CELL, ys[2], z + CELL];
      const d = [x, ys[3], z + CELL];
      const g = t.ground;
      const na = normalAt(i, k);
      g.tri(a, d, b, tint, na);
      g.tri(b, d, c, tint, na);

      // ---- 風景(飾り) ----
      if (!kinds[idx] || flatDist[idx] < 12 || riverD[idx] < 16 || roadD[idx] < 12 || railD[idx] < 12 || coastDist[idx] < 16) continue;
      const forest = noise(mx / 130 + 9, mz / 130 + 9);
      const r = hash(i * 3 + 1, k * 5 + 2);
      if ((forest > 0.55 && r < 0.62) || (rangeLift[idx] > 9 && r < 0.6) || r < 0.04) {
        const tx = mx + (hash(k, i) - 0.5) * 7;
        const tz = mz + (hash(k + 7, i) - 0.5) * 7;
        const y = heightAt(tx, tz) - 0.3;
        const s = 0.7 + hash(i, k + 11) * 0.8;
        const green = tint.clone().setHex(biome.tree).multiplyScalar(0.85 + hash(i + 3, k) * 0.35);
        t.scenery.prism(tx, y, tz, 0.55 * s, 0.4 * s, 2.6 * s, 4, col(0x6b4a2e));
        if (kind === 'snow' || kind === 'alpine' || r > 0.3) {
          t.scenery.prism(tx, y + 1.8 * s, tz, 3.4 * s, 0, 5.4 * s, 6, green, r * 9);
          t.scenery.prism(tx, y + 4.6 * s, tz, 2.4 * s, 0, 4.2 * s, 6, green, r * 9);
        } else {
          t.scenery.prism(tx, y + 2.2 * s, tz, 1.8 * s, 3.4 * s, 2.2 * s, 6, green, r * 9);
          t.scenery.prism(tx, y + 4.4 * s, tz, 3.4 * s, 0, 3 * s, 6, green, r * 9);
        }
      } else if (slope < 0.12 && mid < 16 && r > 0.86) {
        // 畦道
        t.scenery.quad([x, ys[0] + 0.25, z], [x, ys[0] + 0.25, z + 1.1], [x + CELL, ys[1] + 0.25, z + 1.1], [x + CELL, ys[1] + 0.25, z], ridgeLine, [0, 1, 0]);
      } else if (slope < 0.1 && r > 0.835 && r < 0.855) {
        // ビニールハウス
        const gx = mx - 3.5;
        for (let n = 0; n < 2; n++) {
          const gz = mz - 3 + n * 3.6;
          t.scenery.quad([gx, mid, gz], [gx + 7, mid, gz], [gx + 7, mid + 1.9, gz + 1.3], [gx, mid + 1.9, gz + 1.3], greenhouse);
          t.scenery.quad([gx, mid + 1.9, gz + 1.3], [gx + 7, mid + 1.9, gz + 1.3], [gx + 7, mid, gz + 2.6], [gx, mid, gz + 2.6], greenhouse);
        }
      } else if (r > 0.82 && r < 0.828) {
        t.scenery.prism(mx, mid - 0.4, mz, 2.6, 1.2, 1.8 + r, 5, rock, r * 40);
      }
    }
  }

  // 道と川のリボン
  const ribbon = (lines, width, color, lift, skip, layer = 'scenery') => {
    for (const line of lines) {
      for (let s = 0; s + 1 < line.length; s++) {
        const [ax, az] = line[s];
        const [bx, bz] = line[s + 1];
        const len = Math.hypot(bx - ax, bz - az);
        const n = Math.max(1, Math.ceil(len / 5));
        const ox = (-(bz - az) / len) * width * 0.5;
        const oz = ((bx - ax) / len) * width * 0.5;
        for (let j = 0; j < n; j++) {
          const x0 = ax + ((bx - ax) * j) / n;
          const z0 = az + ((bz - az) * j) / n;
          const x1 = ax + ((bx - ax) * (j + 1)) / n;
          const z1 = az + ((bz - az) * (j + 1)) / n;
          if (skip(x0, z0)) continue;
          const p = (x, z) => [x, heightAt(x, z) + lift, z];
          tileAt(x0, z0)[layer].quad(p(x0 + ox, z0 + oz), p(x1 + ox, z1 + oz), p(x1 - ox, z1 - oz), p(x0 - ox, z0 - oz), color, [0, 1, 0]);
        }
      }
    }
  };
  const landAt = (x, z) => {
    const i = Math.round((x - WORLD_BOUNDS.minX) / CELL);
    const k = Math.round((z - WORLD_BOUNDS.minZ) / CELL);
    return Boolean(kinds[k * NX + i]);
  };
  ribbon(RIVERS, 17, water, 0.06, (x, z) => !landAt(x, z) || inCore(x, z));
  ribbon(roads, 7, roadColor, 0.3, (x, z) => !landAt(x, z) || inCore(x, z), 'road');

  // 道の中央線と路肩の縁石・ガードレール支柱(虫の目線で無地の面にしない)
  const paint = col(0xf3efdc);
  const curb = col(0xbfc2bd);
  for (const line of roads) {
    for (let s = 0; s + 1 < line.length; s++) {
      const [ax, az] = line[s];
      const [bx, bz] = line[s + 1];
      const len = Math.hypot(bx - ax, bz - az) || 1;
      const nx = -(bz - az) / len;
      const nz = (bx - ax) / len;
      for (let u = 0; u < len; u += 6) {
        const x = ax + ((bx - ax) * u) / len;
        const z = az + ((bz - az) * u) / len;
        if (!landAt(x, z) || inCore(x, z)) continue;
        const t = tileAt(x, z).scenery;
        const ex = ((bx - ax) / len) * 3;
        const ez = ((bz - az) / len) * 3;
        const y = heightAt(x, z) + 0.36;
        const y2 = heightAt(x + ex, z + ez) + 0.36;
        t.quad([x + nx * 0.18, y, z + nz * 0.18], [x + ex + nx * 0.18, y2, z + ez + nz * 0.18], [x + ex - nx * 0.18, y2, z + ez - nz * 0.18], [x - nx * 0.18, y, z - nz * 0.18], paint, [0, 1, 0]);
        for (const side of [3.8, -3.8]) t.prism(x + nx * side, y - 0.3, z + nz * side, 0.28, 0.24, 0.75, 4, curb, 0.78);
      }
    }
  }

  // 線路: 道床・枕木・レール2本。海の上は橋脚で渡る
  const ballast = col(0x8f877a);
  const sleeper = col(0x4a3a2c);
  const steel = col(0xd9dde2);
  const pier = col(0xc2c5c4);
  const railY = (x, z) => (landAt(x, z) ? heightAt(x, z) : 1.6);
  for (const line of rails) {
    let run = 0;
    for (let s = 0; s + 1 < line.pts.length; s++) {
      const [ax, az] = line.pts[s];
      const [bx, bz] = line.pts[s + 1];
      const len = Math.hypot(bx - ax, bz - az) || 1;
      const n = Math.max(1, Math.ceil(len / 5));
      const nx = -(bz - az) / len;
      const nz = (bx - ax) / len;
      for (let j = 0; j < n; j++) {
        const at = (u, off, lift) => {
          const x = ax + (bx - ax) * u + nx * off;
          const z = az + (bz - az) * u + nz * off;
          return [x, railY(x, z) + lift, z];
        };
        const u0 = j / n;
        const u1 = (j + 1) / n;
        const [mx, , mz] = at(u0, 0, 0);
        if (inCore(mx, mz)) continue;
        const t = tileAt(mx, mz).scenery;
        const strip = (o0, o1, lift, color) => t.quad(at(u0, o0, lift), at(u1, o0, lift), at(u1, o1, lift), at(u0, o1, lift), color, [0, 1, 0]);
        tileAt(mx, mz).road.quad(at(u0, -3, 0.42), at(u1, -3, 0.42), at(u1, 3, 0.42), at(u0, 3, 0.42), ballast, [0, 1, 0]);
        for (const k of [0.15, 0.65]) {
          const w = u0 + (u1 - u0) * k;
          const v = u0 + (u1 - u0) * (k + 0.16);
          t.quad(at(w, 1.9, 0.5), at(v, 1.9, 0.5), at(v, -1.9, 0.5), at(w, -1.9, 0.5), sleeper, [0, 1, 0]);
        }
        strip(1.25, 0.95, 0.62, steel);
        strip(-0.95, -1.25, 0.62, steel);
        run += len / n;
        if (run > 24) {
          run = 0;
          if (!landAt(mx, mz)) t.prism(mx, -1, mz, 2.2, 1.8, 2.9, 6, pier);
          else {
            // 架線柱
            const [px, py, pz] = at(u0, 4.4, 0);
            t.prism(px, py, pz, 0.22, 0.18, 7.5, 4, pier);
            t.quad([px, py + 7.2, pz], [px - nx * 5, py + 7.2, pz - nz * 5], [px - nx * 5, py + 7.45, pz - nz * 5], [px, py + 7.45, pz], sleeper);
          }
        }
      }
    }
  }

  // 都市: 碁盤の目の道路と、中心ほど高いビル。駅前に市名の看板
  const asphalt = col(0x6d7278);
  const lane = col(0xe8e4d0);
  const facades = [0xffffff, 0xe6dccb, 0xc9d6e3, 0xd8bfa8, 0xbfc7c4, 0xf1e6c8];
  const roofs = col(0x8b9096);
  const signs = [];
  let buildings = 0;
  const BLOCK = 15;
  for (const town of towns) {
    const span = Math.ceil(town.r / BLOCK);
    for (let gz = -span; gz <= span; gz++) {
      for (let gx = -span; gx <= span; gx++) {
        const x = town.x + gx * BLOCK;
        const z = town.z + gz * BLOCK;
        const dist = Math.hypot(x - town.x, z - town.z);
        if (dist > town.r) continue;
        const idx = Math.round((z - WORLD_BOUNDS.minZ) / CELL) * NX + Math.round((x - WORLD_BOUNDS.minX) / CELL);
        if (!kinds[idx] || inCore(x, z)) continue;
        const t = tileAt(x, z);
        const y = heightAt(x, z) + 0.16;
        const h2 = BLOCK / 2;
        t.scenery.quad([x - h2, y, z - h2], [x - h2, y, z + h2], [x + h2, y, z + h2], [x + h2, y, z - h2], asphalt, [0, 1, 0]);
        for (const off of [-3.5, 0.8]) {
          t.scenery.quad([x + off, y + 0.04, z - h2 - 0.2], [x + off, y + 0.04, z - h2 + 0.2], [x + off + 3, y + 0.04, z - h2 + 0.2], [x + off + 3, y + 0.04, z - h2 - 0.2], lane, [0, 1, 0]);
        }
        if (blocked[idx] || riverD[idx] < 18 || railD[idx] < 11 || hash(x, z + 3) < 0.14) continue;
        const core = 1 - dist / town.r;
        const tall = 4 + hash(z, x) * 3 + core * core * town.size * town.size * 1.5 * (0.35 + hash(x + 1, z));
        const w = 6.5 + hash(x, z) * 3.5;
        const d = 6.5 + hash(z, x + 9) * 3.5;
        const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2;
        const u = t.urban;
        const wc = col(facades[Math.floor(hash(x + 5, z) * facades.length)]);
        u.wall([x0, 0, z1], [x1, 0, z1], [x1, tall, z1], [x0, tall, z1], wc, w, tall);
        u.wall([x1, 0, z0], [x0, 0, z0], [x0, tall, z0], [x1, tall, z0], wc, w, tall);
        u.wall([x1, 0, z1], [x1, 0, z0], [x1, tall, z0], [x1, tall, z1], wc, d, tall);
        u.wall([x0, 0, z0], [x0, 0, z1], [x0, tall, z1], [x0, tall, z0], wc, d, tall);
        t.scenery.quad([x0, tall, z1], [x1, tall, z1], [x1, tall, z0], [x0, tall, z0], roofs, [0, 1, 0]);
        if (tall > 14) t.scenery.prism(x + w * 0.2, tall, z - d * 0.2, 1.5, 1.5, 1.6, 4, asphalt, 0.78);
        world.registerClimbableBuilding(null, x, z, w, d, tall, `${town.name}のビル`);
        buildings++;
      }
    }
    const sign = nameSign(town.name);
    sign.position.set(town.x + BLOCK / 2, heightAt(town.x, town.z) + 7.5, town.z + BLOCK / 2);
    signs.push(sign);
  }

  // 海沿いの町には港(防波堤と漁船)
  const hull = col(0xf1f3f5);
  const stripe = col(0xc0392b);
  const concrete = col(0xb9bdbb);
  for (const town of towns) {
    let best = null;
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 16) {
      for (let r = town.r * 0.6; r < town.r + 110; r += 8) {
        const x = town.x + Math.cos(a) * r;
        const z = town.z + Math.sin(a) * r;
        if (landAt(x, z)) continue;
        if (!best || r < best.r) best = { r, a, x, z };
        break;
      }
    }
    if (!best) continue;
    const dx = Math.cos(best.a), dz = Math.sin(best.a);
    const t = tileAt(best.x, best.z).scenery;
    for (let n = 0; n < 7; n++) t.prism(best.x + dx * n * 5 - dz * 14, -0.6, best.z + dz * n * 5 + dx * 14, 3, 2.4, 2, 4, concrete, 0.78);
    for (let n = 0; n < 4; n++) {
      const bx = best.x + dx * (8 + n * 7) + dz * (n % 2) * 6;
      const bz = best.z + dz * (8 + n * 7) - dx * (n % 2) * 6;
      if (landAt(bx, bz)) continue;
      t.prism(bx, -0.3, bz, 2.2, 2.8, 1.3, 6, n % 2 ? hull : stripe, best.a);
      t.prism(bx, 1, bz, 1, 0.8, 1.3, 4, hull, 0.78);
    }
  }

  // 集落の家(平らな土地に建ち、壁は登れる)
  const walls = [0xe9e2d0, 0xc9b79a, 0xd8d8d2, 0xb98f6a];
  let houses = 0;
  for (const v of villages) {
    const t = tileAt(v.x, v.z);
    const roof = col(BIOMES[v.biome].roof);
    for (let n = 0; n < 9; n++) {
      const x = v.x + ((n % 3) - 1) * 16 + (hash(v.x + n, v.z) - 0.5) * 7;
      const z = v.z + (Math.floor(n / 3) - 1) * 16 + (hash(v.z, v.x + n) - 0.5) * 7;
      const i = Math.round((x - WORLD_BOUNDS.minX) / CELL);
      const k = Math.round((z - WORLD_BOUNDS.minZ) / CELL);
      const idx = k * NX + i;
      if (!kinds[idx] || blocked[idx] || roadD[idx] < 9 || riverD[idx] < 16 || hash(n, v.x) < 0.2) continue;
      const w = 6 + hash(n, v.z) * 4;
      const d = 5 + hash(v.z, n) * 3;
      const hh = 3.6 + hash(n + 2, v.x) * 2.6;
      const b = t.scenery;
      const wall = col(walls[Math.floor(hash(x, z) * walls.length)]);
      const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2;
      b.quad([x0, 0, z1], [x1, 0, z1], [x1, hh, z1], [x0, hh, z1], wall);
      b.quad([x1, 0, z0], [x0, 0, z0], [x0, hh, z0], [x1, hh, z0], wall);
      b.quad([x1, 0, z1], [x1, 0, z0], [x1, hh, z0], [x1, hh, z1], wall);
      b.quad([x0, 0, z0], [x0, 0, z1], [x0, hh, z1], [x0, hh, z0], wall);
      const top = hh + 2.4;
      b.quad([x0 - 0.6, hh, z1 + 0.6], [x1 + 0.6, hh, z1 + 0.6], [x1, top, z], [x0, top, z], roof);
      b.quad([x1 + 0.6, hh, z0 - 0.6], [x0 - 0.6, hh, z0 - 0.6], [x0, top, z], [x1, top, z], roof);
      b.tri([x1, hh, z1], [x1, hh, z0], [x1, top, z], wall);
      b.tri([x0, hh, z0], [x0, hh, z1], [x0, top, z], wall);
      for (const wx of [x - w * 0.25, x + w * 0.25]) {
        b.quad([wx - 0.7, 1.4, z1 + 0.05], [wx + 0.7, 1.4, z1 + 0.05], [wx + 0.7, 2.7, z1 + 0.05], [wx - 0.7, 2.7, z1 + 0.05], col(0x4d6e8c));
      }
      world.registerClimbableBuilding(null, x, z, w, d, hh, '集落の家');
      houses++;
    }
  }

  const urbanMat = new THREE.MeshLambertMaterial({ map: windowTexture(), vertexColors: true, side: THREE.DoubleSide, emissive: 0x1a1d22 });
  for (const s of signs) group.add(s);

  // 列車: 路線ごとに1編成が往復する
  const trainGeo = new THREE.BoxGeometry(3, 3, 11);
  const stripeGeo = new THREE.BoxGeometry(3.08, 0.6, 11.05);
  const bodyMats = [new THREE.MeshLambertMaterial({ color: 0x4f8a55 }), new THREE.MeshLambertMaterial({ color: 0xf4f6f8, emissive: 0x20252a })];
  const bandMats = [new THREE.MeshLambertMaterial({ color: 0xf2c94c }), new THREE.MeshLambertMaterial({ color: 0x1f5fae })];
  const trains = rails.map((line, li) => {
    const lengths = [0];
    for (let s = 1; s < line.pts.length; s++) lengths.push(lengths[s - 1] + Math.hypot(line.pts[s][0] - line.pts[s - 1][0], line.pts[s][1] - line.pts[s - 1][1]));
    const cars = Array.from({ length: line.fast ? 6 : 3 }, () => {
      const car = new THREE.Mesh(trainGeo, bodyMats[line.fast]);
      const band = new THREE.Mesh(stripeGeo, bandMats[line.fast]);
      car.add(band);
      car.visible = false;
      group.add(car);
      return car;
    });
    return { line, lengths, cars, speed: line.fast ? 46 : 20, phase: hash(li, 5) };
  });
  const moveTrains = (playerPos, reach) => {
    const now = performance.now() / 1000;
    for (const t of trains) {
      const total = t.lengths[t.lengths.length - 1];
      let head = (now * t.speed + t.phase * total * 2) % (total * 2);
      const dir = head > total ? -1 : 1;
      if (dir < 0) head = total * 2 - head;
      t.cars.forEach((car, n) => {
        const at = Math.max(0, Math.min(total, head - dir * n * 11.6));
        let s = 1;
        while (s < t.lengths.length - 1 && t.lengths[s] < at) s++;
        const [ax, az] = t.line.pts[s - 1];
        const [bx, bz] = t.line.pts[s];
        const u = (at - t.lengths[s - 1]) / (t.lengths[s] - t.lengths[s - 1] || 1);
        const x = ax + (bx - ax) * u;
        const z = az + (bz - az) * u;
        car.visible = !inCore(x, z) && Math.hypot(x - playerPos.x, z - playerPos.z) < reach;
        if (!car.visible) return;
        car.position.set(x, railY(x, z) + 2.2, z);
        car.rotation.y = Math.atan2(bx - ax, bz - az);
      });
    }
  };

  const tileList = [];
  for (const t of tiles.values()) {
    const urban = t.urban.mesh(urbanMat);
    if (urban) group.add(urban);
    const ground = t.ground.mesh(groundMat, 6);
    const scenery = t.scenery.mesh(sceneryMat);
    if (ground) {
      ground.receiveShadow = true;
      group.add(ground);
    }
    if (scenery) group.add(scenery);
    const road = t.road.mesh(roadMat, 1.6);
    if (road) {
      road.receiveShadow = true;
      group.add(road);
    }
    tileList.push({ cx: t.cx, cz: t.cz, ground, road, scenery, urban });
  }

  // ---- 地図の外を山で閉じる ----
  const border = new Batch();
  const M = 700;
  const corners = [
    [WORLD_BOUNDS.minX - M, WORLD_BOUNDS.minZ - M], [WORLD_BOUNDS.maxX + M, WORLD_BOUNDS.minZ - M],
    [WORLD_BOUNDS.maxX + M, WORLD_BOUNDS.maxZ + M], [WORLD_BOUNDS.minX - M, WORLD_BOUNDS.maxZ + M]
  ];
  for (let e = 0; e < 4; e++) {
    const a = corners[e];
    const b = corners[(e + 1) % 4];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let s = 0; s < len; s += 130) {
      const t = s / len;
      const x = a[0] + (b[0] - a[0]) * t + (hash(s, e) - 0.5) * 120;
      const z = a[1] + (b[1] - a[1]) * t + (hash(e, s) - 0.5) * 120;
      const h = 60 + hash(s + 1, e) * 150;
      const r = 150 + hash(s + 2, e) * 140;
      border.prism(x, -2, z, r, r * 0.6, h * 0.45, 11, col(0x6f9a68), s);
      border.prism(x, h * 0.45 - 2, z, r * 0.6, r * 0.25, h * 0.35, 11, col(0x7fa57c), s);
      border.prism(x, h * 0.8 - 2, z, r * 0.25, 0, h * 0.2, 11, col(h > 160 ? 0xeef3f6 : 0x94b394), s);
    }
  }
  const borderMesh = border.mesh(sceneryMat);
  group.add(borderMesh);

  // ---- 水平線の山並み(カメラに追従し、常に目線の少し上に稜線が出る) ----
  const layers = [
    { r: 2300, rise: 0.085, mix: 0.62, seed: 3 },
    { r: 2200, rise: 0.052, mix: 0.4, seed: 17 },
    { r: 2100, rise: 0.028, mix: 0.2, seed: 29 }
  ];
  const mountainBase = col(0x2f5566);
  layers.forEach((layer, li) => {
    const N = 180;
    const pos = [];
    const shade = [];
    for (let s = 0; s <= N; s++) {
      const a = (s / N) * Math.PI * 2;
      const u = Math.cos(a) * 7 + layer.seed;
      const v = Math.sin(a) * 7 + layer.seed;
      const top = layer.r * layer.rise * (0.25 + noise(u, v) * 0.9 + noise(u * 3, v * 3) * 0.3);
      const x = Math.cos(a) * layer.r;
      const z = Math.sin(a) * layer.r;
      pos.push(x, -layer.r * 0.5, z, x, 0, z, x, top, z);
      shade.push(0, 0, 1);
    }
    const index = [];
    for (let s = 0; s < N; s++) {
      const p = s * 3;
      const q = p + 3;
      index.push(p, q, p + 1, q, q + 1, p + 1, p + 1, q + 1, p + 2, q + 1, q + 2, p + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3));
    g.setIndex(index);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
    m.name = 'v8_horizon';
    m.frustumCulled = false;
    m.renderOrder = -9 + li * 0.1;
    let painted = -1;
    m.onBeforeRender = (renderer, scene, camera) => {
      m.matrixWorld.makeTranslation(camera.position.x, camera.position.y, camera.position.z);
      const fog = scene.fog?.color;
      if (!fog || fog.getHex() === painted) return;
      painted = fog.getHex();
      const night = fog.r + fog.g + fog.b < 0.4;
      const crest = fog.clone().lerp(mountainBase, night ? layer.mix * 0.5 : layer.mix);
      const attr = g.attributes.color;
      for (let j = 0; j < attr.count; j++) {
        const c = shade[j] ? crest : fog;
        attr.setXYZ(j, c.r, c.g, c.b);
      }
      attr.needsUpdate = true;
    };
    world.rootGroup.add(m);
  });
  if (world.skyDome) {
    world.skyDome.frustumCulled = false;
    world.skyDome.onBeforeRender = (renderer, scene, camera) => world.skyDome.matrixWorld.makeTranslation(camera.position.x, 0, camera.position.z);
  }

  // ---- 足元の草と小石: 主人公のまわりだけに敷き直す(虫の目線でも地面が平らに見えない) ----
  const blade = new Batch();
  const white = new THREE.Color(1, 1, 1);
  const dim = new THREE.Color(0.55, 0.55, 0.55);
  for (let n = 0; n < 5; n++) {
    const a = n * 1.26;
    const ox = Math.cos(a) * 0.22;
    const oz = Math.sin(a) * 0.22;
    const lean = 0.25 + hash(n, 9) * 0.3;
    blade.tri([ox - oz * 0.3, 0, oz + ox * 0.3], [ox + oz * 0.3, 0, oz - ox * 0.3], [ox * (1 + lean * 4), 0.7 + hash(n, 4) * 0.5, oz * (1 + lean * 4)], n % 2 ? white : dim, [0, 1, 0]);
  }
  const pebble = new Batch();
  pebble.prism(0, -0.05, 0, 0.5, 0.3, 0.32, 6, white);
  pebble.prism(0, 0.27, 0, 0.3, 0, 0.14, 6, white);
  // 草の裏面が黒くつぶれないように少し自己発光させる
  const scatterMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: 0x24361a });
  const scatter = [
    { geo: blade.mesh(sceneryMat).geometry, count: 900, cell: 1.5, size: 0.75, colors: [0x6fae45, 0x8dbb4f, 0x549038, 0xb6b65c] },
    { geo: pebble.mesh(sceneryMat).geometry, count: 220, cell: 3.1, size: 0.55, colors: [0x9b968a, 0x857d6c, 0xb3a994, 0x7a5c3c] }
  ].map((cfg) => {
    const inst = new THREE.InstancedMesh(cfg.geo, scatterMat, cfg.count);
    inst.frustumCulled = false;
    inst.count = 0;
    group.add(inst);
    return { ...cfg, inst, key: '' };
  });
  const dummy = new THREE.Object3D();
  const paved = [];
  const pave = (x0, x1, z0, z1) => {
    paved.push([x0, x1, z0, z1]);
    for (const s of scatter) s.key = '';
  };
  const onPave = (x, z) => paved.some((r) => x > r[0] && x < r[1] && z > r[2] && z < r[3]);
  const layScatter = (s, px, pz, scale) => {
    const k = Math.min(9, Math.max(1, scale)); // 体に合わせて敷く範囲を広げる
    const cell = s.cell * Math.sqrt(k);
    const side = Math.floor(Math.sqrt(s.count));
    const cx = Math.floor(px / cell);
    const cz = Math.floor(pz / cell);
    const key = `${cx}_${cz}_${cell.toFixed(2)}`;
    if (key === s.key) return;
    s.key = key;
    let n = 0;
    for (let dz = 0; dz < side; dz++) {
      for (let dx = 0; dx < side; dx++) {
        const gx = cx + dx - (side >> 1);
        const gz = cz + dz - (side >> 1);
        const x = (gx + hash(gx, gz)) * cell;
        const z = (gz + hash(gz, gx + 5)) * cell;
        const i = Math.round((x - WORLD_BOUNDS.minX) / CELL);
        const m = Math.round((z - WORLD_BOUNDS.minZ) / CELL);
        const idx = m * NX + i;
        if (inCore(x, z) || !kinds[idx] || riverD[idx] < 11 || roadD[idx] < 5 || onPave(x, z)) continue;
        dummy.position.set(x, heightAt(x, z), z);
        dummy.rotation.set(0, hash(gx + 3, gz) * 6.28, 0);
        dummy.scale.setScalar(s.size * (0.45 + hash(gx, gz + 7) * 0.9) * Math.sqrt(k));
        dummy.updateMatrix();
        s.inst.setMatrixAt(n, dummy.matrix);
        s.inst.setColorAt(n, col(s.colors[Math.floor(hash(gx + 11, gz) * s.colors.length)]));
        n++;
      }
    }
    s.inst.count = n;
    s.inst.instanceMatrix.needsUpdate = true;
    if (s.inst.instanceColor) s.inst.instanceColor.needsUpdate = true;
  };

  /** 霧の向こうのタイルは描かない */
  const update = (playerPos, fogFar, scale = 1) => {
    for (const s of scatter) layScatter(s, playerPos.x, playerPos.z, scale);
    const reach = fogFar + TILE;
    moveTrains(playerPos, Math.min(reach, 1100));
    for (const s of signs) s.visible = Math.hypot(s.position.x - playerPos.x, s.position.z - playerPos.z) < 420;
    for (const t of tileList) {
      const d = Math.hypot(t.cx - playerPos.x, t.cz - playerPos.z);
      // 地面は遠くまで描く(高所から列島が海に消えないように)
      if (t.ground) t.ground.visible = d < reach + 1200;
      if (t.road) t.road.visible = d < reach + 1200;
      if (t.scenery) t.scenery.visible = d < Math.min(reach, 1100);
      if (t.urban) t.urban.visible = d < Math.min(reach + 150, 1500);
    }
  };

  // ---- 遅延生成される小物を地面の高さへ持ち上げる ----
  const box = new THREE.Box3();
  const center = new THREE.Vector3();
  const m4 = new THREE.Matrix4();
  const lift = (root) => {
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (!o.isMesh || o.userData.v8Lifted) return;
      o.userData.v8Lifted = true;
      if (o.isInstancedMesh) {
        let moved = false;
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, m4);
          const h = heightAt(m4.elements[12] + o.matrixWorld.elements[12], m4.elements[14] + o.matrixWorld.elements[14]);
          if (h > 0.05) {
            m4.elements[13] += h;
            o.setMatrixAt(i, m4);
            moved = true;
          }
        }
        if (moved) {
          o.instanceMatrix.needsUpdate = true;
          o.computeBoundingSphere();
        }
        return;
      }
      box.setFromObject(o);
      box.getCenter(center);
      const h = heightAt(center.x, center.z);
      if (h > 0.05) o.position.y += h;
    });
  };

  const setScatterVisible = (v) => {
    for (const s of scatter) s.inst.visible = v;
  };

  const stats = { coastRings: COASTLINES.length, cities: towns.length, buildings, villages: villages.length, houses, roads: roads.length, railways: rails.length, rivers: RIVERS.length, tiles: tileList.length };
  return { heightAt, isLand: landAt, update, lift, setScatterVisible, pave, stats };
}
