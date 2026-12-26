// V8 追記2・3: 暮らしが動いている通り「夕凪通り」。
// 店内に入れる建物、信号と交通、給油、時間帯で入れ替わる住人、突発の出来事、暮らし手帖、小さい間の乗車。
import * as THREE from 'three';
import { voxelMesh, buildVoxelHuman, buildVoxelCar, INDOOR, DAYLIT } from './v8voxel.js';
import { MEAL_GROWTH_STEP, gpForGrowth } from './constants.js';

const DIARY_KEY = 'insectWorldTownDiaryV1';
const PERSON = 2.6; // 通行人の拡大率(身長 約4.8)
const CAR = 3.6; // 車の拡大率(全長 約8)
/** これより大きい虫は店に入れず、車にも乗れない */
const SMALL = 1.6;
export const TOWN = { x: -72, z: 2, minX: -118, maxX: -26, stopX: -50, northWalk: -4.1, southWalk: 8.1, laneW: -0.3, laneE: 4.4 };

/** 暮らし手帖。kind: 能力(体に効く) / 知識 / 話 */
export const DIARY = {
  konbini: { name: '閉店前の棚の下', kind: '能力', text: '補充のたびに菓子のかけらが落ちる。店員は気づいているが、掃くのは朝だけ。' },
  ramen: { name: '湯気の厨房', kind: '能力', text: '換気扇の下は一年中あたたかい。店主は毎晩、同じ歌を一番だけ歌う。' },
  house: { name: '知らない家の居間', kind: '話', text: 'ちゃぶ台に二人分の湯のみ。片方は、ずっと使われた跡がない。' },
  drain: { name: '道の下の水路', kind: '能力', text: '側溝は車の来ない道だ。流れに乗れば向こう岸まで一息。' },
  vending: { name: '自販機の下の宝', kind: '知識', text: '十円玉、当たりくじ、片方だけの耳飾り。人はここを覗かない。' },
  gas: { name: '給油の匂い', kind: '知識', text: '止まっている車は乗れる。給油の間は、荷台も屋根も動かない。' },
  signal: { name: '赤信号の一分', kind: '知識', text: '赤の間だけ、車は眠る。乗るなら今。渡るなら今。' },
  bench: { name: 'ベンチの下', kind: '話', text: '老人は鳩に話しかける。今日は孫の受験の話だった。' },
  roof: { name: '屋根の上の風', kind: '話', text: '車の屋根は一番安い展望台。町がうしろへ流れていく。' },
  cabin: { name: '車内', kind: '話', text: 'ラジオ、缶コーヒー、信号待ちのため息。運転手は虫に気づかない。' },
  bed: { name: '軽トラの荷台', kind: '能力', text: '朝採りの野菜と藁の匂い。荷台は走る餌場だ。' },
  icecream: { name: '落ちたアイス', kind: '能力', text: '泣き声の下に、ごちそう。誰かの不運は誰かの昼食。' },
  coins: { name: '散らばった小銭', kind: '知識', text: '拾う人は急いでいて、一枚は必ず残る。' },
  trash: { name: '猫とゴミ袋', kind: '能力', text: '猫が散らかし、虫が片付ける。町はそうして回っている。' },
  parcel: { name: '落ちた宅配便', kind: '能力', text: '箱の角がつぶれて、焼き菓子の匂い。配達員はもう次の家だ。' },
  rain: { name: '通り雨', kind: '話', text: '傘が一斉に開く。水たまりに映る町は、少しだけ広い。' }
};

const ICON = {
  board: '<path d="M4 16v-4l2-4h9l2 4h3v4h-2M8 16h6"/><circle cx="6.5" cy="17" r="1.6"/><circle cx="16.5" cy="17" r="1.6"/><path d="M11 2v5m0 0-2-2m2 2 2-2"/>',
  off: '<path d="M10 4H5v16h5M10 12h10m0 0-4-4m4 4-4 4"/>',
  roof: '<path d="M4 17v-3l2-4h12l2 4v3M4 14h16"/><circle cx="12" cy="5" r="2.2"/>',
  cabin: '<path d="M4 18v-6l3-6h10l3 6v6zM4 12h16"/><circle cx="12" cy="9.5" r="1.5"/>',
  bed: '<path d="M3 9v7h18v-4h-6V7h-3v5H4M8 12V9H5v3"/><circle cx="7" cy="18" r="1.5"/><circle cx="17" cy="18" r="1.5"/>'
};
const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const SEAT_NAME = { roof: '屋根', cabin: '車内', bed: '荷台' };

const CITIZENS = [
  { name: '眠そうな会社員', look: { outfit: 'suit', color: 0x2b3245, tired: true, item: 'bag', body: 'slim' }, hours: 'morning evening night', speed: 4.2, lines: ['……コンビニのおにぎり、また棚の下に落としたな。', '終電、間に合わないか。まあいいか。'] },
  { name: '急ぐ会社員', look: { outfit: 'suit', color: 0x1f2937, item: 'phone', body: 'tall' }, hours: 'morning evening', speed: 5.4, lines: ['はい、はい。信号変わったら渡ります。', '自販機の下に百円入った。もう取れない。'] },
  { name: '通学中の学生', look: { outfit: 'uniform', color: 0x24324a, item: 'bag', hair: 'short' }, hours: 'morning evening', speed: 4.6, lines: ['ラーメン屋の換気扇の下、猫がいつも寝てる。', 'テストやばい。'] },
  { name: '学生の友だち', look: { outfit: 'uniform', color: 0x24324a, item: 'none', hair: 'bob', body: 'slim' }, hours: 'morning evening', speed: 4.5, lines: ['あの家、昼は窓が開いてるよね。', '軽トラの荷台に野菜積みっぱなし。'] },
  { name: '杖の老人', look: { body: 'elder', outfit: 'tee', color: 0x7c6a4f }, hours: 'day evening', speed: 1.8, lines: ['側溝のふたがずれとる。落ちたら向こうの道まで流されるぞ。', '鳩や、今日もベンチで待っとったか。'] },
  { name: '買い物帰りの人', look: { outfit: 'apron', color: 0x9f4f5f, item: 'shopping', body: 'stout', hair: 'bun' }, hours: 'day evening', speed: 2.8, lines: ['卵が高いわ。', '給油所の軽トラ、いつも長話してる。'] },
  { name: '作業服の人', look: { outfit: 'work', color: 0xd97706, hair: 'cap', item: 'none', body: 'stout' }, hours: 'morning day', speed: 3.2, lines: ['昼はラーメンだな。', '車は止まってる時に触れよ。危ないからな。'] },
  { name: '散歩中の人', look: { outfit: 'hoodie', color: 0x3f6f5a, item: 'phone' }, hours: 'day night', speed: 2.6, lines: ['目的はないけど、歩いてる。', '煙突のある方から、石けんの匂いがする。'] },
  { name: '子ども', look: { body: 'child', outfit: 'tee', color: 0xf59e0b, item: 'none' }, hours: 'day evening', speed: 3.6, lines: ['あ、虫！ …行っちゃった。', 'アイス落としたら泣くからね。'] },
  { name: 'ワンピースの人', look: { outfit: 'skirt', color: 0x6d5bd0, hair: 'long', item: 'bag' }, hours: 'day evening', speed: 3.3, lines: ['誰もこっちを見ないのが、楽でいい。', 'バス、また行っちゃった。'] },
  { name: '深夜の店員', look: { outfit: 'apron', color: 0x2563eb, tired: true, item: 'none', hair: 'short' }, hours: 'night', speed: 2.4, lines: ['棚の下、また何かいるな……。朝の人に任せよう。'] },
  { name: '酔った人', look: { outfit: 'suit', color: 0x4b5563, tired: true, item: 'none', body: 'stout', hair: 'bald' }, hours: 'night', speed: 1.6, sway: 1, lines: ['家どっちだっけなあ。', '自販機が、一番やさしい。'] },
  { name: '犬を探す人', look: { outfit: 'hoodie', color: 0x8b3a3a, item: 'none', body: 'tall', glasses: true }, hours: 'morning day evening', speed: 3.4, lines: ['この辺で白い犬、見ませんでした？', '路地の猫がゴミ袋を狙ってた。'] },
  { name: '白髪の婦人', look: { body: 'elder', outfit: 'skirt', color: 0x8a6d8f, hair: 'bun', item: 'shopping' }, hours: 'morning day', speed: 1.9, lines: ['あの子が出ていって、もう三年。', '雨の匂いがするねえ。'] }
];

const periodOf = (h) => (h >= 5.5 && h < 10 ? 'morning' : h >= 10 && h < 16.5 ? 'day' : h >= 16.5 && h < 21 ? 'evening' : 'night');

function textPlane(text, w, h, bg, fg) {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = Math.max(64, Math.round((512 * h) / w));
  const c = cv.getContext('2d');
  c.fillStyle = bg;
  c.fillRect(0, 0, cv.width, cv.height);
  c.fillStyle = fg;
  c.font = `bold ${Math.min(cv.height * 0.72, (cv.width * 0.9) / text.length)}px sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(text, cv.width / 2, cv.height / 2);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex }));
}

// V9: 鳥居(x=-29)の梁と柱がカメラの目の前に来ると画面が赤一色になるので、手前まで寄せる
const TORII = [
  { x: -29, y0: 9.4, y1: 11.2, z0: -6, z1: 10 },
  { x: -29, y0: 0, y1: 10, z0: -5.8, z1: -5 },
  { x: -29, y0: 0, y1: 10, z0: 9, z1: 9.8 }
];
function clipTorii(from, cam) {
  const dx = cam.x - from.x;
  for (const b of TORII) {
    // 梁より向こう側にカメラがある(または梁のすぐ近くにいる)時だけ調べる
    const side = Math.sign(from.x - b.x) || 1;
    if ((cam.x - b.x) * side > 2.2 || Math.abs(dx) < 0.01) continue;
    const t = Math.min(1, (b.x - from.x) / dx);
    if (t <= 0) continue;
    const y = from.y + (cam.y - from.y) * t;
    const z = from.z + (cam.z - from.z) * t;
    if (y < b.y0 - 1.5 || y > b.y1 + 1.5 || z < b.z0 - 0.5 || z > b.z1 + 0.5) continue;
    const k = (b.x + side * 2.2 - from.x) / dx;
    if (k >= 0.3 && k < 1) cam.lerpVectors(from, cam.clone(), k);
    else if (k < 0.3) cam.y = Math.max(cam.y, b.y1 + 2.5);
  }
}

export function installV8Town(world) {
  const root = new THREE.Group();
  root.name = 'v8-town';
  world.rootGroup.add(root);
  const walls = []; // {x0,x1,z0,z1,h,door?}
  const rooms = [];
  let blockId = 0;
  const blocks = (boxes, parent = root) => {
    const m = voxelMesh(`town${blockId++}`, boxes, 1);
    parent.add(m);
    return m;
  };
  const place = (mesh, x, y, z, parent = root, rotY = 0) => {
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    parent.add(mesh);
    return mesh;
  };

  /* ── 道と歩道 ── */
  const ground = [];
  const span = TOWN.maxX - TOWN.minX;
  const midX = (TOWN.maxX + TOWN.minX) / 2;
  ground.push([midX, -0.19, 2, span, 0.22, 9.4, 0x4a4e57, 2]);
  ground.push([midX, -0.12, -4.1, span, 0.2, 2.8, 0xb7b2a6, 1.4], [midX, -0.12, 8.1, span, 0.2, 2.8, 0xb7b2a6, 1.4]);
  for (let x = TOWN.minX + 3; x < TOWN.maxX; x += 6) if (Math.abs(x - TOWN.stopX) > 6) ground.push([x, 0.035, 2, 2.6, 0.02, 0.25, 0xf1f5f9, 1]);
  for (let z = -2; z <= 6; z += 1.6) ground.push([TOWN.stopX, 0.035, z, 4.4, 0.02, 0.8, 0xf8fafc, 1]);
  blocks(ground);

  /* ── 信号機 ── */
  const lamps = [];
  for (const [x, z, face] of [[TOWN.stopX - 3.2, -3.2, -Math.PI / 2], [TOWN.stopX + 3.2, 7.2, Math.PI / 2]]) {
    blocks([[x, 0, z, 0.35, 8, 0.35, 0x8b9099], [x, 7.2, z, 0.7, 1.2, 2.8, 0x1f2430]]);
    const set = [0x22c55e, 0xfacc15, 0xef4444].map((c, i) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.6, 0.6), new THREE.MeshBasicMaterial({ color: c }));
      return place(m, x + (face < 0 ? -0.42 : 0.42), 7.8, z + (i - 1) * 0.85);
    });
    lamps.push(set);
  }

  /* ── 建物(中に入れる) ── */
  function building(cfg) {
    const { id, x, sign, wall, roof, signBg } = cfg;
    const w = 14;
    const d = 8.6;
    const h = 7;
    const z0 = -14.4;
    const z1 = z0 + d;
    const cz = (z0 + z1) / 2;
    const doorX = x + 3.4;
    const x0 = x - w / 2;
    const x1 = x + w / 2;
    const inner = [blocks([
      [x, -0.02, cz, w, 0.08, d, cfg.floor, 1],
      [x, 0, z0 + 0.2, w, h, 0.4, wall, 1],
      [x0 + 0.2, 0, cz, 0.4, h, d, wall, 1],
      [x1 - 0.2, 0, cz, 0.4, h, d, wall, 1]
    ])];
    // 正面の壁と屋根は、虫が中にいる間だけ外して断面を見せる
    const shell = new THREE.Group();
    root.add(shell);
    const gap = 2.2;
    const leftW = doorX - gap / 2 - x0;
    const rightW = x1 - (doorX + gap / 2);
    const front = [
      [x0 + leftW / 2, 0, z1 - 0.2, leftW, 1.6, 0.4, wall, 1],
      [x1 - rightW / 2, 0, z1 - 0.2, rightW, 1.6, 0.4, wall, 1],
      [x, 4.6, z1 - 0.2, w, h - 4.6, 0.4, wall, 1],
      [x0 + 0.4, 1.6, z1 - 0.2, 0.8, 3, 0.4, wall, 1],
      [x1 - 0.4, 1.6, z1 - 0.2, 0.8, 3, 0.4, wall, 1],
      [doorX - gap / 2 - 0.2, 1.6, z1 - 0.2, 0.4, 3, 0.4, wall, 1],
      [doorX + gap / 2 + 0.2, 1.6, z1 - 0.2, 0.4, 3, 0.4, wall, 1],
      [doorX, 3.2, z1 - 0.15, gap, 1.4, 0.3, cfg.noren, 0.5],
      [x, h, cz, w + 0.8, 0.6, d + 0.8, roof, 1],
      [x, 4.5, z1 + 0.5, w + 0.2, 0.3, 1.4, roof, 0.7]
    ];
    blocks(front, shell);
    place(textPlane(sign, 9, 1.6, signBg, '#fff'), x - 1, 5.8, z1 + 0.05, shell);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(leftW - 1.2, 2.9), new THREE.MeshBasicMaterial({ color: 0xffe7b0, transparent: true, opacity: 0.28, depthWrite: false }));
    place(glass, x0 + leftW / 2 + 0.3, 3.1, z1 - 0.2, shell);
    inner.push(blocks(cfg.furniture(x, z0, z1)));
    walls.push(
      { x0, x1, z0, z1: z0 + 0.4, h },
      { x0, x1: x0 + 0.4, z0, z1, h },
      { x0: x1 - 0.4, x1, z0, z1, h },
      { x0, x1: doorX - gap / 2, z0: z1 - 0.4, z1, h },
      { x0: doorX + gap / 2, x1, z0: z1 - 0.4, z1, h },
      { x0: doorX - gap / 2, x1: doorX + gap / 2, z0: z1 - 0.4, z1, h, door: true }
    );
    rooms.push({ id, x0, x1, z0, z1, h, shell, inner, doorX, treat: { x: x - 3, z: z0 + 3.4 } });
  }

  building({
    id: 'konbini', x: -101, sign: 'ひかりマート', signBg: '#0f8a5f', wall: 0xe8edf0, roof: 0x2f855a, floor: 0xd9dde2, noren: 0x0f8a5f,
    furniture: (x, z0) => {
      const out = [];
      for (const sx of [-4.6, -1.2, 2.2]) {
        out.push([x + sx, 0.55, z0 + 2.2, 2.6, 0.2, 1.2, 0x9aa3ad, 0.5], [x + sx, 1.9, z0 + 2.2, 2.6, 0.2, 1.2, 0x9aa3ad, 0.5], [x + sx - 1.2, 0, z0 + 2.2, 0.15, 3, 1.1, 0x6b7280, 0.5], [x + sx + 1.2, 0, z0 + 2.2, 0.15, 3, 1.1, 0x6b7280, 0.5]);
        for (let i = 0; i < 4; i++) out.push([x + sx - 0.9 + i * 0.6, 0.75, z0 + 2.2, 0.4, 0.7, 0.6, [0xef4444, 0xf59e0b, 0x3b82f6, 0xa3e635][i], 0.4], [x + sx - 0.9 + i * 0.6, 2.1, z0 + 2.2, 0.35, 0.9, 0.35, [0x38bdf8, 0x84cc16, 0xfde047, 0xf472b6][i], 0.4]);
      }
      out.push([x + 5, 0, z0 + 5, 1.4, 2, 3, 0x8a5a3a, 0.5], [x + 5, 2, z0 + 4.4, 0.8, 0.7, 0.8, 0x1f2937, 0.4]);
      for (let i = 0; i < 9; i++) out.push([x - 3 + (i % 3) * 0.45, 0.06, z0 + 3.2 + Math.floor(i / 3) * 0.4, 0.18, 0.14, 0.18, 0xe2b66b, 0.2]);
      return out;
    }
  });
  building({
    id: 'ramen', x: -83, sign: '麺処 よなき', signBg: '#8c2a1e', wall: 0x8a6446, roof: 0x3b2a22, floor: 0x6b5442, noren: 0xb4322a,
    furniture: (x, z0) => {
      const out = [[x - 1, 0, z0 + 3.6, 9, 1.8, 0.7, 0x6b3f24, 0.6], [x - 1, 1.8, z0 + 3.6, 9.4, 0.2, 1.2, 0xc08552, 0.6]];
      for (let i = 0; i < 4; i++) out.push([x - 4.4 + i * 2.2, 0, z0 + 5.2, 0.3, 1.1, 0.3, 0x4b5563, 0.3], [x - 4.4 + i * 2.2, 1.1, z0 + 5.2, 0.9, 0.25, 0.9, 0xb4322a, 0.3], [x - 4.4 + i * 2.2, 2, z0 + 3.7, 0.8, 0.5, 0.8, 0xf1f5f9, 0.25]);
      out.push([x - 4, 0, z0 + 1.2, 2.4, 1.6, 1.4, 0x6b7280, 0.6], [x - 4, 1.6, z0 + 1.2, 1.5, 1.2, 1.2, 0xcbd5e1, 0.4], [x - 1.4, 0, z0 + 1.2, 1.6, 1.6, 1.4, 0x374151, 0.6]);
      // 店主
      out.push([x + 1.4, 0, z0 + 1.6, 1.2, 1.8, 0.8, 0x1f2937, 0.4], [x + 1.4, 1.8, z0 + 1.6, 1.6, 1.8, 0.9, 0xf1f5f9, 0.4], [x + 1.4, 3.6, z0 + 1.6, 1, 1, 1, 0xe0ac84, 0.25], [x + 1.4, 4.5, z0 + 1.6, 1.1, 0.35, 1.1, 0xf8fafc, 0.25], [x + 1.15, 4.05, z0 + 2.12, 0.18, 0.12, 0.05, 0x14141a, 0.1], [x + 1.65, 4.05, z0 + 2.12, 0.18, 0.12, 0.05, 0x14141a, 0.1]);
      return out;
    }
  });
  building({
    id: 'house', x: -65, sign: '佐伯', signBg: '#4b5563', wall: 0xc9b79c, roof: 0x7a3d2c, floor: 0xb6a267, noren: 0xc9b79c,
    furniture: (x, z0) => {
      const out = [[x - 2, 0.55, z0 + 3.6, 3.4, 0.25, 2.2, 0x6b4a2e, 0.4]];
      for (const [dx, dz] of [[-1.4, -0.8], [1.4, -0.8], [-1.4, 0.8], [1.4, 0.8]]) out.push([x - 2 + dx, 0, z0 + 3.6 + dz, 0.25, 0.55, 0.25, 0x4a3320, 0.3]);
      out.push([x - 2.8, 0.8, z0 + 3.4, 0.45, 0.55, 0.45, 0x2563eb, 0.2], [x - 1.1, 0.8, z0 + 3.9, 0.45, 0.55, 0.45, 0xb45309, 0.2]);
      out.push([x - 4.6, 0, z0 + 1, 2.6, 1, 1, 0x4a3320, 0.5], [x - 4.6, 1, z0 + 1, 2.8, 1.8, 0.3, 0x111827, 0.4], [x - 4.6, 1.15, z0 + 1.18, 2.4, 1.5, 0.05, 0x3b6ea8, 0.4]);
      out.push([x + 4.6, 0, z0 + 2.4, 2.4, 0.5, 3.8, 0x3f5f8a, 0.6], [x + 4.6, 0.5, z0 + 1, 2, 0.4, 0.9, 0xf1f5f9, 0.4], [x + 1.4, 0, z0 + 0.9, 1.6, 3.4, 0.9, 0x8a6446, 0.5]);
      out.push([x + 1.4, 3.4, z0 + 0.9, 0.8, 1, 0.15, 0xd4af37, 0.2], [x + 1.4, 3.55, z0 + 1, 0.55, 0.7, 0.05, 0x9ca3af, 0.2]);
      return out;
    }
  });

  /* ── 通りの設備 ── */
  // 自販機・バス停・側溝・電柱
  blocks([[-92.4, 0, -4.9, 1.8, 3.8, 1.1, 0xc0262d, 0.45], [-92.4, 1.9, -4.3, 1.5, 1.5, 0.08, 0xe2f0fb, 0.3], [-92.4, 0.6, -4.3, 1.1, 0.4, 0.08, 0x111827, 0.3], [-74, 0, -4.9, 1.8, 3.8, 1.1, 0x1d4ed8, 0.45], [-74, 1.9, -4.3, 1.5, 1.5, 0.08, 0xe2f0fb, 0.3]]);
  blocks([[-108, 0, 9, 0.25, 4, 0.25, 0x8b9099], [-108, 3.6, 9, 1.8, 1.1, 0.2, 0x2563eb, 0.4]]);
  place(textPlane('夕凪通り西', 1.7, 0.9, '#2563eb', '#fff'), -108, 4.15, 8.88, root, Math.PI);
  const drainA = { x: -56.5, z: -4.1 };
  const drainB = { x: -56.5, z: 9.2 };
  for (const p of [drainA, drainB]) {
    const g = [[p.x, -0.01, p.z, 2.4, 0.05, 1.6, 0x14161a, 0.6]];
    for (let i = -2; i <= 2; i++) g.push([p.x + i * 0.45, 0.03, p.z, 0.14, 0.08, 1.6, 0x6b7280, 0.3]);
    blocks(g);
  }
  const poles = [];
  for (let x = TOWN.minX + 4; x < TOWN.maxX; x += 22) poles.push([x, 0, 10, 0.5, 11, 0.5, 0x6b5a48, 1], [x, 10, 10, 0.3, 0.3, 2.4, 0x4b3f33, 0.5]);
  poles.push([midX, 10.3, 10.6, span, 0.06, 0.06, 0x111111, 8], [midX, 10.3, 9.4, span, 0.06, 0.06, 0x111111, 8]);
  blocks(poles);
  // 給油所(南側)
  blocks([
    [-92, -0.05, 15, 18, 0.14, 11, 0x9aa0a8, 2],
    [-99, 0, 18, 0.7, 6.4, 0.7, 0xd1d5db, 1], [-85, 0, 18, 0.7, 6.4, 0.7, 0xd1d5db, 1],
    [-92, 6.4, 16, 17, 0.8, 8, 0xf1f5f9, 1], [-92, 6.5, 16, 17.2, 0.3, 8.2, 0xdc2626, 1],
    [-95, 0, 15.6, 1.2, 2.8, 0.9, 0xdc2626, 0.4], [-95, 1.6, 15.1, 0.9, 0.8, 0.08, 0x111827, 0.3],
    [-89, 0, 15.6, 1.2, 2.8, 0.9, 0x2563eb, 0.4], [-89, 1.6, 15.1, 0.9, 0.8, 0.08, 0x111827, 0.3],
    [-94.2, 0, 15.6, 0.18, 1.8, 0.18, 0x111111, 0.3]
  ]);
  place(textPlane('給油 夕凪石油', 9, 1.2, '#dc2626', '#fff'), -92, 7.8, 12, root, Math.PI);
  // ベンチと鳩、屋台
  const bench = { x: -74, z: 12 };
  blocks([[-74, 0.9, 12, 4, 0.25, 1.2, 0x8a5a3a, 0.4], [-74, 1.1, 12.55, 4, 1.2, 0.2, 0x8a5a3a, 0.4], [-75.7, 0, 12, 0.25, 0.9, 1.1, 0x374151, 0.3], [-72.3, 0, 12, 0.25, 0.9, 1.1, 0x374151, 0.3]]);
  for (const [px, pz] of [[-71, 11], [-70.2, 12.2], [-77.4, 11.4]]) blocks([[px, 0.3, pz, 0.6, 0.45, 0.9, 0x8b93a1, 0.2], [px, 0.7, pz - 0.4, 0.35, 0.35, 0.35, 0x64748b, 0.15], [px, 0.78, pz - 0.65, 0.12, 0.1, 0.18, 0xf59e0b, 0.1], [px - 0.15, 0, pz, 0.08, 0.3, 0.08, 0xd97706, 0.1], [px + 0.15, 0, pz, 0.08, 0.3, 0.08, 0xd97706, 0.1]]);
  blocks([[-63, 0, 13.5, 4.6, 1.8, 1.8, 0x8a5a3a, 0.5], [-65.1, 1.8, 13.5, 0.2, 3, 0.2, 0x4b3f33, 0.4], [-60.9, 1.8, 13.5, 0.2, 3, 0.2, 0x4b3f33, 0.4], [-63, 4.8, 13.5, 5.4, 0.3, 2.6, 0xb4322a, 0.45], [-64, 1.8, 13.3, 1.2, 0.5, 1, 0xf59e0b, 0.25], [-62.2, 1.8, 13.3, 1.2, 0.4, 1, 0xfde68a, 0.25]]);
  place(textPlane('たい焼き', 3, 0.8, '#7c2d12', '#fde68a'), -63, 4.3, 12.1, root, Math.PI);
  // 遠くからの目印: 銭湯の煙突と通りの門
  blocks([[-34, 0, -11, 2.6, 34, 2.6, 0xa8603f, 1.3], [-34, 34, -11, 3, 1.4, 3, 0x1f2430, 0.7], [-34, 0, -8, 8, 6, 3, 0xe5ded0, 1], [-34, 6, -8, 9, 1, 4, 0x3f4752, 1]]);
  place(textPlane('ゆ', 3, 3, '#1d4ed8', '#fff'), -34, 3.6, -6.45);
  place(textPlane('松の湯', 2.4, 7, '#f5f0e6', '#1f2430'), -34, 24, -9.65);
  blocks([[-29, 0, -5.4, 0.8, 10, 0.8, 0xb4322a, 0.8], [-29, 0, 9.4, 0.8, 10, 0.8, 0xb4322a, 0.8], [-29, 9.4, 2, 0.8, 1.8, 16, 0xb4322a, 0.8]]);
  for (const s of [-1, 1]) place(textPlane('夕凪通り', 9, 1.5, '#f5f0e6', '#7c2d12'), -29 + s * 0.45, 10.3, 2, root, (s * Math.PI) / 2);

  /* ── 交通 ── */
  const makeCar = (type, color, dir, x, extra = {}) => {
    const mesh = buildVoxelCar(type, color);
    mesh.scale.setScalar(type === 'bus' ? CAR * 1.2 : CAR);
    mesh.position.set(x, 0.04, dir > 0 ? TOWN.laneE : TOWN.laneW);
    mesh.rotation.y = (dir * Math.PI) / 2;
    root.add(mesh);
    const len = (type === 'kei' ? 2 : 2.2) * mesh.scale.x;
    const name = { sedan: '乗用車', taxi: 'タクシー', kei: '軽トラ', van: '配送バン', bus: '路線バス' }[type];
    return { mesh, type, name, dir, len, speed: 0, max: 7.5, wait: 0, ...extra };
  };
  const cars = [
    makeCar('sedan', 0x2563eb, 1, -110),
    makeCar('van', 0xe5e7eb, 1, -66),
    makeCar('bus', 0x0f8a5f, -1, -80, { busStop: -104 }),
    makeCar('taxi', 0xf2b51d, -1, -38)
  ];
  // 給油所に寄る軽トラ
  const kei = makeCar('kei', 0xf1f5f9, 1, -92);
  kei.mesh.position.z = 12.6;
  kei.station = { phase: 'fuel', t: 14 };

  /* ── 通行人 ── */
  const citizens = CITIZENS.map((c, i) => {
    const mesh = buildVoxelHuman({ seed: 40 + i, ...c.look });
    const s = PERSON * (c.look.body === 'child' ? 0.66 : 1);
    mesh.scale.setScalar(s);
    root.add(mesh);
    const north = i % 2 === 0;
    const umbrella = new THREE.Group();
    const top = new THREE.Mesh(new THREE.ConeGeometry(0.85, 0.3, 8), new THREE.MeshLambertMaterial({ color: [0x1d4ed8, 0xdc2626, 0xe5e7eb, 0x111827][i % 4] }));
    top.position.y = 2.25;
    const stick = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.1, 0.04), new THREE.MeshLambertMaterial({ color: 0x333333 }));
    stick.position.set(0.3, 1.6, 0.15);
    umbrella.add(top, stick);
    umbrella.visible = false;
    mesh.add(umbrella);
    return {
      ...c,
      mesh,
      umbrella,
      x: TOWN.minX + 6 + ((i * 13.7) % (span - 12)),
      lane: (north ? TOWN.northWalk : TOWN.southWalk) + ((i % 3) - 1) * 0.6,
      z: 0,
      dir: i % 4 < 2 ? 1 : -1,
      state: 'walk',
      t: 3 + (i % 5) * 2,
      phase: i,
      lineAt: 0,
      said: 0
    };
  });
  for (const c of citizens) c.z = c.lane;

  /* ── 出来事 ── */
  const eventRoot = new THREE.Group();
  root.add(eventRoot);
  const rainGeo = new THREE.BufferGeometry();
  const drops = new Float32Array(500 * 3);
  for (let i = 0; i < 500; i++) drops.set([(Math.random() - 0.5) * 36, Math.random() * 16, (Math.random() - 0.5) * 36], i * 3);
  rainGeo.setAttribute('position', new THREE.BufferAttribute(drops, 3));
  const rain = new THREE.Points(rainGeo, new THREE.PointsMaterial({ color: 0xbfdcff, size: 0.16, transparent: true, opacity: 0.8, depthWrite: false }));
  rain.visible = false;
  rain.frustumCulled = false;
  root.add(rain);

  /* ── 状態 ── */
  let diary = {};
  try {
    diary = JSON.parse(localStorage.getItem(DIARY_KEY) || '{}') || {};
  } catch {
    diary = {};
  }
  const state = { time: 0, signal: 'green', ride: null, event: null, nextEvent: 18, eventIndex: 0, boost: 0, lineUntil: 0, drainCool: 0, drainStay: 0, hitCool: 0, room: null, active: false, greeted: false };

  /* ── 画面部品 ── */
  let ui = null;
  function ensureUi(game) {
    if (ui) return ui;
    const line = document.createElement('div');
    line.id = 'town-line';
    line.className = 'town-line hidden';
    const panel = document.createElement('div');
    panel.id = 'ride-panel';
    panel.className = 'ride-panel hidden';
    const button = (id, label, icon) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.id = id;
      b.setAttribute('aria-label', label);
      b.innerHTML = svg(icon);
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        api.command(game, id.replace('ride-', ''));
      });
      panel.appendChild(b);
      return b;
    };
    const buttons = {
      board: button('ride-board', '車に乗る', ICON.board),
      roof: button('ride-roof', '屋根へ', ICON.roof),
      cabin: button('ride-cabin', '車内へ', ICON.cabin),
      bed: button('ride-bed', '荷台へ', ICON.bed),
      off: button('ride-off', '降りる', ICON.off)
    };
    document.body.append(line, panel);
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyR' && game.isPlaying && !game.isGameOver) api.command(game, state.ride ? 'off' : 'board');
    });
    ui = { line, panel, buttons };
    return ui;
  }

  function say(text, seconds = 4.2) {
    if (api.feed) {
      // V9: 声は1か所の欄に集める
      state.lineUntil = state.time + seconds;
      api.feed(text);
      return;
    }
    if (!ui) return;
    ui.line.textContent = text;
    ui.line.classList.remove('hidden');
    state.lineUntil = state.time + seconds;
  }

  function reward(game, id, amount = 1) {
    const info = DIARY[id];
    if (!info || diary[id]) return false;
    diary[id] = 1;
    try {
      localStorage.setItem(DIARY_KEY, JSON.stringify(diary));
    } catch {
      /* 保存できなくても今回は記録する */
    }
    const player = game.player;
    let extra = '';
    if (info.kind === '能力') {
      const gp = gpForGrowth(player.gp, player.bodyLength, MEAL_GROWTH_STEP * amount, player.spec.initialBodyLength);
      const stageUp = player.addGp(gp);
      player.hp = player.maxHp;
      player.energy = player.maxEnergy;
      extra = `　+${gp} GP・全回復`;
      if (stageUp) game.showEventBanner(info.name, true);
    }
    say(`手帖に記した「${info.name}」${extra}\n${info.text}`, 6);
    game.soundManager?.playChomp?.(false);
    return true;
  }

  /* ── 乗車 ── */
  function vehicles(game) {
    const list = [kei, ...cars].map((c) => ({ obj: c.mesh, name: c.name, car: c, seats: c.mesh.userData.seats, len: c.len }));
    for (const e of game.preyManager?.entities || []) {
      if (e.life || !e.alive || !e.mesh.visible || (e.category !== 'cars' && e.category !== 'trucks')) continue;
      const seats = e.mesh.userData.seats;
      if (seats && e.vehicleState !== 'collapsed') list.push({ obj: e.mesh, name: e.displayName, ent: e, seats, len: 2.2 * e.mesh.scale.x });
    }
    return list;
  }

  function nearVehicle(game) {
    const p = game.player;
    if (p.worldScale >= SMALL || p.isUnderground) return null;
    let best = null;
    let bd = Infinity;
    for (const v of vehicles(game)) {
      // 走っている車には飛びつけない(通りの車は止まった時、通りの外の車はゆっくり走るので可)
      if (v.car && v.car.speed > 1.2) continue;
      const d = Math.hypot(v.obj.position.x - p.position.x, v.obj.position.z - p.position.z) - v.len * 0.5;
      if (d < 2.6 && d < bd) {
        bd = d;
        best = v;
      }
    }
    return best;
  }

  const seatWorld = (ride, out) => {
    ride.obj.updateMatrixWorld(true);
    return out.fromArray(ride.seats[ride.seat]).applyMatrix4(ride.obj.matrixWorld);
  };

  function dismount(game) {
    const ride = state.ride;
    if (!ride) return;
    state.ride = null;
    const p = game.player;
    const yaw = ride.obj.rotation.y;
    const off = ride.obj.scale.x * 0.55 + 1.4;
    p.position.set(ride.obj.position.x + Math.cos(yaw) * off, 0, ride.obj.position.z - Math.sin(yaw) * off);
    p.position.y = world.getGroundHeightAt(p.position.x, p.position.z, 0, p.worldScale, false);
    p.velocity.set(0, 0, 0);
  }

  const tmp = new THREE.Vector3();

  function updateRide(game) {
    const ride = state.ride;
    if (!ride) return;
    const p = game.player;
    if ((ride.ent && (!ride.ent.alive || !ride.ent.mesh.visible)) || p.worldScale >= SMALL) {
      dismount(game);
      return;
    }
    p.position.copy(seatWorld(ride, tmp));
    p.velocity.set(0, 0, 0);
    p.isClimbingWall = false;
    p.isClimbingTree = false;
    p.yaw = ride.obj.rotation.y;
    if (p.mesh) {
      // 本体の更新より後に座席へ移すので、見た目もここで合わせる
      p.mesh.position.copy(p.position);
      p.mesh.rotation.set(0, p.yaw, 0);
    }
  }

  /* ── 交通の更新 ── */
  function updateTraffic(dt) {
    const cycle = state.time % 19;
    state.signal = cycle < 9 ? 'green' : cycle < 11 ? 'yellow' : 'red';
    for (const set of lamps) set.forEach((m, i) => (m.material.color.setHex([0x22c55e, 0xfacc15, 0xef4444][i]), m.material.color.multiplyScalar(['green', 'yellow', 'red'][i] === state.signal ? 1 : 0.18)));
    for (const c of [...cars, kei]) {
      if (c.ent && (!c.ent.alive || c.ent.vehicleState === 'collapsed')) continue;
      const x = c.mesh.position.x;
      let target = c.max;
      if (c.station) {
        const s = c.station;
        if (s.phase === 'fuel') {
          target = 0;
          s.t -= dt;
          if (s.t <= 0 && state.ride?.obj !== c.mesh) s.phase = 'out';
          if (s.t <= -25) s.phase = 'out'; // 乗ったままでも出発する
        } else if (s.phase === 'out') {
          c.mesh.position.z = Math.max(TOWN.laneE, c.mesh.position.z - dt * 3);
          target = 4;
          if (c.mesh.position.z <= TOWN.laneE + 0.01) s.phase = 'road';
        } else if (s.phase === 'in') {
          c.mesh.position.z = Math.min(12.6, c.mesh.position.z + dt * 3);
          target = x < -92 ? 4 : 0;
          if (c.mesh.position.z >= 12.59 && x >= -92) Object.assign(s, { phase: 'fuel', t: 14 });
        } else if (x > -101 && x < -99) {
          s.phase = 'in';
        }
      }
      const stopLine = TOWN.stopX - c.dir * (c.len / 2 + 3.4);
      const toLine = (stopLine - x) * c.dir;
      if (state.signal !== 'green' && toLine > -0.3 && toLine < 9) target = Math.min(target, Math.max(0, toLine * 1.6));
      if (c.busStop !== undefined) {
        const toStop = (c.busStop - x) * c.dir;
        if (c.wait > 0) {
          c.wait -= dt;
          target = 0;
          if (c.wait <= 0) c.busDone = true;
        } else if (!c.busDone && toStop > -0.5 && toStop < 6) {
          target = Math.max(0.6, toStop);
          if (toStop < 0.3) c.wait = 7;
        }
      }
      for (const o of [...cars, kei]) {
        if (o === c || Math.abs(o.mesh.position.z - c.mesh.position.z) > 2) continue;
        const gap = (o.mesh.position.x - x) * c.dir - (o.len + c.len) / 2;
        if (gap > -c.len && gap < 6 && (o.mesh.position.x - x) * c.dir > 0) target = Math.min(target, Math.max(0, gap - 1.5) * 1.5);
      }
      c.speed += THREE.MathUtils.clamp(target - c.speed, -14 * dt, 5 * dt);
      if (c.speed < 0.05) c.speed = 0;
      c.mesh.position.x += c.speed * c.dir * dt;
      for (const w of c.mesh.wheels) w.rotation.x += (c.speed * dt) / 0.9;
      // 通りの端で向こうから入り直す
      if ((c.mesh.position.x - (c.dir > 0 ? TOWN.maxX + 10 : TOWN.minX - 10)) * c.dir > 0) {
        if (state.ride?.obj === c.mesh) {
          c.speed = 0;
        } else {
          c.mesh.position.x = c.dir > 0 ? TOWN.minX - 8 : TOWN.maxX + 8;
          c.busDone = false;
          if (c.station) c.station.phase = 'road';
        }
      }
    }
  }

  /* ── 住人の更新 ── */
  function updateCitizens(dt, game) {
    const period = periodOf(game.gameHour ?? 12);
    const p = game.player.position;
    const raining = state.event?.id === 'rain';
    for (const c of citizens) {
      const here = c.hours.includes(period);
      const m = c.mesh;
      // V9: 住人は捕食対象と同じ実体。食べられた後と、反応・逃走中は日課を止める
      if (c.ent && !c.ent.alive) continue;
      if (c.ent?.life && !c.ent.life.active) continue;
      if (c.ent?.life?.react) continue;
      if (!here || c.state === 'inside') {
        m.visible = false;
        if (c.state === 'inside') {
          c.t -= dt;
          if (c.t <= 0) c.state = 'walk';
        }
        continue;
      }
      const far = Math.hypot(c.x - p.x, c.z - p.z);
      if (c.ent?.life) c.ent.life.p.doing = c.state === 'wait' ? '信号を待っている' : c.state === 'phone' ? 'スマホを見ている' : c.state === 'vend' ? '自販機の前で迷っている' : '通りを歩いている';
      m.visible = far < 110;
      let moving = false;
      c.t -= dt;
      if (c.state === 'walk') {
        moving = true;
        c.x += c.dir * c.speed * dt;
        // 信号: 南北へ渡る人は横断歩道で待つ
        if (Math.abs(c.x - TOWN.stopX) < c.speed * dt + 0.2 && c.t <= 0) {
          c.state = 'wait';
          c.x = TOWN.stopX + ((c.phase % 3) - 1) * 1.3;
        } else if (c.t <= 0) {
          const roll = Math.sin(state.time * 3.7 + c.phase * 11.3);
          const door = [-97.6, -79.6, -61.6].find((d) => Math.abs(c.x - d) < 2);
          if (door !== undefined && c.lane < 0 && roll > 0.2) Object.assign(c, { state: 'inside', t: 6 + c.phase % 5, x: door });
          else if (Math.abs(c.x + 92.4) < 3 && c.lane < 0) Object.assign(c, { state: 'vend', t: 5, x: -92.4 });
          else Object.assign(c, roll > 0.55 ? { state: 'phone', t: 3 + roll * 3 } : { t: 2 + Math.abs(roll) * 5 });
        }
        if (c.x > TOWN.maxX - 1 || c.x < TOWN.minX + 1) {
          // 近くで急に向きが変わらないよう、端では折り返すか反対の端から現れる
          c.x = THREE.MathUtils.clamp(c.x, TOWN.minX + 1, TOWN.maxX - 1);
          c.dir *= -1;
        }
        const want = c.lane;
        c.z += THREE.MathUtils.clamp(want - c.z, -dt, dt);
      } else if (c.state === 'wait') {
        if (state.signal === 'red') {
          c.state = 'cross';
          c.lane = c.lane < 2 ? TOWN.southWalk : TOWN.northWalk;
        }
      } else if (c.state === 'cross') {
        moving = true;
        c.z += THREE.MathUtils.clamp(c.lane - c.z, -c.speed * 1.2 * dt, c.speed * 1.2 * dt);
        if (Math.abs(c.lane - c.z) < 0.05) Object.assign(c, { state: 'walk', t: 8 });
      } else if (c.t <= 0) {
        Object.assign(c, { state: 'walk', t: 4 + (c.phase % 4) });
      }
      const sway = c.sway ? Math.sin(state.time * 1.6) * 0.7 : 0;
      m.position.set(c.x, 0, c.z + sway);
      m.rotation.y = c.state === 'walk' ? (c.dir * Math.PI) / 2 : c.state === 'cross' ? (c.lane > c.z ? 0 : Math.PI) : c.state === 'vend' ? Math.PI : c.z < 2 ? 0 : Math.PI;
      m.rotation.z = c.sway ? Math.sin(state.time * 1.6) * 0.08 : 0;
      const swing = moving ? Math.sin(state.time * c.speed * 2.1 + c.phase) * 0.55 : 0;
      m.limbs.legs[0].rotation.x = swing;
      m.limbs.legs[1].rotation.x = -swing;
      m.limbs.arms[0].rotation.x = -swing * 0.8;
      m.limbs.arms[1].rotation.x = c.state === 'phone' || c.state === 'vend' ? -1.1 : swing * 0.8;
      m.upper.rotation.x = c.look.body === 'elder' ? 0.24 : c.tiredStoop || c.look.tired ? 0.12 : 0;
      c.umbrella.visible = raining;

      if (far < 6.5 && state.time > c.lineAt && state.time > state.lineUntil && !state.ride) {
        c.lineAt = state.time + 40;
        say(`${c.name}「${c.lines[c.said++ % c.lines.length]}」`);
      }
      // 小さいうちは足に蹴られる
      const player = game.player;
      if (moving && player.worldScale < 1.2 && player.position.y < 1 && state.time > state.hitCool && Math.hypot(c.x - player.position.x, c.z - player.position.z) < 0.9) {
        state.hitCool = state.time + 3;
        player.position.x += c.dir * 2.2;
        player.position.z += player.position.z > c.z ? 1.2 : -1.2;
        say('靴底が落ちてきた。弾き飛ばされた。', 2.5);
      }
    }
  }

  function updateWheels(game) {
    const p = game.player;
    if (state.ride || p.worldScale >= 1.2 || p.position.y > 1 || state.time < state.hitCool) return;
    for (const c of cars) {
      if (c.speed < 2) continue;
      for (const w of c.mesh.wheels) {
        w.getWorldPosition(tmp);
        if (Math.hypot(tmp.x - p.position.x, tmp.z - p.position.z) < 0.9) {
          state.hitCool = state.time + 3;
          p.hp = Math.max(1, p.hp - p.maxHp * 0.12);
          p.position.z += p.position.z > tmp.z ? 2.4 : -2.4;
          say('タイヤがかすめた。車の腹の下は通れても、車輪は危ない。', 3);
          return;
        }
      }
    }
  }

  /* ── 突発の出来事 ── */
  const EVENTS = ['icecream', 'coins', 'rain', 'trash', 'parcel'];
  function eventProps(id) {
    if (id === 'icecream') return [[0, 0.5, 0, 1, 0.9, 1, 0xf9a8d4, 0.25], [0.2, 1.3, 0.1, 0.7, 0.6, 0.7, 0xfef3c7, 0.25], [-0.9, 0, 0.3, 0.5, 0.5, 1.2, 0xc8955a, 0.25], [0.4, 0, 0.8, 1.4, 0.08, 1, 0xfbcfe8, 0.3]];
    if (id === 'coins') return Array.from({ length: 9 }, (_, i) => [Math.cos(i * 2.4) * (0.5 + i * 0.22), 0.02, Math.sin(i * 2.4) * (0.5 + i * 0.22), 0.5, 0.09, 0.5, i % 3 ? 0xd4af37 : 0xcbd5e1, 0.25]);
    if (id === 'trash') {
      const out = [[0, 0, 0, 1.6, 1.3, 1.4, 0xd7e3ea, 0.3], [0, 1.3, 0, 0.6, 0.4, 0.6, 0xd7e3ea, 0.2]];
      for (let i = 0; i < 8; i++) out.push([1.2 + Math.cos(i * 2.4), 0, Math.sin(i * 2.4) * 1.2, 0.35, 0.2, 0.35, [0xe2b66b, 0x86efac, 0xfca5a5][i % 3], 0.2]);
      // 猫
      out.push([-2, 0.5, 0, 1.6, 0.9, 0.9, 0xd9933f, 0.2], [-1, 1.1, 0, 0.8, 0.8, 0.8, 0xd9933f, 0.2], [-1, 1.9, -0.25, 0.2, 0.3, 0.2, 0xb8742a, 0.1], [-1, 1.9, 0.25, 0.2, 0.3, 0.2, 0xb8742a, 0.1], [-0.58, 1.45, -0.2, 0.05, 0.15, 0.15, 0x14141a, 0.1], [-0.58, 1.45, 0.2, 0.05, 0.15, 0.15, 0x14141a, 0.1], [-3, 1.1, 0, 0.8, 0.22, 0.22, 0xd9933f, 0.2]);
      for (const x of [-2.6, -1.4]) for (const z of [-0.28, 0.28]) out.push([x, 0, z, 0.25, 0.5, 0.25, 0xd9933f, 0.2]);
      return out;
    }
    return [[0, 0, 0, 2, 1.2, 1.5, 0xb98a56, 0.3], [0, 1.2, 0, 2.02, 0.08, 0.35, 0xd8c49a, 0.3], [1.3, 0, 0.6, 0.5, 0.2, 0.5, 0xe2b66b, 0.2], [1.6, 0, -0.4, 0.5, 0.2, 0.5, 0xe2b66b, 0.2]];
  }
  const EVENT_TEXT = {
    icecream: '「あーっ！」頭の上でアイスが落ちた。',
    coins: '小銭の散らばる音がした。',
    rain: '急に空が暗くなった。通り雨だ。',
    trash: '猫がゴミ袋を引き倒した。',
    parcel: '台車から段ボール箱が落ちた。'
  };

  function startEvent(id, game) {
    endEvent();
    const p = game.player.position;
    const z = p.z < 2 ? TOWN.northWalk : TOWN.southWalk;
    const x = THREE.MathUtils.clamp(p.x + (state.eventIndex % 2 ? -9 : 9), TOWN.minX + 4, TOWN.maxX - 6);
    state.event = { id, x, z, until: state.time + (id === 'rain' ? 22 : 40) };
    if (id !== 'rain') {
      const mesh = blocks(eventProps(id), eventRoot);
      mesh.position.set(x, 0, z);
    }
    say(EVENT_TEXT[id], 4);
  }
  function endEvent() {
    state.event = null;
    for (const m of [...eventRoot.children]) {
      eventRoot.remove(m);
      m.geometry.dispose();
    }
    rain.visible = false;
  }

  function updateEvents(dt, game) {
    const p = game.player.position;
    state.nextEvent -= dt;
    if (!state.event && state.nextEvent <= 0 && Math.abs(p.z - 2) < 40 && p.x > TOWN.minX - 20 && p.x < TOWN.maxX + 20) {
      startEvent(EVENTS[state.eventIndex++ % EVENTS.length], game);
      state.nextEvent = 55 + (state.eventIndex % 3) * 12;
    }
    const e = state.event;
    if (!e) return;
    if (e.id === 'rain') {
      rain.visible = true;
      rain.position.set(p.x, 0, p.z);
      const a = rainGeo.attributes.position;
      for (let i = 0; i < a.count; i++) a.setY(i, (a.getY(i) - dt * 18 + 16) % 16);
      a.needsUpdate = true;
      if (state.time > e.until - 16) reward(game, 'rain');
    } else if (Math.hypot(p.x - e.x, p.z - e.z) < 2.4 && p.y < 2) {
      reward(game, e.id, 1.4);
    }
    if (state.time > e.until) {
      endEvent();
    }
  }

  /* ── 店内・壁・場所 ── */
  function collide(game) {
    const p = game.player;
    const pos = p.position;
    state.room = null;
    if (state.ride || p.isUnderground) return;
    const radius = Math.min(1.4, p.worldScale * 0.45);
    // 店より大きくなった虫には壁が効かない(建物を踏み越える)
    if (p.worldScale < 5) {
      for (const w of walls) {
        if ((w.door && p.worldScale < SMALL) || pos.y > w.h) continue;
        if (pos.x <= w.x0 - radius || pos.x >= w.x1 + radius || pos.z <= w.z0 - radius || pos.z >= w.z1 + radius) continue;
        const push = [pos.x - (w.x0 - radius), w.x1 + radius - pos.x, pos.z - (w.z0 - radius), w.z1 + radius - pos.z];
        const k = push.indexOf(Math.min(...push));
        if (k === 0) pos.x = w.x0 - radius;
        else if (k === 1) pos.x = w.x1 + radius;
        else if (k === 2) pos.z = w.z0 - radius;
        else pos.z = w.z1 + radius;
      }
    }
    for (const r of rooms) {
      if (pos.x > r.x0 && pos.x < r.x1 && pos.z > r.z0 && pos.z < r.z1 - 0.1 && pos.y < r.h) state.room = r;
    }
  }

  function updatePlaces(dt, game) {
    const p = game.player;
    const pos = p.position;
    for (const r of rooms) {
      r.shell.visible = r !== state.room;
      for (const m of r.inner) m.material = r === state.room ? INDOOR : DAYLIT;
    }
    if (state.room) reward(game, state.room.id, Math.hypot(pos.x - state.room.treat.x, pos.z - state.room.treat.z) < 9 ? 1.2 : 1);
    const near = (x, z, d) => Math.hypot(pos.x - x, pos.z - z) < d && pos.y < 2.5;
    if (p.worldScale < SMALL) {
      if (near(-92.4, -4.9, 2) || near(-74, -4.9, 2)) reward(game, 'vending');
      if (near(bench.x, bench.z, 2.4)) reward(game, 'bench');
    }
    if (near(-92, 15, 8)) reward(game, 'gas');
    if (state.signal === 'red' && near(TOWN.stopX, 2, 7)) reward(game, 'signal');
    // 側溝: 0.8秒とどまると向こう岸へ流れる
    const at = [drainA, drainB].findIndex((d) => near(d.x, d.z, 1.2));
    if (at >= 0 && p.worldScale < SMALL && state.time > state.drainCool) {
      state.drainStay += dt;
      if (state.drainStay > 0.8) {
        const to = at === 0 ? drainB : drainA;
        pos.set(to.x, 0, to.z);
        state.drainCool = state.time + 4;
        state.drainStay = 0;
        if (!reward(game, 'drain')) say('側溝を流れて、道の向こうへ出た。', 2.5);
      }
    } else {
      state.drainStay = 0;
    }
  }

  function updateUi(game) {
    const u = ensureUi(game);
    if (state.time > state.lineUntil) u.line.classList.add('hidden');
    const ride = state.ride;
    const can = ride ? null : nearVehicle(game);
    u.buttons.board.classList.toggle('hidden', !can);
    for (const seat of ['roof', 'cabin', 'bed']) {
      u.buttons[seat].classList.toggle('hidden', !ride || !ride.seats[seat]);
      u.buttons[seat].classList.toggle('is-active', ride?.seat === seat);
    }
    u.buttons.off.classList.toggle('hidden', !ride);
    u.panel.classList.toggle('hidden', !ride && !can);
  }

  const api = {
    root,
    state,
    cars,
    kei,
    citizens,
    rooms,
    walls,
    diary: () => diary,
    diaryCount: () => Object.keys(diary).filter((k) => DIARY[k]).length,
    nearVehicle,
    startEvent,
    reset() {
      state.ride = null;
      state.room = null;
      state.nextEvent = 18;
      state.lineUntil = 0;
      endEvent();
      ui?.panel.classList.add('hidden');
      ui?.line.classList.add('hidden');
      for (const r of rooms) {
        r.shell.visible = true;
        for (const m of r.inner) m.material = DAYLIT;
      }
    },
    command(game, cmd) {
      if (cmd === 'board') {
        const v = nearVehicle(game);
        if (!v) return;
        state.ride = { ...v, seat: 'roof' };
        updateRide(game);
        reward(game, 'roof');
        say(`${v.name}の屋根に飛び乗った。`, 2.5);
      } else if (cmd === 'off') {
        dismount(game);
      } else if (state.ride?.seats[cmd]) {
        state.ride.seat = cmd;
        updateRide(game);
        if (!reward(game, cmd, 1.2)) say(`${SEAT_NAME[cmd]}へ移った。`, 1.6);
      }
      updateUi(game);
    },
    /** 主人公の移動の直後に呼ぶ(壁・乗車で位置を直す) */
    update(dt, game) {
      const p = game.player;
      const dist = Math.hypot(p.position.x - TOWN.x, p.position.z - TOWN.z);
      root.visible = dist < 260 || Boolean(state.ride);
      state.active = dist < 140 || Boolean(state.ride);
      state.time += dt;
      const u = ensureUi(game);
      if (!state.active) {
        // 通りの外を走る車にも乗れる
        updateRide(game);
        updateUi(game);
        return;
      }
      if (!state.greeted && dist < 66) {
        state.greeted = true;
        say('赤い門と銭湯の煙突。夕凪通りの匂いがする。', 4);
      }
      updateTraffic(dt);
      updateCitizens(dt, game);
      collide(game);
      updateRide(game);
      updateWheels(game);
      updatePlaces(dt, game);
      updateEvents(dt, game);
      updateUi(game);
    },
    /** 通常カメラの後で呼ぶ: 車内と店内の見え方を直す */
    camera(game) {
      const cam = game.camera;
      const ride = state.ride;
      if (ride?.seat === 'cabin') {
        const [x, y, z] = ride.seats.cabin;
        ride.obj.updateMatrixWorld(true);
        cam.position.set(x * 0.4, y + 0.3, z - 0.5).applyMatrix4(ride.obj.matrixWorld);
        cam.lookAt(tmp.set(x * 0.3, y + 0.08, z + 0.35).applyMatrix4(ride.obj.matrixWorld));
      } else if (state.room) {
        const r = state.room;
        cam.position.x = THREE.MathUtils.clamp(cam.position.x, r.x0 + 0.7, r.x1 - 0.7);
        cam.position.z = THREE.MathUtils.clamp(cam.position.z, r.z0 + 0.7, r.z1 + 4);
        cam.position.y = Math.min(cam.position.y, r.h - 0.8);
        cam.lookAt(game.player.position.x, game.player.position.y + 0.3, game.player.position.z);
      } else {
        clipTorii(game.player.position, cam.position);
      }
    }
  };
  return api;
}
