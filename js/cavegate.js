// V10: 地下の入口は1か所。地面を切り抜いた穴、階段、手すり、照明を作る。
// 当たり判定は world.resolveUndergroundMovement、ここは見た目と地面の切り抜き。
import * as THREE from 'three';
import { patchMaterial, applySurface } from './surfaces.js';

export const GATE_ID = 'portal_drain_ueno';
export const STEPS = 24;

/** 材質の、穴の範囲にある画素を捨てる(地面・舗装・地下の天井) */
export function cutHole(mat, p) {
  if (!mat || mat.userData.v10cut) return;
  mat.userData.v10cut = true;
  const box = new THREE.Vector4(p.minX, p.maxX, p.surfaceEnd, p.ugEnd);
  patchMaterial(mat, 'v10cut', (shader) => {
    shader.uniforms.v10Hole = { value: box };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 v10H;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        {
          vec4 v10hw = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            v10hw = instanceMatrix * v10hw;
          #endif
          v10H = (modelMatrix * v10hw).xyz;
        }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 v10H;\nuniform vec4 v10Hole;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if (v10H.x > v10Hole.x && v10H.x < v10Hole.y && v10H.z > v10Hole.z && v10H.z < v10Hole.w && v10H.y > -1.6 && v10H.y < 0.9) discard;`);
  });
}

/** 穴の上にかかる面を持つメッシュを探して切り抜く */
export function cutScene(scene, p, skip) {
  const box = new THREE.Box3();
  const hole = new THREE.Box3(new THREE.Vector3(p.minX, -1.6, p.surfaceEnd), new THREE.Vector3(p.maxX, 0.9, p.ugEnd));
  let n = 0;
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    if (!o.isMesh) return;
    for (let q = o; q; q = q.parent) if (q === skip) return;
    if (o.isInstancedMesh) {
      if (!o.boundingBox) o.computeBoundingBox();
      box.copy(o.boundingBox).applyMatrix4(o.matrixWorld);
    } else box.setFromObject(o);
    // 地面・舗装・天井・草の群れのような広い物だけ。虫や人は切らない
    if (!box.intersectsBox(hole) || box.max.x - box.min.x < 8 || box.max.z - box.min.z < 8) return;
    for (const m of [].concat(o.material)) { cutHole(m, p); n++; }
  });
  return n;
}

export function buildCaveGate(world, p, parent) {
  const g = new THREE.Group();
  g.name = 'v10-cavegate';
  const mat = (color, kind, extra = {}) => {
    const m = new THREE.MeshLambertMaterial({ color, emissive: new THREE.Color(color).multiplyScalar(0.22), ...extra });
    if (kind) applySurface(m, kind);
    return m;
  };
  const stepMat = mat(0xa9a59c, 'concrete');
  const noseMat = mat(0xe0b43a, 'metal');
  const wallMat = mat(0x9fb0b4, 'tile');
  const curbMat = mat(0x8d8a84, 'concrete');
  const railMat = mat(0xc9d2da, 'metal');
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xffe7ae });
  const box = (m, w, h, d, x, y, z, rx = 0) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z);
    mesh.rotation.x = rx;
    g.add(mesh);
    return mesh;
  };

  const w = p.maxX - p.minX;
  const cx = (p.minX + p.maxX) / 2;
  const run = p.ugEnd - p.surfaceEnd;
  const drop = p.surfaceY - p.floorY;
  const tread = run / STEPS;
  const slope = Math.atan2(drop, run);
  const len = Math.hypot(run, drop);
  const at = (z) => p.surfaceY - drop * ((z - p.surfaceEnd) / run);

  // 段。上面の中央が坂の高さに一致するので、足元が沈まない
  for (let i = 0; i < STEPS; i++) {
    const z = p.surfaceEnd + tread * (i + 0.5);
    const top = at(z);
    const h = top - p.floorY + 0.3;
    box(stepMat, w, h, tread, cx, top - h / 2, z);
    box(noseMat, w - 0.5, 0.05, 0.12, cx, top + 0.02, p.surfaceEnd + tread * i + 0.08);
  }
  // 壁(穴の外側 0.3m)。床下から地表まで
  const wallH = drop + 0.3;
  for (const x of [p.minX - 0.15, p.maxX + 0.15]) box(wallMat, 0.3, wallH, run, x, p.surfaceY - wallH / 2, p.surfaceEnd + run / 2);
  // 奥の壁は天井(-1.2)より上だけ。下は地下の部屋へ抜ける
  box(wallMat, w + 0.6, 1.2, 0.3, cx, -0.6, p.ugEnd + 0.15);
  // 縁石と地上の手すり(両脇と奥の3辺。口は -z 側)
  for (const x of [p.minX - 0.15, p.maxX + 0.15]) {
    box(curbMat, 0.34, 0.22, run + 0.3, x, 0.11, p.surfaceEnd + run / 2 + 0.15);
    for (const y of [0.65, 1.15]) box(railMat, 0.1, 0.1, run, x, y, p.surfaceEnd + run / 2);
    for (let i = 0; i <= 8; i++) box(railMat, 0.13, 1.2, 0.13, x, 0.6, p.surfaceEnd + (run * i) / 8);
  }
  box(curbMat, w + 0.64, 0.22, 0.34, cx, 0.11, p.ugEnd + 0.15);
  for (const y of [0.65, 1.15]) box(railMat, w + 0.4, 0.1, 0.1, cx, y, p.ugEnd + 0.15);
  for (let i = 1; i < 6; i++) box(railMat, 0.13, 1.2, 0.13, p.minX + (w * i) / 6, 0.6, p.ugEnd + 0.15);
  // 階段の手すりと支え、壁の照明
  for (const [x, side] of [[p.minX + 0.3, -1], [p.maxX - 0.3, 1]]) {
    box(railMat, 0.11, 0.11, len, x, at(p.surfaceEnd + run / 2) + 1.05, p.surfaceEnd + run / 2, slope);
    for (let i = 1; i < 8; i++) {
      const z = p.surfaceEnd + (run * i) / 8;
      box(railMat, 0.08, 1.05, 0.08, x, at(z) + 0.52, z);
    }
    for (let i = 1; i <= 4; i++) {
      const z = p.surfaceEnd + run * (i / 4.6);
      const y = Math.min(at(z) + 2.3, -0.4);
      box(railMat, 0.12, 0.42, 1.1, x + side * 0.27, y, z);
      box(lampMat, 0.08, 0.24, 0.9, x + side * 0.2, y, z);
    }
  }
  for (const f of [0.3, 0.75]) {
    const z = p.surfaceEnd + run * f;
    const light = new THREE.PointLight(0xffd9a0, 14, 13, 1.6);
    light.position.set(cx, at(z) + 2.2, z);
    g.add(light);
  }
  // 口の手前の敷石
  box(mat(0xb8b2a6, 'tile'), w + 0.6, 0.08, 2.4, cx, 0.02, p.surfaceEnd - 1.2);

  // 看板: 入口は奥の手すりの上、出口は階段下の側壁に小さく(画面のHUDにかぶらない高さ)
  const sign = (title, sub, bg, width, height) => new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map: world.textures.createSignboardTexture(title, sub, bg, '#ffffff', '#e2e8f0') })
  );
  const entry = sign('地下排水路 入口', `体の大きさ ${p.sizeLabel}`, '#14532d', 4.6, 1.15);
  entry.position.set(cx, 1.85, p.ugEnd - 0.02);
  entry.rotation.y = Math.PI;
  g.add(entry);
  const exit = sign('地上出口', '階段を上る', '#422006', 1.8, 0.55);
  const ez = p.ugEnd - 3.4;
  exit.position.set(p.minX + 0.02, at(ez) + 2.0, ez);
  exit.rotation.y = Math.PI / 2;
  g.add(exit);

  parent.add(g);
  return g;
}

