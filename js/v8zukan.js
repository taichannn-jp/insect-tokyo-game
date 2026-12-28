// V8: 特殊個体7体の物語・図鑑・PV(ゲーム内カメラのカットシーン)。
import * as THREE from 'three';
import { NAMED_DISTRICT_BOSSES } from './constants.js';
import { specialStory } from './v10story.js';

const STORE_KEY = 'insectWorldZukanV1';
const SHOT_SEC = 3.4;
export const PV_SECONDS = SHOT_SEC * 4;

export const SPECIALS = {
  boss_ueno_kabuto: {
    hint: '上野の草むら。甘い樹液の匂いが濃くなる北側。', hour: 7,
    why: '公園の古いクヌギが切られた年、樹液の出る木は一本だけになった。黒兜はその一本を背にして、三度の夏を越した。',
    what: '角の先が金色に欠けたカブトムシ。欠けた跡は、カラスのくちばしを一度だけ受け止めた時のもの。戦うのは、後ろの若い虫に樹液の順番を回すためでもある。',
    after: '黒兜の硬い殻を食べて体が締まる。最大体力が2段階上がり、木の番はあなたに引き継がれる。',
    reward: 'max_hp', rewardText: '最大体力 +2段階',
    lines: ['一本だけ残った、樹液の木がある。', '三度の夏、誰にも譲らなかった。', '金色の角は、カラスを止めた痕。', '公園の主・黒兜']
  },
  boss_akiba_crow: {
    hint: '秋葉原の橋のたもと。光るものが集まる場所。', hour: 17.5,
    why: '電気街の灯りを巣に持ち帰ろうとして、片目を看板の金具で失った。それでも光る部品を集めるのをやめない。',
    what: '左目をふさいだ大きなカラス。集めた部品の山は、つがいを待つための目印だという。待ち始めて何年目かは、誰も知らない。',
    after: '夜目の利く片目の血肉を得て、踏み出しが鋭くなる。移動速度が2段階上がる。万世橋の上は静かになる。',
    reward: 'move_speed', rewardText: '移動速度 +2段階',
    lines: ['橋のたもとに、光る部品の山がある。', '片目を失っても、集めるのをやめない。', '誰かが見つけて帰ってくるように。', '万世橋の隻眼カラス']
  },
  boss_ino_toad: {
    hint: '西のはずれ、井の頭の湧き水。蛙の声が止む場所。', hour: 6.5,
    why: '池の水を抜く工事のあいだ、湧き口の泥にもぐって一匹だけ残った。水が戻った時、池は知らない生き物だらけになっていた。',
    what: '背に苔と小さな花を生やした大ガマ。動かないので岩と間違えた虫から順に消える。昔の池の形を覚えている、最後の住人。',
    after: '長い舌の力を取り込み、獲物を引き寄せる範囲が2段階広がる。',
    reward: 'predation_range', rewardText: '捕食範囲 +2段階',
    lines: ['水が抜かれた冬を、泥の中で越えた。', '戻った池に、知る顔はなかった。', '苔むした背は、岩にしか見えない。', '井の頭の主・大ガマ']
  },
  boss_ug_spider: {
    hint: '地下鉄の入口の先。線路の奥の暗がり。', hour: 12,
    why: '地上から風に乗って落ちた子グモが、終電のあとの線路で育った。陽を一度も浴びないまま、体は銀色になった。',
    what: '電車が起こす風の向きで獲物の位置を読むクモ。糸を張り直すのは、一日に四時間だけある静かな時間。',
    after: '風を読む感覚が移り、特殊能力の回復が2段階早くなる。',
    reward: 'ability_cycle', rewardText: '能力の回復 +2段階',
    lines: ['終電が過ぎると、線路は静まる。', '陽を知らない体は、銀色になった。', '風の向きで、あなたの位置を読む。', 'メトロの白銀蜘蛛']
  },
  boss_asakusa_dog: {
    hint: '浅草の参道。提灯の下で寝ている大きな影。', hour: 15.5,
    why: '仲見世の団子屋に飼われていた。店が閉まった後も、朝になると同じ軒下に来て座っている。',
    what: '赤い首巻きと鈴をつけた老犬。普段は虫を追わないが、店先の食べこぼしに手を出す者だけは通さない。',
    after: '団子屋仕込みの満腹を受け継ぎ、捕食の速さが2段階上がる。参道は自由に歩ける。',
    reward: 'predation_speed', rewardText: '捕食速度 +2段階',
    lines: ['店は閉まった。', 'それでも朝になると、軒下に座る。', '鈴の音がしたら、参道は通れない。', '仲見世の老犬ゴン']
  },
  boss_hokkaido_fox: {
    hint: '北の海の向こう、雪原。橋を渡った先。', hour: 8,
    why: '雪の下の音を聞いて狩るうち、誰よりも遠くまで歩くようになった。津軽の橋を渡って本州を見たが、戻ってきた。',
    what: '尾の先まで銀色のキツネ。足跡が一直線に残る。追われた者は、足音を一度も聞いていない。',
    after: '雪原を跳ぶ後ろ足の力を得て、跳躍が2段階伸びる。',
    reward: 'jump_power', rewardText: '跳躍力 +2段階',
    lines: ['雪の下の、小さな音を聞く。', '橋を渡り、本州を見て、戻った。', '足音は、一度も聞こえない。', '雪原の銀狐王']
  },
  boss_okinawa_crab: {
    hint: '南の果て、珊瑚の浅瀬。飛び石の島を渡った先。', hour: 15,
    why: '台風で流れ着いた実を一つ割るのに三晩かけた。それからは、浜に来る固いものは全部この鋏が開けている。',
    what: '甲羅に珊瑚を生やしたヤシガニ。開けた殻の半分は、小さなヤドカリたちに残していく。',
    after: '鋏の力を取り込み、捕食の速さと最大体力が1段階ずつ上がる。',
    reward: ['predation_speed', 'max_hp'], rewardText: '捕食速度と最大体力 +1段階',
    lines: ['固い実を割るのに、三晩かけた。', '今は、割れないものがない。', '残した殻は、小さな者の家になる。', '珊瑚礁のヤシガニ王']
  }
};

const mat = (color, glow = 0.25) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: glow, roughness: 0.55 });

/** 体の外形に合わせて、個体ごとの目印を付ける */
function buildAccessory(id, box) {
  const g = new THREE.Group();
  g.name = 'v8_accessory';
  const size = box.getSize(new THREE.Vector3());
  const c = box.getCenter(new THREE.Vector3());
  const W = size.x;
  const H = size.y;
  const L = size.z;
  const U = Math.max(W, H, L);
  const add = (geo, material, x, y, z, rx = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, material);
    m.position.set(c.x + x * W, box.min.y + y * H, c.z + z * L);
    m.rotation.set(rx, 0, rz);
    g.add(m);
    return m;
  };
  const cone = (r, h) => new THREE.ConeGeometry(r * U, h * U, 7);
  const ball = (r) => new THREE.SphereGeometry(r * U, 10, 8);
  if (id === 'boss_ueno_kabuto') {
    add(cone(0.06, 0.28), mat(0xf2c14e, 0.6), 0, 1.02, 0.44, 0.7);
  } else if (id === 'boss_akiba_crow') {
    add(ball(0.028), mat(0xff3b30, 1), 0.09, 0.82, 0.4);
    add(ball(0.034), mat(0x8a8f98), -0.09, 0.82, 0.4).scale.set(0.5, 1, 1);
  } else if (id === 'boss_ino_toad') {
    for (let i = 0; i < 7; i++) add(ball(0.07), mat(0x6fae3f), Math.sin(i * 2.4) * 0.25, 0.92, -0.05 - i * 0.04).scale.y = 0.5;
    add(ball(0.045), mat(0xfbe3ef, 0.7), 0.1, 1.04, -0.12);
  } else if (id === 'boss_ug_spider') {
    for (let i = 0; i < 6; i++) add(ball(0.04), mat(0xdfe9ff, 1), Math.sin(i * 2.1) * 0.15, 0.9, -0.1 - i * 0.05);
  } else if (id === 'boss_asakusa_dog') {
    add(new THREE.TorusGeometry(0.17 * U, 0.035 * U, 8, 18), mat(0xd62828, 0.4), 0, 0.62, 0.22, Math.PI * 0.4);
    add(ball(0.05), mat(0xf4c430, 0.6), 0, 0.42, 0.34);
  } else if (id === 'boss_hokkaido_fox') {
    add(cone(0.14, 0.55), mat(0xf4f8ff, 0.35), 0, 0.72, -0.56, -Math.PI * 0.62);
    for (let i = 0; i < 5; i++) add(new THREE.OctahedronGeometry(0.04 * U), mat(0xbfe6ff, 1), Math.sin(i * 1.9) * 0.6, 0.5 + i * 0.14, Math.cos(i * 1.9) * 0.5);
  } else if (id === 'boss_okinawa_crab') {
    for (let i = 0; i < 7; i++) add(cone(0.035, 0.22 + (i % 3) * 0.07), mat(i % 2 ? 0xff7f6e : 0xffa25c, 0.45), Math.sin(i * 2.7) * 0.22, 1.05, Math.cos(i * 2.7) * 0.2, Math.sin(i) * 0.4, Math.cos(i) * 0.4);
  }
  return g;
}

function localBox(mesh) {
  const pos = mesh.position.clone();
  const rot = mesh.rotation.clone();
  const scl = mesh.scale.clone();
  const parent = mesh.parent;
  if (parent) mesh.parent = null;
  mesh.position.set(0, 0, 0);
  mesh.rotation.set(0, 0, 0);
  mesh.scale.set(1, 1, 1);
  mesh.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const tmp = new THREE.Box3();
  mesh.traverse((o) => {
    // 足元の輪(状態表示)は体の大きさに含めない
    if (o.isMesh && o.geometry.type !== 'RingGeometry') box.union(tmp.setFromObject(o));
  });
  mesh.parent = parent;
  mesh.position.copy(pos);
  mesh.rotation.copy(rot);
  mesh.scale.copy(scl);
  mesh.updateMatrixWorld(true);
  return box;
}

export class Zukan {
  constructor(game) {
    this.game = game;
    this.pv = null;
    this.isOpen = false;
    this.records = {};
    try {
      this.records = JSON.parse(localStorage.getItem(STORE_KEY) || '{}') || {};
    } catch {
      this.records = {};
    }
    this.root = document.getElementById('zukan');
    this.pvEl = document.getElementById('zukan-pv');
    document.getElementById('zukan-close')?.addEventListener('click', () => this.close());
    document.getElementById('zukan-pv-close')?.addEventListener('click', () => this.stopPv());
    for (const btn of document.querySelectorAll('[data-open-zukan]')) btn.addEventListener('click', () => this.open());
    document.getElementById('zukan-list')?.addEventListener('click', (e) => {
      const id = e.target.closest('[data-pv]')?.dataset.pv;
      if (id) this.playPv(id);
    });
  }

  get blocking() {
    return this.isOpen || Boolean(this.pv);
  }

  /** 0=未発見 1=遭遇 2=捕食 */
  level(id) {
    return this.records[id] || 0;
  }

  _record(id, level) {
    if (!SPECIALS[id] || this.level(id) >= level) return false;
    this.records[id] = level;
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(this.records));
    } catch {
      /* 保存できない環境では今回のプレイ中だけ保持 */
    }
    return true;
  }

  /** ゲーム開始時に目印を付ける */
  setup() {
    for (const ent of this.game.preyManager?.entities || []) {
      if (!SPECIALS[ent.bossId]) continue;
      ent.v8Scale = ent.mesh.scale.clone();
      ent.v8Accessory = buildAccessory(ent.bossId, localBox(ent.mesh));
      ent.mesh.add(ent.v8Accessory);
    }
  }

  onEncounter(ent) {
    if (this._record(ent.bossId, 1)) this.game.showEventBanner(`図鑑に記録：${ent.displayName}`);
  }

  /** 捕食した時の記録と、個体ごとの変化(1回のプレイで初回だけ) */
  onDefeat(ent) {
    const s = SPECIALS[ent.bossId];
    if (!s) return;
    this._record(ent.bossId, 2);
    const rec = this.game.player?.defeatedBosses?.find((b) => b.bossId === ent.bossId);
    if (rec && rec.count === 1) {
      const ups = Array.isArray(s.reward) ? s.reward : [s.reward, s.reward];
      for (const u of ups) this.game.player.applyEvolutionUpgrade(u);
      this.game.showEventBanner(`${ent.displayName}の力：${s.rewardText}`);
    }
  }

  _entity(id) {
    return this.game.preyManager?.entities?.find((e) => e.bossId === id) || null;
  }

  /** 実際の3Dモデルから図鑑の絵を作る。未発見は黒いシルエット */
  _thumbnail(id, silhouette) {
    const g = this.game;
    const ent = this._entity(id);
    if (!ent || !g.previewRenderer) return '';
    const model = ent.mesh.clone(true);
    const drop = [];
    model.traverse((o) => {
      o.visible = true;
      if (o.isMesh && o.geometry.type === 'RingGeometry') drop.push(o);
    });
    for (const o of drop) o.removeFromParent();
    model.position.set(0, 0, 0);
    model.rotation.set(0, 0.75, 0);
    model.scale.copy(ent.v8Scale || ent.mesh.scale);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x7d8a6c);
    scene.add(model, new THREE.HemisphereLight(0xffffff, 0x445544, 2.2));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(2, 3, 2);
    scene.add(sun);
    // overrideMaterial は背景まで塗るので、体の材質を差し替える
    if (silhouette) {
      const black = new THREE.MeshBasicMaterial({ color: 0x05070a });
      model.traverse((o) => {
        if (o.isMesh) o.material = black;
      });
    }
    const box = new THREE.Box3().setFromObject(model);
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    const cam = new THREE.PerspectiveCamera(36, 300 / 175, sphere.radius * 0.05, sphere.radius * 20);
    cam.position.copy(sphere.center).add(new THREE.Vector3(0.35, 0.5, 1).normalize().multiplyScalar(sphere.radius * 3));
    cam.lookAt(sphere.center);
    g.previewRenderer.render(scene, cam);
    return g.previewRenderer.domElement.toDataURL('image/png');
  }

  render() {
    const list = document.getElementById('zukan-list');
    if (!list) return;
    const found = NAMED_DISTRICT_BOSSES.filter((b) => this.level(b.bossId) > 0).length;
    document.getElementById('zukan-count').textContent = `${found} / ${NAMED_DISTRICT_BOSSES.length}`;
    list.innerHTML = NAMED_DISTRICT_BOSSES.map((b) => {
      const s = SPECIALS[b.bossId];
      const lv = this.level(b.bossId);
      const src = this._thumbnail(b.bossId, lv === 0);
      const img = src ? `<img class="zukan-img" src="${src}" alt="">` : '';
      if (lv === 0) {
        return `<article class="zukan-card locked">${img}<h3>？？？</h3><p class="zukan-hint">手がかり：${s.hint}</p></article>`;
      }
      const after = lv >= 2
        ? `<h4>食べると</h4><p>${s.after}</p>`
        : '<p class="zukan-hint">食べると、続きの記録が開く。</p>';
      return `<article class="zukan-card">${img}<h3>${b.displayName}</h3><p class="zukan-place">${b.districtName}${lv >= 2 ? '・捕食済み' : '・遭遇'}</p>
        <h4>なぜここに</h4><p>${s.why}</p><h4>どんな存在か</h4><p>${s.what}</p>${after}
        <button type="button" class="zukan-pv-btn" data-pv="${b.bossId}">PVを見る</button></article>`;
    }).join('');
  }

  open() {
    if (!this.root || !this.game.preyManager) return;
    this.game.mobileUi?.closeSettings?.();
    document.getElementById('mob-settings-modal')?.classList.add('hidden');
    this.game._toggleFieldMenu?.(false);
    this.isOpen = true;
    this.render();
    this.root.classList.remove('hidden');
  }

  close() {
    this.isOpen = false;
    this.root?.classList.add('hidden');
  }

  playPv(id) {
    const g = this.game;
    const ent = this._entity(id);
    if (!ent || this.level(id) < 1) return false;
    const s = SPECIALS[id];
    // 住みかのセットで撮った3Dのムービーを流す
    if (g.v9?.films) {
      this.close();
      const chapters = specialStory(s, ent.displayName, { insect: g.player.spec.name, size: '' }).slice(0, 4);
      g.v9.films.special({ id: `pv-${id}`, bossId: id, chapters });
      return true;
    }
    this.pv = {
      id, ent, s, t: 0, startedAt: performance.now(), shot: -1,
      visible: ent.mesh.visible, scale: ent.mesh.scale.clone(), hour: g.gameHour, fov: g.camera.fov, player: g.player.mesh.visible
    };
    ent.mesh.visible = true;
    ent.mesh.scale.copy(ent.v8Scale || ent.mesh.scale);
    g.player.mesh.visible = false;
    this.pv.home = ent.mesh.position.clone();
    this.pv.yaw = ent.mesh.rotation.y;
    this.pv.rings = [ent.statusRing, ent.bossRing].filter(Boolean).map((r) => [r, r.visible]);
    for (const [r] of this.pv.rings) r.visible = false;
    this.root?.classList.add('hidden');
    this.pvEl?.classList.remove('hidden');
    document.getElementById('hud-overlay')?.classList.add('hidden');
    document.body.classList.add('zukan-pv-playing');
    g.worldManager.primeChunksAt(ent.position.x, ent.position.z, 2, 4);
    g.worldManager.setTimeOfDay(s.hour);
    g.gameHour = s.hour;
    g._applyNightExposure();
    Object.assign(this.pv, this._stage(ent));
    ent.mesh.position.copy(this.pv.at);
    ent.mesh.rotation.y = this.pv.face;
    this.seek(0);
    return true;
  }

  /** 撮影場所: 住みかの近くで開けた地点と、遮る物が最も少ない向きを選ぶ */
  _stage(ent) {
    const w = this.game.worldManager;
    const at = ent.position.clone();
    const unit = Math.max(0.65, ent.worldScale || 0.8);
    if (ent.isUnderground) return { at, face: ent.mesh.rotation.y };
    const hits = (x, y, z, pad) => {
      for (const b of w._queryChunkBuckets(w.climbableBuckets, x, z, pad + 1)) {
        if (b.state !== 'collapsed' && Math.abs(x - b.x) < b.width / 2 + pad && Math.abs(z - b.z) < b.depth / 2 + pad && y < b.roofY) return true;
      }
      return w.climbableTrees.some((t) => !t.collapsed && Math.hypot(x - t.x, z - t.z) < t.trunkRadius + pad);
    };
    const clear = unit * 2 + 3;
    search: for (let r = 0; r <= 45; r += 3) {
      for (let k = 0; k < 16; k++) {
        const x = ent.position.x + Math.cos((k / 16) * Math.PI * 2) * r;
        const z = ent.position.z + Math.sin((k / 16) * Math.PI * 2) * r;
        if (!hits(x, at.y + 0.5, z, clear)) {
          at.set(x, Math.max(0, w.getGroundHeightAt(x, z, 0, ent.worldScale, false)), z);
          break search;
        }
      }
    }
    let best = { score: Infinity, face: 0 };
    for (let k = 0; k < 16; k++) {
      const face = (k / 16) * Math.PI * 2;
      let score = 0;
      for (const [offset, dist, height] of [[-0.7, unit * 9 + 9, 0.42], [0.25, unit * 4.5, 0.25], [0, unit * 3.4, 0.45], [0.5, unit * 8, 0.45]]) {
        for (let i = 2; i <= 16; i++) {
          const d = (dist * i) / 16;
          if (hits(at.x + Math.sin(face + offset) * d, at.y + d * height, at.z + Math.cos(face + offset) * d, 0.6)) score += 1;
        }
      }
      if (score < best.score) best = { score, face };
    }
    return { at, face: best.face };
  }

  /** 下草や足元の飾りは撮影の邪魔になるので隠す */
  _hideFoliage() {
    for (const chunk of this.game.worldManager.chunks) {
      chunk.microGroup.visible = false;
      chunk.denseMicroGroup.visible = false;
    }
    this.game.worldManager.v8.setScatterVisible(false);
  }

  /** PVの t 秒時点を画面に出す(4カット: 生息地→接近→周回→引き) */
  seek(t) {
    const pv = this.pv;
    if (!pv) return;
    const g = this.game;
    const { ent, s } = pv;
    pv.t = t;
    const shot = Math.min(3, Math.floor(t / SHOT_SEC));
    const u = Math.min(1, t / SHOT_SEC - shot);
    const e = u * u * (3 - 2 * u);
    const p = pv.at;
    const unit = Math.max(0.65, ent.worldScale || 0.8);
    const face = pv.face;
    const under = Boolean(ent.isUnderground);
    let dist;
    let height;
    let angle;
    if (shot === 0) {
      dist = unit * 9 + 12 - e * 5;
      height = dist * 0.42;
      angle = face - 0.9 + e * 0.35;
    } else if (shot === 1) {
      dist = unit * (6.5 - e * 3);
      height = unit * 1.15;
      angle = face + 0.25;
    } else if (shot === 2) {
      dist = unit * 3.4;
      height = unit * 1.5;
      angle = face - 0.8 + e * 1.7;
    } else {
      dist = unit * (3.6 + e * 6);
      height = unit * (1.3 + e * 3.5);
      angle = face + 0.5;
    }
    if (under) {
      dist = Math.min(dist, 5.5);
      height = Math.min(height, 2.2);
    }
    const cam = new THREE.Vector3(p.x + Math.sin(angle) * dist, p.y + height, p.z + Math.cos(angle) * dist);
    if (under) {
      const box = g.worldManager.getUndergroundBoxAt(p.x, p.z, 2);
      if (box) {
        cam.x = THREE.MathUtils.clamp(cam.x, box.minX + 0.6, box.maxX - 0.6);
        cam.z = THREE.MathUtils.clamp(cam.z, box.minZ + 0.6, box.maxZ - 0.6);
        cam.y = Math.min(cam.y, (box.ceilingY ?? -1.2) - 0.4);
      }
    } else {
      g.worldManager.v7.clipCamera(p, cam);
      cam.y = Math.max(cam.y, g.worldManager.v8.heightAt(cam.x, cam.z) + 0.5);
    }
    g.camera.position.copy(cam);
    g.camera.fov = shot === 0 ? 55 : 46;
    g.camera.updateProjectionMatrix();
    g.camera.lookAt(p.x, p.y + unit * 0.4, p.z);
    g.worldManager.updateLOD(2, p, null, 4, 0.033);
    this._hideFoliage();
    g.renderer.render(g.scene, g.camera);
    if (shot !== pv.shot) {
      pv.shot = shot;
      const line = document.getElementById('zukan-pv-line');
      line.textContent = s.lines[shot];
      line.classList.toggle('title', shot === 3);
      line.style.animation = 'none';
      void line.offsetWidth;
      line.style.animation = '';
    }
  }

  /** 毎フレーム。図鑑を開いている間とPV中はゲームを止める */
  frame(now) {
    if (!this.pv) return;
    const t = (now - this.pv.startedAt) / 1000;
    if (t >= PV_SECONDS) this.stopPv();
    else this.seek(t);
  }

  stopPv() {
    const pv = this.pv;
    if (!pv) return;
    const g = this.game;
    this.pv = null;
    pv.ent.mesh.visible = pv.visible;
    pv.ent.mesh.scale.copy(pv.scale);
    pv.ent.mesh.position.copy(pv.home);
    pv.ent.mesh.rotation.y = pv.yaw;
    for (const [r, v] of pv.rings) r.visible = v;
    g.worldManager.v8.setScatterVisible(true);
    g.player.mesh.visible = pv.player;
    g.camera.fov = pv.fov;
    g.camera.updateProjectionMatrix();
    g.gameHour = pv.hour;
    g.worldManager.setTimeOfDay(pv.hour);
    g._applyNightExposure();
    g.worldManager.primeChunksAt(g.player.position.x, g.player.position.z, g.player.worldScale, g.player.stageObj.stage);
    g._updateCamera(1);
    g.renderer.render(g.scene, g.camera);
    this.pvEl?.classList.add('hidden');
    document.body.classList.remove('zukan-pv-playing');
    document.getElementById('hud-overlay')?.classList.remove('hidden');
    if (this.isOpen) this.root?.classList.remove('hidden');
  }
}
