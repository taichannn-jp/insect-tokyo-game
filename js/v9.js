// V9 の結線。main.js はこの1つだけを呼ぶ。
import { VoiceFeed } from './v9voice.js';
import { Cinema } from './v9cine.js';
import { Life } from './v9life.js';
import { Crisis } from './v9crisis.js';
import { Ambient } from './v9ambient.js';
import { installV9Caves } from './v9cave.js';
import { Photo } from './v9photo.js';

export class V9 {
  constructor(game) {
    this.game = game;
    this.voice = new VoiceFeed();
    this.cine = new Cinema(game);
    this.life = new Life(this);
    this.crisis = new Crisis(this);
    this.ambient = new Ambient(game);
    this.photo = new Photo(game);
    this.caves = installV9Caves(game.worldManager);
  }

  /** startGame の後(preyManager を作った直後) */
  start() {
    this.voice.reset();
    this.cine.reset();
    this.photo.close();
    this.crisis.reset();
    this.life.reset();
    const pm = this.game.preyManager;
    const before = pm.onPreyEaten;
    pm.onPreyEaten = (ent) => {
      before?.(ent);
      this.crisis.onEaten(ent);
    };
    document.body.classList.add('v9-playing');
  }

  stop() {
    this.cine.reset();
    this.voice.reset();
    this.photo.close();
    this.crisis.reset();
    this.ambient.silence();
    document.body.classList.remove('v9-playing');
  }

  /** ゲームを止める画面を出している間は true */
  frame(now) {
    return this.cine.frame(now) || this.photo.active;
  }

  update(dt) {
    this.life.update(dt);
    this.crisis.update(dt);
    this.voice.update(dt);
    this.ambient.update(dt, this);
    this.caves.update(this.game.player.position);
  }
}
