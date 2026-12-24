// V7: ワールドの作り込み。壁の足場・配管・看板・屋上、区画ごとの店並みと小物、北の大森林、歩いて見つける発見。
import * as THREE from 'three';
import { NAMED_DISTRICT_BOSSES, MEAL_GROWTH_STEP, gpForGrowth } from './constants.js';
import { DISTRICT_CHARACTERS, getDistrictAt } from './v7zones.js';

export const FOREST_BOUNDS = { minX: -300, maxX: 260, minZ: -398, maxZ: -176 };

// 同じ seed なら毎回同じ配置
function rng(seed) {
  let s = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.82, ...extra });
const GEO = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 10),
  cone: new THREE.ConeGeometry(1, 1, 10),
  ball: new THREE.SphereGeometry(1, 12, 9),
  rock: new THREE.DodecahedronGeometry(1, 0),
  ring: new THREE.TorusGeometry(1, 0.06, 6, 28),
  plane: new THREE.PlaneGeometry(1, 1),
  log: new THREE.CylinderGeometry(0.5, 0.5, 1, 10).rotateZ(Math.PI / 2) // 横倒しの丸太（x方向が長さ）
};
const MAT = {
  ledge: std(0xcfc9bb, { emissive: 0x5a564d, emissiveIntensity: 0.55 }),
  frame: std(0x8b8f94, { roughness: 0.6, metalness: 0.2, emissive: 0x2c2f33, emissiveIntensity: 0.6 }),
  glass: std(0x8fb4d4, { roughness: 0.18, metalness: 0.15, emissive: 0x3d5f80, emissiveIntensity: 0.55 }),
  pipe: std(0xaab7bc, { roughness: 0.38, metalness: 0.45, emissive: 0x3a4246, emissiveIntensity: 0.6 }),
  ac: std(0xd7d9d6),
  tank: std(0x9a7b5c),
  moss: std(0x55803a, { roughness: 0.95 }),
  wood: std(0x6b4a2e, { roughness: 0.95 }),
  bark: std(0x8a6440, { roughness: 0.96, emissive: 0x3a2918, emissiveIntensity: 0.6 }),
  stone: std(0x8a8d86, { roughness: 0.95 }),
  red: std(0xb4322a),
  lantern: std(0xe2482f, { emissive: 0xd9481f, emissiveIntensity: 0.55 }),
  amber: std(0xf0a52a, { emissive: 0xc97a08, emissiveIntensity: 0.6, roughness: 0.25 }),
  glowCap: std(0x7ee0c0, { emissive: 0x2fbf98, emissiveIntensity: 0.9 }),
  crumb: std(0xe2b66b),
  soil: std(0x7a5636, { roughness: 1 }),
  leaf: std(0x3f7d34, { roughness: 0.9, side: THREE.DoubleSide }),
  metal: std(0x5d6670, { metalness: 0.6, roughness: 0.45 }),
  beacon: new THREE.MeshBasicMaterial({ color: 0xffe9a3, transparent: true, opacity: 0.75, depthWrite: false })
};

function mesh(geo, mat, x, y, z, sx, sy, sz, parent) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  if (parent) parent.add(m);
  return m;
}

function instanced(geo, mat, list, parent) {
  if (!list.length) return null;
  const inst = new THREE.InstancedMesh(geo, mat, list.length);
  const d = new THREE.Object3D();
  list.forEach((t, i) => {
    d.position.set(t[0], t[1], t[2]);
    d.scale.set(t[3], t[4], t[5]);
    d.rotation.set(0, t[6] || 0, 0);
    d.updateMatrix();
    inst.setMatrixAt(i, d.matrix);
  });
  inst.instanceMatrix.needsUpdate = true;
  inst.computeBoundingSphere();
  parent.add(inst);
  return inst;
}

const signCache = new Map();
function signMaterial(text, bg, fg) {
  const key = `${text}|${bg}`;
  if (signCache.has(key)) return signCache.get(key);
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 512;
  const c = cv.getContext('2d');
  c.fillStyle = bg;
  c.fillRect(0, 0, 128, 512);
  c.strokeStyle = fg;
  c.lineWidth = 6;
  c.strokeRect(10, 10, 108, 492);
  c.fillStyle = fg;
  c.font = 'bold 76px sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const chars = [...text].slice(0, 5);
  chars.forEach((ch, i) => c.fillText(ch, 64, 256 + (i - (chars.length - 1) / 2) * 88));
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex });
  signCache.set(key, mat);
  return mat;
}

const SIGN_STYLES = {
  akihabara: [['電子部品', '#14123a', '#5ef2ff'], ['まんが館', '#3a0f2f', '#ff8ad4']],
  marunouchi: [['丸の内', '#e8e4d8', '#2b2f36'], ['銀行本店', '#1d3a2f', '#e9dfb8']],
  asakusa: [['雷おこし', '#8c1d18', '#fff0c8'], ['天ぷら', '#f3e6c4', '#5a2a14']],
  roppongi: [['夜景酒場', '#111018', '#ffcf6a'], ['画廊', '#f0efe9', '#1a1a1a']],
  shinjuku: [['深夜食堂', '#2a0d0d', '#ffd23f'], ['歌声喫茶', '#0d1f2a', '#7dffb0']],
  other: [['蕎麦処', '#1f2d24', '#f2ead3'], ['自転車', '#f2b63d', '#222222'], ['花屋', '#f6dfe6', '#7a1f45']]
};

const SHOP_COLORS = {
  akihabara: [0x6d7a96, 0x8e6f9e, 0x4f6f85],
  marunouchi: [0x9a8a78, 0xb3a58e, 0x7e8790],
  asakusa: [0xa8603f, 0xc9a36b, 0x7b4a34],
  roppongi: [0x4a4f5e, 0x70606e, 0x3d5560],
  shinjuku: [0x76808c, 0x8a6a62, 0x5b6673],
  other: [0xa9a08f, 0x8d9b8a, 0xa88a74]
};

/** 壁の足場（窓台・帯）、窓、配管、室外機、看板、屋上の設備を1棟分まとめて作る */
function buildFacade(world, b) {
  const g = new THREE.Group();
  const hw = b.width * 0.5;
  const hd = b.depth * 0.5;
  const r = rng(b.x * 31 + b.z * 17 + 911);
  const floorH = Math.max(3.2, b.height / 14);
  const floors = Math.max(1, Math.floor(b.height / floorH));
  const faces = [
    { nx: 0, nz: 1, half: hw, off: hd, rot: 0 },
    { nx: 0, nz: -1, half: hw, off: hd, rot: Math.PI },
    { nx: 1, nz: 0, half: hd, off: hw, rot: Math.PI / 2 },
    { nx: -1, nz: 0, half: hd, off: hw, rot: -Math.PI / 2 }
  ];
  const ledges = [];
  const frames = [];
  const glass = [];
  const acs = [];
  const pt = (f, along, out, y) => [
    b.x + f.nx * (f.off + out) + f.nz * along,
    y,
    b.z + f.nz * (f.off + out) - f.nx * along
  ];
  for (const f of faces) {
    const cols = Math.max(2, Math.floor((f.half * 2) / 3.6));
    const colW = (f.half * 2) / cols;
    for (let i = 1; i <= floors; i++) {
      const y = i * floorH;
      if (y > b.height - 0.3) break;
      ledges.push([...pt(f, 0, 0.3, y), f.half * 2 + 0.5, 0.22, 0.65, f.rot]);
    }
    for (let i = 0; i < floors; i++) {
      for (let c = 0; c < cols; c++) {
        const along = -f.half + colW * (c + 0.5);
        const y = i * floorH + floorH * 0.55;
        frames.push([...pt(f, along, 0.05, y), colW * 0.66, floorH * 0.62, 0.12, f.rot]);
        glass.push([...pt(f, along, 0.13, y), colW * 0.56, floorH * 0.52, 0.06, f.rot]);
        if (r() < 0.14) acs.push([...pt(f, along, 0.55, i * floorH + 0.5), 1.1, 0.75, 0.75, f.rot]);
      }
    }
  }
  instanced(GEO.box, MAT.ledge, ledges, g);
  instanced(GEO.box, MAT.frame, frames, g);
  instanced(GEO.box, MAT.glass, glass, g);
  instanced(GEO.box, MAT.ac, acs, g);

  // 配管（南面の端）。ここに沿うと速く登れる
  const pipeX = b.x + hw - 1.4;
  const pipeZ = b.z + hd + 0.35;
  b.v7pipe = { x: pipeX, z: pipeZ };
  mesh(GEO.cyl, MAT.pipe, pipeX, b.height * 0.5, pipeZ, 0.28, b.height, 0.28, g);
  const clamps = [];
  for (let y = 1.6; y < b.height; y += 2.4) clamps.push([pipeX, y, pipeZ, 0.9, 0.16, 0.7]);
  instanced(GEO.box, MAT.frame, clamps, g);

  // 縦看板
  const district = getDistrictAt(b.x, b.z)?.id;
  const styles = SIGN_STYLES[district] || SIGN_STYLES.other;
  const style = styles[Math.floor(r() * styles.length)];
  const signH = Math.min(9, b.height * 0.55);
  mesh(GEO.plane, signMaterial(...style), b.x - hw + 1.6, Math.max(signH * 0.5 + 1.2, b.height * 0.45), b.z + hd + 0.75, signH * 0.26, signH, 1, g);

  // 屋上：手すり・給水塔・室外機・植え込み
  const posts = [];
  for (const f of faces) {
    for (let a = -f.half; a <= f.half + 0.01; a += 2.2) posts.push([...pt(f, a, -0.35, b.height + 0.55), 0.14, 1.1, 0.14, f.rot]);
    posts.push([...pt(f, 0, -0.35, b.height + 1.1), f.half * 2, 0.1, 0.1, f.rot]);
  }
  instanced(GEO.box, MAT.metal, posts, g);
  mesh(GEO.cyl, MAT.tank, b.x - hw * 0.45, b.height + 2.1, b.z - hd * 0.4, 1.7, 2.6, 1.7, g);
  mesh(GEO.cone, MAT.metal, b.x - hw * 0.45, b.height + 3.9, b.z - hd * 0.4, 1.9, 1.0, 1.9, g);
  mesh(GEO.box, MAT.soil, b.x + hw * 0.35, b.height + 0.25, b.z - hd * 0.35, hw * 0.7, 0.5, hd * 0.45, g);
  mesh(GEO.ball, MAT.moss, b.x + hw * 0.35, b.height + 0.7, b.z - hd * 0.35, hw * 0.28, 0.55, hd * 0.18, g);
  mesh(GEO.cyl, MAT.metal, b.x + hw * 0.55, b.height + 3, b.z + hd * 0.2, 0.08, 6, 0.08, g);
  return g;
}

function overlapsBuilding(world, x, z, halfW, halfD, pad = 2) {
  return world.climbableBuildings.some(
    (b) => Math.abs(x - b.x) < b.width * 0.5 + halfW + pad && Math.abs(z - b.z) < b.depth * 0.5 + halfD + pad
  );
}

/** 区画ごとの低い店並み（登れる）と小物 */
function installStreets(world) {
  const towns = ['akihabara', 'marunouchi', 'asakusa', 'roppongi', 'shinjuku'];
  const spawnPoints = [[-18, -40], [-28, -86], [10, -96], [22, -46], [-4, -68], [-20, -48], [-16, -48]];
  for (const d of DISTRICT_CHARACTERS) {
    if (!towns.includes(d.id)) continue;
    const r = rng(d.x * 7 + d.z * 13 + 5);
    let made = 0;
    for (let tries = 0; tries < 80 && made < 7; tries++) {
      const x = d.x + (r() - 0.5) * d.r * 2;
      const z = d.z + (r() - 0.5) * d.r * 2;
      const w = 7 + r() * 5;
      const dp = 6 + r() * 4;
      const h = 6 + r() * 9;
      if (overlapsBuilding(world, x, z, w / 2, dp / 2, 3.5)) continue;
      if (spawnPoints.some(([sx, sz]) => Math.hypot(x - sx, z - sz) < 14)) continue;
      made++;
      const colors = SHOP_COLORS[d.id] || SHOP_COLORS.other;
      const body = new THREE.Mesh(GEO.box, std(colors[made % colors.length], { emissive: colors[made % colors.length], emissiveIntensity: 0.22 }));
      body.scale.set(w, h, dp);
      body.position.set(x, h / 2, z);
      const holder = new THREE.Group();
      holder.add(body);
      holder.position.set(0, 0, 0);
      const chunk = world.getChunkAt(x, z);
      if (!chunk) continue;
      world.registerDestructibleBuilding(holder, x, z, w, dp, h, `${d.name}の店`, 70, { gpReward: 500 });
      world._addChunkRecipeAt(x, z, () => chunk.nearGroup.add(holder), () => {
        const low = new THREE.Mesh(GEO.box, body.material);
        low.scale.copy(body.scale);
        low.position.copy(body.position);
        chunk.midLodGroup.add(low);
      });
    }

    // 区画の小物
    world._addChunkRecipeAt(d.x, d.z, () => {
      const chunk = world.getChunkAt(d.x, d.z);
      const g = new THREE.Group();
      const pr = rng(d.x * 3 + d.z + 77);
      const spots = [];
      for (let i = 0; i < 90 && spots.length < 34; i++) {
        const x = d.x + (pr() - 0.5) * d.r * 1.8;
        const z = d.z + (pr() - 0.5) * d.r * 1.8;
        if (!overlapsBuilding(world, x, z, 0.8, 0.8, 0.6)) spots.push([x, z, pr()]);
      }
      if (d.id === 'asakusa') {
        instanced(GEO.cyl, MAT.wood, spots.map(([x, z]) => [x, 1.3, z, 0.1, 2.6, 0.1]), g);
        instanced(GEO.ball, MAT.lantern, spots.map(([x, z]) => [x, 3.0, z, 0.55, 0.75, 0.55]), g);
      } else if (d.id === 'akihabara') {
        instanced(GEO.box, MAT.metal, spots.map(([x, z, s]) => [x, 0.4 + s * 0.3, z, 1 + s, 0.8 + s * 0.6, 0.9, s * 3]), g);
        instanced(GEO.box, MAT.glowCap, spots.map(([x, z, s]) => [x, 0.85 + s * 0.6, z, 0.6 + s * 0.5, 0.12, 0.5, s * 3]), g);
      } else if (d.id === 'marunouchi') {
        instanced(GEO.box, MAT.stone, spots.map(([x, z]) => [x, 0.35, z, 2.2, 0.7, 1.1]), g);
        instanced(GEO.ball, MAT.moss, spots.map(([x, z, s]) => [x, 1.0, z, 0.9, 0.5 + s * 0.4, 0.5]), g);
      } else if (d.id === 'roppongi') {
        instanced(GEO.cyl, MAT.metal, spots.map(([x, z]) => [x, 1.8, z, 0.09, 3.6, 0.09]), g);
        instanced(GEO.ball, MAT.amber, spots.map(([x, z]) => [x, 3.7, z, 0.3, 0.3, 0.3]), g);
      } else {
        instanced(GEO.cyl, MAT.pipe, spots.map(([x, z, s]) => [x, 0.5, z, 0.45 + s * 0.2, 1.0, 0.45 + s * 0.2]), g);
        instanced(GEO.box, MAT.tank, spots.map(([x, z, s]) => [x + 1, 0.3, z + 0.6, 0.8, 0.6, 0.8, s * 3]), g);
      }
      chunk.nearGroup.add(g);
    });
  }
}

const inForestTrail = (x, z) => Math.abs(x - (-10 + Math.sin(z * 0.035) * 55)) < 9 || Math.abs(z - (-262 + Math.sin(x * 0.02) * 22)) < 7;

/** 北の大森林：手前はイチョウと桜、中ほどは雑木林、奥は暗いクスノキ */
function installForest(world) {
  const r = rng(4242);
  const trees = [];
  const F = FOREST_BOUNDS;
  for (let z = F.minZ + 10; z < F.maxZ; z += 21) {
    for (let x = F.minX + 10; x < F.maxX; x += 21) {
      const tx = x + (r() - 0.5) * 14;
      const tz = z + (r() - 0.5) * 14;
      const roll = r();
      if (inForestTrail(tx, tz) || overlapsBuilding(world, tx, tz, 3, 3)) continue;
      if (Math.hypot(tx + 125, tz + 208) < 45) continue;
      let species = roll < 0.5 ? 'ginkgo' : 'sakura';
      if (tz < -235) species = roll < 0.65 ? 'zelkova' : 'camphor';
      if (tz < -320) species = 'camphor';
      trees.push({ x: tx, z: tz, s: (tz < -320 ? 1.5 : 1.0) + r() * 0.5, species });
    }
  }
  world._registerInstancedTreesByChunk(trees);
  for (let i = 0; i < trees.length; i += 5) {
    const t = trees[i];
    const asset = world.treeAssets[t.species] || world.treeAssets.zelkova;
    const proxy = new THREE.Mesh(asset.midCrownGeo, asset.crownMat);
    proxy.position.set(t.x, 0, t.z);
    proxy.scale.setScalar(t.s);
    world._registerSkylineProxyAt(t.x, t.z, proxy);
  }

  // 林床（落ち葉の地面）
  const floorTex = world.textures.getCC0Texture('forest_leaves', 22, 9);
  const floor = new THREE.Mesh(GEO.plane, new THREE.MeshStandardMaterial({ map: floorTex, color: 0x8da06a, roughness: 0.96 }));
  floor.rotation.x = -Math.PI / 2;
  floor.scale.set(F.maxX - F.minX, F.maxZ - F.minZ, 1);
  floor.position.set((F.minX + F.maxX) / 2, 0.03, (F.minZ + F.maxZ) / 2);
  floor.receiveShadow = true;
  world.baseTerrainGroup.add(floor);

  // 下草・岩・倒木・きのこ（チャンクごと）
  const byChunk = new Map();
  for (let i = 0; i < 2600; i++) {
    const x = F.minX + r() * (F.maxX - F.minX);
    const z = F.minZ + r() * (F.maxZ - F.minZ);
    const roll = r();
    const s = r();
    if (inForestTrail(x, z) && roll > 0.04) continue;
    const ch = world.getChunkAt(x, z);
    if (!ch) continue;
    if (!byChunk.has(ch)) byChunk.set(ch, { fern: [], rock: [], log: [], stem: [], cap: [], glow: [] });
    const L = byChunk.get(ch);
    if (roll < 0.66) L.fern.push([x, 0, z, 0.7 + s, 0.6 + s * 0.9, 0.7 + s, s * 6]);
    else if (roll < 0.78) L.rock.push([x, 0.3 * s, z, 0.5 + s * 1.6, 0.35 + s, 0.5 + s * 1.4, s * 6]);
    else if (roll < 0.82) L.log.push([x, 0.55, z, 5 + s * 7, 0.9 + s * 0.4, 1.0, s * 6]);
    else if (roll < 0.95) {
      const h = 0.4 + s * 1.1;
      L.stem.push([x, h / 2, z, 0.14, h, 0.14]);
      (z < -300 ? L.glow : L.cap).push([x, h, z, 0.5 + s * 0.5, 0.3, 0.5 + s * 0.5]);
    }
  }
  for (const [chunk, L] of byChunk) {
    const cx = chunk.centerX;
    const cz = chunk.centerZ;
    world._addChunkRecipeAt(cx, cz, () => {
      instanced(world.shared.grassCardTuftGeo, world.shared.grassCardMat, L.fern, chunk.nearGroup);
      instanced(GEO.rock, MAT.stone, L.rock, chunk.nearGroup);
      instanced(GEO.log, MAT.bark, L.log, chunk.nearGroup);
      instanced(GEO.cyl, MAT.ac, L.stem, chunk.nearGroup);
      instanced(GEO.ball, MAT.red, L.cap, chunk.nearGroup);
      instanced(GEO.ball, MAT.glowCap, L.glow, chunk.nearGroup);
    });
  }
  return trees.length;
}

// ---------------------------------------------------------------------------
// 発見。地図には見つけたものだけが載る。grow は「ごちそう何回分」の成長量。
// ---------------------------------------------------------------------------
export const DISCOVERIES = [
  { id: 'sap_tree', name: '樹液のしみ出す古木', kind: 'food', prop: 'sap', x: -34, z: -112, grow: 2.5, respawn: 150, clue: '北の倒木の向こうから、もっと濃い甘い匂いがする' },
  { id: 'crumb_bench', name: 'ベンチ下の菓子くず', kind: 'food', prop: 'crumbs', x: 16, z: -68, grow: 1.5, respawn: 120 },
  { id: 'ant_city', name: '大アリ塚の都', kind: 'nest', prop: 'mound', x: -62, z: -205, grow: 3, clue: '働きアリの列は北の森の中道へ続いている' },
  { id: 'log_north', name: '倒木の抜け穴（森の入口）', kind: 'shortcut', prop: 'logGate', x: -26, z: -168, to: 'log_deep', maxStage: 3 },
  { id: 'log_deep', name: '倒木の抜け穴（森の奥）', kind: 'shortcut', prop: 'logGate', x: -40, z: -352, to: 'log_north', maxStage: 3 },
  { id: 'honey_hollow', name: '蜜のあふれる樹洞', kind: 'food', prop: 'sap', x: 118, z: -268, grow: 4, respawn: 200, clue: '光るきのこが西の奥へ点々と続く' },
  { id: 'glow_ring', name: '光きのこの輪', kind: 'landmark', prop: 'ring', x: -170, z: -346, grow: 4, clue: '輪の東、森の最奥に何かの寝床がある' },
  { id: 'old_shrine', name: '忘れられた祠', kind: 'landmark', prop: 'shrine', x: 190, z: -224, grow: 3 },
  { id: 'spring', name: '森の湧き水', kind: 'view', prop: 'pool', x: -238, z: -246, grow: 2.5 },
  { id: 'giant_stump', name: '千年の切り株', kind: 'view', prop: 'stump', x: 44, z: -316, grow: 3, minStage: 1 },
  { id: 'fallen_nest', name: '落ちた鳥の巣', kind: 'nest', prop: 'nest', x: 205, z: -360, grow: 5, respawn: 240, minStage: 2 },
  { id: 'deep_bed', name: '主の寝床', kind: 'nest', prop: 'nest', x: 74, z: -372, grow: 7, minStage: 2 },
  { id: 'lantern_alley', name: '提灯の裏路地', kind: 'landmark', prop: 'lanternGate', x: 68, z: -108, grow: 2 },
  { id: 'dango', name: '落ちた団子', kind: 'food', prop: 'crumbs', x: 96, z: -104, grow: 2, respawn: 150 },
  { id: 'neon_box', name: '温かい配電箱', kind: 'nest', prop: 'box', x: 66, z: -52, grow: 2 },
  { id: 'planter', name: '丸の内の隠れ花壇', kind: 'food', prop: 'flowers', x: 24, z: 12, grow: 2.5, respawn: 160 },
  { id: 'drain_cool', name: '雨どいの抜け道（公園側）', kind: 'shortcut', prop: 'drain', x: 34, z: -58, to: 'drain_far' },
  { id: 'drain_far', name: '雨どいの抜け道（秋葉原側）', kind: 'shortcut', prop: 'drain', x: 70, z: -22, to: 'drain_cool' },
  { id: 'tower_garden', name: '塔の足元の庭', kind: 'view', prop: 'flowers', x: -70, z: 40, grow: 2.5 },
  { id: 'fish_crate', name: '忘れられた魚箱', kind: 'food', prop: 'box', x: 236, z: 176, grow: 5, respawn: 220, minStage: 2 },
  { id: 'rail_cache', name: '線路脇の貯蔵庫', kind: 'nest', prop: 'box', x: -8, z: 168, grow: 3 },
  { id: 'spring_ino', name: '井の頭の湧水口', kind: 'view', prop: 'pool', x: -298, z: 30, grow: 4 },
  { id: 'river_stone', name: '河原の重なり石', kind: 'landmark', prop: 'cairn', x: -122, z: 276, grow: 4 },
  { id: 'stone_fox', name: '道端の狐像', kind: 'clue', prop: 'shrine', x: -76, z: 6, grow: 1 },
  { id: 'old_post', name: '爪痕の残る杭', kind: 'clue', prop: 'post', x: 36, z: -196, grow: 1 },
  { id: 'river_post', name: '羽根の刺さった杭', kind: 'clue', prop: 'post', x: 108, z: 60, grow: 1 }
];

const RARE_CREATURES = [
  { subType: 'beetle', name: '白い甲虫（珍しい）', x: -168, z: -340, len: 0.03 },
  { subType: 'mantis', name: '花に化けたカマキリ（珍しい）', x: -68, z: 40, len: 0.055 },
  { subType: 'dragonfly', name: '青く光るトンボ（珍しい）', x: -236, z: -242, len: 0.07 },
  { subType: 'spider', name: '銀の巣のクモ（珍しい）', x: 120, z: -262, len: 0.12 },
  { subType: 'beetle', name: '金のクワガタ（珍しい）', x: 70, z: -366, len: 0.09 },
  { subType: 'ant', name: '女王を失った大アリ（珍しい）', x: -58, z: -212, len: 0.02 }
];

function buildProp(kind, g) {
  const r = rng(kind.length * 97 + 3);
  const scatter = (n, rad, fn) => {
    for (let i = 0; i < n; i++) fn(Math.cos(i * 2.4) * rad * (0.4 + r() * 0.6), Math.sin(i * 2.4) * rad * (0.4 + r() * 0.6), i);
  };
  if (kind === 'sap') {
    mesh(GEO.cyl, MAT.bark, 0, 3.5, 0, 1.5, 7, 1.5, g);
    mesh(GEO.ball, MAT.amber, 0.2, 1.6, 1.45, 0.5, 1.1, 0.3, g);
    mesh(GEO.ball, MAT.amber, -0.4, 0.15, 2.0, 1.1, 0.16, 0.8, g);
  } else if (kind === 'crumbs') {
    scatter(12, 2.4, (x, z) => mesh(GEO.rock, MAT.crumb, x, 0.2, z, 0.25 + r() * 0.3, 0.2, 0.25 + r() * 0.3, g));
  } else if (kind === 'mound') {
    mesh(GEO.cone, MAT.soil, 0, 3, 0, 6, 6, 6, g);
    scatter(5, 7, (x, z) => mesh(GEO.cone, MAT.soil, x, 0.9, z, 1.6, 1.8, 1.6, g));
  } else if (kind === 'logGate') {
    const log = mesh(GEO.cyl, MAT.bark, 0, 1.6, 0, 1.7, 9, 1.7, g);
    log.rotation.z = Math.PI / 2;
    mesh(GEO.ring, MAT.glowCap, -4.6, 1.6, 0, 1.3, 1.3, 1.3, g).rotation.y = Math.PI / 2;
    mesh(GEO.ball, MAT.moss, 1, 3.0, 0, 2.2, 0.5, 1.2, g);
  } else if (kind === 'ring') {
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2;
      mesh(GEO.cyl, MAT.ac, Math.cos(a) * 5, 0.8, Math.sin(a) * 5, 0.28, 1.6, 0.28, g);
      mesh(GEO.ball, MAT.glowCap, Math.cos(a) * 5, 1.7, Math.sin(a) * 5, 0.95, 0.5, 0.95, g);
    }
  } else if (kind === 'shrine') {
    mesh(GEO.box, MAT.stone, 0, 0.5, 0, 4, 1, 3, g);
    mesh(GEO.box, MAT.wood, 0, 2.1, -0.3, 2.4, 2.2, 1.8, g);
    mesh(GEO.cone, MAT.frame, 0, 3.9, -0.3, 2.4, 1.4, 2.4, g);
    for (const x of [-2.2, 2.2]) mesh(GEO.cyl, MAT.red, x, 2.2, 2.6, 0.22, 4.4, 0.22, g);
    mesh(GEO.box, MAT.red, 0, 4.4, 2.6, 5.6, 0.4, 0.4, g);
  } else if (kind === 'pool') {
    mesh(GEO.cyl, std(0x3fb6c8, { roughness: 0.1, metalness: 0.5 }), 0, 0.08, 0, 6, 0.1, 6, g);
    scatter(16, 8, (x, z) => mesh(GEO.rock, MAT.stone, x, 0.5, z, 0.8 + r(), 0.7, 0.8 + r(), g));
  } else if (kind === 'stump') {
    mesh(GEO.cyl, MAT.bark, 0, 2.5, 0, 6, 5, 6, g);
    mesh(GEO.cyl, MAT.crumb, 0, 5.05, 0, 5.4, 0.1, 5.4, g);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const root = mesh(GEO.box, MAT.bark, Math.cos(a) * 7, 0.6, Math.sin(a) * 7, 4.5, 1.1, 1.4, g);
      root.rotation.y = -a;
    }
  } else if (kind === 'nest') {
    for (let i = 0; i < 3; i++) {
      const ring = mesh(GEO.ring, MAT.wood, 0, 0.5 + i * 0.45, 0, 3.4 - i * 0.2, 3.4 - i * 0.2, 6, g);
      ring.rotation.x = Math.PI / 2;
    }
    scatter(3, 1.4, (x, z) => mesh(GEO.ball, MAT.ac, x, 0.9, z, 0.7, 0.95, 0.7, g));
  } else if (kind === 'lanternGate') {
    for (let i = -2; i <= 2; i++) mesh(GEO.ball, MAT.lantern, i * 1.6, 3.6, 0, 0.6, 0.85, 0.6, g);
    for (const x of [-4.4, 4.4]) mesh(GEO.cyl, MAT.wood, x, 2.4, 0, 0.2, 4.8, 0.2, g);
    mesh(GEO.box, MAT.wood, 0, 4.7, 0, 9.2, 0.25, 0.25, g);
  } else if (kind === 'box') {
    mesh(GEO.box, MAT.tank, 0, 1.2, 0, 3.4, 2.4, 2.4, g);
    mesh(GEO.box, MAT.frame, 0, 2.5, 0, 3.6, 0.2, 2.6, g);
    mesh(GEO.ball, MAT.amber, 1.2, 2.8, 0, 0.35, 0.35, 0.35, g);
  } else if (kind === 'flowers') {
    scatter(18, 4, (x, z, i) => {
      mesh(GEO.cyl, MAT.leaf, x, 0.6, z, 0.07, 1.2, 0.07, g);
      mesh(GEO.ball, i % 3 ? MAT.lantern : MAT.amber, x, 1.3, z, 0.4, 0.22, 0.4, g);
    });
  } else if (kind === 'drain') {
    mesh(GEO.cyl, MAT.pipe, 0, 3, -1, 0.8, 6, 0.8, g);
    mesh(GEO.ring, MAT.glowCap, 0, 1.0, 0.1, 1.0, 1.0, 1.0, g);
  } else if (kind === 'cairn') {
    for (let i = 0; i < 5; i++) mesh(GEO.rock, MAT.stone, 0, 0.8 + i * 1.1, 0, 2 - i * 0.3, 0.7, 1.8 - i * 0.28, g);
  } else {
    mesh(GEO.cyl, MAT.wood, 0, 1.8, 0, 0.45, 3.6, 0.45, g);
    for (let i = 0; i < 3; i++) mesh(GEO.box, MAT.frame, 0, 1.4 + i * 0.6, 0.45, 0.7, 0.1, 0.1, g).rotation.z = 0.5;
  }
}

function compass(dx, dz) {
  const names = ['北', '北東', '東', '南東', '南', '南西', '西', '北西'];
  const a = Math.atan2(dx, -dz);
  return names[(Math.round(a / (Math.PI / 4)) + 8) % 8];
}

export function installV7World(world) {
  // 1. 区画の店並み → その後で全ビルに外壁の作り込み
  installStreets(world);
  const decorated = world.climbableBuildings.filter(
    (b) => b.category === 'building' && b.height >= 5 && b.width >= 6 && !/タワー|ツリー|塔|門|寺|神社|橋|城|山|富士/.test(b.name)
  );
  const facades = [];
  for (const b of decorated) {
    const chunk = world.getChunkAt(b.x, b.z);
    if (!chunk) continue;
    world._addChunkRecipeAt(b.x, b.z, () => {
      const g = buildFacade(world, b);
      facades.push({ b, g });
      chunk.nearGroup.add(g);
    });
  }
  // 配管の位置は外壁を作る前でも使えるように先に決めておく
  for (const b of decorated) b.v7pipe = { x: b.x + b.width * 0.5 - 1.4, z: b.z + b.depth * 0.5 + 0.35 };

  const treeCount = installForest(world);

  // 2. 発見の目印（近くの区画を描く時に作る）
  const props = new Map();
  for (const d of DISCOVERIES) {
    const chunk = world.getChunkAt(d.x, d.z);
    if (!chunk) continue;
    world._addChunkRecipeAt(d.x, d.z, () => {
      const g = new THREE.Group();
      g.position.set(d.x, 0, d.z);
      buildProp(d.prop, g);
      const beacon = mesh(GEO.ball, MAT.beacon, 0, 8.5, 0, 0.35, 0.35, 0.35, g);
      props.set(d.id, { g, beacon });
      chunk.nearGroup.add(g);
    });
  }

  const state = { found: new Set(), roofs: new Set(), cooldown: new Map(), districtId: null, warpCooldown: 0, districtTimer: 0 };
  world.isOnPipe = (b, x, z) => Boolean(b.v7pipe) && Math.hypot(x - b.v7pipe.x, z - b.v7pipe.z) < 1.9;

  const grow = (player, amount) => {
    const gp = gpForGrowth(player.gp, player.bodyLength, MEAL_GROWTH_STEP * amount, player.spec.initialBodyLength);
    const stageUp = player.addGp(gp);
    return { gp, stageUp };
  };

  const bossClue = (player) => {
    let best = null;
    let bd = Infinity;
    for (const boss of NAMED_DISTRICT_BOSSES) {
      if (player.defeatedBosses?.some?.((x) => x.bossId === boss.bossId)) continue;
      const dist = Math.hypot(boss.x - player.position.x, boss.z - player.position.z);
      if (dist > 25 && dist < bd) {
        bd = dist;
        best = boss;
      }
    }
    if (!best) return '';
    return `${compass(best.x - player.position.x, best.z - player.position.z)}の方角に「${best.displayName}」の気配`;
  };

  return {
    state,
    treeCount,
    decoratedCount: decorated.length,
    total: DISCOVERIES.length,
    foundCount: () => state.found.size,
    foundList: () => DISCOVERIES.filter((d) => state.found.has(d.id)),
    clipCamera(from, to) {
      const near = world._queryChunkBuckets(world.climbableBuckets, (from.x + to.x) / 2, (from.z + to.z) / 2, Math.hypot(to.x - from.x, to.z - from.z) + 4);
      if (!near.length) return;
      let safe = 1;
      for (const b of near) {
        if (b.state === 'collapsed') continue;
        // 自分が建物の中・通り抜けられる門の中にいる場合は除く
        if (Math.abs(from.x - b.x) < b.width * 0.5 && Math.abs(from.z - b.z) < b.depth * 0.5 && from.y < b.roofY - 0.5) continue;
        for (let i = 1; i <= 16; i++) {
          const t = i / 16;
          if (t > safe) break;
          const x = from.x + (to.x - from.x) * t;
          const y = from.y + (to.y - from.y) * t;
          const z = from.z + (to.z - from.z) * t;
          if (y < b.roofY && Math.abs(x - b.x) < b.width * 0.5 + 0.2 && Math.abs(z - b.z) < b.depth * 0.5 + 0.2) {
            safe = (i - 1) / 16;
            break;
          }
        }
      }
      if (safe < 1) {
        const k = Math.max(0.3, safe);
        to.x = from.x + (to.x - from.x) * k;
        to.z = from.z + (to.z - from.z) * k;
        to.y += (1 - k) * 1.6; // 寄せた分だけ上から見下ろす
      }
    },
    reset() {
      state.found.clear();
      state.roofs.clear();
      state.cooldown.clear();
      state.districtId = null;
      state.warpCooldown = 0;
    },
    spawnRareCreatures(preyManager) {
      for (const c of RARE_CREATURES) {
        preyManager.spawnEntity({
          category: 'other_insects', subType: c.subType, displayName: c.name, requiredStage: c.len > 0.03 ? 2 : 1,
          bodyLength: c.len, gpValue: 90, x: c.x, z: c.z, rare: true, activeSchedule: 'all', isAggressivePredator: false
        });
      }
      // 生まれたての体でも食べられる微小な虫を、街と森じゅうに散らす
      const r = rng(99);
      for (const d of DISTRICT_CHARACTERS) {
        const n = d.id === 'ueno' || d.id === 'north_forest' ? 22 : 7;
        for (let i = 0; i < n; i++) {
          const x = d.x + (r() - 0.5) * Math.min(d.r, 80) * 1.7;
          const z = d.z + (r() - 0.5) * Math.min(d.r, 80) * 1.7;
          if (overlapsBuilding(world, x, z, 0.5, 0.5, 0.3)) continue;
          preyManager.spawnEntity({
            category: 'same_species', subType: preyManager.playerSpeciesId, displayName: '小さな虫',
            requiredStage: 1, bodyLength: 0.0055 + r() * 0.004, gpValue: 20, x, z, activeSchedule: 'all'
          });
        }
      }
      // 森の中の穏やかな虫
      const kinds = ['ant', 'beetle', 'mantis', 'spider', 'dragonfly', 'leafcutter_ant'];
      for (let i = 0; i < 36; i++) {
        const x = -220 + r() * 440;
        const z = -390 + r() * 205;
        const kind = kinds[i % kinds.length];
        const len = z < -300 ? 0.06 + r() * 0.09 : 0.014 + r() * 0.05;
        preyManager.spawnEntity({
          category: 'other_insects', subType: kind, displayName: z < -300 ? '森の奥の大きな虫' : '森の虫',
          requiredStage: len > 0.03 ? 2 : 1, bodyLength: len, gpValue: 50, x, z, activeSchedule: 'all', isAggressivePredator: false
        });
      }
    },
    update(dt, player, banner, hour = 12) {
      const night = hour >= 18 || hour < 6; // 昼は空の映り込み、夜は窓に灯り
      MAT.glass.emissive.setHex(night ? 0xffc56b : 0x3d5f80);
      MAT.glass.emissiveIntensity = night ? 0.75 : 0.55;
      const t = performance.now() * 0.001;
      MAT.beacon.opacity = 0.45 + Math.sin(t * 3) * 0.3;
      for (const f of facades) f.g.visible = f.b.state !== 'collapsed';
      if (player.isUnderground) return;
      const pos = player.position;
      const stage = player.stageObj.stage;
      state.warpCooldown = Math.max(0, state.warpCooldown - dt);

      const district = getDistrictAt(pos.x, pos.z);
      state.districtTimer -= dt;
      // エリア名の表示は既存の表示に任せ、ここでは危険地帯の警告だけ出す
      if (district && district.id !== state.districtId && state.districtTimer <= 0) {
        state.districtId = district.id;
        state.districtTimer = 6;
        if (district.danger) banner(`危険地帯　${district.name} — ${district.mood}`);
      }

      if (player.pendingRoof) {
        const b = player.pendingRoof;
        player.pendingRoof = null;
        const key = `${b.x},${b.z}`;
        if (!state.roofs.has(key)) {
          state.roofs.add(key);
          const { gp, stageUp } = grow(player, 0.8 + Math.min(1.5, b.height / 60));
          player.roofViewTimer = 3.2;
          banner(`屋上に到達 — ${b.name}（高さ${Math.round(b.height)}）。屋上の餌で +${gp} GP　${bossClue(player)}`, stageUp);
        }
      }

      for (const d of DISCOVERIES) {
        if (Math.abs(d.x - pos.x) > 9 || Math.abs(d.z - pos.z) > 9) continue;
        const reach = Math.min(8, (d.prop === 'mound' || d.prop === 'stump' ? 7.5 : 3.6) + player.worldScale * 0.6);
        if (Math.hypot(d.x - pos.x, d.z - pos.z) > reach || pos.y > 4) continue;
        const first = !state.found.has(d.id);
        const small = !d.maxStage || stage <= d.maxStage;
        const big = !d.minStage || stage >= d.minStage;
        const ready = (state.cooldown.get(d.id) || 0) <= t;
        if (d.kind === 'shortcut') {
          state.found.add(d.id);
          if (state.warpCooldown > 0) continue;
          if (!small) {
            if (first) banner(`${d.name}：今の大きさでは通れない`);
            continue;
          }
          const dest = DISCOVERIES.find((o) => o.id === d.to);
          state.found.add(dest.id);
          state.warpCooldown = 6;
          pos.set(dest.x, 0, dest.z + 3);
          player.velocity.set(0, 0, 0);
          banner(`${d.name} を抜けて ${dest.name} へ`);
          continue;
        }
        if (!big) {
          if (ready) {
            state.cooldown.set(d.id, t + 12);
            banner(`${d.name}：まだ体が小さくて手が出ない。大きくなったら戻ろう`);
          }
          continue;
        }
        if (!(first || (d.respawn && ready))) continue;
        state.found.add(d.id);
        state.cooldown.set(d.id, t + (d.respawn || 1e9));
        const { gp, stageUp } = grow(player, first ? d.grow : d.grow * 0.5);
        const hint = d.kind === 'clue' ? bossClue(player) : first ? d.clue || '' : '';
        banner(`${first ? `発見 ${state.found.size}/${DISCOVERIES.length}　` : ''}${d.name} +${gp} GP　${hint}`, stageUp);
      }
    }
  };
}
