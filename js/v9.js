// V9 の結線。main.js はこの1つだけを呼ぶ。
import { VoiceFeed } from './v9voice.js';
import { Cinema } from './v9cine.js';
import { Life } from './v9life.js';
import { Crisis } from './v9crisis.js';
import { Ambient } from './v9ambient.js';
import { installV9Caves } from './v9cave.js';
import { Photo } from './v9photo.js';
import { cutScene } from './cavegate.js';
import { TextureStream } from './texstream.js';
import { Director } from './v10director.js';
import { War } from './v10war.js';
import { GameAudio } from './v10audio.js';
import { Overseas } from './v10overseas.js';
import { orbit } from './v9cine.js';
import { Desk } from './v12desk.js';
import { Films } from './v12films.js';
import { JapanWorld } from './v12japan.js';

export class V9 {
  constructor(game) {
    this.game = game;
    this.voice = new VoiceFeed();
    this.cine = new Cinema(game);
    this.director = new Director(this);
    this.desk = new Desk(this);
    this.films = new Films(this);
    this.japan = new JapanWorld(this);
    this.war = new War(this);
    this.audio = new GameAudio(this);
    this.overseas = new Overseas(this);
    this.orbit = orbit;
    this.life = new Life(this);
    this.crisis = new Crisis(this);
    this.ambient = new Ambient(game);
    this.photo = new Photo(game);
    this.caves = installV9Caves(game.worldManager);
    this.textures = new TextureStream(game);
    game.v10Movers = () => (game.worldManager.traffic?.net.vehicles || []).map((v) => v.mesh).filter(Boolean);
  }

  /** startGame の後(preyManager を作った直後) */
  start() {
    this.voice.reset();
    this.cine.reset();
    this.photo.close();
    this.crisis.reset();
    this.desk.reset();
    this.life.reset();
    const pm = this.game.preyManager;
    const before = pm.onPreyEaten;
    pm.onPreyEaten = (ent) => {
      before?.(ent);
      this.crisis.onEaten(ent);
    };
    this.director.start();
    this.overseas.reset();
    this.war.reset();
    this.audio.start();
    document.body.classList.add('v9-playing');
  }

  stop() {
    this.japan.leave();
    this.japan.openBtn.classList.add('hidden');
    this.cine.reset();
    this.voice.reset();
    this.photo.close();
    this.crisis.reset();
    this.desk.reset();
    this.director.stop();
    this.overseas.reset();
    this.war.reset();
    this.audio.stop();
    this.ambient.silence();
    document.body.classList.remove('v9-playing');
  }

  /** ゲームを止める画面を出している間は true */
  frame(now) {
    this.audio.frame(now);
    return this.japan.frame(now) || this.cine.frame(now) || this.photo.active || Boolean(this.game.savePanel?.active);
  }

  update(dt) {
    this.life.update(dt);
    this.crisis.update(dt);
    this.director.update(dt);
    this.desk.update(dt);
    this.war.update(dt);
    this.overseas.update(dt);
    this.voice.update(dt);
    this.ambient.update(dt, this);
    this.caves.update(this.game.player.position);
    this.cutGround(dt);
    this.textures.update(dt);
    this.keepOutOfHole();
  }

  /** V10: 地下の穴の上の地面を切り抜く。区画は後から増えるので、近くにいる間は時々やり直す */
  cutGround(dt) {
    const world = this.game.worldManager;
    const gate = world.caveGatePortal;
    this.cutWait = (this.cutWait || 0) - dt;
    if (!gate || this.cutWait > 0) return;
    const p = this.game.player.position;
    if (this.cutDone && Math.hypot(p.x - gate.surfaceX, p.z - gate.surfaceZ) > 120) return;
    this.cutWait = 1.5;
    this.cutDone = true;
    cutScene(this.game.scene, gate, world.caveGate);
  }

  /** 地上の人や生き物は、穴の手すりの内側に入らない(近い辺の外へ戻す) */
  keepOutOfHole() {
    const gate = this.game.worldManager.caveGatePortal;
    if (!gate) return;
    const x0 = gate.minX - 0.8, x1 = gate.maxX + 0.8, z0 = gate.surfaceEnd - 0.8, z1 = gate.ugEnd + 0.8;
    for (const e of this.game.preyManager?.entities || []) {
      const q = e.mesh?.position;
      if (!q || e.isUnderground || e.isBeingDragged || q.x <= x0 || q.x >= x1 || q.z <= z0 || q.z >= z1 || q.y > 1.5) continue;
      const gaps = [q.x - x0, x1 - q.x, q.z - z0, z1 - q.z];
      const i = gaps.indexOf(Math.min(...gaps));
      if (i < 2) q.x = i === 0 ? x0 : x1;
      else q.z = i === 2 ? z0 : z1;
      if (e.position && e.position !== q) { e.position.x = q.x; e.position.z = q.z; }
    }
  }
}
