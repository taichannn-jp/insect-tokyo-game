// V9 追記6: 町ごとの足元と奥の家並み。無地の地面を残さず、町の違いが足元で分かるようにする。
import { layTownGround } from './v9ground.js';

const rnd = (n) => {
  const s = Math.sin(n * 127.1 + 31.7) * 43758.5453;
  return s - Math.floor(s);
};

// base: 地の色 / tiles: 敷石の色 / lay: 敷き方 / house: 外壁 / roof: 屋根
const STYLE = {
  sapporo: { base: 0xdfe8f2, tiles: [0xf4f8fc, 0xc9d8e8], lay: 'patch', house: [0xa8b8c8, 0x8a4b42], roof: 0xf4f8fc },
  sendai: { base: 0x8f9a86, tiles: [0xa9b39c, 0x7d8a70], lay: 'checker', house: [0xd8d2c0, 0x8a9a7a], roof: 0x2f5a3a },
  niigata: { base: 0x6e5d3e, tiles: [0x857048, 0x8a8f3f], lay: 'furrow', house: [0x5a4636, 0xcabfa8], roof: 0x2b2f36 },
  yokohama: { base: 0x8e4f3c, tiles: [0xa8604a, 0x7c4232], lay: 'brick', house: [0xb05a44, 0xe6dccb], roof: 0x3f4752 },
  nagoya: { base: 0x9a9384, tiles: [0xbdb5a2, 0x8a8272], lay: 'checker', house: [0xf0eadc, 0x4a3b2e], roof: 0x3f6f5a },
  kyoto: { base: 0x6f716b, tiles: [0x9a9c94, 0x84877d, 0x5f7a46], lay: 'stone', house: [0x5a3a26, 0x70482e], roof: 0x2a2d33 },
  osaka: { base: 0x565058, tiles: [0x6d6570, 0x8a5a3c], lay: 'patch', house: [0xe0a030, 0xc23b32], roof: 0x3b3440 },
  kobe: { base: 0xb0856a, tiles: [0xc99a7a, 0xe3cdb0], lay: 'brick', house: [0xf2ead8, 0x7fa0b8], roof: 0x8a2f3a },
  hiroshima: { base: 0x948b7c, tiles: [0xaaa08e, 0x6f8a92], lay: 'stone', house: [0xd8c8a8, 0x9aa8a0], roof: 0x9a4a30 },
  takamatsu: { base: 0x9c8a62, tiles: [0xb29d70, 0x837350], lay: 'furrow', house: [0xe8dfc8, 0x8a7a5a], roof: 0x4a4f58 },
  matsuyama: { base: 0x7c7468, tiles: [0x99907f, 0xc0773a], lay: 'stone', house: [0xc8a878, 0x6a4a34], roof: 0x333840 },
  fukuoka: { base: 0x4c4650, tiles: [0x6a5f66, 0x8c3b3f], lay: 'brick', house: [0x3b3340, 0x7a2f35], roof: 0x23202a },
  kumamoto: { base: 0x6a665e, tiles: [0x85807a, 0x575249], lay: 'stone', house: [0x2b2a2c, 0xe8e2d4], roof: 0x3a3d44 },
  naha: { base: 0xd9c99c, tiles: [0xece0bc, 0xc7b282], lay: 'patch', house: [0xf1e6cc, 0xd9d0b8], roof: 0xc0472c }
};

export const TOWN_AREA = { x0: -34, x1: 34, z0: -27, z1: 27 };

export function decorateTown(t, blocks, solid, root) {
  const s = STYLE[t.id] || STYLE.sendai;
  const seed = [...t.id].reduce((a, c) => a + c.charCodeAt(0), 0);
  const pickTile = (n) => s.tiles[Math.floor(rnd(seed + n) * s.tiles.length)];
  const { x0, x1, z0, z1 } = TOWN_AREA;
  // 地は道(上面0.03)より下。敷石はわずかに浮かせて目地を出す
  const g = [[0, -0.21, (z0 + z1) / 2, x1 - x0, 0.22, z1 - z0, s.base, 2]];
  layTownGround(root, t.id, s, TOWN_AREA);
  // 縁石・側溝の蓋・マンホール
  for (const z of [-5.75, 9.75]) g.push([0, 0, z, 66, 0.14, 0.35, 0xc9c5ba, 2]);
  for (let x = -30; x <= 30; x += 5) g.push([x, 0.09, -3.1, 1.4, 0.012, 0.6, 0x2b2f36, 0.3], [x + 2.5, 0.09, 7.4, 0.9, 0.012, 0.9, 0x55585e, 0.3]);
  // 小物: 植木鉢・木箱・自転車。足元の視点で大きな目印になる
  for (let i = 0; i < 26; i++) {
    const front = i % 2 === 0;
    const x = x0 + 3 + rnd(seed + i * 5) * (x1 - x0 - 6);
    const z = front ? 14 + rnd(seed + i * 9) * 10 : -18 - rnd(seed + i * 9) * 2;
    if (Math.abs(x - 14) < 8 && z < 20) continue; // 町の目印の場所は空ける
    const kind = i % 3;
    if (kind === 0) g.push([x, 0, z, 0.9, 0.8, 0.9, 0x9a5a3c, 0.45], [x, 0.8, z, 1.3, 1, 1.3, s.roof === 0xf4f8fc ? 0x2f5a44 : 0x4f8a3a, 0.45]);
    else if (kind === 1) g.push([x, 0, z, 1.4, 1, 1.1, 0x8a6a44, 0.45], [x + 0.2, 1, z, 0.9, 0.7, 0.8, s.house[0], 0.35]);
    else g.push([x - 0.7, 0, z, 0.2, 0.9, 0.9, 0x1f2430, 0.3], [x + 0.7, 0, z, 0.2, 0.9, 0.9, 0x1f2430, 0.3], [x, 0.6, z, 1.5, 0.15, 0.15, pickTile(i), 0.3], [x + 0.6, 0.6, z, 0.12, 0.9, 0.12, 0x9ca3af, 0.3]);
  }
  if (t.id === 'sapporo') for (let x = -30; x <= 30; x += 7) g.push([x, 0, 11, 2.4, 0.8, 1.2, 0xf4f8fc, 0.6], [x + 0.6, 0.8, 11, 1.2, 0.5, 0.9, 0xe6eef7, 0.5]);
  if (t.id === 'fukuoka' || t.id === 'osaka') for (let x = -28; x <= 28; x += 4) g.push([x, 3.6, 10, 0.9, 1.1, 0.9, 0xe4482f, 0.4], [x, 4.7, 10, 0.5, 0.2, 0.5, 0x1f2430, 0.3]);
  if (t.id === 'naha') for (let x = -32; x <= 32; x += 3) g.push([x, 0, 25, 2.8, 1.4 + rnd(x) * 0.5, 0.9, 0xbfb49a, 0.5], [x, 2, 25, 0.6, 0.4, 0.6, 0xe4343f, 0.3]);
  blocks(g);

  // 奥の家並み(登れて壊せる)。町ごとの色と屋根
  [-27, -16, -3, 8, 19, 29].forEach((x, i) => {
    const h = 5 + Math.floor(rnd(seed + i * 13) * 3) * 1.5;
    const w = 7.5;
    const wall = s.house[i % 2];
    const boxes = [[0, 0, 0, w, h, 5, wall, 1], [0, h, 0, w + 1, 0.6, 6, s.roof, 0.8], [0, h + 0.6, 0, w - 1.5, 0.6, 3.6, s.roof, 0.8], [0, 2.7, 2.9, w + 0.4, 0.25, 1, s.roof, 0.6], [-1.8, 0, 2.56, 1.6, 2.4, 0.1, 0x3b2a1c, 0.4]];
    for (const wx of [0.4, 2.4]) boxes.push([wx, 1, 2.56, 1.3, 1.3, 0.1, 0xffe7b0, 0.4]);
    for (let wx = -2.4; wx <= 2.4; wx += 2.4) boxes.push([wx, 3.5, 2.56, 1.3, 1.1, 0.1, 0xbfe0f5, 0.4]);
    if (t.id === 'kyoto' || t.id === 'matsuyama') for (let wx = -3.3; wx <= 3.3; wx += 0.6) boxes.push([wx, 0, 2.66, 0.14, 2.6, 0.08, 0x2e1c10, 0.6]);
    solid(x, -23.5, w, 5, h, '家並み', boxes);
  });
}
