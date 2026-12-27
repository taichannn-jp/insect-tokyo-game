// V10 追記・追記2・追記4: 叫び声・破壊音・轟音と、場面で切り替わる BGM。曲はすべてここで合成する。
import { loadAudioBytes } from './audiodata.js';
const SHOUTS = { flee: ['kya', 'nigero', 'kuruna', 'hayaku', 'mushida', 'uwaa'], eaten: ['uwaa', 'kya', 'tasukete', 'yamete', 'okaasan'], army: ['ute', 'taihi'] };
const hz = (m) => 440 * 2 ** ((m - 69) / 12);

/* 曲。chords は1小節1つ、melody は8分音符の並び(null は休み、'-' は伸ばす) */
const _ = null;
export const SONGS = {
  calm: { bpm: 76, drums: 0, lead: 'triangle', pad: 0.5, chords: [[48, 52, 55, 59], [45, 48, 52, 55], [41, 45, 48, 52], [43, 47, 50, 53], [48, 52, 55, 59], [40, 43, 47, 50], [41, 45, 48, 52], [43, 47, 50, 55]],
    melody: [[76, '-', 79, '-', 83, '-', '-', _], [81, '-', 76, '-', '-', _, 72, 74], [76, '-', 77, 76, 72, '-', '-', _], [74, '-', '-', '-', _, _, 67, 71], [72, '-', 76, '-', 79, 81, 79, '-'], [74, '-', 71, '-', '-', _, _, _], [69, 72, 76, '-', 77, '-', 76, '-'], [74, '-', 72, '-', 71, '-', '-', _]] },
  chase: { bpm: 112, drums: 1, lead: 'square', pad: 0.3, chords: [[45, 48, 52], [45, 48, 52], [41, 45, 48], [43, 47, 50], [45, 48, 52], [48, 52, 55], [41, 45, 48], [40, 44, 47]],
    melody: [[69, _, 72, _, 76, '-', 74, 72], [69, _, 72, 74, 76, _, _, _], [77, '-', 76, _, 72, _, 69, _], [74, 76, 74, _, 71, '-', _, _], [81, _, 76, _, 72, 74, 76, _], [79, '-', 76, _, 72, _, 76, _], [77, 76, 74, 72, 74, _, 76, _], [76, '-', '-', _, 68, _, 71, _]] },
  emergency: { bpm: 132, drums: 2, lead: 'sawtooth', pad: 0.45, chords: [[38, 41, 45], [38, 41, 45], [34, 38, 41], [36, 40, 43], [38, 41, 45], [41, 45, 48], [34, 38, 41], [33, 37, 40]],
    melody: [[74, '-', '-', _, 77, '-', 76, '-'], [74, '-', 69, '-', '-', _, _, _], [70, '-', 74, '-', 77, '-', 82, '-'], [79, '-', '-', 76, 72, '-', _, _], [74, 74, _, 77, _, 81, '-', '-'], [84, '-', 81, '-', 77, '-', 72, '-'], [82, 81, 77, 74, 70, '-', 74, '-'], [73, '-', '-', '-', 69, '-', '-', _]] },
  abroad: { bpm: 96, drums: 1, lead: 'sawtooth', pad: 0.6, chords: [[40, 43, 47], [36, 40, 43], [43, 47, 50], [38, 42, 45], [40, 43, 47], [45, 48, 52], [36, 40, 43], [35, 39, 42]],
    melody: [[71, '-', '-', 74, 76, '-', '-', '-'], [79, '-', 76, '-', 72, '-', '-', _], [74, '-', 79, '-', 83, '-', 81, 79], [78, '-', '-', '-', 74, '-', _, _], [76, 78, 79, '-', 83, '-', '-', '-'], [84, '-', 81, '-', 76, '-', _, _], [79, '-', 76, 79, 84, '-', '-', '-'], [83, '-', '-', '-', 75, '-', '-', _]] },
  memory: { bpm: 66, drums: 0, lead: 'sine', pad: 0.55, chords: [[41, 45, 48, 52], [43, 47, 50], [40, 43, 47, 50], [45, 48, 52], [38, 41, 45, 48], [43, 47, 50], [48, 52, 55], [48, 52, 55, 59]],
    melody: [[72, '-', 76, '-', 81, '-', 79, '-'], [79, '-', 74, '-', '-', '-', _, _], [71, '-', 74, '-', 79, '-', 76, '-'], [76, '-', 72, '-', '-', '-', _, _], [69, '-', 72, 74, 77, '-', 76, 74], [74, '-', '-', '-', 71, '-', _, _], [72, '-', 76, '-', 79, '-', 84, '-'], [83, '-', '-', '-', '-', '-', _, _]] },
  // エンディング: 静かな独奏 → 弦が重なる → 打楽器と高い旋律 → ゆっくり消える。くり返さない
  ending: { bpm: 72, lead: 'triangle', once: true,
    chords: [[48, 55, 64], [43, 55, 59], [45, 57, 60], [41, 53, 57], [48, 55, 64], [43, 55, 62], [41, 57, 60], [43, 55, 59], [45, 57, 64], [41, 57, 65], [48, 60, 67], [43, 59, 67], [41, 57, 65], [43, 59, 67], [48, 60, 64, 67], [48, 55, 64, 72]],
    melody: [[76, '-', '-', 74, 72, '-', 67, '-'], [74, '-', '-', '-', 71, '-', _, _], [72, '-', 76, '-', 81, '-', 79, 76], [77, '-', '-', '-', 76, '-', 72, '-'], [76, '-', 79, '-', 84, '-', 83, 79], [83, '-', 79, '-', 74, '-', '-', _], [81, '-', 84, '-', 89, '-', 88, 86], [86, '-', '-', '-', 83, '-', 79, '-'], [88, '-', '-', 86, 84, '-', 81, '-'], [89, '-', 88, '-', 84, '-', 81, '-'], [91, '-', '-', '-', 88, '-', 84, 88], [86, '-', '-', '-', 91, '-', '-', '-'], [89, '-', 88, 86, 84, '-', 81, '-'], [86, '-', 88, '-', 91, '-', 95, '-'], [96, '-', '-', '-', '-', '-', '-', '-'], ['-', '-', '-', '-', '-', '-', '-', '-']],
    layer: (bar) => ({ pad: bar < 2 ? 0 : bar < 8 ? 0.5 : 0.85, bass: bar >= 4 ? 1 : 0, drums: bar >= 8 && bar < 14 ? 1 : 0, octave: bar >= 8 && bar < 15 ? 1 : 0, level: bar >= 14 ? Math.max(0.35, 1 - (bar - 14) * 0.4) : 0.65 + Math.min(0.35, bar * 0.035) }) }
};

export class GameAudio {
  constructor(v9) {
    this.v9 = v9;
    this.game = v9.game;
    this.buffers = new Map();
    this.mode = null;
    this.hold = 0;
    this.lastShout = 0;
    this.log = [];
  }

  get ctx() {
    return this.game.soundManager?.ctx || null;
  }

  start() {
    this.mode = null;
    this.hold = 0;
    this.collapsed = 0;
  }

  stop() {
    this._swap(null);
  }

  _ready() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return null;
    if (this.bus?.context !== ctx) {
      this.bus = ctx.createGain();
      this.bus.connect(ctx.destination);
      this.music = ctx.createGain();
      this.music.connect(this.bus);
      this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      let brown = 0;
      for (let i = 0; i < d.length; i++) {
        brown = (brown + (Math.random() * 2 - 1) * 0.12) * 0.985;
        d[i] = brown * 0.5 + (Math.random() * 2 - 1) * 0.5;
      }
      this.deck = null;
      this.mode = null;
    }
    return ctx;
  }

  /* ── 効果音 ── */
  _near(at, range = 160) {
    const p = this.game.player?.position;
    return !at || !p ? 1 : Math.max(0, 1 - Math.hypot(at.x - p.x, at.z - p.z) / range);
  }

  _burst(vol, dur, type, from, to, delay = 0) {
    const ctx = this._ready();
    if (!ctx || vol <= 0.01) return;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(this.bus);
    src.start(t);
    src.stop(t + dur + 0.05);
  }

  _tone(dest, type, freq, t, dur, vol, attack = 0.02, slide = 0) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(attack, dur * 0.5));
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  /** 爆発。腹に響く低音と破片 */
  boom(at, size = 1) {
    const v = this._near(at, 220) * size;
    if (!this._ready() || v <= 0.01) return;
    this.log.push('boom');
    this._burst(0.9 * v, 1.4, 'lowpass', 900, 50);
    this._tone(this.bus, 'sine', 90, this.ctx.currentTime, 0.9, 0.7 * v, 0.005, 30);
    this._burst(0.25 * v, 0.5, 'highpass', 2500, 1200, 0.12);
  }

  /** 建物の倒壊。長い轟音と、遅れて落ちる瓦礫 */
  collapse(at) {
    const v = this._near(at, 260);
    if (!this._ready() || v <= 0.01) return;
    this.log.push('collapse');
    this._burst(1 * v, 3.2, 'lowpass', 500, 40);
    this._tone(this.bus, 'sawtooth', 55, this.ctx.currentTime, 2.2, 0.18 * v, 0.1, 28);
    for (let i = 0; i < 9; i++) this._burst((0.35 - i * 0.03) * v, 0.18, 'bandpass', 700 + Math.random() * 2400, 300, 0.25 + i * 0.22 + Math.random() * 0.1);
  }

  gun(at) {
    const v = this._near(at, 180);
    if (!this._ready()) return;
    this.log.push('gun');
    for (let i = 0; i < 6; i++) this._burst(0.45 * v, 0.07, 'bandpass', 1900, 500, i * 0.085);
  }

  missile(at) {
    const v = this._near(at, 220);
    if (!this._ready()) return;
    this.log.push('missile');
    this._burst(0.55 * v, 1.6, 'bandpass', 250, 3200);
    for (let i = 0; i < 4; i++) this._tone(this.bus, 'square', 1250, this.ctx.currentTime + 0.3 + i * 0.22, 0.09, 0.09);
  }

  /** 事前生成した叫び声。距離で小さくし、毎回少し高さを変える */
  async shout(kind, at) {
    const ctx = this._ready();
    const v = this._near(at, 90);
    const now = performance.now();
    if (!ctx || v <= 0.05 || now - this.lastShout < 900) return;
    this.lastShout = now;
    const list = SHOUTS[kind];
    const name = list[Math.floor(Math.random() * list.length)];
    try {
      if (!this.buffers.has(name)) this.buffers.set(name, loadAudioBytes('voice', name).then((b) => ctx.decodeAudioData(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))));
      const src = ctx.createBufferSource();
      src.buffer = await this.buffers.get(name);
      src.playbackRate.value = 0.94 + Math.random() * 0.14;
      const g = ctx.createGain();
      g.gain.value = 0.75 * v;
      src.connect(g).connect(this.bus);
      src.start();
      this.log.push(`shout:${name}`);
    } catch {
      this.buffers.delete(name);
      this.log.push('shout-failed');
    }
  }

  memory() {
    this.hold = 4;
  }

  /* ── BGM ── */
  wanted() {
    const g = this.game;
    const c = this.v9.cine.cur;
    if (c?.id === 'ending') return 'ending';
    if (c?.style === 'memory') return 'memory';
    if (this.v9.overseas?.active) return 'abroad';
    if (this.v9.crisis.emergency) return 'emergency';
    if ((g.societyManager?.wantedLevel || 1) >= 2) return 'chase';
    return 'calm';
  }

  _swap(mode) {
    const ctx = this.ctx;
    if (this.deck && ctx) {
      const old = this.deck.gain;
      old.gain.setTargetAtTime(0, ctx.currentTime, 0.5);
      setTimeout(() => old.disconnect(), 3000);
    }
    this.deck = null;
    this.mode = mode;
    if (!mode || !ctx || !this.music) return;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.setTargetAtTime(1, ctx.currentTime, 0.5);
    gain.connect(this.music);
    this.deck = { gain, step: 0, at: ctx.currentTime + 0.1 };
  }

  _schedule() {
    const song = SONGS[this.mode];
    const deck = this.deck;
    const step8 = 60 / song.bpm / 2;
    const ctx = this.ctx;
    if (deck.at < ctx.currentTime) deck.at = ctx.currentTime + 0.05;
    while (deck.at < ctx.currentTime + 0.35) {
      let bar = Math.floor(deck.step / 8);
      if (song.once && bar >= song.chords.length) return;
      const turn = Math.floor(bar / song.chords.length);
      bar %= song.chords.length;
      const i = deck.step % 8;
      const chord = song.chords[bar];
      const t = deck.at;
      const L = song.layer?.(bar) || { pad: song.pad, bass: 1, drums: song.drums, octave: 0, level: 1 };
      const out = deck.gain;
      if (i === 0) for (const n of chord) {
        if (L.pad) this._tone(out, this.mode === 'calm' || this.mode === 'memory' ? 'sine' : 'triangle', hz(n + 12), t, step8 * 8.4, 0.09 * L.pad * L.level, step8 * 2);
      }
      // 分散和音
      if (!L.drums && (i % 2 === 0 || this.mode === 'ending')) this._tone(out, 'sine', hz(chord[(i + turn) % chord.length] + 24), t, step8 * 1.6, 0.05 * L.level);
      if (L.bass && (L.drums >= 2 || i === 0 || i === 4 || (L.drums && i === 6))) this._tone(out, 'triangle', hz(chord[0] - (i === 6 ? 5 : 12)), t, step8 * (L.drums >= 2 ? 0.9 : 3.2), 0.3 * L.level);
      // 旋律。2周目は1オクターブ下げたり、休む小節を作って同じに聞こえないようにする
      const note = song.melody[bar % song.melody.length][i];
      if (typeof note === 'number' && !(turn % 3 === 2 && bar < 4)) {
        let len = 1;
        while (i + len < 8 && song.melody[bar % song.melody.length][i + len] === '-') len++;
        const down = turn % 2 === 1 && !song.once ? 12 : 0;
        const soft = song.lead === 'square' || song.lead === 'sawtooth' ? 0.08 : 0.2;
        this._tone(out, song.lead, hz(note - down), t, step8 * len * 1.15, soft * L.level, 0.03);
        if (L.octave) this._tone(out, 'sine', hz(note - 12), t, step8 * len * 1.3, 0.12 * L.level, 0.06);
      }
      if (L.drums) {
        const kick = L.drums >= 2 ? i % 2 === 0 : i === 0 || i === 4;
        if (kick) this._tone(out, 'sine', 120, t, 0.18, 0.4 * L.level, 0.003, 38);
        if (i === 2 || i === 6) this._hit(out, t, 0.16 * L.level, 1800);
        if (L.drums >= 2 || i % 2) this._hit(out, t, 0.05 * L.level, 7000);
      }
      deck.at += step8;
      deck.step++;
    }
  }

  _hit(out, t, vol, freq) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    src.connect(f).connect(g).connect(out);
    src.start(t, Math.random());
    src.stop(t + 0.1);
  }

  /** 映像中も呼ぶ(毎フレーム) */
  frame(now) {
    const ctx = this._ready();
    if (!ctx || !this.game.player) return;
    const muted = this.game.soundManager.isMuted;
    this.bus.gain.value = muted ? 0 : 1;
    const want = this.wanted();
    // 通常の切り替えは数秒続いてから。行ったり来たりで曲が途切れないようにする
    const urgent = !this.mode || ['ending', 'memory'].includes(want) || ['ending', 'memory'].includes(this.mode);
    if (want !== this.mode) {
      this.since ||= now;
      if (urgent || now - this.since > 3000) {
        this._swap(want);
        this.since = 0;
      }
    } else this.since = 0;
    // 声と番組が流れている間は音楽を下げる
    const duck = this.v9.director.news.cur ? 0.22 : this.mode === 'ending' ? 0.8 : this.mode === 'memory' ? 0.6 : 0.42;
    this.music.gain.setTargetAtTime(duck, ctx.currentTime, 0.3);
    if (this.deck) this._schedule();
  }
}
