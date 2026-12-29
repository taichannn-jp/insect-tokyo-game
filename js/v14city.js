// 1マス(約500m四方)ぶんの地図データから、地面・道・川・線路・建物・街路の物を作る。
import * as THREE from 'three';
import { inRing, ringArea, nearestOnLine, hashAt } from './v14geo.js';
import { FACADES, facadeMaterials, setFacadeNight, roadIndex, addFacade } from './v15facades.js';

const rnd = (n) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/* ── 絵柄。全マスで共有する ── */
const canvas = (w, h, draw) => {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d'), w, h);
  return cv;
};
const texture = (cv, repeat = true) => {
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
};
const speckle = (c, w, h, n, colors, size = 2) => {
  for (let i = 0; i < n; i++) {
    c.fillStyle = colors[i % colors.length];
    c.fillRect(rnd(i) * w, rnd(i + 7919) * h, size, size);
  }
};

/** 外壁。1枚 = 横3m × 1階(3m)。返り値は [色, 夜に光る所] */
function facade(kind) {
  const windows = {
    house: [[58, 62, 96, 104]],
    flat: [[22, 40, 100, 150], [134, 40, 100, 150]],
    office: [[6, 22, 76, 196], [90, 22, 76, 196], [174, 22, 76, 196]],
    shop: [[10, 78, 150, 170], [172, 78, 72, 170]]
  }[kind];
  const color = canvas(256, 256, (c) => {
    c.fillStyle = kind === 'office' ? '#b9c2cc' : '#e9e6e0';
    c.fillRect(0, 0, 256, 256);
    speckle(c, 256, 256, 900, ['rgba(0,0,0,.05)', 'rgba(255,255,255,.12)']);
    if (kind === 'house') for (let y = 0; y < 256; y += 18) { c.fillStyle = 'rgba(0,0,0,.07)'; c.fillRect(0, y, 256, 2); }
    for (const [x, y, w, h] of windows) {
      c.fillStyle = '#5b6270';
      c.fillRect(x - 5, y - 5, w + 10, h + 10);
      const g = c.createLinearGradient(x, y, x + w, y + h);
      g.addColorStop(0, '#9db8d4');
      g.addColorStop(0.55, '#3f5572');
      g.addColorStop(1, '#6d87a6');
      c.fillStyle = g;
      c.fillRect(x, y, w, h);
      c.fillStyle = '#c8ced6';
      c.fillRect(x + w / 2 - 2, y, 4, h);
    }
    if (kind === 'flat') {
      // ベランダの手すりと、干した洗濯物
      c.fillStyle = '#aab0b8';
      c.fillRect(0, 186, 256, 10);
      for (let x = 4; x < 256; x += 14) c.fillRect(x, 190, 5, 60);
      c.fillStyle = '#d9dde2';
      c.fillRect(0, 248, 256, 8);
      for (const [x, col] of [[34, '#f4f4f5'], [58, '#93c5fd'], [172, '#fda4af']]) { c.fillStyle = col; c.fillRect(x, 150, 18, 34); }
    }
    if (kind === 'shop') {
      c.fillStyle = '#e4e4e7';
      c.fillRect(0, 0, 256, 56);
      c.fillStyle = 'rgba(0,0,0,.25)';
      c.fillRect(0, 56, 256, 10);
      c.fillStyle = '#d4a15a';
      for (let i = 0; i < 12; i++) c.fillRect(20 + i * 12, 190 + rnd(i) * 26, 9, 44 - rnd(i) * 20);
    }
    c.fillStyle = 'rgba(0,0,0,.12)';
    c.fillRect(0, 250, 256, 6);
  });
  const glow = canvas(256, 256, (c) => {
    c.fillStyle = '#000';
    c.fillRect(0, 0, 256, 256);
    windows.forEach(([x, y, w, h], i) => {
      c.fillStyle = kind === 'shop' ? '#fff2d0' : i % 3 === 0 ? '#ffd9a0' : i % 3 === 1 ? '#5c4a30' : '#000';
      c.fillRect(x, y, w, h);
    });
  });
  return [texture(color), texture(glow)];
}

/** 店の看板。8枚を縦に並べた1枚の絵 */
const SIGNS = ['ラーメン', '中華料理', '喫茶', '薬', '書店', '居酒屋', '美容室', '青果', 'クリーニング', '不動産', '焼肉', 'そば', '歯科', '学習塾', '酒', 'パン'];
function signAtlas() {
  const cv = canvas(512, 1024, (c) => {
    const colors = ['#b91c1c', '#14532d', '#1e3a8a', '#f59e0b', '#7c2d12', '#0f766e', '#f8fafc', '#111827'];
    SIGNS.forEach((s, i) => {
      c.fillStyle = colors[i % colors.length];
      c.fillRect(0, i * 64, 512, 64);
      c.fillStyle = i % colors.length === 6 || i % colors.length === 3 ? '#111827' : '#fff';
      c.font = '800 42px "Hiragino Sans", "Noto Sans JP", sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(s, 256, i * 64 + 34);
    });
  });
  return texture(cv, false);
}

/**
 * 主人公の足元は v15micro が細かく作る。そこでは遠景用の地面と道を描かない(重なると側溝がふさがる)。
 * x, y は実寸の位置、z は半径(m)
 */
export const HOLE = { value: new THREE.Vector3(0, 0, -1) };
const holed = (material) => {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uHole = HOLE;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vGround;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = position.xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uHole; varying vec2 vGround;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (distance(vGround, uHole.xy) < uHole.z) discard;');
  };
  material.customProgramCacheKey = () => 'holed';
  return material;
};

let shared = null;
export function materials() {
  if (shared) return shared;
  const wall = {};
  for (const kind of ['house', 'flat', 'office', 'shop']) {
    const [map, emissiveMap] = facade(kind);
    wall[kind] = new THREE.MeshStandardMaterial({ map, emissiveMap, emissive: 0xffd9a0, emissiveIntensity: 0, roughness: kind === 'office' ? 0.35 : 0.85, metalness: kind === 'office' ? 0.25 : 0, vertexColors: true });
  }
  const sign = signAtlas();
  const noise = (base, dots) => texture(canvas(256, 256, (c) => {
    c.fillStyle = base;
    c.fillRect(0, 0, 256, 256);
    speckle(c, 256, 256, 2600, dots);
  }));
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.92, ...o });
  const paving = texture(canvas(256, 256, (c) => {
    c.fillStyle = '#a7a49d';
    c.fillRect(0, 0, 256, 256);
    speckle(c, 256, 256, 1500, ['#989590', '#b5b2ab']);
    c.strokeStyle = '#85827c';
    c.lineWidth = 2;
    for (let i = 0; i <= 256; i += 64) { c.strokeRect(i, -2, 0, 260); c.strokeRect(-2, i, 260, 0); }
  }));
  const over = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
  shared = {
    wall,
    roof: std({ vertexColors: true, map: noise('#d6d6d6', ['#bcbcbc', '#eeeeee']), side: THREE.DoubleSide }),
    sign: std({ map: sign, emissiveMap: sign, emissive: 0xffffff, emissiveIntensity: 0.12 }),
    asphalt: std({ map: noise('#4a4d52', ['#3b3e43', '#5a5d63', '#66696e']), ...over }),
    sidewalk: std({ map: paving, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    path: std({ map: noise('#b7a383', ['#a48f6f', '#c9b695']), ...over }),
    paint: std({ color: 0xe8e8e2, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
    yellow: std({ color: 0xe2b23a, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
    gravel: std({ map: noise('#776f66', ['#5f574f', '#948b80', '#4d463f']), ...over }),
    steel: std({ color: 0x8d939c, metalness: 0.75, roughness: 0.35 }),
    wood: std({ color: 0x5a4332 }),
    concrete: std({ color: 0x9b9c98, side: THREE.DoubleSide }),
    water: new THREE.MeshStandardMaterial({ color: 0x2c6385, roughness: 0.12, metalness: 0.45, transparent: true, opacity: 0.93, side: THREE.DoubleSide }),
    pole: std({ color: 0x8b8882 }),
    wire: new THREE.LineBasicMaterial({ color: 0x22252a }),
    lamp: std({ color: 0xfff1c8, emissive: 0xffd27a, emissiveIntensity: 0.1 }),
    trunk: std({ color: 0x5b4027 }),
    leaf: std({ color: 0xffffff }),
    grass: std({ color: 0xffffff, side: THREE.DoubleSide }),
    vending: std({ color: 0xffffff, emissive: 0x222222 }),
    panel: std({ color: 0xdfefff, emissive: 0xbfdcff, emissiveIntensity: 0.25 }),
    signal: [0x17e884, 0xffc21a, 0xff3022].map((c) => new THREE.MeshBasicMaterial({ color: c })),
    unit: std({ color: 0xc5c9ce }),
    geo: {
      box: new THREE.BoxGeometry(1, 1, 1),
      pole: new THREE.CylinderGeometry(0.5, 0.5, 1, 8),
      trunk: new THREE.CylinderGeometry(0.14, 0.24, 1, 7),
      leaf: new THREE.IcosahedronGeometry(1, 1),
      grass: new THREE.ConeGeometry(0.035, 0.26, 4)
    }
  };
  for (const key of ['asphalt', 'sidewalk', 'path', 'paint', 'yellow']) holed(shared[key]);
  return shared;
}

/** 夜の窓と街灯の明るさ(0〜1) */
export function setNight(n) {
  if (!shared) return;
  for (const [kind, m] of Object.entries(shared.wall)) m.emissiveIntensity = n * (kind === 'shop' ? 1.1 : 0.85);
  shared.sign.emissiveIntensity = 0.1 + n * 0.75;
  shared.lamp.emissiveIntensity = 0.1 + n * 2.2;
  shared.panel.emissiveIntensity = 0.25 + n * 1.1;
  setFacadeNight(n);
}

/** 三角形を集めて1つの形にする */
class Soup {
  constructor() {
    this.pos = [];
    this.uv = [];
    this.col = [];
  }

  get count() { return this.pos.length / 3; }

  tri(a, b, c, ua = [0, 0], ub = [0, 0], uc = [0, 0], color = null) {
    this.pos.push(...a, ...b, ...c);
    this.uv.push(...ua, ...ub, ...uc);
    if (color) this.col.push(...color, ...color, ...color);
  }

  /** a b c d は表から見て反時計回り */
  quad(a, b, c, d, uvs, color) {
    const [ua, ub, uc, ud] = uvs || [[0, 0], [1, 0], [1, 1], [0, 1]];
    this.tri(a, b, c, ua, ub, uc, color);
    this.tri(a, c, d, ua, uc, ud, color);
  }

  mesh(material, { cast = false, receive = true } = {}) {
    if (!this.pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    if (this.col.length) g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, material);
    m.castShadow = cast;
    m.receiveShadow = receive;
    return m;
  }
}

/** 折れ線を細かく区切る */
function resample(pts, step) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1];
    const [bx, bz] = pts[i];
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step));
    for (let k = 1; k <= n; k++) out.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
  }
  return out;
}
/** 各点の左向きの法線 */
function normals(pts) {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const l = Math.hypot(dx, dz) || 1;
    return [dz / l, -dx / l];
  });
}
/** 道の帯。offset は中心線からの横ずれ、yAt(x, z, i) は高さ */
function ribbon(soup, pts, ns, width, offset, yAt, uvScale = 4) {
  let along = 0;
  for (let i = 1; i < pts.length; i++) {
    const [p, q, np, nq] = [pts[i - 1], pts[i], ns[i - 1], ns[i]];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const side = (pt, n, s, j) => [pt[0] + n[0] * (offset + s * width * 0.5), yAt(pt[0], pt[1], j), pt[1] + n[1] * (offset + s * width * 0.5)];
    const v0 = along / uvScale;
    const v1 = (along + len) / uvScale;
    const u = width / uvScale;
    soup.quad(side(p, np, 1, i - 1), side(p, np, -1, i - 1), side(q, nq, -1, i), side(q, nq, 1, i), [[0, v0], [u, v0], [u, v1], [0, v1]]);
    along += len;
  }
}
/** 折れ線に沿って step ごとに呼ぶ */
function along(pts, step, offset, fn) {
  let next = offset;
  let done = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1];
    const [bx, bz] = pts[i];
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 1e-4) continue;
    const dx = (bx - ax) / len;
    const dz = (bz - az) / len;
    while (next <= done + len) {
      const t = next - done;
      fn(ax + dx * t, az + dz * t, dx, dz, Math.round(next / step));
      next += step;
    }
    done += len;
  }
}

/** 同じ形を並べる。items: [{p, s, ry, rx, color}] */
function instances(group, geo, material, items, cast = false) {
  if (!items.length) return null;
  const m = new THREE.InstancedMesh(geo, material, items.length);
  const d = new THREE.Object3D();
  const col = new THREE.Color();
  items.forEach((it, i) => {
    d.position.set(...it.p);
    d.scale.set(...(it.s || [1, 1, 1]));
    d.rotation.set(it.rx || 0, it.ry || 0, it.rz || 0);
    d.updateMatrix();
    m.setMatrixAt(i, d.matrix);
    if (it.color !== undefined) m.setColorAt(i, col.setHex(it.color));
  });
  m.castShadow = cast;
  m.receiveShadow = true;
  m.computeBoundingSphere();
  group.add(m);
  return m;
}

/** 面を大きな格子で引けるようにする(建物との重なりの判定用) */
function hashGrid(size) {
  const map = new Map();
  const key = (i, j) => `${i},${j}`;
  return {
    add(item, minX, maxX, minZ, maxZ) {
      for (let i = Math.floor(minX / size); i <= Math.floor(maxX / size); i++) {
        for (let j = Math.floor(minZ / size); j <= Math.floor(maxZ / size); j++) {
          const k = key(i, j);
          if (!map.has(k)) map.set(k, []);
          map.get(k).push(item);
        }
      }
    },
    at: (x, z) => map.get(key(Math.floor(x / size), Math.floor(z / size))) || []
  };
}

const WALL_TINTS = {
  house: [[1, 0.96, 0.88], [0.93, 0.86, 0.76], [0.86, 0.9, 0.95], [1, 1, 1], [0.76, 0.68, 0.62], [0.9, 0.95, 0.88]],
  flat: [[1, 0.98, 0.94], [0.9, 0.82, 0.72], [0.8, 0.62, 0.52], [0.86, 0.88, 0.92], [1, 1, 1]],
  office: [[0.9, 0.95, 1], [0.72, 0.82, 0.92], [1, 1, 1], [0.82, 0.78, 0.72], [0.6, 0.66, 0.74]],
  shop: [[1, 1, 1], [0.92, 0.86, 0.78], [0.82, 0.86, 0.9]]
};
const ROOF_TINTS = [[0.28, 0.32, 0.4], [0.45, 0.24, 0.2], [0.36, 0.3, 0.26], [0.22, 0.28, 0.26], [0.5, 0.5, 0.52]];
const FLAT_TINTS = [[0.62, 0.62, 0.6], [0.5, 0.52, 0.54], [0.7, 0.68, 0.64], [0.42, 0.5, 0.44]];

function addBuildings(list, data, ctx, group, wideRoads, shops) {
  const soups = { house: new Soup(), flat: new Soup(), office: new Soup(), shop: new Soup(), roof: new Soup(), sign: new Soup() };
  const units = [];
  const M = materials();
  // 写真の外壁が読めていれば、店や住まいを写真で貼り分ける
  const F = FACADES ? facadeMaterials() : null;
  const out = F ? { soups, shops, solids: [] } : null;
  const facing = F ? roadIndex(data.roads) : null;
  if (F) for (const k of [...F.pages.map((_, i) => `p${i}`), 'inside', 'awning', 'side', 'board']) soups[k] = new Soup();
  for (const b of data.buildings) {
    const pts = ringArea(b.pts) > 0 ? b.pts.slice() : b.pts.slice().reverse();
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    let base = Infinity;
    let cx = 0;
    let cz = 0;
    for (const [x, z] of pts) {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z);
      maxZ = Math.max(maxZ, z);
      base = Math.min(base, ctx.height(x, z));
      cx += x;
      cz += z;
    }
    cx /= pts.length;
    cz /= pts.length;
    base -= 0.3;
    const top = base + b.h + 0.3;
    const seed = Math.floor(hashAt(cx, cz) * 100000);
    const kind = b.h >= 20 ? 'office' : b.area >= 220 || b.h >= 9 ? 'flat' : 'house';
    const ranges = {};
    const mark = () => Object.fromEntries(Object.entries(soups).map(([k, s]) => [k, s.count]));
    const before = mark();
    // 大きな道に面した建物は、1階を店にする
    // 写真がある時は、細い道にも個人商店をまばらに置く
    const shop = b.area > 30 && !b.open && (wideRoads.some((r) => nearestOnLine(cx, cz, r.pts).d < r.w / 2 + 16) || (F && seed % 100 < 16));
    const tint = WALL_TINTS[kind][seed % WALL_TINTS[kind].length];
    const floorH = 3.1;
    let signed = false;
    let facade = null;
    let solidsFrom = 0;
    if (F && !b.open) {
      solidsFrom = out.solids.length;
      facade = addFacade(out, { pts, base, ground: ctx.height(cx, cz), top, kind, shop, seed, open: b.area > 60 && !ctx.lite ? true : b.area > 90, height: ctx.height, facing });
    }
    for (let i = 0; !facade && i < pts.length; i++) {
      const [ax, az] = pts[i];
      const [bx, bz] = pts[(i + 1) % pts.length];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 0.2) continue;
      const bays = Math.max(1, Math.round(len / 3)) * (len < 1.4 ? 0.4 : 1);
      const wall = (soup, y0, y1, color, v0, v1) => soup.quad([bx, y0, bz], [ax, y0, az], [ax, y1, az], [bx, y1, bz], [[0, v0], [bays, v0], [bays, v1], [0, v1]], color);
      if (b.open) {
        // 壁の無い建物は柱だけ
        units.push({ p: [ax, (base + top) / 2, az], s: [0.3, top - base, 0.3] });
        continue;
      }
      if (shop) {
        const split = Math.min(top, base + 3.4);
        wall(soups.shop, base, split, WALL_TINTS.shop[seed % 3], 0, 1);
        if (top > split) wall(soups[kind], split, top, tint, 0, (top - split) / floorH);
        if (!signed && len > 3.5 && wideRoads.some((r) => nearestOnLine((ax + bx) / 2, (az + bz) / 2, r.pts).d < r.w / 2 + 9)) {
          signed = true;
          const nx = (bz - az) / len;
          const nz = -(bx - ax) / len;
          const half = Math.min(len * 0.42, 3);
          const mx = (ax + bx) / 2 + nx * 0.09;
          const mz = (az + bz) / 2 + nz * 0.09;
          const tx = ((bx - ax) / len) * half;
          const tz = ((bz - az) / len) * half;
          const slot = seed % SIGNS.length;
          const v1 = 1 - slot / 16;
          const v0 = v1 - 1 / 16;
          const y = base + 3.25;
          soups.sign.quad([mx + tx, y, mz + tz], [mx - tx, y, mz - tz], [mx - tx, y + 0.75, mz - tz], [mx + tx, y + 0.75, mz + tz], [[0, v0], [1, v0], [1, v1], [0, v1]]);
        }
      } else wall(soups[kind], base, top, tint, 0, (top - base) / floorH);
    }
    const pitched = kind === 'house' && pts.length <= 8 && !b.open;
    if (pitched) {
      const color = ROOF_TINTS[seed % ROOF_TINTS.length];
      const apex = [cx, top + Math.min(2.2, Math.sqrt(b.area) * 0.16), cz];
      const eave = pts.map(([x, z]) => [cx + (x - cx) * 1.09, top - 0.06, cz + (z - cz) * 1.09]);
      for (let i = 0; i < pts.length; i++) {
        const p = eave[i];
        const q = eave[(i + 1) % pts.length];
        soups.roof.tri(q, p, apex, [q[0] / 3, q[2] / 3], [p[0] / 3, p[2] / 3], [cx / 3, cz / 3], color);
      }
    } else {
      const color = FLAT_TINTS[seed % FLAT_TINTS.length];
      const faces = THREE.ShapeUtils.triangulateShape(pts.map(([x, z]) => new THREE.Vector2(x, z)), []);
      for (const [i, j, k] of faces) {
        let [p, q, r] = [pts[i], pts[j], pts[k]];
        if ((q[1] - p[1]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[1] - p[1]) < 0) [q, r] = [r, q];
        soups.roof.tri([p[0], top, p[1]], [q[0], top, q[1]], [r[0], top, r[1]], [p[0] / 3, p[1] / 3], [q[0] / 3, q[1] / 3], [r[0] / 3, r[1] / 3], color);
      }
      if (b.area > 140 && !b.open) {
        for (let k = 0; k < Math.min(5, Math.floor(b.area / 120)); k++) {
          const ux = cx + (rnd(seed + k) - 0.5) * (maxX - minX) * 0.5;
          const uz = cz + (rnd(seed + k + 9) - 0.5) * (maxZ - minZ) * 0.5;
          if (inRing(ux, uz, pts)) units.push({ p: [ux, top + 0.45, uz], s: [1.2 + rnd(k) * 1.4, 0.9, 0.9 + rnd(k + 3)] });
        }
      }
    }
    for (const [k, s] of Object.entries(soups)) if (s.count > before[k]) ranges[k] = [before[k], s.count - before[k]];
    // くぼんだ店がある建物は、1階(くぼみ入り)と2階から上の2つの当たりに分ける
    const floating = facade?.notched ? facade.split : null;
    if (floating !== null) {
      const solid = (poly, lo, hi, extra) => ({
        poly, x: cx, z: cz, minX, maxX, minZ, maxZ, width: maxX - minX, depth: maxZ - minZ, base: lo, roofY: hi, height: hi - lo,
        name: '店', category: 'building', isProp: true, state: 'pristine', hp: 200, maxHp: 200, ranges: null, meshes: null, ...extra
      });
      list.push(solid(facade.notched, base, floating, { ceiling: true }));
      for (const s of out.solids.slice(solidsFrom)) {
        const xs = s.poly.map((p) => p[0]);
        const zs = s.poly.map((p) => p[1]);
        const box = { x: (Math.min(...xs) + Math.max(...xs)) / 2, z: (Math.min(...zs) + Math.max(...zs)) / 2, minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
        list.push(solid(s.poly, s.base, s.roofY, { ...box, width: box.maxX - box.minX, depth: box.maxZ - box.minZ, micro: true, flat: s.flat, name: '店の中' }));
      }
    }
    const low = floating !== null ? floating : base;
    list.push({
      poly: pts, x: cx, z: cz, minX, maxX, minZ, maxZ,
      width: maxX - minX, depth: maxZ - minZ,
      base: low, roofY: top, height: top - low, area: b.area,
      floating: floating !== null, ground: base,
      name: b.h >= 60 ? '高層ビル' : b.h >= 20 ? 'ビル' : kind === 'flat' ? 'マンション' : '家',
      category: 'building', isProp: false, state: 'pristine',
      hp: Math.round(70 + b.area * 0.18 + b.h * 4), maxHp: Math.round(70 + b.area * 0.18 + b.h * 4),
      ranges, meshes: null
    });
  }
  const meshes = {};
  for (const [k, soup] of Object.entries(soups)) {
    const mat = k === 'roof' ? M.roof : k === 'sign' ? M.sign : F && k[0] === 'p' ? F.pages[+k.slice(1)] : F && F[k] ? F[k] : M.wall[k];
    const mesh = soup.mesh(mat, { cast: k !== 'sign' && k !== 'inside' && k !== 'board' });
    if (mesh) group.add((meshes[k] = mesh));
  }
  for (const b of list) if (b.ranges) b.meshes = meshes;
  instances(group, M.geo.box, M.unit, units, true);
}

/**
 * ctx: { bounds, height(x,z), photo(canvas|null), japan, lite }
 * 返り値: { group, buildings, roads, greens, walk, spots, dispose }
 */
export function buildCell(data, ctx) {
  const M = materials();
  const group = new THREE.Group();
  const { minX, maxX, minZ, maxZ } = ctx.bounds;
  const w = maxX - minX;
  const d = maxZ - minZ;
  const inside = (x, z) => x >= minX && x < maxX && z >= minZ && z < maxZ;

  /* 地面 */
  const waterAt = (x, z) => data.water.some((ring) => inRing(x, z, ring));
  const N = 48;
  const ground = new THREE.PlaneGeometry(w, d, N, N);
  ground.rotateX(-Math.PI / 2);
  ground.translate(minX + w / 2, 0, minZ + d / 2);
  const gp = ground.attributes.position;
  for (let i = 0; i < gp.count; i++) {
    const x = gp.getX(i);
    const z = gp.getZ(i);
    // 足元の細かい地面(v15micro)や道と重ならないよう、下地は少し下げる
    gp.setY(i, ctx.height(x, z) - (data.water.length && waterAt(x, z) ? 1.6 : 0.05));
  }
  ground.computeVertexNormals();
  const painted = ctx.photo || canvas(1024, 1024, (c) => {
    const px = (x) => ((x - minX) / w) * 1024;
    const pz = (z) => ((z - minZ) / d) * 1024;
    const fill = (ring, color) => {
      c.fillStyle = color;
      c.beginPath();
      ring.forEach(([x, z], i) => (i ? c.lineTo(px(x), pz(z)) : c.moveTo(px(x), pz(z))));
      c.closePath();
      c.fill();
    };
    c.fillStyle = '#a8a397';
    c.fillRect(0, 0, 1024, 1024);
    speckle(c, 1024, 1024, 26000, ['#98948a', '#b7b2a6', '#8d897f', '#9c9a88'], 3);
    data.greens.forEach((ring) => {
      fill(ring, '#5f7f3e');
    });
    speckle(c, 1024, 1024, data.greens.length ? 4000 : 0, ['rgba(40,70,20,.25)']);
    data.water.forEach((ring) => fill(ring, '#2f5f80'));
  });
  const map = texture(painted, false);
  const groundMesh = new THREE.Mesh(ground, holed(new THREE.MeshStandardMaterial({ map, roughness: 0.96, color: ctx.photo ? 0xd8d8d8 : 0xffffff })));
  groundMesh.receiveShadow = true;
  group.add(groundMesh);

  /* 水面 */
  const water = new Soup();
  for (const ring of data.water) {
    let level = Infinity;
    for (const [x, z] of ring) level = Math.min(level, ctx.height(x, z));
    const faces = THREE.ShapeUtils.triangulateShape(ring.map(([x, z]) => new THREE.Vector2(x, z)), []);
    for (const f of faces) {
      const [p, q, r] = f.map((i) => ring[i]);
      water.tri([p[0], level - 0.35, p[1]], [r[0], level - 0.35, r[1]], [q[0], level - 0.35, q[1]]);
    }
  }
  for (const r of data.rivers) {
    const pts = resample(r.pts, 8);
    ribbon(water, pts, normals(pts), r.w, 0, (x, z) => ctx.height(x, z) + 0.03);
  }
  const wm = water.mesh(M.water);
  if (wm) group.add(wm);

  /* 道 */
  const asphalt = new Soup();
  const sidewalk = new Soup();
  const pathSoup = new Soup();
  const paint = new Soup();
  const yellow = new Soup();
  const deck = new Soup();
  const roads = [];
  const walk = [];
  const lamps = [];
  const lampHeads = [];
  const poles = [];
  const arms = [];
  const wires = [];
  const vending = [];
  const panels = [];
  const pillars = [];
  const nodes = new Map();
  const nodeKey = (p) => `${Math.round(p[0] * 2)},${Math.round(p[1] * 2)}`;
  for (const road of data.roads) {
    if (road.pts.length < 2) continue;
    road.pts.forEach((p, i) => {
      const k = nodeKey(p);
      if (!nodes.has(k)) nodes.set(k, { p, arms: [] });
      const n = nodes.get(k);
      if (i > 0) n.arms.push({ to: road.pts[i - 1], road });
      if (i < road.pts.length - 1) n.arms.push({ to: road.pts[i + 1], road });
    });
  }
  const roadGrid = hashGrid(40);
  for (const road of data.roads) {
    for (let i = 1; i < road.pts.length; i++) {
      const [ax, az] = road.pts[i - 1];
      const [bx, bz] = road.pts[i];
      const pad = road.w / 2 + 3;
      roadGrid.add({ pts: [road.pts[i - 1], road.pts[i]], w: road.w }, Math.min(ax, bx) - pad, Math.max(ax, bx) + pad, Math.min(az, bz) - pad, Math.max(az, bz) + pad);
    }
  }
  const onRoad = (x, z, pad) => roadGrid.at(x, z).some((s) => nearestOnLine(x, z, s.pts).d < s.w / 2 + pad);

  for (const road of data.roads) {
    if (road.pts.length < 2) continue;
    const pts = resample(road.pts, 6);
    const ns = normals(pts);
    const lift = road.motorway ? 9 : road.bridge ? 1.2 : 0;
    // 短い橋や高架は、端で地面につなぐ
    const rise = (i) => lift * Math.min(1, road.motorway ? 1 : Math.min(i, pts.length - 1 - i) / 2);
    const y = (off) => (x, z, i) => ctx.height(x, z) + off + rise(i);
    const soup = road.path ? pathSoup : asphalt;
    ribbon(soup, pts, ns, road.w, 0, y(0.001));
    if (road.motorway) {
      for (const s of [-1, 1]) {
        for (let i = 1; i < pts.length; i++) {
          const e = (j) => [pts[j][0] + (ns[j][0] * s * road.w) / 2, pts[j][1] + (ns[j][1] * s * road.w) / 2];
          const [p, q] = [e(i - 1), e(i)];
          const h0 = y(0)(...pts[i - 1], i - 1);
          const h1 = y(0)(...pts[i], i);
          deck.quad([p[0], h0 - 1.3, p[1]], [q[0], h1 - 1.3, q[1]], [q[0], h1 + 1.1, q[1]], [p[0], h0 + 1.1, p[1]]);
        }
      }
      ribbon(deck, pts, ns, road.w, 0, y(-1.3));
      along(pts, 32, 16, (x, z) => pillars.push({ p: [x, ctx.height(x, z) + 3.8, z], s: [2.2, 7.8, 2.2] }));
    } else if (!road.path && road.w >= 6) {
      for (const s of [-1, 1]) ribbon(sidewalk, pts, ns, 2.4, s * (road.w / 2 + 1.2), y(0.002), 2.4);
    }
    if (!road.path && road.w >= 5.5) {
      for (let i = 1; i < pts.length; i += 2) {
        const seg = [pts[i - 1], pts[i]];
        const sn = [ns[i - 1], ns[i]];
        ribbon(road.w >= 8 ? yellow : paint, seg, sn, 0.16, 0, (x, z, j) => y(0.003)(x, z, i - 1 + j));
      }
      if (road.w >= 8) for (const s of [-1, 1]) ribbon(paint, pts, ns, 0.14, s * (road.w / 2 - 0.45), y(0.003));
    }
    if (!road.path && !road.motorway) {
      // 街灯・電柱・自販機
      if (road.w >= 8) {
        along(pts, 34, 17, (x, z, dx, dz, k) => {
          const s = k % 2 ? 1 : -1;
          const px = x + dz * s * (road.w / 2 + 0.5);
          const pz = z - dx * s * (road.w / 2 + 0.5);
          if (!inside(px, pz)) return;
          const gy = ctx.height(px, pz);
          lamps.push({ p: [px, gy + 3.6, pz], s: [0.22, 7.2, 0.22] });
          arms.push({ p: [px - dz * s * 0.7, gy + 7.15, pz + dx * s * 0.7], s: [0.1, 0.1, 1.5], ry: Math.atan2(dz * s, -dx * s) });
          lampHeads.push({ p: [px - dz * s * 1.4, gy + 7.05, pz + dx * s * 1.4], s: [0.45, 0.16, 0.45] });
        });
      } else if (ctx.japan) {
        let prev = null;
        along(pts, 26, 9, (x, z, dx, dz) => {
          const px = x + dz * (road.w / 2 + 0.25);
          const pz = z - dx * (road.w / 2 + 0.25);
          if (!inside(px, pz)) return;
          const gy = ctx.height(px, pz);
          poles.push({ p: [px, gy + 5, pz], s: [0.3, 10, 0.3] });
          arms.push({ p: [px, gy + 9.4, pz], s: [1.5, 0.09, 0.09], ry: Math.atan2(dx, dz) });
          const here = [px, gy, pz];
          if (prev && Math.hypot(px - prev[0], pz - prev[2]) < 40) {
            for (const [h, off] of [[9.45, 0.6], [9.45, -0.6], [8.2, 0]]) wires.push(prev[0] + dz * off, prev[1] + h, prev[2] - dx * off, here[0] + dz * off, here[1] + h, here[2] - dx * off);
          }
          prev = here;
        });
      }
      along(pts, 3, 1.5, (x, z, dx, dz, k) => {
        const s = k % 2 ? 1 : -1;
        const off = road.w / 2 + (road.w >= 6 ? 1.6 : 0.5);
        const px = x + dz * s * off;
        const pz = z - dx * s * off;
        if (!inside(px, pz)) return;
        if (road.w >= 2.8 && walk.length < 900) walk.push([px, ctx.height(px, pz), pz]);
        if (ctx.japan && hashAt(px, pz) < 0.022 && road.w < 10 && !onRoad(px, pz, -0.2)) {
          const vx = x + dz * s * (off + 0.35);
          const vz = z - dx * s * (off + 0.35);
          const ry = Math.atan2(-dz * s, dx * s);
          const gy = ctx.height(vx, vz);
          vending.push({ p: [vx, gy + 0.92, vz], s: [1.05, 1.84, 0.7], ry, color: [0xc81e1e, 0xf5f5f4, 0x1d4ed8, 0x047857][k % 4] });
          panels.push({ p: [vx - dz * s * 0.36, gy + 1.2, vz + dx * s * 0.36], s: [0.86, 0.82, 0.04], ry });
        }
      });
    }
    roads.push({ pts: pts.map(([x, z], i) => [x, ctx.height(x, z) + 0.004 + rise(i), z]), w: road.w, path: road.path, motorway: road.motorway });
  }

  /* 交差点の横断歩道と信号 */
  const signals = [[], [], []];
  const signalPoles = [];
  for (const node of nodes.values()) {
    if (node.arms.length < 3 || !inside(...node.p)) continue;
    const big = Math.max(...node.arms.map((a) => a.road.w));
    const wide = node.arms.filter((a) => a.road.w >= 5.5 && !a.road.path && !a.road.motorway);
    if (wide.length < 2) continue;
    let placed = 0;
    for (const a of wide) {
      const dx = a.to[0] - node.p[0];
      const dz = a.to[1] - node.p[1];
      const l = Math.hypot(dx, dz);
      if (l < big / 2 + 5) continue;
      const ux = dx / l;
      const uz = dz / l;
      const at = big / 2 + 1.4;
      for (let o = -a.road.w / 2 + 0.55; o <= a.road.w / 2 - 0.5; o += 1.1) {
        const c = (s, t) => {
          const x = node.p[0] + ux * (at + s) - uz * (o + t);
          const z = node.p[1] + uz * (at + s) + ux * (o + t);
          return [x, ctx.height(x, z) + 0.0033, z];
        };
        paint.quad(c(0, -0.26), c(0, 0.26), c(2.6, 0.26), c(2.6, -0.26));
      }
      if (big >= 8 && placed++ < 4) {
        const px = node.p[0] + ux * (at + 3.2) - uz * (a.road.w / 2 + 0.7);
        const pz = node.p[1] + uz * (at + 3.2) + ux * (a.road.w / 2 + 0.7);
        const gy = ctx.height(px, pz);
        signalPoles.push({ p: [px, gy + 2.9, pz], s: [0.2, 5.8, 0.2] });
        const ry = Math.atan2(ux, uz);
        arms.push({ p: [px, gy + 5.6, pz], s: [1.5, 0.42, 0.22], ry, color: undefined });
        for (let k = 0; k < 3; k++) signals[k].push({ p: [px + uz * (k - 1) * 0.45 + ux * 0.14, gy + 5.6, pz - ux * (k - 1) * 0.45 + uz * 0.14], s: [0.26, 0.26, 0.06], ry });
      }
    }
  }

  /* 線路 */
  const gravel = new Soup();
  const rail = new Soup();
  const sleepers = [];
  const rails = [];
  for (const r of data.rails) {
    if (r.pts.length < 2) continue;
    const pts = resample(r.pts, 6);
    const ns = normals(pts);
    ribbon(gravel, pts, ns, 3.6, 0, (x, z) => ctx.height(x, z) + 0.16);
    for (const s of [-0.72, 0.72]) ribbon(rail, pts, ns, 0.09, s, (x, z) => ctx.height(x, z) + 0.34);
    along(pts, 1.4, 0.5, (x, z, dx, dz) => inside(x, z) && sleepers.push({ p: [x, ctx.height(x, z) + 0.23, z], s: [2.3, 0.1, 0.24], ry: Math.atan2(dx, dz) }));
    rails.push({ pts: pts.map(([x, z]) => [x, ctx.height(x, z) + 0.34, z]) });
  }

  for (const [soup, mat] of [[asphalt, M.asphalt], [sidewalk, M.sidewalk], [pathSoup, M.path], [paint, M.paint], [yellow, M.yellow], [deck, M.concrete], [gravel, M.gravel], [rail, M.steel]]) {
    const mesh = soup.mesh(mat, { cast: soup === deck });
    if (mesh) group.add(mesh);
  }

  /* 建物 */
  const buildings = [];
  const shops = [];
  addBuildings(buildings, data, ctx, group, data.roads.filter((r) => r.w >= 8 && !r.path && !r.motorway), shops);
  const solid = hashGrid(32);
  for (const b of buildings) solid.add(b, b.minX - 1, b.maxX + 1, b.minZ - 1, b.maxZ + 1);
  const occupied = (x, z) => solid.at(x, z).some((b) => inRing(x, z, b.poly) || nearestOnLine(x, z, b.poly, true).d < 1.2);

  /* 緑。日本は空中写真の色から、海外は地図の緑地から */
  let pixel = null;
  if (ctx.photo) {
    const data2 = ctx.photo.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, ctx.photo.width, ctx.photo.height).data;
    pixel = (x, z) => {
      const px = Math.floor(((x - minX) / w) * ctx.photo.width);
      const py = Math.floor(((z - minZ) / d) * ctx.photo.height);
      const i = (py * ctx.photo.width + px) * 4;
      const [r, g, b] = [data2[i], data2[i + 1], data2[i + 2]];
      return g > r * 1.04 && g >= b * 1.0 && r + g + b < 400 && r + g + b > 70;
    };
  }
  const green = (x, z) => (pixel ? pixel(x, z) : data.greens.some((ring) => inRing(x, z, ring)));
  const trunks = [];
  const leaves = [];
  const tufts = [];
  const trees = [];
  const greens = [];
  const maxTrees = ctx.lite ? 180 : 420;
  const maxTufts = ctx.lite ? 500 : 2200;
  const step = 6.5;
  for (let i = 0; i < w / step; i++) {
    for (let j = 0; j < d / step; j++) {
      const x = minX + i * step + hashAt(i + minX, j) * step;
      const z = minZ + j * step + hashAt(j + minZ, i) * step;
      if (!inside(x, z) || !green(x, z) || onRoad(x, z, 1.5) || occupied(x, z) || (data.water.length && waterAt(x, z))) continue;
      const y = ctx.height(x, z);
      const r = hashAt(x, z);
      if (greens.length < 600) greens.push([x, y, z]);
      if (trees.length < maxTrees && r < 0.62) {
        const h = 4 + r * 7;
        trees.push({ x, z, trunkRadius: 0.2, height: h, canopyY: y + h, canopyRadius: h * 0.28 });
        trunks.push({ p: [x, y + h * 0.3, z], s: [1, h * 0.6, 1] });
        for (let k = 0; k < 3; k++) leaves.push({ p: [x + (hashAt(x, k) - 0.5) * h * 0.22, y + h * (0.62 + k * 0.13), z + (hashAt(k, z) - 0.5) * h * 0.22], s: [h * 0.24, h * 0.19, h * 0.24], color: [0x3f7a35, 0x4f8a3a, 0x356b30, 0x5d8f3e][(i + j + k) % 4] });
      }
      for (let k = 0; k < 7 && tufts.length < maxTufts; k++) {
        const gx = x + (hashAt(x + k, z) - 0.5) * step;
        const gz = z + (hashAt(x, z + k) - 0.5) * step;
        if (!onRoad(gx, gz, 0.2)) tufts.push({ p: [gx, ctx.height(gx, gz) + 0.11, gz], s: [1, 0.6 + hashAt(gx, gz), 1], rz: (hashAt(gz, gx) - 0.5) * 0.5, color: [0x55882f, 0x6a9a38, 0x487a2a][k % 3] });
      }
    }
  }
  instances(group, M.geo.trunk, M.trunk, trunks, true);
  instances(group, M.geo.leaf, M.leaf, leaves, true);
  instances(group, M.geo.grass, M.grass, tufts);
  instances(group, M.geo.pole, M.pole, poles, true);
  instances(group, M.geo.pole, M.steel, lamps.concat(signalPoles), true);
  instances(group, M.geo.box, M.pole, arms);
  instances(group, M.geo.box, M.lamp, lampHeads);
  instances(group, M.geo.box, M.vending, vending, true);
  instances(group, M.geo.box, M.panel, panels);
  instances(group, M.geo.box, M.concrete, pillars, true);
  instances(group, M.geo.box, M.wood, sleepers);
  signals.forEach((list, k) => instances(group, M.geo.box, M.signal[k], list));
  if (wires.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3));
    group.add(new THREE.LineSegments(g, M.wire));
  }

  // 足元の地面づくりで使う、緑地かどうかの粗い図(約2m升)
  const N2 = 256;
  const mask = new Uint8Array(N2 * N2);
  for (let j = 0; j < N2; j++) for (let i = 0; i < N2; i++) mask[j * N2 + i] = green(minX + ((i + 0.5) / N2) * w, minZ + ((j + 0.5) / N2) * d) ? 1 : 0;
  const greenAt = (x, z) => {
    const i = Math.floor(((x - minX) / w) * N2);
    const j = Math.floor(((z - minZ) / d) * N2);
    return i >= 0 && j >= 0 && i < N2 && j < N2 && mask[j * N2 + i] === 1;
  };

  return {
    group, buildings, roads, rails, trees, greens, walk, solid, green: greenAt, shops,
    water: data.water,
    labels: data.labels,
    dispose() {
      const keep = new Set(Object.values(M.geo));
      group.traverse((o) => o.geometry && !keep.has(o.geometry) && o.geometry.dispose());
      map.dispose();
      groundMesh.material.dispose();
      group.traverse((o) => o.isInstancedMesh && o.dispose());
    }
  };
}
