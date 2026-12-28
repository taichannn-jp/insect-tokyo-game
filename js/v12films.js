// 撮影セットと3Dの役者で作るムービー: 食べられた人・特殊個体・戦車出動・戦車ハイライト・官邸。
import * as THREE from 'three';
import { makeHuman, pose, isFemaleName, CREATURES, mat, box, ball, add, group } from './v12actors.js';
import * as set from './v12sets.js';

const ease = (u) => u * u * (3 - 2 * u);
const lerp = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u);

export class Films {
  constructor(v9) {
    this.v9 = v9;
    this.game = v9.game;
    this.camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.05, 200);
    this.live = new Set();
  }

  /**
   * 1カット。build() が { scene, update(t) } を返す。
   * from/to = [カメラ位置, 注視点, 画角]
   */
  shot({ dur, build, from, to = from, head, cap, voice, narrate, shake = 0 }) {
    let made = null;
    return {
      dur, head, cap, voice, narrate,
      film: (t, g) => {
        if (!made) {
          made = build();
          this.live.add(made.scene);
        }
        made.update?.(t);
        const u = ease(Math.min(1, t / dur));
        const pos = lerp(from[0], to[0], u);
        const look = lerp(from[1], to[1], u);
        const fov = from[2] + (to[2] - from[2]) * u;
        const cam = this.camera;
        cam.aspect = g.camera.aspect;
        // 縦画面は横が切れるので、画角を広げて少し引く
        const tall = Math.min(1, cam.aspect);
        cam.fov = Math.min(72, (Math.atan(Math.tan((fov * Math.PI) / 360) / Math.sqrt(tall)) * 360) / Math.PI);
        cam.updateProjectionMatrix();
        const back = 1 + (1 - tall) * 0.45;
        const jit = shake * Math.sin(t * 47) * Math.max(0, 1 - t / 1.2);
        cam.position.set(look[0] + (pos[0] - look[0]) * back + jit, look[1] + (pos[1] - look[1]) * back + jit * 0.6, look[2] + (pos[2] - look[2]) * back);
        cam.lookAt(...look);
        g.renderer.render(made.scene, cam);
      }
    };
  }

  play({ id, tag, shots, onEnd, ticker }) {
    this.v9.cine.play({
      id, style: 'film', tag, ticker, shots,
      onEnd: () => {
        this.dispose();
        onEnd?.();
      }
    });
  }

  dispose() {
    for (const scene of this.live) {
      scene.traverse((o) => {
        o.geometry?.dispose();
        if (o.material?.map) {
          o.material.map.dispose();
          o.material.dispose();
        }
      });
      scene.background?.dispose?.();
    }
    this.live.clear();
  }

  /** 主人公の虫の複製。体の長さを len にそろえる */
  insect(len) {
    const p = this.game.player;
    const hero = p.mesh.clone(true);
    const fx = p.mesh.children.indexOf(p.effectGroup);
    if (fx >= 0) hero.remove(hero.children[fx]);
    hero.visible = true;
    hero.position.set(0, 0, 0);
    hero.rotation.set(0, 0, 0);
    hero.scale.setScalar(1);
    hero.traverse((o) => {
      if (o.userData?.v9Ring || o.name === 'statusRing') o.visible = false;
      if (o.isMesh) o.castShadow = true;
    });
    const size = new THREE.Box3().setFromObject(hero).getSize(new THREE.Vector3());
    const holder = new THREE.Group();
    hero.scale.setScalar(len / Math.max(0.001, size.z, size.x));
    const low = new THREE.Box3().setFromObject(hero).min.y;
    hero.position.y = -low;
    holder.add(hero);
    return holder;
  }

  /* ── 食べられた人の人生 ── */
  life({ id, persona, chapters, hour = 12, onEnd }) {
    const seed = persona.seed || 1;
    const name = persona.name.split('（')[0];
    const female = isFemaleName(name);
    const elder = persona.age >= 66;
    const job = persona.job || '';
    const who = (o = {}) => makeHuman({ seed, female, elder, ...o });
    const other = (o = {}) => makeHuman({ seed: seed + 31, female: !female, elder, ...o });
    const time = hour < 5 || hour >= 19 ? 'night' : hour < 9 ? 'dawn' : hour < 16 ? 'day' : 'dusk';
    const outdoor = /農|造園|庭師|漁|養殖|石垣|馬|みかん|盆栽|溜池|除雪|配達/.test(job);
    const store = /ラーメン|お好み|たこ焼|料理|板前|屋台|喫茶|パン|商店|そば|番台|蔵|泡盛|笹かま|明太子|女将|職人|美容/.test(job);

    const scenes = {
      child: () => {
        const s = set.park();
        const kid = who({ child: true, elder: false, outfit: 'tee' });
        s.add(kid.root);
        const net = group(kid.armR.el, 0, -0.28, 0);
        box(net, 0.03, 0.03, 0.8, 0x8a5a34, 0, 0, 0.35);
        const hoop = add(net, new THREE.TorusGeometry(0.18, 0.012, 8, 20), 0xf8fafc, 0, 0, 0.92);
        hoop.rotation.x = Math.PI / 2;
        const fly = group(s);
        const wings = [-1, 1].map((d) => ball(fly, 0.09, 0xfbbf24, d * 0.08, 0, 0, 1, 0.08, 0.75));
        return {
          scene: s,
          update: (t) => {
            const x = -2.6 + t * 1.25;
            kid.root.position.set(x, 0, 0.3);
            kid.root.rotation.y = Math.PI / 2;
            pose(kid, 'run', t);
            kid.armR.sh.rotation.x = -2.1 + Math.sin(t * 5) * 0.4;
            fly.position.set(x + 1.3, 1.35 + Math.sin(t * 4) * 0.22, 0.3 + Math.sin(t * 2.3) * 0.3);
            wings.forEach((w, i) => (w.rotation.z = (i ? 1 : -1) * Math.sin(t * 22) * 0.9));
          }
        };
      },
      school: () => {
        const s = set.classroom();
        const kid = who({ child: true, elder: false, outfit: 'tee' });
        kid.root.position.set(-0.6, 0.06, 1.62);
        kid.root.rotation.y = Math.PI;
        s.add(kid.root);
        const mates = [[-2.2, 0.05], [1.0, 0.05], [1.0, -1.45], [2.6, 1.55], [-2.2, -1.45]].map(([x, z], i) => {
          const m = makeHuman({ seed: seed + 100 + i, female: i % 2 === 0, child: true, outfit: 'tee' });
          m.root.position.set(x, 0.06, z + 0.5);
          m.root.rotation.y = Math.PI;
          s.add(m.root);
          return m;
        });
        const teacher = makeHuman({ seed: seed + 9, female: true, outfit: 'suit' });
        teacher.root.position.set(1.3, 0, -3.3);
        s.add(teacher.root);
        return {
          scene: s,
          update: (t) => {
            pose(teacher, 'talk', t);
            mates.forEach((m, i) => pose(m, 'sit', t + i));
            pose(kid, 'sit', t);
            if (t > 0.9) {
              kid.armR.sh.rotation.set(-2.8, 0, 0.15);
              kid.armR.el.rotation.x = -0.1;
            }
          }
        };
      },
      work: () => {
        const s = outdoor ? set.field() : store ? set.shop(job.replace(/の.*|職人|店主|屋$/g, '') || job) : set.office();
        const me = who({ outfit: outdoor || store ? 'work' : 'suit' });
        const mate = other({ outfit: outdoor || store ? 'work' : 'suit' });
        s.add(me.root, mate.root);
        if (outdoor) {
          me.root.position.set(-0.4, 0, 0.6);
          me.root.rotation.y = 0.5;
          mate.root.position.set(1.7, 0, -1.6);
          mate.root.rotation.y = -0.6;
        } else if (store) {
          me.root.position.set(-0.3, 0, -0.75);
          mate.root.position.set(0.1, -0.02, 1.05);
          mate.root.rotation.y = Math.PI;
        } else {
          me.root.position.set(0, 0.02, 0.22);
          me.root.rotation.y = Math.PI;
          mate.root.position.set(1.25, 0, 0.9);
          mate.root.rotation.y = -2.2;
        }
        return {
          scene: s,
          update: (t) => {
            pose(me, outdoor ? 'work' : store ? (t % 3 < 1.8 ? 'work' : 'talk') : 'type', t);
            pose(mate, store ? 'sit' : outdoor ? 'work' : 'talk', t + 1);
            s.children.forEach((o) => o.userData.steam !== undefined && (o.position.y = 1.45 + ((o.userData.steam * 0.14 + t * 0.35) % 1.3)));
          }
        };
      },
      friend: () => {
        const s = set.cafe();
        const me = who();
        const pal = other({ female: persona.friend ? isFemaleName(persona.friend.name) : !female, seed: persona.friend?.seed || seed + 31 });
        me.root.position.set(-0.82, 0.02, 0);
        me.root.rotation.y = Math.PI / 2;
        pal.root.position.set(0.82, 0.02, 0);
        pal.root.rotation.y = -Math.PI / 2;
        s.add(me.root, pal.root);
        return {
          scene: s,
          update: (t) => {
            const mine = t % 4 < 2;
            pose(me, mine ? 'sittalk' : 'sit', t);
            pose(pal, mine ? 'sit' : 'sittalk', t);
            (mine ? pal : me).head.rotation.x = Math.sin(t * 5) * 0.09;
          }
        };
      },
      recent: () => {
        const s = set.street('dusk');
        const me = who();
        s.add(me.root);
        const bag = group(me.armL.el, 0, -0.38, 0);
        box(bag, 0.2, 0.24, 0.12, 0xf5ecd7, 0, 0, 0);
        return {
          scene: s,
          update: (t) => {
            me.root.position.set(-1, 0, -3 + t * 0.85);
            pose(me, 'walk', t);
          }
        };
      },
      last: () => {
        const s = set.street(time);
        const me = who();
        s.add(me.root);
        const bug = this.insect(4.6);
        s.add(bug);
        return {
          scene: s,
          update: (t) => {
            const met = 1.5;
            const z = -0.6 + Math.min(t, met) * 0.5;
            const back = Math.max(0, t - 2.4) * 0.3;
            me.root.position.set(0.1, 0, z - back);
            pose(me, t < met ? 'walk' : t < 2.3 ? 'lookUp' : 'cower', t);
            bug.position.set(0.1, 0, 9 - ease(Math.min(1, Math.max(0, (t - 0.7) / 3))) * 6.4);
            bug.rotation.y = Math.PI;
            bug.position.y = Math.abs(Math.sin(t * 7)) * 0.05 * (t < 3.6 ? 1 : 0);
          }
        };
      },
      end: () => {
        const s = set.street('dawn');
        set.remains(s, 0.1, 0.4);
        return { scene: s };
      }
    };
    const cams = {
      child: [[[0.4, 1.3, 4.6], [-1.4, 0.8, 0], 38], [[2.6, 1.1, 3.4], [1.4, 0.9, 0], 34]],
      school: [[[1.9, 2.0, -1.9], [-0.6, 0.8, 1.3], 40], [[0.3, 1.35, -0.3], [-0.65, 0.9, 1.5], 34]],
      work: outdoor ? [[[2.4, 1.6, 3.6], [0, 0.9, 0], 40], [[0.8, 1.3, 2.8], [-0.3, 1.0, 0.4], 34]] : store ? [[[1.9, 1.9, 2.9], [-0.1, 1.2, -0.3], 42], [[0.5, 1.6, 2.0], [-0.3, 1.3, -0.7], 34]] : [[[-2.6, 1.9, 1.7], [0.1, 1.0, 0], 40], [[-1.3, 1.45, 0.7], [0.05, 1.05, -0.1], 36]],
      friend: [[[0.2, 1.4, 3.3], [0, 0.95, 0], 38], [[-0.5, 1.35, 1.7], [-0.45, 1.15, 0], 34]],
      recent: [[[-0.2, 1.5, 3.2], [-1, 1.0, -1.4], 40], [[-2.3, 1.25, 2.4], [-1, 1.1, 0.4], 34]],
      last: [[[1.9, 1.7, -3.2], [0, 1.2, 1.4], 46], [[0.75, 1.45, -2.9], [0.05, 1.5, 1.6], 40]],
      end: [[[1.4, 1.5, 2.6], [0, 0.1, 0.4], 40], [[0.4, 4.2, 4.8], [0, 0.2, -1.2], 44]]
    };
    const shots = chapters.map((c) => this.shot({
      dur: c.scene === 'last' ? 4.4 : c.scene === 'end' ? 4 : 3.4,
      build: scenes[c.scene] || scenes.recent,
      from: cams[c.scene]?.[0] || cams.recent[0],
      to: cams[c.scene]?.[1] || cams.recent[1],
      head: c.title,
      cap: c.text,
      narrate: c.scene === 'end' ? `${name}さん。享年${persona.age}。` : c.say || c.text,
      shake: c.scene === 'last' ? 0.03 : 0
    }));
    this.play({ id, tag: 'ある人生', shots, onEnd });
  }

  /* ── 特殊個体の生涯 ── */
  special({ id, bossId, chapters, onEnd }) {
    const make = CREATURES[bossId];
    if (!make) return;
    const scene = (kind) => () => {
      const s = set.habitat(bossId, kind === 'end');
      if (kind === 'end') return { scene: s };
      const c = make();
      s.add(c.root);
      if (kind === 'child') c.root.scale.setScalar(0.42);
      const bug = kind === 'last' ? this.insect(3.6) : null;
      if (bug) s.add(bug);
      const flies = bossId === 'boss_akiba_crow';
      const walks = bossId === 'boss_asakusa_dog' || bossId === 'boss_hokkaido_fox';
      return {
        scene: s,
        update: (t) => {
          const moving = kind === 'work';
          c.update(t, moving && (flies || walks) ? 1 : 0);
          c.root.position.set(0, 0, 0);
          c.root.rotation.y = 0;
          if (moving && flies) c.root.position.set(-2.4 + t * 1.3, 1.1 + Math.sin(t * 2.4) * 0.3, -0.4);
          else if (moving) c.root.position.z = -1.4 + t * 0.42;
          if (moving && flies) c.root.rotation.y = Math.PI / 2;
          if (kind === 'recent') c.root.rotation.y = -0.5;
          if (bug) {
            bug.position.set(3.4 - ease(Math.min(1, t / 3)) * 1.6, 0, 3.6 - ease(Math.min(1, t / 3)) * 1.8);
            bug.rotation.y = Math.atan2(-bug.position.x, -bug.position.z);
            c.root.rotation.y = Math.atan2(bug.position.x, bug.position.z) * ease(Math.min(1, t / 1.2));
          }
        }
      };
    };
    const cams = {
      child: [[[0.9, 0.55, 1.6], [0, 0.2, 0], 36], [[-0.6, 0.45, 1.2], [0, 0.22, 0], 32]],
      work: [[[2.8, 1.2, 3.4], [0, 0.7, -0.6], 42], [[1.6, 0.9, 3.0], [0.2, 0.7, 0], 38]],
      friend: [[[3.0, 1.5, 3.2], [0, 0.55, 0], 36], [[-2.4, 1.2, 3.3], [0, 0.6, 0], 33]],
      recent: [[[-2.6, 2.2, 3.6], [0, 0.6, -0.4], 42], [[-1.2, 0.5, 2.8], [0, 0.7, 0], 38]],
      last: [[[-4.2, 2.2, 4.4], [0.9, 0.6, 0.9], 46], [[-3.0, 1.3, 3.4], [0.8, 0.7, 0.8], 42]],
      end: [[[1.8, 1.3, 3.2], [0, 0.4, 0], 42], [[0.4, 3.6, 6], [0, 0.7, -1.4], 46]]
    };
    const shots = chapters.map((c) => this.shot({
      dur: c.scene === 'end' ? 3.8 : 3.6,
      build: scene(c.scene),
      from: cams[c.scene]?.[0] || cams.recent[0],
      to: cams[c.scene]?.[1] || cams.recent[1],
      head: c.title,
      cap: c.text,
      narrate: c.say || c.text,
      shake: c.scene === 'last' ? 0.025 : 0
    }));
    this.play({ id, tag: 'ある生涯', shots, onEnd });
  }

  /* ── 戦車の出動 ── */
  sortie() {
    const rollout = () => {
      const s = set.base();
      const tanks = [-4.2, 0, 4.2].map((x) => set.tank(s, x, -8));
      const troops = Array.from({ length: 8 }, (_, i) => {
        const m = makeHuman({ seed: 300 + i, outfit: 'uniform', hair: 'cap' });
        s.add(m.root);
        return m;
      });
      return {
        scene: s,
        update: (t) => {
          tanks.forEach((k, i) => {
            k.root.position.z = -8 + Math.max(0, t - i * 0.25) * 1.7;
            k.roll(t);
          });
          troops.forEach((m, i) => {
            const side = i % 2 ? 1 : -1;
            m.root.position.set(side * (2.1 + (i % 4) * 0.12), 0, -7 + i * 0.5 + t * 2.2);
            pose(m, 'run', t + i * 0.3);
          });
        }
      };
    };
    const commander = () => {
      const s = set.base();
      const k = set.tank(s, 1.9, -1.6);
      k.root.rotation.y = -0.5;
      const boss = makeHuman({ seed: 501, outfit: 'uniform', hair: 'cap' });
      boss.root.position.set(-0.5, 0, 1.2);
      s.add(boss.root);
      const men = [-1.9, -2.7, -3.5].map((x, i) => {
        const m = makeHuman({ seed: 520 + i, outfit: 'uniform', hair: 'cap' });
        m.root.position.set(x, 0, -0.2);
        m.root.rotation.y = 0.6;
        s.add(m.root);
        return m;
      });
      return {
        scene: s,
        update: (t) => {
          pose(boss, t < 1.8 ? 'talk' : 'salute', t);
          men.forEach((m) => pose(m, t < 2 ? 'stand' : 'salute', t));
          k.turret.rotation.y = Math.sin(t * 0.8) * 0.5;
        }
      };
    };
    const convoy = () => {
      const s = set.street('dusk');
      const tanks = [0, 1, 2].map((i) => set.tank(s, 0, -6 - i * 6.5));
      return {
        scene: s,
        update: (t) => tanks.forEach((k, i) => {
          k.root.position.z = -5 - i * 6.5 + t * 2.6;
          k.roll(t * 1.5);
        })
      };
    };
    this.play({
      id: 'film-sortie', tag: '出動',
      shots: [
        this.shot({ dur: 3.6, build: rollout, from: [[7.5, 2.4, 7], [0, 1.2, -4], 40], to: [[5, 1.2, 5], [0, 1.4, -2], 36], head: '陸上自衛隊、出動', cap: '戦車部隊が、駐屯地を出る。', voice: 'so1' }),
        this.shot({ dur: 3.4, build: commander, from: [[1.2, 1.7, 4.6], [-0.6, 1.2, 0.4], 36], to: [[-0.3, 1.55, 3.3], [-0.6, 1.35, 1.0], 32], head: '第一戦車隊', cap: '「目標は巨大生物。第一戦車隊、前へ」', voice: 'so2' }),
        this.shot({ dur: 3.6, build: convoy, from: [[1.6, 0.6, 5.6], [0, 1.4, -2], 44], to: [[3.0, 3.2, 8], [0, 1.0, -4], 46], head: '市街地へ', cap: '隊列は、虫のいる街へ向かった。', narrate: '隊列は、虫のいる街へ向かった。' })
      ]
    });
  }

  /* ── 戦車ハイライト ── */
  highlight(kind = 'hit') {
    const fire = () => {
      const { scene: s, towers } = set.cityBlock();
      const k = set.tank(s, 0, 3);
      const bug = this.insect(5);
      bug.position.set(0, 0, -11);
      s.add(bug);
      const shell = ball(s, 0.14, mat(0xffd27a, 1, { emissive: 0xff8a1e, emissiveIntensity: 2.5 }), 0, 1.6, 7);
      const target = towers[1];
      const debris = Array.from({ length: 70 }, (_, i) => {
        const d = box(s, 0.25 + (i % 4) * 0.12, 0.2 + (i % 3) * 0.1, 0.25, [0x8b95a5, 0xa89f91, 0x555c68][i % 3], 0, -9, 0);
        d.userData.v = [(Math.sin(i * 7.1) - (target.x > 0 ? 1.2 : -1.2)) * 3.2, 2 + Math.abs(Math.sin(i * 3.3)) * 6, Math.cos(i * 5.7) * 3.6];
        return d;
      });
      const fireball = ball(s, 1, mat(0xffb347, 1, { emissive: 0xff5a1f, emissiveIntensity: 2.2, transparent: true, opacity: 0.9 }), 0, -9, 0);
      const hit = [target.x - Math.sign(target.x) * 1.7, target.h * 0.45, target.z + 1.2];
      return {
        scene: s,
        update: (real) => {
          // 発射の瞬間をゆっくり見せる
          const t = real < 1.2 ? real : real < 3 ? 1.2 + (real - 1.2) * 0.45 : 2.01 + (real - 3);
          const shot = t - 1.0;
          k.turret.rotation.y = Math.atan2(hit[0], hit[2] - 2.65) * ease(Math.min(1, t));
          k.flash.visible = shot > 0 && shot < 0.18;
          k.barrel.position.z = 1.35 - (shot > 0 ? Math.max(0, 0.45 - shot * 0.9) : 0);
          const u = Math.min(1, Math.max(0, shot / 0.6));
          shell.visible = shot > 0 && u < 1;
          shell.position.set(hit[0] * u, 1.6 + (hit[1] - 1.6) * u, 5.4 + (hit[2] - 5.4) * u);
          const boom = shot - 0.6;
          fireball.visible = boom > 0 && boom < 1.1;
          fireball.position.set(...hit);
          fireball.scale.setScalar(0.4 + Math.max(0, boom) * 3.4);
          fireball.material.opacity = Math.max(0, 0.9 - boom * 0.85);
          debris.forEach((d, i) => {
            const v = d.userData.v;
            if (boom <= 0) return d.position.set(0, -9, 0);
            d.position.set(hit[0] + v[0] * boom, Math.max(0.1, hit[1] + v[1] * boom - 5.5 * boom * boom), hit[2] + v[2] * boom);
            d.rotation.set(boom * (i % 5), boom * (i % 7), 0);
          });
          if (boom > 0) {
            target.g.rotation.z = Math.sign(target.x) * -Math.min(0.5, boom * boom * 0.12);
            target.g.position.y = -Math.min(target.h * 0.5, boom * boom * 1.3);
          }
          bug.rotation.y = Math.sin(t * 1.4) * 0.25;
          bug.position.x = Math.sin(t * 0.9) * 1.6;
        }
      };
    };
    const killed = () => {
      const { scene: s } = set.cityBlock();
      const k = set.tank(s, 0.5, -1);
      const bug = this.insect(6.5);
      s.add(bug);
      const smoke = Array.from({ length: 18 }, (_, i) => ball(s, 0.35, mat(0x26221f, 1, { transparent: true, opacity: 0.6 }), 0, -9, 0));
      return {
        scene: s,
        update: (t) => {
          const u = ease(Math.min(1, Math.max(0, (t - 0.6) / 0.9)));
          bug.position.set(-9 + u * 7.2, 0, -1);
          bug.rotation.y = Math.PI / 2;
          const flip = ease(Math.min(1, Math.max(0, (t - 1.35) / 1.1)));
          k.root.position.set(0.5 + flip * 3.2, Math.sin(flip * Math.PI) * 2.2 + flip * 1.9, -1);
          k.root.rotation.z = -flip * Math.PI * 0.92;
          k.flash.visible = t > 0.35 && t < 0.5;
          smoke.forEach((m, i) => {
            const a = (t - 2.2 - i * 0.12) % 2.2;
            m.position.set(3.4 + Math.sin(i * 2) * 0.6 + a * 0.3, t > 2.2 + i * 0.12 ? 0.6 + a * 2.2 : -9, -1 + Math.cos(i * 3) * 0.6);
            m.scale.setScalar(1 + Math.max(0, a) * 1.4);
          });
        }
      };
    };
    const n = (this.highlights = (this.highlights || 0) + 1);
    const shot = kind === 'hit'
      ? this.shot({ dur: 5.6, build: fire, from: [[5.5, 2.0, 8.5], [0, 1.6, 0], 42], to: [[2.6, 4.6, 12], [0, 3.4, -7], 50], head: '戦車ハイライト　主砲、発射', cap: '外れた砲弾は、ビルを直撃した。', voice: 'hl1', shake: 0.05 })
      : this.shot({ dur: 5, build: killed, from: [[4.5, 1.2, 7], [-1, 1.2, -1], 44], to: [[7, 3.4, 8], [1.6, 1.4, -1], 42], head: '戦車ハイライト　撃破', cap: '重さ四十トンの車体が、宙を舞った。', voice: 'hl2', shake: 0.04 });
    this.play({ id: `film-hl-${kind}-${n}`, tag: 'ハイライト', shots: [shot] });
  }

  /* ── その頃、官邸では ── */
  screenShot() {
    // 官邸のモニターに映す中継の画: 通りに立つ主人公の虫
    const g = this.game;
    const scene = set.street('day');
    const bug = this.insect(6);
    bug.position.set(0, 0, -7);
    bug.rotation.y = 0.7;
    scene.add(bug);
    this.live.add(scene);
    const cam = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 200);
    cam.position.set(2.4, 5.2, 4.2);
    cam.lookAt(0, 0.8, -7);
    g.renderer.render(scene, cam);
    const cv = document.createElement('canvas');
    cv.width = 640;
    cv.height = 360;
    const c = cv.getContext('2d');
    const src = g.renderer.domElement;
    const sw = Math.min(src.width, (src.height * 16) / 9);
    c.drawImage(src, (src.width - sw) / 2, (src.height - (sw * 9) / 16) / 2, sw, (sw * 9) / 16, 0, 0, 640, 360);
    c.fillStyle = '#b91c1c';
    c.fillRect(0, 300, 640, 60);
    c.fillStyle = '#fff';
    c.font = '700 30px "Hiragino Sans", sans-serif';
    c.fillText('緊急中継　巨大昆虫', 20, 342);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  kantei(stageNo) {
    let screen = null;
    const room = (act) => () => {
      const s = set.kantei((screen ||= this.screenShot()));
      const pm = makeHuman({ seed: 901, outfit: 'suit', shirt: 0x1f2937, hair: 'short' });
      pm.root.position.set(0, 0.02, -0.88);
      const chief = makeHuman({ seed: 902, female: true, outfit: 'suit' });
      chief.root.position.set(-1.9, 0, -0.5);
      chief.root.rotation.y = 1.2;
      const general = makeHuman({ seed: 903, outfit: 'uniform', hair: 'cap' });
      general.root.position.set(1.9, 0, -0.5);
      general.root.rotation.y = -1.2;
      s.add(pm.root, chief.root, general.root);
      return {
        scene: s,
        update: (t) => {
          pose(chief, act === 'chief' ? 'talk' : 'stand', t);
          pose(general, act === 'general' ? 'talk' : 'stand', t);
          if (act === 'despair') pose(pm, 'despair', t);
          else if (act === 'decide') {
            // うつむいた姿勢から、顔を上げる
            pose(pm, t < 1.1 ? 'despair' : 'sittalk', t);
            if (t >= 1.1) pm.head.rotation.set(-0.08, 0, 0);
          } else {
            pose(pm, act === 'pm' ? 'sittalk' : 'sit', t);
          }
        }
      };
    };
    const wide = [[[2.6, 2.0, 3.4], [0, 1.1, -1], 40], [[1.6, 1.8, 2.9], [0, 1.2, -1.1], 38]];
    const face = [[[0.55, 1.35, 1.5], [0, 1.12, -0.8], 34], [[0.2, 1.22, 0.85], [0, 1.1, -0.8], 30]];
    const left = [[[0.3, 1.6, 1.6], [-1.6, 1.35, -0.6], 34], [[-0.1, 1.55, 1.2], [-1.75, 1.4, -0.55], 30]];
    const right = [[[-0.3, 1.6, 1.6], [1.6, 1.35, -0.6], 34], [[0.1, 1.55, 1.2], [1.75, 1.4, -0.55], 30]];
    const s = (build, cam, cap, voice, head = 'その頃、官邸では') => this.shot({ dur: 2.6, build, from: cam[0], to: cam[1], head, cap, voice });
    const shots = stageNo < 4
      ? [
          s(room('chief'), wide, '官房長官「総理、被害者が出ています。警察では止められません」', 'k1a'),
          s(room('general'), right, '統合幕僚長「自衛隊の出動には、総理の要請が必要です」', 'k1b'),
          s(room('despair'), face, '総理「虫一匹に、軍を出すのか。前例がない」', 'k1c'),
          s(room('decide'), face, '総理「……出動を、要請します」', 'k1d')
        ]
      : [
          s(room('chief'), left, '官房長官「街が壊されています。今、撃たなければ」', 'k2a'),
          s(room('general'), right, '統合幕僚長「市街地で撃てば、建物にも人にも当たります」', 'k2b'),
          s(room('despair'), face, '総理「どちらを選んでも、国民が傷つくのか」', 'k2c'),
          s(room('despair'), wide, '総理「あの中には、まだ人がいるんだぞ」', 'k2d'),
          s(room('decide'), face, '総理「……責任は、私が取る。攻撃を許可する」', 'k2e')
        ];
    this.play({ id: `film-kantei-${stageNo}`, tag: 'その頃、官邸では', shots });
  }
}
