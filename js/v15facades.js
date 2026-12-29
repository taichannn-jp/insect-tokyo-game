// 建物の正面。写真のアトラス(assets/facades/)を間口ごとに貼り分け、同じ店が並ばないようにする。
// いくつかの店は壁をくぼませて、虫が中へ入れる立体の店先にする。寸法はすべて実寸(m)。
import * as THREE from 'three';
import { inRing, nearestOnLine, hashAt } from './v14geo.js';

/** 目録と写真。読めなかった時は null(v14city の描いた外壁に戻る) */
export let FACADES = null;
export const facadesReady = (async () => {
  try {
    const res = await fetch('./assets/facades/facades.json');
    if (!res.ok) return null;
    const list = await res.json();
    const loader = new THREE.TextureLoader();
    const tex = async (name) => {
      const t = await loader.loadAsync(`./assets/facades/${name}.webp`);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      return t;
    };
    const pages = await Promise.all(list.pages.map(async (p) => ({ map: await tex(p), night: await tex(`${p}_night`) })));
    if (!list.shop.length || !list.upper.length || !list.house.length) return null;
    FACADES = { ...list, textures: pages };
    return FACADES;
  } catch {
    return null;
  }
})();

const FONT = '"Hiragino Sans", "Noto Sans JP", sans-serif';
const canvasTexture = (w, h, draw) => {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d'));
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};

/** 中に入れる店。名前と色と、並べる品物 */
const OPEN = [
  { id: 'souvenir', name: '福招き堂', bg: '#8a1c1c', fg: '#ffd86b', cloth: '#a3211c', goods: ['daruma', 'neko', 'fan', 'daruma', 'neko'] },
  { id: 'greengrocer', name: '八百辰', bg: '#2c5e2e', fg: '#fff6c9', cloth: '#6d5433', goods: ['crate', 'crate', 'melon'] },
  { id: 'books', name: '文栄堂書店', bg: '#1c3b6e', fg: '#ffffff', cloth: '#6b4a2f', goods: ['books', 'books', 'books'] },
  { id: 'toys', name: 'おもちゃのくま', bg: '#f2b705', fg: '#b3201b', cloth: '#2f6fb5', goods: ['neko', 'box', 'box', 'daruma', 'capsule'] }
];
const AWNING = new Set(['flower', 'greengrocer', 'fish', 'meat', 'bakery', 'cafe', 'wagashi', 'tofu', 'bicycle', 'liquor', 'curry']);
const AWNING_COLORS = ['#2f6b52', '#a8352c', '#2d4f86', '#c98a1f', '#6b3f2a', '#4a5560'];

let mats = null;
export function facadeMaterials() {
  if (mats) return mats;
  const detail = new THREE.TextureLoader().load('./assets/micro/concrete_d.webp');
  detail.wrapS = detail.wrapT = THREE.RepeatWrapping;
  detail.anisotropy = 4;
  const pages = (FACADES?.textures || []).map(({ map, night }) => {
    const m = new THREE.MeshStandardMaterial({ map, emissiveMap: night, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.82, vertexColors: true });
    // 写真の1画素は虫から見ると大きいので、壁のざらつきを重ねる
    m.onBeforeCompile = (shader) => {
      shader.uniforms.tDetail = { value: detail };
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D tDetail;')
        .replace('#include <map_fragment>', `#include <map_fragment>
vec2 duv = vMapUv * vec2(48.0, 36.0);
diffuseColor.rgb *= mix(1.0, clamp(texture2D(tDetail, duv).g / max(0.02, texture2D(tDetail, duv, 8.0).g), 0.6, 1.4), 0.5);`);
    };
    return m;
  });
  // 袖看板(縦書き)。写真の店の名前をそのまま使う
  const names = (FACADES?.shop || []).filter((s) => s.name && !/\d/.test(s.name));
  const side = canvasTexture(2048, 512, (c) => {
    names.slice(0, 64).forEach((s, i) => {
      const x = (i % 32) * 64;
      const y = Math.floor(i / 32) * 256;
      c.fillStyle = s.bg || '#f4f1e8';
      c.fillRect(x, y, 64, 256);
      c.strokeStyle = 'rgba(0,0,0,.45)';
      c.lineWidth = 4;
      c.strokeRect(x + 2, y + 2, 60, 252);
      c.fillStyle = s.fg || '#222';
      const chars = [...s.name.replace(/ /g, '')].slice(0, 7);
      const size = Math.min(48, 236 / chars.length);
      c.font = `800 ${size}px ${FONT}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      chars.forEach((ch, k) => c.fillText(ch === 'ー' ? '｜' : ch, x + 32, y + 128 + (k - (chars.length - 1) / 2) * size));
    });
  });
  const boards = canvasTexture(512, 64 * OPEN.length, (c) => {
    OPEN.forEach((s, i) => {
      c.fillStyle = s.bg;
      c.fillRect(0, i * 64, 512, 64);
      c.fillStyle = s.fg;
      c.font = `800 44px ${FONT}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(s.name, 256, i * 64 + 34);
    });
  });
  mats = {
    pages,
    names,
    side: new THREE.MeshStandardMaterial({ map: side, emissiveMap: side, emissive: 0xffffff, emissiveIntensity: 0.05, roughness: 0.6, vertexColors: true }),
    board: new THREE.MeshStandardMaterial({ map: boards, emissiveMap: boards, emissive: 0xffffff, emissiveIntensity: 0.15, roughness: 0.6, vertexColors: true }),
    awning: new THREE.MeshStandardMaterial({ roughness: 0.85, vertexColors: true, side: THREE.DoubleSide }),
    // 店の中は日が入らないので、明るさを色に焼き込んで描く
    inside: new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }),
    goods: new THREE.MeshBasicMaterial({ vertexColors: true })
  };
  // 虫が台や壁に近づいた時にのっぺりしないよう、布や木のざらつきを重ねる
  for (const m of [mats.inside, mats.goods, mats.awning]) {
    m.onBeforeCompile = (shader) => {
      shader.uniforms.tDetail = { value: detail };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vGrain;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGrain = position;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D tDetail; varying vec3 vGrain;')
        .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec2 g = vec2(vGrain.x + vGrain.z, vGrain.y + vGrain.z * 0.37);
  float fine = texture2D(tDetail, g * 9.0).g / max(0.02, texture2D(tDetail, g * 9.0, 8.0).g);
  float finer = texture2D(tDetail, g * 61.0).g / max(0.02, texture2D(tDetail, g * 61.0, 8.0).g);
  diffuseColor.rgb *= clamp(mix(1.0, fine, 0.45) * mix(1.0, finer, 0.4), 0.55, 1.45);
}`);
    };
  }
  return mats;
}

export function setFacadeNight(n) {
  if (!mats) return;
  for (const m of mats.pages) m.emissiveIntensity = n * 0.95;
  mats.side.emissiveIntensity = 0.05 + n * 0.8;
  mats.board.emissiveIntensity = 0.15 + n * 0.7;
}

/* ── 品物の形。色は頂点に持たせる ── */
const paint = (parts) => {
  const pos = [];
  const col = [];
  const c = new THREE.Color();
  for (const [geo, color, at = [0, 0, 0], scale = [1, 1, 1], rot = [0, 0, 0]] of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scale)));
    g.computeVertexNormals();
    const p = g.attributes.position;
    const n = g.attributes.normal;
    c.set(color);
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      // 上と手前を明るく、下を暗くして立体に見せる
      const k = 0.78 + n.getY(i) * 0.22 + n.getZ(i) * 0.1;
      col.push(c.r * k, c.g * k, c.b * k);
    }
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.computeBoundingSphere();
  return out;
};

let goods = null;
/** 原点は底の中心、手前が +z */
export function goodsGeometry() {
  if (goods) return goods;
  const ball = new THREE.SphereGeometry(1, 8, 5);
  const round = new THREE.IcosahedronGeometry(1, 0);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const cone = new THREE.ConeGeometry(1, 1, 6);
  const tube = new THREE.CylinderGeometry(1, 1, 1, 8);
  const half = new THREE.CircleGeometry(1, 14, 0, Math.PI);
  const books = [];
  const spines = ['#8c2f2a', '#2c4c7a', '#d8c9a3', '#3d6a48', '#c97f2d', '#54446b', '#e8e4da', '#26303a'];
  let x = -0.2;
  for (let i = 0; x < 0.2; i++) {
    const w = 0.022 + hashAt(i, 3.3) * 0.028;
    const h = 0.16 + hashAt(3.7, i) * 0.09;
    books.push([box, spines[(i * 5) % spines.length], [x + w / 2, h / 2, 0], [w * 0.92, h, 0.14]]);
    x += w;
  }
  const veg = [];
  for (let i = 0; i < 12; i++) veg.push([round, ['#d5402b', '#e98a1f', '#4f8a34', '#7a3f86'][Math.floor(i / 3) % 4], [(i % 4 - 1.5) * 0.085, 0.14 + (i % 3 === 1 ? 0.02 : 0), (Math.floor(i / 4) - 1) * 0.09], [0.048, 0.044, 0.048]]);
  goods = {
    daruma: paint([
      [ball, '#c01f18', [0, 0.13, 0], [0.12, 0.135, 0.11]],
      [ball, '#f3dcc0', [0, 0.16, 0.078], [0.07, 0.06, 0.045]],
      [ball, '#171310', [-0.028, 0.172, 0.12], [0.016, 0.016, 0.008]],
      [ball, '#171310', [0.028, 0.172, 0.12], [0.016, 0.016, 0.008]],
      [box, '#d9a62e', [0, 0.07, 0.108], [0.05, 0.07, 0.008]]
    ]),
    neko: paint([
      [ball, '#f6f3ec', [0, 0.09, 0], [0.085, 0.095, 0.07]],
      [ball, '#f6f3ec', [0, 0.215, 0.005], [0.08, 0.068, 0.062]],
      [cone, '#f6f3ec', [-0.048, 0.285, 0], [0.026, 0.045, 0.018]],
      [cone, '#f6f3ec', [0.048, 0.285, 0], [0.026, 0.045, 0.018]],
      [tube, '#f6f3ec', [0.085, 0.2, 0.02], [0.022, 0.11, 0.022], [0, 0, -0.25]],
      [ball, '#171310', [-0.028, 0.225, 0.062], [0.01, 0.012, 0.005]],
      [ball, '#171310', [0.028, 0.225, 0.062], [0.01, 0.012, 0.005]],
      [box, '#c01f18', [0, 0.158, 0.045], [0.11, 0.022, 0.05]],
      [ball, '#e3b02f', [0, 0.14, 0.075], [0.02, 0.02, 0.012]],
      [ball, '#e3b02f', [-0.02, 0.07, 0.07], [0.038, 0.052, 0.01]]
    ]),
    fan: paint([
      [half, '#f2ead8', [0, 0.11, 0], [0.13, 0.13, 1]],
      [half, '#c5392c', [0, 0.11, 0.002], [0.055, 0.055, 1]],
      [box, '#7a5a30', [0, 0.055, 0.004], [0.012, 0.11, 0.008]]
    ]),
    crate: paint([
      [box, '#a57c46', [0, 0.06, 0], [0.4, 0.12, 0.3]],
      [box, '#3a2b18', [0, 0.121, 0], [0.37, 0.004, 0.27]],
      ...veg
    ]),
    melon: paint([[ball, '#4d8a3c', [0, 0.14, 0], [0.14, 0.14, 0.14]], [tube, '#6a5a2a', [0, 0.29, 0], [0.012, 0.05, 0.012]]]),
    books: paint(books),
    box: paint([[box, '#d94a3a', [0, 0.1, 0], [0.24, 0.2, 0.12]], [box, '#f4efe2', [0, 0.12, 0.062], [0.17, 0.1, 0.004]], [ball, '#f2b705', [0, 0.12, 0.066], [0.035, 0.035, 0.006]]]),
    capsule: paint([[box, '#d7322a', [0, 0.14, 0], [0.22, 0.28, 0.2]], [box, '#bfe4f4', [0, 0.36, 0], [0.2, 0.16, 0.18]], [ball, '#f2b705', [-0.04, 0.32, 0.09], [0.03, 0.03, 0.02]], [ball, '#3f8f4f', [0.04, 0.34, 0.09], [0.03, 0.03, 0.02]], [tube, '#e8e8e8', [0, 0.12, 0.105], [0.04, 0.02, 0.04], [Math.PI / 2, 0, 0]]]),
    lantern: paint([[tube, '#d8362a', [0, 0, 0], [0.14, 0.3, 0.14]], [tube, '#1f1a16', [0, 0.165, 0], [0.1, 0.035, 0.1]], [tube, '#1f1a16', [0, -0.165, 0], [0.1, 0.035, 0.1]]])
  };
  return goods;
}

/* ── 商品を描く。全部の店を一度に描くと重いので、近くの店だけ ── */
export class GoodsPool {
  constructor(parent) {
    this.parent = parent;
    this.meshes = null;
    this.key = '';
  }

  /** x, z は実寸(m) */
  update(cells, x, z) {
    if (!FACADES) return;
    let built = '';
    for (const c of cells.values()) if (c.built) built += `|${c.key}`;
    const key = `${Math.round(x / 6)},${Math.round(z / 6)}${built}`;
    if (key === this.key) return;
    this.key = key;
    if (!this.meshes) {
      const M = facadeMaterials();
      this.meshes = {};
      for (const [name, geo] of Object.entries(goodsGeometry())) {
        const mesh = new THREE.InstancedMesh(geo, M.goods, 500);
        mesh.count = 0;
        mesh.frustumCulled = false;
        this.parent.add(mesh);
        this.meshes[name] = mesh;
      }
    }
    const near = [];
    for (const c of cells.values()) {
      for (const s of c.built?.shops || []) {
        const d = Math.hypot(s.x - x, s.z - z);
        if (d < 45) near.push({ d, s });
      }
    }
    near.sort((a, b) => a.d - b.d);
    const count = {};
    const o = new THREE.Object3D();
    for (const { s } of near) {
      for (const [name, items] of Object.entries(s.goods)) {
        const mesh = this.meshes[name];
        for (const it of items) {
          const n = count[name] || 0;
          if (n >= 500) break;
          o.position.set(...it.p);
          o.rotation.set(0, it.ry, 0);
          o.scale.setScalar(it.s);
          o.updateMatrix();
          mesh.setMatrixAt(n, o.matrix);
          count[name] = n + 1;
        }
      }
    }
    for (const [name, mesh] of Object.entries(this.meshes)) {
      mesh.count = count[name] || 0;
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
}

/* ── 貼る ── */
const rect = (entry, u0 = 0, u1 = 1, v0 = 0, v1 = 1) => {
  const { cols, rows } = FACADES;
  const c = entry.slot % cols;
  const r = Math.floor(entry.slot / cols);
  const eu = 1.5 / 2048;
  const ev = 1.5 / 1536;
  const a = c / cols + eu;
  const b = (c + 1) / cols - eu;
  const lo = 1 - (r + 1) / rows + ev;
  const hi = 1 - r / rows - ev;
  const ua = a + (b - a) * u0;
  const ub = a + (b - a) * u1;
  return [[ua, lo + (hi - lo) * v0], [ub, lo + (hi - lo) * v0], [ub, lo + (hi - lo) * v1], [ua, lo + (hi - lo) * v1]];
};

/**
 * 壁1枚。f は外から見て左端から右へ測る座標系。
 * soup.quad(左下, 右下, 右上, 左上) の順で表が外を向く
 */
const frame = (ax, az, bx, bz) => {
  const len = Math.hypot(bx - ax, bz - az);
  // 外から見た左端は b、右端は a
  const tx = (ax - bx) / len;
  const tz = (az - bz) / len;
  const nx = (bz - az) / len;
  const nz = -(bx - ax) / len;
  return { len, nx, nz, at: (s, y, out = 0) => [bx + tx * s + nx * out, y, bz + tz * s + nz * out], xz: (s, out = 0) => [bx + tx * s + nx * out, bz + tz * s + nz * out] };
};

const panel = (soup, f, s0, s1, y0, y1, uvs, color, out = 0) => soup.quad(f.at(s0, y0, out), f.at(s1, y0, out), f.at(s1, y1, out), f.at(s0, y1, out), uvs, color);

const UPPER_FOR = { house: [4, 5, 6, 7, 14], flat: [0, 1, 2, 3, 4, 13, 15, 14], office: [8, 9, 11, 10, 3], shop: [5, 0, 2, 12, 10, 7] };

// 写真ごとの写り方。上の階は何階分写っているか、住まいは下から何割を1階に使うか(写真の順は tools/gen_facades.py の UPPER と HOUSE)
const UPPER_SPAN = [2, 2, 2, 2, 2, 2, 2, 1, 3, 2, 1, 2, 2, 1, 2, 2];
const HOUSE_CROP = [0.68, 0.85, 0.72, 0.95, 1, 0.55, 0.92, 1];

/** 道の線分を引きやすくする */
export function roadIndex(roads) {
  const size = 40;
  const map = new Map();
  for (const r of roads) {
    if (r.path || r.motorway) continue;
    for (let i = 1; i < r.pts.length; i++) {
      const seg = { pts: [r.pts[i - 1], r.pts[i]], w: r.w };
      const [[ax, az], [bx, bz]] = seg.pts;
      const pad = r.w / 2 + 12;
      for (let x = Math.floor((Math.min(ax, bx) - pad) / size); x <= Math.floor((Math.max(ax, bx) + pad) / size); x++) {
        for (let z = Math.floor((Math.min(az, bz) - pad) / size); z <= Math.floor((Math.max(az, bz) + pad) / size); z++) {
          const k = `${x},${z}`;
          if (!map.has(k)) map.set(k, []);
          map.get(k).push(seg);
        }
      }
    }
  }
  /** 壁の前に道があるか。返すのは道の幅(無ければ 0) */
  return (x, z, nx, nz) => {
    const px = x + nx * 2.5;
    const pz = z + nz * 2.5;
    let width = 0;
    for (const s of map.get(`${Math.floor(px / size)},${Math.floor(pz / size)}`) || []) {
      const near = nearestOnLine(px, pz, s.pts);
      if (near.d < s.w / 2 + 5 && (near.x - x) * nx + (near.z - z) * nz > 0) width = Math.max(width, s.w);
    }
    return width;
  };
}

/** くぼみが建物の中に収まるか */
function notchFits(pts, f, i, s0, s1, depth) {
  for (const s of [s0, (s0 + s1) / 2, s1]) {
    for (const d of [depth * 0.5, depth + 0.25]) {
      const [x, z] = f.xz(s, -d);
      if (!inRing(x, z, pts)) return false;
    }
  }
  const [x, z] = f.xz((s0 + s1) / 2, -depth / 2);
  for (let k = 0; k < pts.length; k++) {
    if (k === i) continue;
    if (nearestOnLine(x, z, [pts[k], pts[(k + 1) % pts.length]]).d < Math.min(depth * 0.5, 0.9)) return false;
  }
  return true;
}

/** 中に入れる店を1つ作る。当たりの箱を solids に足す */
function openShop(out, f, s0, s1, floor, split, kind, seed) {
  const M = facadeMaterials();
  const shop = OPEN[kind];
  const w = s1 - s0;
  const depth = 1.9;
  const top = split - 0.85;
  const col = new THREE.Color();
  const rgb = (hex, k = 1) => {
    col.set(hex);
    return [col.r * k, col.g * k, col.b * k];
  };
  const inside = out.soups.inside;
  const P = (s, y, d) => f.at(s, y, -d);
  const face = (a, b, c, d, color) => inside.quad(a, b, c, d, null, color);
  // 床は板張り。1枚ずつ色を変える
  const planks = Math.max(4, Math.round(w / 0.22));
  for (let k = 0; k < planks; k++) {
    const a = s0 + (w * k) / planks;
    const b = s0 + (w * (k + 1)) / planks;
    face(P(a, floor, 0), P(b, floor, 0), P(b, floor, depth), P(a, floor, depth), rgb('#8a6440', 0.55 + hashAt(k, seed) * 0.3));
  }
  face(P(s0, floor, depth), P(s1, floor, depth), P(s1, top, depth), P(s0, top, depth), rgb('#d9cbb0', 0.62));
  // 坂で床が道より高い時の、手前の上がり框
  face(P(s0, floor - 0.12, 0), P(s1, floor - 0.12, 0), P(s1, floor, 0), P(s0, floor, 0), rgb('#6b4a2c', 0.8));
  face(P(s0, floor, 0), P(s0, floor, depth), P(s0, top, depth), P(s0, top, 0), rgb('#cbbb9c', 0.7));
  face(P(s1, floor, depth), P(s1, floor, 0), P(s1, top, 0), P(s1, top, depth), rgb('#cbbb9c', 0.7));
  face(P(s0, top, depth), P(s1, top, depth), P(s1, top, 0), P(s0, top, 0), rgb('#6e5d46', 0.7));
  // 天井の明かり
  face(P(s0 + 0.4, top - 0.004, 1.1), P(s1 - 0.4, top - 0.004, 1.1), P(s1 - 0.4, top - 0.004, 0.85), P(s0 + 0.4, top - 0.004, 0.85), rgb('#fff3d6', 1.5));
  // 間口の上の壁と看板
  face(P(s0, top, 0), P(s1, top, 0), P(s1, split, 0), P(s0, split, 0), rgb('#4a3b2c', 0.8));
  const v1 = 1 - kind / OPEN.length;
  const v0 = v1 - 1 / OPEN.length;
  panel(out.soups.board, f, s0 + 0.1, s1 - 0.1, top + 0.14, split - 0.14, [[0, v0], [1, v0], [1, v1], [0, v1]], [1, 1, 1], 0.03);
  // 柱
  for (const s of [s0, s1]) {
    face(P(s - 0.05, floor, -0.02), P(s + 0.05, floor, -0.02), P(s + 0.05, top, -0.02), P(s - 0.05, top, -0.02), rgb('#4a3524', 0.9));
  }
  // のれん。すき間を空けて垂らす
  const strips = Math.max(3, Math.round(w / 0.55));
  for (let k = 0; k < strips; k++) {
    const a = s0 + (w * k) / strips + 0.015;
    const b = s0 + (w * (k + 1)) / strips - 0.015;
    out.soups.awning.quad(f.at(a, top - 0.55, 0.04), f.at(b, top - 0.55, 0.04), f.at(b, top, 0.02), f.at(a, top, 0.02), null, rgb(shop.bg));
  }
  const ry = Math.atan2(f.nx, f.nz);
  // 商品は店ごとに控えて、近い店の分だけ描く(GoodsPool)
  const stock = { x: f.xz((s0 + s1) / 2)[0], z: f.xz((s0 + s1) / 2)[1], goods: {} };
  out.shops.push(stock);
  const put = (name, s, y, d, scale = 1, turn = 0) => (stock.goods[name] ||= []).push({ p: P(s, y, d), ry: ry + turn, s: scale });
  if (kind === 0) for (const s of [s0 + 0.22, s1 - 0.22]) put('lantern', s, top - 0.85, -0.1);
  // ひな壇。段の上に品物を並べる。虫は段をよじ登れる
  const steps = [[1.0, 0.34], [1.35, 0.64], [1.66, 0.98]];
  steps.forEach(([d0, h], i) => {
    const d1 = i < 2 ? steps[i + 1][0] : depth - 0.01;
    const a = s0 + 0.12;
    const b = s1 - 0.12;
    const y = floor + h;
    face(P(a, floor, d0), P(b, floor, d0), P(b, y, d0), P(a, y, d0), rgb(shop.cloth, 0.72));
    face(P(a, y, d0), P(b, y, d0), P(b, y, d1), P(a, y, d1), rgb(shop.cloth, 0.95));
    face(P(a, floor, d1), P(a, floor, d0), P(a, y, d0), P(a, y, d1), rgb(shop.cloth, 0.6));
    face(P(b, floor, d0), P(b, floor, d1), P(b, y, d1), P(b, y, d0), rgb(shop.cloth, 0.6));
    out.solids.push({ poly: [f.xz(a, -d0), f.xz(b, -d0), f.xz(b, -d1), f.xz(a, -d1)], base: floor - 0.05, roofY: y });
    const gap = shop.goods[i % shop.goods.length] === 'crate' ? 0.48 : shop.goods[i % shop.goods.length] === 'books' ? 0.46 : 0.3;
    let k = 0;
    for (let s = a + gap / 2; s <= b - gap / 2 + 0.001; s += gap) {
      const name = shop.goods[(i + k + (seed % 7)) % shop.goods.length];
      put(name, s, y, (d0 + d1) / 2, 0.8 + hashAt(s * 7, seed + i) * 0.3, (hashAt(seed, s * 3) - 0.5) * 0.3);
      k++;
    }
  });
  // 床の当たり(坂でも床の高さを歩く)
  out.solids.push({ poly: [f.xz(s0, 0.1), f.xz(s1, 0.1), f.xz(s1, -depth), f.xz(s0, -depth)], base: floor - 0.1, roofY: floor, flat: true });
  // 左右の壁にも棚の品
  for (const [s, turn] of [[s0 + 0.14, Math.PI / 2], [s1 - 0.14, -Math.PI / 2]]) {
    for (const h of [1.15, 1.65]) {
      face(P(s - 0.13, floor + h, 0.25), P(s + 0.13, floor + h, 0.25), P(s + 0.13, floor + h, 0.95), P(s - 0.13, floor + h, 0.95), rgb('#7a5a38', 0.9));
      for (let d = 0.38; d < 0.9; d += 0.27) put(shop.goods[Math.floor(hashAt(d * 9, seed + h) * shop.goods.length)], s, floor + h + 0.002, d, 0.7, turn);
    }
  }
  return M;
}

/** 袖看板と日よけ */
function decorate(out, f, s0, s1, floor, split, shopEntry, seed) {
  const M = facadeMaterials();
  const id = shopEntry.id.replace('shop_', '');
  const col = new THREE.Color();
  if (AWNING.has(id)) {
    col.set(AWNING_COLORS[seed % AWNING_COLORS.length]);
    const y1 = floor + 2.62;
    const y0 = floor + 2.34;
    const stripes = Math.max(4, Math.round((s1 - s0) / 0.3));
    for (let k = 0; k < stripes; k++) {
      const a = s0 + 0.12 + ((s1 - s0 - 0.24) * k) / stripes;
      const b = s0 + 0.12 + ((s1 - s0 - 0.24) * (k + 1)) / stripes;
      const tone = k % 2 ? [col.r, col.g, col.b] : [0.82, 0.8, 0.74];
      out.soups.awning.quad(f.at(a, y0, 0.66), f.at(b, y0, 0.66), f.at(b, y1, 0.01), f.at(a, y1, 0.01), null, tone);
      out.soups.awning.quad(f.at(a, y0 - 0.14, 0.66), f.at(b, y0 - 0.14, 0.66), f.at(b, y0, 0.66), f.at(a, y0, 0.66), null, tone);
    }
  }
  const slot = M.names.findIndex((s) => s.id === shopEntry.id);
  if (slot >= 0 && slot < 64 && seed % 5 < 2) {
    const u0 = (slot % 32) / 32;
    const v1 = 1 - Math.floor(slot / 32) / 2;
    const uv = [[u0, v1 - 0.5], [u0 + 1 / 32, v1 - 0.5], [u0 + 1 / 32, v1], [u0, v1]];
    const y0 = split + 0.15;
    const y1 = y0 + 1.7;
    const s = s1 - 0.18;
    // 壁から直角に突き出す。両面
    out.soups.side.quad(f.at(s, y0, 0.08), f.at(s, y0, 0.52), f.at(s, y1, 0.52), f.at(s, y1, 0.08), uv, [1, 1, 1]);
    out.soups.side.quad(f.at(s + 0.07, y0, 0.52), f.at(s + 0.07, y0, 0.08), f.at(s + 0.07, y1, 0.08), f.at(s + 0.07, y1, 0.52), uv, [1, 1, 1]);
    out.soups.awning.quad(f.at(s, y0, 0.52), f.at(s + 0.07, y0, 0.52), f.at(s + 0.07, y1, 0.52), f.at(s, y1, 0.52), null, [0.3, 0.3, 0.32]);
  }
}

/**
 * 建物1棟の壁を写真で作る。
 * info: { pts, base, ground, top, kind, shop, seed, open, height(x, z), facing(x, z, nx, nz) }
 * out: { soups, shops, solids }
 * 返り値: くぼみを入れた1階の多角形(くぼみが無ければ null)と、1階の天井の高さ
 */
export function addFacade(out, info) {
  const { pts, base, ground, top, kind, shop, seed, facing } = info;
  let split = Math.min(top, ground + 3.4);
  if (top - split < 1.4) split = top;
  const upperPool = UPPER_FOR[kind];
  const upper = FACADES.upper.length;
  const upperIndex = upperPool[seed % upperPool.length] % upper;
  const upperEntry = FACADES.upper[upperIndex];
  const span = UPPER_SPAN[upperIndex] || 1;
  const floors = split < top ? Math.max(1, Math.round((top - split) / 3.05)) : 0;
  const floorH = floors ? (top - split) / floors : 0;
  const tone = 0.9 + (seed % 11) * 0.01;
  const color = [tone, tone * (0.98 + (seed % 5) * 0.008), tone * (0.96 + (seed % 7) * 0.008)];
  const notched = [];
  let opened = 0;
  const M = facadeMaterials();
  const page = (entry) => out.soups[`p${entry.page}`];
  const house = (i) => FACADES.house[i % FACADES.house.length];
  for (let i = 0; i < pts.length; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[(i + 1) % pts.length];
    notched.push(pts[i]);
    if (Math.hypot(bx - ax, bz - az) < 0.2) continue;
    const f = frame(ax, az, bx, bz);
    const [mx, mz] = f.xz(f.len / 2);
    const road = f.len > 1.6 ? facing(mx, mz, f.nx, f.nz) : 0;

    // 上の階: 建物ごとに同じ柄を積む
    if (floors) {
      // 写真に写っている階数ぶんをまとめて貼る。横幅も階数に合わせる
      const n = Math.max(1, Math.round(f.len / (4.1 * span)));
      const frac = Math.min(1, f.len / n / (2.8 * span));
      for (let k = 0; k < floors; k += span) {
        const count = Math.min(span, floors - k);
        const uvs = rect(upperEntry, 0.5 - frac / 2, 0.5 + frac / 2, 0, count / span);
        for (let j = 0; j < n; j++) panel(page(upperEntry), f, (f.len * j) / n, (f.len * (j + 1)) / n, split + floorH * k, split + floorH * (k + count), uvs, color);
      }
    }

    // 1階
    const bays = Math.max(1, Math.round(f.len / (shop && road ? 4.4 : 3.8)));
    const bw = f.len / bays;
    const holes = [];
    for (let j = 0; j < bays; j++) {
      const s0 = bw * j;
      const s1 = s0 + bw;
      const [cx, cz] = f.xz((s0 + s1) / 2);
      const roll = hashAt(cx * 1.31, cz * 1.73);
      if (shop && road && bw >= 2.4) {
        const openRoll = hashAt(cz * 2.17, cx * 0.91);
        // 坂がきつい所は、床と地面がずれるので作らない
        const levels = info.open && opened < 1 && !holes.length && bw >= 3 && openRoll < 0.07 ? [f.xz(s0, 0), f.xz(s1, 0), f.xz(s0, -1.9), f.xz(s1, -1.9)].map(([x, z]) => info.height(x, z)) : null;
        const level = levels && Math.max(...levels);
        if (levels && level - Math.min(...levels) < 0.07 && split - level > 2.9 && notchFits(pts, f, i, s0 + 0.14, s1 - 0.14, 1.9)) {
          opened++;
          holes.push([s0 + 0.14, s1 - 0.14]);
          openShop(out, f, s0 + 0.14, s1 - 0.14, level + 0.012, split, Math.floor(roll * OPEN.length), seed);
          // くぼみの両脇の柱の面
          for (const [a, b] of [[s0, s0 + 0.14], [s1 - 0.14, s1]]) panel(page(house(6)), f, a, b, base, split, rect(house(6), 0.4, 0.45), [0.5, 0.45, 0.4]);
          continue;
        }
        const list = FACADES.shop;
        // 場所で選ぶ。隣どうしは違う店になる
        const at = (Math.floor(cx / 4.3) * 7 + Math.floor(cz / 4.3) * 17 + seed + j * 11 + i * 5) % list.length;
        const entry = list[(at + list.length) % list.length];
        const frac = Math.min(1, bw / 3.2);
        panel(page(entry), f, s0, s1, ground - 0.02, split, rect(entry, 0.5 - frac / 2, 0.5 + frac / 2), color);
        if (base < ground - 0.02) panel(page(entry), f, s0, s1, base, ground - 0.02, rect(entry, 0.1, 0.2, 0, 0.04), [0.45, 0.45, 0.45]);
        decorate(out, f, s0, s1, ground, split, entry, Math.floor(roll * 1000));
      } else {
        const pick = road ? (kind === 'flat' || kind === 'office' ? [4, 4, 0, 5] : [0, 1, 3, 5, 2, 6]) : [6, 7, 6, 7, 1];
        const index = pick[Math.floor(roll * pick.length)] % FACADES.house.length;
        const entry = house(index);
        const crop = HOUSE_CROP[index] || 1;
        const frac = Math.min(1, Math.max(0.7, (bw * crop) / 3));
        panel(page(entry), f, s0, s1, ground - 0.02, split, rect(entry, 0.5 - frac / 2, 0.5 + frac / 2, 0, crop), color);
        if (base < ground - 0.02) panel(page(entry), f, s0, s1, base, ground - 0.02, rect(entry, 0.1, 0.2, 0, 0.04), [0.45, 0.45, 0.45]);
      }
    }
    // くぼみを多角形に入れる。辺は a → b の向きで、外から見ると b が左
    for (const [s0, s1] of holes) notched.push(f.xz(s1), f.xz(s1, -1.9), f.xz(s0, -1.9), f.xz(s0));
  }
  return { notched: opened ? notched : null, split, pages: M.pages.length };
}
