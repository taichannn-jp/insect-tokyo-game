// 人生のムービーの撮影セット(追加分)。人は at の位置に立ち、背景は -z 側、カメラは +z 側。
// 返り値: { scene, at, axis(歩く向き), seats(備え付けの席), open(四方が開けた屋外), update(t) }
import * as THREE from 'three';
import { mat, add, box, cyl, ball, group } from './v12actors.js';
import * as base from './v12sets.js';

const rnd = (n) => {
  const s = Math.sin(n * 91.7 + 13.1) * 43758.5453;
  return s - Math.floor(s);
};

const SKY = {
  day: { top: '#72b0ff', bottom: '#e8f3ff', sun: [0xfff2d6, 2.3, [5, 9, 4]], hemi: [0xdbeafe, 0x6b5b47, 1.0], glass: 0xcfe6ff },
  dusk: { top: '#43508c', bottom: '#f39a5c', sun: [0xff9a5a, 2.2, [-8, 4, 6]], hemi: [0xd8c6ee, 0x4a3b32, 0.95], glass: 0xf6a96b },
  night: { top: '#0a1330', bottom: '#2c3c68', sun: [0xb6ccff, 1.35, [-3, 8, 7]], hemi: [0x93a4d6, 0x4a3f48, 1.5], glass: 0x14203f },
  dawn: { top: '#8ea8d8', bottom: '#f7c9a8', sun: [0xffd0a0, 1.7, [7, 4, 5]], hemi: [0xdde4f5, 0x5b4b44, 0.9], glass: 0xf3cdb4 }
};

const glow = (color, power = 1) => mat(color, 0.5, { emissive: color, emissiveIntensity: power });

const outdoors = (time, fog = [18, 70]) => base.stage({ ...SKY[time], fog });
// 屋内のセットには雨や雪を降らせない
const INDOOR = ['apartment', 'kitchen', 'library', 'office', 'hospital', 'factory', 'salon', 'classroom', 'cafe', 'shop', 'stage', 'wedding'];
const indoors = (time) => {
  const dim = time === 'night';
  return base.stage({ ...SKY[time], fog: null, sun: [dim ? 0xbfd0ff : SKY[time].sun[0], dim ? 0.5 : 1.5, [3, 6, 5]], hemi: [dim ? 0xffdfb8 : 0xf4efe6, 0x54453a, dim ? 0.75 : 1.05] });
};
const floor = (s, color, size = 80, rough = 0.95, y = 0) => {
  const m = add(s, new THREE.PlaneGeometry(size, size), mat(color, rough), 0, y, 0, false);
  m.rotation.x = -Math.PI / 2;
  return m;
};
const lamp = (s, color, power, x, y, z, dist = 8) => {
  const l = new THREE.PointLight(color, power, dist, 1.6);
  l.position.set(x, y, z);
  s.add(l);
};
function sign(s, text, w, h, x, y, z, bg, fg, px = 66) {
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
/** 後ろの壁と窓 */
function room(s, time, wall, floorColor) {
  floor(s, floorColor, 16, 0.65);
  box(s, 14, 4.4, 0.2, wall, 0, 2.2, -2.6);
  box(s, 14, 0.14, 0.06, 0x8b7355, 0, 0.07, -2.47);
  const glass = glow(SKY[time].glass, time === 'night' ? 0.35 : 0.8);
  for (const x of [-1.55]) {
    box(s, 1.55, 1.25, 0.05, 0x5b4636, x, 1.85, -2.48);
    box(s, 1.42, 1.12, 0.02, glass, x, 1.85, -2.45);
    box(s, 0.05, 1.12, 0.02, 0x5b4636, x, 1.85, -2.43);
  }
}
function cloth(s, x, y, z, w, h, color) {
  for (let i = 0; i < w / 0.22; i++) cyl(s, 0.12, 0.14, h, i % 2 ? color : color - 0x140000, x - w / 2 + i * 0.22, y, z, 8);
}
function water(s, color, w, d, x, y, z) {
  const m = add(s, new THREE.PlaneGeometry(w, d, 60, 30), mat(color, 0.12, { metalness: 0.35, flatShading: true }), x, y, z, false);
  m.rotation.x = -Math.PI / 2;
  const pos = m.geometry.attributes.position;
  const update = (t) => {
    for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(pos.getX(i) * 1.7 + t * 1.6) * 0.05 + Math.sin(pos.getY(i) * 2.3 + t * 2.1) * 0.04);
    pos.needsUpdate = true;
  };
  update(0);
  return update;
}
function skyline(s, time, z, count = 16, y0 = 0) {
  for (let i = 0; i < count; i++) {
    const h = 2 + rnd(i) * 5;
    const x = -16 + i * (32 / count) + rnd(i + 3);
    box(s, 1.6, h, 1.2, [0x5b6478, 0x6d6a72, 0x7a808f][i % 3], x, y0 + h / 2, z - rnd(i + 5) * 3);
    if (time === 'night' || time === 'dusk') for (let k = 0; k < 5; k++) box(s, 0.18, 0.22, 0.02, glow(0xffd27a, 1), x - 0.5 + (k % 3) * 0.5, y0 + 0.6 + rnd(i * 7 + k) * (h - 1), z - rnd(i + 5) * 3 + 0.62);
  }
}
function railing(s, z, w = 14, color = 0x8a909b) {
  box(s, w, 0.07, 0.08, color, 0, 1.02, z);
  box(s, w, 0.04, 0.05, color, 0, 0.55, z);
  for (let x = -w / 2; x <= w / 2; x += 0.55) box(s, 0.05, 1.02, 0.05, color, x, 0.51, z);
}
function bench(s, x, z, color = 0x7a5232) {
  box(s, 1.7, 0.07, 0.42, color, x, 0.46, z);
  box(s, 1.7, 0.36, 0.06, color, x, 0.82, z - 0.24);
  for (const dx of [-0.75, 0.75]) box(s, 0.08, 0.46, 0.38, 0x3a3f49, x + dx, 0.23, z);
}

const BUILD = {
  park: () => ({ scene: base.park(), at: [0, 0, 1.2], open: true }),
  classroom: () => ({ scene: base.classroom(), at: [0.2, 0, 2.35] }),
  office: () => ({ scene: base.office(), at: [0, 0, 1.15] }),
  cafe: () => ({ scene: base.cafe(), seats: [[-0.85, 0, Math.PI / 2], [0.85, 0, -Math.PI / 2]] }),
  shop: (time, job) => ({ scene: base.shop(job || 'お食事処'), at: [0, 0, -0.72], front: [0, 0, 1.15] }),
  field: () => ({ scene: base.field(), open: true }),
  street: (time) => ({ scene: base.street(time), axis: 'z', open: true }),

  apartment(time) {
    const s = indoors(time);
    room(s, time, 0xded2c0, 0xa9825a);
    box(s, 1.9, 0.42, 1.1, 0x6b7a93, 2.2, 0.21, -1.8);
    box(s, 0.6, 0.14, 1.0, 0xf1f5f9, 2.8, 0.49, -1.8);
    box(s, 0.9, 1.5, 0.35, 0x8a6240, 0.75, 0.75, -2.25);
    for (let i = 0; i < 18; i++) box(s, 0.07 + rnd(i) * 0.05, 0.26, 0.2, [0xb91c1c, 0x1d4ed8, 0x047857, 0xd9a520, 0x6d28d9][i % 5], 0.42 + (i % 6) * 0.13, 0.5 + Math.floor(i / 6) * 0.4, -2.12);
    cyl(s, 0.02, 0.02, 1.4, 0x3a3f49, -2.7, 0.7, -1.7);
    cyl(s, 0.14, 0.22, 0.26, glow(0xffd9a0, time === 'night' ? 1.2 : 0.3), -2.7, 1.5, -1.7);
    if (time === 'night' || time === 'dusk') lamp(s, 0xffc885, 5, -2.2, 1.6, -1.2);
    lamp(s, 0xfff0dd, 1.6, 0.6, 2.4, 1.2);
    return { scene: s };
  },

  kitchen(time) {
    const s = indoors(time);
    room(s, time, 0xe8e2d4, 0x8f7258);
    box(s, 3.6, 0.9, 0.6, 0xb08a62, -0.3, 0.45, -2.15);
    box(s, 3.7, 0.06, 0.66, 0xd9d9d6, -0.3, 0.93, -2.14);
    for (let i = 0; i < 5; i++) box(s, 0.66, 0.6, 0.34, 0xc9a176, -1.75 + i * 0.72, 2.75, -2.32);
    cyl(s, 0.19, 0.16, 0.2, 0x9aa0a8, 0.4, 1.07, -2.1);
    cyl(s, 0.12, 0.1, 0.14, 0xb91c1c, -0.2, 1.04, -2.1);
    box(s, 0.85, 1.8, 0.7, 0xe5e9ee, 2.3, 0.9, -2.1);
    box(s, 0.03, 0.5, 0.04, 0x9aa0a8, 1.97, 1.25, -1.73);
    for (let i = 0; i < 5; i++) {
      const steam = ball(s, 0.06 + i * 0.012, mat(0xffffff, 1, { transparent: true, opacity: 0.2 - i * 0.03 }), 0.4, 1.3 + i * 0.13, -2.1);
      steam.castShadow = false;
    }
    lamp(s, 0xffe4bd, 4, 0, 2.4, -0.4);
    return { scene: s, bench: true };
  },

  library(time) {
    const s = indoors(time);
    floor(s, 0x8d6b4a, 16, 0.6);
    box(s, 14, 4.4, 0.2, 0xcdbfa6, 0, 2.2, -2.8);
    for (const x0 of [-3.3, -1.1, 1.1, 3.3]) {
      box(s, 2.0, 2.6, 0.3, 0x6b4a30, x0, 1.3, -2.55);
      for (let row = 0; row < 5; row++) {
        box(s, 1.9, 0.04, 0.34, 0x4a2f1c, x0, 0.28 + row * 0.48, -2.5);
        for (let i = 0; i < 17; i++) box(s, 0.07, 0.26 + rnd(row * 31 + i + x0) * 0.13, 0.22, [0xb91c1c, 0x1d4ed8, 0x047857, 0xd9a520, 0x7c3aed, 0xe5e7eb][(i + row) % 6], x0 - 0.85 + i * 0.106, 0.45 + row * 0.48, -2.4);
      }
    }
    lamp(s, 0xffe4bd, 4, 0, 2.6, 0.6);
    return { scene: s };
  },

  rooftop(time) {
    const s = outdoors(time, [30, 90]);
    floor(s, 0x8f918f, 9);
    box(s, 9, 6, 9, 0x6d6a72, 0, -3.02, 0);
    floor(s, 0x4b4d55, 90, 0.95, -6);
    railing(s, -2.4, 9);
    skyline(s, time, -14, 18, -6);
    cyl(s, 0.8, 0.8, 1.2, 0x9aa0a8, -3.2, 1.3, -3.4);
    for (const dx of [-0.6, 0.6]) box(s, 0.1, 0.8, 0.1, 0x3a3f49, -3.2 + dx, 0.4, -3.4);
    box(s, 1.4, 0.9, 0.8, 0xc9ced6, 3.0, 0.45, -1.9);
    return { scene: s };
  },

  riverside(time) {
    const s = outdoors(time);
    floor(s, 0x6d9c45);
    const wave = water(s, 0x2f6f9f, 40, 7, 0, 0.04, -6.2);
    floor(s, 0x8f8672, 40, 0.95, 0.008).scale.set(1, 0.045, 1);
    for (let i = 0; i < 90; i++) cyl(s, 0.006, 0.016, 0.35 + rnd(i) * 0.5, 0x7a8f3a, (rnd(i + 1) - 0.5) * 16, 0.2, -2.4 - rnd(i + 2) * 0.5, 5).rotation.z = (rnd(i + 4) - 0.5) * 0.4;
    for (let x = -9; x <= 9; x += 3) base.tree(s, x + rnd(x + 40), -11 - rnd(x + 50) * 2, 3 + rnd(x) * 1.6);
    box(s, 24, 0.35, 0.8, 0x9a948a, 0, 2.1, -13);
    for (const x of [-7, 0, 7]) box(s, 0.6, 2.1, 0.6, 0x8a8580, x, 1.05, -13);
    return { scene: s, open: true, update: wave };
  },

  busstop(time) {
    const s = base.street(time);
    bench(s, 0, -0.36);
    for (const x of [-1.35, 1.35]) box(s, 0.08, 2.5, 0.08, 0x3a3f49, x, 1.25, -0.95);
    box(s, 3.0, 0.08, 1.3, 0x2f6f9f, 0, 2.52, -0.55);
    box(s, 2.7, 1.5, 0.03, mat(0xbfdcf0, 0.1, { transparent: true, opacity: 0.35 }), 0, 1.35, -0.98);
    cyl(s, 0.04, 0.04, 2.3, 0x9aa0a8, 1.9, 1.15, 0.1);
    sign(s, 'バス停', 0.6, 0.34, 1.9, 2.3, 0.13, '#1d4ed8', '#fff', 120);
    return { scene: s, seats: [[0, -0.02, 0]], keepSeat: true };
  },

  station(time) {
    const s = outdoors(time, [25, 70]);
    floor(s, 0x9a9ca3, 30);
    box(s, 30, 0.012, 0.22, 0xfacc15, 0, 0.012, -1.55);
    floor(s, 0x3f3a36, 30, 0.95, -0.4).position.z = -17;
    for (const z of [-2.5, -3.5]) box(s, 30, 0.08, 0.08, mat(0x9aa3b2, 0.25, { metalness: 0.85 }), 0, -0.1, z);
    for (const x of [-4.5, 4.5]) box(s, 0.22, 3.2, 0.22, 0x55606e, x, 1.6, -1.1);
    box(s, 14, 0.14, 2.6, 0x6b7280, 0, 3.25, -0.6);
    sign(s, 'ゆうなぎ駅', 1.6, 0.42, 0.9, 2.55, -1.1, '#f8fafc', '#14532d', 84);
    const train = group(s, -16, 0, -3);
    for (let c = 0; c < 3; c++) {
      box(train, 6.2, 2.0, 1.5, 0xd5dae2, c * 6.4, 1.25, 0);
      box(train, 6.22, 0.28, 1.52, 0x2f8a46, c * 6.4, 0.75, 0);
      for (let w = -2.4; w <= 2.4; w += 1.2) box(train, 0.85, 0.7, 0.03, glow(time === 'day' ? 0x9fc4e8 : 0xffe2a0, 0.8), c * 6.4 + w, 1.6, 0.76);
    }
    skyline(s, time, -12);
    return { scene: s, update: (t) => (train.position.x = -24 + ((t * 7) % 46)) };
  },

  bridge(time) {
    const s = outdoors(time, [25, 90]);
    box(s, 24, 0.3, 3.6, 0x8f9199, 0, -0.15, 0.2);
    railing(s, -1.3, 24, 0xb0483a);
    const wave = water(s, 0x2b6283, 90, 60, 0, -3.2, -20);
    for (const x of [-8, 8]) box(s, 0.9, 3.2, 2.2, 0x8a8580, x, -1.7, 0);
    skyline(s, time, -26, 20, -3.2);
    return { scene: s, update: wave };
  },

  shopfront(time, job) {
    const s = outdoors(time);
    floor(s, 0x8f8a80);
    box(s, 7, 3.6, 0.3, 0xd8c3a5, 0, 1.8, -1.7);
    box(s, 1.1, 2.1, 0.08, 0x5b3d26, 1.5, 1.05, -1.52);
    box(s, 0.9, 1.0, 0.03, glow(time === 'day' ? 0xbfe0ff : 0xffd9a0, 0.7), 1.5, 1.45, -1.46);
    box(s, 2.6, 1.3, 0.05, glow(time === 'day' ? 0xbfe0ff : 0xffd9a0, 0.6), -1.3, 1.55, -1.52);
    for (let i = 0; i < 9; i++) box(s, 0.44, 0.06, 0.9, i % 2 ? 0xf8fafc : 0xc2410c, -1.8 + i * 0.44, 2.62, -1.2).rotation.x = 0.35;
    sign(s, job || '商店', 2.6, 0.46, -0.1, 3.12, -1.52, '#3f2a1d', '#fff7e6', 64);
    for (let i = 0; i < 8; i++) {
      box(s, 0.3, 0.22, 0.3, 0x8a5a34, -2.4 + i * 0.34, 0.5, -1.3);
      ball(s, 0.11, [0xf59e0b, 0x84cc16, 0xef4444, 0xfde68a][i % 4], -2.4 + i * 0.34, 0.68, -1.3);
    }
    box(s, 2.9, 0.4, 0.4, 0x6b4a30, -1.2, 0.2, -1.3);
    base.tree(s, -4.6, -2.4, 3);
    base.tree(s, 4.6, -2.4, 3.4);
    if (time === 'night' || time === 'dusk') lamp(s, 0xffc885, 6, 0, 2.3, -0.7);
    return { scene: s };
  },

  festival() {
    const s = outdoors('night', [14, 50]);
    floor(s, 0x6b6258);
    for (const [x, name, color] of [[-3.1, 'りんご飴', 0xb91c1c], [0, '金魚すくい', 0x1d4ed8], [3.1, 'たこ焼き', 0xc2410c]]) {
      box(s, 2.2, 0.9, 0.7, 0x8a5a34, x, 0.45, -2.6);
      for (const dx of [-1.05, 1.05]) box(s, 0.08, 2.4, 0.08, 0x5b3d26, x + dx, 1.2, -2.3);
      box(s, 2.4, 0.12, 1.2, color, x, 2.45, -2.45);
      sign(s, name, 1.8, 0.36, x, 2.18, -1.85, '#fff7e6', '#7c2d12', 80);
      lamp(s, 0xffb070, 4, x, 1.9, -1.9, 6);
    }
    for (let i = 0; i < 16; i++) {
      ball(s, 0.13, glow(i % 2 ? 0xff5a36 : 0xffd27a, 1.1), -5.6 + i * 0.75, 3.05 - Math.sin((i / 15) * Math.PI) * 0.25, -1.4, 1, 1.25, 1);
      box(s, 0.76, 0.012, 0.012, 0x222222, -5.6 + i * 0.75, 3.22 - Math.sin((i / 15) * Math.PI) * 0.25, -1.4);
    }
    ball(s, 0.7, glow(0xfff4d0, 1), 7, 7.5, -20);
    lamp(s, 0xffcf9a, 5, 0, 2.6, 1.6, 9);
    lamp(s, 0xffe0c0, 6, -1.5, 2.2, 2.4, 9);
    return { scene: s, open: true };
  },

  snowtown(time) {
    const s = outdoors(time, [14, 55]);
    floor(s, 0xe9eef6);
    for (let i = 0; i < 6; i++) {
      const x = -9 + i * 3.6;
      const h = 1.7 + rnd(i) * 0.8;
      box(s, 2.6, h, 2, [0x8a6a52, 0x6b7a93, 0xa8927a][i % 3], x, h / 2, -6);
      box(s, 2.9, 0.25, 2.3, 0xf8fafc, x, h + 0.12, -6);
      for (const dx of [-0.6, 0.6]) box(s, 0.5, 0.45, 0.03, glow(0xffd27a, time === 'day' ? 0.2 : 0.9), x + dx, h * 0.55, -4.98);
    }
    for (let i = 0; i < 16; i++) ball(s, 0.4 + rnd(i) * 0.4, 0xf4f7fc, (i < 8 ? -1 : 1) * (3 + rnd(i + 1) * 3), -0.05, 2 - (i % 8) * 0.8, 1.4, 0.6, 1.2);
    for (const x of [-2.6, 2.6]) {
      cyl(s, 0.05, 0.07, 3, 0x3a3f49, x, 1.5, -1.8, 8);
      ball(s, 0.12, glow(0xfff0c0, 1.2), x, 3.05, -1.8);
      lamp(s, 0xffd27a, 5, x, 2.9, -1.5);
    }
    return { scene: s, open: true };
  },

  sea(time) {
    const s = outdoors(time, [30, 110]);
    floor(s, 0xdcc794);
    const wave = water(s, 0x1f8fb4, 90, 40, 0, 0.05, -23.5);
    for (let i = 0; i < 30; i++) ball(s, 0.04 + rnd(i) * 0.06, [0xf8fafc, 0xd9b89a, 0x9a8f80][i % 3], (rnd(i + 1) - 0.5) * 10, 0.02, -1 - rnd(i + 2) * 2, 1, 0.5, 1);
    ball(s, 1.1, glow(time === 'day' ? 0xfff6d0 : 0xffb05a, 1), -9, time === 'day' ? 9 : 2.2, -42);
    for (let i = 0; i < 4; i++) box(s, 0.5, 0.6 + rnd(i) * 0.5, 0.6, 0x77786f, 4.6 + i * 0.5, 0.25, -2.5 - i * 0.7).rotation.y = rnd(i);
    return { scene: s, open: true, update: wave };
  },

  stage(time) {
    const s = base.stage({ top: '#07070d', bottom: '#181022', sun: [0xfff0d8, 1.3, [2, 7, 6]], hemi: [0x8a7ab0, 0x2b1c14, 0.7], fog: null });
    floor(s, 0x8a5a34, 14, 0.45);
    for (let z = -2; z < 3; z += 0.45) box(s, 12, 0.006, 0.012, 0x5b3d26, 0, 0.004, z);
    cloth(s, 0, 2.2, -2.7, 9, 4.4, 0x8b1e2e);
    for (const x of [-4.3, 4.3]) cloth(s, x, 2.2, -1.2, 1.4, 4.4, 0x8b1e2e);
    for (let x = -3; x <= 3; x += 1) ball(s, 0.08, glow(0xffe2a0, 1.6), x, 0.05, 2.1, 1, 0.5, 1);
    lamp(s, 0xfff0d0, 8, 0, 3.2, 0.8, 8);
    lamp(s, 0x7c8cff, 4, -2.6, 2.4, 0.4, 7);
    return { scene: s };
  },

  ground(time) {
    const s = outdoors(time);
    floor(s, 0xb99a70);
    box(s, 12, 4.2, 2, 0xe8e2d0, -3, 2.1, -12);
    for (let r = 0; r < 3; r++) for (let i = 0; i < 8; i++) box(s, 0.9, 0.7, 0.04, glow(time === 'day' ? 0x6b86a3 : 0xffd27a, 0.3), -8 + i * 1.4, 0.9 + r * 1.2, -10.96);
    for (const x of [2.2, 5.2]) cyl(s, 0.06, 0.06, 2.2, 0xf8fafc, x, 1.1, -4.6);
    box(s, 3.1, 0.12, 0.12, 0xf8fafc, 3.7, 2.2, -4.6);
    for (const x of [-4.4, -3.4, -2.4]) box(s, 0.08, 1.6, 0.08, 0x3b82c4, x, 0.8, -3);
    box(s, 2.1, 0.08, 0.08, 0x3b82c4, -3.4, 1.6, -3);
    for (const x of [-9, -7, 8, 10]) base.tree(s, x, -8, 3.6 + rnd(x));
    for (let i = -6; i <= 6; i++) box(s, 0.7, 0.008, 0.07, 0xf8fafc, i * 0.9, 0.006, 1.7);
    return { scene: s, open: true };
  },

  mountain(time) {
    const s = outdoors(time, [30, 120]);
    ball(s, 7, 0x6b6a5a, 0, -6.95, 0, 1, 1, 1);
    for (let i = 0; i < 24; i++) ball(s, 0.18 + rnd(i) * 0.35, 0x86847a, (rnd(i + 1) - 0.5) * 6, -0.12, -1.3 - rnd(i + 2) * 2.4, 1.3, 0.7, 1);
    for (let i = 0; i < 9; i++) {
      const h = 8 + rnd(i) * 9;
      add(s, new THREE.ConeGeometry(7 + rnd(i + 2) * 3, h, 7), [0x4f6a7a, 0x5b7488, 0x6d879a][i % 3], -32 + i * 8, -12 + h / 2, -34 - rnd(i + 3) * 10, false);
    }
    for (let i = 0; i < 14; i++) ball(s, 1.4 + rnd(i), mat(0xffffff, 1, { transparent: true, opacity: 0.6 }), -22 + i * 3.4, -5.5 + rnd(i + 5), -18 - rnd(i + 6) * 8, 2.2, 0.55, 1);
    cyl(s, 0.03, 0.03, 1.2, 0x8a5a34, 1.7, 0.6, -1.2);
    sign(s, '山頂', 0.55, 0.28, 1.7, 1.2, -1.15, '#e8dcc0', '#3f2a1d', 130);
    return { scene: s };
  },

  hospital(time) {
    const s = indoors(time);
    room(s, time, 0xeef3f4, 0xc9d3d6);
    box(s, 2.1, 0.5, 1.0, 0xf8fafc, 2.0, 0.45, -1.8);
    box(s, 0.55, 0.14, 0.8, 0xdbeafe, 2.75, 0.77, -1.8);
    box(s, 0.08, 1.0, 1.04, 0x9aa0a8, 3.1, 0.55, -1.8);
    cyl(s, 0.015, 0.015, 1.9, 0x9aa0a8, 0.75, 0.95, -2.1);
    box(s, 0.18, 0.28, 0.06, mat(0xe0f2fe, 0.2, { transparent: true, opacity: 0.8 }), 0.75, 1.85, -2.1);
    cloth(s, -3.1, 1.3, -2.1, 1.3, 2.4, 0xa9d8c8);
    lamp(s, 0xf5fbff, 4, 0, 2.7, 0.2);
    return { scene: s };
  },

  shrine(time) {
    const s = outdoors(time);
    floor(s, 0xbdb6a6);
    box(s, 5.2, 2.2, 2.4, 0x8a5a34, 0, 1.1, -8);
    const roof = add(s, new THREE.ConeGeometry(4.6, 1.6, 4), 0x3f4752, 0, 3.0, -8);
    roof.rotation.y = Math.PI / 4;
    for (const x of [-1.5, 1.5]) box(s, 0.26, 3.1, 0.26, 0xb91c1c, x, 1.55, -3.6);
    box(s, 4.2, 0.26, 0.4, 0xb91c1c, 0, 3.15, -3.6);
    box(s, 3.3, 0.16, 0.24, 0xb91c1c, 0, 2.6, -3.6);
    for (const x of [-2.6, 2.6]) {
      cyl(s, 0.12, 0.18, 1.0, 0x9a968c, x, 0.5, -2.4);
      box(s, 0.42, 0.34, 0.42, 0x9a968c, x, 1.15, -2.4);
      box(s, 0.2, 0.18, 0.44, glow(0xffd27a, time === 'day' ? 0.15 : 1), x, 1.15, -2.4);
    }
    for (const [x, z, h] of [[-5, -5, 5], [5, -6, 5.6], [-8, -9, 6], [8, -8, 4.6]]) base.tree(s, x, z, h, time === 'dusk' ? 0xc96a2a : 0x3f7a35);
    return { scene: s };
  },

  factory(time) {
    const s = indoors(time);
    floor(s, 0x6d6f74, 16, 0.85);
    box(s, 14, 4.4, 0.2, 0x8a8f86, 0, 2.2, -2.9);
    for (const x of [-2.5, 2.2]) {
      box(s, 1.4, 1.2, 0.8, 0x3f6b7a, x, 0.6, -2.2);
      cyl(s, 0.28, 0.28, 0.7, 0x9aa0a8, x, 1.5, -2.2);
      ball(s, 0.05, glow(0xff5a36, 1.4), x + 0.55, 1.05, -1.78);
    }
    for (const y of [1.6, 2.4]) {
      box(s, 2.4, 0.06, 0.4, 0x4a4f58, 0, y, -2.55);
      for (let i = 0; i < 7; i++) box(s, 0.24, 0.2 + rnd(i + y) * 0.16, 0.3, [0xb8860b, 0x7a808f, 0x8a5a34][i % 3], -1 + i * 0.33, y + 0.17, -2.55);
    }
    for (let x = -5; x <= 5; x += 0.5) box(s, 0.25, 0.008, 0.1, 0xfacc15, x, 0.006, -1.55);
    lamp(s, 0xfff0d8, 4, 0, 2.8, 0.2);
    return { scene: s, bench: true };
  },

  ricefield(time) {
    const s = outdoors(time, [25, 90]);
    floor(s, 0x6e5a3a);
    const wave = water(s, 0x6f94a8, 40, 26, 0, 0.03, -15);
    const blade = new THREE.InstancedMesh(new THREE.ConeGeometry(0.035, 0.3, 4), mat(0x6aa838), 900);
    const o = new THREE.Object3D();
    for (let i = 0; i < 900; i++) {
      o.position.set((i % 45 - 22) * 0.42 + rnd(i) * 0.06, 0.18, -2.2 - Math.floor(i / 45) * 0.55);
      o.scale.setScalar(0.7 + rnd(i + 9) * 0.6);
      o.updateMatrix();
      blade.setMatrixAt(i, o.matrix);
    }
    s.add(blade);
    floor(s, 0x6d9c45, 80, 0.95, 0.06).scale.set(1, 0.045, 1);
    for (const x of [-18, -4, 12]) ball(s, 9, 0x4f7a45, x, -4.5, -40, 2, 1, 1).castShadow = false;
    base.tree(s, -7, -7, 3.6);
    return { scene: s, open: true, update: wave };
  },

  boat(time) {
    const s = outdoors(time, [30, 110]);
    const wave = water(s, 0x1f5f87, 100, 100, 0, -1.3, -10);
    box(s, 8, 0.3, 4.4, 0xa9825a, 0, -0.16, 0);
    box(s, 8.2, 1.1, 4.6, 0xe5e9ee, 0, -0.86, 0);
    for (let x = -3.8; x <= 3.8; x += 0.5) box(s, 0.012, 0.006, 4.3, 0x7a5a36, x, 0.004, 0);
    railing(s, -2.1, 8, 0xf8fafc);
    box(s, 1.6, 1.7, 1.2, 0xf1f5f9, -3.0, 0.85, -1.4);
    box(s, 1.3, 0.5, 0.04, glow(0x9fc4e8, 0.5), -3.0, 1.25, -0.78);
    cyl(s, 0.06, 0.06, 3.4, 0x9aa0a8, 2.9, 1.7, -1.7);
    box(s, 0.7, 0.42, 0.03, 0xef4444, 3.25, 3.1, -1.7);
    ball(s, 0.3, 0xf97316, 1.9, 0.3, -1.8);
    for (const [x, z] of [[-14, -30], [16, -40]]) box(s, 9, 1.6, 4, 0x4f6a5a, x, -0.8, z);
    return { scene: s, update: wave };
  },

  harbor(time) {
    const s = outdoors(time, [30, 110]);
    box(s, 16, 1.4, 4.6, 0x8a8580, 0, -0.7, 0.4);
    const wave = water(s, 0x24587a, 100, 60, 0, -0.9, -25);
    for (const x of [-3, -1, 1, 3]) cyl(s, 0.12, 0.16, 0.36, 0x262b33, x, 0.18, -1.7);
    for (const x of [-12, 9]) {
      for (const dx of [-1.2, 1.2]) box(s, 0.3, 7, 0.3, 0xc2410c, x + dx, 3, -20);
      box(s, 8, 0.4, 0.4, 0xc2410c, x + 2, 6.6, -20);
      box(s, 0.05, 2.2, 0.05, 0x222222, x + 4.6, 5.4, -20);
    }
    box(s, 11, 1.6, 2.6, 0x1f2937, -1, -0.1, -14);
    box(s, 3, 1.4, 2, 0xf1f5f9, -4, 1.3, -14);
    for (let i = 0; i < 9; i++) box(s, 0.95, 0.7, 1.4, [0xb91c1c, 0x1d4ed8, 0x047857, 0xd9a520][i % 4], -1.4 + (i % 5) * 1.05, 1.05 + Math.floor(i / 5) * 0.72, -14);
    return { scene: s, update: wave };
  },

  balcony(time) {
    const s = outdoors(time, [30, 100]);
    floor(s, 0x4b4d55, 90, 0.95, -7);
    box(s, 5, 0.2, 2.8, 0xbfc4cc, 0, -0.1, 0);
    railing(s, -1.2, 5, 0x6b7280);
    skyline(s, time, -15, 18, -7);
    for (let i = 0; i < 6; i++) {
      const x = i < 3 ? -2.3 + i * 0.34 : 1.6 + (i - 3) * 0.34;
      cyl(s, 0.14, 0.1, 0.24, 0xb45309, x, 0.12, -0.85);
      for (let k = 0; k < 6; k++) ball(s, 0.08, 0x3f7a35, x + Math.sin(k * 2) * 0.08, 0.3 + k * 0.05, -0.85 + Math.cos(k * 2) * 0.08);
      if (i % 2) ball(s, 0.05, 0xef4444, x, 0.55, -0.8);
    }
    return { scene: s };
  },

  wedding() {
    const s = base.stage({ top: '#cfe0f5', bottom: '#fff4e6', sun: [0xfff2dc, 1.7, [4, 7, 5]], hemi: [0xffffff, 0x9a8a78, 1.15], fog: null });
    floor(s, 0xe9e2d6, 16, 0.35);
    box(s, 1.3, 0.008, 6, 0xb91c3c, 0, 0.006, 1);
    box(s, 14, 4.4, 0.2, 0xf5efe3, 0, 2.2, -2.8);
    for (const x of [-1.6, 0, 1.6]) box(s, 0.9, 2.0, 0.03, glow([0xfbbf24, 0x93c5fd, 0xf9a8d4][Math.round(x / 1.6) + 1], 0.5), x, 2.1, -2.68);
    for (let i = 0; i <= 20; i++) {
      const a = (i / 20) * Math.PI;
      ball(s, 0.14, [0xf8fafc, 0xfbcfe8, 0x86a35a][i % 3], Math.cos(a) * 1.5, 0.6 + Math.sin(a) * 2.0, -1.4);
    }
    for (const x of [-1.5, 1.5]) box(s, 0.1, 0.6, 0.1, 0x86a35a, x, 0.3, -1.4);
    for (const x of [-2.9, 2.9]) for (const z of [-0.4, 0.9]) bench(s, x, z, 0xf1ede4);
    return { scene: s };
  },

  salon(time) {
    const s = indoors(time);
    room(s, time, 0xe6e1e8, 0x6b5b4a);
    for (const x of [0.6, 1.9]) {
      box(s, 0.8, 1.4, 0.05, 0x3a3f49, x, 1.55, -2.46);
      box(s, 0.7, 1.3, 0.02, mat(0xcfe0ee, 0.05, { metalness: 0.85 }), x, 1.55, -2.43);
      box(s, 0.9, 0.06, 0.3, 0x8a6240, x, 0.8, -2.34);
      for (let i = 0; i < 4; i++) cyl(s, 0.035, 0.035, 0.18, [0xf472b6, 0x38bdf8, 0xfbbf24][i % 3], x - 0.3 + i * 0.2, 0.92, -2.34);
    }
    lamp(s, 0xfff0e6, 4, 0, 2.6, 0.3);
    return { scene: s, bench: true };
  }
};

/** 名前と時間からセットを作る */
export function makeSet(name, time, job) {
  const made = (BUILD[name] || BUILD.street)(time, job);
  return { at: [0, 0, 0], axis: 'x', indoor: INDOOR.includes(name), ...made };
}

/** 雨・雪・花びら */
export function weather(scene, kind, at) {
  if (!['rain', 'snow', 'petal'].includes(kind)) return null;
  const n = kind === 'rain' ? 650 : kind === 'snow' ? 500 : 130;
  const geo = kind === 'rain' ? new THREE.BoxGeometry(0.006, 0.22, 0.006) : kind === 'snow' ? new THREE.SphereGeometry(0.016, 6, 5) : new THREE.PlaneGeometry(0.06, 0.04);
  const color = kind === 'rain' ? 0xc7ddff : kind === 'snow' ? 0xffffff : 0xffc2d6;
  const inst = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: kind === 'rain' ? 0.5 : 0.95, side: THREE.DoubleSide }), n);
  inst.frustumCulled = false;
  scene.add(inst);
  const o = new THREE.Object3D();
  const speed = kind === 'rain' ? 6.5 : kind === 'snow' ? 0.55 : 0.4;
  return (t) => {
    for (let i = 0; i < n; i++) {
      const y = ((((rnd(i) * 4 - t * speed * (0.8 + rnd(i + 2) * 0.4)) % 4) + 4) % 4);
      const sway = kind === 'rain' ? 0 : Math.sin(t * 1.4 + i) * 0.14;
      o.position.set(at[0] + (rnd(i + 11) - 0.5) * 10 + sway, y, at[2] - 4 + rnd(i + 23) * 6.5);
      o.rotation.set(kind === 'petal' ? t * 2 + i : 0, kind === 'petal' ? t + i : 0, kind === 'rain' ? 0.08 : 0);
      o.updateMatrix();
      inst.setMatrixAt(i, o.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  };
}
