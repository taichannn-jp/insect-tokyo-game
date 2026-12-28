// 日本全土: 国土地理院の標高データで作った列島を、虫・車・新幹線・飛行で移動する。1単位 = およそ100m。
import * as THREE from 'three';
import { DEM } from './v12japandata.js';
import { CITIES, LINES_RAIL, SPOTS, WAYS } from './v12cities.js';
import { audioObjectUrl } from './audiodata.js';

const CELL = 20;
const CHUNK = 64;
const RISE = 0.045; // 標高1mあたりの高さ(実際より約4.5倍に強調)
const SPEED = { walk: 75, car: 170, train: 520, fly: 1400 };
const MODE_JA = { walk: '虫で歩く', car: '車', train: '新幹線', fly: '飛ぶ' };

const rnd = (n) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** 緯度経度 → 世界の座標 */
export function toWorld(lat, lon) {
  const scale = 2 ** DEM.z * 256;
  const r = (lat * Math.PI) / 180;
  const gx = (((lon + 180) / 360) * scale - DEM.x0) / DEM.step;
  const gy = (((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * scale - DEM.y0) / DEM.step;
  return { x: (gx - DEM.width / 2) * CELL, z: (gy - DEM.height / 2) * CELL };
}

async function loadHeights() {
  const blob = await (await fetch('./assets/data/japan_dem.png')).blob();
  const bmp = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const cv = document.createElement('canvas');
  cv.width = bmp.width;
  cv.height = bmp.height;
  const c = cv.getContext('2d', { willReadFrequently: true });
  c.drawImage(bmp, 0, 0);
  const px = c.getImageData(0, 0, cv.width, cv.height).data;
  const h = new Int16Array(cv.width * cv.height).fill(-32768);
  for (let i = 0; i < h.length; i++) {
    const v = px[i * 4] * 256 + px[i * 4 + 1];
    if (v) h[i] = v - 1000;
  }
  return h;
}

function label(text, size, bg = 'rgba(8,14,28,.82)') {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 128;
  const c = cv.getContext('2d');
  c.font = '800 66px "Hiragino Sans", "Noto Sans JP", sans-serif';
  const w = Math.min(500, c.measureText(text).width + 50);
  c.fillStyle = bg;
  c.beginPath();
  c.roundRect((512 - w) / 2, 14, w, 100, 22);
  c.fill();
  c.fillStyle = '#fff';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(text, 256, 66, 480);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, sizeAttenuation: false }));
  s.scale.set(size, size / 4, 1);
  s.renderOrder = 10;
  return s;
}

export class JapanWorld {
  constructor(v9) {
    this.v9 = v9;
    this.game = v9.game;
    this.active = false;
    this.mode = 'car';
    this.keys = new Set();
    this.stick = { x: 0, y: 0 };
    this._buildUi();
  }

  /* ── 画面の部品 ── */
  _buildUi() {
    const open = (this.openBtn = document.createElement('button'));
    open.id = 'v12-japan-open';
    open.type = 'button';
    open.textContent = '日本全土';
    open.addEventListener('click', (e) => {
      e.stopPropagation();
      this.enter();
    });
    const ui = (this.ui = document.createElement('div'));
    ui.id = 'v12-japan';
    ui.className = 'hidden';
    ui.innerHTML = `<div class="j-top"><b>日本全土</b><span class="j-place"></span><button type="button" data-j="close">東京の街に戻る</button></div>
      <div class="j-news hidden"></div><div class="j-note"></div>
      <div class="j-stick"><i></i></div>
      <div class="j-bottom"><div class="j-modes">${Object.entries(MODE_JA).map(([k, v]) => `<button type="button" data-mode="${k}">${v}</button>`).join('')}</div>
      <label class="j-dest">行き先<select></select></label><button type="button" class="j-land hidden" data-j="land">この町の地上へ降りる</button></div>
      <p class="j-credit">地形: 国土地理院の地理院タイル(標高タイル)を加工して作成</p>`;
    document.body.append(open, ui);
    const q = (s) => ui.querySelector(s);
    this.el = { place: q('.j-place'), news: q('.j-news'), note: q('.j-note'), stick: q('.j-stick'), knob: q('.j-stick i'), select: q('select'), land: q('.j-land') };
    this.el.select.innerHTML = `<option value="">選ぶ</option>${CITIES.map((c) => `<option value="${c.name}">${c.name}</option>`).join('')}`;
    this.el.select.addEventListener('change', () => this._goTo(this.el.select.value));
    ui.addEventListener('click', (e) => {
      const mode = e.target.closest('[data-mode]')?.dataset.mode;
      if (mode) this.setMode(mode);
      const act = e.target.closest('[data-j]')?.dataset.j;
      if (act === 'close') this.leave();
      if (act === 'land') this.land();
    });
    const move = (e) => {
      const r = this.el.stick.getBoundingClientRect();
      let x = (e.clientX - r.left - r.width / 2) / (r.width * 0.38);
      let y = (e.clientY - r.top - r.height / 2) / (r.height * 0.38);
      const len = Math.max(1, Math.hypot(x, y));
      this.stick = { x: x / len, y: y / len };
      this.el.knob.style.transform = `translate(${this.stick.x * 34}px, ${this.stick.y * 34}px)`;
    };
    const stop = () => {
      this.stick = { x: 0, y: 0 };
      this.el.knob.style.transform = '';
    };
    this.el.stick.addEventListener('pointerdown', (e) => {
      this.el.stick.setPointerCapture(e.pointerId);
      move(e);
    });
    this.el.stick.addEventListener('pointermove', (e) => this.el.stick.hasPointerCapture(e.pointerId) && move(e));
    this.el.stick.addEventListener('pointerup', stop);
    this.el.stick.addEventListener('pointercancel', stop);
    const key = (e, down) => {
      if (!this.active) {
        if (down && e.code === 'KeyJ' && this.game.isPlaying && !this.v9.cine.cur) this.enter();
        return;
      }
      if (e.code === 'Escape' && down) this.leave();
      this.keys[down ? 'add' : 'delete'](e.code);
      // 街の虫は動かさない
      e.stopPropagation();
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    };
    window.addEventListener('keydown', (e) => key(e, true), true);
    window.addEventListener('keyup', (e) => key(e, false), true);
  }

  /* ── 出入り ── */
  async enter() {
    if (this.active || this.loading || !this.game.player) return;
    this.loading = true;
    this.openBtn.textContent = '読み込み中';
    try {
      if (!this.scene) await this._build();
    } catch (e) {
      console.warn('japan world', e);
      this.openBtn.textContent = '読み込めません';
      this.loading = false;
      return;
    }
    this.loading = false;
    this.openBtn.textContent = '日本全土';
    this.active = true;
    this.last = performance.now();
    this.keys.clear();
    this.ui.classList.remove('hidden');
    document.body.classList.add('v12-japan');
    this.v9.director.news.stop();
    // 主人公の虫と乗り物
    this.avatar?.removeFromParent();
    this.avatar = new THREE.Group();
    this.bug = this.v9.films.insect(12);
    this.avatar.add(this.bug, this.car, this.train);
    this.scene.add(this.avatar);
    this.setMode(this.mode === 'train' || this.mode === 'fly' ? 'car' : this.mode);
  }

  leave() {
    if (!this.active) return;
    this.active = false;
    this.route = null;
    this.ui.classList.add('hidden');
    document.body.classList.remove('v12-japan');
    this.game.lastTime = performance.now();
  }

  /** 町の地上(ゲーム本編の土地)へ降りる */
  land() {
    const city = this.here;
    if (!city?.land) return;
    const g = this.game;
    const [x, z] = city.land;
    g.player.position.set(x, 0, z);
    g.player.velocity?.set(0, 0, 0);
    g.player.isUnderground = false;
    g.worldManager.primeChunksAt(x, z, g.player.worldScale, g.player.stageObj.stage);
    this.leave();
  }

  setMode(mode) {
    if (mode === 'train' || mode === 'fly') {
      this.mode = mode;
      this.route = null;
      this._note(mode === 'train' ? '行き先を選ぶと、新幹線と在来線で向かいます' : '行き先を選ぶと、飛んで向かいます');
    } else {
      this.mode = mode;
      this.route = null;
    }
    this.bug.visible = mode === 'walk' || mode === 'fly';
    this.car.visible = mode === 'car';
    this.train.visible = mode === 'train';
    for (const b of this.ui.querySelectorAll('[data-mode]')) b.classList.toggle('on', b.dataset.mode === mode);
    this.el.select.value = '';
  }

  _note(text, sec = 3.5) {
    this.el.note.textContent = text;
    this.noteUntil = performance.now() + sec * 1000;
  }

  /* ── 地形 ── */
  heightM(gx, gy) {
    if (gx < 0 || gy < 0 || gx >= DEM.width || gy >= DEM.height) return -32768;
    return this.h[gy * DEM.width + gx];
  }

  groundAt(x, z) {
    const fx = x / CELL + DEM.width / 2;
    const fz = z / CELL + DEM.height / 2;
    const i = Math.floor(fx);
    const k = Math.floor(fz);
    const u = fx - i;
    const v = fz - k;
    const at = (a, b) => Math.max(0, this.heightM(a, b)) * RISE;
    return (at(i, k) * (1 - u) + at(i + 1, k) * u) * (1 - v) + (at(i, k + 1) * (1 - u) + at(i + 1, k + 1) * u) * v;
  }

  _color(m, lat, out) {
    const snowLine = 2100 - Math.max(0, lat) * 60;
    if (m < 8) return out.set(0xbfae7a);
    if (m < 150) return out.set(0x7fa45a);
    if (m < 500) return out.set(0x548a42);
    if (m < 1100) return out.set(0x3f6e38);
    if (m < snowLine) return out.set(0x7a6a50);
    return out.set(0xe9eef3);
  }

  _chunkMesh(cx, cy, step) {
    const n = CHUNK / step;
    const pos = new Float32Array((n + 1) * (n + 1) * 3);
    const col = new Float32Array((n + 1) * (n + 1) * 3);
    const color = new THREE.Color();
    let land = false;
    for (let j = 0; j <= n; j++) {
      for (let i = 0; i <= n; i++) {
        const gx = cx * CHUNK + i * step;
        const gy = cy * CHUNK + j * step;
        const m = this.heightM(gx, gy);
        const o = (j * (n + 1) + i) * 3;
        pos[o] = (gx - DEM.width / 2) * CELL;
        pos[o + 1] = m === -32768 ? -7 : 1 + Math.max(0, m) * RISE;
        pos[o + 2] = (gy - DEM.height / 2) * CELL;
        if (m !== -32768) land = true;
        this._color(m === -32768 ? 0 : m, (gy - DEM.height / 2) / DEM.height, color);
        color.multiplyScalar(0.93 + rnd(gx * 13 + gy * 7) * 0.14);
        col[o] = color.r;
        col[o + 1] = color.g;
        col[o + 2] = color.b;
      }
    }
    if (!land) return null;
    const idx = [];
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const a = j * (n + 1) + i;
        const b = a + 1;
        const c = a + n + 1;
        const d = c + 1;
        // 4点とも海の区画は作らない
        if (pos[a * 3 + 1] < 0 && pos[b * 3 + 1] < 0 && pos[c * 3 + 1] < 0 && pos[d * 3 + 1] < 0) continue;
        idx.push(a, c, b, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, this.landMat);
  }

  async _build() {
    this.h = await loadHeights();
    const scene = (this.scene = new THREE.Scene());
    scene.background = new THREE.Color(0xa9d3f5);
    scene.fog = new THREE.Fog(0xa9d3f5, 1800, 7000);
    scene.add(new THREE.HemisphereLight(0xeaf4ff, 0x4b5a3c, 1.1));
    const sun = new THREE.DirectionalLight(0xfff1d6, 1.9);
    sun.position.set(-0.6, 0.8, 0.45);
    scene.add(sun);
    this.camera = new THREE.PerspectiveCamera(55, 16 / 9, 2, 12000);
    this.landMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(60000, 60000), new THREE.MeshStandardMaterial({ color: 0x2a6f9e, roughness: 0.35, metalness: 0.2 }));
    sea.rotation.x = -Math.PI / 2;
    scene.add(sea);
    this.chunks = [];
    for (let cy = 0; cy * CHUNK < DEM.height; cy++) {
      for (let cx = 0; cx * CHUNK < DEM.width; cx++) {
        const far = this._chunkMesh(cx, cy, 4);
        if (!far) continue;
        scene.add(far);
        this.chunks.push({ cx, cy, far, near: null, x: ((cx + 0.5) * CHUNK - DEM.width / 2) * CELL, z: ((cy + 0.5) * CHUNK - DEM.height / 2) * CELL });
      }
    }

    this.cities = CITIES.map((c) => ({ ...c, ...toWorld(c.lat, c.lon), built: null }));
    for (const c of this.cities) {
      const tag = label(c.name, 0.11 + c.size * 0.012);
      tag.position.set(c.x, this.groundAt(c.x, c.z) + 45 + c.size * 6, c.z);
      scene.add(tag);
      c.tag = tag;
    }
    for (const [name, lat, lon] of SPOTS) {
      const p = toWorld(lat, lon);
      const tag = label(name, 0.11, 'rgba(120,53,15,.85)');
      tag.position.set(p.x, this.groundAt(p.x, p.z) + 40, p.z);
      scene.add(tag);
    }
    this._buildRails();
    this.pos = new THREE.Vector3();
    const tokyo = this.cities.find((c) => c.name === '東京');
    this.pos.set(tokyo.x - 30, 0, tokyo.z + 40);
    this.heading = Math.PI;
    this._buildVehicles();
    this.visited = new Set();
    this.stats = { buildings: 0, people: 0 };
  }

  _buildRails() {
    this.nodes = new Map(this.cities.map((c) => [c.name, c]));
    for (const [name, [lat, lon]] of Object.entries(WAYS)) this.nodes.set(name, { name, ...toWorld(lat, lon) });
    const at = (n) => this.nodes.get(n);
    this.links = new Map();
    const pts = [];
    for (const line of LINES_RAIL) {
      for (let i = 0; i + 1 < line.length; i++) {
        const a = at(line[i]);
        const b = at(line[i + 1]);
        if (!a || !b) continue;
        (this.links.get(a.name) || this.links.set(a.name, []).get(a.name)).push(b.name);
        (this.links.get(b.name) || this.links.set(b.name, []).get(b.name)).push(a.name);
        const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 25);
        for (let k = 0; k < steps; k++) {
          for (const t of [k / steps, (k + 1) / steps]) {
            const x = a.x + (b.x - a.x) * t;
            const z = a.z + (b.z - a.z) * t;
            pts.push(new THREE.Vector3(x, this.groundAt(x, z) + 4, z));
          }
        }
      }
    }
    this.scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xf8fafc })));
  }

  _buildVehicles() {
    const m = (c, r = 0.35) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: 0.2 });
    const part = (g, geo, mat, x, y, z) => {
      const o = new THREE.Mesh(geo, mat);
      o.position.set(x, y, z);
      g.add(o);
      return o;
    };
    const car = (this.car = new THREE.Group());
    part(car, new THREE.BoxGeometry(5, 2, 10), m(0xdc2626), 0, 2.2, 0);
    part(car, new THREE.BoxGeometry(4.6, 1.8, 5), m(0x93c5fd, 0.1), 0, 4, -0.6);
    for (const [x, z] of [[-2.6, 3.2], [2.6, 3.2], [-2.6, -3.2], [2.6, -3.2]]) part(car, new THREE.CylinderGeometry(1.3, 1.3, 0.9, 14), m(0x111827, 0.8), x, 1.3, z).rotation.z = Math.PI / 2;
    const train = (this.train = new THREE.Group());
    for (let i = 0; i < 5; i++) {
      const z = -i * 12;
      part(train, new THREE.BoxGeometry(4.4, 3.6, 11.4), m(0xf8fafc), 0, 6, z);
      part(train, new THREE.BoxGeometry(4.5, 0.6, 11.4), m(0x1d4ed8), 0, 5.4, z);
      part(train, new THREE.BoxGeometry(4.55, 0.9, 9), m(0x1f2937, 0.1), 0, 7, z);
    }
    const nose = part(train, new THREE.ConeGeometry(2.6, 8, 4), m(0xf8fafc), 0, 6, 9.6);
    nose.rotation.x = Math.PI / 2;
    nose.rotation.y = Math.PI / 4;
  }

  /* ── 町 ── */
  _buildCity(c) {
    const g = new THREE.Group();
    const count = 50 + c.size * c.size * 14;
    const radius = 30 + c.size * 16;
    const boxes = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.7 }), count);
    const items = [];
    const o = new THREE.Object3D();
    const color = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const seed = i * 7 + c.size * 101 + c.name.charCodeAt(0);
      const r = Math.pow(rnd(seed), 0.75) * radius;
      const a = rnd(seed + 1) * Math.PI * 2;
      const x = c.x + Math.round((Math.cos(a) * r) / 7) * 7;
      const z = c.z + Math.round((Math.sin(a) * r) / 7) * 7;
      if (this.heightM(Math.round(x / CELL + DEM.width / 2), Math.round(z / CELL + DEM.height / 2)) === -32768) {
        o.scale.setScalar(0);
        o.updateMatrix();
        boxes.setMatrixAt(i, o.matrix);
        continue;
      }
      const tall = rnd(seed + 2) * rnd(seed + 3) * c.size * 7 * (1 - r / radius) + 3;
      const w = 3.4 + rnd(seed + 4) * 2.4;
      const y = this.groundAt(x, z) + 1;
      o.position.set(x, y + tall / 2, z);
      o.scale.set(w, tall, w);
      o.updateMatrix();
      boxes.setMatrixAt(i, o.matrix);
      boxes.setColorAt(i, color.set([0xd9dde3, 0xbfc7d1, 0xe8dcc0, 0x9fb0c4, 0xc9a38a][i % 5]));
      items.push({ i, x, y, z, w, tall, down: false });
    }
    g.add(boxes);
    const folk = 24 + c.size * 14;
    const person = new THREE.CapsuleGeometry(0.55, 1.3, 3, 6);
    const people = new THREE.InstancedMesh(person, new THREE.MeshStandardMaterial({ roughness: 0.8 }), folk);
    const list = [];
    for (let i = 0; i < folk; i++) {
      const a = rnd(i * 31 + c.size) * Math.PI * 2;
      const r = Math.sqrt(rnd(i * 17 + 5)) * radius * 1.1;
      list.push({ i, x: c.x + Math.cos(a) * r + 3.5, z: c.z + Math.sin(a) * r + 3.5, a: rnd(i) * 7, gone: false });
      people.setColorAt(i, color.set([0x2563eb, 0xdc2626, 0x16a34a, 0xf59e0b, 0x1f2937][i % 5]));
    }
    g.add(people);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(radius * 1.12, 40), new THREE.MeshStandardMaterial({ color: 0x6b6f78, roughness: 0.95, transparent: true, opacity: 0.55, depthWrite: false }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(c.x, this.groundAt(c.x, c.z) + 1.4, c.z);
    g.add(ground);
    this.scene.add(g);
    c.built = { group: g, boxes, items, people, list, radius };
  }

  _updateCity(c, dt) {
    const b = c.built;
    const o = (this.dummy ||= new THREE.Object3D());
    const p = this.pos;
    const bite = this.mode === 'walk';
    let moved = false;
    for (const h of b.list) {
      if (h.gone) continue;
      const dx = h.x - p.x;
      const dz = h.z - p.z;
      const d = Math.hypot(dx, dz);
      if (bite && d < 6.5) {
        h.gone = true;
        o.scale.setScalar(0);
        o.updateMatrix();
        b.people.setMatrixAt(h.i, o.matrix);
        this.stats.people++;
        this._harm(c, 25);
        continue;
      }
      // 虫が近いと走って逃げる
      const flee = bite && d < 45;
      const vx = flee ? dx / d : Math.sin(h.a);
      const vz = flee ? dz / d : Math.cos(h.a);
      h.x += vx * (flee ? 16 : 2) * dt;
      h.z += vz * (flee ? 16 : 2) * dt;
      h.a += (rnd(h.i + Math.floor(performance.now() / 900)) - 0.5) * dt * 3;
      o.position.set(h.x, this.groundAt(h.x, h.z) + 2.4, h.z);
      o.rotation.set(0, Math.atan2(vx, vz), 0);
      o.scale.setScalar(1);
      o.updateMatrix();
      b.people.setMatrixAt(h.i, o.matrix);
      moved = true;
    }
    if (moved) b.people.instanceMatrix.needsUpdate = true;
    if (!bite) return;
    for (const it of b.items) {
      if (it.down || Math.abs(it.x - p.x) > 8 || Math.abs(it.z - p.z) > 8) continue;
      it.down = true;
      o.position.set(it.x, it.y + 0.5, it.z);
      o.rotation.set(0.12, rnd(it.i) * 3, 0.1);
      o.scale.set(it.w * 1.4, 1, it.w * 1.4);
      o.updateMatrix();
      b.boxes.setMatrixAt(it.i, o.matrix);
      b.boxes.instanceMatrix.needsUpdate = true;
      this.stats.buildings++;
      this.v9.audio?.collapse?.(this.game.player.position);
      this._harm(c, 12);
    }
  }

  /** 町で暴れた: 成長の点が入り、その町で最初なら速報 */
  _harm(city, gp) {
    this.game.player.addGp?.(gp);
    this._note(`${city.name}　食べた人 ${this.stats.people}　壊した建物 ${this.stats.buildings}`);
    if (this.visited.has(city.name)) return;
    this.visited.add(city.name);
    this.el.news.textContent = `速報　${city.name}に巨大な虫が出現`;
    this.el.news.classList.remove('hidden');
    this.newsUntil = performance.now() + 6000;
    if (!this.game.soundManager?.isMuted) {
      const audio = this.v9.director.news.audio;
      audioObjectUrl('full', `jp-${CITIES.findIndex((c) => c.name === city.name)}`).then((url) => {
        audio.src = url;
        return audio.play();
      }).catch(() => {});
    }
  }

  /* ── 移動 ── */
  _goTo(name) {
    const target = this.cities.find((c) => c.name === name);
    if (!target) return;
    if (this.mode !== 'train' && this.mode !== 'fly') this.setMode('fly');
    this.el.select.value = name;
    const from = this.cities.reduce((a, c) => (Math.hypot(c.x - this.pos.x, c.z - this.pos.z) < Math.hypot(a.x - this.pos.x, a.z - this.pos.z) ? c : a));
    if (this.mode === 'fly') {
      this.route = { points: [{ x: this.pos.x, z: this.pos.z }, target], i: 0, len: Math.hypot(target.x - this.pos.x, target.z - this.pos.z), done: 0 };
      return;
    }
    // 路線をたどる(駅の数が少ない道順)
    const prev = new Map([[from.name, null]]);
    const queue = [from.name];
    while (queue.length) {
      const n = queue.shift();
      if (n === name) break;
      for (const m of this.links.get(n) || []) if (!prev.has(m)) prev.set(m, n), queue.push(m);
    }
    if (!prev.has(name) || from.name === name) {
      this._note(from.name === name ? `もう${name}にいます` : `${name}までは線路がつながっていません。飛んで行けます`);
      return;
    }
    const names = [];
    for (let n = name; n; n = prev.get(n)) names.unshift(n);
    this.route = { points: names.map((n) => this.nodes.get(n)), i: 0, names };
    this.pos.set(from.x, 0, from.z);
    this._note(`${from.name} 発　${name} 行き`);
  }

  _move(dt) {
    const p = this.pos;
    let turn = -this.stick.x;
    let drive = -this.stick.y;
    const k = this.keys;
    if (k.has('KeyA') || k.has('ArrowLeft')) turn += 1;
    if (k.has('KeyD') || k.has('ArrowRight')) turn -= 1;
    if (k.has('KeyW') || k.has('ArrowUp')) drive += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) drive -= 1;
    let lift = 0;
    if (this.route) {
      const to = this.route.points[this.route.i + 1];
      const dx = to.x - p.x;
      const dz = to.z - p.z;
      const d = Math.hypot(dx, dz);
      const step = SPEED[this.mode] * dt;
      const want = Math.atan2(dx, dz);
      let diff = want - this.heading;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      this.heading += diff * Math.min(1, dt * 6);
      if (this.mode === 'fly') {
        this.route.done += step;
        lift = Math.sin(Math.min(1, this.route.done / this.route.len) * Math.PI) * Math.min(700, this.route.len * 0.12);
      }
      if (d <= step) {
        p.set(to.x, 0, to.z);
        this.route.i++;
        if (this.route.i >= this.route.points.length - 1) {
          const name = this.route.points.at(-1).name;
          this.route = null;
          this.setMode(this.mode === 'fly' ? 'walk' : 'car');
          this._note(`${name}に着きました`);
        }
      } else {
        p.x += (dx / d) * step;
        p.z += (dz / d) * step;
      }
    } else if (this.mode === 'walk' || this.mode === 'car') {
      this.heading += THREE.MathUtils.clamp(turn, -1, 1) * dt * 1.9;
      const v = THREE.MathUtils.clamp(drive, -0.5, 1) * SPEED[this.mode] * dt;
      const nx = p.x + Math.sin(this.heading) * v;
      const nz = p.z + Math.cos(this.heading) * v;
      const sea = this.heightM(Math.round(nx / CELL + DEM.width / 2), Math.round(nz / CELL + DEM.height / 2)) === -32768;
      if (sea && this.mode === 'car') this._note('この先は海です。新幹線か、飛んで渡れます', 1.5);
      else p.set(nx, 0, nz);
    }
    p.y = this.groundAt(p.x, p.z) + 1 + lift;
    return lift;
  }

  /** V9.frame から毎フレーム。表示中は true(街の時間は止まる) */
  frame(now) {
    this.openBtn.classList.toggle('hidden', this.active || !this.game.isPlaying || Boolean(this.v9.cine.cur));
    if (!this.active) return false;
    const g = this.game;
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    const lift = this._move(dt);
    const p = this.pos;
    this.avatar.position.copy(p);
    this.avatar.rotation.y = this.heading;
    if (this.mode === 'walk') this.bug.position.y = Math.abs(Math.sin(now / 90)) * (this.stick.y || this.keys.size ? 0.6 : 0);
    else this.bug.position.y = this.mode === 'fly' ? 6 : 0;

    for (const c of this.chunks) {
      const d = Math.hypot(c.x - p.x, c.z - p.z);
      const near = d < 1500 && lift < 200;
      if (near && !c.near && !this.busy) {
        c.near = this._chunkMesh(c.cx, c.cy, 1);
        if (c.near) this.scene.add(c.near);
        this.busy = true;
      }
      if (c.near && d > 3200) {
        c.near.removeFromParent();
        c.near.geometry.dispose();
        c.near = null;
      }
      if (c.near) c.near.visible = near;
      c.far.visible = !(near && c.near);
    }
    this.busy = false;

    let here = null;
    for (const c of this.cities) {
      const d = Math.hypot(c.x - p.x, c.z - p.z);
      if (d < 900 && !c.built) this._buildCity(c);
      if (c.built) c.built.group.visible = d < 1800;
      if (c.built && d < c.built.radius + 60 && lift < 20) {
        here = c;
        this._updateCity(c, dt);
      }
      c.tag.visible = d < 3500 && d > 70;
    }
    this.here = here;
    this.el.place.textContent = here ? here.name : '';
    this.el.land.classList.toggle('hidden', !here?.land);
    if (this.newsUntil && now > this.newsUntil) this.el.news.classList.add('hidden');
    if (this.noteUntil && now > this.noteUntil) this.el.note.textContent = '';

    const cam = this.camera;
    cam.aspect = g.camera.aspect;
    cam.fov = cam.aspect < 1 ? 70 : 55;
    cam.updateProjectionMatrix();
    const back = this.mode === 'train' ? 75 : this.mode === 'fly' ? 80 : 52;
    const up = this.mode === 'fly' ? 40 : 30;
    const want = new THREE.Vector3(p.x - Math.sin(this.heading) * back, p.y + up, p.z - Math.cos(this.heading) * back);
    want.y = Math.max(want.y, this.groundAt(want.x, want.z) + 14);
    if (!this.camReady || cam.position.distanceTo(want) > 600) cam.position.copy(want);
    else cam.position.lerp(want, Math.min(1, dt * 6));
    this.camReady = true;
    cam.lookAt(p.x + Math.sin(this.heading) * 22, p.y + 6, p.z + Math.cos(this.heading) * 22);
    g.renderer.render(this.scene, cam);
    return true;
  }
}
