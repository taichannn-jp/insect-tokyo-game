// ムービーの撮影セット。原点のまわりに人(身長1.7)が立てる大きさで作る。
import * as THREE from 'three';
import { mat, add, box, cyl, ball, cap, group } from './v12actors.js';

const rnd = (n) => {
  const s = Math.sin(n * 91.7 + 13.1) * 43758.5453;
  return s - Math.floor(s);
};

/** 空の色・環境光・影を落とす太陽を持つシーンを作る */
export function stage({ top = '#8ec5ff', bottom = '#fde9c8', hemi = [0xdbeafe, 0x6b5b47, 1.0], sun = [0xfff1d6, 2.2, [6, 9, 5]], fog = [18, 60] } = {}) {
  const scene = new THREE.Scene();
  const cv = document.createElement('canvas');
  cv.width = 2;
  cv.height = 256;
  const c = cv.getContext('2d');
  const g = c.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, top);
  g.addColorStop(0.72, bottom);
  c.fillStyle = g;
  c.fillRect(0, 0, 2, 256);
  const sky = new THREE.CanvasTexture(cv);
  sky.colorSpace = THREE.SRGBColorSpace;
  scene.background = sky;
  if (fog) scene.fog = new THREE.Fog(new THREE.Color(bottom), fog[0], fog[1]);
  scene.add(new THREE.HemisphereLight(...hemi));
  const d = new THREE.DirectionalLight(sun[0], sun[1]);
  d.position.set(...sun[2]);
  d.castShadow = true;
  d.shadow.mapSize.set(2048, 2048);
  Object.assign(d.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 0.5, far: 40 });
  d.shadow.bias = -0.0004;
  d.shadow.normalBias = 0.02;
  scene.add(d);
  return scene;
}

const floor = (s, color, size = 80, rough = 0.95) => {
  const m = add(s, new THREE.PlaneGeometry(size, size), mat(color, rough), 0, 0, 0, false);
  m.rotation.x = -Math.PI / 2;
  return m;
};
const lamp = (s, color, intensity, x, y, z, dist = 12) => {
  const l = new THREE.PointLight(color, intensity, dist, 1.6);
  l.position.set(x, y, z);
  s.add(l);
  return l;
};
function textPlane(s, text, w, h, x, y, z, bg = '#14532d', fg = '#fff', px = 64) {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = Math.round((512 * h) / w);
  const c = cv.getContext('2d');
  c.fillStyle = bg;
  c.fillRect(0, 0, cv.width, cv.height);
  c.fillStyle = fg;
  c.font = `700 ${px}px "Hiragino Sans", "Noto Sans JP", sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(text, cv.width / 2, cv.height / 2, cv.width - 24);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return add(s, new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex }), x, y, z, false);
}

export function tree(s, x, z, h = 3.2, leaf = 0x3f7a35) {
  cyl(s, 0.11, 0.18, h * 0.5, 0x5b3d26, x, h * 0.25, z, 8);
  for (let i = 0; i < 6; i++) ball(s, h * 0.2 + rnd(x + i) * h * 0.07, leaf, x + (rnd(i + z) - 0.5) * h * 0.36, h * 0.62 + (rnd(i * 3 + x) - 0.4) * h * 0.25, z + (rnd(i * 7 + z) - 0.5) * h * 0.36);
}
function grass(s, n, spread, color = 0x4d8b35) {
  const geo = new THREE.ConeGeometry(0.025, 0.2, 4);
  const inst = new THREE.InstancedMesh(geo, mat(color), n);
  const o = new THREE.Object3D();
  for (let i = 0; i < n; i++) {
    o.position.set((rnd(i) - 0.5) * spread, 0.08, (rnd(i + 999) - 0.5) * spread);
    o.scale.setScalar(0.6 + rnd(i + 77));
    o.rotation.set((rnd(i + 3) - 0.5) * 0.5, 0, (rnd(i + 5) - 0.5) * 0.5);
    o.updateMatrix();
    inst.setMatrixAt(i, o.matrix);
  }
  inst.receiveShadow = true;
  s.add(inst);
}
function house(s, x, z, w, h, wall, roof, lit) {
  box(s, w, h, w * 0.8, wall, x, h / 2, z);
  const r = add(s, new THREE.ConeGeometry(w * 0.78, h * 0.5, 4), roof, x, h * 1.25, z);
  r.rotation.y = Math.PI / 4;
  for (const dx of [-0.24, 0.24]) box(s, w * 0.22, h * 0.24, 0.04, lit ? mat(0xffe2a0, 0.4, { emissive: 0xffc25c, emissiveIntensity: 0.9 }) : mat(0x6b86a3, 0.2), x + dx * w, h * 0.55, z + w * 0.41);
  box(s, w * 0.2, h * 0.4, 0.04, 0x5b3d26, x, h * 0.2, z + w * 0.41);
}
function chair(s, x, z, ry = 0, color = 0x8a5a34) {
  const g = group(s, x, 0, z);
  g.rotation.y = ry;
  box(g, 0.5, 0.06, 0.48, color, 0, 0.47, 0);
  box(g, 0.5, 0.55, 0.06, color, 0, 0.78, -0.23);
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(g, 0.05, 0.47, 0.05, color, dx * 0.21, 0.235, dz * 0.2);
  return g;
}
function table(s, x, z, w, d, color = 0x8a5a34, h = 0.72) {
  box(s, w, 0.06, d, color, x, h, z);
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(s, 0.07, h, 0.07, color, x + dx * (w / 2 - 0.08), h / 2, z + dz * (d / 2 - 0.08));
}

export function park() {
  const s = stage({ top: '#6fa8ff', bottom: '#ffd9a0', sun: [0xffc37a, 2.4, [-8, 5, 6]] });
  floor(s, 0x6d9c45);
  grass(s, 1400, 18);
  for (const [x, z, h] of [[-4.5, -3, 3.6], [4.2, -4, 4.2], [-7, -8, 5], [7.5, -9, 4.6], [0.5, -10, 5.2], [-11, -2, 4], [10, -1, 3.8]]) tree(s, x, z, h);
  // すべり台
  box(s, 0.9, 0.08, 2.2, 0xd14b3a, 3, 0.7, -1.2).rotation.x = 0.55;
  box(s, 0.9, 0.1, 0.7, 0x3b82c4, 3, 1.3, -2.45);
  for (const dx of [-0.4, 0.4]) box(s, 0.07, 1.3, 0.07, 0x3b82c4, 3 + dx, 0.65, -2.75);
  return s;
}

export function classroom() {
  const s = stage({ top: '#cfe8ff', bottom: '#eef6ff', sun: [0xfff4d6, 1.7, [7, 6, 2]], hemi: [0xf1f5ff, 0x8b7355, 1.1], fog: null });
  floor(s, 0xb08a5c, 14, 0.6);
  box(s, 12, 4, 0.2, 0xe8e2d0, 0, 2, -4.2);
  box(s, 4.6, 1.5, 0.06, 0x23503a, 0, 1.85, -4.05);
  textPlane(s, '将来の夢', 1.8, 0.45, -0.9, 2.15, -4.0, '#23503a', '#f1f5f9', 90);
  for (const x of [-4.8, 4.8]) for (const dy of [1.5, 2.7]) box(s, 1.6, 1.0, 0.05, mat(0xbfe0ff, 0.1, { emissive: 0x4a7ab0, emissiveIntensity: 0.6 }), x, dy, -4.05);
  for (const x of [-2.2, -0.6, 1.0, 2.6]) for (const z of [-1.9, -0.4, 1.1]) if (!(x === -0.6 && z === 1.1)) { table(s, x, z, 0.8, 0.55, 0xc79a66, 0.6); chair(s, x, z + 0.55, Math.PI); box(s, 0.3, 0.02, 0.22, 0xf8fafc, x, 0.65, z); }
  table(s, -0.6, 1.1, 0.8, 0.55, 0xc79a66, 0.6);
  chair(s, -0.6, 1.65, Math.PI);
  box(s, 0.34, 0.02, 0.26, 0xf8fafc, -0.6, 0.65, 1.1);
  return s;
}

export function office() {
  const s = stage({ top: '#a9c9ee', bottom: '#dfeaf5', sun: [0xfff1dc, 1.6, [-6, 7, 3]], hemi: [0xeef2ff, 0x555b66, 1.0], fog: null });
  floor(s, 0x76808e, 14, 0.8);
  box(s, 12, 4, 0.2, 0xdfe3e8, 0, 2, -3.6);
  box(s, 6.4, 1.8, 0.05, mat(0x9fc4e8, 0.1, { emissive: 0x33557a, emissiveIntensity: 0.7 }), 0, 2, -3.45);
  for (let i = 0; i < 9; i++) box(s, 0.5, 0.5 + rnd(i) * 1.1, 0.02, 0x5b7390, -2.9 + i * 0.72, 1.1 + (0.5 + rnd(i) * 1.1) / 2, -3.4);
  for (const x of [-2.4, 0, 2.4]) {
    table(s, x, -0.4, 1.5, 0.8, 0xc9b08a, 0.72);
    box(s, 0.56, 0.36, 0.04, 0x111827, x, 1.1, -0.62);
    box(s, 0.5, 0.3, 0.01, mat(0x9bd4ff, 0.3, { emissive: 0x2c6ea8, emissiveIntensity: 0.9 }), x, 1.1, -0.598);
    box(s, 0.08, 0.2, 0.08, 0x111827, x, 0.85, -0.62);
    box(s, 0.45, 0.02, 0.16, 0x2b303a, x, 0.76, -0.2);
    cyl(s, 0.045, 0.04, 0.1, [0xef4444, 0x22c55e, 0xf59e0b][Math.round(x / 2.4) + 1], x + 0.5, 0.8, -0.25);
  }
  chair(s, 0, 0.28, Math.PI, 0x2b303a);
  return s;
}

export function shop(sign = 'ラーメン') {
  const s = stage({ top: '#2b3350', bottom: '#5a4a48', sun: [0xffdcae, 1.1, [4, 6, 5]], hemi: [0xffe9c8, 0x3b2a1e, 0.9], fog: null });
  floor(s, 0x4a3a2c, 14, 0.7);
  box(s, 9, 4, 0.2, 0x6b4a30, 0, 2, -2.4);
  box(s, 4.6, 0.95, 0.7, 0x8a5a34, 0, 0.47, 0.1);
  box(s, 4.8, 0.08, 0.9, 0xc79a66, 0, 0.98, 0.1);
  textPlane(s, sign, 2.6, 0.55, 0, 2.55, -2.25, '#8b1e1e', '#fff7e6', 62);
  for (let i = 0; i < 14; i++) cyl(s, 0.09, 0.07, 0.14, i % 3 ? 0xf8fafc : 0x2f6f9f, -2.6 + i * 0.4, 1.65, -2.2);
  box(s, 6, 0.06, 0.34, 0x4a2f1c, 0, 1.56, -2.2);
  for (const x of [-1.3, 0.2]) cyl(s, 0.17, 0.12, 0.13, 0xe11d48, x, 1.09, 0.25);
  cyl(s, 0.3, 0.3, 0.34, 0x9aa0a8, 1.4, 1.19, -0.05);
  for (let i = 0; i < 9; i++) {
    const steam = ball(s, 0.08 + i * 0.012, mat(0xffffff, 1, { transparent: true, opacity: 0.2 - i * 0.016 }), 1.4 + Math.sin(i) * 0.08, 1.45 + i * 0.14, -0.05);
    steam.castShadow = false;
    steam.userData.steam = i;
  }
  for (const x of [-2, 2]) { ball(s, 0.2, mat(0xff5a36, 0.6, { emissive: 0xd9381e, emissiveIntensity: 0.9 }), x, 2.4, 0.2, 1, 1.25, 1); lamp(s, 0xffb070, 5, x, 2.3, 0.4, 6); }
  for (const x of [-1.6, 0, 1.6]) { cyl(s, 0.2, 0.2, 0.07, 0xb91c1c, x, 0.6, 1.05); cyl(s, 0.04, 0.04, 0.6, 0x9aa0a8, x, 0.3, 1.05); }
  return s;
}

export function field() {
  const s = stage({ top: '#72b0ff', bottom: '#e8f3ff', sun: [0xfff0d0, 2.6, [5, 8, 4]] });
  floor(s, 0x8a6a42);
  for (let i = -6; i <= 6; i++) {
    box(s, 0.45, 0.12, 14, 0x6e5232, i * 0.95, 0.06, -3);
    for (let k = 0; k < 18; k++) ball(s, 0.11 + rnd(i * 31 + k) * 0.05, 0x4f9a3a, i * 0.95, 0.22, -9 + k * 0.72, 1, 0.9, 1);
  }
  house(s, -7, -12, 2.6, 1.8, 0xe8dcc0, 0x8a3b32);
  for (const [x, z, h] of [[6, -13, 4], [9, -10, 3.4], [-10, -9, 3.6]]) tree(s, x, z, h);
  const hill = ball(s, 14, 0x4f7a45, 6, -6, -34, 2, 1, 1);
  hill.castShadow = false;
  return s;
}

export function cafe() {
  const s = stage({ top: '#f4b681', bottom: '#fbe3c2', sun: [0xffc07a, 2.1, [-7, 4, 4]], hemi: [0xffedd5, 0x6b4a30, 1.0], fog: null });
  floor(s, 0x9a7149, 14, 0.55);
  box(s, 9, 4, 0.2, 0xd8c3a5, 0, 2, -3);
  box(s, 4.4, 1.9, 0.05, mat(0xffd9a0, 0.2, { emissive: 0xc9813a, emissiveIntensity: 0.55 }), -0.6, 1.9, -2.86);
  for (const x of [-2.8, -0.6, 1.6]) box(s, 0.07, 1.9, 0.08, 0x5b3d26, x, 1.9, -2.82);
  table(s, 0, 0, 0.9, 0.7, 0x6b4426, 0.7);
  chair(s, -0.85, 0, Math.PI / 2);
  chair(s, 0.85, 0, -Math.PI / 2);
  for (const x of [-0.2, 0.2]) { cyl(s, 0.06, 0.05, 0.1, 0xf8fafc, x, 0.78, 0.05); cyl(s, 0.09, 0.09, 0.012, 0xf8fafc, x, 0.735, 0.05); }
  cyl(s, 0.14, 0.11, 0.3, 0xb45309, 2.7, 0.15, -2);
  for (let i = 0; i < 7; i++) ball(s, 0.17, 0x3f7a35, 2.7 + Math.sin(i * 2) * 0.16, 0.45 + i * 0.09, -2 + Math.cos(i * 2) * 0.16, 1, 0.7, 1);
  lamp(s, 0xffc78a, 4, 0, 2.3, 0.4, 7);
  return s;
}

/** 町の通り。time: 'day' | 'dusk' | 'night' | 'dawn' */
export function street(time = 'dusk') {
  const look = {
    day: { top: '#72b0ff', bottom: '#e8f3ff', sun: [0xfff2d6, 2.4, [5, 9, 4]] },
    dusk: { top: '#43508c', bottom: '#f39a5c', sun: [0xff9a5a, 2.0, [-9, 3, 4]], hemi: [0xc9b6e4, 0x4a3b32, 0.85] },
    night: { top: '#050a1c', bottom: '#1b2748', sun: [0x8fb3ff, 0.55, [-4, 9, 3]], hemi: [0x4a5a86, 0x141018, 0.65] },
    dawn: { top: '#8ea8d8', bottom: '#f7c9a8', sun: [0xffd0a0, 1.6, [8, 3, 3]], hemi: [0xdde4f5, 0x5b4b44, 0.8] }
  }[time];
  const s = stage(look);
  floor(s, 0x55565c);
  for (const x of [-3.4, 3.4]) box(s, 1.6, 0.12, 40, 0x8f9199, x, 0.06, -8);
  for (let i = 0; i < 14; i++) box(s, 0.14, 0.012, 1.1, 0xe5e7eb, 0, 0.012, 6 - i * 2.4);
  const lit = time === 'night' || time === 'dusk';
  for (let i = 0; i < 6; i++) {
    house(s, -6.2, 2 - i * 4.4, 2.6 + rnd(i) * 0.6, 2 + rnd(i + 3) * 1.2, [0xe8dcc0, 0xc9d1d9, 0xd9b89a][i % 3], [0x8a3b32, 0x3f4752, 0x5b6b4a][i % 3], lit && i % 2 === 0);
    house(s, 6.2, -0.4 - i * 4.4, 2.6 + rnd(i + 9) * 0.6, 2 + rnd(i + 5) * 1.2, [0xd9b89a, 0xe8dcc0, 0xbfc9bd][i % 3], [0x3f4752, 0x8a3b32, 0x55606e][i % 3], lit && i % 2 === 1);
  }
  for (let i = 0; i < 5; i++) {
    const x = i % 2 ? 2.8 : -2.8;
    const z = 1 - i * 4.2;
    cyl(s, 0.06, 0.08, 3.6, 0x3a3f49, x, 1.8, z, 8);
    ball(s, 0.13, mat(0xfff0c0, 0.4, { emissive: 0xffd27a, emissiveIntensity: lit ? 1.6 : 0.1 }), x * 0.86, 3.5, z);
    if (lit && i < 3) lamp(s, 0xffd27a, 9, x * 0.8, 3.2, z, 8);
  }
  return s;
}

/** 通りに残された靴と鞄と花 */
export function remains(s, x = 0, z = 0) {
  for (const [dx, ry] of [[-0.18, 0.5], [0.22, -1.1]]) {
    const shoe = group(s, x + dx, 0, z);
    shoe.rotation.y = ry;
    box(shoe, 0.13, 0.08, 0.28, 0x3b2a22, 0, 0.045, 0);
    ball(shoe, 0.075, 0x3b2a22, 0, 0.05, 0.13, 0.9, 0.7, 1);
  }
  box(s, 0.42, 0.14, 0.3, 0x7c4a2d, x + 0.62, 0.08, z - 0.25).rotation.y = 0.6;
  for (let i = 0; i < 9; i++) {
    const fx = x - 0.75 + rnd(i) * 0.45;
    const fz = z - 0.2 + rnd(i + 8) * 0.4;
    cap(s, 0.008, 0.3, 0x3f6b3a, fx, 0.06, fz).rotation.z = 1.35 + rnd(i + 2) * 0.3;
    ball(s, 0.045, [0xf8fafc, 0xfca5a5, 0xfde68a][i % 3], fx - 0.17, 0.08, fz);
  }
}

/** 官邸の執務室。screen は映像を貼るテクスチャ */
export function kantei(screen) {
  const s = stage({ top: '#0a0f22', bottom: '#1a2038', sun: [0xffe1b8, 1.0, [3, 6, 5]], hemi: [0xc7d2fe, 0x2b211c, 0.55], fog: null });
  floor(s, 0x5a1f26, 16, 0.85);
  box(s, 12, 4.4, 0.2, 0x6b4a30, 0, 2.2, -3.4);
  for (let x = -5.4; x <= 5.4; x += 1.2) box(s, 0.08, 4.4, 0.06, 0x4a2f1c, x, 2.2, -3.27);
  box(s, 3.2, 1.86, 0.1, 0x0b0f19, 0, 2.1, -3.22);
  add(s, new THREE.PlaneGeometry(3.0, 1.66), new THREE.MeshBasicMaterial({ map: screen || null, color: screen ? 0xffffff : 0x1d4ed8 }), 0, 2.1, -3.16, false);
  // 国旗
  cyl(s, 0.03, 0.03, 2.6, 0xd4af37, -3.1, 1.3, -2.8);
  box(s, 1.0, 0.68, 0.03, 0xf8fafc, -2.58, 2.2, -2.8);
  ball(s, 0.2, 0xc1121f, -2.58, 2.2, -2.78, 1, 1, 0.12);
  // 机
  box(s, 2.6, 0.09, 1.1, 0x3b2314, 0, 0.76, -0.2);
  box(s, 2.5, 0.72, 0.06, 0x3b2314, 0, 0.38, 0.3);
  for (const x of [-1.2, 1.2]) box(s, 0.1, 0.72, 1.0, 0x3b2314, x, 0.38, -0.2);
  chair(s, 0, -0.95, 0, 0x1f2430);
  for (const [x, r] of [[-0.55, 0.2], [0.35, -0.25], [0.7, 0.4]]) box(s, 0.34, 0.015, 0.45, 0xf8fafc, x, 0.815, -0.15).rotation.y = r;
  box(s, 0.22, 0.07, 0.18, 0xb91c1c, -0.95, 0.84, -0.25);
  cyl(s, 0.05, 0.09, 0.3, 0xd4af37, 1.02, 0.95, -0.45);
  cyl(s, 0.09, 0.15, 0.13, 0x23503a, 1.02, 1.15, -0.45);
  lamp(s, 0xffd9a0, 4, 0.9, 1.35, -0.2, 5);
  lamp(s, 0x60a5fa, 3, 0, 2.1, -2.4, 6);
  return s;
}

export function tank(parent, x, z) {
  const g = group(parent, x, 0, z);
  const olive = 0x55622f;
  const dark = 0x262b1c;
  const wheels = [];
  for (const sx of [-1.25, 1.25]) {
    box(g, 0.55, 0.62, 4.4, dark, sx, 0.42, 0);
    for (let i = 0; i < 6; i++) {
      const w = cyl(g, 0.3, 0.3, 0.6, 0x3a4127, sx, 0.34, -1.75 + i * 0.7, 14);
      w.rotation.z = Math.PI / 2;
      wheels.push(w);
    }
  }
  box(g, 2.3, 0.6, 4.6, olive, 0, 0.98, 0);
  box(g, 2.3, 0.3, 0.9, olive, 0, 0.92, 2.42).rotation.x = 0.5;
  const turret = group(g, 0, 1.28, -0.35);
  box(turret, 1.8, 0.62, 2.1, olive, 0, 0.31, 0);
  box(turret, 1.3, 0.5, 0.6, olive, 0, 0.28, 1.2).rotation.x = 0.1;
  const barrel = group(turret, 0, 0.32, 1.35);
  cyl(barrel, 0.1, 0.12, 2.6, dark, 0, 0, 1.3, 12).rotation.x = Math.PI / 2;
  cyl(barrel, 0.15, 0.15, 0.3, dark, 0, 0, 2.55, 12).rotation.x = Math.PI / 2;
  cyl(turret, 0.32, 0.32, 0.16, olive, -0.42, 0.7, -0.3);
  cyl(turret, 0.008, 0.008, 1.4, 0x111111, 0.7, 1.3, -0.8, 6);
  textPlane(turret, '陸上自衛隊', 0.9, 0.18, 0.91, 0.34, 0.1, '#55622f', '#f1f5f9', 80).rotation.y = Math.PI / 2;
  const flash = ball(barrel, 0.45, mat(0xffd27a, 1, { emissive: 0xff8a1e, emissiveIntensity: 3 }), 0, 0, 2.95, 1, 1, 1.6);
  flash.visible = false;
  return { root: g, turret, barrel, flash, wheels, roll: (t) => wheels.forEach((w) => (w.rotation.x = t * 5)) };
}

export function base() {
  const s = stage({ top: '#5c6f94', bottom: '#d9b48a', sun: [0xffd5a0, 2.3, [-9, 6, 6]], fog: [25, 80] });
  floor(s, 0x6b6a66);
  for (const x of [-9, 0, 9]) {
    box(s, 7, 3.6, 4, 0x8a8f7a, x, 1.8, -13);
    const roof = cyl(s, 3.5, 3.5, 4.1, 0x6b705c, x, 3.6, -13, 24);
    roof.rotation.x = Math.PI / 2;
    roof.scale.z = 0.45;
    box(s, 5, 3, 0.1, 0x23261b, x, 1.5, -10.95);
  }
  for (let i = -8; i <= 8; i++) box(s, 0.12, 0.012, 1.6, 0xfacc15, i * 1.8, 0.012, 3.6);
  return s;
}

export function cityBlock() {
  const s = stage({ top: '#3a4260', bottom: '#c7825a', sun: [0xffb27a, 2.1, [-8, 7, 7]], fog: [25, 90] });
  floor(s, 0x4b4d55);
  const towers = [];
  for (let i = 0; i < 10; i++) {
    const x = (i % 2 ? 1 : -1) * (7 + rnd(i) * 3);
    const z = -3 - Math.floor(i / 2) * 5.5;
    const h = 6 + rnd(i + 4) * 8;
    const g = group(s, x, 0, z);
    box(g, 3.4, h, 3.4, [0x8b95a5, 0xa89f91, 0x7d8a99][i % 3], 0, h / 2, 0);
    for (let y = 1; y < h - 0.5; y += 1.1) box(g, 3.45, 0.45, 3.45, mat(0x2b3a55, 0.2, { emissive: 0x3b4a2a, emissiveIntensity: 0.35 }), 0, y, 0);
    towers.push({ g, h, x, z });
  }
  return { scene: s, towers };
}

/* ── 特殊個体の住みか ── */
export function habitat(id, after = false) {
  if (id === 'boss_ueno_kabuto') {
    const s = stage({ top: '#35603f', bottom: '#bfe09a', sun: [0xfff0b0, 2.4, [3, 9, 4]], fog: [10, 34] });
    floor(s, 0x4a3a24);
    grass(s, 900, 12, 0x557a2e);
    cyl(s, 0.75, 1.0, 9, 0x4e3420, 0, 4.5, -1.6, 16);
    ball(s, 0.2, mat(0xd98a1f, 0.15, { emissive: 0x7a4300, emissiveIntensity: 0.7 }), 0.02, 1.0, -0.82, 0.8, 1.6, 0.35);
    for (const [x, z, h] of [[-5, -6, 5], [5, -7, 6], [-7, -2, 4], [7, -3, 4.6], [2, -11, 7]]) tree(s, x, z, h, 0x2f5f2c);
    return s;
  }
  if (id === 'boss_akiba_crow') {
    const s = stage({ top: '#4a4680', bottom: '#f9a86a', sun: [0xffc08a, 2.6, [-5, 6, 7]], hemi: [0xdbe4ff, 0x6b5b47, 1.5] });
    floor(s, 0x55524e);
    box(s, 24, 0.5, 2.4, 0x7a3b30, 0, 4.2, -5);
    for (const x of [-6, 0, 6]) box(s, 0.7, 4.2, 1.4, 0x8a8580, x, 2.1, -5);
    for (let i = 0; i < 60; i++) box(s, 0.1 + rnd(i) * 0.2, 0.05 + rnd(i + 1) * 0.1, 0.1 + rnd(i + 2) * 0.2, i % 5 ? mat([0x94a3b8, 0xb8860b, 0x475569, 0x2f855a][i % 4], 0.25, { metalness: 0.7 }) : mat(0x7dd3fc, 0.2, { emissive: 0x38bdf8, emissiveIntensity: 1.2 }), 1.5 + (rnd(i + 3) - 0.5) * 1.6, 0.06 + rnd(i + 4) * 0.3 * (1 - Math.abs(rnd(i + 3) - 0.5) * 2), -0.6 + (rnd(i + 5) - 0.5) * 1.4).rotation.set(rnd(i), rnd(i + 7) * 6, rnd(i + 9));
    for (let i = 0; i < 12; i++) box(s, 1.6, 2 + rnd(i) * 5, 1.2, 0x2b2b45, -12 + i * 2.2, 1.5, -13);
    textPlane(s, '電気街', 2.2, 0.7, -4.5, 3.1, -6.2, '#111827', '#f472b6', 110);
    return s;
  }
  if (id === 'boss_ino_toad') {
    const s = stage({ top: '#9fc7d9', bottom: '#eaf6ee', sun: [0xfff3d0, 1.9, [5, 7, 4]], fog: [8, 30] });
    floor(s, 0x3f5a34);
    const water = add(s, new THREE.CircleGeometry(4.6, 48), mat(0x2f6f78, 0.06, { metalness: 0.4, transparent: true, opacity: 0.92 }), 1.2, 0.02, -2.4, false);
    water.rotation.x = -Math.PI / 2;
    for (let i = 0; i < 14; i++) {
      const pad = cyl(s, 0.25 + rnd(i) * 0.25, 0.25 + rnd(i) * 0.25, 0.02, 0x4f8f3a, -1.5 + rnd(i + 1) * 5, 0.045, -4.5 + rnd(i + 2) * 4);
      pad.castShadow = false;
    }
    for (let i = 0; i < 7; i++) ball(s, 0.3 + rnd(i) * 0.35, 0x77786f, -2.4 + i * 0.75 + rnd(i), 0.14, 0.6 + rnd(i + 3) * 0.7, 1, 0.55, 1);
    grass(s, 800, 13, 0x5f8a3a);
    for (const [x, z] of [[-6, -6], [-3, -9], [5, -8], [8, -4]]) tree(s, x, z, 5);
    return s;
  }
  if (id === 'boss_ug_spider') {
    const s = stage({ top: '#05060a', bottom: '#12141c', sun: [0x9db4ff, 0.6, [2, 6, 5]], hemi: [0x5b6b99, 0x0b0b10, 0.7], fog: [7, 26] });
    floor(s, 0x2a2826);
    for (let i = 0; i < 30; i++) box(s, 2.4, 0.08, 0.28, 0x3b2f24, 0, 0.04, 5 - i * 0.8);
    for (const x of [-0.75, 0.75]) box(s, 0.09, 0.12, 30, mat(0x9aa3b2, 0.25, { metalness: 0.85 }), x, 0.12, -6);
    for (const x of [-3.4, 3.4]) box(s, 0.3, 4.5, 30, 0x34363f, x, 2.25, -6);
    for (let i = 0; i < 4; i++) { ball(s, 0.09, mat(0xfff0c0, 0.4, { emissive: 0xffb84d, emissiveIntensity: 2 }), -3.2, 2.6, 1 - i * 4); lamp(s, 0xffb84d, 6, -2.9, 2.5, 1 - i * 4, 6); }
    const web = new THREE.LineBasicMaterial({ color: 0xdbe4ff, transparent: true, opacity: 0.45 });
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      s.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 1.7, -2), new THREE.Vector3(Math.cos(a) * 3.2, 1.7 + Math.sin(a) * 2.4, -2)]), web));
    }
    for (const r of [0.5, 1, 1.55, 2.1]) s.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 14 }, (_, i) => new THREE.Vector3(Math.cos((i / 14) * Math.PI * 2) * r, 1.7 + Math.sin((i / 14) * Math.PI * 2) * r * 0.78, -2))), web));
    return s;
  }
  if (id === 'boss_asakusa_dog') {
    const s = stage({ top: '#7fa6d8', bottom: '#ffdcae', sun: [0xffc88a, 2.2, [-7, 6, 5]] });
    floor(s, 0x9a948a);
    box(s, 4, 2.6, 1.6, 0x8a5a34, -1.8, 1.3, -2.8);
    box(s, 4.4, 0.14, 2.6, 0x2f3b4c, -1.8, 2.7, -2.4).rotation.x = 0.18;
    textPlane(s, after ? '閉店しました' : '仲見世だんご', 2.4, 0.5, -1.8, 2.25, -1.55, '#f5ecd7', '#7c2d12', 70);
    if (after) for (let x = -3.6; x <= 0; x += 0.45) box(s, 0.4, 1.8, 0.06, 0x6b7280, x, 0.9, -1.98);
    else for (let i = 0; i < 6; i++) { cyl(s, 0.012, 0.012, 0.4, 0xc9a86a, -3 + i * 0.45, 1.14, -1.85); for (let k = 0; k < 3; k++) ball(s, 0.06, [0xf9a8d4, 0xf8fafc, 0x84cc16][k], -3 + i * 0.45, 1.05 + k * 0.11, -1.85); }
    box(s, 3.6, 0.9, 0.5, 0xc79a66, -1.8, 0.45, -1.85);
    for (let i = 0; i < 7; i++) ball(s, 0.22, mat(0xe63b2e, 0.6, { emissive: 0xa51c12, emissiveIntensity: 0.55 }), -5 + i * 1.7, 3.3, -3.8, 1, 1.3, 1);
    box(s, 0.3, 4.4, 0.3, 0xb91c1c, 3.4, 2.2, -6);
    box(s, 0.3, 4.4, 0.3, 0xb91c1c, 7, 2.2, -6);
    box(s, 4.8, 0.45, 0.7, 0xb91c1c, 5.2, 4.5, -6);
    return s;
  }
  if (id === 'boss_hokkaido_fox') {
    const s = stage({ top: '#8fb4dd', bottom: '#eef4fb', sun: [0xfff6e6, 1.7, [6, 5, 4]], hemi: [0xf1f5ff, 0x9fb0c8, 1.1], fog: [9, 40] });
    floor(s, 0xe9eef6);
    for (let i = 0; i < 24; i++) ball(s, 0.7 + rnd(i), 0xf4f7fc, (rnd(i + 1) - 0.5) * 24, -0.45, -3 - rnd(i + 2) * 12, 2, 0.5, 1.5);
    for (let i = 0; i < 16; i++) {
      const x = (rnd(i + 20) - 0.5) * 22;
      const z = -5 - rnd(i + 30) * 10;
      cyl(s, 0.12, 0.16, 0.6, 0x4b3524, x, 0.3, z, 8);
      for (let k = 0; k < 3; k++) add(s, new THREE.ConeGeometry(1.0 - k * 0.24, 1.1, 9), k === 2 ? 0xe9eef6 : 0x2f5a44, x, 1.0 + k * 0.62, z);
    }
    for (let i = 0; i < 11; i++) ball(s, 0.07, 0xc6d2e2, -0.8 + (i % 2) * 0.22, 0.005, 3.2 - i * 0.55, 1, 0.15, 1.4);
    return s;
  }
  const s = stage({ top: '#4bb8f0', bottom: '#d9f6ff', sun: [0xfff2cc, 2.8, [5, 9, 5]] });
  floor(s, 0xe8d5a4);
  const sea = add(s, new THREE.PlaneGeometry(80, 40), mat(0x1fa3c4, 0.1, { metalness: 0.3 }), 0, 0.03, -26, false);
  sea.rotation.x = -Math.PI / 2;
  for (let i = 0; i < 26; i++) add(s, new THREE.ConeGeometry(0.09 + rnd(i) * 0.1, 0.4 + rnd(i + 1) * 0.6, 6), [0xff7f6e, 0xffa25c, 0xf472b6, 0xfde68a][i % 4], (rnd(i + 2) - 0.5) * 9, 0.2, -1.5 - rnd(i + 3) * 4).rotation.z = (rnd(i + 4) - 0.5) * 0.8;
  for (const [x, z] of [[-4.5, -4], [5, -5]]) {
    cyl(s, 0.16, 0.24, 4.2, 0x7a5a36, x, 2.1, z, 10).rotation.z = x > 0 ? 0.16 : -0.16;
    for (let k = 0; k < 7; k++) {
      const leaf = ball(s, 0.55, 0x2f8a46, x * 0.93 + Math.cos(k * 0.9) * 0.8, 4.2, z + Math.sin(k * 0.9) * 0.8, 1.9, 0.12, 0.45);
      leaf.rotation.y = -k * 0.9;
      leaf.rotation.z = -0.28;
    }
  }
  for (let i = 0; i < 5; i++) ball(s, 0.17, 0x9a6b35, 1.1 + rnd(i) * 1.2, 0.14, -0.2 - rnd(i + 1) * 1.2);
  return s;
}
