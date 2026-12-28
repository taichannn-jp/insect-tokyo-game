// 報道デスク: 目撃され通報されたことだけを流す。重要な出来事は全画面で中断し、ほかはカットイン。
import * as THREE from 'three';

const VICTIM = /^(eat\.person|job\.|region\.(first_eat|eat_local|eat_many))/;
const ARMY = /^war\./;
// 被害が積み重なった結果の発表。どこかで一度でも通報されていれば出る
const OFFICIAL = /^(life\.|space\.|region\.(evac|army|station))/;
const LOUD = /^(destroy\.|mark\.fall|region\.first_collapse)/;
const TOPICS = [
  ['victim', VICTIM],
  ['car', /^(eat\.(car|kei|van|taxi|police)|region\.car)/],
  ['building', /^(destroy\.|mark\.fall|region\.first_collapse)/],
  ['station', /^region\.station/],
  ['evac', /^(region\.evac|life\.(tokyo_exodus|tokyo_empty|shelter|capital|crowd|traffic))/],
  ['army', /^region\.army/]
];
export const topicOf = (key) => TOPICS.find(([, re]) => re.test(key))?.[0] || null;
const victimRank = (key) => (key.startsWith('job.') ? 0 : /child|elder/.test(key) ? 1 : /first_eat|eat_many/.test(key) ? 2 : /^eat\.person\.\d/.test(key) ? 3 : 4);

export class Desk {
  constructor(v9) {
    this.v9 = v9;
    this.game = v9.game;
    const el = (this.el = document.createElement('div'));
    el.id = 'v12-report';
    el.className = 'hidden';
    document.body.appendChild(el);
    this.reset();
  }

  reset() {
    this.pending = [];
    this.heard = false;
    this.cover = {};
    this.victims = [];
    this.victimAt = 0;
    this.victimCool = 0;
    this.quietUntil = 0;
    this.time = 0;
    this.el.className = 'hidden';
  }

  _toast(text, sec = 3) {
    this.el.textContent = text;
    this.el.className = '';
    this.toastUntil = this.time + sec;
  }

  /* ── 目撃者 ── */
  witnesses(pos, loud) {
    const g = this.game;
    const p = g.player;
    const under = Boolean(p.isUnderground);
    let range = Math.max(loud ? 130 : 34, Math.min(400, 34 + p.worldScale * 10));
    // 物陰に隠れていても、すぐそばの人には見える
    if (!loud && p.stealthState?.isStealthed) range = 14 + p.worldScale * 3;
    const near = [];
    for (const e of g.preyManager.entities) {
      if (!e.alive || e.subType !== 'human' || e.v10Gone || e.isSleeping || e.life?.hidden || e.inCombatWithPlayer || e.isBeingFedOn || e.isBeingDragged) continue;
      if (Boolean(e.isUnderground) !== under) continue;
      const d = Math.hypot(e.position.x - pos.x, e.position.z - pos.z);
      if (d < range) near.push([d, e]);
    }
    return near.sort((a, b) => a[0] - b[0]).map(([, e]) => e);
  }

  _call(who, pos) {
    const soc = this.game.societyManager;
    if (!soc) return null;
    for (const e of who) {
      const old = soc.activeWitnessCalls.find((w) => w.entity === e);
      if (old) return old;
      if (soc._startWitnessCall(e, 'sighting', '巨大昆虫の目撃', null, pos)) return soc.activeWitnessCalls.find((w) => w.entity === e);
    }
    return soc.activeWitnessCalls[0] || null;
  }

  /** 目撃者がいれば通報を始め、通報が終わったら run を呼ぶ。誰も見ていなければ false */
  report({ pos = this.game.player.position, loud = false, run, cancel }) {
    const at = pos.clone();
    const open = this.pending.find((i) => this.time - i.since < 5 && i.at.distanceTo(at) < 80);
    if (open) {
      open.jobs.push({ run, cancel });
      return true;
    }
    const p = this.game.player;
    const army = !p.isUnderground && this.v9.crisis.units.some((u) => !u.dead && u.mesh.position.distanceTo(at) < 200);
    const who = army ? [] : this.witnesses(at, loud);
    // 車より大きくなった虫は、近くに人がいなくても遠くの窓から見える
    const giant = !p.isUnderground && p.stageObj.stage >= 6;
    if (!army && !who.length && !giant) return false;
    const call = army || !who.length ? null : this._call(who, at);
    this.pending.push({ at, loud, since: this.time, call, timer: call ? 0 : 2.5, jobs: [{ run, cancel }] });
    this._toast(army ? '部隊が無線で報告中' : who.length ? '目撃された。通報中（目撃者を食べれば阻止できる）' : '遠くの窓から目撃された。通報中');
    return true;
  }

  _resolve(dt) {
    const soc = this.game.societyManager;
    for (const inc of this.pending) {
      if (inc.call) {
        if (soc?.activeWitnessCalls.includes(inc.call)) continue;
        if (inc.call.progress >= inc.call.duration - 0.05) inc.done = true;
        else {
          // 通報していた人がいなくなっても、ほかに見ている人がいれば引き継ぐ
          inc.call = this._call(this.witnesses(inc.at, inc.loud), inc.at);
          if (!inc.call) inc.stopped = true;
        }
      } else {
        inc.timer -= dt;
        if (inc.timer <= 0) inc.done = true;
      }
    }
    for (const inc of this.pending.filter((i) => i.done || i.stopped)) {
      if (inc.done) {
        this.heard = true;
        this._toast('通報された', 2);
        for (const j of inc.jobs) j.run?.();
      } else {
        this._toast('通報を阻止した。この件は報道されない', 3);
        for (const j of inc.jobs) j.cancel?.();
      }
    }
    this.pending = this.pending.filter((i) => !i.done && !i.stopped);
  }

  /* ── カットイン ── */
  /** director.trigger から。受け付けたら true */
  pattern(p) {
    if (ARMY.test(p.key)) return this._cutin(p);
    if (OFFICIAL.test(p.key)) return this.heard && this._cutin(p);
    const ok = this.report({ loud: LOUD.test(p.key), run: () => this._cutin(p), cancel: () => this.v9.director.done.delete(p.key) });
    if (!ok && VICTIM.test(p.key) && this.time > this.quietUntil) {
      this.quietUntil = this.time + 20;
      this._toast('誰にも見られていない。ニュースは流れない', 3);
    }
    return ok;
  }

  _cutin(p) {
    const topic = topicOf(p.key);
    if (topic && this.cover[topic] > this.time) return true;
    if (topic === 'victim') {
      if (!this.victims.length) this.victimAt = this.time + 1.5;
      this.victims.push(p);
    } else this._send(p);
    return true;
  }

  _send(p, note = '') {
    const d = this.v9.director;
    const at = this.game.player.position;
    d.news.push(p, d.station(at.x, at.z), note);
  }

  /* ── 全画面（中断） ── */
  /** 重要な出来事。official でなければ、目撃と通報が要る */
  full(topic, clip, { pos, loud = true, official = false, cancel } = {}) {
    const run = () => {
      if (topic) {
        this.cover[topic] = this.time + 30;
        this.v9.director.news.drop(topic);
        if (topic === 'victim') this.victims = [];
      }
      this.v9.director.news.stop();
      this.v9.cine.play(clip);
    };
    if (official) {
      run();
      return true;
    }
    return this.report({ pos, loud, run, cancel });
  }

  update(dt) {
    this.time += dt;
    this._resolve(dt);
    // 犠牲者の話題は1本にまとめ、続けざまには出さない
    if (this.victims.length && this.time >= Math.max(this.victimAt, this.victimCool)) {
      const best = this.victims.reduce((a, b) => (victimRank(b.key) < victimRank(a.key) ? b : a));
      this.victims = [];
      this.victimCool = this.time + 30;
      const n = this.v9.director.counts.person;
      this._send(best, n > 1 ? `被害はこれで${n}人` : '');
    }
    if (this.toastUntil && this.time > this.toastUntil) {
      this.toastUntil = 0;
      this.el.className = 'hidden';
    }
  }
}
