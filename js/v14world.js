// 実寸の地球。国土地理院(日本)と OpenStreetMap(海外)の地図を、自分の周りだけ読み込みながら建てる。
// これまでの世界(WorldManager)と同じ呼び方に応えるので、虫・人・車・破壊・ニュースの仕組みはそのまま動く。
import * as THREE from 'three';
import { WorldManager } from './world.js';
import { WORLD_BOUNDS, JAPAN_REGIONS, SURFACE_MATERIALS, getJapanRegionAt as classicRegion, GEO_SCALE, GEO_TIERS, bodyLengthToWorldScale } from './constants.js';
import { Frame, CELL_Z, inJapan, fromGSI, fromOSM, decodeTile, OSM_LAYERS, inRing, nearestOnLine, lonToU, latToV } from './v14geo.js';
import { buildCell, setNight } from './v14city.js';
import { facadesReady, GoodsPool } from './v15facades.js';
import { Discovery } from './v15discover.js';
import { GeoTraffic } from './v14traffic.js';
import { updateMarks, clearSites } from './v14marks.js';
import { MicroWorld, LIFT } from './v15micro.js';

const GSI = 'https://cyberjapandata.gsi.go.jp/xyz';
const PLACE_KEY = 'insectWorldPlaceV14';
export const START = { lat: 35.71475, lon: 139.77345, name: '東京 上野公園' };
/** 名前の付いた主がいる本当の場所 */
const BOSS_SITES = {
  boss_ueno_kabuto: [35.7163, 139.7738], boss_akiba_crow: [35.6985, 139.7731], boss_ino_toad: [35.6998, 139.5748], boss_ug_spider: [35.6814, 139.767],
  boss_asakusa_dog: [35.7111, 139.7964], boss_hokkaido_fox: [43.0605, 141.3545], boss_okinawa_crab: [26.2125, 127.679]
};

/* ── 取得 ── */
async function fetchBytes(url, tries = 2) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
      if (res.status === 404) return null;
      if (res.ok) return new Uint8Array(await res.arrayBuffer());
    } catch {
      /* もう一度 */
    }
  }
  throw new Error(`取得できません ${url}`);
}
async function fetchImage(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!res.ok) return null;
    return await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  } catch {
    return null;
  }
}

let osmTemplate = null;
const osmUrl = () => (osmTemplate ||= fetch('https://tiles.openfreemap.org/planet').then((r) => r.json()).then((j) => j.tiles[0]).catch((e) => {
  osmTemplate = null;
  throw e;
}));

/* ── 標高 ── */
class Elevation {
  constructor() {
    this.tiles = new Map();
    this.zoom = 14;
    this.gsi = true;
  }

  use(japan) {
    if (this.gsi !== japan) this.tiles.clear();
    this.gsi = japan;
    this.zoom = japan ? 14 : 12;
  }

  async load(tx, ty) {
    const key = `${tx}/${ty}`;
    if (!this.tiles.has(key)) {
      this.tiles.set(key, (async () => {
        const url = this.gsi ? `${GSI}/dem_png/${this.zoom}/${tx}/${ty}.png` : `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${this.zoom}/${tx}/${ty}.png`;
        const bmp = await fetchImage(url);
        const data = new Float32Array(256 * 256);
        if (bmp) {
          const cv = document.createElement('canvas');
          cv.width = cv.height = 256;
          const c = cv.getContext('2d', { willReadFrequently: true });
          c.drawImage(bmp, 0, 0);
          const px = c.getImageData(0, 0, 256, 256).data;
          for (let i = 0; i < data.length; i++) {
            const [r, g, b] = [px[i * 4], px[i * 4 + 1], px[i * 4 + 2]];
            if (this.gsi) {
              const v = r * 65536 + g * 256 + b;
              data[i] = v === 8388608 ? 0 : (v < 8388608 ? v : v - 16777216) * 0.01;
            } else data[i] = Math.max(0, r * 256 + g + b / 256 - 32768);
          }
        }
        this.tiles.set(key, data);
        return data;
      })());
    }
    return this.tiles.get(key);
  }

  /** 全球の画素 (px, py) の標高。無ければ null */
  at(px, py) {
    const d = this.tiles.get(`${Math.floor(px / 256)}/${Math.floor(py / 256)}`);
    return d instanceof Float32Array ? d[(py & 255) * 256 + (px & 255)] : null;
  }

  sample(u, v) {
    const n = 2 ** this.zoom * 256;
    const x = u * n - 0.5;
    const y = v * n - 0.5;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const q = [this.at(x0, y0), this.at(x0 + 1, y0), this.at(x0, y0 + 1), this.at(x0 + 1, y0 + 1)];
    const any = q.find((h) => h !== null);
    if (any === undefined) return null;
    const [a, b, c, d] = q.map((h) => h ?? any);
    const fx = x - x0;
    const fy = y - y0;
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
  }
}

/* ── 日本の地方 ── */
const REGION_BOXES = [
  ['okinawa', 24, 28.6, 122, 132], ['hokkaido', 41.35, 46, 139, 146], ['shikoku', 32.6, 34.45, 132.0, 134.8], ['kyushu', 30, 33.97, 128.5, 132.05],
  ['chugoku', 33.75, 36.4, 130.8, 134.4], ['kansai', 33.4, 35.8, 134.25, 136.45], ['chubu', 34.5, 38.6, 135.7, 139.0], ['kanto', 34.0, 37.0, 138.75, 141.0], ['tohoku', 36.8, 41.6, 139.0, 142.2]
];
const regionOf = (lat, lon) => REGION_BOXES.find(([, a, b, c, d]) => lat >= a && lat <= b && lon >= c && lon <= d)?.[0];

let muniNames = null;
const loadMuni = () => (muniNames ||= fetch('./assets/data/muni.json').then((r) => r.json()).catch(() => ({})));

export class GeoWorld extends WorldManager {
  _buildContent() {
    this.isGeo = true;
    const lite = document.body.classList.contains('is-mobile-ui');
    this.lite = lite;
    let start = START;
    try {
      const q = new URLSearchParams(location.search);
      const saved = JSON.parse(localStorage.getItem(PLACE_KEY) || 'null');
      if (q.has('lat')) start = { lat: Number(q.get('lat')), lon: Number(q.get('lon')) };
      else if (saved?.lat) start = saved;
    } catch {
      /* 既定の場所から */
    }
    Object.assign(WORLD_BOUNDS, { minX: -3e7, maxX: 3e7, minZ: -3e7, maxZ: 3e7, width: 6e7, depth: 6e7 });
    this.cells = new Map();
    this.pending = [];
    this.loading = 0;
    this.elevation = new Elevation();
    this.geoGroup = new THREE.Group();
    this.geoGroup.name = 'v14-geo';
    this.rootGroup.add(this.geoGroup);
    // 地図の形はすべて実寸(m)で作り、この K 倍で描く。ゲーム内の座標は「m × K」
    this.K = GEO_SCALE.K = GEO_TIERS[1];
    this.geoGroup.scale.setScalar(this.K);
    this.collapsing = [];
    this.micro = new MicroWorld(this);
    this.goods = new GoodsPool(this.geoGroup);
    this.place = { name: '', muni: '', town: '' };
    this.addressCache = new Map();
    this.attribution = '';

    this.rootGroup.remove(this.traffic.group);
    this.traffic = new GeoTraffic(this);

    // これまでの世界にあった追加の仕組みは、ここでは何もしない
    const idle = { active: false };
    this.v7 = new Discovery(this); // 虫の発見帖(役割は昔の v7 と同じ)
    this.v8 = { heightAt: (x, z) => this.height(x, z), isLand: (x, z) => !this.isWater(x, z), update() {}, reset() {}, setScatterVisible() {} };
    this.extras = [];
    this.marks = new Map();
    this.town = { state: idle, reset() {}, update() {}, camera: () => false, citizens: [], cars: [], kei: null };

    // 読み込み中と、街の外側に見える地面
    const horizon = new THREE.Mesh(new THREE.CircleGeometry(2400, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x7d8a70, roughness: 1 }));
    horizon.position.y = -6;
    this.horizon = horizon;
    this.geoGroup.add(horizon);

    this.setOrigin(start.lat, start.lon);
  }

  /* ── 場所 ── */
  setOrigin(lat, lon) {
    for (const cell of this.cells.values()) this._drop(cell);
    this.cells.clear();
    this._dropExtras();
    this.micro?.clear();
    if (this.goods) this.goods.key = '';
    this.wantSnap = true;
    this.pending = [];
    this.collapsing = [];
    this.generation = (this.generation || 0) + 1;
    this.frame = new Frame(lat, lon);
    this.japan = inJapan(lat, lon);
    this.elevation.use(this.japan);
    this.baseAlt = null;
    this.center = null;
    this.traffic.stale = true;
    this.place = { name: '', muni: '', town: '' };
    this.ready = this._prime();
  }

  /** 出発地点の標高を 0 にそろえてから、周りを読み始める */
  async _prime() {
    const gen = this.generation;
    // 外壁の写真を読んでから建てる
    await facadesReady;
    const n = 2 ** this.elevation.zoom;
    const u = lonToU(this.frame.lon);
    const v = latToV(this.frame.lat);
    await this.elevation.load(Math.floor(u * n), Math.floor(v * n));
    if (gen !== this.generation) return;
    this.baseAlt = this.elevation.sample(u, v) ?? 0;
    this.stream({ x: 0, z: 0 });
  }

  where(pos) {
    return this.frame.toLatLon(pos.x / this.K, pos.z / this.K);
  }

  /** 緯度経度をゲーム内の座標へ */
  toGame(lat, lon) {
    const w = this.frame.toWorld(lat, lon);
    return { x: w.x * this.K, z: w.z * this.K };
  }

  /** 世界の描く倍率を変える。返り値は、座標に掛ける比 */
  setK(k) {
    const r = k / this.K;
    if (r === 1) return 1;
    this.K = GEO_SCALE.K = k;
    this.geoGroup.scale.setScalar(k);
    for (const cell of this.cells.values()) for (const b of cell.built?.buildings || []) this._scaleRecord(b);
    const marks = new Set(this.marks.values());
    for (const b of this.extras) {
      if (marks.has(b)) continue;
      for (const key of ['x', 'z', 'minX', 'maxX', 'minZ', 'maxZ', 'width', 'depth', 'base', 'roofY', 'height']) if (typeof b[key] === 'number') b[key] *= r;
      b.poly = b.poly.map(([x, z]) => [x * r, z * r]);
      if (b.mesh && b.mesh.parent !== this.geoGroup) {
        b.mesh.position.multiplyScalar(r);
        b.mesh.scale.multiplyScalar(r);
      }
    }
    for (const item of this.marks.values()) this._scaleRecord(item);
    this.collapsing = [];
    this.traffic.rescale(r);
    this.popAt = 0;
    this.focus = null;
    return r;
  }

  /** 実寸の控え(m)から、ゲーム内の寸法を作り直す */
  _scaleRecord(b) {
    const m = (b.m ||= { poly: b.poly, x: b.x, z: b.z, minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ, width: b.width, depth: b.depth, base: b.base, roofY: b.roofY, height: b.height });
    const k = this.K;
    b.poly = m.poly.map(([x, z]) => [x * k, z * k]);
    for (const key of ['x', 'z', 'minX', 'maxX', 'minZ', 'maxZ', 'width', 'depth', 'base', 'roofY', 'height']) b[key] = m[key] * k;
    return b;
  }

  travel(lat, lon) {
    this.setOrigin(lat, lon);
    try {
      localStorage.setItem(PLACE_KEY, JSON.stringify({ lat, lon }));
    } catch {
      /* 保存できなくても遊べる */
    }
  }

  /** v13save が使う */
  get geo() {
    return { where: (pos) => this.where(pos), travel: (lat, lon) => (this.onTravel ? this.onTravel(lat, lon) : this.travel(lat, lon)) };
  }

  /** 側溝を掘る前の地面の高さ(ゲーム内の座標) */
  surface(x, z) {
    return (this.heightTerrain(x / this.K, z / this.K)) * this.K;
  }

  /** 歩ける地面の高さ(ゲーム内の座標)。側溝の中は底になる */
  height(x, z) {
    const mx = x / this.K;
    const mz = z / this.K;
    return (this.heightTerrain(mx, mz) + LIFT - this.micro.dig(mx, mz)) * this.K;
  }

  /** 実寸(m)の地面の高さ */
  heightTerrain(x, z) {
    return this.heightM(x, z);
  }

  heightM(x, z) {
    const f = this.frame;
    const h = this.elevation.sample(f.u0 + x / f.m, f.v0 + z / f.m);
    return h === null || this.baseAlt === null ? 0 : h - this.baseAlt;
  }

  cellAt(x, z) {
    const { cx, cy } = this.frame.cellAt(x / this.K, z / this.K);
    return this.cells.get(`${cx}/${cy}`);
  }

  isWater(x, z) {
    return Boolean(this.cellAt(x, z)?.built?.water.some((ring) => inRing(x / this.K, z / this.K, ring)));
  }

  /* ── 読み込み ── */
  stream(pos) {
    if (this.baseAlt === null) return;
    const { cx, cy } = this.frame.cellAt(pos.x / this.K, pos.z / this.K);
    const R = this.lite ? 1 : 2;
    const key = `${cx}/${cy}`;
    if (this.center !== key) {
      this.center = key;
      this.pending = [];
      for (let dx = -R; dx <= R; dx++) {
        for (let dy = -R; dy <= R; dy++) {
          const k = `${cx + dx}/${cy + dy}`;
          if (!this.cells.has(k)) this.pending.push({ cx: cx + dx, cy: cy + dy, key: k, d: dx * dx + dy * dy });
        }
      }
      this.pending.sort((a, b) => a.d - b.d);
      for (const [k, cell] of this.cells) {
        if (Math.max(Math.abs(cell.cx - cx), Math.abs(cell.cy - cy)) > R + 1) {
          this._drop(cell);
          this.cells.delete(k);
          this.traffic.stale = true;
        }
      }
    }
    while (this.loading < 3 && this.pending.length) this._load(this.pending.shift());
  }

  async _load({ cx, cy, key }) {
    if (this.cells.has(key)) return;
    const gen = this.generation;
    const cell = { cx, cy, key, built: null, data: null, photo: null };
    this.cells.set(key, cell);
    this.loading++;
    try {
      const bounds = this.frame.cellBounds(cx, cy);
      const shift = CELL_Z - this.elevation.zoom;
      const demWait = this.elevation.load(cx >> shift, cy >> shift);
      let data = null;
      let gsi = false;
      if (this.japan) {
        const buf = await fetchBytes(`${GSI}/experimental_bvmap/${CELL_Z}/${cx}/${cy}.pbf`);
        if (buf) {
          data = fromGSI(buf, this.frame, cx, cy);
          gsi = true;
        }
      }
      if (!data) {
        const url = (await osmUrl()).replace('{z}', 14).replace('{x}', cx >> 2).replace('{y}', cy >> 2);
        this.osmCache ||= new Map();
        if (!this.osmCache.has(url)) this.osmCache.set(url, fetchBytes(url).then((b) => (b ? decodeTile(b, OSM_LAYERS) : {})));
        if (this.osmCache.size > 24) this.osmCache.delete(this.osmCache.keys().next().value);
        data = fromOSM(await this.osmCache.get(url), this.frame, cx, cy);
      }
      await demWait;
      // 日本は空中写真を地面に貼る
      const photo = gsi ? await this._photo(cx, cy) : null;
      if (gen !== this.generation || !this.cells.has(key)) return;
      cell.data = data;
      cell.photo = photo;
      cell.bounds = bounds;
      this.attribution = gsi ? '地図・写真・標高: 国土地理院' : '地図: © OpenStreetMap contributors / OpenFreeMap　標高: AWS Terrain Tiles';
    } catch (e) {
      console.warn('[map]', e.message);
      if (gen === this.generation) {
        this.cells.delete(key);
        this.failedAt = performance.now();
        this.center = null;
      }
    } finally {
      this.loading--;
    }
  }

  async _photo(cx, cy) {
    const z = this.lite ? 17 : 18;
    const n = 2 ** (z - CELL_Z);
    const bmps = await Promise.all(Array.from({ length: n * n }, (_, i) => fetchImage(`${GSI}/seamlessphoto/${z}/${cx * n + (i % n)}/${cy * n + Math.floor(i / n)}.jpg`)));
    if (bmps.every((b) => !b)) return null;
    const cv = document.createElement('canvas');
    cv.width = cv.height = n * 256;
    const c = cv.getContext('2d', { willReadFrequently: true });
    c.fillStyle = '#8f8b80';
    c.fillRect(0, 0, cv.width, cv.height);
    bmps.forEach((b, i) => b && c.drawImage(b, (i % n) * 256, Math.floor(i / n) * 256));
    return cv;
  }

  /** 読み込み済みのマスを1つだけ組み立てる */
  _buildNext(pos) {
    let best = null;
    let bd = Infinity;
    for (const cell of this.cells.values()) {
      if (cell.built || !cell.data) continue;
      const d = Math.hypot((cell.bounds.minX + cell.bounds.maxX) / 2 - pos.x / this.K, (cell.bounds.minZ + cell.bounds.maxZ) / 2 - pos.z / this.K);
      if (d < bd) {
        best = cell;
        bd = d;
      }
    }
    if (!best) return;
    clearSites(this.frame, best.data);
    best.built = buildCell(best.data, { bounds: best.bounds, height: (x, z) => this.heightM(x, z), photo: best.photo, japan: this.japan, lite: this.lite });
    best.photo = null;
    best.data = null;
    for (const b of best.built.buildings) {
      this._scaleRecord(b);
      b.id = this._nextDestructibleId++;
      this.destructibleBuildings.push(b);
      this.climbableBuildings.push(b);
    }
    this.geoGroup.add(best.built.group);
    this.traffic.stale = true;
  }

  _drop(cell) {
    if (!cell.built) return;
    const gone = new Set(cell.built.buildings);
    this.destructibleBuildings = this.destructibleBuildings.filter((b) => !gone.has(b));
    this.climbableBuildings = this.climbableBuildings.filter((b) => !gone.has(b));
    this.geoGroup.remove(cell.built.group);
    cell.built.dispose();
  }

  /** ゲーム側が足した建物(最後の砦など)も、同じように当たりを持つ */
  registerDestructibleBuilding(...args) {
    const item = super.registerDestructibleBuilding(...args);
    item.base = this.height(item.x, item.z);
    item.roofY = item.base + item.height;
    item.poly = [[item.minX, item.minZ], [item.maxX, item.minZ], [item.maxX, item.maxZ], [item.minX, item.maxZ]];
    this.extras.push(item);
    return item;
  }

  forget(items) {
    const gone = new Set(items);
    this.destructibleBuildings = this.destructibleBuildings.filter((b) => !gone.has(b));
    this.climbableBuildings = this.climbableBuildings.filter((b) => !gone.has(b));
    this.extras = this.extras.filter((b) => !gone.has(b));
  }

  _dropExtras() {
    for (const b of this.extras) b.mesh?.removeFromParent();
    this.forget(this.extras);
    this.marks.clear();
  }

  primeChunksAt(x, z) {
    this.stream({ x, z });
  }

  getChunkAt() {
    return null;
  }

  updateLOD(playerWorldScale, playerPos, velocity) {
    if (!playerPos) return;
    if (this.failedAt && performance.now() - this.failedAt > 4000) this.failedAt = 0;
    // ムービーの中ではカメラの注視点が渡ってくる。主人公から遠い点では地図を読み替えない
    const player = Boolean(velocity);
    const K = this.K;
    if (player) this.focus = playerPos;
    else if (this.focus && Math.hypot(playerPos.x - this.focus.x, playerPos.z - this.focus.z) > 250 * K) playerPos = this.focus;
    if (!this.failedAt) this.stream(playerPos);
    this._buildNext(playerPos);
    if (player && this.baseAlt !== null) updateMarks(this, playerPos);
    if (player && this.baseAlt !== null) this.micro.update(playerPos, Math.min(0.05, (performance.now() - (this.lastTick || performance.now())) / 1000));
    if (this.baseAlt !== null) this.goods.update(this.cells, playerPos.x / this.K, playerPos.z / this.K);
    this.horizon.position.set(playerPos.x / K, this.heightM(playerPos.x / K, playerPos.z / K) - 6, playerPos.z / K);
    this.skyDome?.position.set(playerPos.x, 0, playerPos.z);
    const now = performance.now();
    const dt = Math.min(0.05, (now - (this.lastTick || now)) / 1000);
    this.lastTick = now;
    this._animate(dt);
    this._address(playerPos);
    if (player) {
      this._snap(playerPos);
      this._populate(playerPos);
    }
    // 夜の窓明かり。信号は20秒で色が変わる
    const hour = this.hour ?? 12;
    setNight(hour >= 18.5 || hour < 5 ? 1 : hour >= 17 ? (hour - 17) / 1.5 : hour < 6.5 ? (6.5 - hour) / 1.5 : 0);
  }

  update(...args) {
    this.updateLOD(...args);
  }

  setTimeOfDay(hour) {
    this.hour = hour;
    super.setTimeOfDay(hour);
  }

  /* ── 地名 ── */
  async _address(pos) {
    const now = performance.now();
    if (now - (this.askedAt || 0) < 4000 || this.asking) return;
    this.askedAt = now;
    const { lat, lon } = this.where(pos);
    const gen = this.generation;
    if (!this.japan) {
      // 海外は地図の地名から一番近いもの
      let best = null;
      let bd = 1500;
      for (const cell of this.cells.values()) {
        for (const l of cell.built?.labels || []) {
          const d = Math.hypot(l.x - pos.x / this.K, l.z - pos.z / this.K);
          if (d < bd) {
            bd = d;
            best = l.text;
          }
        }
      }
      if (best) this.place = { name: best, muni: best, town: best };
      return;
    }
    const key = `${lat.toFixed(3)},${lon.toFixed(3)}`;
    this.asking = true;
    try {
      if (!this.addressCache.has(key)) {
        const res = await fetch(`https://mreversegeocoder.gsi.go.jp/reverse-geocoder/LonLatToAddress?lat=${lat.toFixed(6)}&lon=${lon.toFixed(6)}`, { signal: AbortSignal.timeout(8000) });
        this.addressCache.set(key, (await res.json()).results || null);
      }
      const r = this.addressCache.get(key);
      const names = await loadMuni();
      if (r && gen === this.generation) {
        const muni = names[String(Number(r.muniCd))] || '';
        const town = r.lv01Nm === '-' ? '' : r.lv01Nm;
        this.place = { muni, town, name: `${muni}${town}` };
      }
    } catch {
      /* 次の機会に */
    } finally {
      this.asking = false;
    }
  }

  /* ── 出発地点 ── */
  /** 建物の中に出てしまったら、すぐ外の道へ */
  _snap(pos) {
    if (!this.wantSnap) return;
    const cell = this.cellAt(pos.x, pos.z)?.built;
    if (!cell) return;
    this.wantSnap = false;
    const K = this.K;
    const solidAt = (x, z) => cell.solid.at(x / K, z / K).some((b) => inRing(x, z, b.poly));
    if (!solidAt(pos.x, pos.z)) return;
    let best = null;
    let bd = Infinity;
    for (const p of cell.walk) {
      const d = Math.hypot(p[0] * K - pos.x, p[2] * K - pos.z);
      if (d < bd && !solidAt(p[0] * K, p[2] * K)) {
        best = p;
        bd = d;
      }
    }
    if (best) pos.set(best[0] * K, best[1] * K, best[2] * K);
  }

  /* ── 生き物 ── */
  _park(e) {
    e.geoParked = true;
    e.position.set(1e6, 0, 1e6);
    e.homeX = e.homeZ = 1e6;
    e.mesh.visible = false;
  }

  _place(e, x, z) {
    const y = this.height(x, z);
    e.geoParked = false;
    e.position.set(x, y, z);
    e.homeX = x;
    e.homeY = y;
    e.homeZ = z;
    e.isUnderground = e.forceUnderground = false;
    e.huntState = 'unaware';
    e.alertness = 0;
    e.v10Leaving = 0;
    e.v10Roof = false;
    e.danger = Math.random() < 0.25;
    e.yaw = Math.random() * Math.PI * 2;
    e.mesh.rotation.y = e.yaw;
    // 遠くへ行った人は、次に会う時は別の人
    if (e.subType === 'human' && e.life && !e.life.driven) delete e.life;
  }

  /** 最初の世界の生き物を、今いる場所の周りへ配り直し続ける。距離は体の大きさごとに実寸で決める */
  _ring(e) {
    const K = this.K;
    // 虫は足元の世界に、大きな生き物は街の中に。単位はゲーム内の座標
    if (e.bodyLength < 0.15) {
      const max = Math.min(230, Math.max(3.2, 460 / K)) * K;
      return { max, min: Math.min(max * 0.4, 45) };
    }
    if (e.bodyLength < 0.8) return { max: 45 * K, min: Math.max(2.5 * K, 30) };
    return { max: 90 * K, min: Math.max(5 * K, 30) };
  }

  _populate(pos) {
    const pm = this.preyManager;
    const now = performance.now();
    if (!pm || (this.popFor === pm && this.popGen === this.generation && now - this.popAt < 400)) return;
    this.popAt = now;
    if (this.popFor !== pm || this.popGen !== this.generation) {
      const moved = this.popFor === pm;
      this.popFor = pm;
      this.popGen = this.generation;
      this.introDone = false;
      for (const e of pm.entities) {
        // 移動前の場所で後から現れた相手(駆除隊など)は、そこに置いていく
        if (moved && !e.geoPop) {
          e.alive = false;
          e.respawnTimer = Infinity;
          e.v10Gone = true;
          e.mesh.visible = false;
          continue;
        }
        if (e.life?.driven) continue;
        e.geoHome ??= classicRegion(e.homeX, e.homeZ).id;
        e.geoPop = true;
        this._park(e);
      }
    }
    const K = this.K;
    const at = this.where(pos);
    const region = this.japan ? regionOf(at.lat, at.lon) || 'kanto' : 'kanto';
    let near = 0;
    const pool = [];
    for (const e of pm.entities) {
      if (!e.geoPop || e.category === 'cars' || e.category === 'trucks' || e.respawnTimer > 1e7) continue;
      const d = e.geoParked ? Infinity : Math.hypot(e.position.x - pos.x, e.position.z - pos.z);
      if (e.isNamedBoss) {
        const site = BOSS_SITES[e.bossId];
        const w = site && this.toGame(...site);
        if (w && e.geoParked && Math.hypot(w.x - pos.x, w.z - pos.z) < 220 * K) this._place(e, w.x, w.z);
        else if (!e.geoParked && d > 300 * K) this._park(e);
        continue;
      }
      if (d < this._ring(e).max * 1.35) {
        near++;
        continue;
      }
      if ((e.geoHome !== 'kanto' && e.geoHome !== region) || e.inCombatWithPlayer || e.isBeingFedOn || e.isBeingDragged) continue;
      pool.push(e);
    }
    // 始めてすぐは、目の前に食べられる相手を4匹並べる
    if (!this.introDone) {
      this.introDone = true;
      const own = pool.filter((e) => e.category === 'same_species' && e.subType === pm.playerSpeciesId).slice(0, 4);
      own.forEach((e, i) => {
        this._place(e, pos.x, pos.z + [2.6, 5.2, 8.2, 11.6][i]);
        pool.splice(pool.indexOf(e), 1);
        near++;
      });
    }
    let need = Math.min(50, (this.lite ? 90 : 160) - near);
    while (need > 0 && pool.length) {
      const e = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
      const ring = this._ring(e);
      for (let i = 0; i < 16; i++) {
        const a = Math.random() * Math.PI * 2;
        // 近いほど密に
        const d = ring.min + (ring.max - ring.min) * Math.random() ** 1.4;
        const x = pos.x + Math.sin(a) * d;
        const z = pos.z + Math.cos(a) * d;
        const cell = this.cellAt(x, z)?.built;
        if (!cell) continue;
        if (cell.solid.at(x / K, z / K).some((b) => inRing(x, z, b.poly)) || this.isWater(x, z)) continue;
        this._place(e, x, z);
        need--;
        break;
      }
    }
  }

  /* ── 建物を調べる ── */
  _queryChunkBuckets(_buckets, x, z, radius) {
    return this.buildingsNear(x, z, radius);
  }

  buildingsNear(x, z, radius) {
    const out = this.extras.filter((b) => x > b.minX - radius && x < b.maxX + radius && z > b.minZ - radius && z < b.maxZ + radius);
    const seen = new Set();
    const half = this.frame.cell / 2;
    const K = this.K;
    // 升目の索引は実寸(m)
    x /= K;
    z /= K;
    radius /= K;
    for (const cell of this.cells.values()) {
      if (!cell.built) continue;
      const b = cell.bounds;
      if (Math.abs(x - (b.minX + b.maxX) / 2) > half + radius + 40 || Math.abs(z - (b.minZ + b.maxZ) / 2) > half + radius + 40) continue;
      const step = 32;
      for (let gx = x - radius; gx <= x + radius + step; gx += step) {
        for (let gz = z - radius; gz <= z + radius + step; gz += step) {
          for (const item of cell.built.solid.at(Math.min(gx, x + radius), Math.min(gz, z + radius))) {
            if (!seen.has(item)) {
              seen.add(item);
              out.push(item);
            }
          }
        }
      }
    }
    return this.micro.solids(x, z, radius, out);
  }

  /** 建物までの距離(中にいれば 0) */
  distanceTo(b, x, z) {
    return inRing(x, z, b.poly) ? 0 : nearestOnLine(x, z, b.poly, true).d;
  }

  getClimbableAt(x, z, y, playerWorldScale = 0.5, isUnderground = false) {
    if (isUnderground || !this.frame) return null;
    const margin = 0.6 + playerWorldScale * 0.65;
    let best = null;
    for (const b of this.buildingsNear(x, z, margin)) {
      if (b.state === 'collapsed' || b.flat || y >= b.roofY + 0.3 || y < b.base - 1.5) continue;
      // くぼんだ店の天井の下では、上の階の壁には吸い付かない
      if (b.floating && y < b.base && inRing(x, z, b.poly)) continue;
      if (x < b.minX - margin || x > b.maxX + margin || z < b.minZ - margin || z > b.maxZ + margin) continue;
      const dist = this.distanceTo(b, x, z);
      // 同じ壁が上下に分かれている時は、高い方を登る
      if (dist <= margin && (!best || dist < best.dist - 0.01 || (dist < best.dist + 0.01 && b.roofY > best.roofY))) best = { type: 'building', building: b, roofY: b.roofY, height: b.height, dist };
    }
    if (best) return best;
    for (const tree of this._trees(x, z)) {
      const t = this._tree(tree);
      const dist = Math.hypot(x - t.x, z - t.z);
      if (Math.abs(dist - t.trunkRadius) <= margin && y < t.canopyY + 0.5) return { type: 'tree', tree: t, roofY: t.canopyY, height: t.height, canopyY: t.canopyY, dist };
    }
    return null;
  }

  /** 近くの木と、足元の茎(草や雨どい) */
  _trees(x, z) {
    const trees = this.cellAt(x, z)?.built?.trees || [];
    const stems = this.micro.stems(x / this.K, z / this.K);
    return stems.length ? stems.concat(trees) : trees;
  }

  /** 木の寸法をゲーム内の座標で(倍率が変わるまで使い回す) */
  _tree(t) {
    const K = this.K;
    if (t.g?.K !== K) t.g = { K, x: t.x * K, z: t.z * K, trunkRadius: t.trunkRadius * K, height: t.height * K, canopyY: t.canopyY * K, canopyRadius: t.canopyRadius * K };
    return t.g;
  }

  getGroundHeightAt(x, z, currentY = 0, playerWorldScale = 0.5) {
    const ground = this.height(x, z);
    const cell = this.cellAt(x, z)?.built;
    if (!cell) return ground;
    let y = ground;
    for (const b of this.extras) if (b.state !== 'collapsed' && currentY >= b.roofY - 1.8 && inRing(x, z, b.poly)) y = Math.max(y, b.roofY);
    const K = this.K;
    for (const b of cell.solid.at(x / K, z / K)) {
      // 店の床は、坂で数cm高くなっても乗れる(下へもぐらせない)
      if (b.state !== 'collapsed' && !b.ceiling && currentY >= (b.flat ? b.base : b.roofY - 1.8) && inRing(x, z, b.poly)) y = Math.max(y, b.roofY);
    }
    for (const b of this.micro.solids(x / K, z / K, 0, [])) {
      if (currentY >= b.roofY - 1.8 && inRing(x, z, b.poly)) y = Math.max(y, b.roofY);
    }
    for (const tree of this._trees(x, z)) {
      const t = this._tree(tree);
      if (currentY >= t.canopyY - 2 && Math.hypot(x - t.x, z - t.z) <= t.canopyRadius) y = Math.max(y, t.canopyY);
    }
    for (const r of cell.roads) {
      if (!r.motorway) continue;
      const near = nearestOnLine(x / K, z / K, r.pts.map((p) => [p[0], p[2]]));
      const top = r.pts[near.i][1] * K;
      if (near.d <= r.w / 2 && currentY >= top - 1.5) y = Math.max(y, top);
    }
    return y;
  }

  clipCamera(target, cam) {
    // カメラが建物の中に入る時は、虫の側へ寄せる
    for (let i = 0; i < 8; i++) {
      // 側溝のフタのような薄い物は、下にもぐったカメラまで「中」と数えない
      const hit = this.buildingsNear(cam.x, cam.z, 1).some((b) => b.state !== 'collapsed' && cam.y < b.roofY && (!(b.micro || b.floating) || cam.y > b.base) && inRing(cam.x, cam.z, b.poly));
      if (!hit) break;
      cam.x += (target.x - cam.x) * 0.22;
      cam.z += (target.z - cam.z) * 0.22;
    }
    const floor = this.height(cam.x, cam.z) + 0.25;
    if (cam.y < floor) cam.y = floor;
    return cam;
  }

  checkLineOfSightOcclusion(fromX, fromZ, toX, toZ, fromY = 0, toY = 0) {
    const n = Math.min(24, Math.ceil(Math.hypot(toX - fromX, toZ - fromZ) / 3));
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const x = fromX + (toX - fromX) * t;
      const z = fromZ + (toZ - fromZ) * t;
      const y = fromY + (toY - fromY) * t + 1.4;
      if (this.cellAt(x, z)?.built?.solid.at(x / this.K, z / this.K).some((b) => b.state !== 'collapsed' && y < b.roofY && inRing(x, z, b.poly))) return true;
    }
    return false;
  }

  /* ── 壊す ── */
  attackBuildingAt(pos, radius, damage, attackType = 'charge', speciesId = 'beetle', soundManager = null, juiceManager = null, filterFn = null, options = {}) {
    if (options.playerStage !== undefined && options.playerStage < 7 && !options.isCascade) return [];
    const hits = [];
    for (const b of this.buildingsNear(pos.x, pos.z, radius)) {
      if (b.state === 'collapsed' || (filterFn && !filterFn(b)) || this.distanceTo(b, pos.x, pos.z) > radius) continue;
      const wasPristine = b.state === 'pristine';
      b.hp -= damage;
      const destroyed = b.hp <= 0;
      const fx = b.x - pos.x;
      const fz = b.z - pos.z;
      const l = Math.hypot(fx, fz) || 1;
      if (destroyed) {
        b.state = 'collapsed';
        this.collapsing.push({ b, t: 0, fx: fx / l, fz: fz / l, from: this._snapshot(b) });
        this.destructionStats.totalDestroyed++;
        this.destructionStats.byCategory.building++;
        this.spawnDebrisBurst(b.x, b.base + Math.min(10, b.height * 0.4), b.z, 'building', attackType, 14, fx / l, fz / l, 1.6);
        soundManager?.playBuildingCrash(speciesId);
        juiceManager?.triggerBuildingDestructionJuice(new THREE.Vector3(b.x, b.base + Math.min(18, b.height * 0.35), b.z), attackType);
      } else {
        b.state = 'cracked';
        this._tint(b, 0.72);
        this.spawnDebrisBurst(b.x, b.base + Math.min(8, b.height * 0.3), b.z, 'building', attackType, 6, fx / l, fz / l, 1);
        soundManager?.playBuildingCrash(speciesId);
        juiceManager?.triggerCameraShake(0.38, 0.24);
      }
      hits.push({ building: b, category: 'building', isProp: false, destructionStyle: attackType, isCascade: false, destroyed, wasPristine, damageDealt: damage, remainingHp: Math.max(0, Math.ceil(b.hp)), maxHp: b.maxHp, gpReward: destroyed ? 1400 : wasPristine ? 350 : 120 });
      if (hits.length >= 6) break;
    }
    if (options.includeVehicles !== false && this.preyManager?.damageVehiclesAt) {
      hits.push(...(this.preyManager.damageVehiclesAt(pos, radius, damage, attackType, speciesId, soundManager, juiceManager, filterFn, options) || []));
    }
    return hits;
  }

  _snapshot(b) {
    return Object.entries(b.ranges || {}).map(([k, [start, count]]) => {
      const attr = b.meshes[k].geometry.attributes.position;
      return { attr, start, pos: attr.array.slice(start * 3, (start + count) * 3) };
    });
  }

  _tint(b, k) {
    for (const [name, [start, count]] of Object.entries(b.ranges || {})) {
      const col = b.meshes[name].geometry.attributes.color;
      if (!col) continue;
      for (let i = start * 3; i < (start + count) * 3; i++) col.array[i] *= k;
      col.needsUpdate = true;
    }
  }

  /** 崩れる建物: 下へつぶれて、瓦礫の山になる */
  _animate(dt) {
    for (let i = this.collapsing.length - 1; i >= 0; i--) {
      const c = this.collapsing[i];
      c.t = Math.min(1, c.t + dt / 0.9);
      const e = c.t * c.t;
      for (const { attr, start, pos } of c.from) {
        for (let k = 0; k < pos.length; k += 3) {
          const floor = c.b.ground ?? c.b.m?.base ?? c.b.base;
          const hy = pos[k + 1] - floor;
          const j = Math.sin(pos[k] * 7.1 + pos[k + 2] * 3.7 + hy);
          const o = start * 3 + k;
          attr.array[o] = pos[k] + (c.fx * hy * 0.22 + j * 1.6) * e;
          attr.array[o + 1] = floor + hy * (1 - e * 0.9) + Math.abs(j) * 0.8 * e;
          attr.array[o + 2] = pos[k + 2] + (c.fz * hy * 0.22 + Math.cos(j * 9) * 1.6) * e;
        }
        attr.needsUpdate = true;
      }
      // ひとまとめの形を持つ建物は、そのまま縮めてつぶす
      if (!c.b.ranges && c.b.mesh) c.b.mesh.scale.y = 1 - e * 0.85;
      if (c.t >= 1) {
        this._tint(c.b, 0.55);
        this.collapsing.splice(i, 1);
      }
    }
    this.traffic.signalClock = (this.traffic.signalClock || 0) + dt;
  }

  restoreDestructibles() {
    // 壊した建物のある区画だけを読み直して、元に戻す
    this.collapsing = [];
    this._dropExtras();
    for (const [key, cell] of this.cells) {
      if (!cell.built?.buildings.some((b) => b.state !== 'pristine')) continue;
      this._drop(cell);
      this.cells.delete(key);
      this.center = null;
      this.traffic.stale = true;
    }
    this.destructionStats.totalDestroyed = 0;
    this.destructionStats.byCategory.building = 0;
  }

  /* ── 土地の情報 ── */
  getCurrentZone(position) {
    const green = this.isForestOrNatureZone(position.x, position.z);
    const name = this.place.name || (this.japan ? '読み込み中…' : 'Loading…');
    return {
      id: `geo-${this.place.muni || this.generation}`,
      name: green ? `${name} の緑地` : name,
      description: this.attribution || '地図を読み込んでいます',
      bounds: null,
      priority: 1
    };
  }

  getJapanRegionAt(x, z) {
    if (!this.japan) return { id: 'abroad', name: this.place.name || '海外', shortName: this.place.town || '海外', color: '#94a3b8', biome: 'city' };
    const { lat, lon } = this.where({ x, z });
    const id = regionOf(lat, lon);
    const region = JAPAN_REGIONS.find((r) => r.id === id) || JAPAN_REGIONS.find((r) => r.id === 'kanto');
    return { ...region, shortName: this.place.town || this.place.muni || region.shortName };
  }

  getNearestJapanLandmark() {
    return null;
  }

  isForestOrNatureZone(x, z, pad = 2) {
    const cell = this.cellAt(x, z)?.built;
    if (!cell) return false;
    let n = 0;
    const K = this.K;
    for (const g of cell.greens) if (Math.abs(g[0] - x / K) < 8 + pad && Math.abs(g[2] - z / K) < 8 + pad && ++n >= 3) return true;
    return false;
  }

  getSurfaceMaterialAt(x, z, y = 0, isUnderground = false, isClimbingTree = false, isClimbingWall = false) {
    if (isClimbingTree) return SURFACE_MATERIALS.wood;
    if (isClimbingWall) return SURFACE_MATERIALS.concrete;
    if (this.isWater(x, z)) return SURFACE_MATERIALS.water;
    return this.isForestOrNatureZone(x, z, 0) ? SURFACE_MATERIALS.grass : SURFACE_MATERIALS.concrete;
  }

  isPointInUndergroundWalkable() {
    return false;
  }

  getWaterCurrentAt() {
    return null;
  }

  getUpdraftAt() {
    return null;
  }

  isUnderTreeCanopy(x, z, y = 0) {
    return Boolean(this.cellAt(x, z)?.built?.trees.some((tree) => {
      const t = this._tree(tree);
      return y < t.canopyY && Math.hypot(x - t.x, z - t.z) <= t.canopyRadius;
    }));
  }

  constrainVehicleToRoad(ent, nextX, nextZ) {
    return { x: nextX, z: nextZ, yaw: ent.yaw, redirected: false };
  }
}
