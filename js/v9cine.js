// V9: ゲーム内カメラで撮る映像(エリアPV・報道・反応・ランドマーク崩壊・ED)。生成動画ではない。
import * as THREE from 'three';
import { audioObjectUrl } from './audiodata.js';
import { sentences, clipId } from './v12narration.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const smooth = (u) => u * u * (3 - 2 * u);

/** 対象を回り込みながら撮るカット。from/to = [距離, 高さ, 角度] */
export function orbit(target, from, to, fov = 50) {
  return (u) => {
    const e = smooth(u);
    const [d, h, a] = from.map((v, i) => v + (to[i] - v) * e);
    return { pos: [target.x + Math.sin(a) * d, target.y + h, target.z + Math.cos(a) * d], look: [target.x, target.y + Math.min(h * 0.25, 14), target.z], fov };
  };
}

export class Cinema {
  constructor(game) {
    this.game = game;
    this.queue = [];
    this.cur = null;
    const el = (this.el = document.createElement('div'));
    el.id = 'v9-cine';
    el.className = 'hidden';
    el.innerHTML = '<div class="c-top"><span class="c-tag"></span><button type="button" class="c-skip">スキップ</button></div><canvas class="c-caster hidden" width="640" height="360"></canvas><div class="c-inset hidden"></div><div class="c-bottom"><div class="c-head"></div><div class="c-cap"></div><div class="c-ticker"><span></span></div></div><div class="c-roll hidden"><div class="c-roll-in"></div></div>';
    document.body.appendChild(el);
    const q = (s) => el.querySelector(s);
    this.ui = { tag: q('.c-tag'), head: q('.c-head'), cap: q('.c-cap'), ticker: q('.c-ticker'), caster: q('.c-caster'), inset: q('.c-inset'), roll: q('.c-roll'), rollIn: q('.c-roll-in') };
    q('.c-skip').addEventListener('click', (e) => {
      e.stopPropagation();
      this.skip();
    });
    window.addEventListener('keydown', (e) => {
      if (this.cur && (e.code === 'Escape' || e.code === 'Space')) {
        e.preventDefault();
        this.skip();
      }
    });
  }

  get blocking() {
    return Boolean(this.cur);
  }

  /** {id, style:'area'|'news'|'ending', tag, ticker, shots:[{dur, cam, head, cap, inset, enter, roll}], focus, onEnd} */
  play(clip) {
    if (this.cur?.id === clip.id || this.queue.some((c) => c.id === clip.id)) return;
    this.queue.push(clip);
    if (this.queue.length > 10) this.queue.splice(0, this.queue.length - 10);
  }

  /** 毎フレーム。再生中は true(ゲームを止める) */
  frame(now) {
    if (!this.cur) {
      if (!this.queue.length || this.game.firstEat?.blocking || this.game.isEvolutionModalOpen() || this.game.bossCutin || this.game.dispatchCutin) return false;
      this._start(this.queue.shift(), now);
    }
    const c = this.cur;
    const g = this.game;
    // 描画が遅い端末でも各カットを必ず1回は見せる
    let t = (now - c.startedAt) / 1000;
    let i = c.shot < 0 ? 0 : c.shot;
    // 読み上げが終わるまでは次のカットへ進まない
    if (c.shot >= 0 && t >= c.shots[i].dur && !(this.speaking && t < 14)) {
      i += 1;
      t = 0;
      c.startedAt = now;
    }
    if (i >= c.shots.length) {
      this._end();
      return true;
    }
    const s = c.shots[i];
    if (i !== c.shot) {
      c.shot = i;
      c.startedAt = now;
      t = 0;
      s.enter?.(g);
      c.swing = null;
      if (s.cam) {
        // 先に注視点まわりの LOD を切り替えてから、遮蔽を判定する
        g.worldManager.updateLOD(2, new THREE.Vector3(...s.cam(0.5).look), null, 4, 0.033);
        g.scene.updateMatrixWorld();
        c.swing = this._clearAngle(s.cam);
      }
      this._say(s.voice, s.narrate);
      this.ui.head.textContent = s.head || '';
      this.ui.cap.textContent = s.cap || '';
      this.ui.inset.classList.toggle('hidden', !s.inset);
      this.ui.inset.innerHTML = s.inset ? s.inset.map((x) => `<p>${esc(x)}</p>`).join('') : '';
      this.ui.roll.classList.toggle('hidden', !s.roll);
      if (s.roll) {
        this.ui.rollIn.innerHTML = s.roll.map(([h, ...rows]) => `<h3>${esc(h)}</h3>${rows.map((r) => `<p>${esc(r)}</p>`).join('')}`).join('');
        this.ui.rollIn.style.animationDuration = `${s.dur}s`;
      }
    }
    if (s.cam) {
      const v = this._swung(s.cam(Math.min(1, t / s.dur)), c.swing);
      g.camera.position.set(...v.pos);
      const v8 = g.worldManager.v8;
      g.camera.position.y = Math.max(g.camera.position.y, v8.heightAt(v.pos[0], v.pos[2]) + 0.6);
      // 縦画面は横の視野が狭くなりすぎるので、縦の画角を広げて補う
      const aspect = g.camera.aspect;
      const half = Math.tan(((v.fov || 50) * Math.PI) / 360) / Math.sqrt(Math.min(1, aspect));
      g.camera.fov = Math.min(75, (Math.atan(half) * 360) / Math.PI);
      g.camera.updateProjectionMatrix();
      g.camera.lookAt(...v.look);
      s.tick?.(t, g);
      // 被弾の点滅中に映像が始まっても、虫は消さない
      if (g.player?.mesh) g.player.mesh.visible = true;
      g.worldManager.updateLOD(2, new THREE.Vector3(...v.look), null, 4, 0.033);
    }
    this._caster(c, s, t, now);
    if (s.film) s.film(t, g);
    else g.renderer.render(g.scene, g.camera);
    return true;
  }

  /** 全画面の速報のキャスター。studio のカットは画面いっぱい、現場のカットは右下 */
  _caster(c, s, t, now) {
    const show = c.style === 'news' && !s.film;
    const el = this.ui.caster;
    el.classList.toggle('hidden', !show);
    if (!show) return;
    el.classList.toggle('full', Boolean(s.studio));
    if (now - (this.casterAt || 0) < 66) return;
    this.casterAt = now;
    const studio = this.game.v9.director.news.ensureStudio();
    studio.draw(t + c.shot * 3, 'anchor', 's', this.speaking);
    el.getContext('2d').drawImage(studio.renderer.domElement, 0, 0, el.width, el.height);
  }

  _say(id, narrate) {
    const news = this.game.v9.director.news;
    const audio = news.audio;
    audio.pause();
    this.speaking = false;
    const token = (this.voiceToken = (this.voiceToken || 0) + 1);
    if (this.game.soundManager?.isMuted) return;
    // 語りは、文ごとに用意した音声を順に鳴らす
    if (!id && narrate) return this._narrate(narrate, token);
    if (!id) return;
    this.speaking = true;
    const done = () => token === this.voiceToken && (this.speaking = false);
    audio.onended = done;
    audio.onerror = done;
    audio.volume = 1;
    audioObjectUrl('full', id).then((url) => {
      if (token !== this.voiceToken) return;
      audio.src = url;
      return audio.play();
    }).catch(done);
  }

  _narrate(text, token) {
    const audio = this.game.v9.director.news.audio;
    const queue = sentences(text).map(clipId);
    const next = () => {
      if (token !== this.voiceToken) return;
      const part = queue.shift();
      if (!part) {
        this.speaking = false;
        return;
      }
      audioObjectUrl('story', part).then((url) => {
        if (token !== this.voiceToken) return undefined;
        audio.src = url;
        return audio.play();
      }).catch(next);
    };
    this.speaking = true;
    audio.onended = next;
    audio.onerror = null;
    audio.volume = 1;
    next();
  }

  /** 注視点を中心にカメラを回し、高さを足す */
  _swung(v, swing) {
    if (!swing) return v;
    const [lx, , lz] = v.look;
    const dx = v.pos[0] - lx;
    const dz = v.pos[2] - lz;
    const cos = Math.cos(swing[0]);
    const sin = Math.sin(swing[0]);
    return { ...v, pos: [lx + dx * cos + dz * sin, v.pos[1] + swing[1], lz - dx * sin + dz * cos] };
  }

  /** 建物や木の陰にならない角度をカットの最初に一度だけ選ぶ(始・中・終の3時点で、左右にも光線を出して採点) */
  _clearAngle(cam) {
    const g = this.game;
    const ray = (this.ray ||= new THREE.Raycaster());
    ray.camera = g.camera;
    const views = [0.5, 0.05, 0.95].map(cam);
    // 地形や建物だけでなく、虫本体・人・車・部隊もレンズを塞ぐ
    const c0 = new THREE.Vector3(...views[0].look);
    const reach = c0.distanceTo(new THREE.Vector3(...views[0].pos)) * 1.6 + 30;
    const obstacles = [g.worldManager.rootGroup, g.player?.mesh, g.v9?.crisis?.unitRoot];
    for (const e of g.preyManager?.entities || []) if (e.alive && e.mesh && e.position.distanceTo(c0) < reach) obstacles.push(e.mesh);
    // 毎回シーン全体をたどると大きな視点で数十秒固まるので、届く範囲の見えているメッシュだけを先に集める
    const solid = [];
    const sphere = new THREE.Sphere();
    const collect = (o) => {
      if (!o || !o.visible) return;
      // 地形のような巨大な1枚メッシュは1本の光線でも重いので除く(地面へのめり込みは高さで防いでいる)
      if (o.isMesh && o.geometry && (o.geometry.index || o.geometry.attributes.position).count * (o.isInstancedMesh ? o.count : 1) < 60000) {
        if (o.isInstancedMesh) {
          if (!o.boundingSphere) o.computeBoundingSphere();
          sphere.copy(o.boundingSphere);
        } else {
          if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
          sphere.copy(o.geometry.boundingSphere);
        }
        sphere.applyMatrix4(o.matrixWorld);
        if (sphere.center.distanceTo(c0) < sphere.radius + reach) solid.push(o);
      }
      for (const child of o.children) collect(child);
    };
    obstacles.forEach(collect);
    const deadline = performance.now() + 400;
    const blocked = (from, dir, near, far) => {
      ray.set(from, dir);
      ray.near = near;
      ray.far = far;
      return ray.intersectObjects(solid, false).length > 0;
    };
    let best = null;
    let bestScore = Infinity;
    for (const swing of [[0, 0], [1, 0], [-1, 0], [2.1, 0], [-2.1, 0], [3.14, 0], [0, 6], [1.57, 6], [-1.57, 6], [2.1, 8], [-2.1, 8], [0, 18], [3.14, 18], [0, 40]]) {
      let score = 0;
      for (const v of views) {
        const look = new THREE.Vector3(...v.look);
        const pos = new THREE.Vector3(...this._swung(v, swing).pos);
        const len = pos.distanceTo(look);
        const side = new THREE.Vector3(pos.z - look.z, 0, look.x - pos.x).normalize().multiplyScalar(len * 0.16);
        // 左右の光線は画面の端を大きく塞ぐ手前の幹や壁を拾う
        for (const [k, weight] of [[0, 3], [1, 1], [-1, 1]]) {
          const dir = pos.clone().addScaledVector(side, k).sub(look);
          const d = dir.length();
          dir.normalize();
          // 被写体そのものは除くため、注視点の手前の2割(最低2)は判定しない
          const skip = Math.min(d * 0.6, Math.max(2, d * 0.2));
          try {
            // 面は片側しか当たらないので、両向きに飛ばす
            const eye = look.clone().addScaledVector(dir, d);
            if (blocked(look, dir, skip, d + 1) || blocked(eye, dir.clone().negate(), 0, d - skip)) score += weight;
          } catch {
            return null;
          }
        }
        if (score >= bestScore) break;
      }
      if (score < bestScore) {
        best = swing;
        bestScore = score;
      }
      // 遅い端末では、そこまでで一番ましな角度を使う
      if (!score || performance.now() > deadline) break;
    }
    return best;
  }

  _start(clip, now) {
    const g = this.game;
    this.cur = { ...clip, shot: -1, startedAt: now, fov: g.camera.fov, camPos: g.camera.position.clone() };
    this.el.className = `style-${clip.style || 'area'}`;
    this.ui.tag.textContent = clip.tag || '';
    this.ui.ticker.classList.toggle('hidden', !clip.ticker);
    this.ui.ticker.firstChild.textContent = clip.ticker || '';
    document.body.classList.add('v9-cine-playing');
  }

  skip() {
    if (!this.cur) return;
    this.cur.shots.forEach((s, i) => i > this.cur.shot && s.enter?.(this.game));
    this._end();
  }

  _end() {
    const c = this.cur;
    const g = this.game;
    if (!c) return;
    this.cur = null;
    this.voiceToken = (this.voiceToken || 0) + 1;
    this.speaking = false;
    g.v9?.director.news.audio.pause();
    this.el.className = 'hidden';
    this.ui.roll.classList.add('hidden');
    document.body.classList.remove('v9-cine-playing');
    g.camera.fov = c.fov;
    g.camera.updateProjectionMatrix();
    g.camera.position.copy(c.camPos);
    if (g.player) g.worldManager.primeChunksAt(g.player.position.x, g.player.position.z, g.player.worldScale, g.player.stageObj.stage);
    g.lastTime = performance.now();
    c.onEnd?.(g);
  }

  reset() {
    this.queue = [];
    if (this.cur) {
      this.cur.onEnd = null;
      this._end();
    }
  }
}
