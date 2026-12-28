// 人生の章を、撮影セット・役者・小道具・カメラに組み立てる。
import * as THREE from 'three';
import { makeHuman, makeDog, pose, isFemaleName, add, box, cyl, ball, cap, group, mat } from './v12actors.js';
import * as base from './v12sets.js';
import { makeSet, weather } from './v13sets.js';

const hash = (n) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const SEATED = ['sit', 'type', 'sittalk', 'read', 'despair'];
const MOVING = ['walk', 'run'];
const FOOD = /ラーメン|お好み|たこ焼|屋台|喫茶|料理/;
const OFFICE = /会社|公務|事務|信用金庫|エンジニア|社長|講師|通訳|研究員/;

/* ── 小道具。actor に持たせ、毎フレーム腕の形を上書きする ── */
function handProp(h, name) {
  const g = group(h.armR.el, 0, -0.27, 0.02);
  if (name === 'cup') cyl(g, 0.042, 0.034, 0.1, 0xf8fafc, 0, 0.02, 0.03);
  else if (name === 'flower') {
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * 0.035;
      cyl(g, 0.006, 0.006, 0.22, 0x3f7a35, x * 0.6, 0.08, 0.04);
      ball(g, 0.038, [0xf472b6, 0xfde68a, 0xf8fafc][i % 3], x, 0.2 + (i % 2) * 0.03, 0.04);
    }
  } else if (name === 'bread') cap(g, 0.05, 0.1, 0xd9a05b, 0, 0, 0.05).rotation.z = 1.4;
  else if (name === 'tool') {
    box(g, 0.035, 0.035, 0.28, 0x8a5a34, 0, 0, 0.1);
    box(g, 0.13, 0.07, 0.07, 0x6b7280, 0, 0, 0.25);
  } else if (name === 'phone') box(g, 0.07, 0.15, 0.02, 0x111827, 0, -0.01, 0.02);
  else if (name === 'bag') {
    g.removeFromParent();
    const b = group(h.armL.el, 0, -0.38, 0);
    box(b, 0.2, 0.24, 0.12, 0x7c4a2d, 0, -0.02, 0);
  }
}

function frontProp(h, name) {
  const s = h.spine;
  if (name === 'book' || name === 'letter') {
    const g = group(s, 0, 0.27, 0.36);
    g.rotation.x = -0.75;
    if (name === 'book') {
      for (const d of [-1, 1]) {
        const page = box(g, 0.15, 0.22, 0.012, 0xf8fafc, d * 0.078, 0, 0);
        page.rotation.y = -d * 0.25;
        box(g, 0.16, 0.23, 0.008, 0x1d4ed8, d * 0.08, 0, -0.014).rotation.y = -d * 0.25;
      }
    } else box(g, 0.2, 0.27, 0.006, 0xf8fafc, 0, 0, 0);
  } else if (name === 'camera') {
    const g = group(s, 0, 0.7, 0.24);
    box(g, 0.18, 0.11, 0.08, 0x1f2937, 0, 0, 0);
    cyl(g, 0.04, 0.045, 0.07, 0x111111, 0, 0, 0.07).rotation.x = Math.PI / 2;
  } else if (name === 'guitar') {
    const g = group(s, 0.02, 0.16, 0.23);
    g.rotation.z = -0.35;
    ball(g, 0.17, 0xb7791f, -0.05, -0.02, 0, 1, 1.05, 0.3);
    ball(g, 0.12, 0xb7791f, 0.11, 0.02, 0, 1, 1, 0.34);
    ball(g, 0.045, 0x2b1d14, 0.02, 0, 0.05, 1, 1, 0.2);
    box(g, 0.46, 0.045, 0.025, 0x5b3d26, 0.38, 0.03, 0.02);
  } else if (name === 'baby') {
    const g = group(s, 0, 0.27, 0.25);
    cap(g, 0.085, 0.17, 0xfdf2f8, 0, 0, 0).rotation.z = 1.25;
    ball(g, 0.075, 0xf6d3b3, 0.16, 0.06, 0.02);
  } else if (name === 'box') box(group(s, 0, 0.2, 0.36), 0.42, 0.3, 0.3, 0xb98a55, 0, 0, 0);
  else if (name === 'rod') {
    const g = group(s, 0.04, 0.2, 0.3);
    g.rotation.x = -0.55;
    cyl(g, 0.008, 0.018, 2.3, 0x4b3524, 0, 0, 1.05).rotation.x = Math.PI / 2;
    const line = group(g, 0, 0, 2.2);
    line.rotation.x = 0.55;
    box(line, 0.004, 1.5, 0.004, 0xe5e7eb, 0, -0.75, 0);
  } else if (name === 'umbrella') {
    const g = group(h.root, 0.13, 0, 0.12);
    cyl(g, 0.012, 0.012, 0.95, 0x9aa0a8, 0, 1.6, 0);
    add(g, new THREE.ConeGeometry(0.68, 0.24, 16, 1, true), mat(0x2f4a8a, 0.6, { side: THREE.DoubleSide }), -0.08, 2.13, -0.05);
  }
}

const HAND = ['cup', 'flower', 'bread', 'tool', 'phone', 'bag'];
const FRONT = ['book', 'letter', 'camera', 'guitar', 'baby', 'box', 'rod', 'umbrella'];

/** pose() の後に、小道具を持つ腕の形を重ねる */
function arms(h, name, t, how) {
  const { armL, armR } = h;
  const both = (x, ex, z = 0.05) => {
    for (const a of [armL, armR]) {
      a.sh.rotation.set(x, 0, -a.s * z);
      a.el.rotation.set(ex, 0, -a.s * 0.3);
    }
  };
  if (name === 'camera') both(-1.0, -1.85, 0.0);
  else if (name === 'book' || name === 'letter') both(-0.55, -1.3);
  else if (name === 'box' || name === 'baby' || name === 'rod') both(-0.45, -1.2, -0.02);
  else if (name === 'guitar') {
    armL.sh.rotation.set(-0.35, 0, -0.35);
    armL.el.rotation.set(-1.3, 0, 0);
    armR.sh.rotation.set(-0.3, 0, 0.1);
    armR.el.rotation.set(-1.35 + Math.sin(t * 9) * 0.14, 0, -0.5);
  } else if (name === 'umbrella') {
    armR.sh.rotation.set(-0.55, 0, 0.05);
    armR.el.rotation.set(-1.6, 0, -0.15);
  } else if (name === 'phone') {
    armR.sh.rotation.set(-0.55, 0, 0.2);
    armR.el.rotation.set(-2.45, 0, -0.2);
  } else if ((name === 'cup' || name === 'flower' || name === 'bread') && how !== 'wave' && how !== 'cheer') {
    armR.sh.rotation.x = -0.45 - (name === 'cup' ? Math.max(0, Math.sin(t * 1.3)) * 0.55 : 0.1);
    armR.el.rotation.x = -1.3;
  }
}

function bicycle(parent) {
  const g = group(parent);
  const wheels = [-0.55, 0.55].map((z) => {
    const w = group(g, 0, 0.32, z);
    add(w, new THREE.TorusGeometry(0.3, 0.025, 8, 28), 0x1c1917, 0, 0, 0).rotation.y = Math.PI / 2;
    for (let i = 0; i < 4; i++) box(w, 0.006, 0.56, 0.006, 0x9aa0a8, 0, 0, 0).rotation.x = (i * Math.PI) / 4;
    return w;
  });
  const bar = (a, b) => {
    const p = new THREE.Vector3(...a);
    const d = new THREE.Vector3(...b).sub(p);
    const m = cyl(g, 0.022, 0.022, d.length(), 0x2f6f9f, 0, 0, 0, 8);
    m.position.copy(p).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  };
  bar([0, 0.32, -0.55], [0, 0.34, 0]);
  bar([0, 0.34, 0], [0, 0.76, -0.14]);
  bar([0, 0.34, 0], [0, 0.82, 0.38]);
  bar([0, 0.74, -0.12], [0, 0.82, 0.38]);
  bar([0, 0.32, 0.55], [0, 1.0, 0.36]);
  box(g, 0.1, 0.05, 0.24, 0x1c1917, 0, 0.8, -0.16);
  box(g, 0.46, 0.035, 0.035, 0x1c1917, 0, 1.01, 0.36);
  return { root: g, spin: (t) => wheels.forEach((w) => (w.rotation.x = t * 7)) };
}

/** 人のいないカット。机や道に、その人の持ち物だけが残る */
function remainsOf(s, prop, set, at) {
  const [x, , z] = at;
  const table = () => {
    box(s, 0.95, 0.06, 0.6, 0x8a5a34, x, 0.72, z);
    for (const dx of [-0.4, 0.4]) for (const dz of [-0.23, 0.23]) box(s, 0.06, 0.72, 0.06, 0x6b4426, x + dx, 0.36, z + dz);
  };
  if (prop === 'bike') {
    const b = bicycle(s);
    b.root.position.set(x, 0, z);
    b.root.rotation.y = 1.25;
  } else if (prop === 'flower') {
    for (let i = 0; i < 14; i++) {
      const fx = x - 0.3 + hash(i) * 0.6;
      const fz = z - 0.15 + hash(i + 8) * 0.3;
      cyl(s, 0.008, 0.008, 0.3, 0x3f6b3a, fx, 0.06, fz).rotation.z = 1.3 + hash(i + 2) * 0.35;
      ball(s, 0.05, [0xf8fafc, 0xfca5a5, 0xfde68a, 0xc4b5fd][i % 4], fx - 0.17, 0.09, fz);
    }
  } else if (prop === 'letter' && set === 'shopfront') {
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 340;
    const c = cv.getContext('2d');
    c.fillStyle = '#fdfbf5';
    c.fillRect(0, 0, 256, 340);
    c.fillStyle = '#7f1d1d';
    c.font = '700 62px "Hiragino Mincho ProN", serif';
    c.textAlign = 'center';
    c.fillText('臨時', 128, 110);
    c.fillText('休業', 128, 190);
    c.font = '30px "Hiragino Mincho ProN", serif';
    c.fillStyle = '#44403c';
    c.fillText('店主', 128, 286);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    add(s, new THREE.PlaneGeometry(0.5, 0.66), new THREE.MeshBasicMaterial({ map: tex }), 1.5, 1.35, -1.4, false);
  } else if (prop === '-') {
    // 玄関の靴
    for (const dx of [-0.16, 0.16]) box(s, 0.13, 0.08, 0.28, 0x3b2a22, x + dx, 0.05, z + 0.62);
  } else {
    table();
    if (prop === 'book') {
      box(s, 0.22, 0.02, 0.3, 0xf8fafc, x - 0.12, 0.77, z).rotation.y = 0.12;
      box(s, 0.22, 0.02, 0.3, 0xf8fafc, x + 0.12, 0.77, z).rotation.y = -0.08;
    } else if (prop === 'cup') {
      cyl(s, 0.06, 0.048, 0.12, 0xf8fafc, x, 0.81, z);
      cyl(s, 0.1, 0.1, 0.012, 0xf8fafc, x, 0.755, z);
    } else if (prop === 'phone') {
      box(s, 0.34, 0.1, 0.24, 0x374151, x, 0.8, z);
      ball(s, 0.018, mat(0xff3b30, 0.4, { emissive: 0xff3b30, emissiveIntensity: 2 }), x + 0.11, 0.86, z + 0.06);
    } else if (prop === 'camera') {
      box(s, 0.22, 0.13, 0.1, 0x1f2937, x, 0.82, z);
      cyl(s, 0.05, 0.055, 0.08, 0x111111, x, 0.82, z + 0.08).rotation.x = Math.PI / 2;
      box(s, 0.2, 0.006, 0.15, 0xe0f2fe, x + 0.28, 0.756, z + 0.08).rotation.y = 0.4;
    }
  }
}

/** 相手役。語りに家族の呼び名があれば、それに合わせる */
function partnerLook(c, female, elder, seed) {
  if (c.mate) return { seed: c.mate.seed || seed + 31, female: isFemaleName(c.mate.name), elder };
  const t = c.text;
  if (/祖母/.test(t)) return { seed: seed + 41, female: true, elder: true };
  if (/祖父|老人|親方/.test(t)) return { seed: seed + 43, female: false, elder: true };
  if (/母/.test(t)) return { seed: seed + 45, female: true, elder: false };
  if (/父/.test(t)) return { seed: seed + 47, female: false, elder: false };
  return { seed: seed + 31, female: !female, elder: elder && c.stage === 'now' };
}

/** 章ごとの撮り方。同じ人の中でも変える */
function camera(n, { at, h, r, wide }) {
  const p = (angle, dist, y) => [at[0] + Math.sin(angle) * dist, y, at[2] + Math.cos(angle) * dist];
  const look = (y = h) => [at[0], y, at[2]];
  const side = hash(n + 5) < 0.5 ? -1 : 1;
  const fov = wide ? 42 : 36;
  switch (Math.floor(hash(n) * 6)) {
    case 0: return [[p(side * 0.35, r * 1.35, h + 0.55), look(), fov + 3], [p(side * 0.2, r * 0.82, h + 0.2), look(h + 0.08), fov - 3]];
    case 1: return [[p(side * -0.62, r, h + 0.25), look(), fov], [p(side * 0.42, r, h + 0.3), look(), fov]];
    case 2: return [[p(side * 0.3, r * 1.15, h + 1.7), look(h - 0.2), fov + 2], [p(side * 0.45, r * 0.95, h + 0.15), look(), fov - 2]];
    case 3: return [[p(side * 0.5, r, 0.3), look(h + 0.15), fov + 4], [p(side * 0.25, r * 0.92, h + 0.35), look(), fov]];
    case 4: return [[p(side * -0.15, r * 0.66, h + 0.25), look(h + 0.18), fov - 3], [p(side * 0.25, r * 1.5, h + 0.95), look(h - 0.1), fov + 3]];
    default: return [
      [[at[0] - side * 1.3, h + 0.3, at[2] + r], [at[0] - side * 0.45, h, at[2]], fov],
      [[at[0] + side * 1.3, h + 0.3, at[2] + r], [at[0] + side * 0.45, h, at[2]], fov]
    ];
  }
}

/** 一章ぶんの撮り方を返す: { dur, build, from, to } */
export function episode(c, { persona, job, seed, index }) {
  const [setName, arrange, how, prop, time, sky] = c.spec.split(' ');
  const name = persona.name.split('（')[0];
  const female = isFemaleName(name);
  const child = c.stage === 'child';
  const elder = persona.age >= 66 && c.stage === 'now';
  const n = seed * 3.7 + index * 11.3;
  const dur = Math.min(8, Math.max(3.6, c.text.length * 0.17 + 0.9));
  const moving = MOVING.includes(how);
  const riding = prop === 'bike' && moving;
  const seated = SEATED.includes(how);
  const many = arrange === 'group' || arrange === 'kids';
  const two = arrange === 'pair' || arrange === 'side' || arrange === 'child';
  const outfit = child ? 'tee' : c.job ? (OFFICE.test(job) ? 'suit' : 'work') : c.stage === 'youth' ? 'tee' : undefined;

  // 配置: [x, z, 向き]
  let spots = [[0, 0, (hash(n + 1) - 0.5) * 0.7]];
  if (arrange === 'pair') spots = [[-0.68, 0, 1.2], [0.68, 0, -1.2]];
  else if (arrange === 'side') spots = [[-0.4, 0, 0.12], [0.4, 0, -0.12]];
  else if (arrange === 'child') spots = child ? [[0.3, 0.12, 0], [-0.36, 0, 0.1]] : [[-0.42, 0, 0.75], [0.45, 0.08, -0.85]];
  else if (arrange === 'group') spots = [[0, -0.25, 0], [-0.98, 0.15, 0.75], [0.98, 0.15, -0.75]];
  else if (arrange === 'kids') spots = [[0, 0.15, 0], [-0.75, -0.1, 0.55], [0.75, -0.1, -0.55]];

  const stageSet = () => makeSet(setName, time, setName === 'shop' && !FOOD.test(job) ? '' : job);
  // カメラを決めるには at が要るので、同じ規則で先に求める
  const AT = { park: [0, 0, 1.2], classroom: [0.2, 0, 2.35], office: [0, 0, 1.15], shop: seated || how === 'talk' && arrange === 'group' ? [0, 0, 1.15] : [0, 0, -0.72] };
  const at = AT[setName] || [0, 0, 0];
  const axis = setName === 'street' ? 'z' : 'x';
  const speed = riding ? 1.5 : how === 'run' ? 1.45 : 0.62;
  const travel = Math.min(4.4, speed * dur);
  const start = -travel * (axis === 'x' ? 0.5 : 0.8);

  const build = () => {
    const set = stageSet();
    const s = set.scene;
    const rain = set.indoor ? null : weather(s, sky, at);
    // 夜の屋外は、顔が沈まないように手前から弱い光を当てる
    if (time === 'night') {
      const fill = new THREE.PointLight(0xffe6c8, 5, 9, 1.6);
      fill.position.set(at[0] - 1.2, 2.1, at[2] + 2.2);
      s.add(fill);
    }
    if (arrange === 'empty') {
      remainsOf(s, prop, setName, at);
      return { scene: s, update: (t) => { set.update?.(t); rain?.(t); } };
    }
    const kids = arrange === 'kids';
    const people = spots.map(([x, z, ry], i) => {
      let o;
      if (i === 0) o = { seed, female, elder, child, outfit };
      else if (arrange === 'child') o = child ? { ...partnerLook(c, female, false, seed), outfit: undefined } : { seed: seed + 57, female: /娘|姉|妹/.test(c.text), child: true, outfit: 'tee' };
      else if (kids) o = { seed: seed + 61 + i, female: i % 2 === 0, child: true, outfit: 'tee' };
      else if (i === 1) o = { ...partnerLook(c, female, elder, seed), child, outfit: child ? 'tee' : c.job ? outfit : undefined };
      else o = { seed: seed + 71 + i, female: i % 2 === 0, elder, child, outfit };
      const h = makeHuman(o);
      h.root.position.set(at[0] + x, 0, at[2] + z);
      h.root.rotation.y = moving ? (axis === 'x' ? Math.PI / 2 : 0) : ry;
      s.add(h.root);
      return h;
    });
    const me = people[0];
    if (HAND.includes(prop)) handProp(me, prop);
    if (FRONT.includes(prop)) frontProp(me, prop);
    if (prop === 'net') {
      const g = group(me.armR.el, 0, -0.28, 0);
      box(g, 0.03, 0.03, 0.8, 0x8a5a34, 0, 0, 0.35);
      add(g, new THREE.TorusGeometry(0.18, 0.012, 8, 20), 0xf8fafc, 0, 0, 0.92).rotation.x = Math.PI / 2;
    }
    // 席と机
    if (seated && !set.keepSeat) {
      people.forEach((h) => {
        if (set.seats) return;
        const g = group(s, h.root.position.x, 0, h.root.position.z);
        g.rotation.y = h.root.rotation.y;
        box(g, 0.46, 0.08, 0.42, 0x8a5a34, 0, 0.43, -0.05);
        for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(g, 0.05, 0.43, 0.05, 0x6b4426, dx * 0.19, 0.215, dz * 0.17 - 0.05);
      });
    }
    if (set.seats && seated) {
      people.slice(0, set.seats.length).forEach((h, i) => {
        const [x, z, ry] = set.seats[i];
        h.root.position.set(x, 0, z);
        h.root.rotation.y = ry;
      });
    }
    if (how === 'type' && setName !== 'classroom' && setName !== 'office') {
      box(s, 0.9, 0.05, 0.45, 0x8a5a34, at[0], 0.72, at[2] + 0.6);
      for (const dx of [-0.4, 0.4]) box(s, 0.05, 0.72, 0.4, 0x6b4426, at[0] + dx, 0.36, at[2] + 0.6);
    }
    if (set.bench && how === 'work') {
      box(s, 1.3, 0.08, 0.5, 0xc79a66, at[0], 0.86, at[2] + 0.55);
      for (const dx of [-0.58, 0.58]) box(s, 0.08, 0.86, 0.42, 0x6b4426, at[0] + dx, 0.43, at[2] + 0.55);
    }
    const bike = prop === 'bike' ? bicycle(s) : null;
    if (bike && !riding) {
      bike.root.position.set(at[0] + 0.75, 0, at[2] - 0.1);
      bike.root.rotation.y = 1.35;
    }
    let dog = null;
    if (prop === 'dog') {
      dog = makeDog();
      dog.root.scale.setScalar(0.52);
      s.add(dog.root);
    }
    let toy = null;
    if (prop === 'ball') toy = ball(s, child ? 0.11 : 0.12, 0xf8fafc, at[0], -9, at[2]);

    return {
      scene: s,
      update: (t) => {
        people.forEach((h, i) => {
          let act = how;
          const turn = Math.floor(t / 1.9) % 2 === i % 2;
          if (i > 0 || arrange === 'pair') {
            if (how === 'talk') act = turn ? 'talk' : 'stand';
            else if (how === 'sittalk') act = turn ? 'sittalk' : 'sit';
          }
          if (i > 0) {
            if (how === 'hold' || how === 'despair') act = how === 'hold' ? 'stand' : 'sit';
            else if (how === 'read' || how === 'type') act = 'sit';
          }
          if (arrange === 'child' && !child && i === 1 && how === 'crouch') act = 'stand';
          pose(h, riding && i === 0 ? 'ride' : act, t + i * 0.37);
          if (i === 0) arms(h, prop, t, how);
          if (moving) {
            const d = start + speed * Math.min(t, travel / speed);
            const lane = people.length > 1 ? (i - (people.length - 1) / 2) * 0.62 : 0;
            if (axis === 'x') h.root.position.set(at[0] + d - (arrange === 'kids' ? i * 0.6 : 0), 0, at[2] + lane * 0.7);
            else h.root.position.set(at[0] + lane, 0, at[2] + d);
          }
        });
        if (bike && riding) {
          bike.root.position.copy(me.root.position);
          bike.root.rotation.y = me.root.rotation.y;
          bike.spin(t);
        }
        if (dog) {
          const low = how === 'crouch';
          dog.root.position.set(me.root.position.x + (low ? 0 : moving ? -0.6 : 0.6), 0, me.root.position.z + (low ? 0.62 : 0.15));
          dog.root.rotation.y = low ? Math.PI : moving ? me.root.rotation.y : -0.5;
          dog.update(t, moving ? 1 : 0);
        }
        if (toy) {
          const p = me.root.position;
          if (seated) toy.position.set(p.x + 0.34, 0.12, p.z + 0.3);
          else if (moving) toy.position.set(p.x + 0.75, 0.12 + Math.abs(Math.sin(t * 6)) * 0.22, p.z + 0.1);
          else toy.position.set(p.x + 0.45, 0.15 + Math.abs(Math.sin(t * 3.2)) * 1.3, p.z + 0.35);
          toy.rotation.z = -t * 5;
        }
        set.update?.(t);
        rain?.(t);
      }
    };
  };

  if (arrange === 'empty') {
    const door = prop === 'letter' && setName === 'shopfront';
    const shoes = prop === '-';
    const y = prop === 'bike' ? 0.55 : prop === 'flower' || shoes ? 0.12 : door ? 1.35 : 0.76;
    const [x, z] = door ? [1.5, -1.4] : [at[0], at[2] + (shoes ? 0.62 : 0)];
    const far = prop === 'bike' ? 1.9 : door ? 1.7 : 1;
    return { dur, build, from: [[x + 1.1 * far, y + 1.0, z + 2.3 * far], [x, y, z], 40], to: [[x - 0.35 * far, y + 0.55, z + 1.35 * far], [x, y, z], 36] };
  }

  const low = how === 'crouch' ? 0.62 : seated ? 0.92 : child && !two ? 0.72 : 1.12;
  if (moving) {
    const off = hash(n + 2) < 0.5 ? -1 : 1;
    const end = start + travel;
    const h = child && !two ? 0.75 : 1.05;
    const r = many || two ? 4.5 : 3.6;
    if (axis === 'x') {
      const from = [[at[0] + start + off * 1.6, h + 0.35, at[2] + r], [at[0] + start + 0.2, h, at[2]], 40];
      const to = [[at[0] + end + off * 0.5, h + 0.5, at[2] + r * 0.9], [at[0] + end, h, at[2]], 38];
      return { dur, build, from, to };
    }
    return {
      dur, build,
      from: [[off * 1.9, h + 0.4, at[2] + start + r], [0, h, at[2] + start], 42],
      to: [[off * 0.8, h + 0.6, at[2] + end + r * 0.8], [0, h, at[2] + end], 38]
    };
  }
  const tall = how === 'cheer' || how === 'wave' || prop === 'umbrella' ? 1.18 : 1;
  const [from, to] = camera(n, { at: set_focus(at, setName, seated), h: low, r: (many ? 4.3 : two ? 3.5 : 3.05) * tall, wide: many || two });
  return { dur, build, from, to };
}

// 備え付けの席があるセットで一人だけ座る時は、その席の方を向いて撮る
function set_focus(at, setName, seated) {
  return setName === 'cafe' && seated ? [-0.35, 0, 0] : at;
}

/** 出会いと、その後の場所。する事に合わせて選ぶ */
function meetingPlace(doing, hour, seed) {
  const time = hour < 5 || hour >= 19 ? 'night' : hour < 9 ? 'dawn' : hour < 16 ? 'day' : 'dusk';
  const open = time === 'night' ? ['street', 'festival', 'riverside', 'ground'] : ['street', 'park', 'riverside', 'field', 'ground'];
  const name = /ベンチ/.test(doing) ? 'park' : /仕込|接客|昼食|買い物/.test(doing) ? 'street' : open[Math.floor(hash(seed + 91) * open.length)];
  return { name, time };
}

/** 食べられた人の人生のカットを並べる */
export function lifeShots(films, { persona, chapters, hour = 12 }) {
  const seed = persona.seed || 1;
  const name = persona.name.split('（')[0];
  const job = String(persona.job || '').replace('避難してきた', '');
  const female = isFemaleName(name);
  const elder = persona.age >= 66;
  const place = meetingPlace(persona.doing || '', hour, seed);

  return chapters.map((c, index) => {
    if (c.scene === 'ep') {
      const e = episode(c, { persona, job, seed, index });
      return films.shot({ ...e, head: c.title, cap: c.text, narrate: c.say || c.text });
    }
    const last = c.scene === 'last';
    const build = () => {
      const set = makeSet(place.name, last ? place.time : 'dawn', job);
      const s = set.scene;
      if (!last) {
        base.remains(s, 0.1, 0.4);
        return { scene: s, update: set.update };
      }
      const me = makeHuman({ seed, female, elder });
      me.root.rotation.y = Math.PI;
      s.add(me.root);
      const bug = films.insect(4.6);
      s.add(bug);
      return {
        scene: s,
        update: (t) => {
          const met = 1.5;
          const z = 0.6 - Math.min(t, met) * 0.5;
          me.root.position.set(-0.1, 0, z + Math.max(0, t - 2.4) * 0.3);
          pose(me, t < met ? 'walk' : t < 2.3 ? 'lookUp' : 'cower', t);
          const come = Math.min(1, Math.max(0, (t - 0.7) / 3));
          bug.position.set(-0.1, Math.abs(Math.sin(t * 7)) * 0.05 * (t < 3.6 ? 1 : 0), -9 + come * come * (3 - 2 * come) * 6.4);
          set.update?.(t);
        }
      };
    };
    return films.shot({
      dur: last ? 4.4 : 4,
      build,
      from: last ? [[-1.9, 1.7, 3.2], [0, 1.2, -1.4], 46] : [[1.4, 1.5, 2.6], [0, 0.1, 0.4], 40],
      to: last ? [[-0.75, 1.45, 2.9], [-0.05, 1.5, -1.6], 40] : [[0.4, 4.2, 4.8], [0, 0.2, -1.2], 44],
      head: c.title,
      cap: c.text,
      narrate: last ? c.say || c.text : `${name}さん。享年${persona.age}。`,
      shake: last ? 0.03 : 0
    });
  });
}
