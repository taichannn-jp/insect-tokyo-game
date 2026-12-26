// V9 追記6: 洞窟(地下)の入口と内部の作り込み。近づいた場所だけ組み立てる。
import * as THREE from 'three';
import { caveFloorTexture, texturedFloor } from './v9ground.js';

const rnd = (n) => {
  const s = Math.sin(n * 91.7 + 12.3) * 43758.5453;
  return s - Math.floor(s);
};
const GLOW = new THREE.MeshBasicMaterial({ color: 0x7df9d0 });
const GLOW2 = new THREE.MeshBasicMaterial({ color: 0xc4a7ff });
// 地下は光が届かないので、岩にも弱い自己発光を持たせて形が見えるようにする
const ROCK = new THREE.MeshLambertMaterial({ color: 0x8a8276, emissive: 0x2e2a24, flatShading: true });
const ROCK_DARK = new THREE.MeshLambertMaterial({ color: 0x625c52, emissive: 0x201d19, flatShading: true });
const ROCK_WARM = new THREE.MeshLambertMaterial({ color: 0x9a7a58, emissive: 0x35281a, flatShading: true });
const MOSS = new THREE.MeshLambertMaterial({ color: 0x63903f, emissive: 0x1c2c12, flatShading: true });
const WATER = new THREE.MeshBasicMaterial({ color: 0x2f7f9e, transparent: true, opacity: 0.55, depthWrite: false });
const boulder = new THREE.IcosahedronGeometry(1, 0);
const spike = new THREE.ConeGeometry(1, 1, 6);
const cap = new THREE.SphereGeometry(1, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2);
const stem = new THREE.CylinderGeometry(0.4, 0.5, 1, 6);

export function installV9Caves(world) {
  const root = new THREE.Group();
  root.name = 'v9-caves';
  world.rootGroup.add(root);
  const built = new Map();

  const put = (g, geo, mat, x, y, z, sx, sy, sz, rx = 0, ry = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    m.rotation.set(rx, ry, 0);
    g.add(m);
    return m;
  };
  const mushroom = (g, x, y, z, s, mat) => {
    put(g, stem, ROCK, x, y + s * 0.5, z, s * 0.25, s, s * 0.25);
    put(g, cap, mat, x, y + s, z, s * 0.6, s * 0.45, s * 0.6);
  };

  /** 入口: 岩のアーチと苔、垂れ下がる根、光るきのこで「穴が口を開けている」形にする */
  function portal(p, seed) {
    const g = new THREE.Group();
    const alongX = p.rampAxis === 'x';
    const out = Math.sign(p.surfaceEnd - p.ugEnd) || 1;
    const width = alongX ? p.maxZ - p.minZ : p.maxX - p.minX;
    const mid = alongX ? (p.minZ + p.maxZ) / 2 : (p.minX + p.maxX) / 2;
    const sy = p.surfaceY ?? 0;
    g.position.set(alongX ? p.surfaceEnd : mid, sy, alongX ? mid : p.surfaceEnd);
    g.rotation.y = alongX ? (out * Math.PI) / 2 : out > 0 ? 0 : Math.PI;
    // ローカル +Z が地上側、-Z が穴の奥
    const half = width / 2 + 0.8;
    for (let i = 0; i <= 10; i++) {
      const a = (i / 10) * Math.PI;
      const r = 1.5 + rnd(seed + i) * 1.1;
      put(g, boulder, i % 3 ? ROCK : ROCK_DARK, Math.cos(a) * (half + 0.6), Math.sin(a) * (half * 0.75 + 0.8), -0.5 - rnd(seed + i * 3), r, r, r * 1.2, rnd(i) * 3, rnd(i + 5) * 3);
      if (i % 2) put(g, boulder, MOSS, Math.cos(a) * (half + 0.5), Math.sin(a) * (half * 0.75 + 0.8) + r * 0.7, -0.3, r * 0.8, r * 0.3, r * 0.8);
    }
    for (let i = 0; i < 14; i++) {
      const side = i % 2 ? 1 : -1;
      const r = 0.5 + rnd(seed + i * 7) * 1.3;
      put(g, boulder, ROCK, side * (half + 1.4 + rnd(seed + i) * 2.5), r * 0.4, -5 + i * 0.7, r, r * 0.8, r, rnd(i) * 3, rnd(i + 2) * 3);
    }
    for (let i = 0; i < 9; i++) {
      const x = -half * 0.75 + (i / 8) * half * 1.5;
      const len = 0.8 + rnd(seed + i * 11) * 2;
      put(g, spike, ROCK_DARK, x, half * 0.75 - len * 0.2, -0.8, 0.22, len, 0.22, Math.PI);
      if (i % 3 === 0) put(g, stem, MOSS, x + 0.5, half * 0.75 - len * 0.5, 0, 0.12, len * 1.3, 0.12);
    }
    for (let i = 0; i < 10; i++) {
      const side = i % 2 ? 1 : -1;
      mushroom(g, side * (half - 0.5 + rnd(seed + i) * 2), 0, -3 + i * 0.8, 0.35 + rnd(seed + i * 5) * 0.6, i % 3 ? GLOW : GLOW2);
    }
    return g;
  }

  /** 壁の岩肌と床の起伏。隣の部屋や通路へ抜ける所は塞がない */
  function lining(g, b, seed) {
    const floor = b.floorY;
    const h = (b.ceilingY ?? floor + 7) - floor;
    const open = (x, z) => world.undergroundBoxes.some((o) => o !== b && x > o.minX - 0.5 && x < o.maxX + 0.5 && z > o.minZ - 0.5 && z < o.maxZ + 0.5);
    const edges = [
      [b.minX, b.minZ, 1, 0, 0, -1], [b.minX, b.maxZ, 1, 0, 0, 1],
      [b.minX, b.minZ, 0, 1, -1, 0], [b.maxX, b.minZ, 0, 1, 1, 0]
    ];
    edges.forEach(([sx, sz, dx, dz, nx, nz], e) => {
      const len = dx ? b.maxX - b.minX : b.maxZ - b.minZ;
      const count = Math.min(48, Math.ceil(len / 1.8));
      for (let i = 0; i <= count; i++) {
        const x = sx + dx * (i / count) * len;
        const z = sz + dz * (i / count) * len;
        if (open(x + nx * 1.2, z + nz * 1.2)) continue;
        const k = seed + e * 101 + i;
        for (let j = 0; j < 3; j++) {
          const r = 0.7 + rnd(k + j * 17) * 1.1;
          const mat = j === 1 ? ROCK_WARM : (i + j) % 3 ? ROCK : ROCK_DARK;
          put(g, boulder, mat, x, floor + h * (0.1 + j * 0.33) + rnd(k + j) * 0.6, z, r, r, r, rnd(k + j * 2) * 3, rnd(k + j * 4) * 3);
        }
        if (i % 4 === 1) put(g, spike, i % 8 === 1 ? GLOW : GLOW2, x - nx * 1.1, floor + h * 0.3, z - nz * 1.1, 0.3, 1.5, 0.3, nz * -0.8, 0);
        if (i % 3 === 0) put(g, boulder, MOSS, x - nx * 1.2, floor + 0.2, z - nz * 1.2, 1.2, 0.35, 1.2);
      }
    });
    // 床の平石と小石
    const n = Math.min(160, Math.round(((b.maxX - b.minX) * (b.maxZ - b.minZ)) / 7));
    for (let i = 0; i < n; i++) {
      const x = b.minX + rnd(seed + i * 3.7) * (b.maxX - b.minX);
      const z = b.minZ + rnd(seed + i * 8.9) * (b.maxZ - b.minZ);
      const r = 0.25 + rnd(seed + i * 1.3) * 0.8;
      put(g, boulder, [ROCK_DARK, ROCK, ROCK_WARM, ROCK_DARK, MOSS][i % 5], x, floor + 0.02, z, r, r * (i % 9 ? 0.12 : 0.55), r * (0.7 + rnd(i) * 0.6), 0, rnd(i + 3) * 3);
    }
  }

  /** 内部: 鍾乳石・石筍・水たまり・結晶・胞子の光 */
  function chamber(b, seed) {
    const g = new THREE.Group();
    const floor = b.floorY;
    const ceil = b.ceilingY ?? floor + 7;
    const h = ceil - floor;
    const w = b.maxX - b.minX;
    const d = b.maxZ - b.minZ;
    const n = Math.min(60, Math.round((w * d) / 24) + 8);
    for (let i = 0; i < n; i++) {
      // 中央の通り道は空け、壁際に寄せる
      const edge = i % 4;
      const u = rnd(seed + i * 2.1);
      const inset = 0.8 + rnd(seed + i * 5.3) * 2.2;
      const x = edge === 0 ? b.minX + inset : edge === 1 ? b.maxX - inset : b.minX + u * w;
      const z = edge === 2 ? b.minZ + inset : edge === 3 ? b.maxZ - inset : b.minZ + u * d;
      const len = 0.6 + rnd(seed + i) * h * 0.35;
      put(g, spike, i % 3 ? ROCK : ROCK_DARK, x, ceil - len / 2, z, 0.25 + len * 0.12, len, 0.25 + len * 0.12, Math.PI);
      put(g, spike, ROCK_DARK, x + 0.5, floor + len * 0.3, z + 0.3, 0.3 + len * 0.1, len * 0.6, 0.3 + len * 0.1);
      if (i % 3 === 0) mushroom(g, x - 0.7, floor, z + 0.8, 0.3 + rnd(seed + i * 9) * 0.8, i % 2 ? GLOW : GLOW2);
      if (i % 5 === 0) put(g, spike, GLOW2, x + 1, floor + 0.6, z - 0.6, 0.25, 1.4, 0.25, 0.3, i);
    }
    lining(g, b, seed);
    g.add(texturedFloor(caveFloorTexture(), b.minX, b.maxX, b.minZ, b.maxZ, floor + 0.01, 5));
    const pool = new THREE.Mesh(new THREE.CircleGeometry(Math.min(w, d) * 0.16, 18), WATER);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(b.minX + w * 0.3, floor + 0.06, b.minZ + d * 0.68);
    g.add(pool);
    const pts = new Float32Array(90 * 3);
    for (let i = 0; i < 90; i++) pts.set([b.minX + rnd(seed + i) * w, floor + rnd(seed + i * 3) * h, b.minZ + rnd(seed + i * 7) * d], i * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    g.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xa7ffe4, size: 0.14, transparent: true, opacity: 0.8, depthWrite: false })));
    return g;
  }

  return {
    root,
    built,
    update(pos) {
      world.undergroundBoxes.forEach((b, i) => {
        const d = Math.hypot(Math.max(b.minX - pos.x, 0, pos.x - b.maxX), Math.max(b.minZ - pos.z, 0, pos.z - b.maxZ));
        let g = built.get(b);
        if (!g && d < 80) {
          g = b.kind === 'portal' ? portal(b, i * 13) : chamber(b, i * 13);
          built.set(b, g);
          root.add(g);
        }
        if (g) g.visible = d < 90;
      });
    }
  };
}
