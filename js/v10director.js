// V10 追記・追記3の結線: 二度と出ない人、捕食PV、行動を追う報道、土地、避難、情勢、放送局。
import * as THREE from 'three';
import { voxelMesh } from './v8voxel.js';
import { orbit } from './v9cine.js';
import { SPECIALS } from './v8zukan.js';
import { getJapanRegionAt, JAPAN_REGIONS, formatBodyLength } from './constants.js';
import { PATTERNS, JOBS, MARK_IDS, REGION_NAMES } from './v10patterns.js';
import { Memory, Nation, lifeStory, specialStory, pickStation, STATIONS, POPULATION } from './v10story.js';
import { Broadcast } from './v10broadcast.js';
import { drawScene } from './v10scenes.js';

const SITES = { 東京タワー: [10, 50], 東京スカイツリー: [142, -88], 札幌時計台: [760, -1560], 名古屋城: [-980, 260], 大阪城: [-1520, 380], 福岡タワー: [-2780, 720], 首里城: [-2760, 2060] };
const SIZES = [[0.01, '1cm'], [0.03, '3cm'], [0.07, '7cm'], [0.15, '15cm'], [0.3, '30cm'], [0.6, '60cm'], [1, '1m'], [2, '2m'], [4, '4m'], [8, '8m'], [15, '15m'], [30, '30m']];
const COUNT_KEYS = { person: [1, 3, 5, 10, 20, 35, 50, 100], car: [1, 5, 15], tank: [1, 3, 8], heli: [1, 3] };

export class Director {
  constructor(v9) {
    this.v9 = v9;
    this.game = v9.game;
    this.memory = new Memory();
    this.news = new Broadcast(this.game);
    this.stations = null;
    const el = (this.card = document.createElement('div'));
    el.id = 'v10-memory';
    el.className = 'hidden';
    el.innerHTML = '<canvas width="320" height="200"></canvas><h3></h3><p></p>';
    document.body.appendChild(el);
    window.addEventListener('pointerdown', () => this.news.unlock(), { passive: true });
    this.newsOff = false;
    document.addEventListener('click', (e) => {
      const b = e.target.closest?.('[data-v10]');
      if (b) this._menu(b.dataset.v10);
      this.refreshMenu();
    });
  }

  /** startGame の後。preyManager は作り直されている */
  start() {
    this.news.reset();
    this.nation = new Nation();
    this.done = new Set();
    this.counts = { person: 0, car: 0, tank: 0, heli: 0 };
    this.lives = [];
    this.time = 0;
    this.tick = 0;
    this.eatTimes = [];
    this.idle = 0;
    this.prev = {};
    this.deadStations = new Set();
    this.foreign = 0;
    this.shotPersons = new WeakSet();
    this.card.className = 'hidden';
    this.lastPos = this.game.player.position.clone();
    const pm = this.game.preyManager;
    const before = pm.onPreyEaten;
    pm.onPreyEaten = (ent) => {
      before?.(ent);
      this.onEaten(ent);
    };
    this._removeGoneBosses();
    this._buildStations();
    this.refreshMenu();
  }

  stop() {
    this.news.reset();
    this.card.className = 'hidden';
    this.lives = [];
  }

  _menu(action) {
    const over = this.v9.overseas;
    if (action === 'news') {
      this.newsOff = !this.newsOff;
      if (this.newsOff) this.news.reset();
    } else if (action === 'forget') this.memory.clear();
    else if (action === 'abroad' && this.game.player) {
      document.getElementById('field-menu-close')?.click();
      if (over.active) over.back();
      else over.travel();
    }
  }

  refreshMenu() {
    const over = this.v9.overseas;
    for (const b of document.querySelectorAll('[data-v10]')) {
      if (b.dataset.v10 === 'news') b.textContent = `ニュース番組: ${this.newsOff ? '出さない' : '出す'}`;
      if (b.dataset.v10 === 'abroad') {
        b.classList.toggle('hidden', !over?.unlocked);
        b.textContent = over?.active ? '日本へ戻る' : '海を渡る（ポート・ハーロウ）';
      }
    }
  }

  /* ── 報道 ── */
  /** 1つの行動につき1本。同じ報道は1回のプレイで繰り返さない */
  trigger(key) {
    const p = PATTERNS.get(key);
    if (!p || this.done.has(key)) return false;
    if (this.newsOff) return false;
    // 人に目撃され、通報されたものだけが流れる(v12desk)
    if (!this.v9.desk.pattern(p)) return false;
    this.done.add(key);
    return true;
  }

  station(x, z) {
    return pickStation(this.deadStations, x, z, this.foreign);
  }

  get newsworthy() {
    return (this.game.societyManager?.wantedLevel || 1) >= 3 || this.v9.crisis.level >= 1 || this.counts.person > 0;
  }

  regionAt(x, z) {
    return getJapanRegionAt(x, z).id;
  }

  _removeGoneBosses() {
    for (const e of this.game.preyManager.entities) {
      if (e.bossId && this.memory.bosses.has(e.bossId)) this.retire(e);
    }
  }

  /** この世界から完全に退場させる */
  retire(ent) {
    ent.alive = false;
    ent.respawnTimer = Infinity;
    ent.v10Gone = true;
    if (ent.mesh) ent.mesh.visible = false;
  }

  /* ── 食べた ── */
  onEaten(ent) {
    const g = this.game;
    const p = g.player;
    const region = this.regionAt(ent.position.x, ent.position.z);
    this.eatTimes = this.eatTimes.filter((t) => this.time - t < 10).concat(this.time);
    if (this.eatTimes.length >= 3) this.trigger('act.combo');
    const kind = ent.v10Kind || ent.subType;
    if (ent.bossId) {
      this.memory.recordBoss(ent.bossId);
      ent.respawnTimer = Infinity;
      this.trigger(`eat.${ent.bossId}`);
      this._special(ent);
    } else if (kind === 'human') this._person(ent, region);
    else if (kind === 'tank' || kind === 'heli') this._count(kind, `eat.${kind}.`);
    else if (kind === 'apc') this.trigger('eat.apc');
    else if (ent.category === 'cars' || ent.category === 'trucks') {
      const name = ent.displayName || '';
      this._count('car', 'eat.car.');
      if (/軽/.test(name)) this.trigger('eat.kei');
      if (/バン|配送/.test(name)) this.trigger('eat.van');
      if (/タクシー/.test(name)) this.trigger('eat.taxi');
      if (/パト/.test(name)) this.trigger('eat.police');
      this.trigger(`region.car.${region}`);
    } else if (kind === 'exterminator') this.trigger('eat.exterminator');
    else if (['cat', 'dog', 'bird', 'frog'].includes(kind)) this.trigger(`eat.${kind}`);
    else this.trigger('eat.insect');
    void p;
  }

  _count(kind, prefix) {
    const n = ++this.counts[kind];
    if (COUNT_KEYS[kind].includes(n)) this.trigger(prefix + n);
  }

  _person(ent, region) {
    const g = this.game;
    const persona = ent.life?.p;
    ent.respawnTimer = Infinity;
    const place = ent.life?.townRef?.name || REGION_NAMES[region] || '';
    this._count('person', 'eat.person.');
    const hour = g.gameHour;
    if (hour >= 19.5 || hour < 5) this.trigger('eat.person.night');
    else if (hour < 9) this.trigger('eat.person.morning');
    if (g.worldManager.currentWeatherId === 'rain') this.trigger('eat.person.rain');
    if (ent.isUnderground || g.player.isUnderground) this.trigger('eat.person.under');
    if (persona?.age >= 68) this.trigger('eat.person.elder');
    if (persona?.age <= 15) this.trigger('eat.person.child');
    if (ent.life?.townRef) this.trigger(`region.eat_local.${region}`);
    const job = JOBS.indexOf(persona?.job);
    if (job >= 0) this.trigger(`job.${job}`);
    const r = this.nation.regions[region];
    if (r && r.eaten === 0) this.trigger(`region.first_eat.${region}`);
    this._harm(region, { eaten: 1 });
    if (r?.eaten === 8) this.trigger(`region.eat_many.${region}`);
    if (!persona) return;
    persona.dead = true;
    const base = persona.name.split('（')[0];
    this.memory.record({ ...persona, name: base }, place);
    this.v9.audio.shout('eaten', ent.position);
    this.v9.voice.meet(persona);
    this.lives.push({
      id: `life-${persona.id}-${base}`,
      at: ent.position.clone(),
      tag: 'ある人生',
      chapters: lifeStory(persona, { hour, place, insect: g.player.spec.name, size: formatBodyLength(g.player.bodyLength) }),
      seed: persona.seed || 1,
      elder: persona.age >= 66
    });
  }

  _special(ent) {
    const s = SPECIALS[ent.bossId];
    if (!s) return;
    this.lives.push({ id: `life-${ent.bossId}`, at: ent.position.clone(), tag: 'ある生涯', chapters: specialStory(s, ent.displayName, { insect: this.game.player.spec.name, size: formatBodyLength(this.game.player.bodyLength) }), creature: ent.subType, seed: 3 });
  }

  /* ── 人生の振り返りPV ── */
  _playLife(item) {
    const at = item.at;
    const card = this.card;
    const canvas = card.querySelector('canvas');
    const h = Math.max(1.2, this.game.player.worldScale);
    const shots = item.chapters.map((c, i) => ({
      dur: c.scene === 'end' ? 3.2 : 2.7,
      cam: orbit(at, [h * 4 + 7, h * 1.5 + 3, i * 0.7], [h * 3 + 6, h + 2.5, i * 0.7 + 0.45], 46),
      enter: () => {
        drawScene(canvas.getContext('2d'), c.scene, { seed: item.seed, elder: item.elder, creature: item.creature });
        card.querySelector('h3').textContent = c.title;
        card.querySelector('p').textContent = c.text;
        card.className = `scene-${c.scene}`;
        this.v9.audio?.memory(i);
      }
    }));
    this.v9.cine.play({ id: item.id, style: 'memory', tag: item.tag, shots, onEnd: () => (card.className = 'hidden') });
  }

  /* ── 放送局 ── */
  _buildStations() {
    const w = this.game.worldManager;
    if (!this.stations) {
      this.stations = STATIONS.map((s) => {
        const at = this.v9.life._site({ x: s.x, z: s.z });
        const y = Math.max(0, w.v8.heightAt(at.x, at.z));
        const group = new THREE.Group();
        group.position.set(at.x, y, at.z);
        const boxes = [[0, 0, 0, 14, 8, 10, 0xcfd8e3, 1.2], [0, 8, 0, 15, 0.8, 11, 0x334155, 1], [0, 1, 5.1, 10, 3, 0.2, 0x38bdf8, 0.8], [0, 5.4, 5.15, 9, 1.6, 0.2, 0xb91c1c, 0.8]];
        // 電波塔: 赤白の鉄塔とパラボラ
        for (let i = 0; i < 9; i++) {
          const half = 2.4 - i * 0.22;
          const color = i % 2 ? 0xf8fafc : 0xdc2626;
          for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) boxes.push([4 + dx * half, 8.8 + i * 3, -1 + dz * half, 0.35, 3, 0.35, color, 0.35]);
          boxes.push([4, 11.6 + i * 3, -1 + half, half * 2, 0.25, 0.25, color, 0.25], [4, 11.6 + i * 3, -1 - half, half * 2, 0.25, 0.25, color, 0.25]);
        }
        boxes.push([4, 35.8, -1, 0.4, 5, 0.4, 0x94a3b8, 0.4], [-3.5, 8.8, 1, 0.5, 2, 0.5, 0x64748b, 0.5], [-3.5, 10.4, 1.6, 4, 4, 0.5, 0xe2e8f0, 0.8]);
        group.add(voxelMesh(`v10st-${s.id}`, boxes, 1));
        const cv = document.createElement('canvas');
        cv.width = 512;
        cv.height = 96;
        const c = cv.getContext('2d');
        c.fillStyle = '#b91c1c';
        c.fillRect(0, 0, 512, 96);
        c.fillStyle = '#fff';
        c.font = 'bold 56px sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(s.name, 256, 50, 490);
        const tex = new THREE.CanvasTexture(cv);
        tex.colorSpace = THREE.SRGBColorSpace;
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.7), new THREE.MeshBasicMaterial({ map: tex }));
        sign.position.set(0, 6.2, 5.3);
        group.add(sign);
        w.rootGroup.add(group);
        const item = w.registerDestructibleBuilding(group, at.x, at.z, 14, 10, 22 + y, `${s.name}の放送塔`, 260);
        return { ...s, x: at.x, z: at.z, item };
      });
    }
    for (const s of this.stations) {
      const def = STATIONS.find((d) => d.id === s.id);
      def.x = s.x;
      def.z = s.z;
    }
  }

  _pollStations() {
    for (const s of this.stations) {
      if (this.deadStations.has(s.id) || s.item.state !== 'collapsed') continue;
      this.deadStations.add(s.id);
      const at = new THREE.Vector3(s.x, 0, s.z);
      const next = pickStation(this.deadStations, s.x, s.z, this.foreign);
      this.v9.desk.full('station', {
        id: s.id, style: 'news', tag: '放送中断', ticker: next.foreign ? '日本の放送局はすべて停止　海外局が放送中' : `${next.name}が放送を引き継ぎます`,
        shots: [
          { dur: 2.8, cam: orbit(at, [70, 36, 0.3], [46, 24, 0.9], 50), head: `${s.name}の放送塔が倒壊`, cap: '「……映像が、乱れて……」', voice: s.id },
          { dur: 2.4, cam: orbit(at, [30, 8, 1.6], [50, 30, 2.1], 50), head: next.foreign ? next.name : `ここからは${next.name}`, cap: next.foreign ? '「日本からの放送が途絶えました。当局がお伝えします」' : '「放送を引き継いで、お伝えします」' }
        ]
      }, { official: true });
      // 待ちの報道も、残った局に差し替える
      for (const q of this.news.queue) q.station = next;
      if (this.news.cur) this.news.stop();
      this.trigger(`region.station.${s.region}`);
    }
  }

  /* ── 土地・避難 ── */
  _harm(region, what) {
    const out = this.nation.harm(region, what);
    if (out) this._evacuate(out);
    for (const key of this.nation.advance()) this.trigger(key);
  }

  _evacuate({ region, level, keys }) {
    keys.forEach((k) => this.trigger(k));
    const name = REGION_NAMES[region];
    const c = JAPAN_REGIONS.find((r) => r.id === region).center;
    const p = this.game.player.position;
    const at = this.regionAt(p.x, p.z) === region ? p.clone() : new THREE.Vector3(c.x, 0, c.z);
    at.y = 0;
    const tokyo = region === 'kanto';
    const heads = [`${name}で自主避難が始まる`, `${name}に避難指示`, tokyo ? '東京から人が消えた' : `${name}から人が消えた`];
    const caps = [['駅へ急ぐ人、屋上へ上る人。', '「子どもだけでも、先に逃がします」'], ['「走って！ 荷物はいいから！」', `人口の${Math.round((1 - POPULATION[level]) * 100)}%が、街を離れた。`], [tokyo ? '渋谷にも、丸の内にも、誰もいない。' : '通りに残ったのは、脱げた靴だけ。', '人の声が、しなくなった。']];
    if (this.v9.desk.heard) this.v9.desk.full('evac', {
      id: `evac-${region}-${level}`, style: 'news', tag: '避難', ticker: heads[level - 1],
      shots: [
        { dur: 2, studio: true, head: heads[level - 1], cap: heads[level - 1], voice: `ev${level}-${region}` },
        { dur: 3, cam: orbit(at, [34, 14, 0.4], [52, 30, 1.1], 52), head: heads[level - 1], cap: caps[level - 1][0] },
        { dur: 2.8, cam: orbit(at, [60, 40, 2.2], [95, 66, 2.8], 55), head: heads[level - 1], cap: caps[level - 1][1] }
      ]
    }, { official: true });
    this.sweepAt = 0;
  }

  /** 避難が進んだ土地の人は、走って去るか屋上へ逃げる。新しく現れた人にも同じ割合で当てる */
  _sweepPeople() {
    const g = this.game;
    for (const e of g.preyManager.entities) {
      if (!e.alive || e.subType !== 'human' || e.bossId || e.v10Leaving || e.v10Roof || e.v10Stay || e.isBeingDragged || e.isBeingFedOn) continue;
      const region = this.regionAt(e.position.x, e.position.z);
      const r = this.nation.regions[region];
      if (!r?.evac) continue;
      const seed = (e.v10Seed ??= Math.random());
      if (seed < POPULATION[r.evac]) continue;
      const near = g.worldManager.climbableBuildings.find((b) => Math.abs(b.x - e.position.x) < b.width / 2 + 14 && Math.abs(b.z - e.position.z) < b.depth / 2 + 14 && b.height > 5 && b.height < 60);
      if (near && seed > 0.93) {
        e.v10Roof = true;
        e.position.set(near.x + (seed - 0.96) * near.width * 6, near.height, near.z);
        e.homeY = near.height;
      } else e.v10Leaving = 7;
    }
  }

  _moveLeaving(dt) {
    const g = this.game;
    const p = g.player.position;
    for (const e of g.preyManager.entities) {
      if (!e.v10Leaving || !e.alive) continue;
      e.v10Leaving -= dt;
      const dx = e.position.x - p.x;
      const dz = e.position.z - p.z;
      const d = Math.hypot(dx, dz) || 1;
      e.position.x += (dx / d) * 7 * dt;
      e.position.z += (dz / d) * 7 * dt;
      e.yaw = Math.atan2(dx, dz);
      e.mesh.rotation.set(0, e.yaw, 0);
      const limbs = e.mesh.limbs || e.mesh.children[0]?.limbs;
      if (limbs) {
        const s = Math.sin(this.time * 13) * 0.8;
        limbs.legs[0].rotation.x = s;
        limbs.legs[1].rotation.x = -s;
        limbs.arms.forEach((a) => (a.rotation.x = -2.6 + Math.sin(this.time * 11) * 0.3));
      }
      if (e.v10Leaving <= 0 || d > 120) {
        e.v10Leaving = 0;
        this.retire(e);
      }
    }
  }

  /** 避難してきた人で、隣の土地の町が混み合う */
  _crowd() {
    for (const t of this.v9.life.towns) {
      const b = t.built;
      if (!b?.persons || b.v10Crowd === this.game.preyManager) continue;
      const r = this.nation.regions[this.regionAt(b.x, b.z)];
      if (!r || r.crowded < 2 || r.evac) continue;
      b.v10Crowd = this.game.preyManager;
      this.v9.life.addEvacuees(t, 5);
    }
  }

  /* ── 行動を追う ── */
  _watch(dt) {
    const g = this.game;
    const p = g.player;
    const soc = g.societyManager;
    const wanted = soc?.wantedLevel || 1;
    const prev = this.prev;
    const region = this.regionAt(p.position.x, p.position.z);
    const moved = this.lastPos.distanceTo(p.position);
    this.lastPos.copy(p.position);
    this.idle = moved < 0.05 * dt ? this.idle + dt : 0;

    if (wanted >= 2 || this.v9.crisis.level >= 1) {
      this.trigger('sighting.first');
      if (this.time > 40) this.trigger('sighting.photo');
    }
    if (wanted >= 3) this.trigger('sighting.police');
    const news = this.newsworthy;
    const size = SIZES.filter(([v]) => p.bodyLength >= v).pop();
    if (news && size) this.trigger(`size.${size[1]}`);
    const stage = p.stageObj.stage;
    if (stage >= 2) this.trigger(`stage.${Math.min(7, stage)}`);

    if (this.nation.regions[region]) {
      for (const key of this.nation.enter(region, this.time, news)) this.trigger(key);
    }
    const night = g.gameHour >= 20 || g.gameHour < 5;
    if (news) {
      if (night) {
        this.trigger('act.night');
        this.trigger(`region.night.${region}`);
      } else if (prev.night) this.trigger('act.dawn');
      if (g.worldManager.currentWeatherId === 'rain') this.trigger('act.rain');
      if (p.isUnderground && !prev.under) {
        this.trigger('act.under_in');
        this.trigger(`region.under.${region}`);
      }
      if (!p.isUnderground && prev.under) this.trigger('act.under_out');
      if ((p.isClimbingWall || p.isClimbingTree) && p.position.y > 4) this.trigger('act.climb');
      if ((p.isClimbingWall || p.isClimbingTree) && p.position.y > 22) this.trigger('act.rooftop');
      const flying = p.isFlying?.();
      if (flying) this.trigger('act.fly');
      if (flying && p.position.y > 50) this.trigger('act.high_fly');
      if (p.draggingEntity) this.trigger('act.drag');
      if (document.querySelector('#ride-panel:not(.hidden)') && p.position.y > 2) this.trigger('act.ride');
      if (this.idle > 25) this.trigger('act.idle');
      if (stage >= 6) this.trigger(`region.giant.${region}`);
      if (p.stealthState?.isStealthed && wanted >= 2) this.trigger('act.hide');
      for (const [name, [x, z]] of Object.entries(SITES)) this._mark(MARK_IDS[name], x, z, p);
      if (this.v9.crisis.fortress) this._mark('diet', -40, -34, p);
    }
    if (prev.wanted >= 3 && wanted <= 1) this.trigger('act.escape');
    this.prev = { under: p.isUnderground, night, wanted };
  }

  _mark(id, x, z, p) {
    const d = Math.hypot(p.position.x - x, p.position.z - z);
    if (d < 45 && p.bodyLength > 0.6) this.trigger(`mark.near.${id}`);
    if (d < 22 && (p.isClimbingWall || p.position.y > 8)) this.trigger(`mark.climb.${id}`);
  }

  /** 倒れた建物を名前で数えて報道する */
  _pollBuildings() {
    const g = this.game;
    for (const b of g.worldManager.destructibleBuildings) {
      if (b.state !== 'collapsed') {
        b.v10Counted = false;
        continue;
      }
      if (b.v10Counted) continue;
      b.v10Counted = true;
      this.v9.audio.collapse(new THREE.Vector3(b.x, 0, b.z));
      const name = b.name || '';
      const region = this.regionAt(b.x, b.z);
      if (/信号/.test(name)) this.trigger('destroy.signal');
      else if (/自動販売機/.test(name)) this.trigger('destroy.vending');
      else if (/ベンチ|看板/.test(name)) this.trigger('destroy.prop');
      if ((b.category || 'building') !== 'building' || /信号|自動販売機|ベンチ|看板/.test(name)) continue;
      if (/橋/.test(name)) this.trigger('destroy.bridge');
      if (/駅/.test(name)) this.trigger('destroy.station_bldg');
      if (/コンビニ|MART|商店|屋台|市場/.test(name)) this.trigger('destroy.shop');
      if (/民家|アパート|住宅/.test(name)) this.trigger('destroy.house');
      const mark = Object.keys(MARK_IDS).find((n) => name.startsWith(n));
      if (mark) this.trigger(`mark.fall.${MARK_IDS[mark]}`);
      const n = this.nation.collapsed + 1;
      if (n === 1) this.trigger('destroy.first');
      if ([5, 10, 20, 40, 60, 100].includes(n)) this.trigger(`destroy.${n}`);
      if (this.nation.regions[region]?.collapsed === 0) this.trigger(`region.first_collapse.${region}`);
      this._harm(region, { collapsed: 1 });
    }
  }

  update(dt) {
    this.time += dt;
    this._moveLeaving(dt);
    this.news.update(dt);
    // 回想は、通報と速報が済んで少し間を置いてから
    const busy = this.v9.desk.pending.length || this.v9.cine.cur || this.v9.cine.queue.length;
    this.calm = busy ? 0 : (this.calm || 0) + dt;
    if (this.lives.length && this.calm > 5) this._playLife(this.lives.shift());
    this.tick -= dt;
    if (this.tick > 0) return;
    const step = 0.5 - this.tick;
    this.tick = 0.5;
    this._watch(step);
    this._pollBuildings();
    this._pollStations();
    this._sweepPeople();
    this._crowd();
  }
}
