// V10 追記2: 主人公の周りの材質から順に素材テクスチャを貼る(GTA3式)。
// 一度に貼る数を絞ってカクつきを防ぐ。細かい層は js/surfaces.js が距離で切る。
import * as THREE from 'three';
import { applySurface, near } from './surfaces.js';

const hsl = { h: 0, s: 0, l: 0 };
const box = new THREE.Box3();
const size = new THREE.Vector3();
const at = new THREE.Vector3();

/** 色と形から素材を決める。null は貼らない(水・光る物・透ける物) */
export function classify(mesh, mat, dim) {
  if (!mat.isMeshStandardMaterial && !mat.isMeshLambertMaterial && !mat.isMeshPhongMaterial && !mat.isMeshToonMaterial) return null;
  if (mat.transparent && mat.opacity < 0.75) return null;
  if (mat.emissiveIntensity > 0.6 && mat.emissive?.getHex() > 0x808080) return null;
  mat.color.getHSL(hsl, THREE.SRGBColorSpace);
  const { h, s, l } = hsl;
  const flat = dim.y < 0.35 * Math.min(dim.x, dim.z) || mesh.geometry.type === 'PlaneGeometry' && dim.y < 0.5;
  const round = /Cylinder|Cone/.test(mesh.geometry.type);
  const green = h > 0.19 && h < 0.45 && s > 0.2;
  const brown = h > 0.03 && h < 0.13 && s > 0.2 && l < 0.55;
  const blue = h > 0.5 && h < 0.68 && s > 0.3;
  if (blue && flat && !mat.map) return null;
  if (mat.map) return green ? 'grass' : flat ? (l < 0.45 ? 'asphalt' : 'concrete') : brown ? 'wood' : 'concrete';
  if (mat.metalness > 0.3) return 'metal';
  if (green) return flat ? 'grass' : 'leaf';
  if (brown) return flat ? 'soil' : round ? 'bark' : 'wood';
  if (flat) return l < 0.4 ? 'asphalt' : 'concrete';
  if (blue) return dim.y > 2 ? 'glass' : 'metal';
  if ((h < 0.04 || h > 0.95) && s > 0.3 && dim.y > 2) return 'brick';
  if (s < 0.2) return mesh.geometry.type === 'DodecahedronGeometry' || mesh.geometry.type === 'IcosahedronGeometry' ? 'rock' : 'concrete';
  return dim.y > 2 ? 'tile' : 'metal';
}

export class TextureStream {
  constructor(game) {
    this.game = game;
    this.queue = [];
    this.wait = 0;
    this.applied = 0;
    this.seen = new WeakSet();
  }

  /** 近くにある未処理の材質を集める */
  scan() {
    const g = this.game;
    const p = g.player.position;
    const radius = near.radius.value * 1.3;
    const movers = new Set();
    for (const e of g.preyManager?.entities || []) if (e.mesh) movers.add(e.mesh);
    for (const m of g.v10Movers?.() || []) movers.add(m);
    const found = [];
    const walk = (o, moving, person) => {
      if (!o.visible || o === g.player.mesh) return;
      if (movers.has(o)) moving = true;
      if (o.userData?.person || o.userData?.isHuman) person = true;
      if (o.isMesh && !o.isSkinnedMesh) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        const fresh = mats.filter((m) => m && !m.userData.v10surface && !this.seen.has(m));
        if (fresh.length) {
          if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
          box.copy(o.geometry.boundingBox);
          if (o.isInstancedMesh) {
            // 群れは範囲全体で距離を測り、形は1個分で決める
            if (!o.boundingBox) o.computeBoundingBox();
            box.copy(o.boundingBox);
          }
          box.applyMatrix4(o.matrixWorld);
          const d = box.distanceToPoint(p);
          if (d < radius) {
            box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld).getSize(size);
            for (const m of fresh) found.push({ d, o, m, dim: size.clone(), moving, person });
          }
        }
      }
      for (const c of o.children) walk(c, moving, person);
    };
    walk(g.scene, false, false);
    found.sort((a, b) => a.d - b.d);
    this.queue = found;
  }

  update(dt, budget = 14) {
    const p = this.game.player;
    near.center.value.copy(p.position);
    near.radius.value = Math.max(36, p.worldScale * 28);
    this.wait -= dt;
    if (this.wait <= 0 && !this.queue.length) {
      this.wait = 1.2;
      this.scan();
    }
    for (let n = 0; n < budget && this.queue.length;) {
      const { o, m, dim, moving, person } = this.queue.shift();
      if (this.seen.has(m)) continue;
      this.seen.add(m);
      let kind = person ? (m.map ? null : 'cloth') : classify(o, m, dim);
      // 高さのある無地の壁は、建物ごとにコンクリ・レンガ・タイルを分けて繰り返し感を減らす
      if (kind === 'concrete' && !m.map && !moving && dim.y > 3) kind = ['concrete', 'brick', 'tile', 'concrete'][m.id % 4];
      if (kind && applySurface(m, kind, { local: moving, strength: person ? 0.5 : m.map ? 0.45 : moving ? 0.6 : 0.9 })) {
        n++;
        this.applied++;
      }
    }
  }
}
