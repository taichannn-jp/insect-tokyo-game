// V10 追記2: 海外の舞台。架空の港町ポート・ハーロウと、丘の向こうの基地。日本の区画と同じ密度で作る。
import * as THREE from 'three';
import { voxelMesh, buildVoxelHuman, buildVoxelCar } from './v8voxel.js';
import { uniquePersona } from './v10story.js';

export const ABROAD = { x: 3600, z: 0, half: 330 };
const UNLOCK_KEY = 'insectWorldAbroadV10';
const FIRST = ['エミリー', 'ジェイコブ', 'ソフィア', 'ノア', 'オリビア', 'マテオ', 'アヴァ', 'ルーカス', 'ミア', 'ダニエル', 'クロエ', 'オマール', 'プリヤ', 'ハンス'];
const LAST = ['カーター', 'ベネット', 'ロペス', 'ミュラー', 'オコンネル', 'シン', 'デュボワ', 'ロッシ', 'ハサン', 'キム', 'ノヴァク', 'リード'];
const JOBS = ['港の荷役', 'パン屋の店主', '新聞記者', '路面電車の運転士', '花屋', '銀行員', '船大工', '消防士', '図書館の司書', '清掃員'];
const PASTS = ['故郷の母に毎週電話をかけている', '来週、店を開くはずだった', '日本のニュースを他人事だと思っていた', '初孫が生まれたばかり', '十年分の貯金で船を買う予定だった', '恋人に返事を伝えようとしていた'];

const rand = (n) => {
  const s = Math.sin(n * 91.7 + 13.1) * 43758.5453;
  return s - Math.floor(s);
};

function sign(text, w, h, bg, fg = '#fff') {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = Math.max(64, Math.round((512 * h) / w));
  const c = cv.getContext('2d');
  c.fillStyle = bg;
  c.fillRect(0, 0, cv.width, cv.height);
  c.strokeStyle = fg;
  c.lineWidth = 6;
  c.strokeRect(8, 8, cv.width - 16, cv.height - 16);
  c.fillStyle = fg;
  c.font = `bold ${Math.min(cv.height * 0.6, (cv.width * 1.5) / text.length)}px serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(text, cv.width / 2, cv.height / 2, cv.width - 40);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex }));
}

export class Overseas {
  constructor(v9) {
    this.v9 = v9;
    this.game = v9.game;
    this.active = false;
    this.root = null;
  }

  get unlocked() {
    try {
      return localStorage.getItem(UNLOCK_KEY) === '1';
    } catch {
      return false;
    }
  }

  unlock() {
    try {
      localStorage.setItem(UNLOCK_KEY, '1');
    } catch {
      /* 今回だけ */
    }
  }

  reset() {
    this.active = false;
    this.peopleFor = null;
    this.game.player && (this.game.player.boundsOverride = null);
    if (this.root) this.root.visible = false;
  }

  /** 海の外側では地面を平らな陸として扱う(地形データの範囲外) */
  _patchTerrain() {
    const v8 = this.game.worldManager.v8;
    if (v8.v10Abroad) return;
    v8.v10Abroad = true;
    const inside = (x) => x > ABROAD.x - ABROAD.half - 200;
    const height = v8.heightAt.bind(v8);
    const land = v8.isLand.bind(v8);
    v8.heightAt = (x, z) => (inside(x) ? 0 : height(x, z));
    v8.isLand = (x, z) => (inside(x) ? Math.abs(x - ABROAD.x) < ABROAD.half && Math.abs(z) < ABROAD.half : land(x, z));
  }

  _build() {
    const w = this.game.worldManager;
    const root = (this.root = new THREE.Group());
    root.name = 'v10-abroad';
    this.game.scene.add(root);
    const { x: ox, z: oz } = ABROAD;
    let n = 0;
    const blocks = (boxes, parent = root) => {
      const m = voxelMesh(`v10ab${n++}`, boxes, 1);
      parent.add(m);
      return m;
    };
    const at = (lx, lz) => {
      const g = new THREE.Group();
      g.position.set(ox + lx, 0, oz + lz);
      root.add(g);
      return g;
    };
    const solid = (lx, lz, bw, bd, bh, name, hp, build) => {
      const g = at(lx, lz);
      build(g);
      const item = w.registerDestructibleBuilding(g, ox + lx, oz + lz, bw, bd, bh, `ポート・ハーロウの${name}`, hp);
      item.initialPosX = ox + lx;
      item.initialPosZ = oz + lz;
    };

    // 地面と海
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(ABROAD.half * 2, ABROAD.half * 2), new THREE.MeshStandardMaterial({ color: 0x6f7f52, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(ox, -0.25, oz);
    root.add(ground);
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), new THREE.MeshStandardMaterial({ color: 0x1f5f86, roughness: 0.3 }));
    sea.rotation.x = -Math.PI / 2;
    sea.position.set(ox, -0.6, oz);
    root.add(sea);

    // 街路
    const g0 = at(0, 0);
    const roads = [];
    for (const z of [-90, -30, 30, 90]) {
      roads.push([0, -0.2, z, 240, 0.22, 10, 0x3b3f46, 3], [0, -0.14, z - 6.5, 240, 0.2, 3, 0xb9b2a3, 2], [0, -0.14, z + 6.5, 240, 0.2, 3, 0xb9b2a3, 2]);
      for (let x = -116; x < 120; x += 8) roads.push([x, 0.04, z, 3, 0.02, 0.3, 0xf5d547, 1]);
    }
    for (const x of [-90, -30, 30, 90]) roads.push([x, -0.19, 0, 8, 0.22, 196, 0x3b3f46, 3]);
    blocks(roads, g0);
    w.v8.pave(ox - 125, ox + 125, oz - 100, oz + 100);

    // 建物: 煉瓦の長屋、ガラスの塔、切妻屋根の商館を区画ごとに混ぜる
    const SHOPS = ['BAKERY', 'HARBOR BANK', 'CAFE LUNA', 'FLOWERS', 'BOOKS', 'DAILY POST', 'HOTEL MAREA', 'PHARMACY'];
    const BRICK = [0x9b4a37, 0xb96a45, 0x7d3f35, 0xc9a27a, 0x8c6a58];
    let k = 0;
    for (const bz of [-60, 0, 60]) {
      for (const bx of [-60, 0, 60]) {
        if (bx === 0 && bz === 0) continue;
        for (const [dx, dz] of [[-14, -10], [2, -10], [18, -10], [-14, 10], [2, 10], [18, 10]]) {
          k++;
          const r = rand(k);
          const type = bz === -60 && r > 0.3 ? 'tower' : r > 0.6 ? 'gable' : 'brick';
          const bw = 11 + Math.floor(rand(k + 7) * 4);
          const bh = type === 'tower' ? 28 + Math.floor(rand(k + 1) * 30) : 8 + Math.floor(rand(k + 2) * 10);
          const color = type === 'tower' ? [0x355c7d, 0x2f4858, 0x5b7c99][k % 3] : BRICK[k % BRICK.length];
          const front = dz < 0 ? -5.55 : 5.55;
          solid(bx + dx, bz + dz, bw, 11, bh, ['長屋', '塔', '商館'][type === 'tower' ? 1 : type === 'gable' ? 2 : 0], 100, (g) => {
            const boxes = [[0, 0, 0, bw, bh, 11, color, 1.5]];
            for (let y = 3.4; y < bh - 1.5; y += 3) {
              for (let x = -bw / 2 + 2; x <= bw / 2 - 1.5; x += type === 'tower' ? 2.4 : 3) {
                const glass = type === 'tower' ? 0xa9d6e5 : rand(k + x * 3 + y) > 0.6 ? 0xffe2a0 : 0x2b3a4a;
                boxes.push([x, y, front, 1.5, 1.8, 0.2, glass, 0.6], [x, y, -front, 1.5, 1.8, 0.2, glass, 0.6]);
                if (type !== 'tower') boxes.push([x, y - 0.3, front, 2, 0.25, 0.5, 0xe8dcc2, 0.5]);
              }
            }
            if (type === 'gable') for (let i = 0; i < 5; i++) boxes.push([0, bh + i * 0.9, 0, bw + 0.8, 0.9, 11.5 - i * 2.4, 0x3d4a5c, 1]);
            else boxes.push([0, bh, 0, bw + 0.6, 0.7, 11.6, 0x4a4e57, 1], [bw / 4, bh + 0.7, 0, 2, 2.2, 2, 0x8a6a4a, 0.8]);
            boxes.push([0, 0, front, 2.2, 2.8, 0.3, 0x3a2a1c, 0.6], [0, 2.9, front * 1.1, bw * 0.8, 0.3, 1.4, k % 2 ? 0x1f6f54 : 0x9f2d3a, 0.5]);
            blocks(boxes, g);
            if (k % 2 === 0) {
              const s = sign(SHOPS[k % SHOPS.length], Math.min(8, bw - 2), 1.3, k % 4 ? '#1f2a44' : '#5b1f24');
              s.position.set(0, 3.9, front * 1.16);
              if (front < 0) s.rotation.y = Math.PI;
              g.add(s);
            }
          });
        }
      }
    }

    // 中央広場の時計塔と噴水
    solid(0, 0, 12, 12, 46, '時計塔', 400, (g) => {
      const boxes = [[0, 0, 0, 12, 4, 12, 0xbfb29a, 1.5], [0, 4, 0, 8, 30, 8, 0xd8cbb0, 1.5], [0, 34, 0, 10, 7, 10, 0xbfb29a, 1.5]];
      for (let i = 0; i < 5; i++) boxes.push([0, 41 + i, 0, 9 - i * 2, 1, 9 - i * 2, 0x2f6f62, 1]);
      for (const s of [-5.1, 5.1]) boxes.push([0, 35.5, s, 4.4, 4.4, 0.2, 0xfafafa, 0.5], [0, 37.6, s * 1.03, 0.3, 1.8, 0.1, 0x111827, 0.3], [0.8, 37.6, s * 1.03, 1.8, 0.3, 0.1, 0x111827, 0.3]);
      for (let y = 8; y < 32; y += 5) for (const s of [-4.1, 4.1]) boxes.push([0, y, s, 2, 3, 0.2, 0x2b3a4a, 0.5]);
      blocks(boxes, g);
    });
    const plaza = [];
    for (let i = 0; i < 24; i++) plaza.push([Math.cos(i / 3.82) * 16, 0, Math.sin(i / 3.82) * 16, 3, 1.1, 3, 0xcfc6b0, 0.8]);
    for (let i = 0; i < 12; i++) plaza.push([Math.cos(i / 1.91) * 20, 0, Math.sin(i / 1.91) * 20, 0.5, 6, 0.5, 0x23303d, 0.5], [Math.cos(i / 1.91) * 20, 6, Math.sin(i / 1.91) * 20, 1.1, 1.1, 1.1, 0xfff1b8, 0.5]);
    blocks(plaza, at(0, 0));

    // 並木
    const trees = [];
    for (let i = 0; i < 60; i++) {
      const x = -117 + (i % 30) * 8;
      const z = (i < 30 ? -100 : 100) + (rand(i) - 0.5) * 3;
      const h = 3 + rand(i + 4) * 3;
      trees.push([x, 0, z, 0.9, h, 0.9, 0x6b4a2e, 0.6], [x, h, z, 4, 3, 4, 0x3f7d3a, 1], [x, h + 2.6, z, 2.6, 2, 2.6, 0x52964a, 1]);
    }
    blocks(trees, at(0, 0));

    // 桟橋と貨物船、ガントリークレーン
    for (let i = 0; i < 3; i++) {
      const lz = -110 + i * 110;
      blocks([[150, -0.4, lz, 56, 0.8, 9, 0x8a6a4a, 2], ...Array.from({ length: 12 }, (_, j) => [126 + j * 4.6, -2, lz + 4, 0.8, 2.4, 0.8, 0x5a4632, 0.8])], at(0, 0));
      blocks([[0, 0, 0, 14, 4, 44, 0x8b2e2e, 2], [0, 4, 0, 13, 0.6, 42, 0x4b5563, 2], [0, 4.6, 15, 9, 9, 8, 0xf1f5f9, 1.5], ...Array.from({ length: 10 }, (_, j) => [j % 2 ? -3 : 3, 4.6, -16 + Math.floor(j / 2) * 5, 5, 3, 4.4, [0x2563eb, 0xd97706, 0x059669, 0xb91c1c][j % 4], 1.4])], at(196, lz + 18));
    }
    for (const lz of [-55, 55]) solid(126, lz, 16, 16, 34, 'クレーン', 220, (g) => blocks([[-6, 0, -6, 1.6, 26, 1.6, 0xe0a100, 1], [6, 0, -6, 1.6, 26, 1.6, 0xe0a100, 1], [-6, 0, 6, 1.6, 26, 1.6, 0xe0a100, 1], [6, 0, 6, 1.6, 26, 1.6, 0xe0a100, 1], [0, 26, 0, 16, 2, 16, 0xe0a100, 1.5], [18, 28, 0, 40, 1.6, 2.4, 0xc98a00, 1], [34, 14, 0, 0.3, 14, 0.3, 0x111827, 0.3]], g));

    // 基地: 格納庫、管制塔、レーダー、戦闘機、金網
    // 格納庫は4棟とも形を変える: かまぼこ屋根 / 開いた扉の中に機体 / 整備塔つき / 天幕と燃料タンク
    const WALL = [0x8a9a72, 0xa8a495, 0x6f8294, 0xb08d5f];
    const ROOF = [0x5d6f4c, 0x6b7280, 0x3f5468, 0x8c6a45];
    for (let i = 0; i < 4; i++) {
      solid(-190, -90 + i * 46, 34, 28, 14, '基地の格納庫', 240, (g) => {
        const boxes = [];
        if (i === 3) {
          for (let t = -1; t <= 1; t++) {
            for (let j = 0; j < 5; j++) boxes.push([t * 11, j * 1.2, -5, 9 - j * 1.8, 1.2, 15, j % 2 ? 0x8c7a4f : 0x9c8a5c, 1]);
            boxes.push([t * 11, 0, 2.6, 2.4, 2.6, 0.2, 0x3a3326, 0.6]);
          }
          for (const x of [-9, 3]) boxes.push([x, 0, 10, 9, 4.4, 4.4, 0xd6d3c8, 0.8], [x, 4.4, 10, 8, 0.8, 3, 0xbab7ac, 0.8], [x, 1.8, 12.3, 9.2, 0.6, 0.2, 0xb91c1c, 0.4]);
        } else {
          boxes.push([0, 0, 0, 34, 8, 28, WALL[i], 2]);
          if (i === 1) boxes.push([0, 8, 0, 35, 1.2, 29, ROOF[i], 2], [-8, 9.2, -4, 6, 2.4, 6, 0x9ca3af, 1], [8, 9.2, 6, 4, 1.6, 4, 0x9ca3af, 1]);
          else for (let j = 0; j < 5; j++) boxes.push([0, 8 + j * 1.2, 0, 34, 1.2, 28 - j * j * 1.5 - j, j % 2 ? ROOF[i] : WALL[i], 1.2]);
          const open = i === 1;
          boxes.push([17.1, 0, 0, 0.3, 7, 20, open ? 0x151a14 : 0x2f3629, 1.5]);
          for (let z = -9; z <= 9; z += 3) if (!open || Math.abs(z) > 6) boxes.push([17.35, 0, z, 0.2, 7, 0.25, 0x9ca3af, 0.4]);
          boxes.push([17.4, 7.1, 0, 0.3, 0.6, 21, 0xe0a100, 0.6]);
          for (const z of [-12, 12]) boxes.push([17.3, 3, z, 0.2, 1.6, 2, 0xffe2a0, 0.5]);
          if (open) boxes.push([19, 1.4, 0, 8, 1.6, 2, 0x94a3b8, 0.6], [18, 1.8, 0, 2.4, 0.4, 10, 0x64748b, 0.5], [16, 3, 0, 1.4, 2.4, 0.4, 0x64748b, 0.4]);
          if (i === 2) for (let y = 0; y < 16; y += 2) boxes.push([-12, y, 15, 0.4, 2, 0.4, 0xe0a100, 0.4], [-8, y, 15, 0.4, 2, 0.4, 0xe0a100, 0.4], [-10, y + 1.8, 15, 4.4, 0.3, 0.5, 0xe0a100, 0.4]);
        }
        blocks(boxes, g);
        if (i < 3) {
          const s = sign(`HANGAR ${i + 1}`, 9, 1.4, '#20281c');
          s.position.set(17.7, 8.9, 0);
          s.rotation.y = Math.PI / 2;
          g.add(s);
        }
      });
    }
    solid(-150, 120, 8, 8, 30, '管制塔', 260, (g) => blocks([[0, 0, 0, 6, 24, 6, 0xd1d5db, 1.2], [0, 24, 0, 11, 5, 11, 0x38bdf8, 1], [0, 29, 0, 12, 1, 12, 0x374151, 1]], g));
    const base = [];
    for (let z = -140; z <= 150; z += 5) base.push([-135, 0, z, 0.3, 3, 0.3, 0x9ca3af, 0.3], [-135, 2.4, z + 2.5, 0.15, 0.15, 5, 0x9ca3af, 0.15]);
    base.push([-235, -0.2, 0, 26, 0.22, 280, 0x44474d, 3]);
    for (let z = -130; z < 135; z += 12) base.push([-235, 0.04, z, 0.6, 0.02, 6, 0xf8fafc, 1]);
    for (let i = 0; i < 6; i++) {
      const z = -110 + i * 34;
      base.push([-215, 1.4, z, 11, 1.6, 2, 0x94a3b8, 0.6], [-216, 1.8, z, 3, 0.4, 11, 0x64748b, 0.5], [-220, 3, z, 1.8, 2.4, 0.4, 0x64748b, 0.4], [-212, 2.8, z, 2.4, 0.8, 1.4, 0x1e3a5f, 0.4]);
    }
    base.push([-160, 0, -135, 3, 9, 3, 0x6b7280, 1], [-160, 9, -135, 12, 8, 1.2, 0xe5e7eb, 1.2]);
    blocks(base, at(0, 0));

    // 丘と岩山: 段を重ねた地形。街の北と南を囲む
    for (let i = 0; i < 26; i++) {
      const lx = -280 + (i % 13) * 45 + rand(i) * 14;
      const lz = (i < 13 ? -1 : 1) * (185 + rand(i + 9) * 90);
      const size = 26 + rand(i + 3) * 30;
      const rocky = i % 3 === 0;
      solid(lx, lz, size, size, size * 0.55, rocky ? '岩山' : '丘', 9000, (g) => {
        const boxes = [];
        for (let j = 0; j < 5; j++) {
          const s = size * (1 - j * 0.18);
          boxes.push([(rand(i + j) - 0.5) * 4, j * size * 0.11, (rand(i + j + 30) - 0.5) * 4, s, size * 0.11, s, rocky ? [0x8d8578, 0x777064][j % 2] : [0x4f7a3c, 0x628c46, 0x6f9a4c][j % 3], 3]);
        }
        blocks(boxes, g);
      });
    }
    w.traffic.addStreet('abroad-a', ox, oz - 30, 0);
    w.traffic.addStreet('abroad-b', ox, oz + 30, 0);
  }

  /** 住人と車と部隊(preyManager はプレイごとに作り直されるので入れ直す) */
  _populate() {
    const g = this.game;
    const pm = g.preyManager;
    if (this.peopleFor === pm) return;
    this.peopleFor = pm;
    const director = this.v9.director;
    const used = new Set();
    for (let i = 0; i < 28; i++) {
      const make = (s) => {
        const name = `${FIRST[s % FIRST.length]}・${LAST[(s * 7 + 3) % LAST.length]}`;
        const job = JOBS[s % JOBS.length];
        return { id: `ab${s}`, seed: s, name, job, town: 'ポート・ハーロウ', age: 19 + ((s * 13) % 55), past: PASTS[s % PASTS.length], bugLover: s % 5 === 0, relation: '', friend: null, dead: false, doing: '夕方の通りを歩いていた' };
      };
      const p = uniquePersona(make, 9000 + i * 11, used, director.memory);
      const mesh = buildVoxelHuman({ seed: p.seed });
      this.root.add(mesh);
      const x = ABROAD.x - 80 + (i % 7) * 26 + rand(i) * 6;
      const z = ABROAD.z + [-37, -23, 23, 37][Math.floor(i / 7)];
      const ent = this.v9.life._person(pm, mesh, p, x, z, 2.6);
      ent.v10Abroad = { x, phase: i };
      ent.life.driven = true;
    }
    [-70, -10, 50].forEach((dx, i) => {
      for (const [id, dir] of [['abroad-a', 1], ['abroad-b', -1]]) {
        const mesh = buildVoxelCar(i % 2 ? 'sedan' : 'van', [0x2563eb, 0xf59e0b, 0xe5e7eb][i]);
        this.root.add(mesh);
        mesh.scale.setScalar(3.6);
        mesh.position.set(ABROAD.x + dx, 0.04, ABROAD.z + (id === 'abroad-a' ? -30 : 30));
        const ent = this.v9.life._car(pm, mesh, 'ハーロウの車', 3.6);
        ent.life.v = g.worldManager.traffic.addVehicle(mesh, { ent, roadId: id, dir, max: 6, frozen: () => !ent.alive, gone: () => !ent.alive });
      }
    });
  }

  /** 海を渡る */
  travel() {
    const g = this.game;
    const p = g.player;
    this._patchTerrain();
    if (!this.root) this._build();
    this.root.visible = true;
    this._populate();
    this.active = true;
    p.boundsOverride = { minX: ABROAD.x - ABROAD.half + 6, maxX: ABROAD.x + ABROAD.half - 6, minZ: -ABROAD.half + 6, maxZ: ABROAD.half - 6 };
    p.position.set(ABROAD.x + 4, 0, ABROAD.z + 30);
    p.velocity.set(0, 0, 0);
    g.worldManager.primeChunksAt(p.position.x, p.position.z, p.worldScale, p.stageObj.stage);
    this.v9.director.trigger('space.abroad_arrive');
    const c = { x: ABROAD.x, y: 0, z: ABROAD.z };
    this.v9.cine.play({
      id: 'abroad-arrive', style: 'area', tag: '海の向こう',
      shots: [
        { dur: 3.4, cam: this.v9.orbit(c, [330, 170, 1.9], [200, 90, 2.4], 52), head: 'ポート・ハーロウ', cap: '海を越えた先にも、暮らしがあった。', narrate: '海を越えた先にも、暮らしがあった。' },
        { dur: 3, cam: this.v9.orbit(c, [90, 30, 0.4], [70, 22, 1.2], 50), head: '時計塔の広場', cap: 'まだ誰も、この虫のことを本気にしていない。', narrate: 'まだ誰も、この虫のことを本気にしていない。' }
      ]
    });
  }

  /** 日本へ戻る */
  back() {
    const g = this.game;
    const p = g.player;
    this.active = false;
    p.boundsOverride = null;
    this.root.visible = false;
    p.position.set(p.spec.spawnPos.x, p.spec.spawnPos.y, p.spec.spawnPos.z);
    p.velocity.set(0, 0, 0);
    g.worldManager.primeChunksAt(p.position.x, p.position.z, p.worldScale, p.stageObj.stage);
  }

  update(dt) {
    if (!this.active) return;
    const g = this.game;
    const p = g.player.position;
    // 復活などで日本に戻された時は、舞台の範囲を解く
    if (p.x < ABROAD.x - ABROAD.half - 200) {
      this.active = false;
      g.player.boundsOverride = null;
      return;
    }
    this.time = (this.time || 0) + dt;
    for (const e of g.preyManager.entities) {
      const a = e.v10Abroad;
      if (!a || !e.alive || e.life.react || e.v10Leaving) continue;
      this.v9.life.time = this.v9.life.time || 0;
      this.v9.life._walk(e, a.x + Math.sin(this.time * 0.12 + a.phase) * 14, e.position.z, 2.4, dt);
    }
    const director = this.v9.director;
    if (director.nation.collapsed || director.counts.person) director.trigger('space.abroad_city');
    if (p.x < ABROAD.x - 135) director.trigger('space.abroad_base');
  }
}
