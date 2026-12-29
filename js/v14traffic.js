// 実際の道の上を走る車と、線路の上を走る列車。食べられる車(生き物として登録済みの物)もここで走らせる。
import * as THREE from 'three';
import { materials } from './v14city.js';
import { nearestOnLine } from './v14geo.js';

const BODY = [0xf5f5f4, 0x1f2937, 0x9ca3af, 0x1d4ed8, 0xb91c1c, 0xf59e0b, 0x166534, 0xe5e7eb];
const rnd = (n) => {
  const s = Math.sin(n * 91.7 + 13.1) * 43758.5453;
  return s - Math.floor(s);
};

function lengths(pts) {
  const at = [0];
  for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]));
  return at;
}
/** 道の上の距離 s の位置と向き。side は進行方向の左への寄せ幅 */
function place(route, s, dir, side) {
  const { pts, at } = route;
  let i = 1;
  while (i < at.length - 1 && at[i] < s) i++;
  const t = Math.max(0, Math.min(1, (s - at[i - 1]) / (at[i] - at[i - 1] || 1)));
  const a = pts[i - 1];
  const b = pts[i];
  const dx = (b[0] - a[0]) * dir;
  const dz = (b[2] - a[2]) * dir;
  const l = Math.hypot(dx, dz) || 1;
  return {
    x: a[0] + (b[0] - a[0]) * t + (dz / l) * side,
    y: a[1] + (b[1] - a[1]) * t,
    z: a[2] + (b[2] - a[2]) * t - (dx / l) * side,
    yaw: Math.atan2(dx, dz)
  };
}

export class GeoTraffic {
  constructor(world) {
    this.world = world;
    this.group = new THREE.Group();
    this.group.name = 'v14-traffic';
    // 道と車は実寸(m)で計算し、K 倍で描く。外とのやりとりはゲーム内の座標(m × K)
    this.group.scale.setScalar(world.K || 1);
    world.rootGroup.add(this.group);
    this.routes = [];
    this.rails = [];
    this.ambient = [];
    this.trains = [];
    this.adopted = new Map();
    this.pedSources = [];
    this.units = [];
    this.stale = true;
    this.time = 0;
    this.net = { vehicles: [], roads: [], time: 0, road: () => null, addRoad: () => null, add: (v) => v, remove: () => {}, step: () => {}, isOnRoad: () => false, nodes: new Map(), clusters: [] };
  }

  signal() { return 'green'; }
  signalSpots() { return []; }
  buildSignal() { return new THREE.Group(); }
  addStreet() {}
  /** goal のある車(警察や戦車)は、道を通って目標へ近づく */
  addVehicle(mesh, opts = {}) {
    const v = { pos: mesh.position, mesh, yaw: mesh.rotation.y, speed: opts.max || 0, lamps: [], ...opts };
    if (opts.goal) this.units.push(v);
    return v;
  }
  removeVehicle(v) { this.units = this.units.filter((u) => u !== v); }

  /** 世界の倍率が変わった。出動中の車両は座標ごと移す */
  rescale(r) {
    this.group.scale.setScalar(this.world.K);
    for (const u of this.units) {
      u.mesh.position.multiplyScalar(r);
      u.mesh.scale.multiplyScalar(r);
      u.path = null;
    }
    this.adopted.clear();
  }

  /** (x, z) に一番近い道の上の点。max(m) より遠ければ null */
  spotNear(x, z, max = 260) {
    if (this.stale) this.collect();
    const K = this.world.K;
    x /= K;
    z /= K;
    let best = null;
    for (const route of this.routes) {
      route.flat ||= route.pts.map((p) => [p[0], p[2]]);
      const n = nearestOnLine(x, z, route.flat);
      if (n.d <= max && (!best || n.d < best.d)) best = { route, d: n.d, s: route.at[n.i] + Math.hypot(n.x - n.ax, n.z - n.az), x: n.x, z: n.z };
    }
    return best && { ...best, x: best.x * K, z: best.z * K, y: place(best.route, best.s, 1, 0).y * K };
  }

  /** 読み込まれているマスの道を集め直す */
  collect() {
    this.stale = false;
    this.net.graph = null;
    this.routes = [];
    this.rails = [];
    for (const cell of this.world.cells.values()) {
      if (!cell.built) continue;
      for (const r of cell.built.roads) {
        if (r.path || r.w < 4) continue;
        const at = lengths(r.pts);
        if (at[at.length - 1] > 18) this.routes.push({ pts: r.pts, at, len: at[at.length - 1], w: r.w });
      }
      for (const r of cell.built.rails) {
        const pts = r.pts;
        const at = lengths(pts);
        if (at[at.length - 1] > 120) this.rails.push({ pts, at, len: at[at.length - 1] });
      }
    }
  }

  /** (x, z) から min〜max の距離にある道の一点 */
  spot(x, z, min, max, seed) {
    const n = this.routes.length;
    for (let k = 0; k < 24 && n; k++) {
      const route = this.routes[Math.floor(rnd(seed + k * 3.1) * n) % n];
      const s = rnd(seed + k * 7.7) * route.len;
      const p = place(route, s, 1, 0);
      const d = Math.hypot(p.x - x, p.z - z);
      if (d >= min && d <= max) return { route, s };
    }
    return null;
  }

  /** 道の頂点をつないだ網。近い頂点は同じ交差点とみなす */
  graph() {
    if (this.net.graph) return this.net.graph;
    const nodes = new Map();
    const node = ([x, y, z]) => {
      const key = `${Math.round(x / 3)},${Math.round(z / 3)}`;
      if (!nodes.has(key)) nodes.set(key, { x, y, z, next: new Set() });
      return nodes.get(key);
    };
    for (const route of this.routes) {
      let last = null;
      for (const p of route.pts) {
        const n = node(p);
        if (last && last !== n) {
          last.next.add(n);
          n.next.add(last);
        }
        last = n;
      }
    }
    return (this.net.graph = [...nodes.values()]);
  }

  /** from から goal へ道をたどる点の列。行けなければ一番近づける所まで */
  pathTo(from, goal) {
    let start = null;
    let sd = Infinity;
    for (const n of this.graph()) {
      const d = Math.hypot(n.x - from.x, n.z - from.z);
      if (d < sd) {
        start = n;
        sd = d;
      }
    }
    if (!start) return [];
    const gap = (n) => Math.hypot(n.x - goal.x, n.z - goal.z);
    const came = new Map([[start, { from: null, g: 0 }]]);
    const open = [[gap(start), start]];
    let best = start;
    for (let i = 0; i < 3000 && open.length; i++) {
      let k = 0;
      for (let j = 1; j < open.length; j++) if (open[j][0] < open[k][0]) k = j;
      const [, n] = open[k];
      open[k] = open[open.length - 1];
      open.pop();
      if (gap(n) < gap(best)) best = n;
      if (gap(n) < 12) break;
      for (const m of n.next) {
        const g = came.get(n).g + Math.hypot(m.x - n.x, m.z - n.z);
        if (came.has(m) && came.get(m).g <= g) continue;
        came.set(m, { from: n, g });
        open.push([g + gap(m), m]);
      }
    }
    const path = [];
    for (let n = best; n; n = came.get(n).from) path.unshift(n);
    return path;
  }

  /** 出動した車両を走らせる。道が尽きたら、まっすぐ踏み込んでいく */
  _drive(v, dt) {
    if (v.stopFor?.()) return;
    const K = this.world.K;
    const target = v.goal();
    const goal = { x: target.x / K, z: target.z / K };
    const m = v.mesh.position;
    const here = { x: m.x / K, z: m.z / K };
    if (!v.path || this.time - v.pathAt > 4) {
      v.path = this.pathTo(here, goal);
      v.pathAt = this.time;
      // 道を行っても近づけないなら、道には戻らない
      const end = v.path[v.path.length - 1];
      if (!end || Math.hypot(end.x - goal.x, end.z - goal.z) > Math.hypot(here.x - goal.x, here.z - goal.z) - 8) v.path = [];
      // すぐ後ろの頂点へは戻らない
      if (v.path.length > 1 && Math.hypot(v.path[1].x - here.x, v.path[1].z - here.z) < Math.hypot(v.path[1].x - v.path[0].x, v.path[1].z - v.path[0].z)) v.path.shift();
    }
    let step = v.speed * dt;
    let y = m.y / K;
    while (step > 0) {
      const t = v.path[0] || goal;
      const dx = t.x - here.x;
      const dz = t.z - here.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.01) v.mesh.rotation.y = Math.atan2(dx, dz);
      if (d > step) {
        here.x += (dx / d) * step;
        here.z += (dz / d) * step;
        y = v.path[0] ? y + (t.y - y) * (step / d) : this.world.heightM(here.x, here.z);
        break;
      }
      here.x = t.x;
      here.z = t.z;
      if (v.path[0]) y = t.y;
      step -= d;
      if (!v.path.shift()) break;
    }
    m.set(here.x * K, y * K, here.z * K);
  }

  sideOf(route, dir) {
    // 日本は左側通行、海外の多くは右側
    return (this.world.japan ? 1 : -1) * Math.min(route.w * 0.24, 3.2) * 1 + 0 * dir;
  }

  /** 次の道へ: 端の近くから始まる道を選ぶ。無ければ折り返す */
  advance(v, dt) {
    v.s += v.speed * v.dir * dt;
    if (v.s >= 0 && v.s <= v.route.len) return;
    const end = v.dir > 0 ? v.route.pts[v.route.pts.length - 1] : v.route.pts[0];
    const next = [];
    for (const r of this.routes) {
      if (r === v.route) continue;
      if (Math.hypot(r.pts[0][0] - end[0], r.pts[0][2] - end[2]) < 4) next.push([r, 1]);
      else if (Math.hypot(r.pts[r.pts.length - 1][0] - end[0], r.pts[r.pts.length - 1][2] - end[2]) < 4) next.push([r, -1]);
    }
    if (next.length) {
      const [r, dir] = next[Math.floor(Math.random() * next.length)];
      v.route = r;
      v.dir = dir;
      v.s = dir > 0 ? 0 : r.len;
    } else {
      v.dir *= -1;
      v.s = Math.max(0, Math.min(v.route.len, v.s));
    }
  }

  _ambientCar(i) {
    const g = new THREE.Group();
    const M = materials();
    const paint = new THREE.MeshStandardMaterial({ color: BODY[i % BODY.length], roughness: 0.35, metalness: 0.5 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x1d2b3a, roughness: 0.15, metalness: 0.6 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.8 });
    const part = (mat, x, y, z, sx, sy, sz) => {
      const m = new THREE.Mesh(M.geo.box, mat);
      m.position.set(x, y, z);
      m.scale.set(sx, sy, sz);
      m.castShadow = true;
      g.add(m);
      return m;
    };
    const bus = i % 9 === 4;
    const truck = i % 9 === 7;
    if (bus) {
      part(paint, 0, 1.6, 0, 2.4, 2.4, 9.6);
      part(glass, 0, 2.1, 0, 2.44, 0.9, 9.0);
    } else if (truck) {
      part(paint, 0, 1.35, 2.2, 2.2, 1.9, 1.9);
      part(glass, 0, 1.85, 2.7, 2.24, 0.7, 1.0);
      part(M.unit, 0, 1.85, -1.0, 2.3, 2.3, 4.2);
    } else {
      part(paint, 0, 0.72, 0, 1.78, 0.62, 4.3);
      part(glass, 0, 1.25, -0.25, 1.62, 0.56, 2.2);
      part(paint, 0, 1.57, -0.3, 1.64, 0.1, 1.8);
    }
    const long = bus ? 3.4 : truck ? 2.2 : 1.4;
    for (const x of [-0.95, 0.95]) for (const z of [-long, long]) part(dark, x * (bus ? 1.2 : 1), 0.36, z, 0.26, 0.72, 0.72);
    this.group.add(g);
    return { mesh: g, speed: 7 + rnd(i) * 5, len: bus ? 9.6 : 4.5, dir: rnd(i + 5) < 0.5 ? 1 : -1 };
  }

  _train(i) {
    const M = materials();
    const cars = [];
    const color = [0x6fae3e, 0xf59e0b, 0x2563eb, 0xb91c1c][i % 4];
    for (let k = 0; k < 6; k++) {
      const g = new THREE.Group();
      const part = (mat, y, sx, sy, sz) => {
        const m = new THREE.Mesh(M.geo.box, mat);
        m.position.y = y;
        m.scale.set(sx, sy, sz);
        m.castShadow = true;
        g.add(m);
      };
      part(M.unit, 2.25, 2.9, 2.9, 19.4);
      part(new THREE.MeshStandardMaterial({ color }), 1.5, 2.94, 0.45, 19.45);
      part(M.panel, 2.75, 2.93, 0.9, 17.5);
      this.group.add(g);
      cars.push(g);
    }
    return { cars, s: 0, speed: 16, dir: 1, route: null };
  }

  update(dt, game) {
    this.time += dt;
    this.net.time = this.time;
    if (this.stale) this.collect();
    if (!game.player) return;
    const K = this.world.K;
    const player = { x: game.player.position.x / K, z: game.player.position.z / K };
    // 出動した車両
    for (const v of this.units) this._drive(v, dt);
    if (!this.routes.length) return;
    const lite = this.world.lite;

    // 街を流れる車
    while (this.ambient.length < (lite ? 16 : 44)) this.ambient.push(this._ambientCar(this.ambient.length));
    for (const [i, v] of this.ambient.entries()) {
      const far = !v.route || !this.routes.includes(v.route) || Math.hypot(v.mesh.position.x - player.x, v.mesh.position.z - player.z) > 330;
      if (far) {
        const spot = this.spot(player.x, player.z, v.route ? 110 : 25, 300, this.time + i * 17);
        if (!spot) {
          v.mesh.visible = false;
          continue;
        }
        v.route = spot.route;
        v.s = spot.s;
      }
      v.mesh.visible = true;
      // 前が詰まっていたら待つ
      const fx = Math.sin(v.mesh.rotation.y);
      const fz = Math.cos(v.mesh.rotation.y);
      const blocked = this.ambient.some((o) => o !== v && o.mesh.visible && (o.mesh.position.x - v.mesh.position.x) * fx + (o.mesh.position.z - v.mesh.position.z) * fz > 0 && Math.hypot(o.mesh.position.x - v.mesh.position.x, o.mesh.position.z - v.mesh.position.z) < v.len * 0.9 + 3 && Math.abs(Math.cos(o.mesh.rotation.y - v.mesh.rotation.y) - 1) < 0.3);
      if (!blocked) this.advance(v, dt);
      const p = place(v.route, v.s, v.dir, this.sideOf(v.route, v.dir));
      v.mesh.position.set(p.x, p.y, p.z);
      v.mesh.rotation.y = p.yaw;
    }

    // 食べられる車も道の上を走らせる
    for (const e of game.preyManager?.entities || []) {
      if (!e.alive || (e.category !== 'cars' && e.category !== 'trucks') || e.isNamedBoss) continue;
      let v = this.adopted.get(e);
      if (!v || !this.routes.includes(v.route)) {
        const near = this.spot(player.x, player.z, 20, 200, (e.homeX / K) * 3.3 + this.adopted.size);
        if (!near) continue;
        v = { route: near.route, s: near.s, dir: this.adopted.size % 2 ? 1 : -1, speed: e.category === 'trucks' ? 5 : 6.5 };
        this.adopted.set(e, v);
      }
      if (e.vehicleState === 'collapsed' || e.restraintType) continue;
      this.advance(v, dt * (e.vehicleState === 'cracked' ? 0.4 : 1));
      const p = place(v.route, v.s, v.dir, this.sideOf(v.route, v.dir));
      if (Math.hypot(p.x - player.x, p.z - player.z) > 260) {
        this.adopted.delete(e);
        continue;
      }
      e.position.set(p.x * K, p.y * K, p.z * K);
      e.mesh.rotation.y = e.yaw = p.yaw;
      e.homeX = p.x * K;
      e.homeZ = p.z * K;
      for (const w of e.mesh.wheels || []) w.rotation.x += (v.speed * dt) / 0.9;
    }

    // 列車
    while (this.trains.length < (lite ? 1 : 3)) this.trains.push(this._train(this.trains.length));
    for (const [i, t] of this.trains.entries()) {
      if (!t.route || !this.rails.includes(t.route)) {
        t.route = this.rails.length ? this.rails[(i * 7) % this.rails.length] : null;
        t.s = 0;
        t.dir = i % 2 ? -1 : 1;
      }
      t.cars.forEach((c) => (c.visible = Boolean(t.route)));
      if (!t.route) continue;
      t.s += t.speed * dt;
      if (t.s > t.route.len + 130) {
        // 次の線路へ。端がつながっていなければ別の区間から
        const end = t.route.pts[t.dir > 0 ? t.route.pts.length - 1 : 0];
        const next = this.rails.filter((r) => r !== t.route && (nearestOnLine(end[0], end[2], [[r.pts[0][0], r.pts[0][2]], [r.pts[0][0], r.pts[0][2]]]).d < 6));
        t.route = next[0] || this.rails[Math.floor(Math.random() * this.rails.length)];
        t.s = 0;
      }
      t.cars.forEach((c, k) => {
        const s = t.s - k * 20;
        c.visible = s >= 0 && s <= t.route.len;
        if (!c.visible) return;
        const p = place(t.route, t.dir > 0 ? s : t.route.len - s, t.dir, 0);
        c.position.set(p.x, p.y, p.z);
        c.rotation.y = p.yaw;
      });
    }
  }
}
