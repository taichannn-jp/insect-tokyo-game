// V10 追記3: ニュース番組。ポリゴンのアナウンサーのスタジオ → 現場の記者 → SNS の反応。
// 音声は tools/build_voices.mjs(VOICEVOX)で作った mp3。鳴らせない時は字幕で出し、鳴らせなかったと表示する。
import * as THREE from 'three';
import { buildVoxelHuman, voxelMesh } from './v8voxel.js';
import { audioObjectUrl } from './audiodata.js';
import { topicOf } from './v12desk.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const HANDLES = ['@yuki_tsubuyaki', '@kinjo_no_obaa', '@mushi_suki_07', '@tsukin_chu', '@hanaya_mado', '@genba_kara', '@neko_to_kurasu', '@yakin_ake'];
const REPLY = ['ほんとにこれ', '近所なんだけど', '映像やばい', '家族に連絡した', '信じられない', '気をつけて'];
const W = 640;
const H = 360;

export class Studio {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(W, H, false);
    this.scene = new THREE.Scene();
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x445066, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.4);
    sun.position.set(3, 5, 6);
    this.scene.add(sun);
    this.camera = new THREE.PerspectiveCamera(30, W / H, 0.1, 200);

    const person = (opts) => {
      const m = buildVoxelHuman(opts);
      const box = new THREE.Box3().setFromObject(m);
      m.scale.setScalar(3 / Math.max(0.1, box.max.y - box.min.y));
      return m;
    };
    this.anchor = person({ seed: 41, outfit: 'suit', color: 0x1e3a5f, hair: 'bob', body: 'normal', item: 'none', tired: false, glasses: false });
    this.reporter = person({ seed: 77, outfit: 'work', color: 0xd97706, hair: 'cap', body: 'normal', item: 'none', tired: false });
    this.mic = voxelMesh('v10mic', [[0, 0, 0, 1, 4, 1, 0x111827], [0, 4, 0, 1.8, 1.8, 1.8, 0xdc2626]], 0.06);
    this.mouth = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.04), new THREE.MeshBasicMaterial({ color: 0x5b1f24 }));
    this.set = new THREE.Group();
    this.set.add(voxelMesh('v10desk', [[0, 0, 0, 40, 9, 8, 0x273449, 2], [0, 9, 0, 43, 1.2, 10, 0xcbd5e1, 2], [0, 3, 4.1, 30, 2, 0.3, 0xdc2626, 2], [-14, 10.2, 1, 6, 0.3, 4, 0xf8fafc, 1]], 0.09));
    const back = document.createElement('canvas');
    back.width = 512;
    back.height = 288;
    const c = back.getContext('2d');
    const g = c.createLinearGradient(0, 0, 0, 288);
    g.addColorStop(0, '#0b2447');
    g.addColorStop(1, '#19376d');
    c.fillStyle = g;
    c.fillRect(0, 0, 512, 288);
    c.strokeStyle = 'rgba(165,215,232,.28)';
    for (let i = 0; i < 12; i++) {
      c.beginPath(); c.ellipse(256, 144, 20 + i * 24, 110, 0, 0, 7); c.stroke();
      c.beginPath(); c.moveTo(0, i * 26); c.lineTo(512, i * 26); c.stroke();
    }
    c.fillStyle = '#fff';
    c.font = 'bold 44px sans-serif';
    c.fillText('NEWS 24', 24, 58);
    const tex = new THREE.CanvasTexture(back);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.wall = new THREE.Mesh(new THREE.PlaneGeometry(12, 6.75), new THREE.MeshBasicMaterial({ map: tex }));
    this.wall.position.set(0, 1.9, -2.4);
    this.set.add(this.wall);
    this.anchor.position.set(0, -0.35, -0.6);
    this.set.add(this.anchor);
    this.scene.add(this.set);

    // 現場: ゲーム画面を背景に記者が立つ
    this.field = new THREE.Group();
    this.shotCanvas = document.createElement('canvas');
    this.shotCanvas.width = W;
    this.shotCanvas.height = H;
    this.shot = new THREE.CanvasTexture(this.shotCanvas);
    this.shot.colorSpace = THREE.SRGBColorSpace;
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(12, 6.75), new THREE.MeshBasicMaterial({ map: this.shot }));
    bg.position.set(0, 1.6, -2.4);
    this.reporter.position.set(-1.7, -0.2, 0.2);
    this.reporter.rotation.y = 0.35;
    this.mic.position.set(-1.15, 1.25, 0.8);
    this.field.add(bg, this.reporter, this.mic);
    this.scene.add(this.field);
    this.scene.add(this.mouth);
  }

  capture(source) {
    const c = this.shotCanvas.getContext('2d');
    c.drawImage(source, 0, 0, W, H);
    this.shot.needsUpdate = true;
  }

  draw(t, seg, mood, talking) {
    const studio = seg === 'anchor';
    this.set.visible = studio;
    this.field.visible = !studio;
    const who = studio ? this.anchor : this.reporter;
    const shock = mood === 'x';
    const limbs = who.limbs || who.children[0]?.limbs;
    if (limbs) {
      // 驚きの時は一度のけぞって手が上がる
      const jolt = shock ? Math.max(0, 1 - t / 1.6) : 0;
      limbs.arms[0].rotation.x = -0.5 - jolt * 1.8 + Math.sin(t * 3.1) * 0.08;
      limbs.arms[1].rotation.x = -0.5 - jolt * 1.8 - (talking ? Math.max(0, Math.sin(t * 2.3)) * 0.5 : 0);
    }
    const jolt = shock ? Math.max(0, 1 - t / 1.2) : 0;
    who.rotation.x = -jolt * 0.16;
    who.rotation.z = Math.sin(t * 1.7) * 0.02;
    who.rotation.y = studio ? Math.sin(t * 0.7) * 0.09 : 0.35 + (mood !== 'c' && Math.sin(t * 0.9) > 0.8 ? -0.7 : 0);
    who.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(who);
    const headY = box.max.y - 0.55;
    this.mouth.position.set(who.position.x + Math.sin(who.rotation.y) * 0.34, headY - 0.1, box.max.z + 0.02);
    this.mouth.position.z = who.position.z + Math.cos(who.rotation.y) * 0.34;
    this.mouth.scale.y = talking ? 1 + Math.abs(Math.sin(t * 17) * Math.sin(t * 5.3)) * 3 : 1;
    const near = shock && t < 2 ? 0.88 : 1;
    this.camera.position.set(0, 1.9, 7.2 * near);
    this.camera.lookAt(0, 1.45, 0);
    this.renderer.render(this.scene, this.camera);
  }
}

const MOOD_RANK = { x: 0, s: 1, c: 2 };
export const NEWS_QUEUE_MAX = 3;
// これより古くなった話題は、出来事に追いつけないので流さない
export const NEWS_STALE_SEC = 25;

/** 衝撃(x)→驚き(s)→平静(c)、同じなら新しい順。上限を超えた分は捨てる */
export function enqueueNews(queue, item) {
  queue.push(item);
  queue.sort((a, b) => MOOD_RANK[a.pattern.mood] - MOOD_RANK[b.pattern.mood] || (b.at || 0) - (a.at || 0));
  return queue.splice(NEWS_QUEUE_MAX).map((x) => x.pattern);
}

export class Broadcast {
  constructor(game) {
    this.game = game;
    this.queue = [];
    this.cur = null;
    this.gap = 6;
    this.aired = [];
    this.audioErrors = 0;
    this.clock = 0;
    const el = (this.el = document.createElement('div'));
    el.id = 'v10-news';
    el.className = 'hidden';
    el.innerHTML = '<div class="n-bar"><b class="n-live">LIVE</b><span class="n-station"></span><button type="button" class="n-size" aria-label="大きくする"><svg viewBox="0 0 24 24"><path d="M5 10V5h5M19 14v5h-5M5 5l5 5M19 19l-5-5"/></svg></button><button type="button" class="n-close" aria-label="閉じる"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div><div class="n-video"><canvas width="640" height="360"></canvas><span class="n-tag"></span></div><div class="n-head"></div><div class="n-cap"></div><div class="n-sns"></div><div class="n-note"></div>';
    document.body.appendChild(el);
    const q = (s) => el.querySelector(s);
    this.ui = { station: q('.n-station'), tag: q('.n-tag'), head: q('.n-head'), cap: q('.n-cap'), sns: q('.n-sns'), note: q('.n-note'), canvas: q('canvas') };
    q('.n-close').addEventListener('click', (e) => {
      e.stopPropagation();
      this.stop();
    });
    q('.n-size').addEventListener('click', (e) => {
      e.stopPropagation();
      el.classList.toggle('big');
    });
    this.audio = new Audio();
    this.audio.preload = 'auto';
  }

  /** スマホは指で触れるまで音が出せないので、最初の操作で一度だけ解錠する */
  unlock() {
    if (this.unlocked) return;
    this.unlocked = true;
    this.audio.muted = true;
    audioObjectUrl('voice', 'hinan').then((url) => {
      this.audio.src = url;
      return this.audio.play();
    }).then(() => { this.audio.pause(); this.audio.muted = false; }).catch(() => { this.audio.muted = false; this.unlocked = false; });
  }

  push(pattern, station, note = '') {
    return enqueueNews(this.queue, { pattern, station, note, at: this.clock });
  }

  /** 全画面で扱った話題の待ちは捨てる */
  drop(topic) {
    this.queue = this.queue.filter((q) => topicOf(q.pattern.key) !== topic);
  }

  ensureStudio() {
    return (this.studio ||= new Studio(this.ui.canvas));
  }

  reset() {
    this.stop();
    this.queue = [];
    this.aired = [];
    this.gap = 6;
  }

  stop() {
    this.cur = null;
    this.audio.pause();
    this.el.classList.add('hidden');
    this.el.classList.remove('big');
    document.body.classList.remove('v10-onair');
    // 滞留がある時は次の報道までの間を詰める(古い話題を溜めない)
    this.gap = this.queue.length ? 0.8 : 4;
  }

  _say(name, fallbackSec) {
    const c = this.cur;
    c.audioDone = false;
    c.minUntil = c.t + fallbackSec;
    const fail = () => {
      if (this.cur !== c || c.audioFailed) return;
      c.audioFailed = true;
      this.audioErrors++;
      this.ui.note.textContent = '音声を再生できません（字幕でお伝えします）';
    };
    this.audio.onended = () => { c.audioDone = true; };
    this.audio.onerror = fail;
    this.audio.volume = 1;
    audioObjectUrl('news', name).then((url) => {
      if (this.cur !== c) return;
      this.audio.src = url;
      if (!this.game.soundManager?.isMuted) this.audio.play().catch(fail);
      else c.audioDone = true;
    }).catch(fail);
  }

  _segment(seg) {
    const c = this.cur;
    const p = c.pattern;
    c.seg = seg;
    c.segAt = c.t;
    const anchor = seg === 'anchor';
    this.ui.tag.textContent = anchor ? 'スタジオ' : '現場中継';
    const note = c.note ? `　${c.note}` : '';
    this.ui.cap.textContent = (anchor ? p.anchor : `記者「${p.field}」`) + note;
    this.ui.note.textContent = '';
    if (!anchor) {
      const g = this.game;
      g.renderer.render(g.scene, g.camera);
      this.studio.capture(g.renderer.domElement);
    }
    const text = anchor ? p.anchor : p.field;
    this._say(`${p.id}${anchor ? '' : '_f'}`, 2 + text.length * 0.13);
  }

  _start({ pattern, station, note }) {
    this.ensureStudio();
    this.cur = { pattern, station, note, t: 0, sns: 0 };
    this.aired.push(pattern.key);
    this.el.classList.remove('hidden');
    document.body.classList.add('v10-onair');
    this.ui.station.textContent = station.name;
    this.ui.head.textContent = pattern.head;
    this.ui.sns.innerHTML = '';
    // カットインは1場面だけ。大きな出来事は現場から、それ以外はスタジオから
    this._segment(pattern.mood === 'x' ? 'field' : 'anchor');
  }

  update(dt) {
    this.clock += dt;
    this.queue = this.queue.filter((q) => this.clock - q.at < NEWS_STALE_SEC);
    if (!this.cur) {
      this.gap -= dt;
      if (this.gap <= 0 && this.queue.length) this._start(this.queue.shift());
      return;
    }
    const c = this.cur;
    c.t += dt;
    const st = c.t - c.segAt;
    const talking = !c.audioDone && (c.audioFailed ? c.t < c.minUntil : true);
    // 音声が終わる(失敗なら読める時間がたつ)まで。止まっても20秒で先へ進む
    const done = (c.audioDone || ((c.audioFailed || this.game.soundManager?.isMuted) && c.t >= c.minUntil) || st > 20) && st > 2;
    if (done) {
      c.audioFailed = false;
      if (!c.tail) c.tail = c.t + 1.2;
    }
    if (c.sns < 3 && c.t > 1 + c.sns * 1.2) {
      const n = c.pattern.key.length + c.sns * 3 + this.aired.length;
      const text = c.sns === 0 ? c.pattern.sns : `${REPLY[n % REPLY.length]} ${c.sns === 2 ? '#巨大昆虫' : ''}`;
      this.ui.sns.insertAdjacentHTML('beforeend', `<p><i>${HANDLES[n % HANDLES.length]}</i>${esc(text)}</p>`);
      c.sns++;
    }
    if (c.tail && c.t >= c.tail) {
      this.stop();
      return;
    }
    this.frameWait = (this.frameWait || 0) - dt;
    if (this.frameWait <= 0) {
      this.frameWait = 0.07;
      this.studio.draw(st, c.seg, c.pattern.mood, talking);
    }
  }
}
