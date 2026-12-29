// 虫の大きさで感じる街の気配。人の足音と地響き、側溝のしずく、換気扇のうなり。距離はすべて実寸(m)で考える。
const STRIDE = 0.65;
const FOOT = 0.11; // 足の裏の半分の大きさ

export class MicroAmbient {
  constructor() {
    this.walk = new WeakMap();
    this.drip = 1;
    this.hum = null;
    this.stepGap = 0;
    this.crushGap = 8; // 始めた直後は踏まれない
  }

  update(dt, game) {
    const w = game.worldManager;
    const p = game.player;
    if (!w?.isGeo || !p) return this._hum(game, 0);
    const K = w.K;
    this.crushGap -= dt;
    this.stepGap -= dt;
    const small = p.bodyLength < 0.25; // 手のひらより小さい間だけ、足音が大ごとになる
    if (small) this._steps(game, K);
    this._drips(dt, game);
    let near = 1.6;
    for (const { it } of w.micro.fans || []) near = Math.min(near, Math.hypot(it.p[0] - p.position.x / K, it.p[1] - p.position.y / K, it.p[2] - p.position.z / K));
    this._hum(game, Math.max(0, 1 - near / 1.6));
  }

  _steps(game, K) {
    const p = game.player;
    for (const e of game.preyManager?.entities || []) {
      if (!e.alive || (e.subType !== 'human' && e.subType !== 'exterminator') || !e.mesh.visible) continue;
      let s = this.walk.get(e);
      if (!s) this.walk.set(e, (s = { x: e.position.x, z: e.position.z, d: 0, side: 1 }));
      const moved = Math.hypot(e.position.x - s.x, e.position.z - s.z) / K;
      const yaw = Math.atan2(e.position.x - s.x, e.position.z - s.z);
      s.x = e.position.x;
      s.z = e.position.z;
      if (moved > 1) continue; // 置き直された時は数えない
      s.d += moved;
      if (s.d < STRIDE) continue;
      s.d = 0;
      s.side = -s.side;
      const fx = e.position.x + Math.cos(yaw) * s.side * 0.11 * K;
      const fz = e.position.z - Math.sin(yaw) * s.side * 0.11 * K;
      const d = Math.hypot(fx - p.position.x, fz - p.position.z) / K;
      if (d > 4) continue;
      const power = (1 - d / 4) ** 2;
      game.juiceManager?.triggerCameraShake(Math.max(0.01, power * p.worldScale * 0.5), 0.16);
      if (this.stepGap <= 0) {
        this.stepGap = 0.22;
        this._thud(game.soundManager, power);
      }
      if (d < 1.2) game.juiceManager?.spawnPredationBurst({ x: fx, y: e.position.y, z: fz }, p.worldScale * 1.4, 7, [0x9a9284, 0x6f685c]);
      const low = (p.position.y - p.floorY) / K < 0.08;
      if (d < FOOT && low && !p.inDrain && !p.isClimbingWall && !p.isFlying?.() && this.crushGap <= 0) {
        this.crushGap = 6;
        // 一度では死なない。体力を削って、はじき飛ばす
        const damage = Math.min(30, p.hp * 0.4);
        const away = Math.atan2(p.position.x - fx, p.position.z - fz);
        p.takeDamage(damage, null, { onEventText: (m) => game.showEventBanner(m) });
        p.velocity.x = Math.sin(away) * 40;
        p.velocity.z = Math.cos(away) * 40;
        game.showEventBanner('👟 踏まれかけた。側溝や壁に逃げ込めば安全だ', true);
      }
    }
  }

  _tone(sound, { from, to, dur, gain, delay = 0, type = 'sine' }) {
    const ctx = sound?.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(sound.masterGain);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  _thud(sound, power) {
    this._tone(sound, { from: 70, to: 32, dur: 0.22, gain: 0.02 + power * 0.5 });
  }

  _drips(dt, game) {
    if (!game.player.inDrain) return;
    this.drip -= dt;
    if (this.drip > 0) return;
    this.drip = 1.2 + Math.random() * 3;
    const f = 800 + Math.random() * 500;
    // 溝の中なので、少し遅れて響きが返る
    for (const [delay, gain] of [[0, 0.09], [0.13, 0.035], [0.27, 0.012]]) this._tone(game.soundManager, { from: f, to: f * 1.8, dur: 0.07, gain, delay });
  }

  _hum(game, level) {
    const ctx = game.soundManager?.ctx;
    if (!ctx) return;
    if (!this.hum) {
      if (level <= 0) return;
      const g = ctx.createGain();
      g.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      for (const f of [58, 117.5]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = f;
        o.connect(filter);
        o.start();
      }
      filter.connect(g).connect(game.soundManager.masterGain);
      this.hum = g;
    }
    this.hum.gain.setTargetAtTime(level * level * 0.09, ctx.currentTime, 0.2);
  }
}
