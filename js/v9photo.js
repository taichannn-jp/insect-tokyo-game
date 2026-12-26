// V9 追記6: 写真モード。壁を登っている姿などを、斜め横から1枚の写真にする。
import * as THREE from 'three';

export class Photo {
  constructor(game) {
    this.game = game;
    this.active = false;
    const btn = (this.btn = document.createElement('button'));
    btn.id = 'v9-photo-btn';
    btn.type = 'button';
    btn.setAttribute('aria-label', '写真を撮る');
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.6"/></svg>';
    const view = (this.view = document.createElement('div'));
    view.id = 'v9-photo';
    view.className = 'hidden';
    view.innerHTML = '<img alt="撮った写真"><div><button type="button" data-p="turn">角度を変える</button><a download="insect-photo.jpg">保存</a><button type="button" data-p="close">戻る</button></div>';
    document.body.append(btn, view);
    btn.addEventListener('click', () => this.open());
    view.addEventListener('click', (e) => {
      const a = e.target.closest('[data-p]')?.dataset.p;
      if (a === 'close') this.close();
      if (a === 'turn') {
        this.angle += 0.9;
        this.shoot();
      }
    });
  }

  open() {
    if (!this.game.isPlaying || !this.game.player) return;
    this.active = true;
    this.angle = 0.7;
    this.shoot();
    this.view.classList.remove('hidden');
  }

  shoot() {
    const g = this.game;
    const p = g.player;
    const ws = p.worldScale;
    const cam = g.camera;
    const saved = { pos: cam.position.clone(), quat: cam.quaternion.clone(), fov: cam.fov };
    // 縦画面は横の画角が狭いので、全身が入るまで引く
    const dist = (ws * 2.6 + 1.1) * Math.max(1, 0.8 / cam.aspect);
    const target = p.position.clone();
    const wall = p.isClimbingWall ? p.climbWall : null;
    let base = p.yaw + Math.PI;
    if (wall) {
      // 壁の外向き
      const dx = p.position.x - wall.x;
      const dz = p.position.z - wall.z;
      const onX = Math.abs(dx) - wall.width / 2 > Math.abs(dz) - wall.depth / 2;
      base = Math.atan2(onX ? Math.sign(dx) : 0, onX ? 0 : Math.sign(dz));
    } else target.y += ws * 0.25;
    const a = base + (wall ? Math.sin(this.angle) * 1.15 : this.angle);
    cam.position.set(target.x + Math.sin(a) * dist, target.y + (wall ? -ws * 0.5 : ws * 0.7), target.z + Math.cos(a) * dist);
    cam.position.y = Math.max(cam.position.y, g.worldManager.v8.heightAt(cam.position.x, cam.position.z) + 0.15);
    cam.fov = 42;
    cam.updateProjectionMatrix();
    cam.lookAt(target);
    p.mesh.visible = true;
    // 撮影の間だけカメラ側から補助光を当てる(暗い壁でも脚まで写る)。灯数は変えない
    const lamp = g.worldManager.playerNightLight;
    const lit = lamp && { pos: lamp.position.clone(), power: lamp.intensity };
    const exposure = g.renderer.toneMappingExposure;
    if (lamp) {
      lamp.position.lerpVectors(target, cam.position, 0.7);
      lamp.intensity = 2.2;
    }
    g.renderer.toneMappingExposure = exposure * 1.35;
    g.renderer.render(g.scene, cam);
    const url = g.renderer.domElement.toDataURL('image/jpeg', 0.92);
    if (lamp) {
      lamp.position.copy(lit.pos);
      lamp.intensity = lit.power;
    }
    g.renderer.toneMappingExposure = exposure;
    this.view.querySelector('img').src = url;
    this.view.querySelector('a').href = url;
    cam.position.copy(saved.pos);
    cam.quaternion.copy(saved.quat);
    cam.fov = saved.fov;
    cam.updateProjectionMatrix();
  }

  close() {
    this.active = false;
    this.view.classList.add('hidden');
    this.game.lastTime = performance.now();
  }
}
