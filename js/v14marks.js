// 本当の場所に建つ象徴。壊すと物語(ニュースと最後の砦)が進む。
import * as THREE from 'three';
import { voxelMesh } from './v8voxel.js';

const RED = 0xe0462f;
const WHITE = 0xf4f2ec;
const STONE = 0x8d8a82;
const ROOF_GREEN = 0x3f7d6b;
const DARK = 0x2b2f36;

/** 四隅の柱が上ですぼまる鉄塔 */
function lattice(steps, height, base, top, colors, t) {
  const out = [];
  const h = height / steps;
  for (let i = 0; i < steps; i++) {
    const half = top + (base - top) * (1 - i / steps) ** 2;
    const color = colors[Math.floor(i / 2) % colors.length];
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) out.push([sx * half, i * h, sz * half, t, h + 1, t, color, t]);
    out.push([0, i * h, half, half * 2, t * 0.6, t * 0.6, color, t * 0.6], [0, i * h, -half, half * 2, t * 0.6, t * 0.6, color, t * 0.6]);
    out.push([half, i * h, 0, t * 0.6, t * 0.6, half * 2, color, t * 0.6], [-half, i * h, 0, t * 0.6, t * 0.6, half * 2, color, t * 0.6]);
  }
  return out;
}

/** 石垣の上に屋根が重なる天守 */
function castle(wall, roof, w, floors) {
  const out = [[0, 0, 0, w * 1.35, 9, w * 1.1, STONE, 3]];
  let y = 9;
  for (let i = 0; i < floors; i++) {
    const k = w * (1 - i * 0.14);
    out.push([0, y, 0, k, 5, k * 0.78, wall, 2], [0, y + 5, 0, k * 1.22, 1.6, k, roof, 1.6]);
    y += 6.6;
  }
  out.push([0, y, 0, w * 0.34, 3, w * 0.26, roof, 1.5], [-w * 0.2, y + 2, 0, 1.4, 2.4, 1.4, 0xd9a928, 0.7], [w * 0.2, y + 2, 0, 1.4, 2.4, 1.4, 0xd9a928, 0.7]);
  return out;
}

export const SITES = [
  { name: '東京タワー', lat: 35.65858, lon: 139.74543, w: 80, d: 80, h: 333, hp: 2400, boxes: () => [...lattice(22, 250, 38, 4, [RED, WHITE], 4), [0, 120, 0, 26, 9, 26, WHITE, 3], [0, 222, 0, 13, 7, 13, WHITE, 2], [0, 250, 0, 4, 83, 4, RED, 2.5]] },
  { name: '東京スカイツリー', lat: 35.71006, lon: 139.8107, w: 68, d: 68, h: 634, hp: 3600, boxes: () => [...lattice(34, 500, 32, 9, [0xcfd8e3], 5), [0, 0, 0, 12, 500, 12, 0xdbe3ee, 6], [0, 340, 0, 40, 18, 40, WHITE, 5], [0, 440, 0, 28, 14, 28, WHITE, 4], [0, 500, 0, 6, 134, 6, 0x9fb0c8, 3]] },
  { name: '札幌時計台', lat: 43.0626, lon: 141.35367, w: 22, d: 12, h: 20, hp: 300, boxes: () => [[0, 0, 0, 22, 8, 12, WHITE, 1], [0, 8, 0, 23, 2, 13, RED, 1], [0, 10, 0, 7, 6, 7, WHITE, 1], [0, 12, 3.6, 3, 3, 0.4, DARK, 0.4], [0, 16, 0, 8, 2, 8, RED, 1], [0, 18, 0, 3, 2, 3, ROOF_GREEN, 1]] },
  { name: '名古屋城', lat: 35.18561, lon: 136.8992, w: 46, d: 36, h: 48, hp: 1200, boxes: () => castle(WHITE, ROOF_GREEN, 34, 5) },
  { name: '大阪城', lat: 34.68728, lon: 135.52594, w: 44, d: 35, h: 44, hp: 1200, boxes: () => castle(WHITE, ROOF_GREEN, 32, 5) },
  { name: '福岡タワー', lat: 33.5932, lon: 130.35147, w: 26, d: 26, h: 234, hp: 1500, boxes: () => [[0, 0, 0, 22, 190, 22, 0x8fc4dd, 5], [0, 190, 0, 26, 16, 26, 0xbfe0ef, 4], [0, 206, 0, 3, 28, 3, RED, 1.5]] },
  { name: '首里城', lat: 26.217, lon: 127.7195, w: 40, d: 26, h: 20, hp: 700, boxes: () => [[0, 0, 0, 40, 4, 26, STONE, 2], [0, 4, 0, 30, 7, 16, RED, 1.5], [0, 11, 0, 36, 2, 22, 0xa63a27, 1.5], [0, 13, 0, 22, 3, 12, RED, 1.5], [0, 16, 0, 28, 2, 16, 0xa63a27, 1.5], [0, 4, 11, 8, 6, 5, RED, 1], [0, 10, 11, 11, 2, 7, 0xa63a27, 1]] }
];

/** 象徴の敷地にある地図側の建物は建てない */
export function clearSites(frame, data) {
  for (const site of SITES) {
    const at = frame.toWorld(site.lat, site.lon);
    const r = Math.max(site.w, site.d) * 0.7;
    data.buildings = data.buildings.filter((b) => {
      const x = b.pts.reduce((a, p) => a + p[0], 0) / b.pts.length;
      const z = b.pts.reduce((a, p) => a + p[1], 0) / b.pts.length;
      return Math.hypot(x - at.x, z - at.z) > r;
    });
  }
}

/** 近くまで来たら建て、遠ざかったら片づける */
export function updateMarks(world, pos) {
  const K = world.K;
  for (const site of SITES) {
    const at = world.frame.toWorld(site.lat, site.lon);
    const d = Math.hypot(at.x - pos.x / K, at.z - pos.z / K);
    let item = world.marks.get(site.name);
    if (!item && d < 1100) {
      const group = new THREE.Group();
      group.position.set(at.x, world.heightM(at.x, at.z), at.z);
      group.add(voxelMesh(`v14mark-${site.name}`, site.boxes(), 1));
      world.geoGroup.add(group);
      item = world.registerDestructibleBuilding(group, at.x * K, at.z * K, site.w * K, site.d * K, site.h * K, site.name, site.hp, { isLandmark: true });
      // 倍率が変わった時のための実寸の控え
      item.m = { poly: item.poly.map(([x, z]) => [x / K, z / K]), x: at.x, z: at.z, minX: at.x - site.w / 2, maxX: at.x + site.w / 2, minZ: at.z - site.d / 2, maxZ: at.z + site.d / 2, width: site.w, depth: site.d, base: group.position.y, roofY: group.position.y + site.h, height: site.h };
      world.extras = world.extras.filter((b) => b !== item);
      world.extras.push(item);
      world.marks.set(site.name, item);
    } else if (item && d > 1500) {
      item.mesh.removeFromParent();
      world.forget([item]);
      world.marks.delete(site.name);
    }
  }
}
