// 虫の発見帖。側溝の中、換気扇の上、花の上など、虫にしか行けない場所に着くと記録して GP を渡す。
// 場所は足元の世界(v15micro)が作る spots と、建物の当たりから調べる。world.v7 の代わりに使う。
import { inRing } from './v14geo.js';

/** r: 横の近さ(m)、dy: spot の高さから足元がどれだけ上か(m)、tol: 高さの許す幅(m) */
export const PLACES = [
  { id: 'culvert', name: '側溝のフタの下', gp: 60, r: 0.14, dy: 0, tol: 0.04, hint: '道の端の溝にもぐる' },
  { id: 'grating', name: '鉄の格子の下', gp: 50, r: 0.2, dy: 0, tol: 0.04, hint: '格子のすき間から下りる' },
  { id: 'open', name: '水のたまった溝', gp: 50, r: 0.2, dy: 0, tol: 0.04, hint: 'フタの無い側溝に下りる' },
  { id: 'flower', name: 'タンポポの花の上', gp: 60, r: 0.04, dy: 0, tol: 0.015, hint: '茎を登りきる' },
  { id: 'leaftop', name: '広い葉の上', gp: 40, r: 0.045, dy: 0, tol: 0.015, hint: '草の茎を登る' },
  { id: 'litter', name: '落とし物の上', gp: 40, r: 0.07, dy: 0, tol: 0.012, hint: '空き缶やフタによじ登る' },
  { id: 'manhole', name: 'マンホールの真ん中', gp: 30, r: 0.12, dy: 0, tol: 0.03, hint: '道の丸い鉄ぶた' },
  { id: 'underfloor', name: '床下の通気口', gp: 50, r: 0.18, dy: 0, tol: 0.05, hint: '家の壁の足元' },
  { id: 'pipe', name: '雨どいの上の方', gp: 110, r: 0.25, above: 1.5, hint: '雨どいを1.5m登る' },
  { id: 'aircon', name: '室外機の天板', gp: 90, r: 0.45, dy: 0.61, tol: 0.06, hint: '回る羽根の箱を登る' },
  { id: 'vent', name: '換気扇の排気口の上', gp: 90, r: 0.3, dy: 0.27, tol: 0.08, hint: '壁の換気扇を登る' },
  { id: 'shop', name: '店の中', gp: 100, hint: '開いた店先へ入る' },
  { id: 'roof', name: '屋根の上', gp: 150, hint: '壁を登りきる' }
];
const LITTER = new Set(['can', 'cap', 'butt', 'coin']);

export class Discovery {
  constructor(world) {
    this.world = world;
    this.total = PLACES.length;
    this.state = { found: new Map(), roofs: new Set() };
    this.wait = 0;
  }

  reset() {
    this.state.found.clear();
    this.state.roofs.clear();
  }

  spawnRareCreatures() {}

  clipCamera(target, cam) {
    return this.world.clipCamera(target, cam);
  }

  foundList() {
    return [...this.state.found.values()];
  }

  foundCount() {
    return this.state.found.size;
  }

  /** まだ行っていない場所。行き方の手がかりを返す */
  remaining() {
    return PLACES.filter((p) => !this.state.found.has(p.id));
  }

  update(dt, player, banner, gameHour, soundManager) {
    this.wait -= dt;
    if (this.wait > 0 || !player) return;
    this.wait = 0.2;
    const w = this.world;
    const K = w.K;
    const x = player.position.x / K;
    const y = player.position.y / K;
    const z = player.position.z / K;
    let hit = null;
    for (const s of w.micro.spots) {
      const id = LITTER.has(s.type) ? 'litter' : s.type;
      if (this.state.found.has(id)) continue;
      const p = PLACES.find((q) => q.id === id);
      if (!p || !p.r || Math.hypot(s.x - x, s.z - z) > p.r) continue;
      if (p.above ? y - s.y < p.above : Math.abs(y - s.y - p.dy) > p.tol) continue;
      hit = p;
      break;
    }
    if (!hit) hit = this._building(player, x, y, z);
    if (!hit) return;
    const px = player.position.x;
    const pz = player.position.z;
    this.state.found.set(hit.id, { id: hit.id, name: hit.name, x: px, z: pz });
    const stageUp = player.addGp(hit.gp);
    soundManager?.playCombo?.(3);
    banner?.(`🔍 発見「${hit.name}」 +${hit.gp}GP (${this.foundCount()}/${this.total})`, stageUp);
  }

  /** 屋根の上と、店の中 */
  _building(player, x, y, z) {
    const built = this.world.cellAt(player.position.x, player.position.z)?.built;
    if (!built) return null;
    for (const b of built.solid.at(x, z)) {
      const m = b.m || b;
      if (!inRing(player.position.x, player.position.z, b.poly)) continue;
      if (b.flat) {
        if (!this.state.found.has('shop') && Math.abs(y - m.roofY) < 0.3) return PLACES.find((p) => p.id === 'shop');
      } else if (!b.micro && !b.ceiling && !player.isClimbingWall && m.roofY - (b.ground ?? m.base) > 2.5 && Math.abs(y - m.roofY) < 0.05 + 0.3 / this.world.K) {
        this.state.roofs.add(b);
        if (!this.state.found.has('roof')) return PLACES.find((p) => p.id === 'roof');
      }
    }
    return null;
  }
}
