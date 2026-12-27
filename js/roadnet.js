// V10: 道路ネットワークと交通ルール(描画なし・Nodeでも試験できる)。
// 車はここで作る車線の上しか走れない。左側通行、信号、停止線、車間、横断歩道、右左折のウインカー。

export const BASE_ROADS = [
  { id: 'chuo', axis: 'x', c: -10, a0: -169, a1: 80, half: 7, lane: 2.6 },
  { id: 'roppongi', axis: 'x', c: 78, a0: -169, a1: 36, half: 7.5, lane: 2.6 },
  { id: 'shinjuku', axis: 'z', c: -112, a0: -154, a1: 112, half: 8, lane: 2.7 },
  { id: 'kansen', axis: 'z', c: -52, a0: -154, a1: 154, half: 7, lane: 2.6 },
  // 夕凪通り(v8town)。南の給油所の構内は forecourt として別に持つ
  { id: 'yunagi', axis: 'x', c: 2.05, a0: -126, a1: -24, half: 4.7, lane: 2.35, max: 7.5 }
];

// 駐車・給油の構内(舗装)。道路の外に出る唯一の場所
export const FORECOURTS = [{ x0: -101, x1: -80, z0: 6.5, z1: 15.6 }];

// 信号の周期(秒): 東西 青8・黄2・全赤1 → 南北 青8・黄2・全赤1
export const CYCLE = 22;
export function signalAt(time, axis) {
  const t = (((time + (axis === 'z' ? 11 : 0)) % CYCLE) + CYCLE) % CYCLE;
  return t < 8 ? 'green' : t < 10 ? 'yellow' : 'red';
}

const other = (axis) => (axis === 'x' ? 'z' : 'x');
/** 進行方向 dir(+1/-1) の車線の位置(左側通行) */
export const laneCoord = (road, dir) => road.c + (road.axis === 'x' ? -dir : dir) * road.lane;
const point = (road, along, across) => (road.axis === 'x' ? { x: along, z: across } : { x: across, z: along });
export const yawOf = (dx, dz) => Math.atan2(dx, dz);

export class RoadNet {
  constructor(roads = BASE_ROADS) {
    this.roads = [];
    this.vehicles = [];
    this.time = 0;
    this.seed = 7;
    for (const r of roads) this.roads.push({ ...r });
    this.rebuild();
  }

  rand() {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  addRoad(road) {
    if (this.roads.some((r) => r.id === road.id)) return this.road(road.id);
    this.roads.push({ ...road });
    this.rebuild();
    return this.road(road.id);
  }

  road(id) {
    return this.roads.find((r) => r.id === id);
  }

  /** ノード(端と交差点)と辺を作り直す */
  rebuild() {
    this.nodes = new Map();
    const node = (x, z) => {
      const key = `${x},${z}`;
      let n = this.nodes.get(key);
      if (!n) this.nodes.set(key, (n = { key, x, z, links: [], half: {} }));
      return n;
    };
    for (const r of this.roads) {
      const cuts = [{ a: r.a0 }, { a: r.a1 }];
      for (const o of this.roads) {
        if (o.axis === r.axis || o.c <= r.a0 || o.c >= r.a1 || r.c <= o.a0 || r.c >= o.a1) continue;
        cuts.push({ a: o.c, cross: o });
      }
      for (const cr of r.crossings || []) cuts.push({ a: cr, mid: true });
      cuts.sort((p, q) => p.a - q.a);
      let prev = null;
      for (const cut of cuts) {
        const p = point(r, cut.a, r.c);
        const n = node(p.x, p.z);
        if (cut.cross) n.half[cut.cross.axis] = cut.cross.half;
        if (cut.cross) n.half[r.axis] = r.half;
        if (cut.mid) n.mid = true;
        if (prev) {
          const len = Math.abs(cut.a - prev.a);
          prev.n.links.push({ to: n, road: r, dir: 1, len });
          n.links.push({ to: prev.n, road: r, dir: -1, len });
        }
        prev = { n, a: cut.a };
      }
    }
    // 近接して並ぶ交差点(中央通りと夕凪通り)は1つの信号区画として扱う
    this.clusters = [];
    const crossNodes = [...this.nodes.values()].filter((n) => n.half.x && n.half.z).sort((p, q) => p.x - q.x || p.z - q.z);
    for (const n of crossNodes) {
      const box = { x0: n.x - n.half.z, x1: n.x + n.half.z, z0: n.z - n.half.x, z1: n.z + n.half.x };
      const near = this.clusters.find((c) => c.x0 < box.x1 + 1 && c.x1 > box.x0 - 1 && c.z0 < box.z1 + 1 && c.z1 > box.z0 - 1);
      if (near) {
        Object.assign(near, { x0: Math.min(near.x0, box.x0), x1: Math.max(near.x1, box.x1), z0: Math.min(near.z0, box.z0), z1: Math.max(near.z1, box.z1) });
        n.cluster = near;
      } else {
        this.clusters.push((n.cluster = box));
      }
    }
    this.distCache = new Map();
    // 走行中の車は経路を保ったまま、作り直したノードへ付け替える
    for (const v of this.vehicles) {
      if (!v.node) continue;
      v.node = this.nodes.get(v.node.key);
      v.from = v.from && this.nodes.get(v.from.key);
      v.target = null;
      if (!v.node) v.path = null;
    }
  }

  /** 目的地ノードまでの最短距離(ダイクストラ) */
  distancesTo(target) {
    let d = this.distCache.get(target.key);
    if (d) return d;
    d = new Map([[target.key, 0]]);
    const open = [target];
    while (open.length) {
      open.sort((a, b) => d.get(a.key) - d.get(b.key));
      const n = open.shift();
      for (const l of n.links) {
        const nd = d.get(n.key) + l.len;
        if (nd < (d.get(l.to.key) ?? Infinity)) {
          d.set(l.to.key, nd);
          open.push(l.to);
        }
      }
    }
    this.distCache.set(target.key, d);
    return d;
  }

  isOnRoad(x, z, margin = 0.05) {
    for (const r of this.roads) {
      const along = r.axis === 'x' ? x : z;
      const across = r.axis === 'x' ? z : x;
      if (along >= r.a0 - margin && along <= r.a1 + margin && Math.abs(across - r.c) <= r.half + margin) return true;
    }
    return FORECOURTS.some((f) => x >= f.x0 - margin && x <= f.x1 + margin && z >= f.z0 - margin && z <= f.z1 + margin);
  }

  nearest(x, z) {
    let best = null;
    for (const r of this.roads) {
      const along = Math.min(r.a1, Math.max(r.a0, r.axis === 'x' ? x : z));
      const p = point(r, along, r.c);
      const d = Math.hypot(p.x - x, p.z - z);
      if (!best || d < best.d) best = { road: r, along, d, x: p.x, z: p.z };
    }
    return best;
  }

  /** v: { pos:{x,z}, len, wid, max, roadId?, goal?():{x,z} } */
  add(v) {
    Object.assign(v, { speed: v.speed ?? 0, path: null, stuck: 0, ghost: 0, blink: 0, yaw: v.yaw ?? 0 });
    this.vehicles.push(v);
    this.snap(v, v.dir, v.roadId ? this.road(v.roadId) : null);
    return v;
  }

  remove(v) {
    const i = this.vehicles.indexOf(v);
    if (i >= 0) this.vehicles.splice(i, 1);
  }

  /** いちばん近い車線へ置き直す(出現・再出現・持ち運びの後) */
  snap(v, dir, road) {
    let along;
    if (road) along = Math.min(road.a1, Math.max(road.a0, road.axis === 'x' ? v.pos.x : v.pos.z));
    else ({ road, along } = this.nearest(v.pos.x, v.pos.z));
    if (!dir) {
      const across = road.axis === 'x' ? v.pos.z : v.pos.x;
      dir = Math.abs(across - laneCoord(road, 1)) <= Math.abs(across - laneCoord(road, -1)) ? 1 : -1;
    }
    // 端の折り返しと交差点の中には置かない
    const margin = road.lane + 2;
    along = Math.min(road.a1 - margin, Math.max(road.a0 + margin, along));
    for (const o of this.roads) {
      if (o.axis === road.axis || road.c <= o.a0 || road.c >= o.a1) continue;
      if (Math.abs(along - o.c) < o.half + 0.5) along = o.c - dir * (o.half + 0.5);
    }
    // 進行方向の次のノード
    let next = null;
    let nextA = dir > 0 ? Infinity : -Infinity;
    for (const n of this.nodes.values()) {
      const a = road.axis === 'x' ? n.x : n.z;
      const across = road.axis === 'x' ? n.z : n.x;
      if (across !== road.c || !n.links.some((l) => l.road === road)) continue;
      if ((a - along) * dir > 0 && (nextA - a) * dir > 0) {
        next = n;
        nextA = a;
      }
    }
    const p = point(road, along, laneCoord(road, dir));
    v.pos.x = p.x;
    v.pos.z = p.z;
    v.last = { x: p.x, z: p.z };
    v.road = road;
    v.dir = dir;
    v.node = next;
    v.d = 0;
    v.path = [{ x: p.x, z: p.z, d: 0 }];
    v.stops = [];
    v.turns = [];
    v.yaw = road.axis === 'x' ? (dir * Math.PI) / 2 : dir > 0 ? 0 : Math.PI;
    this.extend(v);
  }

  _push(v, p) {
    const end = v.path[v.path.length - 1];
    const step = Math.hypot(p.x - end.x, p.z - end.z);
    if (step > 1e-4) v.path.push({ x: p.x, z: p.z, d: end.d + step });
  }

  _goalNode(v) {
    const g = v.goal?.();
    if (g) {
      let best = null;
      let bd = Infinity;
      for (const n of this.nodes.values()) {
        const d = Math.hypot(n.x - g.x, n.z - g.z);
        if (d < bd) [best, bd] = [n, d];
      }
      return best;
    }
    if (!v.target || v.target === v.node || !this.nodes.has(v.target.key)) {
      // 自分の道路網の中から次の行き先を選ぶ
      const reach = [...this.distancesTo(v.node).keys()].filter((k) => k !== v.node.key);
      v.target = this.nodes.get(reach[Math.floor(this.rand() * reach.length)]);
    }
    return v.target;
  }

  /** 経路を1区間ぶん延ばす: 直進→停止線→右左折またはUターン */
  extend(v) {
    const { road, dir, node } = v;
    const axis = road.axis;
    const goal = this._goalNode(v);
    const dist = this.distancesTo(goal);
    const back = (l) => l.road === road && l.dir === -dir;
    let options = node.links.filter((l) => !back(l));
    const uturn = options.length === 0;
    if (uturn) options = node.links.filter(back);
    let next = options[0];
    let bestCost = Infinity;
    for (const l of options) {
      const cost = l.len + (dist.get(l.to.key) ?? 1e9) + this.rand() * 0.01;
      if (cost < bestCost) [next, bestCost] = [l, cost];
    }
    const nodeA = axis === 'x' ? node.x : node.z;
    const lane = laneCoord(road, dir);
    const end = () => v.path[v.path.length - 1].d;

    if (node.mid && next.road === road) {
      // 通りの途中の横断歩道と信号
      this._push(v, point(road, nodeA - dir * 6, lane));
      v.stops.push({ d: end(), axis, walk: this.walkRect(road, nodeA, dir, 3.6) });
      this._push(v, point(road, nodeA, lane));
    } else if (uturn) {
      const r = road.lane;
      const pull = r + 1.2;
      this._push(v, point(road, nodeA - dir * pull, lane));
      v.turns.push({ d0: end() - 8, d1: end() + Math.PI * r, side: 1 }); // 右回りで折り返す
      const to = laneCoord(road, -dir);
      for (let i = 1; i <= 12; i++) {
        const t = (i / 12) * Math.PI;
        this._push(v, point(road, nodeA - dir * pull + dir * Math.sin(t) * r, road.c + (lane - to) * 0.5 * Math.cos(t)));
      }
    } else {
      // この交差点で横切る道路の半幅
      const half = node.half[other(axis)] ?? road.half;
      const entry = point(road, nodeA - dir * half, lane);
      this._push(v, point(road, nodeA - dir * (half + 4), lane));
      // 信号区画の中では止まらない
      const c = node.cluster;
      const prevIn = c && v.from && v.from.cluster === c;
      if (c && !prevIn) v.stops.push({ d: end(), axis, walk: this.walkRect(road, nodeA - dir * half, dir, 1.9) });
      this._push(v, entry);
      const nAxis = next.road.axis;
      const nHalf = node.half[other(nAxis)] ?? next.road.half;
      const nA = nAxis === 'x' ? node.x : node.z;
      const exit = point(next.road, nA + next.dir * nHalf, laneCoord(next.road, next.dir));
      if (nAxis === axis) {
        this._push(v, exit);
      } else {
        const corner = axis === 'x' ? { x: laneCoord(next.road, next.dir), z: lane } : { x: lane, z: laneCoord(next.road, next.dir) };
        const hx = axis === 'x' ? dir : 0;
        const hz = axis === 'x' ? 0 : dir;
        const nx = nAxis === 'x' ? next.dir : 0;
        const nz = nAxis === 'x' ? 0 : next.dir;
        const side = hz * nx - hx * nz > 0 ? -1 : 1; // -1=左折, 1=右折
        const d0 = end() - 12;
        for (let i = 1; i <= 10; i++) {
          const t = i / 10;
          this._push(v, {
            x: (1 - t) ** 2 * entry.x + 2 * (1 - t) * t * corner.x + t * t * exit.x,
            z: (1 - t) ** 2 * entry.z + 2 * (1 - t) * t * corner.z + t * t * exit.z
          });
        }
        v.turns.push({ d0, d1: end(), side });
      }
    }
    v.from = node;
    v.road = next.road;
    v.dir = next.dir;
    v.node = next.to;
  }

  /** 停止線の先の横断歩道。along=交差点の縁(または横断歩道の中心) */
  walkRect(road, along, dir, back) {
    const a = along - dir * back;
    return road.axis === 'x'
      ? { x0: a - 1.7, x1: a + 1.7, z0: road.c - road.half, z1: road.c + road.half }
      : { x0: road.c - road.half, x1: road.c + road.half, z0: a - 1.7, z1: a + 1.7 };
  }

  /** peds: [{x,z}] 歩行者 */
  step(dt, peds = []) {
    this.time += dt;
    for (const v of this.vehicles) this.drive(v, dt, peds);
  }

  drive(v, dt, peds) {
    if (v.frozen?.()) {
      v.speed = 0;
      v.blink = 0;
      return;
    }
    // 外から動かされた車は車線へ戻す
    if (!v.path || Math.hypot(v.pos.x - v.last.x, v.pos.z - v.last.z) > 1.5) this.snap(v, 0, v.roadId ? this.road(v.roadId) : null);
    while (v.path[v.path.length - 1].d - v.d < 40) this.extend(v);

    let target = (v.max ?? 7) * (v.slow?.() ?? 1);
    v.why = null;
    const limit = (value, why) => {
      if (value < target) {
        target = Math.max(0, value);
        v.why = why;
      }
    };
    const front = v.d + v.len / 2;
    for (const s of v.stops) {
      const to = s.d - front;
      if (to < -0.6 || to > 20) continue;
      const sig = signalAt(this.time, s.axis);
      const canStop = to >= (v.speed * v.speed) / 28 - 0.3;
      if (sig === 'red' && canStop) limit(to * 1.4, 'signal');
      else if (sig === 'yellow' && to >= (v.speed * v.speed) / 16) limit(to * 1.4, 'signal');
      const w = s.walk;
      if (peds.some((p) => p.x > w.x0 && p.x < w.x1 && p.z > w.z0 && p.z < w.z1)) limit(to * 1.4, 'walker');
    }
    if (v.stopFor?.()) limit(0, 'hold');
    if (v.ghost > 0) v.ghost -= dt;
    else {
      const fx = Math.sin(v.yaw);
      const fz = Math.cos(v.yaw);
      let ahead = true; // 配列で自分より前の車(完全に重なった時はそちらを先に行かせる)
      for (const o of this.vehicles) {
        if (o === v) ahead = false;
        if (o === v || o.gone?.()) continue;
        const dx = o.pos.x - v.pos.x;
        const dz = o.pos.z - v.pos.z;
        const f = dx * fx + dz * fz;
        const stacked = ahead && Math.abs(f) < 0.5 && Math.sin(o.yaw) * fx + Math.cos(o.yaw) * fz > 0.8;
        if ((f <= 0 && !stacked) || f > 30) continue;
        if (Math.abs(dx * fz - dz * fx) > Math.min(3.4, (v.wid + o.wid) / 2 - 0.3)) continue;
        limit((f - (v.len + o.len) / 2 - 2) * 1.2, 'gap');
      }
    }
    v.speed += Math.min(5 * dt, Math.max(-16 * dt, target - v.speed));
    if (v.speed < 0.05) v.speed = 0;
    // 出会い頭で互いに譲り合って止まり続けるのを解く(信号・歩行者では解かない)
    v.stuck = v.speed === 0 && v.why === 'gap' ? v.stuck + dt : 0;
    if (v.stuck > 9) {
      v.stuck = 0;
      v.ghost = 3;
    }

    v.d += v.speed * dt;
    const path = v.path;
    let i = 0;
    while (i < path.length - 2 && path[i + 1].d <= v.d) i++;
    const a = path[i];
    const b = path[i + 1];
    const t = Math.min(1, Math.max(0, (v.d - a.d) / (b.d - a.d)));
    v.pos.x = a.x + (b.x - a.x) * t;
    v.pos.z = a.z + (b.z - a.z) * t;
    v.last.x = v.pos.x;
    v.last.z = v.pos.z;
    v.yaw = yawOf(b.x - a.x, b.z - a.z);
    if (i > 0) path.splice(0, i);
    v.stops = v.stops.filter((s) => s.d > v.d - 20);
    v.turns = v.turns.filter((s) => s.d1 > v.d);
    const turn = v.turns.find((s) => s.d0 <= v.d);
    v.blink = turn ? turn.side : 0;
  }
}
