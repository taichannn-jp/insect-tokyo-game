// V9 追記6: 生活音と環境音(すべてWebAudioで合成)。緊急事態では音楽が変わる。
export class Ambient {
  constructor(game) {
    this.game = game;
    this.nodes = null;
    this.at = 0;
    this.nextChirp = 0;
    this.beat = 0;
    this.levels = {};
  }

  _init() {
    const sm = this.game.soundManager;
    const ctx = sm?.ctx;
    if (!ctx || this.nodes) return;
    const out = ctx.createGain();
    out.gain.value = 0.8;
    out.connect(sm.masterGain);
    const buf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      last = last * 0.6 + (Math.random() * 2 - 1) * 0.4;
      d[i] = last;
    }
    const noise = (type, freq, q, rate = 1) => {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.playbackRate.value = rate;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = 0;
      src.connect(f).connect(g).connect(out);
      src.start();
      return { g, f };
    };
    const tone = (type, freq) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.value = 0;
      o.connect(g).connect(out);
      o.start();
      return { o, g };
    };
    this.nodes = {
      out,
      wind: noise('lowpass', 420, 0.7, 0.7),
      rustle: noise('highpass', 2600, 0.5, 1.3),
      crowd: noise('bandpass', 520, 1.4, 0.9),
      cave: noise('lowpass', 160, 3, 0.4),
      traffic: noise('lowpass', 240, 0.8, 0.5),
      siren: tone('triangle', 600),
      drone: tone('sawtooth', 55),
      drone2: tone('sine', 82.4)
    };
  }

  _chirp(freq, to, dur, vol, type = 'sine', delay = 0) {
    const ctx = this.game.soundManager.ctx;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.nodes.out);
    o.start(t);
    o.stop(t + dur);
  }

  update(dt, v9) {
    this.at += dt;
    this._init();
    if (this.at < this.nextAt) return;
    this.nextAt = this.at + 0.25;
    const g = this.game;
    const p = g.player;
    const pos = p.position;
    const under = p.isUnderground;
    const emergency = v9.crisis.emergency;
    const trees = under ? 0 : g.worldManager.climbableTrees.reduce((n, t) => n + (Math.abs(t.x - pos.x) < 30 && Math.abs(t.z - pos.z) < 30), 0);
    const people = (v9.life.near || []).filter((n) => n.d < 40).length;
    const gust = 0.6 + 0.4 * Math.sin(this.at * 0.7) * Math.sin(this.at * 0.23 + 1);
    const inTown = people > 0 || g.worldManager.town.state.active;
    const L = (this.levels = {
      wind: under ? 0 : (0.07 + Math.min(0.12, pos.y * 0.004)) * gust,
      rustle: under ? 0 : Math.min(0.09, trees * 0.012 + 0.008) * gust,
      crowd: under ? 0 : Math.min(0.2, people * 0.028) * (emergency ? 1.8 : 0.8 + 0.2 * Math.sin(this.at * 3.1)),
      cave: under ? 0.3 : 0,
      traffic: !under && inTown && !emergency ? 0.09 : 0,
      siren: emergency ? (under ? 0.015 : 0.055) : 0,
      drone: emergency ? 0.05 : 0,
      drone2: emergency ? 0.06 : 0
    });
    if (!this.nodes || g.soundManager.isMuted) return;
    const ctx = g.soundManager.ctx;
    for (const [k, v] of Object.entries(L)) this.nodes[k].g.gain.setTargetAtTime(v, ctx.currentTime, 0.4);
    if (emergency) {
      this.nodes.siren.o.frequency.setTargetAtTime(Math.floor(this.at / 1.4) % 2 ? 760 : 520, ctx.currentTime, 0.5);
      // 緊迫した打音
      this._chirp(110, 45, 0.18, 0.18);
      if (this.beat++ % 4 === 3) this._chirp(220, 180, 0.3, 0.08, 'sawtooth', 0.12);
      return;
    }
    if (this.at < this.nextChirp) return;
    this.nextChirp = this.at + 1.2 + Math.random() * 3;
    if (under) this._chirp(1400, 600, 0.25, 0.12);
    else if (g.worldManager.isNight) for (let i = 0; i < 4; i++) this._chirp(4200, 4100, 0.05, 0.02, 'sine', i * 0.09);
    else if (trees > 0 || !inTown) for (let i = 0; i < 3; i++) this._chirp(2200 + Math.random() * 900, 3200, 0.09, 0.035, 'sine', i * 0.14);
    else this._chirp(180 + Math.random() * 160, 150, 0.12, 0.03, 'triangle'); // 話し声の切れ端
  }

  silence() {
    if (!this.nodes) return;
    const ctx = this.game.soundManager.ctx;
    for (const n of Object.values(this.nodes)) n.g?.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
    this.nodes.out.gain.value = 0.8;
  }
}
