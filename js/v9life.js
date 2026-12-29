// V9 追記4・6・7・10: 全ての「人」に人生と会話と反応を持たせる。街の人と車はそのまま捕食対象(同じentity)。
import * as THREE from 'three';
import { voxelMesh, buildVoxelHuman, buildVoxelCar, INDOOR, DAYLIT } from './v8voxel.js';
import { TOWNS, TALKS, NEWS_TALKS, REACT, makePersona, bond, pick } from './v9people.js';
import { orbit } from './v9cine.js';
import { getJapanRegionAt, GEO_SCALE } from './constants.js';
const PASSERBY_JOBS = ['会社員', 'パート店員', '自営業', '看護師', '配送員', '公務員', '料理人', '整備士'];
import { uniquePersona } from './v10story.js';
import { decorateTown, TOWN_AREA } from './v9townstyle.js';
import { JAPAN_LANDMARKS, UNDERGROUND_SYSTEMS } from './constants.js';

const PERSON = 2.6;
const CAR = 3.6;
const SEEN_KEY = 'insectWorldSeenAreasV9';
/** 夕凪通りの住人の呼び名(見た目)と仕事は別物 */
const STREET_JOBS = { 杖の老人: '元大工', 買い物帰りの人: '惣菜屋のパート', 作業服の人: '設備工事', 散歩中の人: '在宅の事務', 子ども: '小学生', ワンピースの人: '服屋の店員', 深夜の店員: 'コンビニの夜勤', 酔った人: '会社員', 犬を探す人: '宅配の仕分け', 白髪の婦人: '年金暮らし' };
const fill = (s, a, b) => s.replace('{b}', b.name.split('（')[0]).replace('{aj}', a.job).replace('{ap}', a.past);

/** 人の全身が入る注視点と背丈 */
function frameOf(ent) {
  ent.mesh.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(ent.mesh);
  const h = THREE.MathUtils.clamp(box.max.y - box.min.y || 4, 2, 12);
  return { around: { x: ent.position.x, y: box.isEmpty() ? ent.position.y + 2 : box.min.y + h * 0.5, z: ent.position.z }, h };
}

export const tierOf = (len) => (len < 0.12 ? 0 : len < 1 ? 1 : len < 7 ? 2 : 3);

export class Life {
  constructor(v9) {
    this.v9 = v9;
    this.game = v9.game;
    // 実寸の地図には、作り物の町は置かない
    this.towns = this.game.worldManager.isGeo ? [] : TOWNS.map((t) => ({ ...t, built: null }));
    try {
      this.seen = JSON.parse(localStorage.getItem(SEEN_KEY) || '{}') || {};
    } catch {
      this.seen = {};
    }
  }

  /** ゲーム開始ごと。preyManager が作り直されるので住人も作り直す */
  reset() {
    for (const t of this.towns) if (t.built) t.built.persons = t.built.cars = null;
    this.time = 0;
    this.talkAt = 6;
    this.talk = null;
    this.scanAt = 0;
    this.areaAt = 25;
    this.zoneId = null;
    this.room = null;
    this.tierShown = 0;
    this.names = new Set();
    this._bindStreetTown();
  }

  /* ── 夕凪通りの住人と車を捕食対象にする ── */
  _bindStreetTown() {
    if (this.game.worldManager.isGeo) return;
    const town = this.game.worldManager.town;
    const pm = this.game.preyManager;
    town.feed = (text) => {
      const m = /^(.+?)「(.+)」$/.exec(text);
      // 通りの出来事の声も、出会った人と同じ名前で出す
      const c = m && town.citizens.find((c) => c.name === m[1]);
      if (m) this.v9.voice.push(c?.ent?.life.p.name || m[1], m[2]);
      else this.v9.voice.push('', text, 2);
    };
    const personas = town.citizens.map((c, i) => {
      // 食べられた人の名前は二度と使わない
      const p = uniquePersona((s) => makePersona('夕凪通り', [STREET_JOBS[c.name] || '会社員'], s), 500 + i, this.names, this.v9.director.memory);
      p.name = `${p.name}（${c.name}）`;
      if (/白髪|老|婆|爺/.test(c.name)) p.age = 68 + (p.age % 15);
      else if (/子|生徒|学生/.test(c.name)) p.age = 10 + (p.age % 9);
      return p;
    });
    for (let i = 0; i + 1 < personas.length; i += 2) bond(personas[i], personas[i + 1]);
    town.citizens.forEach((c, i) => {
      const scale = c.mesh.userData.townScale || (c.mesh.userData.townScale = c.mesh.scale.x);
      c.ent = this._person(pm, c.mesh, personas[i], c.x, c.z, scale, c);
    });
    for (const car of [...town.cars, town.kei]) car.ent = this._car(pm, car.mesh, car.name, car.mesh.userData.townScale || (car.mesh.userData.townScale = car.mesh.scale.x));
  }

  _person(pm, mesh, persona, x, z, scale, citizen = null) {
    const parent = mesh.parent;
    for (const ring of mesh.children.filter((o) => o.userData.v9Ring)) mesh.remove(ring);
    const n = mesh.children.length;
    const ent = pm.spawnEntity({ category: 'humans', subType: 'human', displayName: persona.name, requiredStage: 4, bodyLength: 1.7, gpValue: 380, x, z, activeSchedule: 'all', isAggressivePredator: false, prebuiltMesh: mesh });
    mesh.children.slice(n).forEach((o) => (o.userData.v9Ring = true));
    if (parent) parent.add(mesh);
    if (!GEO_SCALE.K) {
      mesh.scale.setScalar(scale);
      ent.worldScale = scale;
    }
    ent.life = { p: persona, driven: true, citizen, hidden: false, active: true, react: null, tier: 0, until: 0 };
    return ent;
  }

  _car(pm, mesh, name, scale) {
    const parent = mesh.parent;
    for (const ring of mesh.children.filter((o) => o.userData.v9Ring)) mesh.remove(ring);
    const n = mesh.children.length;
    const { x, z } = mesh.position;
    const ent = pm.spawnEntity({ category: 'cars', subType: 'car', displayName: name, requiredStage: 5, bodyLength: 4.4, gpValue: 600, x, z, activeSchedule: 'all', isAggressivePredator: false, prebuiltMesh: mesh });
    mesh.children.slice(n).forEach((o) => (o.userData.v9Ring = true));
    if (parent) parent.add(mesh);
    if (!GEO_SCALE.K) {
      mesh.scale.setScalar(scale);
      ent.worldScale = scale;
    }
    ent.life = { car: true, driven: true, hidden: false, active: true };
    return ent;
  }

  /* ── 全国の町 ── */
  _site(t) {
    const w = this.game.worldManager;
    // 町の敷地に洞窟の入口が重なると、通りを歩くだけで地下へ落ちる
    const onPortal = (x, z) => UNDERGROUND_SYSTEMS.some((u) => u.portals.some((p) => p.maxX > x + TOWN_AREA.x0 - 4 && p.minX < x + TOWN_AREA.x1 + 4 && p.maxZ > z + TOWN_AREA.z0 - 4 && p.minZ < z + TOWN_AREA.z1 + 4));
    const clear = (x, z) => {
      for (const dx of [-30, -15, 0, 15, 30]) {
        for (const dz of [-16, 0, 14]) {
          if (!w.v8.isLand(x + dx, z + dz) || Math.abs(w.v8.heightAt(x + dx, z + dz)) > 1) return false;
        }
      }
      // 地方の象徴は近づくまで登録されないので、予定地を先に避ける(山は裾が広い)
      if (JAPAN_LANDMARKS.some((l) => Math.hypot(l.x - x, l.z - z) < (l.type === 'building' || l.type === 'castle' || l.type === 'tower' ? 75 : 130))) return false;
      if (onPortal(x, z)) return false;
      return !w.climbableBuildings.some((b) => Math.abs(b.x - x) < b.width / 2 + 32 && Math.abs(b.z - z) < b.depth / 2 + 18);
    };
    for (let r = 0; r <= 240; r += 15) {
      for (let k = 0; k < 12; k++) {
        const x = t.x + Math.cos((k / 12) * Math.PI * 2) * r;
        const z = t.z + Math.sin((k / 12) * Math.PI * 2) * r;
        if (clear(x, z)) return { x, z };
      }
    }
    // 狭い島などで条件を全部満たす場所が無ければ、陸地で洞窟の入口を避けることだけは守る
    for (let r = 0; r <= 240; r += 15) {
      for (let k = 0; k < 12; k++) {
        const x = t.x + Math.cos((k / 12) * Math.PI * 2) * r;
        const z = t.z + Math.sin((k / 12) * Math.PI * 2) * r;
        if (w.v8.isLand(x, z) && !onPortal(x, z)) return { x, z };
      }
    }
    return { x: t.x, z: t.z };
  }

  _build(t) {
    const w = this.game.worldManager;
    const { x: ox, z: oz } = this._site(t);
    const y = Math.max(0, w.v8.heightAt(ox, oz));
    const root = new THREE.Group();
    root.name = `v9-town-${t.id}`;
    root.position.set(ox, y, oz);
    w.rootGroup.add(root);
    let n = 0;
    const blocks = (boxes, parent = root) => {
      const m = voxelMesh(`v9${t.id}${n++}`, boxes, 1);
      parent.add(m);
      return m;
    };
    const sign = (text, sw, sh, bg, x, sy, z, parent = root) => {
      const cv = document.createElement('canvas');
      cv.width = 512;
      cv.height = Math.max(64, Math.round((512 * sh) / sw));
      const c = cv.getContext('2d');
      c.fillStyle = bg;
      c.fillRect(0, 0, cv.width, cv.height);
      c.fillStyle = '#fff';
      c.font = `bold ${Math.min(cv.height * 0.7, (cv.width * 0.9) / text.length)}px sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(text, cv.width / 2, cv.height / 2);
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), new THREE.MeshBasicMaterial({ map: tex }));
      m.position.set(x, sy, z);
      parent.add(m);
    };
    const hex = `#${t.accent.toString(16).padStart(6, '0')}`;

    const ground = [[0, -0.19, 2, 66, 0.22, 9, 0x4a4e57, 2], [0, -0.12, -4, 66, 0.2, 3, 0xb7b2a6, 1.5], [0, -0.12, 8, 66, 0.2, 3, 0xb7b2a6, 1.5]];
    for (let x = -30; x <= 30; x += 6) ground.push([x, 0.035, 2, 2.6, 0.02, 0.25, 0xf1f5f9, 1]);
    for (let z = -2; z <= 6; z += 1.6) ground.push([0, 0.04, z, 4.4, 0.02, 0.8, 0xf8fafc, 1]);
    blocks(ground);

    // 入れる店2軒(正面が開いていて、中にいる間は屋根を外す)
    const walls = [];
    const rooms = [];
    [[-22, t.shops[0]], [-6, t.shops[1]]].forEach(([x, name], i) => {
      const z0 = -14.5;
      const z1 = -6;
      const wall = i ? 0xd9c6a5 : 0xe8edf0;
      blocks([[x, -0.02, -10.25, 13, 0.08, 8.5, 0x8a7a66, 1], [x, 0, z0 + 0.2, 13, 6.5, 0.4, wall, 1], [x - 6.3, 0, -10.25, 0.4, 6.5, 8.5, wall, 1], [x + 6.3, 0, -10.25, 0.4, 6.5, 8.5, wall, 1]]);
      const goods = [[x - 1.5, 0, z0 + 3, 7, 1.6, 0.7, 0x6b3f24, 0.6], [x - 1.5, 1.6, z0 + 3, 7.4, 0.2, 1.1, 0xc08552, 0.6], [x + 4.6, 0, z0 + 1.4, 1.6, 3, 1.2, 0x6b7280, 0.5]];
      for (let k = 0; k < 6; k++) goods.push([x - 4.2 + k * 1.2, 1.8, z0 + 3, 0.6, 0.45 + (k % 3) * 0.2, 0.6, [t.accent, 0xfde68a, 0xf1f5f9][k % 3], 0.3], [x - 4 + k * 1.3, 0, z0 + 4.6, 0.35, 1, 0.35, 0x4b5563, 0.35]);
      const inner = blocks(goods);
      const shell = new THREE.Group();
      root.add(shell);
      blocks([[x, 6.5, -10.25, 13.8, 0.6, 9.3, t.accent, 1], [x, 4.6, z1 - 0.2, 13, 1.9, 0.4, wall, 1], [x - 5.6, 0, z1 - 0.2, 1.8, 4.6, 0.4, wall, 1], [x + 5.6, 0, z1 - 0.2, 1.8, 4.6, 0.4, wall, 1], [x, 4.3, z1 + 0.5, 13, 0.3, 1.4, t.accent, 0.7]], shell);
      sign(name, 9, 1.4, hex, x, 5.55, z1 + 0.05, shell);
      const ax = ox + x;
      walls.push({ x0: ax - 6.5, x1: ax + 6.5, z0: oz + z0, z1: oz + z0 + 0.4 }, { x0: ax - 6.5, x1: ax - 6.1, z0: oz + z0, z1: oz + z1 }, { x0: ax + 6.1, x1: ax + 6.5, z0: oz + z0, z1: oz + z1 });
      rooms.push({ name, x0: ax - 6.5, x1: ax + 6.5, z0: oz + z0, z1: oz + z1, shell, inner });
    });

    // 閉じた家(大きくなれば壊せる)
    const solid = (lx, lz, bw, bd, bh, label, boxes) => {
      const g = new THREE.Group();
      g.position.set(lx, 0, lz);
      root.add(g);
      blocks(boxes, g);
      // 破壊判定はワールド座標。見た目は町の原点からの相対
      const item = w.registerDestructibleBuilding(g, ox + lx, oz + lz, bw, bd, bh + y, `${t.name}の${label}`, 90);
      item.initialPosX = lx;
      item.initialPosZ = lz;
      item.v9Town = t.id;
    };
    [[9, 0x9c6b52], [19, 0xc9b79c], [29, 0x7f95a8]].forEach(([x, color], i) => {
      const h = 6 + (i % 2) * 3;
      const boxes = [[0, 0, 0, 8, h, 7, color, 1], [0, h, 0, 9, 0.7, 8, 0x3f4752, 1], [0, 0, 3.55, 1.6, 2.6, 0.12, 0x4a3320, 0.4]];
      for (let f = 0; f < Math.floor(h / 3); f++) for (const wx of [-2.6, 2.6]) boxes.push([wx, 1.4 + f * 3, 3.55, 1.5, 1.3, 0.12, 0xffe7b0, 0.4]);
      solid(x, -10.5, 8, 7, h, ['民家', 'アパート', '事務所'][i], boxes);
    });

    decorateTown(t, blocks, solid, root);
    // 舗装の上には草と小石を撒かない
    w.v8.pave(ox + TOWN_AREA.x0, ox + TOWN_AREA.x1, oz + TOWN_AREA.z0, oz + TOWN_AREA.z1);

    // 町ごとの目印
    const P = {
      clock: [[0, 0, 0, 3, 10, 3, 0xf1f5f9, 1], [0, 10, 0, 3.6, 3, 3.6, 0xb4322a, 0.8], [0, 10.8, 1.85, 1.8, 1.8, 0.1, 0xfafafa, 0.3]],
      tree: [[0, 0, 0, 1.4, 6, 1.4, 0x6b4a2e, 0.7], [0, 5, 0, 8, 4, 8, 0x3f7d3a, 1.3], [0, 9, 0, 5, 3, 5, 0x52964a, 1.3]],
      rice: [[0, 0, 0, 12, 0.3, 8, 0x8a7a3a, 1], ...Array.from({ length: 24 }, (_, i) => [-5 + (i % 6) * 2, 0.3, -3 + Math.floor(i / 6) * 2, 0.5, 1.4, 0.5, 0xd4b23f, 0.35])],
      ship: [[0, 0, 0, 14, 2.4, 5, 0x1f2937, 1.2], [1, 2.4, 0, 7, 2.6, 4, 0xf1f5f9, 1], [3, 5, 0, 1.6, 3, 1.6, 0xdc2626, 0.8]],
      shachi: [[0, 0, 0, 5, 6, 5, 0xf5f0e6, 1], [0, 6, 0, 7, 1, 7, 0x3f6f5a, 1], [-1.5, 7, 0, 1, 2, 1, 0xd4af37, 0.5], [1.5, 7, 0, 1, 2, 1, 0xd4af37, 0.5]],
      torii: [[-3, 0, 0, 1, 7, 1, 0xc2410c, 0.7], [3, 0, 0, 1, 7, 1, 0xc2410c, 0.7], [0, 6.2, 0, 9, 1, 1.2, 0xc2410c, 0.7], [0, 4.8, 0, 7, 0.6, 0.8, 0xc2410c, 0.6]],
      tower: [[0, 0, 0, 3, 14, 3, 0x9ca3af, 1], [0, 14, 0, 6, 3, 6, 0xdc2626, 1], [0, 17, 0, 1, 4, 1, 0xfacc15, 0.6]],
      bath: [[0, 0, 0, 10, 4, 6, 0xd6c3a0, 1], [0, 4, 0, 12, 1, 8, 0x3f4752, 1], [3, 5, 0, 1.6, 6, 1.6, 0xa8603f, 0.8]],
      stall: [[0, 0, 0, 7, 1.8, 2.4, 0x8a5a3a, 0.6], [-3.3, 1.8, 0, 0.3, 2.6, 0.3, 0x4b3f33, 0.4], [3.3, 1.8, 0, 0.3, 2.6, 0.3, 0x4b3f33, 0.4], [0, 4.4, 0, 8, 0.4, 3.4, 0xb4322a, 0.6]],
      stone: [[0, 0, 0, 12, 2, 6, 0x6b6f76, 1], [0, 2, 0, 9, 2, 5, 0x7b7f86, 1], [0, 4, 0, 6, 3, 4, 0x1f2430, 1], [0, 7, 0, 7.5, 0.8, 5, 0x3f4752, 1]],
      shisa: [[-3, 0, 0, 2, 2, 2, 0xc2410c, 0.5], [-3, 2, 0.3, 1.6, 1.6, 1.6, 0xd97706, 0.4], [3, 0, 0, 2, 2, 2, 0xc2410c, 0.5], [3, 2, 0.3, 1.6, 1.6, 1.6, 0xd97706, 0.4]]
    };
    const prop = new THREE.Group();
    prop.position.set(14, 0, 16);
    root.add(prop);
    blocks(P[t.prop], prop);
    sign(t.name, 11, 1.8, hex, -18, 4.6, 12);
    blocks([[-23, 0, 11.9, 0.4, 4, 0.4, 0x6b5a48], [-13, 0, 11.9, 0.4, 4, 0.4, 0x6b5a48], [-9, 0, -5, 1.8, 3.8, 1.1, 0x1d4ed8, 0.45], [-9, 1.9, -4.4, 1.5, 1.5, 0.08, 0xe2f0fb, 0.3], [6, 0.9, 11, 4, 0.25, 1.2, 0x8a5a3a, 0.4], [4.3, 0, 11, 0.25, 0.9, 1.1, 0x374151, 0.3], [7.7, 0, 11, 0.25, 0.9, 1.1, 0x374151, 0.3], [-31, 0, 10, 0.5, 11, 0.5, 0x6b5a48], [31, 0, 10, 0.5, 11, 0.5, 0x6b5a48], [0, 10.4, 10, 62, 0.06, 0.06, 0x111111, 8]]);
    t.built = { x: ox, z: oz, y, root, walls, rooms, persons: null, cars: null };
  }

  _populate(t) {
    const b = t.built;
    const pm = this.game.preyManager;
    b.persons = [];
    const base = 1000 + TOWNS.findIndex((x) => x.id === t.id) * 31;
    const people = Array.from({ length: 8 }, (_, i) => uniquePersona((s) => makePersona(t.name, t.jobs, s), base + i, this.names, this.v9.director.memory));
    for (let i = 0; i < 8; i += 2) bond(people[i], people[i + 1]);
    people.forEach((p, i) => {
      p.dead = false;
      const mesh = buildVoxelHuman({ seed: p.seed, color: [t.accent, 0x2b3245, 0x3f6f5a, 0x9f4f5f, 0xd97706, 0x6d5bd0][i % 6], body: p.age > 66 ? 'elder' : ['slim', 'normal', 'stout', 'tall'][p.seed % 4], tired: i % 4 === 0 });
      b.root.parent.add(mesh);
      const north = i % 2 === 0;
      const x = b.x - 27 + i * 7.6;
      const z = b.z + (north ? -4 : 8) + ((i % 3) - 1) * 0.5;
      const ent = this._person(pm, mesh, p, x, z, PERSON);
      Object.assign(ent.life, { townRef: t, walkZ: z, goal: x, wait: (i % 5) * 1.2, phase: i });
      ent.homeY = b.y;
      ent.position.y = b.y;
      b.persons.push(ent);
    });
    this.game.worldManager.traffic.addStreet(`town-${t.id}`, b.x, b.z + 2, b.y);
    b.cars = [['sedan', t.accent, 1, -28], ['kei', 0xf1f5f9, -1, 12], ['van', 0xe5e7eb, 1, 8]].map(([type, color, dir, dx]) => {
      const mesh = buildVoxelCar(type, color);
      b.root.parent.add(mesh);
      mesh.scale.setScalar(CAR);
      mesh.position.set(b.x + dx, b.y + 0.04, b.z + (dir > 0 ? -0.3 : 4.3));
      mesh.rotation.y = (dir * Math.PI) / 2;
      const ent = this._car(pm, mesh, { sedan: '乗用車', kei: '軽トラ', van: '配送バン' }[type], CAR);
      Object.assign(ent.life, { townRef: t, dir, speed: 6 });
      ent.homeY = ent.position.y = b.y + 0.04;
      return ent;
    });
  }

  /** V10: 避難してきた人。名前も人生も別の、新しい人たち */
  addEvacuees(t, count) {
    const b = t.built;
    const pm = this.game.preyManager;
    for (let i = 0; i < count; i++) {
      const p = uniquePersona((s) => makePersona(t.name, ['避難してきた会社員', '避難してきた学生', '避難してきた店主'], s), (this.walkIn = (this.walkIn || 5000) + 1), this.names, this.v9.director.memory);
      const mesh = buildVoxelHuman({ seed: p.seed, item: 'bag', tired: true });
      b.root.parent.add(mesh);
      const x = b.x - 24 + i * 9;
      const z = b.z + 7;
      const ent = this._person(pm, mesh, p, x, z, PERSON);
      Object.assign(ent.life, { townRef: t, walkZ: z, goal: x, wait: i, phase: i });
      ent.v10Stay = true;
      ent.homeY = ent.position.y = b.y;
      b.persons.push(ent);
    }
  }

  /** 日課: 時刻ごとの行き先(町の原点からのx)と、していること */
  _routine(ent, hour) {
    const L = ent.life;
    const i = L.phase;
    const t = L.townRef;
    const home = 9 + (i % 3) * 10;
    const shop = i % 2 ? -22 : -6;
    if (hour >= 23 || hour < 5.5) return i % 4 === 0 ? { x: -9, doing: '夜勤の合間に自販機の前にいる' } : { x: home, doing: '家で眠っている', inside: true };
    if (hour < 8) return { x: -28 + i * 3, doing: `${L.p.job}の仕事へ向かう` };
    if (hour < 12) return i % 2 ? { x: shop, doing: `${t.shops[i % 4 > 1 ? 1 : 0]}で仕込みと接客` } : { x: -30 + i * 8, doing: `${L.p.job}として外を回っている` };
    if (hour < 13.5) return { x: shop, doing: `${shop < -10 ? t.shops[0] : t.shops[1]}で昼食` };
    if (hour < 17) return { x: -24 + i * 7, doing: `${L.p.job}の午後の仕事` };
    if (hour < 20) return { x: i % 3 === 0 ? 6 : shop, doing: i % 3 === 0 ? 'ベンチで一息ついている' : '夕飯の買い物' };
    return { x: home, doing: '家路についている' };
  }

  _walk(ent, tx, tz, speed, dt) {
    const dx = tx - ent.position.x;
    const dz = tz - ent.position.z;
    const d = Math.hypot(dx, dz);
    const m = ent.mesh;
    const moving = d > 0.4;
    if (moving) {
      const step = Math.min(d, speed * dt);
      ent.position.x += (dx / d) * step;
      ent.position.z += (dz / d) * step;
      ent.yaw = Math.atan2(dx, dz);
    }
    m.rotation.set(0, ent.yaw, 0);
    const limbs = m.limbs || m.children[0]?.limbs;
    if (limbs) {
      const swing = moving ? Math.sin(this.time * speed * 2 + (ent.life.phase || 0)) * 0.55 : 0;
      limbs.legs[0].rotation.x = swing;
      limbs.legs[1].rotation.x = -swing;
      limbs.arms[0].rotation.x = -swing * 0.8;
      limbs.arms[1].rotation.x = swing * 0.8;
    }
    return moving;
  }

  _busy(ent) {
    const p = this.game.player;
    return ent.huntState === 'dead' || ent.inCombatWithPlayer || ent.isBeingFedOn || ent.stunnedTimer > 0 || ent.trappedTimer > 0 || ent.isWitnessCalling || p.draggingEntity === ent || p.feedingTarget === ent || ((ent.huntState === 'fleeing' || ent.huntState === 'cornered') && this.game.preyManager.canPlayerEat(p, ent));
  }

  _updateHumans(dt) {
    const g = this.game;
    const player = g.player;
    const tier = player.isUnderground ? 0 : tierOf(player.bodyLength);
    const sight = Math.min(70, 12 + player.worldScale * 3.2);
    const emergency = this.v9.crisis.emergency;
    this.near = [];
    for (const ent of g.preyManager.entities) {
      if (ent.subType !== 'human') continue;
      if (!ent.alive) {
        if (ent.life?.p && !ent.life.p.dead) {
          ent.life.p.dead = true;
          ent.respawnTimer = 1e9;
        }
        continue;
      }
      const d = Math.hypot(ent.position.x - player.position.x, ent.position.z - player.position.z);
      if (d > 140 || ent.v10Leaving || ent.v10Roof) continue;
      // 町の外にいる人(観光客など)にも、初めて近づいた時に人生を持たせる
      ent.life ||= { p: uniquePersona((s) => makePersona((g.worldManager.isGeo ? g.worldManager.getJapanRegionAt(ent.position.x, ent.position.z) : getJapanRegionAt(ent.position.x, ent.position.z)).shortName || 'この町', PASSERBY_JOBS, s), (this.walkIn = (this.walkIn || 5000) + 1), this.names, this.v9.director.memory), driven: false, hidden: false, active: false, react: null, tier: 0, until: 0, phase: 0 };
      const L = ent.life;
      const busy = this._busy(ent);
      if (tier > 0 && d < sight && !L.hidden && !player.isUnderground && (tier > L.tier || this.time > L.until)) {
        L.tier = tier;
        L.react = tier === 1 ? (L.p.bugLover ? 'follow' : 'look') : tier === 2 && L.p.bugLover && !emergency ? 'watch' : 'flee';
        L.until = this.time + (L.react === 'follow' ? 14 : 9);
        if (d < sight * 0.8 && this.time > (this.shoutAt || 0)) {
          this.shoutAt = this.time + 2.2;
          const set = REACT[tier];
          const list = L.p.bugLover ? set.fan : set.other;
          this.v9.voice.push(L.p.name, list[Math.floor(Math.random() * list.length)], 2);
          this.v9.voice.meet(L.p);
          if (L.react === 'flee') this.v9.audio.shout('flee', ent.position);
          if (tier > this.tierShown && !busy) this._reactionClip(ent, tier);
        }
      } else if (L.react && (this.time > L.until || tier === 0 || d > sight * 1.4)) {
        L.react = null;
        L.tier = 0;
      }
      // 緊急事態中は見えていなくても避難する
      const act = L.react || (emergency && d < 90 ? 'flee' : null);
      L.active = !busy && (L.driven || Boolean(act));
      if (!busy && !L.hidden) this.near.push({ ent, d });
      const c = L.citizen;
      if (c) {
        L.hidden = !c.mesh.visible && !act;
        if (!act) continue;
        c.x = ent.position.x;
        c.z = ent.position.z;
      }
      if (!L.active) continue;
      const dx = player.position.x - ent.position.x;
      const dz = player.position.z - ent.position.z;
      if (act) {
        L.hidden = false;
        ent.mesh.visible = d <= 130;
        const speed = 2.4 * (act === 'flee' ? 3.2 : 1.8);
        if (act === 'flee') {
          this._walk(ent, ent.position.x - (dx / (d || 1)) * 6, ent.position.z - (dz / (d || 1)) * 6, emergency ? speed * 1.15 : speed, dt);
          const arms = (ent.mesh.limbs || ent.mesh.children[0]?.limbs)?.arms;
          if (arms) arms.forEach((a) => (a.rotation.x = -2.6 + Math.sin(this.time * 12) * 0.25));
        } else {
          const keep = player.worldScale + (act === 'watch' ? 14 : 3.5);
          if (act !== 'look' && d > keep) this._walk(ent, player.position.x, player.position.z, speed, dt);
          else {
            ent.yaw = Math.atan2(dx, dz);
            this._walk(ent, ent.position.x, ent.position.z, 0, dt);
          }
        }
        ent.position.y = L.townRef ? L.townRef.built.y : g.worldManager.isGeo ? g.worldManager.height(ent.position.x, ent.position.z) : Math.max(0, g.worldManager.v8.heightAt(ent.position.x, ent.position.z));
      } else if (L.townRef) {
        const b = L.townRef.built;
        const r = this._routine(ent, g.gameHour);
        L.p.doing = r.doing;
        const tx = b.x + r.x;
        L.wait -= dt;
        const arrived = Math.abs(ent.position.x - tx) < 0.8;
        if (arrived && r.inside) L.hidden = true;
        else {
          L.hidden = false;
          // 着いたら少し立ち止まり、また近くを歩く
          if (arrived && L.wait <= 0) {
            L.wait = 4 + (L.phase % 4) * 2;
            L.offset = ((L.offset || 0) + 2.7) % 8;
          }
          this._walk(ent, tx + (L.offset || 0) - 4 * Boolean(L.offset), L.walkZ, L.p.age > 66 ? 1.5 : 2.8, dt);
        }
        ent.position.y = b.y;
      }
    }
    this.near.sort((a, b) => a.d - b.d);
  }

  _updateCars() {
    const traffic = this.game.worldManager.traffic;
    const p = this.game.player;
    for (const t of this.towns) {
      for (const ent of t.built?.cars || []) {
        const L = ent.life;
        L.active = ent.alive && ent.vehicleState !== 'collapsed';
        if (L.v) continue;
        L.v = traffic.addVehicle(ent.mesh, {
          ent,
          roadId: `town-${t.id}`,
          dir: L.dir,
          max: 6,
          frozen: () => !ent.alive || ent.vehicleState === 'collapsed' || Boolean(ent.restraintType),
          gone: () => !ent.alive,
          // 緊急事態と、足元に小さな主人公がいる時は止まる
          stopFor: () => this.v9.crisis.emergency || (p.worldScale < 1.6 && Math.hypot(p.position.x - ent.position.x, p.position.z - ent.position.z) < 6)
        });
      }
    }
  }

  _updateTalk() {
    const player = this.game.player;
    // 地下では地上の会話は聞こえない
    if (player.isUnderground !== this.wasUnder) {
      if (player.isUnderground) this.v9.voice.hush();
      this.wasUnder = player.isUnderground;
    }
    if (player.isUnderground) {
      this.talk = null;
      return;
    }
    const hear = 16 + player.worldScale * 3;
    if (this.talk) {
      if (this.time < this.talk.at) return;
      const [who, text] = this.talk.lines.shift();
      const still = this.near.some((n) => n.ent.life.p === who && n.d < hear * 1.5);
      if (still) this.v9.voice.push(who.name, text);
      this.talk.at = this.time + 3;
      if (!still || !this.talk.lines.length) this.talk = null;
      return;
    }
    if (this.time < this.talkAt) return;
    this.talkAt = this.time + 9;
    const a = this.near.find((n) => n.d < hear && !n.ent.life.react);
    if (!a) return;
    const pa = a.ent.life.p;
    const other = this.near.find((n) => n !== a && !n.ent.life.react && Math.hypot(n.ent.position.x - a.ent.position.x, n.ent.position.z - a.ent.position.z) < 24);
    const pb = other?.ent.life.p;
    this.v9.voice.meet(pa);
    const level = this.v9.crisis.level;
    const town = a.ent.life.townRef;
    this.seed = (this.seed || 0) + 1;
    let lines;
    if (!pb) {
      lines = [[pa, town ? pick(town.lines, this.seed) : pa.friend?.dead ? `${pa.friend.name}、最近見ないな……。` : `……${pa.past}。`]];
    } else {
      this.v9.voice.meet(pb);
      const script = level > 0 ? pick(NEWS_TALKS[Math.min(level, 6)], this.seed) : town && this.seed % 3 === 0 ? [pick(town.lines, this.seed), 'ほんと、それ。'] : pick(TALKS, pa.seed + this.seed);
      lines = script.map((s, i) => [i % 2 ? pb : pa, fill(s, pa, pb)]);
    }
    this.talk = { lines, at: this.time };
  }

  _reactionClip(ent, tier) {
    this.tierShown = tier;
    const p = ent.life.p;
    const pos = ent.position;
    const g = this.game;
    const head = ['', 'はじめて「気づかれた」', '人が、逃げた', '町が、壊れた日'][tier];
    const { around, h } = frameOf(ent);
    const yaw = Math.atan2(g.player.position.x - pos.x, g.player.position.z - pos.z);
    // 2カット目は人の肩越しに虫を撮る(人と虫が必ず同じ画面に入る)
    const me = g.player.position;
    const mid = pos.clone().lerp(me, 0.5);
    const reach = Math.hypot(pos.x - me.x, pos.z - me.z) / 2 + h * 1.8 + g.player.worldScale * 2;
    const behind = yaw + Math.PI + 0.3;
    this.v9.cine.play({
      id: `react${tier}`, style: 'area', tag: '人間の反応',
      shots: [
        { dur: 2.2, cam: orbit(around, [h * 3, 1, yaw], [h * 1.9, 0.6, yaw + 0.25], 42), head: p.name, cap: REACT[tier][p.bugLover ? 'fan' : 'other'][0] },
        { dur: 2.6, cam: orbit(mid, [reach, h * 1.1, behind], [reach * 1.35, h * 1.8, behind + 0.25], 50), head, cap: '人々の目が、こちらに集まっていく。', narrate: '人々の目が、こちらに集まっていく。' }
      ]
    });
  }

  /* ── エリアPV ── */
  _markSeen(id) {
    if (this.seen[id]) return false;
    this.seen[id] = 1;
    try {
      localStorage.setItem(SEEN_KEY, JSON.stringify(this.seen));
    } catch {
      /* 今回のプレイ中だけ記憶 */
    }
    return true;
  }

  areaClip(id, name, center, residents = [], line = '') {
    const c = { x: center.x, y: center.y || 0, z: center.z };
    const shots = [
      { dur: 3, cam: orbit(c, [90, 62, 0.3], [62, 34, 0.9], 52), head: name, cap: line || '新しい土地に入った。', narrate: line ? undefined : '新しい土地に入った。' },
      { dur: 2.6, cam: orbit(c, [44, 14, -0.5], [22, 7, 0.2], 48), head: name, cap: 'ここにも、暮らしがある。', narrate: 'ここにも、暮らしがある。' }
    ];
    for (const ent of residents.slice(0, 2)) {
      const p = ent.life.p;
      shots.push({ dur: 2.4, cam: orbit(frameOf(ent).around, [frameOf(ent).h * 2.4, 1, -0.3], [frameOf(ent).h * 1.8, 0.6, 0.3], 40), head: `${p.name}（${p.age}）`, cap: p.story, narrate: p.story, enter: () => (ent.mesh.visible = true) });
    }
    this.v9.cine.play({ id: `area-${id}`, style: 'area', tag: '新しい土地', shots });
  }

  _updateAreas() {
    const g = this.game;
    const pos = g.player.position;
    for (const t of this.towns) {
      const d = Math.hypot(pos.x - (t.built?.x ?? t.x), pos.z - (t.built?.z ?? t.z));
      if (d < 260) {
        if (!t.built) this._build(t);
        if (!t.built.persons) this._populate(t);
      }
      if (t.built) t.built.root.visible = d < 300;
      if (t.built && d < 55 && this._markSeen(t.id)) {
        this.areaClip(t.id, t.name, t.built, t.built.persons.filter((e) => e.alive), t.lines[0]);
        this.areaAt = this.time + 60;
      }
    }
    const underground = g.player.isUnderground;
    if (underground && this._markSeen('underground')) {
      this.v9.cine.play({
        id: 'area-underground', style: 'area', tag: '新しい土地',
        shots: [
          { dur: 3, cam: (u) => ({ pos: [pos.x + 4 - u * 8, pos.y + 4.4, pos.z + 9 - u * 3], look: [pos.x, pos.y + 1, pos.z], fov: 68 }), head: '地下の世界', cap: '光の届かない場所にも、道がある。', narrate: '光の届かない場所にも、道がある。' },
          { dur: 2.6, cam: (u) => ({ pos: [pos.x + Math.sin(u * 2) * 5, pos.y + 1.4, pos.z + Math.cos(u * 2) * 5], look: [pos.x, pos.y + 2, pos.z], fov: 60 }), head: '地下の世界', cap: '水の音。胞子の光。人はここを知らない。', narrate: '水の音。胞子の光。人はここを知らない。' }
        ]
      });
    }
    if (this.time < this.areaAt || underground) return;
    const zone = g.worldManager.getCurrentZone(pos);
    if (!zone?.id || zone.id === this.zoneId) return;
    const first = this.zoneId === null;
    this.zoneId = zone.id;
    if (first || zone.id.startsWith('micro_') || !this._markSeen(`z-${zone.id}`)) return;
    this.areaAt = this.time + 60;
    this.areaClip(zone.id, zone.name, { x: pos.x, y: g.worldManager.isGeo ? g.worldManager.height(pos.x, pos.z) : 0, z: pos.z }, (this.near || []).filter((n) => n.d < 40).map((n) => n.ent), zone.description || '');
  }

  /* ── 町の壁と屋内 ── */
  _collide() {
    const p = this.game.player;
    const pos = p.position;
    const radius = Math.min(1.4, p.worldScale * 0.45);
    for (const t of this.towns) {
      const b = t.built;
      if (!b?.root.visible) continue;
      for (const w of b.walls) {
        if (p.worldScale >= 5 || pos.y > b.y + 6.5 || pos.x <= w.x0 - radius || pos.x >= w.x1 + radius || pos.z <= w.z0 - radius || pos.z >= w.z1 + radius) continue;
        const push = [pos.x - (w.x0 - radius), w.x1 + radius - pos.x, pos.z - (w.z0 - radius), w.z1 + radius - pos.z];
        const k = push.indexOf(Math.min(...push));
        if (k === 0) pos.x = w.x0 - radius;
        else if (k === 1) pos.x = w.x1 + radius;
        else if (k === 2) pos.z = w.z0 - radius;
        else pos.z = w.z1 + radius;
      }
      for (const r of b.rooms) {
        const inside = pos.x > r.x0 && pos.x < r.x1 && pos.z > r.z0 && pos.z < r.z1 && pos.y < b.y + 6 && p.worldScale < 5;
        if (inside === !r.shell.visible) continue;
        r.shell.visible = !inside;
        r.inner.material = inside ? INDOOR : DAYLIT;
        if (inside) this.v9.voice.push('', `${r.name}の中。人の暮らしの匂いがする。`, 2);
      }
    }
  }

  update(dt) {
    this.time += dt;
    if (this.time >= this.scanAt) {
      this.scanAt = this.time + 0.5;
      this._updateAreas();
    }
    this._updateHumans(dt);
    this._updateCars(dt);
    this._collide();
    this._updateTalk();
  }
}
