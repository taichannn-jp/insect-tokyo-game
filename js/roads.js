// V10: 道路網の見た目(信号機・白線・横断歩道・ウインカー)と、ゲーム内の車を道路網で走らせる接続部。
import * as THREE from 'three';
import { RoadNet, signalAt, laneCoord, BASE_ROADS } from './roadnet.js';

const LAMP_COLORS = [0x17e884, 0xffc21a, 0xff3022];
const STATES = ['green', 'yellow', 'red'];
const poleMat = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.45, metalness: 0.6 });
const headMat = new THREE.MeshStandardMaterial({ color: 0x2b313c, roughness: 0.7 });
const paintMat = new THREE.MeshLambertMaterial({ color: 0xeef0ec });
const centerMat = new THREE.MeshLambertMaterial({ color: 0xe9b53c });
const blinkMat = new THREE.MeshBasicMaterial({ color: 0xffa312 });
const box = new THREE.BoxGeometry(1, 1, 1);

const attached = (o) => {
  while (o.parent) o = o.parent;
  return o.isScene;
};

export class Traffic {
  constructor(world) {
    this.world = world;
    this.net = new RoadNet(BASE_ROADS);
    this.group = new THREE.Group();
    this.group.name = 'v10-traffic';
    world.rootGroup.add(this.group);
    this.lampMats = {};
    for (const axis of ['x', 'z']) this.lampMats[axis] = LAMP_COLORS.map((c) => new THREE.MeshBasicMaterial({ color: c }));
    this.entVehicles = new Map();
    this.pedSources = [];
    this.townGroups = [];
    this._pruneIn = 0;
    this._paintRoads(this.net.roads, this.group);
  }

  signal(axis) {
    return signalAt(this.net.time, axis);
  }

  /** 信号機1基。facing=灯器が向く方向、arm=道路側へ伸ばす方向 */
  buildSignal(x, z, axis, facing, arm, y = 0) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const add = (mat, px, py, pz, sx, sy, sz, parent = g) => {
      const m = new THREE.Mesh(box, mat);
      m.position.set(px, py, pz);
      m.scale.set(sx, sy, sz);
      parent.add(m);
      return m;
    };
    add(poleMat, 0, 4.2, 0, 0.36, 8.4, 0.36);
    add(poleMat, arm[0] * 1.7, 8.1, arm[1] * 1.7, Math.abs(arm[0]) * 3.4 + 0.2, 0.2, Math.abs(arm[1]) * 3.4 + 0.2);
    const head = new THREE.Group();
    head.position.set(arm[0] * 3.2, 7.45, arm[1] * 3.2);
    head.rotation.y = Math.atan2(facing[0], facing[1]);
    g.add(head);
    add(headMat, 0, 0, 0, 2.7, 1, 0.5, head);
    // 見る側から左が青、右が赤
    this.lampMats[axis].forEach((mat, i) => {
      add(mat, (i - 1) * 0.84, 0, 0.29, 0.6, 0.6, 0.12, head);
      add(headMat, (i - 1) * 0.84, 0.36, 0.45, 0.72, 0.1, 0.34, head);
    });
    return g;
  }

  /** 交差点の四隅に置く信号の位置 */
  signalSpots() {
    const out = [];
    for (const c of this.net.clusters) {
      const m = 1.4;
      // 左側通行: 進行方向の奥・左の柱が、その向きの車に向く
      out.push({ x: c.x1 + m, z: c.z0 - m, axis: 'x', facing: [-1, 0], arm: [0, 1] });
      out.push({ x: c.x0 - m, z: c.z1 + m, axis: 'x', facing: [1, 0], arm: [0, -1] });
      out.push({ x: c.x0 - m, z: c.z0 - m, axis: 'z', facing: [0, 1], arm: [1, 0] });
      out.push({ x: c.x1 + m, z: c.z1 + m, axis: 'z', facing: [0, -1], arm: [-1, 0] });
    }
    return out;
  }

  _paintRoads(roads, parent) {
    const white = [];
    const yellow = [];
    const inCluster = (x, z, pad) => this.net.clusters.some((c) => x > c.x0 - pad && x < c.x1 + pad && z > c.z0 - pad && z < c.z1 + pad);
    for (const r of roads) {
      const y = (r.y ?? 0) + 0.056;
      const put = (list, along, across, len, wid) =>
        list.push(r.axis === 'x' ? [along, y, across, len, wid] : [across, y, along, wid, len]);
      const mids = r.crossings || [];
      for (let a = r.a0 + 1.5; a < r.a1 - 1.5; a += 3) {
        const x = r.axis === 'x' ? a : r.c;
        const z = r.axis === 'x' ? r.c : a;
        if (inCluster(x, z, 6) || mids.some((m) => Math.abs(m - a) < 7)) continue;
        put(yellow, a, r.c, 3.02, 0.24);
        for (const s of [-1, 1]) put(white, a, r.c + s * (r.half - 0.55), 3.02, 0.18);
      }
    }
    for (const a of this.approaches(roads)) {
      const r = a.road;
      const y = (r.y ?? 0) + 0.058;
      const put = (along, across, len, wid) => white.push(r.axis === 'x' ? [along, y, across, len, wid] : [across, y, along, wid, len]);
      // 停止線は自分の車線の側だけ、横断歩道は道幅いっぱい
      put(a.stop, (r.c + laneCoord(r, a.dir)) / 2 + (laneCoord(r, a.dir) - r.c) * 0.6, 0.55, r.half - 0.6);
      for (let o = -r.half + 0.9; o <= r.half - 0.8; o += 1.5) put(a.walk, r.c + o, 3.2, 0.75);
    }
    for (const [list, mat] of [[white, paintMat], [yellow, centerMat]]) {
      if (!list.length) continue;
      const inst = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat, list.length);
      const d = new THREE.Object3D();
      list.forEach(([x, y, z, sx, sz], i) => {
        d.position.set(x, y, z);
        d.scale.set(sx, 1, sz);
        d.updateMatrix();
        inst.setMatrixAt(i, d.matrix);
      });
      inst.frustumCulled = false;
      inst.receiveShadow = true;
      parent.add(inst);
    }
  }

  /** 停止線と横断歩道の位置 */
  approaches(roads) {
    const out = [];
    for (const n of this.net.nodes.values()) {
      for (const l of n.links) {
        // この辺の先(l.to)から n へ向かう車の停止線
        const r = l.road;
        if (!roads.includes(r)) continue;
        const dir = -l.dir;
        const a = r.axis === 'x' ? n.x : n.z;
        if (n.mid) out.push({ road: r, dir, walk: a - dir * 3.6, stop: a - dir * 6 });
        else if (n.cluster && l.to.cluster !== n.cluster) {
          const half = n.half[r.axis === 'x' ? 'z' : 'x'];
          if (half) out.push({ road: r, dir, walk: a - dir * (half + 1.9), stop: a - dir * (half + 4) });
        }
      }
    }
    return out;
  }

  /** 町の通りを道路網に加える(途中に横断歩道と信号を1組) */
  addStreet(id, x, z, y) {
    if (this.net.road(id)) return;
    const road = this.net.addRoad({ id, axis: 'x', c: z, a0: x - 33, a1: x + 33, half: 4.5, lane: 2.3, crossings: [x - 5], y });
    const g = new THREE.Group();
    g.userData.at = { x, z };
    this._paintRoads([road], g);
    g.add(this.buildSignal(x - 1, z - 5.6, 'x', [-1, 0], [0, 1], y));
    g.add(this.buildSignal(x - 9, z + 5.6, 'x', [1, 0], [0, -1], y));
    this.group.add(g);
    this.townGroups.push(g);
  }

  /** 車を道路網に登録する。pos は mesh.position(見た目が基準) */
  addVehicle(mesh, opts = {}) {
    const size = new THREE.Box3();
    const yaw = mesh.rotation.y;
    mesh.rotation.y = 0;
    mesh.updateMatrixWorld(true);
    mesh.traverse((o) => {
      if (o.isMesh && o.geometry.attributes.color) size.expandByObject(o);
    });
    mesh.rotation.y = yaw;
    const len = size.isEmpty() ? opts.len || 6 : THREE.MathUtils.clamp(size.max.z - size.min.z, 3, 15);
    const wid = size.isEmpty() ? 3 : THREE.MathUtils.clamp(size.max.x - size.min.x, 1.5, 5.6);
    const v = this.net.add({ ...opts, pos: mesh.position, mesh, len, wid });
    v.lamps = [-1, 1].map((side) => {
      const lamp = new THREE.Mesh(box, blinkMat);
      lamp.scale.set(0.45, 0.45, 0.45);
      lamp.visible = false;
      lamp.userData.side = side; // -1=左
      this.group.add(lamp);
      return lamp;
    });
    this._pose(v);
    return v;
  }

  removeVehicle(v) {
    for (const l of v.lamps) this.group.remove(l);
    this.net.remove(v);
  }

  _pose(v) {
    v.mesh.rotation.y = v.yaw;
    if (v.ent) {
      v.ent.position.x = v.pos.x;
      v.ent.position.z = v.pos.z;
      v.ent.yaw = v.yaw;
    }
    const on = v.blink !== 0 && Math.floor(this.net.time * 3) % 2 === 0;
    const fx = Math.sin(v.yaw);
    const fz = Math.cos(v.yaw);
    for (const lamp of v.lamps) {
      lamp.visible = on && lamp.userData.side === v.blink && v.mesh.visible;
      if (!lamp.visible) continue;
      // 進行方向の左は (cos, -sin)
      const s = -lamp.userData.side * (v.wid / 2 + 0.1);
      const end = lamp.userData.end || 1;
      lamp.position.set(v.pos.x + fx * v.len * 0.46 * end + fz * s, v.mesh.position.y + 1.5, v.pos.z + fz * v.len * 0.46 * end - fx * s);
      lamp.userData.end = -end; // 前後を交互に光らせる
    }
  }

  /**
   * 車体の見た目を車線の幅に収める(道からはみ出さない・対向車と重ならない)。
   * 食べられる大きさの判定(worldScale)と、壊れた時の潰れ方(mesh.scale)は変えない。足元のリングもそのまま。
   */
  _fitToLane(mesh, width = 5) {
    if (mesh.userData.laneFit) return;
    const yaw = mesh.rotation.y;
    mesh.rotation.y = 0;
    mesh.updateMatrixWorld(true);
    const size = new THREE.Box3();
    mesh.traverse((o) => {
      if (o.isMesh && o.geometry.attributes.color) size.expandByObject(o);
    });
    mesh.rotation.y = yaw;
    if (size.isEmpty()) return;
    const k = Math.min(1, width / (size.max.x - size.min.x));
    mesh.userData.laneFit = k;
    const wheels = mesh.wheels || mesh.children.find((c) => c.wheels)?.wheels;
    const body = new THREE.Group();
    body.scale.setScalar(k);
    for (const c of [...mesh.children]) if (c.geometry?.type !== 'RingGeometry') body.add(c);
    mesh.add(body);
    if (wheels) mesh.wheels = wheels;
  }

  /** 生き物として登録済みの車(都心の走行車)を道路網へ */
  _adopt(game) {
    const live = new Set(game.preyManager?.entities || []);
    for (const e of live) {
      if (this.entVehicles.has(e) || e.life || !e.alive || (e.category !== 'cars' && e.category !== 'trucks')) continue;
      if (e.displayName.includes('新幹線')) continue; // 線路の列車は対象外
      const i = this.entVehicles.size;
      const taken = (x, z) => this.net.vehicles.some((v) => Math.hypot(v.pos.x - x, v.pos.z - z) < 17);
      let { x, z } = e.position;
      let roadId = null;
      if (!this.net.isOnRoad(x, z) || taken(x, z)) {
        // 元の場所に道が無い車は、都心の道路へ等間隔に配る
        for (let k = 0; k < 80; k++) {
          const r = this.net.roads[(i + k) % 4];
          const a = r.a0 + 14 + (((i + k) * 67) % (r.a1 - r.a0 - 28));
          [x, z] = r.axis === 'x' ? [a, laneCoord(r, i % 2 ? 1 : -1)] : [laneCoord(r, i % 2 ? 1 : -1), a];
          roadId = r.id;
          if (!taken(x, z)) break;
        }
      }
      e.mesh.position.x = x;
      e.mesh.position.z = z;
      const slow = e.category === 'trucks' ? 5.5 : 7;
      this._fitToLane(e.mesh);
      const v = this.addVehicle(e.mesh, {
        ent: e,
        max: slow,
        frozen: () => !e.alive || e.vehicleState === 'collapsed' || Boolean(e.restraintType),
        gone: () => !e.alive,
        slow: () => (e.vehicleState === 'cracked' ? 0.42 : 1)
      });
      if (roadId) v.roadId = null;
      e.homeX = v.pos.x;
      e.homeZ = v.pos.z;
      this.entVehicles.set(e, v);
    }
    for (const [e, v] of this.entVehicles) {
      if (!live.has(e)) {
        this.removeVehicle(v);
        this.entVehicles.delete(e);
      }
    }
  }

  update(dt, game) {
    this._pruneIn -= dt;
    if (this._pruneIn <= 0) {
      this._pruneIn = 1;
      this._adopt(game);
      const live = new Set(game.preyManager?.entities || []);
      for (const v of [...this.net.vehicles]) if (!attached(v.mesh) || (v.ent && !live.has(v.ent))) this.removeVehicle(v);
    }
    // 持ち運びや再出現で生き物の位置が動いた車は、その場所から車線へ戻す
    for (const v of this.net.vehicles) {
      if (v.ent && Math.hypot(v.ent.position.x - v.pos.x, v.ent.position.z - v.pos.z) > 1.5 && !v.frozen?.()) {
        v.pos.x = v.ent.position.x;
        v.pos.z = v.ent.position.z;
      }
    }
    const peds = [];
    for (const e of game.preyManager?.entities || []) {
      if (e.subType === 'human' && e.alive && !e.life?.hidden && !e.isUnderground && e.mesh.visible) peds.push(e.position);
    }
    for (const source of this.pedSources) source(peds);
    this.net.step(dt, peds);
    for (const v of this.net.vehicles) {
      if (v.frozen?.()) {
        for (const l of v.lamps) l.visible = false;
        continue;
      }
      this._pose(v);
      for (const w of v.mesh.wheels || v.mesh.children.find((c) => c.wheels)?.wheels || []) w.rotation.x += (v.speed * dt) / 0.9;
    }
    for (const axis of ['x', 'z']) {
      const now = this.signal(axis);
      this.lampMats[axis].forEach((m, i) => m.color.setHex(LAMP_COLORS[i]).multiplyScalar(STATES[i] === now ? 1 : 0.13));
    }
    const p = game.player?.position;
    if (p) for (const g of this.townGroups) g.visible = Math.hypot(g.userData.at.x - p.x, g.userData.at.z - p.z) < 320;
  }
}
