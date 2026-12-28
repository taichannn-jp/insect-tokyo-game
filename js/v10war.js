// V10 追記: 戦車・ヘリを捕食対象にする。敵は機銃とミサイルも撃つ。避ける・迎え撃つ駆け引き。
import * as THREE from 'three';

const KIND = {
  police: { name: '警察車両', stage: 5, len: 4.6, gp: 700 },
  apc: { name: '装甲車両', stage: 5, len: 6, gp: 900 },
  tank: { name: '戦車', stage: 6, len: 9, gp: 1800 },
  heli: { name: '攻撃ヘリ', stage: 6, len: 11, gp: 2200 }
};
const DAMAGE = { gun: 0.008, shell: 0.04, missile: 0.11 };

export class War {
  constructor(v9) {
    this.v9 = v9;
    this.game = v9.game;
    this.root = new THREE.Group();
    this.root.name = 'v10-war';
    this.tracerGeo = new THREE.BoxGeometry(0.18, 0.18, 2.2);
    this.tracerMat = new THREE.MeshBasicMaterial({ color: 0xffe066 });
    this.missileGeo = new THREE.BoxGeometry(0.5, 0.5, 2.4);
    this.missileMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, emissive: 0x331100 });
    this.puffGeo = new THREE.IcosahedronGeometry(0.6, 0);
    this.puffMat = new THREE.MeshBasicMaterial({ color: 0xcbd5e1, transparent: true, opacity: 0.55, depthWrite: false });
    const warn = (this.warn = document.createElement('div'));
    warn.id = 'v10-lock';
    warn.className = 'hidden';
    warn.textContent = 'ミサイル接近';
    document.body.appendChild(warn);
  }

  reset() {
    this.shots = [];
    this.missiles = [];
    this.puffs = [];
    this.losses = 0;
    this.shown = {};
    this.time = 0;
    this.reinforceAt = 40;
    this.root.clear();
    this.game.scene.add(this.root);
    this.warn.classList.add('hidden');
  }

  /** 部隊の車両とヘリを、食べられる相手として登録する */
  _register(u) {
    const pm = this.game.preyManager;
    const k = KIND[u.kind];
    const mesh = u.mesh;
    const parent = mesh.parent;
    const scale = mesh.scale.x;
    const n = mesh.children.length;
    const { x, y, z } = mesh.position;
    const ent = pm.spawnEntity({ category: 'cars', subType: 'car', displayName: k.name, requiredStage: k.stage, bodyLength: k.len, gpValue: k.gp, x, z, activeSchedule: 'all', isAggressivePredator: false, prebuiltMesh: mesh });
    mesh.children.slice(n).forEach((o) => (o.userData.v9Ring = true));
    if (parent) parent.add(mesh);
    mesh.scale.setScalar(scale);
    mesh.position.set(x, y, z);
    ent.worldScale = scale;
    ent.homeY = y;
    ent.v10Kind = u.kind;
    ent.life = { car: true, driven: true, hidden: false, active: true };
    u.ent = ent;
    u.gunCool = 2 + Math.random() * 2;
    u.missileCool = 7 + Math.random() * 6;
  }

  _hurt(kind, from) {
    const p = this.game.player;
    if (p.invincibleTimer > 0 && kind !== 'gun') return false;
    const dir = p.position.clone().sub(from).setY(0).normalize();
    if (kind === 'gun') p.hp -= p.maxHp * DAMAGE.gun;
    else p.takeDamage(p.maxHp * DAMAGE[kind], kind === 'missile' ? dir : null, { canCauseInjury: false });
    // 兵器だけで倒れきることはない。瀕死まで追い込まれる
    p.hp = Math.max(p.maxHp * 0.08, p.hp);
    this.v9.director.trigger('war.hit');
    if (p.hp < p.maxHp * 0.35) this.v9.director.trigger('war.heavy_hit');
    return true;
  }

  buildingAt(q) {
    const w = this.game.worldManager;
    for (const b of w._queryChunkBuckets(w.destructibleBuckets, q.x, q.z, 3)) {
      if (b.state !== 'collapsed' && (b.category || 'building') === 'building' && q.x > b.minX && q.x < b.maxX && q.z > b.minZ && q.z < b.maxZ && q.y < (b.roofY ?? b.height)) return b;
    }
    return null;
  }

  /** 兵器の爆風。主人公の大きさに関係なく建物が壊れる */
  blast(at, radius, damage, label) {
    const g = this.game;
    const hits = g.worldManager.attackBuildingAt(at, radius, damage, 'charge', 'army', g.soundManager, g.juiceManager);
    if (!hits.length) return;
    this._boom(at, 5);
    this.hitCount = (this.hitCount || 0) + 1;
    this.v9.desk._toast(`${label}がビルに着弾`, 2);
    if (!this.shown.hit && this.v9.crisis.units.some((u) => u.kind === 'tank' && !u.dead)) {
      this.shown.hit = true;
      this.v9.films.highlight('hit');
    }
  }

  _boom(at, scale) {
    const g = this.game;
    g.juiceManager?.spawnPredationBurst(at, scale, 16, [0xf97316, 0xfbbf24, 0x57534e]);
    this.v9.audio?.boom(at, scale > 2 ? 1 : 0.5);
  }

  update(dt) {
    const g = this.game;
    const p = g.player;
    const crisis = this.v9.crisis;
    const director = this.v9.director;
    this.time += dt;
    const units = crisis.units;
    for (const u of units) {
      if (!u.ent) this._register(u);
      if (!u.ent.alive && !u.dead) {
        u.dead = true;
        if (u.v) g.worldManager.traffic.removeVehicle(u.v);
        director.retire(u.ent);
        if (u.kind === 'tank' && !this.shown.killed) {
          this.shown.killed = true;
          this.v9.films.highlight('killed');
        }
        if (u.kind === 'tank' || u.kind === 'heli') {
          this.losses++;
          if (this.losses >= 5) director.trigger('war.retreat');
        }
      }
    }
    // 減った部隊は増援で埋まる
    if (crisis.emergency && this.time > this.reinforceAt && units.filter((u) => !u.dead).length < 4 && !crisis.ended) {
      this.reinforceAt = this.time + 45;
      crisis.units = crisis.units.filter((u) => !u.dead || (u.mesh.removeFromParent(), false));
      crisis._deploy(4);
      director.trigger('war.reinforce');
    }
    if (units.length && crisis.level >= 4) director.trigger(`region.army.${director.regionAt(p.position.x, p.position.z)}`);

    const aim = p.position.clone();
    aim.y += p.worldScale * 0.4;
    for (const u of crisis.units) {
      if (u.dead || p.isUnderground) continue;
      const from = u.mesh.position.clone().add(new THREE.Vector3(0, 3, 0));
      const d = from.distanceTo(aim);
      if (d > 160 + p.worldScale * 3) continue;
      if (u.kind === 'heli' || u.kind === 'apc') {
        u.gunCool -= dt;
        if (u.gunCool <= 0) {
          u.gunCool = 3.5 + Math.random() * 2;
          director.trigger('war.shot');
          director.trigger('war.gun');
          this.v9.audio?.gun(from);
          this.v9.audio?.shout('army', from);
          // 撃った瞬間の位置を狙うので、動き続ければ当たりにくい
          for (let i = 0; i < 6; i++) {
            const to = aim.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, (Math.random() - 0.5) * 1.5, (Math.random() - 0.5) * 3));
            const mesh = new THREE.Mesh(this.tracerGeo, this.tracerMat);
            mesh.position.copy(from);
            mesh.lookAt(to);
            this.root.add(mesh);
            this.shots.push({ mesh, from: from.clone(), to, t: -i * 0.18 });
          }
        }
      }
      if ((u.kind === 'heli' || u.kind === 'tank') && crisis.level >= 4) {
        u.missileCool -= dt;
        if (u.missileCool <= 0 && this.missiles.length < 2) {
          u.missileCool = 12 + Math.random() * 6;
          director.trigger('war.missile');
          this.v9.audio?.missile(from);
          const mesh = new THREE.Mesh(this.missileGeo, this.missileMat);
          mesh.position.copy(from);
          this.root.add(mesh);
          // 狙いはぶれる。外れた弾は街に落ちる
          const vel = aim.clone().add(new THREE.Vector3((Math.random() - 0.5) * 26, 0, (Math.random() - 0.5) * 26)).sub(from).normalize();
          vel.y += 0.3;
          vel.normalize();
          this.missiles.push({ mesh, vel, life: 6, speed: 16, puff: 0 });
        }
      }
    }

    for (const s of this.shots) {
      s.t += dt * 2.2;
      s.mesh.visible = s.t >= 0;
      s.mesh.position.lerpVectors(s.from, s.to, THREE.MathUtils.clamp(s.t, 0, 1));
      if (s.t >= 1) {
        s.done = true;
        s.mesh.removeFromParent();
        if (p.position.distanceTo(s.to) < p.worldScale + 1.2) this._hurt('gun', s.from);
      }
    }
    this.shots = this.shots.filter((s) => !s.done);

    let near = false;
    for (const m of this.missiles) {
      m.life -= dt;
      m.speed = Math.min(34, m.speed + dt * 9);
      // 追尾は曲がれる角度に限りがある。引きつけて横へ避けられる
      const want = aim.clone().sub(m.mesh.position);
      const d = want.length();
      want.normalize();
      const turn = Math.min(1, (d < 10 ? 0.5 : 1.7) * dt);
      m.vel.lerp(want, turn).normalize();
      m.mesh.position.addScaledVector(m.vel, Math.min(d, m.speed * dt));
      m.mesh.lookAt(m.mesh.position.clone().add(m.vel));
      m.puff -= dt;
      if (m.puff <= 0) {
        m.puff = 0.06;
        const puff = new THREE.Mesh(this.puffGeo, this.puffMat);
        puff.position.copy(m.mesh.position);
        this.root.add(puff);
        this.puffs.push({ mesh: puff, age: 0 });
      }
      near ||= d < 60;
      const reach = p.worldScale * 0.8 + 1.5;
      const intercepted = p.abilityActiveTimer > 0 && d < p.worldScale * 3 + 8;
      const ground = m.mesh.position.y < g.worldManager.v8.heightAt(m.mesh.position.x, m.mesh.position.z) + 0.2 && m.life < 5;
      // 撃った直後は自分の足元の建物を素通りする
      const wall = m.life < 5.7 && this.buildingAt(m.mesh.position);
      if (intercepted || d < reach || ground || wall || m.life <= 0) {
        m.done = true;
        m.mesh.removeFromParent();
        this._boom(m.mesh.position, 3);
        if (!intercepted) this.blast(m.mesh.position, 7, 170, 'ミサイル');
        if (!intercepted && d < reach + 1) this._hurt('missile', m.mesh.position);
        else director.trigger('war.dodge');
      }
    }
    this.missiles = this.missiles.filter((m) => !m.done);
    this.warn.classList.toggle('hidden', !near);
    for (const s of this.puffs) {
      s.age += dt;
      s.mesh.scale.setScalar(1 + s.age * 2.2);
      if (s.age > 0.9) s.mesh.removeFromParent();
    }
    this.puffs = this.puffs.filter((s) => s.age <= 0.9);
  }
}
