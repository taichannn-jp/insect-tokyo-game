// 足元の世界に並べる部品の形。寸法はすべて実寸(m)、足元が y=0、壁の部品は +z が表。
import * as THREE from 'three';

/** 色の違う部品を1つの形にまとめる */
function join(parts) {
  const pos = [];
  const nor = [];
  const uv = [];
  const col = [];
  const c = new THREE.Color();
  for (const [geo, color, m] of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (m) g.applyMatrix4(m);
    pos.push(...g.attributes.position.array);
    nor.push(...g.attributes.normal.array);
    if (g.attributes.uv) uv.push(...g.attributes.uv.array);
    else for (let i = 0; i < g.attributes.position.count; i++) uv.push(0, 0);
    if (g.attributes.color) col.push(...g.attributes.color.array);
    else {
      c.set(color);
      for (let i = 0; i < g.attributes.position.count; i++) col.push(c.r, c.g, c.b);
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}

const M = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (r, h, n = 12, r2 = r) => new THREE.CylinderGeometry(r, r2, h, n);

const rnd = (n) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** 先の細い葉や草の帯。根元から先へ、色を明るくする */
function blade(len, width, lean, yaw, base, tip, seg = 4) {
  const pos = [];
  const col = [];
  const a = new THREE.Color(base);
  const b = new THREE.Color(tip);
  const c = new THREE.Color();
  const ring = (i) => {
    const t = i / seg;
    const y = len * (t - 0.28 * lean * t * t);
    const z = len * lean * t * t * 0.75;
    const w = (width / 2) * (1 - t ** 2.2);
    return { l: [-w, y, z], r: [w, y, z], c: c.copy(a).lerp(b, t).toArray() };
  };
  for (let i = 0; i < seg; i++) {
    const p = ring(i);
    const q = ring(i + 1);
    for (const [v, cc] of [[p.l, p.c], [p.r, p.c], [q.r, q.c], [p.l, p.c], [q.r, q.c], [q.l, q.c]]) {
      pos.push(...v);
      col.push(...cc);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  // 法線は上向きにそろえる。面ごとに変えると、節のような段が出る
  const nor = new Float32Array(pos.length);
  for (let i = 0; i < pos.length; i += 3) {
    nor[i] = 0;
    nor[i + 1] = 0.86;
    nor[i + 2] = 0.51;
  }
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.rotateY(yaw);
  return g;
}

/** 葉の絵(4列×2段)の1枚を、少し反らせて置く */
function leafCard(len, wid, cell, curl, m) {
  const g = new THREE.PlaneGeometry(len, wid, 4, 2);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / len;
    const z = p.getZ(i) / wid;
    p.setY(i, len * curl * (x * x * 1.6 - 0.1) + Math.abs(z) * wid * 0.28);
    uv.setXY(i, ((cell % 4) + uv.getX(i)) / 4, 1 - (Math.floor(cell / 4) + 1 - uv.getY(i)) / 2);
  }
  g.computeVertexNormals();
  g.applyMatrix4(m);
  return g;
}

function lump(radius, detail, rough, squash, seed) {
  const g = new THREE.IcosahedronGeometry(radius, detail);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const k = 1 + (rnd(Math.round(x * 9000) + Math.round(y * 7000) * 3 + Math.round(z * 5000) * 7 + seed) - 0.5) * rough;
    p.setXYZ(i, x * k, Math.max(y, -radius * 0.25) * k * squash, z * k);
  }
  g.computeVertexNormals();
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / radius / 2 + 0.5, p.getZ(i) / radius / 2 + 0.5);
  return g;
}

function manholeTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 512;
  const c = cv.getContext('2d');
  c.fillStyle = '#4d4a45';
  c.fillRect(0, 0, 512, 512);
  c.translate(256, 256);
  c.strokeStyle = '#2c2a27';
  c.lineWidth = 14;
  for (const r of [238, 188, 66]) {
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.stroke();
  }
  c.fillStyle = '#6a655c';
  for (let i = 0; i < 16; i++) {
    c.save();
    c.rotate((i / 16) * Math.PI * 2);
    c.fillRect(196, -12, 34, 24);
    c.restore();
  }
  // さくらの模様
  for (let k = 0; k < 8; k++) {
    c.save();
    c.rotate((k / 8) * Math.PI * 2);
    c.translate(126, 0);
    for (let p = 0; p < 5; p++) {
      c.rotate((Math.PI * 2) / 5);
      c.beginPath();
      c.ellipse(20, 0, 22, 13, 0, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }
  c.fillStyle = '#8a8478';
  c.font = '700 46px "Hiragino Mincho ProN", serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('下水', 0, 2);
  for (let i = 0; i < 1600; i++) {
    c.fillStyle = `rgba(${rnd(i) > 0.5 ? '255,240,220' : '20,15,10'},.14)`;
    c.fillRect(rnd(i + 5) * 512 - 256, rnd(i + 9) * 512 - 256, 3, 3);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

let made = null;
export function prefabs() {
  if (made) return made;
  const loader = new THREE.TextureLoader();
  const tex = (name, srgb = true) => {
    const t = loader.load(`./assets/micro/${name}.webp`);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    return t;
  };
  const std = (o = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, ...o });
  const plain = std();
  const both = std({ side: THREE.DoubleSide, roughness: 0.72 });
  const metal = std({ metalness: 0.75, roughness: 0.38 });
  const gloss = std({ roughness: 0.28, metalness: 0.15 });
  const leafMat = std({ map: tex('leaf'), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.75 });
  const mossMat = new THREE.MeshStandardMaterial({ map: tex('moss'), normalMap: tex('moss_n', false), normalScale: new THREE.Vector2(2.2, 2.2), roughness: 1 });
  const barkMat = new THREE.MeshStandardMaterial({ map: tex('bark'), normalMap: tex('bark_n', false), roughness: 0.95 });

  /* 草むら: 8枚の葉 */
  const grass = join([...Array(11)].map((_, i) => [blade(0.022 + rnd(i) * 0.042, 0.0018 + rnd(i + 3) * 0.0016, 0.35 + rnd(i + 7) * 1.0, i * 2.4, 0x34561b, i % 3 ? 0x84b23f : 0xb4cc5c, 6), 0, M((rnd(i + 11) - 0.5) * 0.016, 0, (rnd(i + 13) - 0.5) * 0.016)]));

  /* クローバー: 3本の柄の先に小葉3枚 */
  const leaflet = new THREE.CircleGeometry(0.0055, 9).rotateX(-Math.PI / 2);
  const clover = join([0, 1, 2].flatMap((k) => {
    const x = (rnd(k + 31) - 0.5) * 0.028;
    const z = (rnd(k + 37) - 0.5) * 0.028;
    const h = 0.012 + rnd(k + 41) * 0.016;
    return [[cyl(0.0007, h, 5), 0x567d2e, M(x, h / 2, z)], ...[0, 1, 2].map((j) => [leaflet, 0x4f8f36, M(x + Math.cos(j * 2.094) * 0.0055, h, z + Math.sin(j * 2.094) * 0.0055, 0, 0, 0)])];
  }));

  /* タンポポ(高さ0.1) */
  const petal = blade(0.02, 0.0036, 0.15, 0, 0xe8a800, 0xffe13d, 2);
  const dandelion = join([
    [cyl(0.0024, 0.097, 7, 0.003), 0x7a9a45, M(0, 0.0485, 0)],
    [cyl(0.009, 0.009, 10, 0.004), 0x4c6b25, M(0, 0.093, 0)],
    ...[...Array(34)].map((_, i) => [petal, 0, new THREE.Matrix4().makeRotationY(i * 2.399).multiply(M(0, 0.096, 0.001, Math.PI / 2 - 0.08 - (i % 3) * 0.13))]),
    ...[...Array(7)].map((_, i) => [blade(0.06, 0.014, 1.15, i * 0.9, 0x33591c, 0x6b9a35), 0])
  ]);

  /* オオバコ(高さ0.1): 上に乗れる大きな葉 */
  const broadleaf = join([
    [cyl(0.0022, 0.097, 6), 0x6f8f3c, M(0, 0.0485, 0)],
    [new THREE.CircleGeometry(0.03, 18).rotateX(-Math.PI / 2), 0x558a2c, M(0, 0.0995, 0, 0, 0, 0, 1, 1, 0.78)],
    [box(0.056, 0.0006, 0.0014), 0xa7c46a, M(0, 0.1003, 0)],
    ...[-1, 1].flatMap((s) => [0, 1, 2].map((k) => [box(0.022, 0.0005, 0.0008), 0x93b35c, M(-0.012 + k * 0.012, 0.1002, s * 0.008, 0, s * -0.7, 0)])),
    ...[...Array(6)].map((_, i) => [blade(0.052, 0.024, 1.2, i * 1.05, 0x2f551b, 0x5e8c30), 0])
  ]);

  /* 落ち葉: 絵の違う4枚を少し散らす */
  const leaf = join([0, 1, 2, 3].map((k) => [leafCard(0.052 + rnd(k + 51) * 0.02, 0.03, k, 0.12 + rnd(k + 53) * 0.2, M((rnd(k + 55) - 0.5) * 0.09, k * 0.0016, (rnd(k + 57) - 0.5) * 0.09, (rnd(k + 59) - 0.5) * 0.3, k * 1.9 + rnd(k), 0)), 0xffffff]));

  const moss = lump(0.014, 2, 0.55, 0.55, 3);
  const pebble = lump(0.0042, 0, 0.75, 0.7, 11);

  const twig = join([
    [cyl(0.0026, 0.07, 7, 0.0032), 0xffffff, M(0, 0.003, 0, 0, 0, Math.PI / 2)],
    [cyl(0.0018, 0.045, 6, 0.0026), 0xffffff, M(0.05, 0.004, 0.009, 0, -0.42, Math.PI / 2)],
    [cyl(0.0012, 0.03, 5, 0.0018), 0xffffff, M(0.008, 0.005, -0.012, 0, 0.9, Math.PI / 2)]
  ]);

  /* 落とし物 */
  const lie = (r, h, x, color, n = 24) => [cyl(r, h, n), color, M(x, r, 0, 0, 0, Math.PI / 2)];
  const can = join([lie(0.033, 0.104, 0, 0xc0202a), lie(0.0334, 0.026, -0.008, 0xf1efe8), lie(0.0308, 0.006, 0.055, 0xc9ced4), lie(0.0308, 0.006, -0.055, 0xc9ced4), lie(0.0318, 0.004, 0.06, 0x8f969e), lie(0.0318, 0.004, -0.06, 0x8f969e)]);
  const cap = join([[cyl(0.0148, 0.012, 21), 0x1e63b8, M(0, 0.006, 0)], [cyl(0.0155, 0.004, 21), 0x1a56a0, M(0, 0.002, 0)], [new THREE.TorusGeometry(0.009, 0.0006, 6, 24), 0xdfe8f5, M(0, 0.0122, 0, Math.PI / 2)]]);
  const butt = join([lie(0.004, 0.03, -0.008, 0xeeeae0, 12), lie(0.00405, 0.017, 0.0155, 0xc98a3c, 12), lie(0.0037, 0.004, -0.025, 0x6d6a66, 9)]);
  const coin = join([[new THREE.TorusGeometry(0.007, 0.0038, 3, 30), 0xd9b04a, M(0, 0.0009, 0, Math.PI / 2, 0, 0, 1, 1, 0.22)], [new THREE.TorusGeometry(0.0106, 0.0006, 6, 30), 0xe9c768, M(0, 0.0012, 0, Math.PI / 2)]]);
  const paper = new THREE.PlaneGeometry(0.058, 0.12, 1, 24).rotateX(-Math.PI / 2);
  {
    const p = paper.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const t = p.getZ(i) / 0.12;
      p.setY(i, 0.002 + Math.max(0, t) ** 2 * 0.09 + Math.sin(t * 19) * 0.0012);
    }
    paper.computeVertexNormals();
  }
  const receipt = join([[paper, 0xf4f1e8], ...[...Array(11)].map((_, i) => [box(0.02 + rnd(i + 61) * 0.026, 0.0004, 0.0016), 0x55524c, M(-0.004, 0.0038, -0.052 + i * 0.0052)])]);
  const straw = join([...Array(10)].map((_, i) => [cyl(0.003, 0.0152, 9), i % 2 ? 0xffffff : 0xe2455c, M(-0.0684 + i * 0.0152, 0.003, 0, 0, 0, Math.PI / 2)]));
  const gum = join([[lump(0.009, 2, 0.7, 0.3, 23), 0xb98f97]]);

  /* 側溝の水と鉄の格子 */
  const puddle = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const water = new THREE.MeshStandardMaterial({ color: 0x23312f, roughness: 0.06, metalness: 0.55, transparent: true, opacity: 0.78 });
  const grating = join([
    ...[...Array(16)].map((_, i) => [box(0.27, 0.008, 0.0062), 0x5d6268, M(0, -0.004, -0.233 + i * 0.0311)]),
    ...[-1, 1].map((s) => [box(0.012, 0.012, 0.498), 0x4a4f55, M(s * 0.135, -0.005, 0)]),
    ...[-0.06, 0.06].map((x) => [box(0.004, 0.004, 0.498), 0x50555b, M(x, -0.008, 0)])
  ]);

  const curb = join([[box(0.15, 0.1, 0.58), 0xb8b6ae, M(0, 0.05, 0)], [box(0.14, 0.004, 0.57), 0xc7c5bd, M(0, 0.101, 0)]]);
  const manhole = new THREE.CircleGeometry(0.31, 48).rotateX(-Math.PI / 2);
  const manholeMat = new THREE.MeshStandardMaterial({ map: manholeTexture(), metalness: 0.55, roughness: 0.55 });

  /* 壁ぎわ */
  const pipe = join([[cyl(0.028, 1, 12), 0xb9b2a4, M(0, 0.5, 0)]]);
  const ring = (r, t) => new THREE.TorusGeometry(r, t, 6, 40);
  const aircon = join([
    [box(0.78, 0.55, 0.28), 0xe6e4dc, M(0, 0.325, 0)],
    ...[-0.28, 0.28].map((x) => [box(0.07, 0.05, 0.34), 0x74777a, M(x, 0.025, 0)]),
    [new THREE.CircleGeometry(0.19, 40), 0x14171a, M(0, 0.33, 0.1405)],
    ...[0.19, 0.152, 0.114, 0.076, 0.04].map((r) => [ring(r, 0.0028), 0xc9c7c0, M(0, 0.33, 0.158)]),
    ...[0, 1, 2, 3].map((i) => [box(0.385, 0.004, 0.004), 0xc9c7c0, M(0, 0.33, 0.16, 0, 0, (i * Math.PI) / 4)]),
    ...[...Array(7)].map((_, i) => [box(0.14, 0.008, 0.006), 0xb4b2ab, M(0.29, 0.18 + i * 0.05, 0.142)]),
    ...[-0.39, 0.39].map((x) => [box(0.003, 0.5, 0.24), 0xcfcdc5, M(x, 0.33, 0)]),
    [cyl(0.014, 0.4, 8), 0xd8d5cc, M(0.42, 0.34, -0.09)],
    [cyl(0.008, 0.3, 8), 0x8d9196, M(0.45, 0.15, -0.09)]
  ]);
  const blades = join([
    ...[0, 1, 2, 3].map((i) => [new THREE.CircleGeometry(0.052, 14), 0x3b4046, new THREE.Matrix4().makeRotationZ((i * Math.PI) / 2).multiply(M(0.052, 0.016, 0, 0.45, 0, 0, 1, 0.62, 1))]),
    [cyl(0.022, 0.014, 14), 0x777d84, M(0, 0, 0.004, Math.PI / 2)]
  ]);
  const vent = join([
    [box(0.34, 0.27, 0.1), 0x9aa0a4, M(0, 0.135, -0.01)],
    [new THREE.CircleGeometry(0.105, 32), 0x0c0d0e, M(0, 0.135, 0.041)],
    [ring(0.11, 0.008), 0x767c80, M(0, 0.135, 0.046)],
    ...[0, 1, 2].map((i) => [box(0.36, 0.012, 0.09), 0x878d92, M(0, 0.262 - i * 0.022, 0.05 + i * 0.012, 0.35)]),
    [box(0.02, 0.14, 0.004), 0x6b4b23, M(-0.09, -0.06, 0.042)]
  ]);
  const underfloor = join([
    [new THREE.PlaneGeometry(0.32, 0.11), 0x060606, M(0, 0.055, 0)],
    ...[...Array(8)].map((_, i) => [box(0.007, 0.11, 0.008), 0x55595d, M(-0.14 + i * 0.04, 0.055, 0.004)]),
    [box(0.35, 0.014, 0.02), 0x7a7e82, M(0, 0.116, 0.004)],
    [box(0.35, 0.014, 0.02), 0x7a7e82, M(0, -0.004, 0.004)]
  ]);
  const pot = join([
    [cyl(0.12, 0.2, 20, 0.085), 0xa85a3a, M(0, 0.1, 0)],
    [cyl(0.13, 0.025, 20), 0xb9653f, M(0, 0.2, 0)],
    [new THREE.CircleGeometry(0.115, 20).rotateX(-Math.PI / 2), 0x2c2017, M(0, 0.213, 0)],
    ...[...Array(14)].map((_, i) => [blade(0.11 + rnd(i + 71) * 0.1, 0.035, 0.5 + rnd(i + 73) * 0.6, i * 2.4, 0x254a1a, 0x5b9438), 0, M(0, 0.21, 0)])
  ]);
  const crate = join([
    [box(0.36, 0.3, 0.27), 0xe0a912, M(0, 0.15, 0)],
    ...[-1, 1].flatMap((s) => [0, 1, 2, 3].map((i) => [box(0.05, 0.19, 0.004), 0x3a2b05, M(-0.12 + i * 0.08, 0.14, s * 0.1355)])),
    ...[0, 1, 2, 3, 4, 5].map((i) => [cyl(0.034, 0.05, 12), 0x5a3517, M(-0.11 + (i % 3) * 0.11, 0.315, -0.06 + Math.floor(i / 3) * 0.12)])
  ]);

  const P = (geo, mat, max, cast = false) => ({ geo, mat, max, cast });
  made = {
    pebble: P(pebble, new THREE.MeshStandardMaterial({ color: 0x8d8579, roughness: 0.9, flatShading: true }), 9000),
    moss: P(moss, mossMat, 5000),
    grass: P(grass, both, 4200, true),
    clover: P(clover, both, 1200),
    dandelion: P(dandelion, both, 260, true),
    broadleaf: P(broadleaf, both, 260, true),
    leaf: P(leaf, leafMat, 1600, true),
    twig: P(twig, barkMat, 500, true),
    can: P(can, metal, 60, true),
    cap: P(cap, gloss, 80, true),
    butt: P(butt, plain, 140, true),
    coin: P(coin, metal, 60, true),
    receipt: P(receipt, both, 60, true),
    straw: P(straw, gloss, 60, true),
    gum: P(gum, gloss, 60),
    puddle: P(puddle, water, 300),
    grating: P(grating, metal, 500, true),
    curb: P(curb, plain, 800, true),
    manhole: P(manhole, manholeMat, 80),
    pipe: P(pipe, gloss, 160, true),
    aircon: P(aircon, plain, 90, true),
    fan: P(blades, metal, 160),
    vent: P(vent, metal, 90, true),
    underfloor: P(underfloor, plain, 120),
    pot: P(pot, both, 90, true),
    crate: P(crate, plain, 90, true)
  };
  return made;
}
