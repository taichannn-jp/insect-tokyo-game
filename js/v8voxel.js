// V8 追記2: 人と車のボクセル造形。1マス単位で面を刻み、色をわずかに揺らして粒を出す。
// 形は部品ごとに1メッシュへ結合し、同じ見た目は使い回す(描画呼び出しを増やさない)。
import * as THREE from 'three';

const MAT = new THREE.MeshLambertMaterial({ vertexColors: true });
const GLASS = new THREE.MeshLambertMaterial({ color: 0xa9d4ef, transparent: true, opacity: 0.3, depthWrite: false });
export const INDOOR = new THREE.MeshBasicMaterial({ vertexColors: true, color: 0xd8d2c6 }); // 店内は照明が点いている扱い
export const DAYLIT = MAT;
const LIGHT = new THREE.MeshBasicMaterial({ vertexColors: true });
const cache = new Map();

// 面の定義: 法線の軸, 向き, 面内の2軸
const FACES = [
  [0, 1, 2, 1],
  [0, -1, 2, 1],
  [1, 1, 0, 2],
  [1, -1, 0, 2],
  [2, 1, 0, 1],
  [2, -1, 0, 1]
];
const SHADE = [0.9, 0.86, 1.06, 0.72, 0.98, 0.82];

/** boxes: [x, y, z, 幅, 高さ, 奥行, 色, 刻み] (単位はマス。x/z は中心、y は下端) */
function voxelGeometry(boxes, unit) {
  const pos = [];
  const col = [];
  const nor = [];
  const c = new THREE.Color();
  for (const [bx, by, bz, w, h, d, color, step = 1] of boxes) {
    const size = [w, h, d];
    const min = [bx - w / 2, by, bz - d / 2];
    FACES.forEach(([axis, dir, ua, va], fi) => {
      const nu = Math.max(1, Math.round(size[ua] / step));
      const nv = Math.max(1, Math.round(size[va] / step));
      for (let i = 0; i < nu; i++) {
        for (let j = 0; j < nv; j++) {
          const corner = (du, dv) => {
            const p = [0, 0, 0];
            p[axis] = min[axis] + (dir > 0 ? size[axis] : 0);
            p[ua] = min[ua] + ((i + du) * size[ua]) / nu;
            p[va] = min[va] + ((j + dv) * size[va]) / nv;
            return p;
          };
          const q = [corner(0, 0), corner(1, 0), corner(1, 1), corner(0, 1)];
          // 表向きになる並び順を外積で決める
          const e1 = [q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2]];
          const e2 = [q[2][0] - q[0][0], q[2][1] - q[0][1], q[2][2] - q[0][2]];
          const cross = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
          const order = Math.sign(cross[axis]) === dir ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
          const s = Math.sin((i + 1) * 12.9898 + (j + 1) * 78.233 + (fi + bx + by) * 37.71) * 43758.5453;
          c.setHex(color).multiplyScalar(SHADE[fi] * (0.93 + (s - Math.floor(s)) * 0.14));
          const n = [0, 0, 0];
          n[axis] = dir;
          for (const k of order) {
            pos.push(q[k][0] * unit, q[k][1] * unit, q[k][2] * unit);
            nor.push(...n);
            col.push(c.r, c.g, c.b);
          }
        }
      }
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeBoundingSphere();
  return g;
}

export function voxelMesh(key, boxes, unit, mat = MAT) {
  let g = cache.get(key);
  if (!g) cache.set(key, (g = voxelGeometry(boxes, unit)));
  return new THREE.Mesh(g, mat);
}

/* ───────── 人 ───────── */

const PU = 1.86 / 42; // 1マス(身長約42マス)
const SKIN = [0xf2c9a5, 0xe0ac84, 0xf7d9bf, 0xc98e66];
const HAIR = [0x221a15, 0x3b2a1e, 0x0f0f12, 0x6b4a2e, 0x8d8f94, 0xd8d8da];

/**
 * opts: { seed, color(服), outfit: suit|tee|hoodie|apron|skirt|work|uniform,
 *         body: normal|slim|stout|tall|elder|child, hair: short|bob|long|bald|cap|bun,
 *         tired, glasses, item: none|bag|phone|shopping|cane }
 */
export function buildVoxelHuman(opts = {}) {
  const seed = opts.seed ?? 1;
  const r = (n) => {
    const s = Math.sin((seed + 1) * 12.9898 + n * 78.233) * 43758.5453;
    return s - Math.floor(s);
  };
  const pick = (list, n) => list[Math.floor(r(n) * list.length)];
  const body = opts.body || pick(['normal', 'normal', 'slim', 'stout', 'tall'], 1);
  const elder = body === 'elder';
  const outfit = opts.outfit || pick(['suit', 'tee', 'hoodie', 'skirt', 'work', 'uniform'], 2);
  const hair = opts.hair || (elder ? pick(['bald', 'short', 'bun'], 3) : pick(['short', 'bob', 'long', 'cap', 'bun', 'short'], 3));
  const skin = pick(SKIN, 4);
  const hairColor = elder ? pick([0x8d8f94, 0xd8d8da], 5) : pick(HAIR.slice(0, 4), 5);
  const color = opts.color ?? pick([0x2b6cb0, 0x1e293b, 0xb45309, 0x047857, 0x9f1239, 0x6d28d9, 0x475569], 6);
  const tired = opts.tired ?? r(7) < 0.45;
  const glasses = opts.glasses ?? r(8) < 0.25;
  const item = opts.item ?? (elder ? 'cane' : pick(['none', 'bag', 'phone', 'shopping', 'none'], 9));
  const tw = body === 'stout' ? 13 : body === 'slim' ? 8 : 10;
  const td = body === 'stout' ? 8 : body === 'slim' ? 4 : 5;
  const legH = body === 'tall' ? 18 : 16;
  const torsoH = body === 'tall' ? 14 : 13;
  const pants = outfit === 'suit' ? 0x1f2430 : outfit === 'work' ? 0x3f4a3a : outfit === 'uniform' ? 0x24324a : pick([0x2d3748, 0x33415c, 0x6b5b47, 0x1f2937], 10);
  const id = `h|${body}|${outfit}|${hair}|${skin}|${hairColor}|${color}|${tired}|${glasses}|${item}`;

  const root = new THREE.Group();
  const upper = new THREE.Group();
  upper.position.y = legH * PU;
  root.add(upper);

  // 胴
  const torso = [[0, 0, 0, tw, torsoH, td, color]];
  const fz = td / 2 + 0.1;
  if (outfit === 'suit') {
    torso.push([0, 6, fz, 3, torsoH - 6, 0.2, 0xf1f5f9], [0, 5, fz + 0.1, 1, torsoH - 6, 0.3, r(11) < 0.5 ? 0x9f1239 : 0x1d4ed8]);
    torso.push([-2.2, 6, fz, 1.2, torsoH - 6, 0.4, color], [2.2, 6, fz, 1.2, torsoH - 6, 0.4, color]);
  } else if (outfit === 'hoodie') {
    torso.push([0, 2, fz, tw - 4, 4, 0.3, color], [0, torsoH - 2, -td / 2 - 1, tw - 2, 4, 2, color]);
    torso.push([-1, torsoH - 5, fz, 0.5, 4, 0.3, 0xe5e7eb], [1, torsoH - 5, fz, 0.5, 4, 0.3, 0xe5e7eb]);
  } else if (outfit === 'apron') {
    torso.push([0, -4, fz + 0.2, tw - 3, torsoH, 0.4, 0xe8dcc2], [0, torsoH - 4, fz + 0.5, 3, 2, 0.2, 0x8a5a3a]);
  } else if (outfit === 'skirt') {
    torso.push([0, -6, 0, tw + 2, 7, td + 1.5, pants], [0, torsoH - 1, fz, 4, 1, 0.3, 0xf1f5f9]);
  } else if (outfit === 'work') {
    torso.push([0, 4, 0, tw + 0.3, 1, td + 0.3, 0xfde047], [0, 8, 0, tw + 0.3, 1, td + 0.3, 0xe5e7eb]);
  } else if (outfit === 'uniform') {
    torso.push([0, torsoH - 2, fz, 5, 2, 0.3, 0xf8fafc]);
    for (let i = 0; i < 4; i++) torso.push([0, 1.5 + i * 2.4, fz, 0.8, 0.8, 0.4, 0xd4af37]);
  } else {
    torso.push([0, torsoH - 1, fz, 3, 1, 0.3, skin], [0, 5, fz, 4, 3, 0.2, 0xf8fafc]);
  }
  torso.push([0, -0.2, 0, tw + 0.4, 1, td + 0.4, 0x171717], [0, torsoH, 0, 3, 1.5, 3, skin]);
  upper.add(voxelMesh(`${id}|torso`, torso, PU));

  // 頭(顔は +z)
  const hy = torsoH + 1;
  const head = [[0, hy, 0, 8, 9, 8, skin]];
  const f = 4.1;
  for (const s of [-1, 1]) {
    head.push([s * 1.9, hy + 4.5, f, 1.6, 1.4, 0.25, 0xf8fafc], [s * (1.9 - 0.2), hy + 4.5, f + 0.15, 0.8, tired ? 0.8 : 1.4, 0.25, 0x14141a]);
    head.push([s * 1.9, hy + (tired ? 6 : 6.4), f, 2.2, 0.6, 0.3, hairColor]);
    if (tired) head.push([s * 1.9, hy + 3.6, f, 1.8, 0.7, 0.2, 0x8f6b73]);
    head.push([s * 4.4, hy + 3.5, 0, 0.9, 2.4, 1.6, skin]);
    if (glasses) head.push([s * 1.9, hy + 5.9, f + 0.4, 2.8, 0.4, 0.3, 0x111827], [s * 1.9, hy + 3.9, f + 0.4, 2.8, 0.4, 0.3, 0x111827], [s * 3.2, hy + 4.3, f + 0.4, 0.4, 1.8, 0.3, 0x111827]);
  }
  head.push([0, hy + 2.8, f + 0.3, 1, 1.6, 0.8, skin]);
  head.push([0, hy + 1.3, f, tired ? 2.4 : 3, 0.7, 0.25, 0x8a3b3b]);
  if (tired) head.push([-1.5, hy + 0.8, f, 0.7, 0.6, 0.2, 0x8a3b3b], [1.5, hy + 0.8, f, 0.7, 0.6, 0.2, 0x8a3b3b]);
  if (hair === 'bald') {
    head.push([0, hy + 3, -4.2, 8.6, 3, 1, hairColor], [-4.2, hy + 4, -1, 0.8, 2.5, 5, hairColor], [4.2, hy + 4, -1, 0.8, 2.5, 5, hairColor]);
  } else if (hair === 'cap') {
    head.push([0, hy + 7.5, 0, 8.8, 2.5, 8.8, color === 0x1e293b ? 0x9f1239 : 0x1e293b], [0, hy + 7.5, 5.6, 6, 0.8, 3, 0x1e293b], [0, hy + 4, -4.2, 8.6, 4, 1, hairColor]);
  } else {
    head.push([0, hy + 7.6, 0, 8.8, 2.2, 8.8, hairColor], [0, hy + 3, -4.2, 8.8, 6, 1.2, hairColor]);
    head.push([-4.2, hy + 4.5, -1, 1, 4, 6, hairColor], [4.2, hy + 4.5, -1, 1, 4, 6, hairColor]);
    head.push([-1.5, hy + 7, f, 5, 1.2, 0.8, hairColor]);
    if (hair === 'bob') head.push([-4.4, hy + 1, -0.5, 1.2, 6, 6, hairColor], [4.4, hy + 1, -0.5, 1.2, 6, 6, hairColor]);
    if (hair === 'long') head.push([0, hy - 6, -4.6, 8.4, 10, 1.6, hairColor]);
    if (hair === 'bun') head.push([0, hy + 7.5, -5.5, 3.5, 3.5, 3, hairColor]);
  }
  upper.add(voxelMesh(`${id}|head`, head, PU));

  const limbs = { legs: [], arms: [] };
  for (const s of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(s * (tw / 4) * PU, legH * PU, 0);
    const lw = body === 'stout' ? 5 : body === 'slim' ? 3 : 4;
    leg.add(voxelMesh(`${id}|leg`, [
      [0, -legH + 2, 0, lw, legH - 2, lw, pants],
      [0, -legH, 0.8, lw + 0.4, 2, lw + 2, outfit === 'suit' ? 0x141414 : 0x5b4636],
      [0, -legH, 0.8, lw + 0.8, 0.6, lw + 2.4, 0x2a2a2a]
    ], PU));
    root.add(leg);
    limbs.legs.push(leg);

    const arm = new THREE.Group();
    arm.position.set(s * (tw / 2 + 1.7) * PU, (torsoH - 1) * PU, 0);
    const sleeve = outfit === 'tee' || outfit === 'apron' ? 5 : 10;
    const boxes = [
      [0, -sleeve, 0, 3, sleeve + 1, 3.4, color],
      [0, -11.5, 0, 2.6, 11.5 - sleeve, 2.8, skin],
      [0, -13.5, 0, 2.8, 2.2, 2.6, skin]
    ];
    if (s === 1) {
      if (item === 'bag') boxes.push([0.6, -20, 0, 2.5, 6, 8, 0x3a2b20], [0.6, -14, 0, 0.8, 1.4, 3, 0x1a1a1a]);
      if (item === 'phone') boxes.push([0, -15.2, 1.4, 2.2, 3.6, 0.6, 0x111827], [0, -14.8, 1.8, 1.8, 2.8, 0.2, 0x7dd3fc]);
      if (item === 'shopping') boxes.push([0.4, -21, 0, 4.5, 7, 5.5, 0xf1f5f9], [0.4, -15, 1.5, 1, 2, 1, 0x4ade80]);
      if (item === 'cane') boxes.push([0, -legH - torsoH + 3.5, 1.8, 0.9, legH + torsoH - 15, 0.9, 0x6b4a2e]);
    }
    arm.add(voxelMesh(`${id}|arm${s === 1 ? 'R' : 'L'}`, boxes, PU));
    upper.add(arm);
    limbs.arms.push(arm);
  }
  if (elder) upper.rotation.x = 0.24;
  root.userData.rightArm = limbs.arms[1];
  root.limbs = limbs;
  root.upper = upper;
  if (body === 'child') root.scale.setScalar(0.66);
  return root;
}

/* ───────── 車 ───────── */

const CU = 2.2 / 44; // 1マス(全長約44マス)

/**
 * type: sedan|taxi|police|kei(荷台つき軽トラ)|van|bus|truck
 * 返り値の userData.seats は車体ローカル座標の [x,y,z](屋根・車内・荷台)。wheels は回転させる車輪。
 */
export function buildVoxelCar(type = 'sedan', color = 0x2563eb) {
  const id = `c|${type}|${color}`;
  const root = new THREE.Group();
  const big = type === 'bus' || type === 'truck';
  const W = big ? 24 : type === 'kei' ? 19 : 22;
  const L = type === 'kei' ? 40 : 44;
  const half = L / 2;
  const floor = 5;
  const trim = 0x2a2f38;
  const paint = type === 'police' ? 0x1b1d22 : type === 'taxi' ? 0xf2b51d : color;
  const body = [];
  const glass = [];
  const lamps = [];
  const seats = {};
  const pillar = (x, z, y, h) => body.push([x, y, z, 1.4, h, 1.6, paint]);
  const windows = (z0, z1, y, h, w) => {
    const len = z1 - z0;
    const mid = (z0 + z1) / 2;
    for (const s of [-1, 1]) glass.push([s * (w / 2 - 0.4), y, mid, 0.4, h, len, 0xffffff, 8]);
    glass.push([0, y, z1, w - 1.6, h, 0.4, 0xffffff, 8], [0, y, z0, w - 1.6, h, 0.4, 0xffffff, 8]);
  };
  // 床と下回り
  body.push([0, floor - 1.5, 0, W - 2, 1.5, L - 2, trim, 2]);
  const interior = (z, y) => {
    for (const x of [-W / 4, W / 4]) body.push([x, y, z - 4, 6, 2, 5, 0x5b4636], [x, y + 2, z - 6.5, 6, 6, 1.6, 0x5b4636]);
    body.push([0, y + 2, z + 3.5, W - 4, 2.5, 2.5, 0x111418]);
    // 運転席の人とハンドル
    const dx = -W / 4;
    body.push([dx, y + 2, z - 4.6, 5, 5, 3, 0x334e7a], [dx, y + 7, z - 4.4, 3.6, 3.8, 3.6, 0xf2c9a5], [dx, y + 10.4, z - 4.6, 4, 1.2, 4, 0x221a15]);
    body.push([dx - 0.8, y + 8.8, z - 2.5, 0.7, 0.6, 0.3, 0x14141a], [dx + 0.8, y + 8.8, z - 2.5, 0.7, 0.6, 0.3, 0x14141a]);
    body.push([dx, y + 4, z - 0.6, 5, 0.8, 1, 0x0f0f12], [dx, y + 2, z - 0.6, 1, 2, 1, 0x0f0f12], [dx - 2.6, y + 4.5, z - 2.5, 1.2, 1.2, 4, 0x334e7a], [dx + 2.6, y + 4.5, z - 2.5, 1.2, 1.2, 4, 0x334e7a]);
    body.push([W / 4, y + 4.5, z + 3.5, 2.4, 1.6, 0.4, 0x38bdf8]);
  };

  if (type === 'bus') {
    body.push([0, floor, 0, W, 8, L, paint, 2], [0, floor + 18, 0, W, 3, L, 0xf1f5f9, 2], [0, floor + 8, 0, W + 0.2, 1, L + 0.2, 0xf8fafc, 2]);
    for (let z = -half + 1; z <= half - 1; z += 7) for (const s of [-1, 1]) pillar(s * (W / 2 - 0.7), z, floor + 8, 10);
    windows(-half + 0.4, half - 0.4, floor + 9, 9, W);
    for (let z = -half + 6; z < half - 10; z += 7) for (const x of [-7, 7]) body.push([x, floor + 8, z, 6, 3, 3, 0x3b5b8c], [x, floor + 11, z - 1.2, 6, 4, 1, 0x3b5b8c]);
    body.push([-6, floor + 8, half - 5, 5, 6, 3, 0x334e7a], [-6, floor + 14, half - 5, 3.6, 3.6, 3.6, 0xf2c9a5]);
    seats.roof = [0, floor + 21, 0];
    seats.cabin = [6, floor + 11.5, -4];
  } else if (type === 'truck' || type === 'kei') {
    const cabLen = type === 'kei' ? 13 : 12;
    const cz = half - cabLen / 2;
    body.push([0, floor, cz, W, 6, cabLen, paint]);
    for (const s of [-1, 1]) {
      pillar(s * (W / 2 - 0.7), half - 1, floor + 6, 10);
      pillar(s * (W / 2 - 0.7), half - cabLen + 1, floor + 6, 10);
    }
    body.push([0, floor + 16, cz, W, 1.8, cabLen, paint]);
    windows(half - cabLen + 1, half - 0.6, floor + 6, 10, W);
    interior(cz + 1, floor + 1);
    seats.cabin = [W / 4, floor + 4.5, cz - 3];
    const bz = -half + (L - cabLen - 1) / 2;
    const blen = L - cabLen - 1;
    if (type === 'kei') {
      // 開いた荷台と積み荷(野菜の箱・藁・シート)
      body.push([0, floor, bz, W, 1.4, blen, 0x9aa3ad], [-W / 2 + 0.6, floor + 1.4, bz, 1.2, 4, blen, paint], [W / 2 - 0.6, floor + 1.4, bz, 1.2, 4, blen, paint]);
      body.push([0, floor + 1.4, -half + 0.6, W, 4, 1.2, paint], [0, floor + 1.4, half - cabLen - 1.6, W, 4, 1.2, paint]);
      for (const [x, z] of [[-5, -half + 6], [4, -half + 7], [-4, -half + 14]]) {
        body.push([x, floor + 1.4, z, 7, 4, 6, 0xc8955a], [x - 1.5, floor + 5.4, z, 2.6, 1.8, 2.6, 0x4ade80], [x + 1.6, floor + 5.4, z + 1, 2.4, 1.8, 2.4, 0xef4444]);
      }
      body.push([5, floor + 1.4, -half + 17, 6, 2.5, 8, 0xd9b95c], [1, floor + 1.4, -half + 21, 8, 1, 5, 0x2563eb]);
      seats.bed = [3, floor + 1.6, -half + 12];
    } else {
      body.push([0, floor + 1, bz, W + 1, 20, blen, 0xe2e8f0, 2], [0, floor + 9, bz, W + 1.3, 3, blen + 0.3, paint, 2]);
      seats.bed = [0, floor + 21.2, bz];
    }
    seats.roof = [0, floor + 17.8, cz];
  } else {
    const van = type === 'van';
    body.push([0, floor, 0, W, 6, L, paint, 1.4]);
    body.push([0, floor + 6, half - 6, W - 1, 1.2, 11, paint]);
    const z0 = van ? -half + 0.6 : -half + 10;
    const z1 = half - 13;
    for (const s of [-1, 1]) for (const z of [z0 + 0.6, (z0 + z1) / 2, z1 - 0.6]) pillar(s * (W / 2 - 1), z, floor + 6, 8.5);
    body.push([0, floor + 14.5, (z0 + z1) / 2, W - 1, 1.6, z1 - z0 + 1, type === 'police' ? 0xf1f5f9 : paint]);
    windows(z0, z1, floor + 6, 8.5, W - 1);
    interior(z1 - 5, floor + 0.5);
    for (const x of [-5, 5]) body.push([x, floor + 3, z0 + 3, 8, 3, 4, 0x5b4636], [x, floor + 6, z0 + 1.4, 8, 5, 1.2, 0x5b4636]);
    if (type === 'police') body.push([0, floor, 0, W + 0.2, 3, L + 0.2, 0xf1f5f9, 2], [-3, floor + 16.1, (z0 + z1) / 2, 5, 2, 3, 0xdc2626], [3, floor + 16.1, (z0 + z1) / 2, 5, 2, 3, 0xdc2626]);
    if (type === 'taxi') lamps.push([0, floor + 16.1, (z0 + z1) / 2, 7, 2.6, 3, 0xfff1a8]);
    seats.roof = [0, floor + 16.2 + (type === 'taxi' || type === 'police' ? 2.6 : 0), (z0 + z1) / 2 - 3];
    seats.cabin = [W / 4, floor + 4, z1 - 9];
    if (!van) seats.bed = [0, floor + 6.2, -half + 5]; // 後ろのトランクの上
  }
  // ドアの筋・取っ手・ミラー・灯火・ナンバー
  for (const s of [-1, 1]) {
    body.push([s * (W / 2 + 0.05), floor + 1, 3, 0.2, 5, 0.5, trim], [s * (W / 2 + 0.05), floor + 1, -8, 0.2, 5, 0.5, trim]);
    body.push([s * (W / 2 + 0.2), floor + 4.2, -1, 0.4, 0.8, 2.6, 0xcbd5e1], [s * (W / 2 + 1.1), floor + 6.5, half - 13, 2, 2, 1.4, trim]);
    lamps.push([s * (W / 2 - 3.5), floor + 2.5, half + 0.2, 4, 2.2, 0.4, 0xfff7d1], [s * (W / 2 - 3), floor + 2.5, -half - 0.2, 3.4, 2, 0.4, 0xff3b30]);
  }
  body.push([0, floor, half + 0.3, W - 1, 2, 0.6, trim], [0, floor, -half - 0.3, W - 1, 2, 0.6, trim]);
  body.push([0, floor + 0.2, half + 0.7, 6, 1.8, 0.3, 0xf8fafc], [0, floor + 0.2, -half - 0.7, 6, 1.8, 0.3, 0xf8fafc]);
  body.push([0, floor + 2.6, half + 0.2, W - 12, 1.8, 0.3, 0x111418]);

  root.add(voxelMesh(`${id}|body`, body, CU));
  root.add(voxelMesh(`${id}|lamp`, lamps, CU, LIGHT));
  if (glass.length) root.add(voxelMesh(`${id}|glass`, glass, CU, GLASS));

  // 車輪(段々の丸とホイール)
  const tire = [
    [0, -5, 0, 3.6, 10, 5, 0x17181c], [0, -2.5, 0, 3.6, 5, 10, 0x17181c], [0, -4, 0, 3.6, 8, 8, 0x17181c],
    [0, -2, 0, 4.2, 4, 4, 0xcbd5e1], [0, -0.6, 0, 4.6, 1.2, 1.2, 0x475569]
  ];
  root.wheels = [];
  const axles = big ? [-half + 7, -half + 17, half - 7] : [-half + 8, half - 8];
  for (const z of axles) {
    for (const s of [-1, 1]) {
      const w = voxelMesh('wheel', tire, CU);
      w.position.set(s * (W / 2 - 1) * CU, 5 * CU, z * CU);
      root.add(w);
      root.wheels.push(w);
    }
  }
  root.userData.seats = Object.fromEntries(Object.entries(seats).map(([k, v]) => [k, v.map((n) => n * CU)]));
  return root;
}
