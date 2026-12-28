// ムービーに出る人と生き物。関節で動く滑らかなポリゴンモデル。
import * as THREE from 'three';

const mats = new Map();
export function mat(color, rough = 0.75, extra) {
  if (extra) return new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra });
  const key = `${color}|${rough}`;
  if (!mats.has(key)) mats.set(key, new THREE.MeshStandardMaterial({ color, roughness: rough }));
  return mats.get(key);
}

export function add(parent, geometry, material, x = 0, y = 0, z = 0, shadow = true) {
  const m = new THREE.Mesh(geometry, typeof material === 'number' ? mat(material) : material);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
export const box = (p, w, h, d, c, x, y, z) => add(p, new THREE.BoxGeometry(w, h, d), c, x, y, z);
export const cyl = (p, rt, rb, h, c, x, y, z, seg = 14) => add(p, new THREE.CylinderGeometry(rt, rb, h, seg), c, x, y, z);
export const ball = (p, r, c, x, y, z, sx = 1, sy = 1, sz = 1) => {
  const m = add(p, new THREE.SphereGeometry(r, 18, 14), c, x, y, z);
  m.scale.set(sx, sy, sz);
  return m;
};
export const cap = (p, r, len, c, x, y, z) => add(p, new THREE.CapsuleGeometry(r, len, 5, 12), c, x, y, z);
export const group = (parent, x = 0, y = 0, z = 0) => {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent?.add(g);
  return g;
};

const SKIN = [0xf1c7a3, 0xe8b48c, 0xf6d3b3, 0xd9a47c];
const SHIRTS = [0x2b6cb0, 0x9f1239, 0x047857, 0x6d28d9, 0xc2410c, 0x475569, 0xd6d3c4, 0x1e3a5f];
const rnd = (seed, n) => {
  const s = Math.sin((seed + 1) * 12.9898 + n * 78.233) * 43758.5453;
  return s - Math.floor(s);
};
const FEMALE = /(陽子|美咲|和子|結衣|恵|春香|千代|葵|文|操)$/;
export const isFemaleName = (name) => FEMALE.test(String(name).split('（')[0]);

/** 身長およそ1.7の人。向きは +z */
export function makeHuman({ seed = 1, female = false, elder = false, child = false, outfit, shirt, hair } = {}) {
  const pick = (list, n) => list[Math.floor(rnd(seed, n) * list.length)];
  const skin = pick(SKIN, 1);
  const top = shirt ?? pick(SHIRTS, 2);
  const kind = outfit || (female ? pick(['tee', 'skirt', 'skirt', 'work'], 3) : pick(['tee', 'suit', 'work', 'tee'], 3));
  const jacket = kind === 'suit' ? pick([0x1f2937, 0x243b55, 0x374151], 4) : kind === 'uniform' ? 0x4d5b32 : top;
  const pants = kind === 'uniform' ? 0x3d4a28 : kind === 'suit' ? jacket : pick([0x2d3748, 0x33415c, 0x6b5b47, 0x1f2937], 5);
  const hairColor = elder ? pick([0xb9bbc0, 0xd8d8da], 6) : pick([0x1c1512, 0x2b1d14, 0x3d2a1c], 6);
  const style = hair || (female ? pick(['bob', 'long', 'bun'], 7) : elder ? pick(['short', 'bald'], 7) : 'short');

  const root = new THREE.Group();
  const hips = group(root, 0, 0.92, 0);
  const spine = group(hips);
  const width = female ? 0.15 : 0.175;
  cap(spine, width, 0.26, jacket, 0, 0.3, 0).scale.z = 0.68;
  ball(hips, width * 0.98, pants, 0, 0.02, 0, 1, 0.75, 0.72);
  if (kind === 'skirt') cyl(hips, width * 0.9, width * 1.55, 0.36, pants, 0, -0.14, 0);
  if (kind === 'suit') {
    box(spine, 0.085, 0.24, 0.02, 0xf8fafc, 0, 0.42, width * 0.66);
    box(spine, 0.035, 0.22, 0.02, pick([0x1d4ed8, 0xb91c1c, 0x92400e], 8), 0, 0.39, width * 0.68);
  }
  if (kind === 'uniform') box(spine, width * 2.05, 0.05, width * 1.45, 0x2a3319, 0, 0.14, 0);
  cyl(spine, 0.05, 0.055, 0.08, skin, 0, 0.6, 0);

  const head = group(spine, 0, 0.73, 0);
  ball(head, 0.13, skin, 0, 0, 0, 0.94, 1.06, 0.98);
  const eyes = [-1, 1].map((s) => ball(head, 0.017, 0x1a1412, s * 0.046, 0.012, 0.117));
  const brows = [-1, 1].map((s) => box(head, 0.05, 0.011, 0.012, hairColor, s * 0.047, 0.05, 0.119));
  ball(head, 0.018, skin, 0, -0.018, 0.128);
  const mouth = box(head, 0.048, 0.012, 0.012, 0x8a3b3b, 0, -0.06, 0.116);
  for (const s of [-1, 1]) ball(head, 0.028, skin, s * 0.122, -0.005, 0, 0.5, 1, 0.8);
  if (style !== 'bald') {
    const top3 = add(head, new THREE.SphereGeometry(0.14, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.46), hairColor, 0, 0.008, -0.006);
    top3.rotation.x = -0.28;
    if (style === 'bob' || style === 'long') {
      const back = cap(head, 0.12, style === 'long' ? 0.2 : 0.05, hairColor, 0, style === 'long' ? -0.1 : -0.03, -0.05);
      back.scale.z = 0.62;
    }
    if (style === 'bun') ball(head, 0.06, hairColor, 0, 0.1, -0.11);
    if (style === 'cap') cyl(head, 0.135, 0.14, 0.06, jacket, 0, 0.1, 0);
  }
  if (elder || rnd(seed, 9) < 0.18) {
    for (const s of [-1, 1]) add(head, new THREE.TorusGeometry(0.032, 0.005, 8, 18), 0x30343c, s * 0.047, 0.012, 0.128);
    box(head, 0.03, 0.005, 0.005, 0x30343c, 0, 0.016, 0.13);
  }

  const arm = (s) => {
    const sh = group(spine, s * (width + 0.055), 0.49, 0);
    sh.rotation.z = s * 0.1;
    ball(sh, 0.062, jacket, 0, -0.01, 0);
    cap(sh, 0.05, 0.22, jacket, 0, -0.13, 0);
    const el = group(sh, 0, -0.27, 0);
    ball(el, 0.049, kind === 'tee' || kind === 'skirt' ? skin : jacket, 0, 0, 0);
    cap(el, 0.042, 0.18, kind === 'tee' || kind === 'skirt' ? skin : jacket, 0, -0.11, 0);
    const hand = ball(el, 0.045, skin, 0, -0.25, 0, 0.85, 1.1, 0.7);
    return { sh, el, hand, s };
  };
  const leg = (s) => {
    const hip = group(hips, s * 0.085, -0.02, 0);
    cap(hip, 0.072, 0.29, pants, 0, -0.21, 0);
    const knee = group(hip, 0, -0.43, 0);
    ball(knee, 0.062, kind === 'skirt' ? skin : pants, 0, 0, 0);
    cap(knee, 0.055, 0.31, kind === 'skirt' ? skin : pants, 0, -0.21, 0);
    box(knee, 0.11, 0.075, 0.22, pick([0x1c1917, 0x44403c, 0x7c2d12], 10), 0, -0.43, 0.045);
    return { hip, knee };
  };
  const h = { root, hips, spine, head, eyes, brows, mouth, armL: arm(-1), armR: arm(1), legL: leg(-1), legR: leg(1), skin, seed };
  if (child) {
    root.scale.setScalar(0.66);
    head.scale.setScalar(1.28);
  }
  h.elder = elder;
  return h;
}

/** 体の形を作る。name: stand walk run sit type talk sittalk wave lookUp cower despair work salute crouch cheer bow read hold ride */
export function pose(h, name, t = 0) {
  const { hips, spine, head, armL, armR, legL, legR, mouth, brows } = h;
  const breath = Math.sin(t * 2.1 + h.seed) * 0.012;
  hips.position.y = 0.92;
  hips.rotation.set(0, 0, 0);
  spine.rotation.set((h.elder ? 0.16 : 0.02) + breath, 0, 0);
  head.rotation.set(h.elder ? -0.1 : 0, Math.sin(t * 0.7 + h.seed) * 0.08, 0);
  for (const a of [armL, armR]) {
    a.sh.rotation.set(Math.sin(t * 1.3 + a.s) * 0.04, 0, a.s * 0.1);
    a.el.rotation.set(-0.12, 0, 0);
  }
  for (const l of [legL, legR]) {
    l.hip.rotation.set(0, 0, 0);
    l.knee.rotation.set(0, 0, 0);
  }
  mouth.scale.set(1, 1, 1);
  brows.forEach((b, i) => (b.rotation.z = 0));
  const sitting = () => {
    hips.position.y = 0.55;
    for (const l of [legL, legR]) {
      l.hip.rotation.x = -1.5;
      l.knee.rotation.x = 1.5;
    }
  };
  if (name === 'walk' || name === 'run') {
    const run = name === 'run';
    const w = t * (run ? 10 : 5.6);
    const amp = run ? 0.85 : 0.45;
    legL.hip.rotation.x = Math.sin(w) * amp;
    legR.hip.rotation.x = -Math.sin(w) * amp;
    legL.knee.rotation.x = Math.max(0, Math.cos(w)) * amp * 1.7;
    legR.knee.rotation.x = Math.max(0, -Math.cos(w)) * amp * 1.7;
    armL.sh.rotation.x = -Math.sin(w) * amp * 0.8;
    armR.sh.rotation.x = Math.sin(w) * amp * 0.8;
    armL.el.rotation.x = armR.el.rotation.x = run ? -1.4 : -0.3;
    hips.position.y = 0.91 + Math.abs(Math.cos(w)) * (run ? 0.06 : 0.025);
    spine.rotation.x += run ? 0.22 : 0.04;
  } else if (name === 'sit') sitting();
  else if (name === 'type') {
    sitting();
    for (const a of [armL, armR]) {
      a.sh.rotation.x = -0.5;
      a.el.rotation.x = -1.1 + Math.sin(t * 13 + a.s * 2) * 0.07;
    }
    spine.rotation.x = 0.12;
  } else if (name === 'talk') {
    armR.sh.rotation.x = -0.4 - Math.max(0, Math.sin(t * 2.2 + h.seed)) * 0.4;
    armR.el.rotation.x = -1.1 - Math.sin(t * 3.1) * 0.2;
    mouth.scale.y = 1 + Math.abs(Math.sin(t * 11)) * 2.2;
  } else if (name === 'sittalk') {
    sitting();
    armR.sh.rotation.x = -0.5 - Math.max(0, Math.sin(t * 2 + h.seed)) * 0.35;
    armR.el.rotation.x = -1.2;
    armL.sh.rotation.x = -0.45;
    armL.el.rotation.x = -0.9;
    head.rotation.z = Math.sin(t * 1.4 + h.seed) * 0.06;
    mouth.scale.y = 1 + Math.max(0, Math.sin(t * 1.3 + h.seed * 2)) * Math.abs(Math.sin(t * 11)) * 2.2;
  } else if (name === 'wave') {
    armR.sh.rotation.z = 2.5;
    armR.el.rotation.z = Math.sin(t * 7) * 0.45;
    mouth.scale.set(1.3, 1.6, 1);
  } else if (name === 'lookUp') {
    head.rotation.set(-0.55, 0, 0);
    spine.rotation.x = -0.1;
    mouth.scale.set(0.8, 2.8, 1);
    brows.forEach((b, i) => (b.rotation.z = (i ? 1 : -1) * 0.3));
  } else if (name === 'cower') {
    head.rotation.set(-0.4, 0, 0);
    spine.rotation.x = -0.24;
    for (const a of [armL, armR]) {
      a.sh.rotation.set(-1.7 + Math.sin(t * 17 + a.s) * 0.05, 0, a.s * 0.35);
      a.el.rotation.x = -1.3;
    }
    legL.hip.rotation.x = -0.35;
    legL.knee.rotation.x = 0.5;
    legR.hip.rotation.x = 0.25;
    mouth.scale.set(1.1, 3.4, 1);
    brows.forEach((b, i) => (b.rotation.z = (i ? 1 : -1) * 0.4));
  } else if (name === 'despair') {
    sitting();
    spine.rotation.x = 0.42 + breath * 3;
    head.rotation.set(0.45, Math.sin(t * 0.9) * 0.05, 0);
    for (const a of [armL, armR]) {
      a.sh.rotation.set(-1.15, 0, -a.s * 0.12);
      a.el.rotation.set(-2.15, 0, -a.s * 0.35);
    }
    brows.forEach((b, i) => (b.rotation.z = (i ? 1 : -1) * 0.35));
  } else if (name === 'work') {
    spine.rotation.x = 0.28 + Math.sin(t * 3) * 0.08;
    armL.sh.rotation.x = -0.75 + Math.sin(t * 4) * 0.2;
    armR.sh.rotation.x = -0.85 - Math.sin(t * 4) * 0.3;
    armL.el.rotation.x = armR.el.rotation.x = -0.8;
    head.rotation.x = 0.25;
  } else if (name === 'salute') {
    armR.sh.rotation.set(-0.2, 0, 1.55);
    armR.el.rotation.set(0, 0, 2.2);
  } else if (name === 'crouch') {
    hips.position.y = 0.5;
    for (const l of [legL, legR]) {
      l.hip.rotation.x = -1.35;
      l.knee.rotation.x = 2.2;
    }
    spine.rotation.x = 0.45 + breath;
    head.rotation.x = 0.2;
    armR.sh.rotation.x = -0.9 - Math.sin(t * 2.6) * 0.2;
    armR.el.rotation.x = -0.45;
    armL.sh.rotation.x = -0.7;
    armL.el.rotation.x = -0.9;
  } else if (name === 'cheer') {
    for (const a of [armL, armR]) {
      a.sh.rotation.set(0, 0, a.s * (2.55 + Math.sin(t * 6 + a.s) * 0.18));
      a.el.rotation.set(-0.25, 0, 0);
    }
    hips.position.y = 0.92 + Math.abs(Math.sin(t * 4)) * 0.07;
    head.rotation.x = -0.22;
    mouth.scale.set(1.3, 2.4, 1);
  } else if (name === 'bow') {
    spine.rotation.x = 0.75 * Math.max(0, Math.sin(Math.min(t * 1.5, Math.PI)));
    head.rotation.x = 0.2;
  } else if (name === 'read') {
    sitting();
    for (const a of [armL, armR]) {
      a.sh.rotation.set(-0.55, 0, -a.s * 0.1);
      a.el.rotation.set(-1.35, 0, -a.s * 0.25);
    }
    spine.rotation.x = 0.1 + breath;
    head.rotation.set(0.35, Math.sin(t * 0.8) * 0.07, 0);
  } else if (name === 'hold') {
    for (const a of [armL, armR]) {
      a.sh.rotation.set(-0.5 + breath, 0, -a.s * 0.05);
      a.el.rotation.set(-1.2, 0, -a.s * 0.3);
    }
    head.rotation.x = 0.18;
    mouth.scale.set(1.2, 1.3, 1);
  } else if (name === 'ride') {
    hips.position.y = 0.86;
    const w = t * 6;
    legL.hip.rotation.x = -0.75 + Math.sin(w) * 0.4;
    legR.hip.rotation.x = -0.75 - Math.sin(w) * 0.4;
    legL.knee.rotation.x = 0.9 + Math.cos(w) * 0.45;
    legR.knee.rotation.x = 0.9 - Math.cos(w) * 0.45;
    for (const a of [armL, armR]) {
      a.sh.rotation.x = -0.95;
      a.el.rotation.x = -0.35;
    }
    spine.rotation.x = 0.35;
    head.rotation.x = -0.2;
  }
}

/* ── 生き物。どれも向きは +z、接地面が y=0 ── */
const shine = (color, rough = 0.28, metal = 0.25) => mat(color, rough, { metalness: metal });

/** 節のある脚: 付け根 → ひざ → 足先 */
function limb(parent, material, a, b, c, r) {
  const seg = (p, q, rr) => {
    const d = q.clone().sub(p);
    const m = add(parent, new THREE.CylinderGeometry(rr * 0.7, rr, d.length(), 8), material);
    m.position.copy(p).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    return m;
  };
  const v = (x) => new THREE.Vector3(...x);
  seg(v(a), v(b), r);
  seg(v(b), v(c), r * 0.75);
  ball(parent, r * 0.8, material, ...b);
}

export function makeKabuto() {
  const root = new THREE.Group();
  const body = group(root, 0, 0.42, 0);
  const shell = shine(0x3a1a0c, 0.2, 0.35);
  for (const s of [-1, 1]) ball(body, 0.42, shell, s * 0.13, 0.05, -0.28, 0.72, 0.62, 1.3);
  ball(body, 0.34, shell, 0, 0.06, 0.28, 1, 0.66, 0.82);
  ball(body, 0.2, 0x21100a, 0, -0.02, 0.56);
  const horn = new THREE.CatmullRomCurve3([[0, 0, 0.62], [0, 0.12, 0.98], [0, 0.4, 1.18], [0, 0.66, 1.16]].map((p) => new THREE.Vector3(...p)));
  add(body, new THREE.TubeGeometry(horn, 24, 0.05, 8), shell);
  for (const s of [-1, 1]) limb(body, shell, [0, 0.66, 1.16], [s * 0.07, 0.74, 1.18], [s * 0.15, 0.78, 1.13], 0.04);
  ball(body, 0.05, shine(0xf2c14e, 0.2, 0.8), 0.15, 0.79, 1.13);
  limb(body, shell, [0, 0.24, 0.4], [0, 0.42, 0.55], [0, 0.46, 0.68], 0.045);
  for (const s of [-1, 1]) ball(body, 0.05, 0x050505, s * 0.17, 0.02, 0.66);
  const legs = group(root);
  for (const s of [-1, 1]) {
    for (const [z, fz] of [[0.28, 0.68], [-0.05, 0], [-0.34, -0.72]]) limb(legs, shell, [s * 0.2, 0.32, z], [s * 0.62, 0.46, (z + fz) / 2], [s * 0.85, 0.02, fz], 0.055);
  }
  return { root, update: (t) => { body.position.y = 0.42 + Math.sin(t * 1.8) * 0.02; body.rotation.x = Math.sin(t * 1.1) * 0.03 - 0.04; } };
}

export function makeCrow() {
  const root = new THREE.Group();
  const body = group(root, 0, 0.75, 0);
  const black = mat(0x2b3142, 0.5, { metalness: 0.2, emissive: 0x0b0f1c });
  ball(body, 0.36, black, 0, 0, 0, 0.85, 0.9, 1.4);
  const neck = group(body, 0, 0.22, 0.34);
  ball(neck, 0.2, black, 0, 0.12, 0.08);
  const beak = add(neck, new THREE.ConeGeometry(0.09, 0.38, 8), shine(0x3b3b40, 0.35, 0.4), 0, 0.1, 0.4);
  beak.rotation.x = Math.PI / 2 + 0.12;
  ball(neck, 0.035, mat(0xff5236, 0.3, { emissive: 0x661000 }), 0.13, 0.17, 0.2);
  limb(neck, mat(0x8a8f98), [-0.18, 0.24, 0.16], [-0.14, 0.17, 0.25], [-0.08, 0.11, 0.24], 0.012);
  const wings = [-1, 1].map((s) => {
    const w = group(body, s * 0.26, 0.08, 0);
    for (let i = 0; i < 6; i++) {
      const f = ball(w, 0.16, black, s * (0.06 + i * 0.045), -0.02 - i * 0.015, -0.08 - i * 0.11, 0.35, 0.16, 1.7 - i * 0.12);
      f.rotation.y = -s * 0.08 * i;
    }
    return w;
  });
  for (let i = -2; i <= 2; i++) ball(body, 0.12, black, i * 0.06, 0.02, -0.66, 0.5, 0.18, 2.1).rotation.y = i * 0.12;
  for (const s of [-1, 1]) {
    limb(root, shine(0x55565c), [s * 0.13, 0.5, 0], [s * 0.14, 0.24, -0.06], [s * 0.15, 0.03, 0.04], 0.035);
    for (const dx of [-0.08, 0, 0.08]) limb(root, shine(0x55565c), [s * 0.15, 0.03, 0.04], [s * 0.15 + dx * 0.5, 0.03, 0.12], [s * 0.15 + dx, 0.01, 0.2], 0.018);
  }
  return {
    root,
    update: (t, fly = 0) => {
      neck.rotation.y = Math.sin(t * 1.9) > 0.3 ? 0.5 : -0.35;
      neck.rotation.x = Math.max(0, Math.sin(t * 2.7)) * 0.25;
      wings.forEach((w, i) => (w.rotation.z = (i ? 1 : -1) * (fly ? Math.sin(t * 11) * 0.9 + 0.3 : 0.05)));
    }
  };
}

export function makeToad() {
  const root = new THREE.Group();
  const body = group(root, 0, 0.38, 0);
  const skin = mat(0x6b6a3a, 0.55);
  ball(body, 0.5, skin, 0, 0, -0.08, 1.05, 0.72, 1.15);
  ball(body, 0.36, skin, 0, 0.08, 0.34, 1.15, 0.68, 0.9);
  const throat = ball(body, 0.24, mat(0xc9b98a, 0.5), 0, -0.1, 0.46, 1.1, 0.7, 0.8);
  for (const s of [-1, 1]) {
    ball(body, 0.13, skin, s * 0.24, 0.34, 0.4);
    ball(body, 0.085, shine(0xd9a21b, 0.2, 0.3), s * 0.25, 0.37, 0.49);
    box(body, 0.1, 0.025, 0.03, 0x0b0b0b, s * 0.255, 0.37, 0.575);
    limb(body, skin, [s * 0.36, -0.08, 0.3], [s * 0.6, -0.18, 0.36], [s * 0.52, -0.36, 0.6], 0.09);
    limb(body, skin, [s * 0.42, -0.02, -0.3], [s * 0.8, 0.02, -0.02], [s * 0.62, -0.36, -0.42], 0.13);
  }
  box(body, 0.6, 0.014, 0.02, 0x2b2410, 0, 0.02, 0.665);
  for (let i = 0; i < 46; i++) {
    const a = i * 2.4;
    const r = 0.1 + ((i * 7) % 11) * 0.035;
    ball(body, 0.028 + (i % 3) * 0.012, i % 4 === 0 ? 0x4e7a2c : 0x55542c, Math.sin(a) * r, 0.34 - r * r * 0.7, -0.15 + Math.cos(a) * r);
  }
  for (const [x, z, c] of [[-0.18, -0.25, 0xfbcfe8], [0.12, -0.34, 0xfef3c7], [0.22, -0.02, 0xfbcfe8]]) {
    limb(body, mat(0x4e7a2c), [x, 0.3, z], [x + 0.02, 0.4, z], [x, 0.5, z], 0.012);
    for (let k = 0; k < 5; k++) ball(body, 0.028, c, x + Math.sin(k * 1.26) * 0.035, 0.5, z + Math.cos(k * 1.26) * 0.035, 1, 0.5, 1);
  }
  return { root, update: (t) => { throat.scale.set(1.1, 0.7 + Math.max(0, Math.sin(t * 2.6)) * 0.35, 0.8 + Math.max(0, Math.sin(t * 2.6)) * 0.25); body.position.y = 0.38 + Math.sin(t * 1.3) * 0.012; } };
}

export function makeSpider() {
  const root = new THREE.Group();
  const body = group(root, 0, 0.55, 0);
  const silver = shine(0xcfd8ea, 0.25, 0.7);
  ball(body, 0.36, silver, 0, 0.08, -0.38, 0.95, 0.85, 1.2);
  ball(body, 0.22, shine(0x9aa6c0, 0.3, 0.6), 0, 0, 0.12, 1, 0.7, 1.1);
  for (const [x, y, r] of [[-0.07, 0.07, 0.042], [0.07, 0.07, 0.042], [-0.15, 0.05, 0.028], [0.15, 0.05, 0.028], [-0.04, 0.13, 0.022], [0.04, 0.13, 0.022]]) ball(body, r, mat(0xa5d8ff, 0.1, { emissive: 0x2563eb, emissiveIntensity: 0.8 }), x, y, 0.33);
  for (const s of [-1, 1]) limb(body, silver, [s * 0.08, -0.06, 0.3], [s * 0.1, -0.14, 0.42], [s * 0.05, -0.26, 0.42], 0.035);
  const legs = [];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const g = group(root);
      const z = 0.22 - i * 0.16;
      const fz = 0.85 - i * 0.56;
      limb(g, silver, [s * 0.16, 0.55, z], [s * 0.68, 1.0, (z + fz) / 2], [s * 1.08, 0.02, fz], 0.045);
      legs.push(g);
    }
  }
  return { root, update: (t) => { body.position.y = 0.55 + Math.sin(t * 1.6) * 0.03; legs.forEach((l, i) => (l.position.y = Math.max(0, Math.sin(t * 2.4 + i * 2.1) - 0.8) * 0.5)); } };
}

function quadruped({ coat, belly, ears, tail, scarf }) {
  const root = new THREE.Group();
  const body = group(root, 0, 0.6, 0);
  const fur = mat(coat, 0.85);
  cap(body, 0.24, 0.55, fur, 0, 0, -0.05).rotation.x = Math.PI / 2;
  ball(body, 0.2, belly, 0, -0.08, 0.2, 0.9, 0.9, 1.2);
  const head = group(body, 0, 0.28, 0.46);
  ball(head, 0.2, fur, 0, 0, 0);
  ball(head, 0.11, belly, 0, -0.06, 0.18, 1, 0.8, 1.5);
  ball(head, 0.035, 0x0c0a09, 0, -0.035, 0.34);
  for (const s of [-1, 1]) {
    ball(head, 0.028, 0x0c0a09, s * 0.085, 0.045, 0.17);
    if (ears === 'point') {
      const e = add(head, new THREE.ConeGeometry(0.09, 0.22, 4), fur, s * 0.12, 0.22, -0.02);
      e.rotation.z = -s * 0.25;
    } else ball(head, 0.09, mat(0x6b3f22, 0.85), s * 0.19, 0.02, -0.03, 0.45, 1.25, 0.85);
  }
  const legs = [];
  for (const [x, z] of [[-0.17, 0.26], [0.17, 0.26], [-0.17, -0.38], [0.17, -0.38]]) {
    const l = group(body, x, -0.08, z);
    cap(l, 0.065, 0.38, fur, 0, -0.24, 0);
    ball(l, 0.075, belly, 0, -0.48, 0.03, 1, 0.6, 1.3);
    legs.push(l);
  }
  const tg = group(body, 0, 0.08, -0.55);
  if (tail === 'bush') {
    ball(tg, 0.19, fur, 0, 0.1, -0.24, 0.85, 0.85, 1.7);
    ball(tg, 0.12, 0xf8fafc, 0, 0.17, -0.52, 0.9, 0.9, 1.3);
    tg.rotation.x = 0.25;
  } else cap(tg, 0.05, 0.3, fur, 0, 0.14, -0.08).rotation.x = -0.6;
  if (scarf) {
    const r = add(body, new THREE.TorusGeometry(0.17, 0.045, 8, 20), scarf, 0, 0.17, 0.38);
    r.rotation.x = 1.1;
    ball(body, 0.055, shine(0xf4c430, 0.2, 0.8), 0, 0.01, 0.55);
  }
  return {
    root,
    update: (t, walk = 0) => {
      legs.forEach((l, i) => (l.rotation.x = walk ? Math.sin(t * 6 + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.5 : 0));
      tg.rotation.y = Math.sin(t * (tail === 'bush' ? 1.4 : 5)) * 0.35;
      head.rotation.y = Math.sin(t * 0.8) * 0.35;
      head.rotation.x = Math.sin(t * 0.55) * 0.1;
    }
  };
}
export const makeDog = () => quadruped({ coat: 0xb07a45, belly: 0xe9d3ae, ears: 'flop', tail: 'thin', scarf: 0xd62828 });
export const makeFox = () => quadruped({ coat: 0xcbd5e1, belly: 0xf8fafc, ears: 'point', tail: 'bush' });

export function makeCrab() {
  const root = new THREE.Group();
  const body = group(root, 0, 0.45, 0);
  const red = shine(0x6d3f8f, 0.35, 0.2);
  ball(body, 0.42, red, 0, 0, 0, 1.25, 0.6, 0.95);
  ball(body, 0.3, shine(0xc2572b, 0.4, 0.15), 0, -0.02, -0.34, 1, 0.75, 0.9);
  for (const s of [-1, 1]) {
    limb(body, red, [s * 0.1, 0.18, 0.3], [s * 0.12, 0.3, 0.38], [s * 0.12, 0.36, 0.4], 0.025);
    ball(body, 0.04, 0x08070a, s * 0.12, 0.38, 0.41);
  }
  const claws = [-1, 1].map((s) => {
    const c = group(body, s * 0.42, -0.02, 0.24);
    limb(c, red, [0, 0, 0], [s * 0.24, 0.12, 0.14], [s * 0.16, 0.02, 0.42], 0.09);
    ball(c, 0.17, red, s * 0.15, 0.04, 0.5, 0.8, 0.85, 1.1);
    const up = ball(c, 0.09, red, s * 0.1, 0.12, 0.7, 0.55, 0.5, 1.6);
    ball(c, 0.08, red, s * 0.1, -0.03, 0.7, 0.55, 0.45, 1.6);
    return { c, up };
  });
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) limb(root, red, [s * 0.38, 0.4, 0.05 - i * 0.2], [s * 0.82, 0.62, -0.05 - i * 0.3], [s * 0.98, 0.02, -0.1 - i * 0.42], 0.055);
  for (let i = 0; i < 9; i++) {
    const c = add(body, new THREE.ConeGeometry(0.04, 0.2 + (i % 3) * 0.08, 6), i % 2 ? 0xff7f6e : 0xffa25c, Math.sin(i * 2.7) * 0.28, 0.3, -0.08 + Math.cos(i * 2.7) * 0.18);
    c.rotation.set(Math.sin(i) * 0.4, 0, Math.cos(i) * 0.4);
  }
  return { root, update: (t) => claws.forEach((c, i) => { c.c.rotation.y = Math.sin(t * 1.7 + i * 2) * 0.18; c.up.position.y = 0.12 + Math.max(0, Math.sin(t * 4 + i)) * 0.06; }) };
}

export const CREATURES = { boss_ueno_kabuto: makeKabuto, boss_akiba_crow: makeCrow, boss_ino_toad: makeToad, boss_ug_spider: makeSpider, boss_asakusa_dog: makeDog, boss_hokkaido_fox: makeFox, boss_okinawa_crab: makeCrab };
