// 地図: 右下の周辺図と、好きな場所へ移れる全画面の地図。遊ぶ世界と地図は同じ一つの地球。
import { lonToU, latToV, uToLon, vToLat, inJapan } from './v14geo.js';

const CHIPS = {
  日本: [
    ['上野公園', 35.71475, 139.77345], ['渋谷', 35.6595, 139.7005], ['新宿', 35.6896, 139.7006], ['札幌', 43.0618, 141.3545], ['仙台', 38.2601, 140.8821], ['横浜', 35.4437, 139.638],
    ['金沢', 36.5613, 136.6562], ['名古屋', 35.1709, 136.8815], ['京都', 35.0037, 135.7749], ['大阪', 34.6687, 135.5013], ['神戸', 34.6913, 135.1956], ['広島', 34.3955, 132.4596],
    ['高松', 34.3428, 134.0466], ['福岡', 33.5902, 130.4017], ['鹿児島', 31.5966, 130.5571], ['那覇', 26.2144, 127.6792], ['富士山のふもと', 35.5012, 138.7638]
  ],
  世界: [
    ['ニューヨーク', 40.758, -73.9855], ['サンフランシスコ', 37.7936, -122.3965], ['ロサンゼルス', 34.1016, -118.3268], ['メキシコシティ', 19.4326, -99.1332], ['リオデジャネイロ', -22.9711, -43.1822],
    ['ロンドン', 51.5101, -0.134], ['パリ', 48.8698, 2.3075], ['ローマ', 41.8986, 12.4769], ['バルセロナ', 41.3917, 2.165], ['ベルリン', 52.5163, 13.3777], ['モスクワ', 55.7539, 37.6208],
    ['カイロ', 30.0444, 31.2357], ['ドバイ', 25.1972, 55.2744], ['ムンバイ', 18.9398, 72.8355], ['バンコク', 13.7466, 100.5347], ['シンガポール', 1.2834, 103.8607], ['香港', 22.2819, 114.1582],
    ['ソウル', 37.5636, 126.982], ['北京', 39.9138, 116.3974], ['台北', 25.0424, 121.508], ['シドニー', -33.8688, 151.2093]
  ]
};

const el = (tag, props = {}, ...kids) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
};

export class MapScreen {
  constructor(v9) {
    this.v9 = v9;
    this.game = v9.game;
    this.active = false;
    this.tiles = new Map();
    this.center = { u: lonToU(139.77), v: latToV(35.71) };
    this.zoom = 14;

    const open = (this.openBtn = el('button', { id: 'v14-map-open', type: 'button', textContent: '地図で移動', className: 'hidden' }));
    document.body.append(open);
    open.addEventListener('click', () => this.open());

    // 地図と標高の出典は、遊んでいる間も出しておく(周辺図の無いスマホ向け)
    this.note = el('div', { id: 'v14-credit' });
    document.body.append(this.note);

    this.canvas = el('canvas', { className: 'm-canvas' });
    this.input = el('input', { type: 'search', placeholder: '住所・地名・国名で探す', autocomplete: 'off', enterKeyHint: 'search' });
    const form = el('form', { className: 'm-search' }, this.input, el('button', { type: 'submit', textContent: '探す' }));
    const close = el('button', { type: 'button', textContent: '閉じる' });
    this.results = el('div', { className: 'm-results hidden' });
    const chips = el('div', { className: 'm-chips' });
    for (const [group, list] of Object.entries(CHIPS)) {
      const row = el('div', {}, el('b', { textContent: group }));
      for (const [name, lat, lon] of list) {
        const b = el('button', { type: 'button', textContent: name });
        b.addEventListener('click', () => this.pick(lat, lon, name, 15));
        row.append(b);
      }
      chips.append(row);
    }
    const plus = el('button', { type: 'button', textContent: '＋' });
    const minus = el('button', { type: 'button', textContent: '−' });
    this.label = el('span', { textContent: '地図を押して行き先を選んでください' });
    this.goBtn = el('button', { type: 'button', textContent: 'ここへ行く', className: 'm-go hidden' });
    this.credit = el('small');
    this.ui = el('div', { id: 'v14-map', className: 'hidden' },
      this.canvas,
      el('div', { className: 'm-top' }, form, close),
      this.results,
      chips,
      el('div', { className: 'm-zoom' }, plus, minus),
      el('div', { className: 'm-bottom' }, this.label, this.goBtn, this.credit));
    document.body.append(this.ui);

    close.addEventListener('click', () => this.leave());
    plus.addEventListener('click', () => this.zoomBy(1));
    minus.addEventListener('click', () => this.zoomBy(-1));
    this.goBtn.addEventListener('click', () => {
      const pin = this.pin;
      this.leave();
      if (pin) this.game.travel(pin.lat, pin.lon, pin.name);
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      this.search(this.input.value.trim());
    });
    // 地図を開いている間の打鍵は、ゲームに渡さない
    for (const type of ['keydown', 'keyup']) {
      this.ui.addEventListener(type, (e) => {
        e.stopPropagation();
        if (type === 'keydown' && e.code === 'Escape') this.leave();
      });
    }
    this._bindPointer();
    window.addEventListener('resize', () => this.active && this.draw());
  }

  open() {
    const g = this.game;
    if (this.active || !g.isPlaying || !g.worldManager.isGeo) return;
    const here = g.worldManager.where(g.player.position);
    this.here = here;
    this.center = { u: lonToU(here.lon), v: latToV(here.lat) };
    this.zoom = 14;
    this.pin = null;
    this.goBtn.classList.add('hidden');
    this.results.classList.add('hidden');
    this.label.textContent = `いまの場所: ${g.worldManager.place.name || `${here.lat.toFixed(4)}, ${here.lon.toFixed(4)}`}`;
    this.active = true;
    this.ui.classList.remove('hidden');
    this.ui.tabIndex = -1;
    this.ui.focus();
    document.body.classList.add('v14-map-open');
    this.draw();
  }

  leave() {
    if (!this.active) return;
    this.active = false;
    this.ui.classList.add('hidden');
    document.body.classList.remove('v14-map-open');
    document.activeElement?.blur?.();
    this.game.lastTime = performance.now();
  }

  /** 開いている間は true(ゲームを止める) */
  frame() {
    const credit = this.game.isPlaying && this.game.worldManager.isGeo ? this.game.worldManager.attribution : '';
    if (this.note.textContent !== credit) this.note.textContent = credit;
    this.openBtn.classList.toggle('hidden', this.active || !this.game.isPlaying || !this.game.worldManager.isGeo || Boolean(this.v9.cine.cur));
    return this.active;
  }

  zoomBy(dz, sx, sy) {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    const before = this._uv(sx ?? w / 2, sy ?? h / 2);
    this.zoom = Math.max(2, Math.min(18, this.zoom + dz));
    const after = this._uv(sx ?? w / 2, sy ?? h / 2);
    this.center.u += before.u - after.u;
    this.center.v += before.v - after.v;
    this.draw();
  }

  _uv(sx, sy) {
    const s = 256 * 2 ** this.zoom;
    return { u: this.center.u + (sx - this.canvas.clientWidth / 2) / s, v: this.center.v + (sy - this.canvas.clientHeight / 2) / s };
  }

  _bindPointer() {
    const points = new Map();
    let moved = 0;
    let gap = 0;
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId);
      points.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (points.size === 1) moved = 0;
      gap = 0;
    });
    c.addEventListener('pointermove', (e) => {
      const last = points.get(e.pointerId);
      if (!last) return;
      const dx = e.clientX - last.x;
      const dy = e.clientY - last.y;
      points.set(e.pointerId, { x: e.clientX, y: e.clientY });
      moved += Math.abs(dx) + Math.abs(dy);
      if (points.size === 2) {
        const [a, b] = [...points.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (gap) this.zoomBy(Math.log2(d / gap), (a.x + b.x) / 2, (a.y + b.y) / 2);
        gap = d;
        moved = 99;
        return;
      }
      const s = 256 * 2 ** this.zoom;
      this.center.u -= dx / s;
      this.center.v = Math.max(0.02, Math.min(0.98, this.center.v - dy / s));
      this.draw();
    });
    const up = (e) => {
      if (!points.delete(e.pointerId) || points.size || moved > 8 || e.type !== 'pointerup') return;
      const r = c.getBoundingClientRect();
      const p = this._uv(e.clientX - r.left, e.clientY - r.top);
      const u = ((p.u % 1) + 1) % 1;
      this.pick(vToLat(p.v), uToLon(u));
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      const r = c.getBoundingClientRect();
      this.zoomBy(Math.max(-0.6, Math.min(0.6, -e.deltaY * 0.004)), e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });
  }

  /** 行き先を選ぶ。name が無ければ地名を調べる */
  async pick(lat, lon, name, zoom) {
    this.pin = { lat, lon, name: name || '' };
    this.results.classList.add('hidden');
    if (zoom) {
      this.zoom = zoom;
      this.center = { u: lonToU(lon), v: latToV(lat) };
    }
    this.goBtn.classList.remove('hidden');
    this.label.textContent = name || `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
    this.draw();
    if (name) return;
    const pin = this.pin;
    try {
      let found = '';
      if (inJapan(lat, lon)) {
        const r = (await (await fetch(`https://mreversegeocoder.gsi.go.jp/reverse-geocoder/LonLatToAddress?lat=${lat.toFixed(6)}&lon=${lon.toFixed(6)}`)).json()).results;
        const muni = r && (await (await fetch('./assets/data/muni.json')).json())[String(Number(r.muniCd))];
        if (muni) found = `${muni}${r.lv01Nm === '-' ? '' : r.lv01Nm}`;
      } else if (this.zoom >= 5) {
        const r = await (await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&zoom=14&accept-language=ja&lat=${lat.toFixed(6)}&lon=${lon.toFixed(6)}`)).json();
        found = String(r.display_name || '').split(',').slice(0, 3).join(' ');
      }
      if (found && this.pin === pin) {
        pin.name = found;
        this.label.textContent = found;
      }
    } catch {
      /* 名前が分からなくても行ける */
    }
  }

  async search(q) {
    if (!q) return;
    this.results.classList.remove('hidden');
    this.results.replaceChildren(el('span', { textContent: '探しています…' }));
    const get = async (url, map) => {
      try {
        return map(await (await fetch(url, { signal: AbortSignal.timeout(12000) })).json());
      } catch {
        return [];
      }
    };
    const [japan, world] = await Promise.all([
      get(`https://msearch.gsi.go.jp/address-search/AddressSearch?q=${encodeURIComponent(q)}`, (list) => list.slice(0, 6).map((f) => ({ name: String(f.properties.title), lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0] }))),
      get(`https://nominatim.openstreetmap.org/search?format=json&limit=6&accept-language=ja&q=${encodeURIComponent(q)}`, (list) => list.map((f) => ({ name: String(f.display_name), lat: Number(f.lat), lon: Number(f.lon) })))
    ]);
    const found = [...japan, ...world].filter((f) => Number.isFinite(f.lat) && Number.isFinite(f.lon));
    this.results.replaceChildren(...found.map((f) => {
      const b = el('button', { type: 'button', textContent: f.name });
      b.addEventListener('click', () => this.pick(f.lat, f.lon, f.name, 16));
      return b;
    }));
    if (!found.length) this.results.append(el('span', { textContent: '見つかりませんでした' }));
  }

  _tile(z, x, y) {
    const n = 2 ** z;
    const japan = z <= 8 || inJapan(vToLat((y + 0.5) / n), uToLon((x + 0.5) / n));
    const url = z <= 8 ? `https://cyberjapandata.gsi.go.jp/xyz/std/${z}/${x}/${y}.png` : japan ? `https://cyberjapandata.gsi.go.jp/xyz/pale/${z}/${x}/${y}.png` : `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
    let img = this.tiles.get(url);
    if (!img) {
      img = new Image();
      img.onload = () => this.active && this.draw();
      img.src = url;
      this.tiles.set(url, img);
      if (this.tiles.size > 400) this.tiles.delete(this.tiles.keys().next().value);
    }
    return img.complete && img.naturalWidth ? img : null;
  }

  draw() {
    if (this.drawing) return;
    this.drawing = requestAnimationFrame(() => {
      this.drawing = 0;
      const c = this.canvas;
      const w = c.clientWidth;
      const h = c.clientHeight;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (c.width !== Math.round(w * dpr)) c.width = Math.round(w * dpr);
      if (c.height !== Math.round(h * dpr)) c.height = Math.round(h * dpr);
      const x = c.getContext('2d');
      x.setTransform(dpr, 0, 0, dpr, 0, 0);
      x.fillStyle = '#b9d3ee';
      x.fillRect(0, 0, w, h);
      const tz = Math.max(2, Math.min(18, Math.round(this.zoom)));
      const n = 2 ** tz;
      const size = 256 * 2 ** (this.zoom - tz);
      const left = this.center.u * n * size - w / 2;
      const top = this.center.v * n * size - h / 2;
      for (let tx = Math.floor(left / size); tx * size < left + w; tx++) {
        for (let ty = Math.floor(top / size); ty * size < top + h; ty++) {
          if (ty < 0 || ty >= n) continue;
          const img = this._tile(tz, ((tx % n) + n) % n, ty);
          if (img) x.drawImage(img, tx * size - left, ty * size - top, size + 0.5, size + 0.5);
        }
      }
      const s = 256 * 2 ** this.zoom;
      const mark = (p, color, text) => {
        const px = (lonToU(p.lon) - this.center.u) * s + w / 2;
        const py = (latToV(p.lat) - this.center.v) * s + h / 2;
        x.fillStyle = color;
        x.strokeStyle = '#fff';
        x.lineWidth = 3;
        x.beginPath();
        x.arc(px, py, 9, 0, Math.PI * 2);
        x.fill();
        x.stroke();
        x.font = '800 13px sans-serif';
        x.textAlign = 'center';
        x.lineWidth = 4;
        x.strokeText(text, px, py - 16);
        x.fillText(text, px, py - 16);
      };
      if (this.here) mark(this.here, '#2563eb', '現在地');
      if (this.pin) mark(this.pin, '#dc2626', '行き先');
      this.credit.textContent = '地図・住所検索: 国土地理院　© OpenStreetMap contributors';
    });
  }
}

/** 右下の周辺図: 読み込んだ道路・建物・生き物を、北を上にして描く */
export function drawGeoMap(ctx, w, h, game) {
  const p = game.player;
  const world = game.worldManager;
  const { x: cx, z: cz } = p.position;
  const radius = 130 + p.worldScale * 18;
  const s = w / (radius * 2);
  const halfZ = h / s / 2;
  const X = (x) => w / 2 + (x - cx) * s;
  const Z = (z) => h / 2 + (z - cz) * s;
  const near = [...world.cells.values()].filter((c) => c.built && c.bounds.maxX > cx - radius && c.bounds.minX < cx + radius && c.bounds.maxZ > cz - halfZ && c.bounds.minZ < cz + halfZ);

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#26382c';
  ctx.fillRect(0, 0, w, h);
  const path = (pts, xi, zi) => {
    pts.forEach((q, i) => (i ? ctx.lineTo(X(q[xi]), Z(q[zi])) : ctx.moveTo(X(q[xi]), Z(q[zi]))));
  };

  ctx.fillStyle = '#2f6690';
  for (const c of near) {
    for (const ring of c.built.water) {
      ctx.beginPath();
      path(ring, 0, 1);
      ctx.fill();
    }
  }
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const c of near) {
    for (const r of c.built.roads) {
      ctx.strokeStyle = r.motorway ? '#c9b26a' : '#8b93a1';
      ctx.lineWidth = Math.max(2, r.w * s);
      ctx.beginPath();
      path(r.pts, 0, 2);
      ctx.stroke();
    }
    ctx.strokeStyle = '#e5e7eb';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    for (const r of c.built.rails) {
      ctx.beginPath();
      path(r.pts, 0, 2);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }
  for (const c of near) {
    for (const b of c.built.buildings) {
      if (b.maxX < cx - radius || b.minX > cx + radius || b.maxZ < cz - halfZ || b.minZ > cz + halfZ) continue;
      ctx.fillStyle = b.state === 'collapsed' ? '#4b3b33' : '#cbd5e1';
      ctx.beginPath();
      path(b.poly, 0, 1);
      ctx.fill();
    }
  }

  const dot = (x, z, r, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(X(x), Z(z), r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const e of game.preyManager.entities) {
    if (!e.alive || Math.abs(e.position.x - cx) > radius || Math.abs(e.position.z - cz) > halfZ) continue;
    const human = e.subType === 'human';
    const edible = game.preyManager.canPlayerEat(p, e);
    dot(e.position.x, e.position.z, e.isNamedBoss ? 9 : human ? 5 : 3.5, e.isNamedBoss ? '#f59e0b' : human ? '#ffffff' : game.preyManager.isHostile(e) ? '#ff5566' : edible ? '#4ade80' : '#94a3b8');
  }
  for (const u of game.v9?.crisis.units || []) if (!u.dead) dot(u.mesh.position.x, u.mesh.position.z, 8, '#f97316');

  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate(-(p.mesh.rotation.y || 0) + Math.PI);
  ctx.fillStyle = '#facc15';
  ctx.strokeStyle = '#0b1220';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.lineTo(12, 12);
  ctx.lineTo(0, 5);
  ctx.lineTo(-12, 12);
  ctx.closePath();
  ctx.stroke();
  ctx.fill();
  ctx.restore();

  ctx.font = '700 20px -apple-system, "Noto Sans JP", sans-serif';
  ctx.textAlign = 'left';
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#0b1220';
  ctx.fillStyle = '#fff';
  const title = `北▲　${world.place.name || ''}`;
  ctx.strokeText(title, 10, 26);
  ctx.fillText(title, 10, 26);
  ctx.fillRect(10, h - 16, 50 * s, 4);
  ctx.fillText('50m', 16 + 50 * s, h - 9);
  if (world.attribution) {
    ctx.font = '600 14px sans-serif';
    ctx.textAlign = 'right';
    const credit = world.japan ? '国土地理院' : '© OpenStreetMap';
    ctx.strokeText(credit, w - 8, h - 8);
    ctx.fillText(credit, w - 8, h - 8);
  }
}
