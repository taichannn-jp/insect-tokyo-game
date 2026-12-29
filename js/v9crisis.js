// V9 追記8・9: 段階ごとの報道、緊急事態、国の対応、残っているもの、最終防衛、海外部隊とエンディング。
import * as THREE from 'three';
import { voxelMesh, buildVoxelCar } from './v8voxel.js';
import { orbit } from './v9cine.js';

// 地方の象徴は近づくまで建物が登録されないので、位置はここで持つ
const SITES = { 東京タワー: [10, 50], 東京スカイツリー: [142, -88], 札幌時計台: [760, -1560], 名古屋城: [-980, 260], 大阪城: [-1520, 380], 福岡タワー: [-2780, 720], 首里城: [-2760, 2060] };
export const LANDMARKS = ['東京タワー', '東京スカイツリー', '札幌時計台', '名古屋城', '大阪城', '福岡タワー', '首里城'];
const FINAL = '国会議事堂';
const REVEAL_AT = 5; // これだけ失われると最後の砦が現れる

/** 段階: 1目撃 2捕食 3車 4緊急事態 5ランドマーク 6海外部隊 */
const NEWS = {
  1: { ticker: '速報　各地で「巨大な虫」の目撃通報', head: 'ニュース 巨大昆虫の目撃', lines: ['「信じられない大きさの虫がいる」と通報が相次いでいます。', '警察は映像の確認を急いでいます。'], resp: '警察が周辺の見回りを始めた。' },
  2: { ticker: '速報　巨大昆虫に人が襲われる　被害確認', head: 'ニュース 人が食べられた', lines: ['巨大昆虫が人を捕食したとの通報がありました。', '目撃者「一瞬でした。声も出なかった」'], resp: '政府は対策本部を設置。パトカーが集結している。' },
  3: { ticker: '速報　車両が次々に破壊　道路は通行止め', head: 'ニュース 車が壊された', lines: ['走行中の車が襲われ、大破しました。', '車内への避難は安全ではありません。外出を控えてください。'], resp: '自衛隊に出動要請。装甲車両が街へ入った。' },
  4: { ticker: '緊急事態宣言　直ちに避難してください', head: '緊急事態宣言', lines: ['政府はただいま、緊急事態を宣言しました。', '建物の倒壊が始まっています。地下へ避難してください。'], resp: '自衛隊が防衛出動。戦車と攻撃ヘリが展開する。' }
};

export class Crisis {
  constructor(v9) {
    this.v9 = v9;
    this.game = v9.game;
    const hud = (this.hud = document.createElement('div'));
    hud.id = 'v9-alert';
    hud.className = 'hidden';
    hud.innerHTML = '<div class="a-band"><span>緊急事態宣言 発令中</span></div><div class="a-left hidden"></div>';
    const tint = (this.tint = document.createElement('div'));
    tint.id = 'v9-tint';
    document.body.append(tint, hud);
    this.after = document.createElement('div');
    this.after.id = 'v9-after';
    this.after.className = 'hidden';
    this.after.innerHTML = '<p>THE END</p><button type="button" data-a="go">この世界を続ける</button><button type="button" data-a="abroad">海を渡る</button><button type="button" data-a="title">タイトルへ</button>';
    document.body.appendChild(this.after);
    this.after.addEventListener('click', (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (!a) return;
      this.after.classList.add('hidden');
      if (a === 'title') this.game.returnToTitle();
      if (a === 'abroad') this.v9.overseas.travel();
    });
  }

  /** 追記8: 緊急事態では空と光が赤く濁り、街のあちこちから煙が上がる */
  _mood(dt) {
    const g = this.game;
    const w = g.worldManager;
    if (!this.emergency) return;
    if (!this.sky) {
      const cv = document.createElement('canvas');
      cv.width = 4;
      cv.height = 128;
      const c = cv.getContext('2d');
      const grad = c.createLinearGradient(0, 0, 0, 128);
      grad.addColorStop(0, '#2a1a24');
      grad.addColorStop(0.55, '#9a3f2c');
      grad.addColorStop(1, '#d98a4a');
      c.fillStyle = grad;
      c.fillRect(0, 0, 4, 128);
      this.sky = new THREE.CanvasTexture(cv);
      this.sky.colorSpace = THREE.SRGBColorSpace;
    }
    if (g.scene.background !== this.sky) {
      this.daySky = g.scene.background;
      g.scene.background = this.sky;
    }
    if (w.skyDome) w.skyDome.visible = false;
    g.scene.fog?.color.setHex(0x8a4a3a);
    w.dirLight?.color.setHex(0xff9a6a);
    w.hemiLight?.color.setHex(0xc9756a);
    if (!this.smoke) {
      const geo = new THREE.IcosahedronGeometry(1, 0);
      const mat = new THREE.MeshBasicMaterial({ color: 0x2b2626, transparent: true, opacity: 0.62, depthWrite: false });
      this.smoke = new THREE.InstancedMesh(geo, mat, 6 * 9);
      this.smoke.frustumCulled = false;
      this.smokeAt = [];
    }
    if (!this.smoke.parent) this.unitRoot.add(this.smoke);
    const p = g.player.position;
    const o = (this.dummy ||= new THREE.Object3D());
    for (let i = 0; i < 6; i++) {
      let col = this.smokeAt[i];
      // 火の手は固定。遠く離れたら今いる場所の周りに立て直す
      if (!col || Math.hypot(col.x - p.x, col.z - p.z) > 260) {
        const a = (i / 6) * Math.PI * 2 + 0.4;
        const r = 55 + (i % 3) * 30;
        col = this.smokeAt[i] = { x: p.x + Math.sin(a) * r, z: p.z + Math.cos(a) * r };
      }
      for (let k = 0; k < 9; k++) {
        const u = (this.time * 0.07 + k / 9) % 1;
        o.position.set(col.x + u * u * 18, 2 + u * 55, col.z + Math.sin(u * 7 + i) * 2);
        // レンズのすぐ前の煙は画面を板のように塞ぐので出さない
        o.scale.setScalar(o.position.distanceTo(g.camera.position) < 12 + u * 16 ? 0 : 2 + u * 8);
        o.rotation.set(k, i + u, 0);
        o.updateMatrix();
        this.smoke.setMatrixAt(i * 9 + k, o.matrix);
      }
    }
    this.smoke.instanceMatrix.needsUpdate = true;
  }

  _clearMood() {
    const g = this.game;
    if (this.daySky !== undefined) {
      g.scene.background = this.daySky;
      this.daySky = undefined;
      const w = g.worldManager;
      if (w.skyDome) w.skyDome.visible = true;
      g.scene.fog?.color.setHex(0x9bc5e8);
      w.setTimeOfDay(g.gameHour);
    }
    this.smoke?.removeFromParent();
    this.smokeAt = [];
  }

  reset() {
    this.endSea();
    this._clearMood();
    this.level = 0;
    this.emergency = false;
    this.seen = {};
    this.asking = {};
    this.lost = new Set();
    this.eaten = 0;
    this.cars = 0;
    this.buildings = 0;
    this.ended = false;
    this.time = 0;
    this.pollAt = 0;
    this.announceAt = 0;
    this.units = [];
    this.shells = [];
    this.fortress = null;
    const world = this.game.worldManager;
    world.restoreDestructibles();
    for (const b of world.destructibleBuildings) b.v9Counted = b.v9Dead = false;
    this.last = null;
    this.listAt = 0;
    // 最後の砦は、現れるまで見えず当たりもない状態に戻す
    for (const item of this.items || []) {
      item.state = 'collapsed';
      item.v9Dead = true;
      item.mesh.visible = false;
    }
    this.hud.className = 'hidden';
    this.tint.classList.remove('on');
    document.body.classList.remove('v9-emergency');
    this.after.classList.add('hidden');
    if (this.unitRoot) this.unitRoot.removeFromParent();
    this.unitRoot = new THREE.Group();
    this.unitRoot.name = 'v9-units';
    this.game.scene.add(this.unitRoot);
  }

  /** 捕食した相手(prey.onPreyEaten) */
  onEaten(ent) {
    if (ent.subType === 'human') {
      this.eaten += 1;
      this.raise(2, ent.position, true);
    } else if (ent.category === 'cars' || ent.category === 'trucks') {
      this.cars += 1;
      this.raise(3, ent.position);
    }
  }

  raise(level, pos, report = false) {
    if (level <= this.level || this.seen[level] || this.asking[level]) return;
    const at = pos.clone();
    // 目撃の第一報は、通報度が上がっていれば通報済み
    if (level === 1 && this.v9.desk.heard) return this._raise(level, at, report);
    this.asking[level] = true;
    const ok = this.v9.desk.report({
      pos: at,
      loud: level >= 3,
      run: () => {
        this.asking[level] = false;
        this._raise(level, at, report);
      },
      cancel: () => (this.asking[level] = false)
    });
    if (!ok) this.asking[level] = false;
  }

  _raise(level, at, report) {
    if (level <= this.level || this.seen[level]) return;
    this.seen[level] = true;
    this.level = level;
    const n = NEWS[level];
    if (!n) return;
    if (level >= 4) this.emergency = true;
    const shots = [];
    if (report) {
      this.v9.voice.push('目撃者', 'もしもし警察ですか！ 人が、虫に食べられた！', 2);
      const who = this.game.preyManager.entities.find((e) => e.alive && e.subType === 'human' && !e.life?.hidden && e.position.distanceTo(at) < 60);
      const c = who ? who.position : at;
      shots.push({ dur: 2.4, cam: orbit({ x: c.x, y: c.y + 4, z: c.z }, [24, 5, 0.4], [18, 4, -0.1], 46), head: '110番通報', cap: '「虫です！ 虫が人を……早く来てください！」', voice: 'c110' });
    }
    shots.push(
      { dur: 2.4, studio: true, head: n.head, cap: n.lines[0], voice: `c${level}a` },
      { dur: 3.4, cam: orbit(at, [70, 44, 0.2], [44, 26, 1.3], 50), head: n.head, cap: n.lines[1], voice: `c${level}b` }
    );
    const topic = level === 2 ? 'victim' : level === 3 ? 'car' : level === 4 ? 'army' : null;
    this.v9.desk.full(topic, { id: `news${level}`, style: 'news', tag: 'LIVE', ticker: n.ticker, shots, onEnd: () => this.v9.voice.push('', n.resp, 2) }, { official: true });
    // 自衛隊が動く場面だけ、官邸の様子をはさむ
    if (level === 3) this.v9.films.kantei(3);
    if (level === 4) {
      this.v9.films.kantei(4);
      this.v9.films.sortie();
    }
    if (level >= 2) this._deploy(level);
  }

  /* ── 国の対応 ── */
  _deploy(level) {
    const g = this.game;
    const p = g.player.position;
    const kinds = level === 2 ? ['police', 'police', 'police'] : level === 3 ? ['police', 'apc', 'apc'] : ['tank', 'tank', 'tank', 'heli', 'heli'];
    kinds.forEach((kind) => {
      if (this.units.length >= 10) return;
      const a = (this.units.length / 10) * Math.PI * 2;
      // 実寸の地図では、距離と兵器の大きさを m × K で置く
      const K = g.worldManager.K || 1;
      const r = g.worldManager.isGeo ? 40 * K + g.player.worldScale * 2 : 40 + g.player.worldScale * 2;
      let mesh;
      if (kind === 'police') {
        mesh = buildVoxelCar('sedan', 0x111827);
        mesh.scale.setScalar(3.6);
      } else {
        const olive = 0x4d5b32;
        const boxes = kind === 'heli'
          ? [[0, 0, 0, 2.6, 2.4, 6, olive, 0.5], [0, 0.8, -5, 0.8, 0.8, 5, olive, 0.4], [0, 2.6, 0, 11, 0.15, 0.5, 0x1f2430, 0.5], [0, 2.6, 0, 0.5, 0.15, 11, 0x1f2430, 0.5]]
          : [[-2, 0, 0, 1.2, 1.2, 7, 0x26301c, 0.6], [2, 0, 0, 1.2, 1.2, 7, 0x26301c, 0.6], [0, 0.6, 0, 4, 1.6, 6.4, olive, 0.6], [0, 2.2, -0.4, 2.6, 1.2, 3, olive, 0.5], ...(kind === 'tank' ? [[0, 2.5, 3, 0.45, 0.45, 4.4, 0x26301c, 0.4]] : [])];
        mesh = voxelMesh(`v9unit-${kind}`, boxes, 1);
      }
      if (g.worldManager.isGeo) {
        const box = new THREE.Box3().setFromObject(mesh).getSize(new THREE.Vector3());
        const real = { police: 4.5, apc: 6.5, tank: 9, heli: 16 }[kind];
        mesh.scale.multiplyScalar((real * K) / Math.max(box.x, box.z));
      }
      let x = p.x + Math.sin(a) * r;
      let z = p.z + Math.cos(a) * r;
      const unit = { kind, mesh, a, cool: 3 + this.units.length * 0.7 };
      if (kind !== 'heli') {
        // 地上の車両は道路からしか来ない。近くに道が無ければ出さない
        const traffic = g.worldManager.traffic;
        if (traffic.spotNear) {
          const spot = traffic.spotNear(x, z);
          if (!spot) return;
          mesh.position.set(spot.x, spot.y, spot.z);
          this.unitRoot.add(mesh);
          unit.v = traffic.addVehicle(mesh, {
            max: 9,
            goal: () => g.player.position,
            stopFor: () => Math.hypot(g.player.position.x - mesh.position.x, g.player.position.z - mesh.position.z) < 22 * K + g.player.worldScale
          });
          this.units.push(unit);
          return;
        }
        const near = traffic.net.nearest(x, z);
        if (near.d > 260) return;
        const span = near.road.a1 - near.road.a0;
        const slot = this.units.length * 17;
        const along = near.road.a0 + (((near.along - near.road.a0 + slot) % (span - 16)) + 8);
        x = near.road.axis === 'x' ? along : near.road.c;
        z = near.road.axis === 'x' ? near.road.c : along;
        mesh.position.set(x, near.road.y ?? 0, z);
        this.unitRoot.add(mesh);
        unit.v = traffic.addVehicle(mesh, {
          roadId: near.road.id,
          max: 9,
          len: 8,
          goal: () => g.player.position,
          // 主人公の近くまで来たら止まって構える
          stopFor: () => Math.hypot(g.player.position.x - mesh.position.x, g.player.position.z - mesh.position.z) < 22 + g.player.worldScale
        });
        if (g.worldManager.traffic.net.road(near.road.id)) unit.v.roadId = null;
      } else {
        mesh.position.set(x, 0, z);
        this.unitRoot.add(mesh);
      }
      this.units.push(unit);
    });
  }

  _updateUnits(dt) {
    const g = this.game;
    const p = g.player;
    const K = g.worldManager.isGeo ? g.worldManager.K : 1;
    for (const u of this.units) {
      const m = u.mesh;
      const keep = 26 * K + p.worldScale * 2.2;
      if (u.kind === 'heli') {
        u.a += dt * 0.35;
        // 時々、機銃を撃つために降りてくる。そこが食らいつく機会
        const dive = THREE.MathUtils.clamp(Math.sin(u.a * 2.3) * 2 - 0.6, 0, 1);
        const radius = keep * (1 - dive * 0.7);
        const low = p.position.y + p.worldScale * 0.6 + 2 * K;
        m.position.set(p.position.x + Math.sin(u.a) * radius, THREE.MathUtils.lerp(p.position.y + p.worldScale * 2 + 16 * K, low, dive), p.position.z + Math.cos(u.a) * radius);
        m.rotation.y = u.a + Math.PI / 2;
      } else {
        // 走行は道路網(roads.js)。ここでは高さと距離だけ見る
        const d = Math.hypot(p.position.x - m.position.x, p.position.z - m.position.z) || 1;
        const h = g.worldManager.v8.heightAt(m.position.x, m.position.z);
        m.position.y = g.worldManager.isGeo ? h : Math.max(0, h);
        // 大きな虫は踏み潰せる
        if (d < p.worldScale * 0.9 && p.stageObj.stage >= 5) {
          u.dead = true;
          g.juiceManager?.spawnPredationBurst(m.position, 3, 18, [0xf97316, 0x78716c]);
          g.soundManager?.playBuildingCrash(p.speciesId);
          this.v9.voice.push('無線', 'こちら一号車、踏み潰された！ 後退する！', 2);
        }
      }
      u.cool -= dt;
      if (u.cool <= 0 && (u.kind === 'tank' || u.kind === 'heli') && !p.isUnderground) {
        u.cool = 6;
        const from = m.position.clone().add(new THREE.Vector3(0, 3 * K, 0));
        // 小さな虫を狙う砲弾は、虫から見ると遠くに落ちる
        const spread = g.worldManager.isGeo ? 3 * K : 14;
        const to = p.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * spread, p.worldScale * 0.4, (Math.random() - 0.5) * spread));
        const mesh = new THREE.Mesh(new THREE.SphereGeometry(g.worldManager.isGeo ? 0.15 * K : 0.5, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffb03a }));
        this.unitRoot.add(mesh);
        this.shells.push({ mesh, from, to, t: 0 });
      }
    }
    this.units = this.units.filter((u) => !u.dead || (u.mesh.removeFromParent(), u.ent && this.v9.director.retire(u.ent), u.v && g.worldManager.traffic.removeVehicle(u.v), false));
    for (const s of this.shells) {
      s.t += dt / 1.1;
      s.mesh.position.lerpVectors(s.from, s.to, Math.min(1, s.t));
      s.mesh.position.y += Math.sin(Math.min(1, s.t) * Math.PI) * 6 * K;
      if (s.t >= 1) {
        s.done = true;
        s.mesh.removeFromParent();
        g.juiceManager?.spawnPredationBurst(s.to, 2 * Math.max(1, K / 8), 10, [0xfbbf24, 0x57534e]);
        this.v9.war.blast(s.to, 3 * K, 45, '砲弾');
        // 着弾点から動いていれば避けられる。当たっても体力は1割未満にはしない
        if (p.position.distanceTo(s.to) < p.worldScale * 1.2 + 1) p.hp = Math.max(p.maxHp * 0.1, p.hp - p.maxHp * 0.04);
      }
    }
    this.shells = this.shells.filter((s) => !s.done);
  }

  /* ── 壊れたもの ── */
  _poll() {
    const g = this.game;
    const w = g.worldManager;
    let count = 0;
    for (const b of w.destructibleBuildings) {
      if ((b.category || 'building') !== 'building' || b.state !== 'collapsed' || b.v9Dead) continue;
      count += 1;
      const name = LANDMARKS.find((n) => b.name.startsWith(n)) || (b.v9Fortress ? FINAL : null);
      if (name && !this.lost.has(name)) this._landmarkFall(name, b);
      if (!b.v9Counted) {
        b.v9Counted = true;
        this.last = b;
      }
    }
    const fresh = count > this.buildings;
    this.buildings = count;
    if (!fresh || !this.last) return;
    const b = this.last;
    const at = new THREE.Vector3(b.x, b.base || 0, b.z);
    if (!this.seen.firstBuilding) {
      this.seen.firstBuilding = true;
      this._fallClip('firstBuilding', at, b.height, `${b.name}が倒壊`, '「ビルが、ビルが倒れます！」', 'fall');
      this.raise(4, at);
    }
    for (const n of [5, 20, 60]) {
      if (count >= n && !this.seen[`b${n}`]) {
        this.seen[`b${n}`] = true;
        this._fallClip(`b${n}`, at, b.height, `倒壊した建物 ${n}棟を超える`, n >= 60 ? '「この国の街並みが、消えていきます」' : '「被害は広がり続けています」', `fall${n}`);
      }
    }
  }

  _fallClip(id, at, h, head, cap, voice, official = false) {
    const d = Math.max(36, h * 2);
    this.v9.desk.full('building', {
      id, style: 'news', tag: 'LIVE', ticker: head,
      shots: [
        { dur: 2.8, cam: orbit(at, [d, h * 0.7 + 8, 0.5], [d * 0.7, h * 0.5 + 5, 1.2], 50), head, cap, voice },
        { dur: 2.4, cam: orbit(at, [d * 0.55, 4, 2.6], [d * 1.4, h + 18, 3.2], 52), head, cap: '通行人「逃げて！ こっちに来る！」' }
      ]
    }, { pos: at, official });
  }

  _landmarkFall(name, b) {
    this.lost.add(name);
    const at = new THREE.Vector3(b.x, b.base || 0, b.z);
    if (name === FINAL) {
      this._fallClip('final-fall', at, b.height, `${FINAL}、陥落`, '「……この放送も、ここまでかもしれません」', 'diet', true);
      this._ending();
      return;
    }
    const left = LANDMARKS.length - this.lost.size;
    this._fallClip(`lm-${name}`, at, b.height, `${name}が壊された`, `「${name}が……崩れていく」　日本に残る象徴はあと${left}`, `lm${LANDMARKS.indexOf(name)}`, true);
    this.v9.voice.push('人々', `嘘だろ、${name}が……。`, 2);
    this.emergency = true;
    this.level = Math.max(this.level, 5);
    if (this.lost.size >= REVEAL_AT && !this.fortress) this._revealFortress();
  }

  _revealFortress() {
    const w = this.game.worldManager;
    // 実寸の地図では、今いる場所の少し北に砦を構える
    const here = this.game.player.position;
    const K = w.isGeo ? w.K : 1;
    const p = w.isGeo ? { x: Math.round(here.x - 20 * K), z: Math.round(here.z - 70 * K) } : { x: -40, z: -34 };
    let item = w.destructibleBuildings.find((b) => b.v9Fortress);
    if (!item) {
      const g = new THREE.Group();
      g.position.set(p.x, w.isGeo ? w.height(p.x, p.z) : 0, p.z);
      const boxes = [[0, 0, 0, 30, 7, 12, 0xd6d3c4, 1.5], [-10, 7, 0, 8, 4, 10, 0xc9c5b4, 1.2], [10, 7, 0, 8, 4, 10, 0xc9c5b4, 1.2], [0, 7, 0, 9, 12, 9, 0xd6d3c4, 1.2], [0, 19, 0, 6, 3, 6, 0xbfbaa8, 1], [0, 22, 0, 3.5, 3, 3.5, 0xbfbaa8, 0.8], [0, 25, 0, 1, 2, 1, 0x8b8674, 0.5]];
      for (let x = -13; x <= 13; x += 2.6) boxes.push([x, 1.5, 6.1, 1, 3.6, 0.2, 0x4a4636, 0.5]);
      g.add(voxelMesh('v9diet', boxes, 1));
      w.rootGroup.add(g);
      g.scale.setScalar(K);
      item = w.registerDestructibleBuilding(g, p.x, p.z, 30 * K, 12 * K, 27 * K, FINAL, 1400, { isLandmark: true });
      item.v9Fortress = true;
      (this.items ||= []).push(item);
    }
    item.v9Dead = false;
    item.state = 'pristine';
    item.hp = item.maxHp;
    item.mesh.visible = true;
    this.fortress = item;
    const at = new THREE.Vector3(p.x, w.isGeo ? w.height(p.x, p.z) : 0, p.z);
    this.v9.cine.play({
      id: 'fortress', style: 'news', tag: 'LIVE', ticker: '全部隊、国会議事堂へ集結',
      shots: [
        { dur: 3.2, cam: orbit(at, [90, 50, -0.4], [52, 24, 0.3], 50), head: '最後の砦', cap: '残った部隊はすべて、国会議事堂に集まりました。', voice: 'fortress' },
        { dur: 2.8, cam: orbit(at, [34, 6, 0.9], [44, 30, 0.2], 46), head: '最後の砦', cap: '「ここを失えば、この国に守るものはありません」' }
      ]
    });
  }

  /* ── エンディング ── */
  _ending() {
    if (this.ended) return;
    this.ended = true;
    this.v9.overseas.unlock();
    this.v9.director.trigger('space.ending');
    this.level = 6;
    const g = this.game;
    const sea = new THREE.Vector3(470, 1, 420);
    const fleet = new THREE.Group();
    fleet.visible = false;
    g.scene.add(fleet);
    this.fleet = fleet;
    // 海の上の場面では陸の街を隠す(水面から家が突き出て、街が水没して見えるため)
    const toSea = () => {
      if (this.landHidden) return;
      this.landHidden = g.scene.children.filter((o) => o !== fleet && o.visible && !o.isLight);
      for (const o of this.landHidden) o.visible = false;
      fleet.visible = true;
    };
    const water = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshLambertMaterial({ color: 0x1d4e73 }));
    water.rotation.x = -Math.PI / 2;
    water.position.copy(sea).setY(0.6);
    fleet.add(water);
    const ship = voxelMesh('v9ship', [[0, 0, 0, 10, 5, 44, 0x6b7280, 2], [0, 5, -4, 8, 4, 12, 0x9ca3af, 1.5], [0, 9, -4, 3, 6, 3, 0x4b5563, 1], [0, 5.5, 14, 3, 2, 4, 0x4b5563, 1], [0, 6, 19, 0.8, 0.8, 8, 0x374151, 0.6]], 1);
    for (let i = 0; i < 9; i++) {
      const s = ship.clone();
      s.position.set(sea.x + 70 + (i % 3) * 36, 0.6, sea.z - 90 + i * 22);
      s.rotation.y = -Math.PI / 2;
      fleet.add(s);
    }
    const jets = [];
    const jet = voxelMesh('v9jet', [[0, 0, 0, 1.6, 1.4, 9, 0x94a3b8, 0.6], [0, 0.4, -0.6, 9, 0.4, 2.4, 0x64748b, 0.5], [0, 1.2, -4, 0.4, 2.2, 1.6, 0x64748b, 0.4]], 1);
    for (let i = 0; i < 7; i++) {
      const j = jet.clone();
      j.userData.base = new THREE.Vector3(sea.x + 120 + i * 14, 34 + (i % 3) * 7, sea.z - 40 + i * 13);
      j.rotation.y = -Math.PI / 2;
      fleet.add(j);
      jets.push(j);
    }
    // 海に立つ巨大な主人公(表示だけ拡大し、ゲーム内の状態は変えない)
    // 突進コーン等の能力エフェクトは複製しない(表示すると主人公を黄色い塊が覆う)
    const hero = g.player.mesh.clone(true);
    const fx = g.player.mesh.children.indexOf(g.player.effectGroup);
    if (fx >= 0) hero.remove(hero.children[fx]);
    hero.visible = true;
    hero.position.set(sea.x, 2, sea.z);
    hero.rotation.set(0, Math.PI / 2, 0);
    hero.scale.setScalar(16);
    fleet.add(hero);
    const fly = (t) => jets.forEach((j) => j.position.copy(j.userData.base).setX(j.userData.base.x - t * 26));
    const h = { x: sea.x, y: 8, z: sea.z };
    const name = g.player.spec.name;
    this.v9.cine.play({
      id: 'ending', style: 'ending', tag: '最終章',
      shots: [
        { dur: 4, cam: orbit({ x: sea.x + 80, y: 6, z: sea.z }, [180, 80, 2.4], [120, 40, 1.9], 52), head: '海外部隊、到着', cap: '日本の次は、世界の番だと誰もが知っていた。', narrate: '日本の次は、世界の番だと誰もが知っていた。', enter: () => (toSea(), fly(0)), tick: fly },
        { dur: 3.6, cam: orbit(h, [30, 3, 1.9], [44, 12, 1.3], 46), head: '海の上', cap: `${name}は、海へ踏み出した。`, narrate: `${name}は、海へ踏み出した。`, tick: fly },
        { dur: 3.6, cam: orbit(h, [60, 18, -2.0], [95, 34, -1.6], 52), head: '対峙', cap: '艦砲が火を噴く。翅が、大きく広がる。', narrate: '艦砲が火を噴く。翅が、大きく広がる。', tick: (t) => (fly(t), (hero.position.y = 2 + t * 2.4)) },
        { dur: 4, cam: orbit(h, [70, 20, -1.6], [240, 110, -0.8], 55), head: '海の向こうへ', cap: '小さな一匹だったことを、もう誰も覚えていない。', narrate: '小さな一匹だったことを、もう誰も覚えていない。', tick: (t) => (hero.position.x = sea.x + t * 18) },
        { dur: 18, cam: orbit(h, [240, 110, -0.8], [300, 150, 0.2], 55), roll: [
          ['昆虫ワールド', 'INSECT WORLD'],
          ['主演', name],
          ['この旅で', `食べた人　${this.eaten}`, `壊した車　${this.cars}`, `倒れた建物　${this.buildings}`, `失われた象徴　${this.lost.size}`],
          ['出演', ...[...this.v9.voice.people.values()].slice(0, 12).map((p) => `${p.name}　${p.job}`)],
          ['残ったもの', ...(LANDMARKS.filter((n) => !this.lost.has(n)).concat('地下の道', '小さな虫たち'))],
          ['おわり']
        ] }
      ],
      onEnd: () => {
        this.endSea();
        this.after.classList.remove('hidden');
      }
    });
  }

  /** 海の場面を片付けて陸を戻す(EDの終了・途中でタイトルへ戻る場合の両方) */
  endSea() {
    for (const o of this.landHidden || []) o.visible = true;
    this.landHidden = null;
    this.fleet?.removeFromParent();
    this.fleet = null;
  }

  update(dt) {
    const g = this.game;
    const p = g.player;
    const soc = g.societyManager;
    this.time += dt;
    // 追記9: 車を食える大きさになったら、隠れようがないので解除されない
    if (p.stageObj.stage >= 5 && !this.seen[4] && !this.ended) {
      this.raise(4, p.position);
    }
    if (p.stageObj.stage >= 5) this.emergency = true;
    if (soc) soc.emergencyLock = this.emergency;
    if (this.emergency && soc) {
      soc.wantedScore = 100;
      soc.wantedLevel = 5;
    }
    if (!this.seen[1] && ((soc?.wantedLevel || 1) >= 2 || this.v9.life.tierShown >= 2)) this.raise(1, p.position);
    if (this.time >= this.pollAt) {
      this.pollAt = this.time + 0.5;
      this._poll();
    }
    this._mood(dt);
    this._updateUnits(dt);
    this.hud.classList.toggle('hidden', !this.emergency && !this.lost.size);
    this.hud.firstChild.classList.toggle('hidden', !this.emergency);
    this.tint.classList.toggle('on', this.emergency);
    document.body.classList.toggle('v9-emergency', this.emergency);
    // 残りが少なくなったら、まだ壊れていないものを方角つきで出す
    const list = this.hud.lastChild;
    const show = this.lost.size >= 3 && !this.ended;
    list.classList.toggle('hidden', !show);
    if (show && this.time >= (this.listAt || 0)) {
      this.listAt = this.time + 1;
      const rest = this.fortress
        ? [this.fortress]
        : LANDMARKS.filter((n) => !this.lost.has(n))
            .map((name) => ({ name, x: SITES[name][0], z: SITES[name][1] }))
            .sort((a, b) => Math.hypot(a.x - p.position.x, a.z - p.position.z) - Math.hypot(b.x - p.position.x, b.z - p.position.z));
      const dir = (b) => ['南', '南東', '東', '北東', '北', '北西', '西', '南西'][(Math.round(Math.atan2(b.x - p.position.x, b.z - p.position.z) / (Math.PI / 4)) + 8) % 8];
      list.textContent = `${this.fortress ? '最後の砦' : '残っているもの'}: ${rest.slice(0, 4).map((b) => `${b.name}(${dir(b)})`).join(' ')}`;
    }
    if (this.emergency && this.time >= this.announceAt) {
      this.announceAt = this.time + 22;
      const lines = ['こちらは防災放送です。直ちに地下へ避難してください。', '外出しないでください。窓から離れてください。', '自衛隊が対応しています。落ち着いて避難してください。'];
      this.v9.voice.push('防災無線', lines[Math.floor(this.time / 22) % lines.length], 2);
    }
  }
}
