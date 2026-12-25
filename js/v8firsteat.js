// V8: 初めて食べる相手(種類ごと・特殊個体ごと)の専用カット。
// 実際の3Dモデルを撮影用ステージに置き、発見→接近→捕食→味わうの順にカメラと体を動かす。
import * as THREE from 'three';
import { SPECIALS } from './v8zukan.js';

const STORE_KEY = 'insectWorldFirstEatV1';

/** move: pounce=飛びかかる / snatch=空中でさらう / drag=草へ引き込む / flip=ひっくり返す / clash=ぶつかり合う */
export const FIRST_EAT = {
  same_species: { name: '同じ種の小虫', theme: 'forest', move: 'pounce', fx: 0xb8e06a, lines: ['同じ匂いがする。', 'ためらいは、一瞬だった。', '生き残るとは、こういうことだ。'] },
  ant: { name: 'アリ', theme: 'forest', move: 'pounce', fx: 0xd9a066, lines: ['働きアリの行列から、はぐれた一匹。', '大顎が、先に届いた。', '小さな力が、体に満ちる。'] },
  beetle: { name: '甲虫', theme: 'forest', move: 'flip', fx: 0xc8a25a, lines: ['硬い鎧を着た相手。', '腹の下が、唯一の隙。', '殻の割れる音が、森に響いた。'] },
  dragonfly: { name: 'トンボ', theme: 'sky', move: 'snatch', fx: 0x9be7ff, lines: ['空の狩人が、水面をかすめる。', '飛ぶ先を、読んでいた。', '透き通った翅が、ひらひらと落ちる。'] },
  mantis: { name: 'カマキリ', theme: 'forest', move: 'clash', fx: 0x8fd14f, lines: ['鎌を構えて、動かない。', '先に振らせて、懐に入る。', '草むらの王座が、入れ替わった。'] },
  spider: { name: 'クモ', theme: 'night', move: 'drag', fx: 0xdfe9ff, lines: ['糸の震えが、止まった。', '巣の主を、巣から引きはがす。', '待つ者が、待たれていた。'] },
  frog: { name: 'カエル', theme: 'water', move: 'snatch', fx: 0x7fd8ff, lines: ['虫を食べる側の生きもの。', '舌が伸びる前に、喉元へ。', '食べる側と食べられる側が、逆になった。'] },
  crab: { name: 'カニ', theme: 'water', move: 'flip', fx: 0xffa07a, lines: ['両の鋏が、行く手をふさぐ。', '横歩きの癖を、突く。', '潮の味がした。'] },
  mouse: { name: 'ネズミ', theme: 'night', move: 'pounce', fx: 0xd8cfc0, lines: ['暗がりを走る、温かい影。', '尾の先を、逃がさない。', '虫は、獣を狩れるようになった。'] },
  bird: { name: '鳥', theme: 'sky', move: 'snatch', fx: 0xffffff, lines: ['ずっと、空から狙われてきた。', '羽ばたきの、最初の一打ち。', '舞い散る羽の中で、空が少し近くなる。'] },
  cat: { name: 'ネコ', theme: 'city', move: 'clash', fx: 0xffd166, lines: ['路地の支配者が、毛を逆立てる。', '爪をくぐって、正面から。', '鈴の音が、遠くで鳴った気がした。'] },
  dog: { name: 'イヌ', theme: 'city', move: 'clash', fx: 0xf4a261, lines: ['吠え声で、地面が震える。', '一歩も引かなかった。', '町の誰も、もう追い払えない。'] },
  human: { name: '人間', theme: 'city', move: 'pounce', fx: 0xbfd3ff, lines: ['見下ろしてきた生きものを、見下ろす。', '悲鳴より先に、影が覆った。', 'この日から、ニュースの呼び名が変わる。'] },
  exterminator: { name: '駆除隊員', theme: 'city', move: 'clash', fx: 0x9cff8a, lines: ['白い防護服が、噴霧器を向ける。', '薬の霧を、突き抜けた。', '人間の切り札が、一枚減った。'] },
  car: { name: '自動車', theme: 'city', move: 'flip', fx: 0xffb03a, lines: ['鉄の甲虫が、突っ込んでくる。', '下から持ち上げて、裏返す。', 'ひしゃげた鉄の中身まで、残さない。'] },
  truck: { name: '大型車両', theme: 'city', move: 'clash', fx: 0xff7b3a, lines: ['地響きを立てる、最大の鉄塊。', '正面から、受け止めた。', 'もう、道はあなたのためにある。'] }
};

const THEMES = {
  forest: { sky: [0x9fd3ff, 0xe9f6d8], ground: 0x5c7a34, prop: 'grass', light: 0xfff2d0 },
  night: { sky: [0x0b1026, 0x2b3560], ground: 0x2c2a33, prop: 'rock', light: 0xaec4ff },
  sky: { sky: [0x3f8fe0, 0xd9f0ff], ground: 0x6f9c45, prop: 'cloud', light: 0xffffff },
  water: { sky: [0x7cc3ee, 0xe2f6f2], ground: 0x2f8fb0, prop: 'reed', light: 0xf4fbff },
  city: { sky: [0x35406b, 0xf2a66a], ground: 0x55585f, prop: 'tower', light: 0xffd7a8 }
};

export function firstEatKey(ent) {
  if (!ent) return null;
  if (ent.isNamedBoss && SPECIALS[ent.bossId]) return ent.bossId;
  if (ent.category === 'same_species') return 'same_species';
  return FIRST_EAT[ent.subType] ? ent.subType : null;
}

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (v) => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};
const rand = (n) => {
  const s = Math.sin(n * 91.73) * 43758.5453;
  return s - Math.floor(s);
};

/** モデルを複製し、足元が y=0・中心が原点・最大辺が size になる入れ物に入れる */
function actor(source, size) {
  const model = source.clone(true);
  const drop = [];
  // 本体だけを必ず表示し、子は元の表示状態のまま(攻撃範囲や無敵球などの補助表示を出さない)
  model.visible = true;
  model.traverse((o) => {
    // 無敵・威嚇などの半透明の球(補助表示)もカットには出さない
    const bubble = o.isMesh && /Sphere|Icosahedron|Dodecahedron/.test(o.geometry.type) && o.material?.transparent && o.material.opacity < 0.7;
    if (bubble || o.isSprite || o.isLight || (o.isMesh && (o.geometry.type === 'RingGeometry' || o.material?.visible === false))) drop.push(o);
  });
  for (const o of drop) o.removeFromParent();
  model.position.set(0, 0, 0);
  model.rotation.set(0, 0, 0);
  model.scale.set(1, 1, 1);
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const dim = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const k = size / Math.max(dim.x, dim.y, dim.z, 1e-6);
  model.scale.setScalar(k);
  model.position.set(-center.x * k, -box.min.y * k, -center.z * k);
  const body = new THREE.Group();
  body.add(model);
  const root = new THREE.Group();
  root.add(body);
  root.userData = { body, height: dim.y * k };
  return root;
}

function buildStage(themeName, accent) {
  const th = THEMES[themeName];
  const scene = new THREE.Scene();
  const sky = document.createElement('canvas');
  sky.width = 4;
  sky.height = 128;
  const c = sky.getContext('2d');
  const grad = c.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, `#${th.sky[0].toString(16).padStart(6, '0')}`);
  grad.addColorStop(0.75, `#${th.sky[1].toString(16).padStart(6, '0')}`);
  c.fillStyle = grad;
  c.fillRect(0, 0, 4, 128);
  const tex = new THREE.CanvasTexture(sky);
  tex.colorSpace = THREE.SRGBColorSpace;
  scene.background = tex;
  scene.fog = new THREE.Fog(th.sky[1], 16, 46);

  const gc = document.createElement('canvas');
  gc.width = gc.height = 256;
  const g = gc.getContext('2d');
  g.fillStyle = '#c8c8c8';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    const v = 130 + Math.floor(rand(i) * 125);
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(rand(i + 1) * 256, rand(i + 2) * 256, 2 + rand(i + 3) * 5, 2 + rand(i + 4) * 5);
  }
  const groundTex = new THREE.CanvasTexture(gc);
  groundTex.wrapS = groundTex.wrapT = THREE.RepeatWrapping;
  groundTex.repeat.set(12, 12);
  groundTex.colorSpace = THREE.SRGBColorSpace;
  const ground = new THREE.Mesh(new THREE.CircleGeometry(60, 40), new THREE.MeshLambertMaterial({ map: groundTex, color: th.ground }));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  const props = {
    grass: [new THREE.ConeGeometry(0.16, 3.2, 4), [0x4f8a2e, 0x6fae45, 0x2f6b30]],
    reed: [new THREE.CylinderGeometry(0.05, 0.08, 3.4, 5), [0x7c9a4a, 0x5b7c38, 0xa08b4f]],
    rock: [new THREE.DodecahedronGeometry(0.8), [0x4a4658, 0x383447, 0x5a5468]],
    cloud: [new THREE.SphereGeometry(1.1, 10, 8), [0xffffff, 0xeaf4ff, 0xdbeafe]],
    tower: [new THREE.BoxGeometry(2.2, 1, 2.2), [0x2c3150, 0x394066, 0x222742]]
  }[th.prop];
  const mats = props[1].map((color) => new THREE.MeshLambertMaterial({ color, emissive: th.prop === 'tower' ? 0x111428 : 0x000000 }));
  const windowMat = new THREE.MeshBasicMaterial({ color: 0xffe08a });
  const scenery = [];
  for (let i = 0; i < 90; i++) {
    const a = rand(i + 7) * Math.PI * 2;
    const r = 6.5 + rand(i + 11) * 18;
    const m = new THREE.Mesh(props[0], mats[i % 3]);
    const s = 0.6 + rand(i + 13) * 1.1;
    m.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    if (th.prop === 'tower') {
      const h = 2 + rand(i + 17) * 8;
      const windows = [];
      m.scale.y = h;
      m.position.y = h / 2;
      m.position.multiplyScalar(1.15);
      for (let w = 1; w < h - 0.5; w += 1.2) {
        const win = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 0.45), windowMat);
        win.position.set(m.position.x * 0.93, w, m.position.z * 0.93);
        win.lookAt(0, w, 0);
        if (rand(i * 7 + w) > 0.45) {
          scene.add(win);
          windows.push(win);
        }
      }
      m.userData.windows = windows;
    } else if (th.prop === 'cloud') {
      m.scale.set(s * 1.8, s * 0.6, s);
      m.position.y = 4 + rand(i + 19) * 7;
    } else {
      m.scale.setScalar(s);
      m.position.y = th.prop === 'rock' ? 0.2 * s : 1.5 * s;
      m.rotation.set((rand(i + 23) - 0.5) * 0.35, rand(i) * 6, (rand(i + 29) - 0.5) * 0.35);
    }
    scene.add(m);
    scenery.push(m);
  }
  scene.userData.scenery = scenery;
  scene.add(new THREE.HemisphereLight(th.light, th.ground, 1.7));
  const key = new THREE.DirectionalLight(th.light, 2.1);
  key.position.set(4, 7, 5);
  const rim = new THREE.DirectionalLight(accent, 1.5);
  rim.position.set(-6, 3, -5);
  scene.add(key, rim);
  return scene;
}

export class FirstEatCinema {
  constructor(game) {
    this.game = game;
    this.queue = [];
    this.active = null;
    this.seen = {};
    try {
      this.seen = JSON.parse(localStorage.getItem(STORE_KEY) || '{}') || {};
    } catch {
      this.seen = {};
    }
    this.camera = new THREE.PerspectiveCamera(46, 1, 0.1, 120);
    this.el = document.createElement('div');
    this.el.id = 'first-eat';
    this.el.className = 'first-eat hidden';
    this.el.innerHTML = '<div class="fe-bar fe-top"></div><div class="fe-bar fe-bottom"></div><div class="fe-flash"></div><div class="fe-card"><div class="fe-kicker"></div><div class="fe-name"></div></div><div class="fe-line"></div><div class="fe-skip">タップでスキップ</div>';
    document.body.appendChild(this.el);
    this.el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (this.active && performance.now() - this.active.startedAt > 700) this.finish();
    });
  }

  get blocking() {
    return Boolean(this.active) || this.queue.length > 0;
  }

  reset() {
    this.queue.length = 0;
    if (this.active) this.finish();
  }

  /** 捕食の瞬間に呼ぶ。初めての相手だけ撮影予約する */
  onEaten(ent) {
    const key = firstEatKey(ent);
    if (!key || this.seen[key] || !this.game.player?.mesh) return false;
    this.seen[key] = 1;
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(this.seen));
    } catch {
      /* 保存できない環境では今回のプレイ中だけ保持 */
    }
    const special = SPECIALS[key];
    const base = FIRST_EAT[special ? ent.subType : key] || FIRST_EAT.beetle;
    const player = this.game.player;
    const ratio = THREE.MathUtils.clamp((ent.bodyLength || 0.01) / (player.bodyLength || 0.01), 0.45, 1.9);
    this.queue.push({
      key,
      base,
      special,
      name: ent.displayName,
      lines: special ? [special.lines[1], special.lines[2], special.after] : base.lines,
      // 食べられた直後のモデルを控える(元の個体はこの後消える)
      preySource: ent.mesh.clone(true),
      playerSource: player.mesh,
      preySize: 2.4 * ratio,
      ratio
    });
    return true;
  }

  _start() {
    const item = this.queue.shift();
    const g = this.game;
    const scene = buildStage(item.base.theme, item.special ? 0xffc857 : item.base.fx);
    const hero = actor(item.playerSource, 2.4);
    const prey = actor(item.preySource, item.preySize);
    scene.add(hero, prey);
    const bits = [];
    const geo = item.base.theme === 'sky' ? new THREE.PlaneGeometry(0.34, 0.12) : new THREE.TetrahedronGeometry(0.12);
    const bitMats = [new THREE.MeshBasicMaterial({ color: item.base.fx, side: THREE.DoubleSide }), new THREE.MeshBasicMaterial({ color: item.special ? 0xffd166 : 0xffffff, side: THREE.DoubleSide })];
    for (let i = 0; i < 70; i++) {
      const m = new THREE.Mesh(geo, bitMats[i % 2]);
      m.visible = false;
      scene.add(m);
      bits.push(m);
    }
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 40), new THREE.MeshBasicMaterial({ color: item.base.fx, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.visible = false;
    scene.add(ring);
    const duration = item.special ? 7.2 : 5.4;
    this.active = { ...item, scene, hero, prey, bits, ring, duration, t: 0, startedAt: performance.now(), beat: -1, chomps: 0, exposure: g.renderer.toneMappingExposure };
    g.renderer.toneMappingExposure = 1.05;
    this.el.classList.remove('hidden');
    this.el.classList.toggle('special', Boolean(item.special));
    this.el.querySelector('.fe-kicker').textContent = item.special ? '特殊個体を初めて捕食' : '初めての捕食';
    this.el.querySelector('.fe-name').textContent = item.special ? item.name : item.base.name;
    document.body.classList.add('first-eat-playing');
    this.seek(0);
    // 最初の描画(シェーダー準備)に数秒かかる端末があるので、描き終えてから時計を進める
    this.active.startedAt = performance.now();
  }

  /** 毎フレーム。再生中はゲームを止める */
  frame(now) {
    if (!this.active) this._start();
    const a = this.active;
    const t = Math.max(0, (now - a.startedAt) / 1000);
    if (t >= a.duration) this.finish();
    else this.seek(t);
  }

  /** t 秒時点の画を作る。時間の割合 p: 0-.22 発見 / .22-.42 接近 / .42-.68 捕食 / .68-1 味わう */
  seek(t) {
    const a = this.active;
    if (!a) return;
    const g = this.game;
    a.t = t;
    const p = t / a.duration;
    const { hero, prey, base, bits, ring } = a;
    const hb = hero.userData.body;
    const pb = prey.userData.body;
    const look = new THREE.Vector3();
    const cam = this.camera;
    const size = g.renderer.getSize(new THREE.Vector2());
    cam.aspect = size.x / size.y;
    // 縦持ちは横が狭いので引いて撮る
    const wide = cam.aspect < 1 ? Math.min(1.9, 0.85 / cam.aspect) : 1;
    const big = Math.max(1, a.preySize / 2.4);

    hero.position.set(0, 0, -3.6);
    hero.rotation.set(0, 0, 0);
    hero.scale.setScalar(1);
    prey.position.set(0, 0, 1.4);
    prey.rotation.set(0, Math.PI, 0);
    prey.scale.setScalar(1);
    hb.position.set(0, Math.sin(t * 5) * 0.03, 0);
    hb.rotation.set(0, 0, 0);
    hb.scale.setScalar(1);
    pb.position.set(0, Math.sin(t * 3.2) * 0.05, 0);
    pb.rotation.set(0, Math.sin(t * 1.7) * 0.18, 0);
    pb.scale.setScalar(1);
    if (base.move === 'snatch') prey.position.y = 1.5 + Math.sin(t * 4) * 0.15;

    let fov = 44;
    if (p < 0.22) {
      // 発見: 獲物を低い位置からゆっくり寄る
      const u = smooth(p / 0.22);
      cam.position.set(3.4 - u * 1.2, 0.55 + prey.position.y, 1.4 + (4.6 - u * 1.4) * big);
      look.set(0, prey.position.y + prey.userData.height * 0.45, 1.4);
    } else if (p < 0.42) {
      // 接近: 背後から追い、動きの型ごとに飛び込む
      const u = (p - 0.22) / 0.2;
      const e = u * u;
      hero.position.z = -3.6 + e * 3.7;
      if (base.move === 'pounce' || base.move === 'drag') hero.position.y = Math.sin(clamp01((u - 0.45) / 0.55) * Math.PI) * 1.5;
      if (base.move === 'snatch') hero.position.y = e * 1.6;
      if (base.move === 'flip') hb.rotation.x = smooth(u) * 0.32;
      if (base.move === 'clash') prey.position.z = 1.4 - e * 0.9;
      pb.rotation.x = -smooth(u * 2) * 0.22;
      pb.position.x = Math.sin(t * 42) * 0.05 * u;
      cam.position.set(1.9, 1.7 + hero.position.y * 0.6, hero.position.z - 3.6);
      look.set(0, 0.8 + prey.position.y * 0.6, 1.2);
      fov = 46 + e * 16;
    } else if (p < 0.68) {
      // 捕食: 衝撃で一瞬止め、引き寄せて噛み砕く
      const u = (p - 0.42) / 0.26;
      const hit = clamp01((u - 0.12) / 0.88);
      const chew = Math.sin(hit * Math.PI * 6);
      hero.position.z = 0.1;
      if (base.move === 'snatch') hero.position.y = 1.5 * (1 - smooth(hit * 1.4));
      if (base.move === 'drag') {
        hero.position.z = 0.1 - smooth(hit) * 2.4;
        hero.position.x = Math.sin(hit * 22) * 0.12;
      }
      hb.rotation.x = Math.abs(chew) * 0.2;
      hb.scale.set(1 + Math.abs(chew) * 0.07, 1 - Math.abs(chew) * 0.08, 1);
      const pull = smooth(hit);
      const mouthZ = hero.position.z + 1.15;
      prey.position.set(Math.sin(t * 55) * 0.1 * (1 - pull), THREE.MathUtils.lerp(prey.position.y, hero.position.y + 0.55, pull), THREE.MathUtils.lerp(1.4, mouthZ, pull));
      if (base.move === 'flip') {
        prey.position.y += Math.sin(clamp01(hit * 1.6) * Math.PI) * 2.1;
        pb.rotation.z = smooth(hit * 1.6) * Math.PI;
      } else {
        pb.rotation.z = Math.sin(hit * 26) * 0.5 * (1 - pull);
      }
      prey.scale.setScalar(Math.max(0.001, 1 - smooth((hit - 0.25) / 0.75)));
      const shake = (1 - hit) * 0.28 + Math.abs(chew) * 0.05;
      const ang = 1.35 - u * 0.5;
      cam.position.set(Math.sin(ang) * 6 + Math.sin(t * 71) * shake, 1.9 + Math.cos(t * 63) * shake, hero.position.z + 0.7 + Math.cos(ang) * 6);
      look.set(0, 0.9 + hero.position.y * 0.5, hero.position.z + 0.7);
      fov = 48 - Math.min(1, u * 3) * 8;
      const chomps = Math.floor(clamp01(hit) * 3 + 0.999);
      if (chomps > a.chomps) {
        a.chomps = chomps;
        g.soundManager?.playChomp(a.ratio > 0.9);
      }
    } else {
      // 味わう: 主人公のまわりを回りながら、体がひと回り脈打つ
      const u = (p - 0.68) / 0.32;
      const e = smooth(u);
      hero.position.z = base.move === 'drag' ? -2.3 : 0.1;
      prey.scale.setScalar(0.001);
      hero.scale.setScalar(1 + Math.sin(clamp01(u * 2.2) * Math.PI) * 0.16 + e * 0.08);
      hb.rotation.x = -Math.sin(clamp01(u * 1.5) * Math.PI) * 0.22;
      const ang = 0.9 - u * 1.7;
      const dist = 4.6 + e * 1.2;
      cam.position.set(Math.sin(ang) * dist, 0.8 + e * 1.6, hero.position.z + Math.cos(ang) * dist);
      look.set(0, 1.0, hero.position.z);
    }

    // 衝撃の輪と飛び散る欠片
    const since = t - a.duration * 0.45;
    ring.visible = since > 0 && since < 0.8;
    if (ring.visible) {
      ring.position.set(0, 0.06, 0.8);
      ring.scale.setScalar(0.5 + since * 7);
      ring.material.opacity = 1 - since / 0.8;
    }
    bits.forEach((m, i) => {
      const life = since - (i % 3) * 0.22;
      m.visible = life > 0 && life < 1.9;
      if (!m.visible) return;
      const dir = rand(i + 41) * Math.PI * 2;
      const speed = 1.2 + rand(i + 43) * 3.6;
      const float = base.theme === 'sky' ? 1.6 : 6.5;
      m.position.set(Math.cos(dir) * speed * life, Math.max(0.05, 1 + (2 + rand(i + 47) * 4) * life - float * life * life), 0.9 + Math.sin(dir) * speed * life);
      m.rotation.set(life * 9 + i, life * 7, i);
      m.scale.setScalar(Math.max(0.05, 1 - life / 1.9));
    });

    // 画面に収める(縦持ちは引く)
    // 引きすぎると主役が豆粒になり舞台の外へ出るので倍率に上限を置く
    cam.position.sub(look).multiplyScalar(Math.min(1.9, wide * (p < 0.68 ? Math.sqrt(big) : 1))).add(look);
    cam.position.y = Math.max(0.25, cam.position.y);
    cam.fov = fov;
    cam.updateProjectionMatrix();
    cam.lookAt(look);
    // カメラと被写体の間(とカメラの真横)に入る背景物は隠す
    const dx = look.x - cam.position.x;
    const dz = look.z - cam.position.z;
    const len2 = dx * dx + dz * dz || 1;
    for (const m of a.scene.userData.scenery) {
      const k = clamp01(((m.position.x - cam.position.x) * dx + (m.position.z - cam.position.z) * dz) / len2);
      const d = Math.hypot(m.position.x - cam.position.x - dx * k, m.position.z - cam.position.z - dz * k);
      // 被写体より奥は背景として残し、手前側は画角に入る幅まで隠す
      const front = k < 0.999;
      m.visible = !front || d > 3.4 + Math.sqrt(len2) * 0.3;
      for (const w of m.userData.windows || []) w.visible = m.visible;
    }
    g.renderer.render(a.scene, cam);

    const beat = p < 0.3 ? 0 : p < 0.68 ? 1 : 2;
    if (beat !== a.beat) {
      a.beat = beat;
      const line = this.el.querySelector('.fe-line');
      line.textContent = a.lines[beat];
      line.style.animation = 'none';
      void line.offsetWidth;
      line.style.animation = '';
      if (beat === 2) g.soundManager?.playStageUp();
    }
    this.el.querySelector('.fe-card').classList.toggle('show', p >= 0.68);
    this.el.querySelector('.fe-flash').style.opacity = String(since > -0.02 && since < 0.35 ? 0.85 * (1 - Math.max(0, since) / 0.35) : 0);
  }

  finish() {
    const a = this.active;
    if (!a) return;
    const g = this.game;
    this.active = null;
    a.scene.traverse((o) => {
      // 複製した昆虫モデルは本体と形・材質を共有するので、ステージ側だけ破棄する
      if (o.parent === a.scene && o.isMesh) o.geometry.dispose();
    });
    a.scene.background?.dispose?.();
    g.renderer.toneMappingExposure = a.exposure;
    if (!this.queue.length) {
      this.el.classList.add('hidden');
      document.body.classList.remove('first-eat-playing');
      g.lastTime = performance.now();
      g.renderer.render(g.scene, g.camera);
    }
  }
}
