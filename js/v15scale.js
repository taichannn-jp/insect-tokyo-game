// 実寸の地図の縮尺を保つ係。成長段階で世界の倍率を変え、生き物・視界・霧を同じ物差しにそろえる。
import { GEO_TIERS, bodyLengthToWorldScale } from './constants.js';

/** 毎フレーム、描画の前に呼ぶ。倍率が変わったら true */
export function syncScale(game) {
  const world = game.worldManager;
  const p = game.player;
  if (!world.isGeo || !p) return false;
  const k = GEO_TIERS[p.stageObj.stage] ?? 1;
  if (k === world.K) return false;
  const r = world.setK(k);
  p.position.multiplyScalar(r);
  p.velocity.set(0, 0, 0);
  p.floorY = (p.floorY || 0) * r;
  p.flightOffset *= r;
  p.isClimbingWall = p.isClimbingTree = false;
  p.climbWall = null;
  p.climbPitch = 0;
  p.updateGrowth();
  p.syncTransform();
  game.camera.position.multiplyScalar(r);
  rescaleCreatures(game.preyManager, r);
  game.v9?.director._buildStations();
  return true;
}

/** 生き物の大きさと位置を、今の倍率に合わせ直す */
export function rescaleCreatures(pm, r = 1) {
  if (!pm) return;
  for (const e of pm.entities) {
    if (!e.mesh) continue;
    e.worldScale = bodyLengthToWorldScale(e.bodyLength, e.subType);
    e.mesh.scale.setScalar(e.worldScale);
    if (r !== 1 && !e.geoParked) {
      e.position.multiplyScalar(r);
      e.homeX *= r;
      e.homeY *= r;
      e.homeZ *= r;
      e.mesh.position.copy(e.position);
    }
  }
  for (const slot of [...(pm.trailPool || []), ...(pm.remainsPool || [])]) {
    slot.active = false;
    slot.mesh.visible = false;
  }
  pm.worldRemains = [];
}

const AIR = {
  clear: [14, 520], cloudy: [10, 380], rain: [4, 170], fog: [1.2, 60], snow: [4, 160]
};

/** 視界の奥行きと霧を、実寸の距離で決める */
export function syncView(game) {
  const world = game.worldManager;
  if (!world.isGeo) return;
  const K = world.K;
  const cam = game.camera;
  const far = Math.max(2800, 900 * K);
  if (cam.far !== far) {
    cam.far = far;
    cam.updateProjectionMatrix();
  }
  const fog = game.scene.fog;
  if (fog?.isFog && !game.player?.isUnderground) {
    const [near, end] = AIR[game.weatherId] || AIR.clear;
    fog.near = near * K;
    fog.far = end * K;
  }
}
