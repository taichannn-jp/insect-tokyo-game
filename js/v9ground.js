// V9 追記6: 虫の目の高さでは画面の下半分が地面になるので、粒・ひび・落とし物まで描いた面を敷く。
import * as THREE from 'three';

const hex = (c) => `#${c.toString(16).padStart(6, '0')}`;
const S = 512;
const cache = new Map();

function paint(key, draw) {
  let tex = cache.get(key);
  if (tex) return tex;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  let seed = [...key].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) >>> 0;
  const r = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  draw(cv.getContext('2d'), r);
  tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  cache.set(key, tex);
  return tex;
}

function grain(c, r, n, a) {
  for (let i = 0; i < n; i++) {
    c.fillStyle = r() < 0.5 ? `rgba(0,0,0,${a * r()})` : `rgba(255,255,255,${a * r()})`;
    const s = 1 + r() * 4;
    c.fillRect(r() * S, r() * S, s, s);
  }
}
function cracks(c, r, n) {
  c.strokeStyle = 'rgba(0,0,0,0.35)';
  c.lineWidth = 1.5;
  for (let i = 0; i < n; i++) {
    let x = 30 + r() * (S - 60), y = 30 + r() * (S - 60);
    c.beginPath();
    c.moveTo(x, y);
    for (let k = 0; k < 5; k++) c.lineTo((x += r() * 30 - 12), (y += r() * 30 - 12));
    c.stroke();
  }
}
const blobs = (c, r, n, color, rx, ry) => {
  c.fillStyle = color;
  for (let i = 0; i < n; i++) {
    c.beginPath();
    c.ellipse(r() * S, r() * S, rx * (0.6 + r()), ry * (0.6 + r()), r() * 6.3, 0, 6.3);
    c.fill();
  }
};

// 町ごとの落とし物: 足元を見るだけでどの町か分かるようにする
const LITTER = {
  sapporo(c, r) {
    c.fillStyle = 'rgba(90,120,160,0.35)';
    for (let i = 0; i < 9; i++) { const x = 60 + i * 48, y = 150 + (i % 2) * 46; c.beginPath(); c.ellipse(x, y, 22, 11, 0.2, 0, 6.3); c.fill(); }
    blobs(c, r, 60, 'rgba(255,255,255,0.8)', 7, 5);
  },
  sendai: (c, r) => blobs(c, r, 34, '#5c8a3c', 14, 6),
  niigata(c, r) { c.strokeStyle = '#d4b23f'; c.lineWidth = 3; for (let i = 0; i < 90; i++) { const x = r() * S, y = r() * S; c.beginPath(); c.moveTo(x, y); c.lineTo(x + r() * 40 - 20, y + r() * 16 - 8); c.stroke(); } },
  yokohama(c, r) { blobs(c, r, 26, '#e8dcc0', 6, 4); blobs(c, r, 8, '#7d93a8', 16, 9); },
  nagoya: (c, r) => blobs(c, r, 30, '#c9a24a', 9, 7),
  kyoto(c, r) { blobs(c, r, 45, 'rgba(84,120,58,0.75)', 12, 8); blobs(c, r, 22, '#c2452e', 10, 7); },
  osaka(c, r) { blobs(c, r, 30, '#e8b04a', 7, 7); c.strokeStyle = '#d9c29a'; c.lineWidth = 4; for (let i = 0; i < 12; i++) { const x = r() * S, y = r() * S; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 38, y + r() * 14); c.stroke(); } },
  kobe: (c, r) => blobs(c, r, 30, '#f2b8c6', 8, 5),
  hiroshima: (c, r) => blobs(c, r, 34, '#d8a632', 11, 8),
  takamatsu: (c, r) => blobs(c, r, 70, '#f1ead2', 5, 3),
  matsuyama: (c, r) => blobs(c, r, 24, '#e8912d', 13, 11),
  fukuoka(c, r) { blobs(c, r, 14, 'rgba(255,150,60,0.28)', 34, 22); blobs(c, r, 22, '#d9c29a', 12, 2); },
  kumamoto: (c, r) => blobs(c, r, 130, '#3a3836', 5, 4),
  naha: (c, r) => { blobs(c, r, 30, '#fff6e6', 8, 6); blobs(c, r, 14, '#d96a52', 7, 3); }
};

function townTexture(id, s) {
  return paint(`town-${id}`, (c, r) => {
    c.fillStyle = hex(s.base);
    c.fillRect(0, 0, S, S);
    const pick = () => hex(s.tiles[Math.floor(r() * s.tiles.length)]);
    const stone = (x, y, w, h, color) => {
      c.fillStyle = color;
      c.beginPath();
      c.roundRect(x + 3, y + 3, w - 6, h - 6, s.lay === 'stone' ? 16 : 4);
      c.fill();
      c.fillStyle = 'rgba(255,255,255,0.16)';
      c.fillRect(x + 8, y + 5, w - 16, 3);
    };
    if (s.lay === 'brick') for (let y = 0; y < 8; y++) for (let x = -1; x < 4; x++) stone(x * 128 + (y % 2) * 64, y * 64, 128, 64, pick());
    else if (s.lay === 'checker') for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) stone(x * 128, y * 128, 128, 128, hex(s.tiles[(x + y) & 1]));
    else if (s.lay === 'stone') for (let y = 0; y < 5; y++) { for (let x = 0; x < S;) { const w = x > S - 190 ? S - x : 80 + r() * 90; stone(x, y * 102.4, w, 102.4, pick()); x += w; } }
    else if (s.lay === 'furrow') for (let y = 0; y < 8; y++) { c.fillStyle = hex(s.tiles[y % s.tiles.length]); c.fillRect(0, y * 64 + 8, S, 40); }
    else blobs(c, r, 55, pick(), 42, 28);
    grain(c, r, 5000, 0.22);
    if (s.lay !== 'furrow') cracks(c, r, 9);
    (LITTER[id] || LITTER.sendai)(c, r);
  });
}

const asphalt = () => paint('asphalt', (c, r) => {
  c.fillStyle = '#4a4e57';
  c.fillRect(0, 0, S, S);
  grain(c, r, 9000, 0.3);
  cracks(c, r, 14);
  blobs(c, r, 90, '#777b84', 4, 3);
  blobs(c, r, 4, 'rgba(20,22,28,0.35)', 40, 24);
});

export const caveFloorTexture = () => paint('cave', (c, r) => {
  c.fillStyle = '#2e2a26';
  c.fillRect(0, 0, S, S);
  blobs(c, r, 120, '#57503f', 34, 24);
  blobs(c, r, 70, '#6d6455', 20, 14);
  blobs(c, r, 26, '#41602f', 22, 15);
  grain(c, r, 6000, 0.3);
  cracks(c, r, 18);
  blobs(c, r, 30, 'rgba(125,249,208,0.55)', 3, 3);
});

/** 上向きの面。unit は模様1枚がワールドで占める長さ */
export function texturedFloor(tex, x0, x1, z0, z1, y, unit = 4) {
  const w = x1 - x0, d = z1 - z0;
  const geo = new THREE.PlaneGeometry(w, d);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / unit, (uv.getY(i) * d) / unit);
  const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.12 }));
  m.rotation.x = -Math.PI / 2;
  m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
  m.receiveShadow = true;
  return m;
}

export function layTownGround(root, id, style, area) {
  const town = townTexture(id, style);
  const { x0, x1, z0, z1 } = area;
  root.add(
    texturedFloor(asphalt(), x0 + 1, x1 - 1, -2.5, 6.5, 0.032),
    texturedFloor(town, -33, 33, -5.5, -2.5, 0.092, 3),
    texturedFloor(town, -33, 33, 6.5, 9.5, 0.092, 3),
    texturedFloor(town, x0, x1, z0, -5.9, 0.034, 5),
    texturedFloor(town, x0, x1, 9.9, z1, 0.034, 5)
  );
}
