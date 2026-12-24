// js/prey.js
// 獲物・捕食者・生物のプロシージャル3Dモデル生成と、
// 全17地区の超高密度生態系・時間帯生活パターン（昼・夕・夜）・捕食フィードバックジュース管理

import * as THREE from 'three';
import { createInsectModel } from './insects.js';
import {
  bodyLengthToWorldScale,
  computePredationTiming,
  formatBodyLength,
  INSECT_HUNT_STYLES,
  INSECT_SPECIES,
  NAMED_DISTRICT_BOSSES,
  PREY_HUNT_STATES,
  SAFE_START_CONFIG,
  SURVIVAL_CONFIG,
  mealQuality, gpForGrowth, MEAL_GROWTH_STEP,
  digestStep
} from './constants.js';
import { isInDangerZone } from './v7zones.js';

// 将来BlenderのGLTFアセットに差し替えるためのレジストリ
const customPreyAssetRegistry = new Map();

export function registerCustomPreyAsset(typeId, prototypeObject3D) {
  customPreyAssetRegistry.set(typeId, prototypeObject3D);
}

/**
 * 昆虫以外の生き物・乗り物をThree.jsプリミティブでプロシージャル生成
 */
export function createCreaturePrimitiveModel(subType, variantColor = null) {
  const root = new THREE.Group();
  root.userData.assetKey = `prey:${subType}`;

  if (customPreyAssetRegistry.has(subType)) {
    root.add(customPreyAssetRegistry.get(subType).clone(true));
    return root;
  }

  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.2 });

  if (subType === 'mouse') {
    // ネズミ：丸みのある灰色の胴体・大きな丸耳・ピンクの鼻・長い尻尾
    const furMat = new THREE.MeshStandardMaterial({ color: variantColor ?? 0x8d949e, roughness: 0.75 });
    const pinkMat = new THREE.MeshStandardMaterial({ color: 0xff99aa, roughness: 0.6 });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.45, 14, 12), furMat);
    body.scale.set(0.85, 0.78, 1.35);
    body.position.set(0, 0.36, 0);
    body.castShadow = true;
    root.add(body);

    const head = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.55, 12), furMat);
    head.rotation.x = Math.PI * 0.5;
    head.position.set(0, 0.4, 0.65);
    root.add(head);

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), pinkMat);
    nose.position.set(0, 0.4, 0.94);
    root.add(nose);

    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.05, 12), pinkMat);
      ear.rotation.x = Math.PI * 0.4;
      ear.position.set(s * 0.24, 0.64, 0.48);
      root.add(ear);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), eyeMat);
      eye.position.set(s * 0.14, 0.48, 0.7);
      root.add(eye);
    }

    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.045, 1.0, 8), pinkMat);
    tail.rotation.x = -Math.PI * 0.45;
    tail.position.set(0, 0.25, -0.95);
    root.add(tail);
  } else if (subType === 'cat') {
    // 猫：しなやかな胴体・三角耳・ピンと立った尻尾
    const furMat = new THREE.MeshStandardMaterial({ color: variantColor ?? 0xe68a2e, roughness: 0.65 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.75, 8, 12), furMat);
    body.rotation.x = Math.PI * 0.5;
    body.position.set(0, 0.58, 0);
    body.castShadow = true;
    root.add(body);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 12), furMat);
    head.position.set(0, 0.88, 0.58);
    root.add(head);

    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.28, 4), furMat);
      ear.position.set(s * 0.2, 1.18, 0.58);
      root.add(ear);

      const eye = new THREE.Mesh(
        new THREE.SphereGeometry(0.055, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0x66ff44, emissive: 0x114400 })
      );
      eye.position.set(s * 0.14, 0.92, 0.86);
      root.add(eye);
    }

    for (const lx of [-0.2, 0.2]) {
      for (const lz of [-0.35, 0.35]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.065, 0.55, 8), furMat);
        leg.position.set(lx, 0.28, lz);
        root.add(leg);
      }
    }

    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.85, 8), furMat);
    tail.rotation.x = -0.35;
    tail.position.set(0, 0.9, -0.62);
    root.add(tail);
  } else if (subType === 'dog') {
    // 犬：がっしりした胴体・マズル・首輪・垂れ耳
    const furMat = new THREE.MeshStandardMaterial({ color: variantColor ?? 0xa66b38, roughness: 0.7 });
    const collarMat = new THREE.MeshStandardMaterial({ color: 0xd92626, roughness: 0.4 });

    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.38, 0.85, 8, 12), furMat);
    body.rotation.x = Math.PI * 0.5;
    body.position.set(0, 0.68, 0);
    body.castShadow = true;
    root.add(body);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 14, 12), furMat);
    head.position.set(0, 1.05, 0.62);
    root.add(head);

    const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.36, 10), furMat);
    snout.rotation.x = Math.PI * 0.5;
    snout.position.set(0, 0.98, 0.95);
    root.add(snout);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.055, 8, 16), collarMat);
    collar.rotation.x = Math.PI * 0.35;
    collar.position.set(0, 0.9, 0.48);
    root.add(collar);

    for (const lx of [-0.24, 0.24]) {
      for (const lz of [-0.4, 0.4]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.08, 0.65, 8), furMat);
        leg.position.set(lx, 0.32, lz);
        root.add(leg);
      }
    }
  } else if (subType === 'bird') {
    // 鳥（カラス／ハト／ウミネコ）：流線型の体・くちばし・広がった翼
    const featherMat = new THREE.MeshStandardMaterial({ color: variantColor ?? 0x222836, roughness: 0.5 });
    const beakMat = new THREE.MeshStandardMaterial({ color: 0xffbb00, roughness: 0.4 });

    const body = new THREE.Mesh(new THREE.ConeGeometry(0.36, 1.1, 10), featherMat);
    body.rotation.x = Math.PI * 0.5;
    body.position.set(0, 0.85, 0);
    root.add(body);

    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.38, 6), beakMat);
    beak.rotation.x = Math.PI * 0.5;
    beak.position.set(0, 0.88, 0.7);
    root.add(beak);

    for (const s of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.05, 0.42), featherMat);
      wing.position.set(s * 0.65, 0.9, 0.05);
      root.add(wing);
    }
  } else if (subType === 'frog') {
    // カエル（池・水辺）：平たい緑の胴体・大きな目玉・後脚
    const skinMat = new THREE.MeshStandardMaterial({ color: variantColor ?? 0x48bb78, roughness: 0.55 });
    const bellyMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.6 });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 10), skinMat);
    body.scale.set(1.0, 0.65, 1.2);
    body.position.set(0, 0.24, 0);
    root.add(body);

    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), eyeMat);
      eye.position.set(s * 0.2, 0.46, 0.25);
      root.add(eye);
    }
  } else if (subType === 'crab') {
    // カニ（豊洲市場・水産埠頭）：平たい丸い甲羅・左右のハサミ
    const shellMat = new THREE.MeshStandardMaterial({ color: variantColor ?? 0xe53e3e, roughness: 0.45 });
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.45, 0.2, 12), shellMat);
    shell.position.set(0, 0.15, 0);
    root.add(shell);

    for (const s of [-1, 1]) {
      const claw = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.15, 0.4), shellMat);
      claw.position.set(s * 0.55, 0.2, 0.35);
      root.add(claw);
    }
  } else if (subType === 'human') {
    // 人間：頭部・胴体・両腕・両脚
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xffd1b3, roughness: 0.6 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: variantColor ?? 0x2b6cb0, roughness: 0.7 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x2d3748, roughness: 0.8 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x221a15, roughness: 0.8 });

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.72, 0.3), shirtMat);
    torso.position.set(0, 1.05, 0);
    torso.castShadow = true;
    root.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 12), skinMat);
    head.position.set(0, 1.64, 0);
    root.add(head);

    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.23, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), hairMat);
    hair.position.set(0, 1.66, -0.02);
    root.add(hair);

    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.09, 0.7, 8), pantsMat);
      leg.position.set(s * 0.14, 0.35, 0);
      root.add(leg);

      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.62, 8), shirtMat);
      arm.position.set(s * 0.34, 1.02, 0);
      root.add(arm);
      if (s === 1) {
        root.userData.rightArm = arm;
      }
    }
  } else if (subType === 'exterminator') {
    // 害虫駆除特殊班（Stage 6〜7 エスカレーション §6-1）：防護服・ヘルメット・薬剤タンク・散布ガン
    const suitMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
    const visorMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.1, metalness: 0.8, emissive: 0x713f12 });
    const tankMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4, metalness: 0.3 });
    const hoseMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 });

    // 白い防護服胴体
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.76, 0.38), suitMat);
    torso.position.set(0, 1.05, 0);
    torso.castShadow = true;
    root.add(torso);

    // ヘルメット＆フルフェイスバイザー
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 12), suitMat);
    head.position.set(0, 1.65, 0);
    root.add(head);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.12), visorMat);
    visor.position.set(0, 1.66, 0.18);
    root.add(visor);

    // 背中薬剤散布タンク
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.55, 0.22), tankMat);
    tank.position.set(0, 1.08, -0.28);
    root.add(tank);

    // 散布ノズルガン
    const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.72, 8), hoseMat);
    gun.rotation.x = Math.PI * 0.5;
    gun.position.set(0.26, 0.95, 0.45);
    root.add(gun);

    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.7, 8), suitMat);
      leg.position.set(s * 0.16, 0.35, 0);
      root.add(leg);

      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.62, 8), suitMat);
      arm.position.set(s * 0.38, 1.02, 0);
      root.add(arm);
    }
  } else if (subType === 'car') {
    // 乗用車（セダン／パトカー／オープンカー）：ボディ＋キャビン＋4輪タイヤ
    const bodyMat = new THREE.MeshStandardMaterial({
      color: variantColor ?? 0x2563eb,
      roughness: 0.25,
      metalness: 0.5
    });
    const cabinMat = new THREE.MeshStandardMaterial({ color: 0x93c5fd, roughness: 0.15, metalness: 0.7 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.9 });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.42, 2.2), bodyMat);
    chassis.position.set(0, 0.38, 0);
    chassis.castShadow = true;
    root.add(chassis);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.38, 1.15), cabinMat);
    cabin.position.set(0, 0.74, -0.1);
    root.add(cabin);

    const wheelGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.16, 12);
    wheelGeo.rotateZ(Math.PI * 0.5);
    for (const wx of [-0.55, 0.55]) {
      for (const wz of [-0.68, 0.68]) {
        const w = new THREE.Mesh(wheelGeo, wheelMat);
        w.position.set(wx, 0.22, wz);
        root.add(w);
      }
    }
  } else if (subType === 'truck') {
    // 大型トラック・バス・新幹線：運転席キャブ＋コンテナ／車体＋6〜8輪
    const cabMat = new THREE.MeshStandardMaterial({
      color: variantColor ?? 0x059669,
      roughness: 0.3,
      metalness: 0.4
    });
    const cargoMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5, metalness: 0.2 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x171717, roughness: 0.9 });

    const cargo = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.05, 2.1), cargoMat);
    cargo.position.set(0, 0.78, -0.35);
    cargo.castShadow = true;
    root.add(cargo);

    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.85, 0.75), cabMat);
    cab.position.set(0, 0.65, 1.1);
    cab.castShadow = true;
    root.add(cab);

    const wheelGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.2, 12);
    wheelGeo.rotateZ(Math.PI * 0.5);
    for (const wx of [-0.62, 0.62]) {
      for (const wz of [-1.0, -0.2, 1.05]) {
        const w = new THREE.Mesh(wheelGeo, wheelMat);
        w.position.set(wx, 0.26, wz);
        root.add(w);
      }
    }
  }

  return root;
}

/**
 * ワールド内の全獲物・捕食者を管理するクラス
 */
export class PreyManager {
  constructor(scene, worldManager, playerSpeciesId, juiceManager = null, soundManager = null) {
    this.scene = scene;
    this.worldManager = worldManager;
    this.playerSpeciesId = playerSpeciesId;
    this.juiceManager = juiceManager;
    this.soundManager = soundManager;
    this.entities = [];
    this.exterminatorSpawnTimer = 6.0;
    this.hasAlertedExterminators = false;
    // 駆除隊員の新規出動をメイン側（カットイン演出）へ知らせるコールバック
    this.onExterminatorDispatch = null;
    this.onBossEncounter = null;
    this.onBossDefeated = null;
    this.societyManager = null;

    // 開始直後の安全圏・猶予タイマー（スポーン直後の天敵・人間からの不意打ちを防止）
    this.spawnSafeRadius = SAFE_START_CONFIG.spawnSafeRadius;
    this.safeStartTimer = SAFE_START_CONFIG.graceDurationSec;

    // §5-1, §5-2 追跡用の痕跡ノード（匂い・足跡）と死骸残骸（人間の警戒ヒート要因）プール
    this.humanAlertHeat = 0; // 0〜100（societyManager 連携時は通報度と同期）
    this.worldRemains = [];
    this.activeTrailMarkers = [];
    this._initTrailAndRemainsPool();

    this._spawnInitialPopulation();
  }

  setSocietyManager(societyManager) {
    this.societyManager = societyManager;
  }

  resetSafeStart(durationSec = SAFE_START_CONFIG.graceDurationSec) {
    this.safeStartTimer = Math.max(0, durationSec);
  }

  /**
   * 開始直後の猶予時間内、または初期Stageでスポーン地点周辺の安全圏内にいるかを判定
   */
  isPlayerProtectedBySafeStart(player) {
    if (!player || player.isUnderground) return false;
    const sp = player.spec?.spawnPos;
    const inSpawnSafeZone = Boolean(
      sp && Math.hypot(player.position.x - sp.x, player.position.z - sp.z) <= this.spawnSafeRadius
    );
    if (this.safeStartTimer > 0) {
      // 既にStage 2以上へ進化し、かつスポーン安全圏外へ踏み出した場合は通常の緊張感へ移行
      if (player.stageObj?.stage >= 2 && !inSpawnSafeZone) {
        return false;
      }
      return true;
    }
    if (player.stageObj?.stage === 1 && inSpawnSafeZone) {
      return true;
    }
    return false;
  }

  /**
   * §5-1, §5-2 逃走獲物の追跡痕跡（フェロモン・足跡・匂い球）および死骸残骸の固定3Dプールを初期化
   */
  _initTrailAndRemainsPool() {
    this.trailGroup = new THREE.Group();
    this.trailGroup.name = 'hunt_trail_and_remains_pool';
    this.scene.add(this.trailGroup);

    this.trailPool = [];
    const trailGeo = new THREE.RingGeometry(0.12, 0.28, 12);
    trailGeo.rotateX(-Math.PI * 0.5);
    const trailMatBase = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.78
    });

    for (let i = 0; i < 40; i++) {
      const mesh = new THREE.Mesh(trailGeo, trailMatBase.clone());
      mesh.visible = false;
      this.trailGroup.add(mesh);
      this.trailPool.push({
        mesh,
        active: false,
        x: 0,
        y: 0,
        z: 0,
        life: 0,
        maxLife: 7.5,
        ownerId: null
      });
    }

    this.remainsPool = [];
    const remGeo = new THREE.DodecahedronGeometry(0.28, 0);
    const remMatBase = new THREE.MeshStandardMaterial({
      color: 0x991b1b,
      roughness: 0.75
    });
    for (let i = 0; i < 12; i++) {
      const mesh = new THREE.Mesh(remGeo, remMatBase);
      mesh.visible = false;
      this.trailGroup.add(mesh);
      this.remainsPool.push({
        mesh,
        active: false,
        x: 0,
        y: 0,
        z: 0,
        isUnderground: false,
        life: 0,
        maxLife: 35.0,
        label: ''
      });
    }
  }

  /**
   * §5-1 逃走中・負傷中の獲物が残す追跡手がかり（匂い・足跡リング）を配置
   */
  _dropTrailNode(ent) {
    const slot = this.trailPool.find((t) => !t.active);
    if (!slot) return;
    slot.active = true;
    slot.x = ent.position.x;
    slot.y = ent.position.y + 0.05;
    slot.z = ent.position.z;
    slot.life = 0;
    slot.maxLife = 7.0;
    slot.ownerId = ent.displayName;
    slot.mesh.position.set(slot.x, slot.y, slot.z);
    slot.mesh.scale.setScalar(Math.max(0.6, ent.worldScale * 0.95));
    slot.mesh.material.color.setHex(ent.huntState === 'wounded' ? 0xef4444 : 0xfacc15);
    slot.mesh.material.opacity = 0.82;
    slot.mesh.visible = true;

    if (!ent.trailNodes) ent.trailNodes = [];
    ent.trailNodes.push({ x: slot.x, y: slot.y, z: slot.z, time: performance.now() });
    if (ent.trailNodes.length > 8) ent.trailNodes.shift();
  }

  /**
   * §5-2 露出エリアで捕食した後に残る死骸の痕跡（人間や天敵が気づく原因）を追加
   */
  _addWorldRemain(pos, label, scale = 0.5, isUnderground = false) {
    const slot = this.remainsPool.find((r) => !r.active) || this.remainsPool[0];
    if (!slot) return;
    slot.active = true;
    slot.x = pos.x;
    slot.y = pos.y + 0.08;
    slot.z = pos.z;
    slot.isUnderground = isUnderground;
    slot.life = 0;
    slot.maxLife = 35.0;
    slot.label = label;
    slot.mesh.position.set(slot.x, slot.y, slot.z);
    slot.mesh.scale.setScalar(Math.max(0.45, scale * 0.65));
    slot.mesh.visible = true;
    this.worldRemains = this.remainsPool.filter((r) => r.active);
  }

  _updateTrailsAndRemains(dt) {
    for (const t of this.trailPool) {
      if (!t.active) continue;
      t.life += dt;
      if (t.life >= t.maxLife) {
        t.active = false;
        t.mesh.visible = false;
      } else {
        t.mesh.material.opacity = 0.82 * (1 - t.life / t.maxLife);
      }
    }
    let activeRemainsChanged = false;
    for (const r of this.remainsPool) {
      if (!r.active) continue;
      r.life += dt;
      if (r.life >= r.maxLife) {
        r.active = false;
        r.mesh.visible = false;
        activeRemainsChanged = true;
      }
    }
    if (activeRemainsChanged) {
      this.worldRemains = this.remainsPool.filter((r) => r.active);
    }
    if (this.humanAlertHeat > 0) {
      this.humanAlertHeat = Math.max(0, this.humanAlertHeat - 1.2 * dt);
    }
  }

  _spawnInitialPopulation() {
    // ---------------------------------------------------------
    // 1. 同種の小型昆虫（Stage 1: 微小昆虫級から捕食可能）: 52匹
    // ★冒頭3分の成功体験調整：全5種のスポーン地点の真正面（+Z前方）に一直線に4匹の小型獲物を配置！
    // プレイヤーが前進するだけで自然と4匹捕食→コンボ連鎖→即座にStage 2へ進化する（説明文で教えない設計）
    // ---------------------------------------------------------
    const introRunDefs = [
      // アリ（クロオオアリ）初期スポーン: x:-18, z:-46 の目の前
      { x: -18, z: -43.8, intro: 'ant' }, { x: -18, z: -41.2, intro: 'ant' },
      { x: -18, z: -38.2, intro: 'ant' }, { x: -18, z: -34.8, intro: 'ant' },

      // カブトムシ 初期スポーン: x:-28, z:-86 の目の前
      { x: -28, z: -83.8, intro: 'beetle' }, { x: -28, z: -81.2, intro: 'beetle' },
      { x: -28, z: -78.2, intro: 'beetle' }, { x: -28, z: -74.8, intro: 'beetle' },

      // カマキリ 初期スポーン: x:10, z:-96 の目の前
      { x: 10, z: -93.8, intro: 'mantis' }, { x: 10, z: -91.2, intro: 'mantis' },
      { x: 10, z: -88.2, intro: 'mantis' }, { x: 10, z: -84.8, intro: 'mantis' },

      // トンボ 初期スポーン: x:22, z:-46 の目の前
      { x: 22, z: -43.8, intro: 'dragonfly' }, { x: 22, z: -41.2, intro: 'dragonfly' },
      { x: 22, z: -38.2, intro: 'dragonfly' }, { x: 22, z: -34.8, intro: 'dragonfly' },

      // クモ 初期スポーン: x:-4, z:-68 の目の前
      { x: -4, z: -65.8, intro: 'spider' }, { x: -4, z: -63.2, intro: 'spider' },
      { x: -4, z: -60.2, intro: 'spider' }, { x: -4, z: -56.8, intro: 'spider' },

      // ヒアリ 初期スポーン: x:-20, z:-48 の目の前
      { x: -20, z: -45.8, intro: 'fire_ant' }, { x: -20, z: -43.2, intro: 'fire_ant' },
      { x: -20, z: -40.2, intro: 'fire_ant' }, { x: -20, z: -36.8, intro: 'fire_ant' },

      // サムライアリ 初期スポーン: x:-16, z:-48 の目の前
      { x: -16, z: -45.8, intro: 'samurai_ant' }, { x: -16, z: -43.2, intro: 'samurai_ant' },
      { x: -16, z: -40.2, intro: 'samurai_ant' }, { x: -16, z: -36.8, intro: 'samurai_ant' },

      // グンタイアリ 初期スポーン: x:-14, z:-44 の目の前
      { x: -14, z: -41.8, intro: 'army_ant' }, { x: -14, z: -39.2, intro: 'army_ant' },
      { x: -14, z: -36.2, intro: 'army_ant' }, { x: -14, z: -32.8, intro: 'army_ant' },

      // ハキリアリ 初期スポーン: x:-22, z:-44 の目の前
      { x: -22, z: -41.8, intro: 'leafcutter_ant' }, { x: -22, z: -39.2, intro: 'leafcutter_ant' },
      { x: -22, z: -36.2, intro: 'leafcutter_ant' }, { x: -22, z: -32.8, intro: 'leafcutter_ant' },

      // エメラルドゴキブリバチ 初期スポーン: x:14, z:-56 の目の前
      { x: 14, z: -53.8, intro: 'emerald_wasp' }, { x: 14, z: -51.2, intro: 'emerald_wasp' },
      { x: 14, z: -48.2, intro: 'emerald_wasp' }, { x: 14, z: -44.8, intro: 'emerald_wasp' }
    ];

    const sameLocations = [
      ...introRunDefs,
      // 上野公園 草むら・大樹根元・池周辺
      { x: -14, z: -48 }, { x: -22, z: -52 }, { x: -8, z: -60 }, { x: 6, z: -86 },
      { x: 14, z: -92 }, { x: -26, z: -82 }, { x: -32, z: -90 }, { x: 18, z: -38 },
      { x: 26, z: -42 }, { x: -2, z: -66 }, { x: 8, z: -72 }, { x: -10, z: -78 },
      // 巣穴・土中空間ネットワーク（上野〜古木根洞〜北森地下）
      { x: -28, z: -78, ug: true, ugY: -8.0 }, { x: -36, z: -88, ug: true, ugY: -8.0 },
      { x: -16, z: -94, ug: true, ugY: -8.0 }, { x: -12, z: -74, ug: true, ugY: -8.0 },
      { x: -90, z: -96, ug: true, ugY: -8.0 }, { x: -84, z: -108, ug: true, ugY: -8.0 },
      { x: -22, z: -180, ug: true, ugY: -8.0 }, { x: -14, z: -192, ug: true, ugY: -8.0 },
      // 地下排水路ネットワーク（上野南〜秋葉原〜芝放水路）
      { x: 22, z: -18, ug: true, ugY: -8.5 }, { x: 22, z: -6, ug: true, ugY: -8.5 }, { x: 22, z: 12, ug: true, ugY: -8.5 },
      { x: 48, z: -32, ug: true, ugY: -8.5 }, { x: 24, z: 48, ug: true, ugY: -8.5 },
      // 都心地下トンネル（新宿〜丸の内〜渋谷地下駅広間）
      { x: -110, z: -62, ug: true, ugY: -10.5 }, { x: 8, z: -6, ug: true, ugY: -10.5 }, { x: -110, z: 74, ug: true, ugY: -10.5 },
      // 車の中 (芝公園)
      { x: -29, z: 24, car: true }, { x: -25, z: 23, car: true }, { x: -27, z: 26, car: true },
      // コンビニ店内
      { x: 102, z: -22 }, { x: 114, z: -16 }, { x: 108, z: -10 }, { x: 98, z: -14 },
      // 秋葉原 自販機裏・電子パーツ隙間
      { x: 35, z: -42 }, { x: 38, z: -36 }, { x: 31, z: -46 },
      // 東京駅・丸の内 換気口・石垣隙間
      { x: 10, z: 0 }, { x: 14, z: -6 }, { x: 6, z: 4 },
      // 浅草・両国 境内石畳・木造軒下
      { x: 82, z: -92 }, { x: 88, z: -96 }, { x: 76, z: -88 },
      // 六本木 高級車ホイール・ビル植え込み
      { x: -42, z: 62 }, { x: -38, z: 58 }, { x: -46, z: 66 },
      // 豊洲市場 発泡スチロール箱・岸壁隙間
      { x: 255, z: 160 }, { x: 250, z: 154 }, { x: 262, z: 166 },
      // 品川 新幹線バラスト砕石隙間
      { x: 8, z: 155 }, { x: 14, z: 150 }, { x: 2, z: 160 },
      // 池袋 路地裏ゴミ箱・室外機裏
      { x: -125, z: -205 }, { x: -120, z: -210 }, { x: -130, z: -200 },
      // 井の頭公園 ボート桟橋木道・池畔草地
      { x: -275, z: 10 }, { x: -282, z: 16 }, { x: -268, z: 6 },
      // 多摩川河川敷 流木洞・ススキ根元
      { x: -95, z: 290 }, { x: -102, z: 284 }, { x: -88, z: 296 }
    ];

    for (let i = 0; i < sameLocations.length; i++) {
      const loc = sameLocations[i];
      const isIntro = !!loc.intro;
      const length = isIntro ? 0.0065 + (i % 4) * 0.001 : 0.006 + (i % 5) * 0.0028;
      const gp = isIntro ? 25 : Math.round(18 + length * 1100);
      const targetSpecies = loc.intro || this.playerSpeciesId;
      this.spawnEntity({
        category: 'same_species',
        subType: targetSpecies,
        displayName: `小型の${this._getInsectShortName(targetSpecies)}`,
        requiredStage: 1,
        bodyLength: length,
        gpValue: gp,
        x: loc.x,
        z: loc.z,
        forceUnderground: !!loc.ug,
        ugY: loc.ugY,
        forceInsideCar: !!loc.car,
        activeSchedule: 'all', // 小型昆虫は1日中どこかの隙間に生息
        isAggressivePredator: false
      });
    }

    // ---------------------------------------------------------
    // 2. 他の野生昆虫（Stage 2: 大型昆虫級解放、時間帯生態差あり）: 62匹
    // 昼行性（バッタ・チョウ・トンボ）と夜行性（ガ・甲虫・ゴキブリ）の生活スケジュール
    // ---------------------------------------------------------
    const allInsectIds = Object.keys(INSECT_SPECIES).filter(
      (id) => id !== this.playerSpeciesId
    );

    const wildInsectDefs = [
      // 上野公園（スポーン安全圏28m外周の森林・南岸・外縁に配置）
      { sp: 'beetle', name: 'ケヤキのヤマトカブト', x: -44, z: -122, sched: 'night', len: 0.048, gp: 65 },
      { sp: 'mantis', name: '草むらのオオカマキリ', x: -2, z: -130, sched: 'day', len: 0.065, gp: 75 },
      { sp: 'dragonfly', name: '不忍池のシオカラトンボ', x: 14, z: -16, sched: 'day', len: 0.052, gp: 68 },
      { sp: 'ant', name: '大樹のクロオオアリ兵隊', x: -48, z: -110, sched: 'all', len: 0.016, gp: 42 },
      { sp: 'spider', name: '藪の中のジョロウグモ', x: -50, z: -54, sched: 'all', len: 0.028, gp: 52 },
      { sp: 'emerald_wasp', name: '木漏れ日のエメラルドゴキブリバチ', x: -38, z: -118, sched: 'day', len: 0.024, gp: 58 },
      { sp: 'samurai_ant', name: '林縁のサムライアリ斥候', x: -52, z: -98, sched: 'day', len: 0.018, gp: 48 },
      { sp: 'fire_ant', name: '豊洲コンテナ脇のヒアリ兵隊', x: 254, z: 160, sched: 'all', len: 0.014, gp: 46 },
      { sp: 'army_ant', name: '奥羽林床のグンタイアリ遊撃隊', x: -26, z: -140, sched: 'all', len: 0.020, gp: 52 },
      { sp: 'leafcutter_ant', name: 'ケヤキ並木のハキリアリ兵隊', x: -42, z: -102, sched: 'day', len: 0.022, gp: 54 },

      // 秋葉原（自販機・ネオン街の走光性昆虫・蛾・ゴキブリ）
      { sp: 'spider', name: '自販機裏のアシダカグモ', x: 50, z: -34, sched: 'night', len: 0.038, gp: 58 },
      { sp: 'ant', name: 'メイドカフェ裏のイエヒメアリ群', x: 52, z: -40, sched: 'all', len: 0.012, gp: 38 },
      { sp: 'mantis', name: 'ネオン街の迷いカマキリ', x: 54, z: -30, sched: 'night', len: 0.058, gp: 70 },
      { sp: 'beetle', name: '配電盤に潜むチャバネ甲虫', x: 54, z: -46, sched: 'night', len: 0.025, gp: 48 },

      // 東京駅・丸の内（ビジネス街の植栽昆虫）
      { sp: 'ant', name: '行幸通りクロヤマアリ', x: 8, z: 2, sched: 'day', len: 0.014, gp: 40 },
      { sp: 'spider', name: 'オフィス換気口のハエトリグモ', x: 12, z: -4, sched: 'all', len: 0.018, gp: 45 },
      { sp: 'dragonfly', name: '和田倉濠のアキアカネ', x: -4, z: 8, sched: 'day', len: 0.042, gp: 60 },

      // 浅草・両国（下町・寺社軒下の昆虫）
      { sp: 'spider', name: '雷門大提灯のオニグモ', x: 80, z: -90, sched: 'night', len: 0.035, gp: 55 },
      { sp: 'mantis', name: '仲見世裏のハラビロカマキリ', x: 84, z: -94, sched: 'day', len: 0.055, gp: 68 },
      { sp: 'ant', name: '人形焼くずに集まるトビイロシワアリ', x: 86, z: -86, sched: 'day', len: 0.015, gp: 42 },

      // 六本木（クラブ街・植込みの夜行性昆虫）
      { sp: 'beetle', name: '六本木ヒルズ植栽のノコギリクワガタ', x: -44, z: 60, sched: 'night', len: 0.046, gp: 64 },
      { sp: 'spider', name: '裏路地バーのクロゴケモドキ', x: -40, z: 64, sched: 'night', len: 0.026, gp: 50 },

      // 豊洲市場（埠頭・水際生息昆虫）
      { sp: 'spider', name: '埠頭ロープのフナムシハンターグモ', x: 256, z: 158, sched: 'all', len: 0.032, gp: 54 },
      { sp: 'ant', name: '市場荷揚場のオオズアリ', x: 252, z: 162, sched: 'day', len: 0.018, gp: 44 },
      { sp: 'dragonfly', name: '東京湾沿岸のギンヤンマ', x: 260, z: 152, sched: 'day', len: 0.068, gp: 78 },

      // 品川（線路バラストのゴミムシ・甲虫）
      { sp: 'beetle', name: '新幹線レールのオオゴミムシ', x: 6, z: 156, sched: 'night', len: 0.034, gp: 55 },
      { sp: 'spider', name: '架線柱のクサグモ', x: 10, z: 152, sched: 'all', len: 0.024, gp: 48 },
      { sp: 'ant', name: 'バラスト砕石のクロナガアリ', x: 12, z: 162, sched: 'all', len: 0.016, gp: 42 },

      // 池袋（繁華街ゴミ箱の巨大ゴキブリ・甲虫）
      { sp: 'beetle', name: 'サンシャイン路地裏のクロゴキブリ', x: -124, z: -206, sched: 'night', len: 0.038, gp: 58 },
      { sp: 'spider', name: '雑居ビル壁のイエグモ', x: -128, z: -202, sched: 'night', len: 0.029, gp: 52 },
      { sp: 'mantis', name: '公園植え込みのコカマキリ', x: -122, z: -208, sched: 'day', len: 0.052, gp: 65 },

      // 井の頭公園（武蔵野湧水池・水生昆虫・ホタル）
      { sp: 'dragonfly', name: '井の頭池のオオヤマトンボ', x: -272, z: 8, sched: 'day', len: 0.072, gp: 80 },
      { sp: 'mantis', name: '雑木林のオオカマキリ', x: -280, z: 14, sched: 'day', len: 0.068, gp: 76 },
      { sp: 'beetle', name: '池畔クヌギのミヤマクワガタ', x: -278, z: 4, sched: 'night', len: 0.054, gp: 70 },
      { sp: 'spider', name: 'ボート乗り場の水辺コモリグモ', x: -270, z: 12, sched: 'all', len: 0.030, gp: 53 },

      // 多摩川河川敷（広大なススキ野原・トンボ縄張り争い・トノサマバッタ）
      { sp: 'dragonfly', name: '多摩川のオニヤンマ（空中覇者）', x: -94, z: 292, sched: 'day', len: 0.095, gp: 95 },
      { sp: 'dragonfly', name: '河川敷のチョウトンボ', x: -98, z: 286, sched: 'day', len: 0.048, gp: 62 },
      { sp: 'mantis', name: 'ススキ原のチョウセンカマキリ', x: -90, z: 294, sched: 'day', len: 0.075, gp: 82 },
      { sp: 'beetle', name: '河原流木のマイマイカブリ', x: -100, z: 296, sched: 'night', len: 0.045, gp: 65 },
      { sp: 'ant', name: '河川敷大砂地のアミメアリ軍団', x: -88, z: 288, sched: 'day', len: 0.015, gp: 40 },

      // 新宿・渋谷・スカイツリー・お台場
      { sp: 'spider', name: '新宿都庁植え込みのクモ', x: -120, z: -80, sched: 'all', len: 0.032, gp: 54 },
      { sp: 'beetle', name: '歌舞伎町の夜行性ゴミムシ', x: -110, z: -70, sched: 'night', len: 0.030, gp: 52 },
      { sp: 'ant', name: '渋谷ハチ公前のクロヤマアリ', x: -108, z: 82, sched: 'day', len: 0.016, gp: 42 },
      { sp: 'spider', name: 'スカイツリー足元のクモ', x: 140, z: -86, sched: 'all', len: 0.028, gp: 50 },
      { sp: 'dragonfly', name: '隅田川吾妻橋のアキアカネ', x: 72, z: -56, sched: 'day', len: 0.044, gp: 60 },
      { sp: 'beetle', name: 'お台場海浜公園の甲虫', x: 136, z: 142, sched: 'night', len: 0.036, gp: 56 },

      // 地下3系統の固有昆虫生態系（UPDATE_1122 §1-4）
      { sp: 'ant', name: '地底巣穴のシロアリ兵隊', x: -24, z: -86, sched: 'all', len: 0.018, gp: 48, ug: true, ugY: -8.0 },
      { sp: 'mantis', name: '古木根洞のカマドウマ', x: -88, z: -100, sched: 'all', len: 0.042, gp: 62, ug: true, ugY: -8.0 },
      { sp: 'beetle', name: '北森土中のオオオサムシ', x: -18, z: -184, sched: 'all', len: 0.038, gp: 60, ug: true, ugY: -8.0 },
      { sp: 'spider', name: '地下水路のミズグモ', x: 24, z: -16, sched: 'all', len: 0.032, gp: 55, ug: true, ugY: -8.5 },
      { sp: 'dragonfly', name: '暗渠水路のオニヤンマヤゴ', x: 22, z: 18, sched: 'all', len: 0.045, gp: 65, ug: true, ugY: -8.5 },
      { sp: 'beetle', name: '秋葉原暗渠のクロゴキブリ', x: 48, z: -34, sched: 'all', len: 0.036, gp: 58, ug: true, ugY: -8.5 },
      { sp: 'spider', name: '新宿地下駅のアシダカグモ', x: -108, z: -58, sched: 'all', len: 0.048, gp: 68, ug: true, ugY: -10.5 },
      { sp: 'beetle', name: '渋谷地下道のチャバネ甲虫', x: -108, z: 76, sched: 'all', len: 0.030, gp: 54, ug: true, ugY: -10.5 },
      { sp: 'ant', name: '丸の内地下広場のイエヒメアリ', x: 10, z: -4, sched: 'all', len: 0.016, gp: 45, ug: true, ugY: -10.5 }
    ];

    for (const def of wildInsectDefs) {
      const spId = def.sp;
      this.spawnEntity({
        category: 'other_insects',
        subType: spId,
        displayName: def.name,
        requiredStage: 2,
        bodyLength: def.len,
        gpValue: def.gp,
        x: def.x,
        z: def.z,
        forceUnderground: !!def.ug,
        ugY: def.ugY,
        activeSchedule: def.sched,
        isAggressivePredator: true
      });
    }

    // ---------------------------------------------------------
    // 3. ネズミ・猫・犬・鳥・カエル・カニ（Stage 3: 小動物級）: 68匹
    // 昼行性鳥類・カエル、夜行性ネズミ・野良猫の生活サイクル
    // ---------------------------------------------------------
    const smallAnimalDefs = [
      // 上野公園（スポーン安全圏28m外周に配置し、開始直後の奇襲を防止）
      { subType: 'bird', name: '上野公園のハシブトガラス（捕食者）', len: 0.26, gp: 135, x: -42, z: -132, sched: 'day' },
      { subType: 'bird', name: '不忍池のカルガモ', len: 0.28, gp: 140, x: 16, z: -16, sched: 'day' },
      { subType: 'frog', name: '不忍池のトウキョウダルマガエル', len: 0.09, gp: 80, x: 12, z: -18, sched: 'twilight' },
      { subType: 'cat', name: '谷中・上野の野良猫タマ（捕食者）', len: 0.30, gp: 145, x: -46, z: -24, sched: 'night' },
      { subType: 'mouse', name: '上野公園の野ネズミ', len: 0.11, gp: 90, x: -18, z: -128, sched: 'night' },
      { subType: 'mouse', name: '地下水路のドブネズミ（地下天敵）', len: 0.13, gp: 96, x: 22, z: -8, sched: 'all', ug: true, ugY: -8.5, predator: true },
      { subType: 'frog', name: '芝地下貯水槽のウシガエル（地下天敵）', len: 0.14, gp: 98, x: 22, z: 52, sched: 'all', ug: true, ugY: -8.5, predator: true },
      { subType: 'crab', name: '秋葉原暗渠のサワガニ', len: 0.095, gp: 86, x: 46, z: -28, sched: 'all', ug: true, ugY: -8.5 },
      { subType: 'mouse', name: '土中巣穴のモグラ（地下天敵）', len: 0.15, gp: 110, x: -88, z: -94, sched: 'all', ug: true, ugY: -8.0, color: 0x3e2723, predator: true },
      { subType: 'mouse', name: '新宿地下トンネルのクマネズミ（地下天敵）', len: 0.15, gp: 112, x: -112, z: -12, sched: 'all', ug: true, ugY: -10.5, predator: true },
      { subType: 'mouse', name: '車内のハツカネズミ', len: 0.095, gp: 85, x: -27, z: 24, car: true, sched: 'all' },

      // 秋葉原（路地裏クマネズミ、自販機猫、鳩）
      { subType: 'mouse', name: '秋葉原ジャンク通りのクマネズミ', len: 0.13, gp: 95, x: 50, z: -38, sched: 'night' },
      { subType: 'cat', name: '秋葉原自販機裏の三毛猫', len: 0.28, gp: 142, x: 54, z: -52, sched: 'night', color: 0xd97724 },
      { subType: 'bird', name: '万世橋のドバト', len: 0.20, gp: 110, x: 50, z: -24, sched: 'day' },

      // 東京駅・丸の内（仲通りハトの大群、ビジネス街スズメ、ネズミ）
      { subType: 'bird', name: '丸の内仲通りのドバトA', len: 0.21, gp: 112, x: 8, z: -4, sched: 'day' },
      { subType: 'bird', name: '丸の内仲通りのドバトB', len: 0.19, gp: 108, x: 14, z: -2, sched: 'day' },
      { subType: 'bird', name: '行幸通りのスズメ群', len: 0.12, gp: 92, x: 4, z: 4, sched: 'day' },
      { subType: 'mouse', name: '丸の内地下換気口のハツカネズミ', len: 0.10, gp: 88, x: 10, z: -8, sched: 'night' },

      // 浅草・両国（境内ハト、看板猫、番犬）
      { subType: 'bird', name: '浅草寺境内のドバト群（捕食者）', len: 0.22, gp: 118, x: 80, z: -88, sched: 'day' },
      { subType: 'bird', name: '五重塔のムクドリ', len: 0.18, gp: 105, x: 88, z: -94, sched: 'day' },
      { subType: 'cat', name: '仲見世の看板白猫', len: 0.29, gp: 145, x: 86, z: -98, sched: 'all', color: 0xe5e7eb },
      { subType: 'dog', name: '浅草通りの柴犬', len: 0.42, gp: 175, x: 92, z: -80, sched: 'day', color: 0xa66b38 },

      // 六本木（高級クラブ裏の巨大ドブネズミ、路地黒猫）
      { subType: 'mouse', name: '六本木裏通りのドブネズミ（夜行性）', len: 0.15, gp: 102, x: -38, z: 64, sched: 'night' },
      { subType: 'cat', name: '六本木路地の黒猫（夜の捕食者）', len: 0.32, gp: 155, x: -44, z: 66, sched: 'night', color: 0x111111 },

      // 豊洲市場（市場カニ、ウミネコ大群、魚くず狙いネズミ）
      { subType: 'crab', name: '豊洲水産岸壁のイソガニ', len: 0.08, gp: 80, x: 258, z: 162, sched: 'all' },
      { subType: 'crab', name: '市場排水溝のモクズガニ', len: 0.11, gp: 90, x: 252, z: 156, sched: 'night' },
      { subType: 'bird', name: '豊洲埠頭のウミネコ（獰猛な捕食者）', len: 0.28, gp: 140, x: 260, z: 165, sched: 'day' },
      { subType: 'bird', name: 'セリ場屋根のセグロカモメ', len: 0.32, gp: 155, x: 248, z: 154, sched: 'day' },
      { subType: 'mouse', name: '豊洲水産仲卸のドブネズミ', len: 0.14, gp: 98, x: 250, z: 158, sched: 'night' },

      // 品川（車両基地クマネズミ、線路ハト、野良猫）
      { subType: 'mouse', name: '品川車両基地のクマネズミ', len: 0.13, gp: 95, x: 12, z: 160, sched: 'night' },
      { subType: 'bird', name: '品川跨線橋のハト', len: 0.20, gp: 110, x: 6, z: 152, sched: 'day' },
      { subType: 'cat', name: '新幹線基地のトラ猫', len: 0.30, gp: 148, x: 16, z: 158, sched: 'all', color: 0xd97706 },

      // 池袋（ゴミ箱巨大ドブネズミ、野良猫軍団、カラス）
      { subType: 'mouse', name: '池袋サンシャイン裏の巨大ドブネズミ', len: 0.16, gp: 105, x: -122, z: -206, sched: 'night' },
      { subType: 'bird', name: '池袋東口のハシブトガラス（捕食者）', len: 0.28, gp: 140, x: -128, z: -202, sched: 'day' },
      { subType: 'cat', name: '池袋路地裏のボス猫（夜の捕食者）', len: 0.34, gp: 160, x: -126, z: -210, sched: 'night', color: 0x333333 },

      // 井の頭公園（池のカエル、オタマジャクシ、水鳥カモ、カワセミ、森のリス・ネズミ）
      { subType: 'frog', name: '井の頭池のツチガエル', len: 0.08, gp: 78, x: -274, z: 8, sched: 'twilight' },
      { subType: 'frog', name: '湧水湿地のウシガエル幼体', len: 0.12, gp: 92, x: -270, z: 14, sched: 'night' },
      { subType: 'bird', name: '井の頭池のマガモ（捕食者）', len: 0.27, gp: 138, x: -268, z: 6, sched: 'day' },
      { subType: 'bird', name: '森の清流のカワセミ', len: 0.17, gp: 115, x: -285, z: 16, sched: 'day' },
      { subType: 'mouse', name: '武蔵野の森のアカネズミ', len: 0.10, gp: 88, x: -280, z: 2, sched: 'night' },

      // 多摩川河川敷（水辺のアオサギ、トビ、土手のイタチ・野ネズミ）
      { subType: 'bird', name: '多摩川河川敷のトンビ（巨大捕食者）', len: 0.38, gp: 170, x: -95, z: 295, sched: 'day' },
      { subType: 'bird', name: '多摩川の浅瀬のアオサギ', len: 0.42, gp: 185, x: -105, z: 285, sched: 'day' },
      { subType: 'frog', name: '河川敷湿地のアマガエル', len: 0.07, gp: 75, x: -90, z: 292, sched: 'all' },
      { subType: 'mouse', name: 'ススキ原のカヤネズミ', len: 0.085, gp: 82, x: -98, z: 298, sched: 'all' },

      // 新宿・渋谷・隅田川・芝公園
      { subType: 'mouse', name: '歌舞伎町飲食街のドブネズミ', len: 0.14, gp: 98, x: -86, z: -24, sched: 'night' },
      { subType: 'bird', name: '渋谷スクランブルのカラス（捕食者）', len: 0.26, gp: 135, x: -98, z: 86, sched: 'day' },
      { subType: 'cat', name: '墨田下町の三毛猫', len: 0.28, gp: 142, x: 134, z: 18, sched: 'all', color: 0xd97724 },
      { subType: 'dog', name: '渋谷ハチ公前の散歩犬', len: 0.45, gp: 185, x: -94, z: 96, sched: 'day' },
      { subType: 'mouse', name: '芝公園の野ネズミ', len: 0.13, gp: 95, x: 18, z: 28, sched: 'night' }
    ];

    for (const def of smallAnimalDefs) {
      this.spawnEntity({
        category: 'small_animals',
        subType: def.subType,
        displayName: def.name,
        requiredStage: 3,
        bodyLength: def.len,
        gpValue: def.gp,
        x: def.x,
        z: def.z,
        variantColor: def.color,
        forceUnderground: !!def.ug,
        ugY: def.ugY,
        forceInsideCar: !!def.car,
        activeSchedule: def.sched || 'all',
        isAggressivePredator: !!def.predator || ['cat', 'bird', 'dog'].includes(def.subType)
      });
    }

    // ---------------------------------------------------------
    // 4. 人間（Stage 4: 人間・中型動物級解放、実物大約1.7m是正、生活スケジュール）: 34人
    // 昼間は観光客・店員、夕方は帰宅ラッシュ、夜は歓楽街の酔客・メイド
    // ---------------------------------------------------------
    const humanCoords = [
      // 上野公園（スポーン安全圏28m外周）
      { name: '上野公園の朝ランナー', x: -48, z: -128, len: 1.74, gp: 380, color: 0xef4444, sched: 'day' },
      { name: '不忍池の散歩老人', x: 18, z: -14, len: 1.62, gp: 350, color: 0xf59e0b, sched: 'day' },
      { name: '西郷銅像前の観光ガイド', x: 24, z: -128, len: 1.70, gp: 370, color: 0x3b82f6, sched: 'day' },
      // コンビニ
      { name: 'コンビニ店員（昼番）', x: 98, z: -12, len: 1.68, gp: 360, color: 0x10b981, sched: 'day' },
      { name: 'コンビニ夜勤バイト', x: 104, z: -14, len: 1.72, gp: 375, color: 0x64748b, sched: 'night' },
      { name: 'コンビニ買い物客', x: 114, z: -18, len: 1.75, gp: 390, color: 0x3b82f6, sched: 'all' },
      // 秋葉原
      { name: '秋葉原のメイドカフェ店員', x: 52, z: -32, len: 1.60, gp: 350, color: 0xf43f5e, sched: 'all' },
      { name: '秋葉原の電子工作マニア', x: 54, z: -42, len: 1.73, gp: 380, color: 0x3b82f6, sched: 'day' },
      { name: '中央通りのコスプレイヤー', x: 56, z: -28, len: 1.65, gp: 360, color: 0xa855f7, sched: 'twilight' },
      // 東京駅・丸の内
      { name: '丸の内のエリート銀行員', x: 12, z: -8, len: 1.78, gp: 420, color: 0x1e293b, sched: 'day' },
      { name: '行幸通りの散歩ビジネスマン', x: -6, z: 2, len: 1.72, gp: 390, color: 0x475569, sched: 'day' },
      { name: '東京駅丸の内口の駅員', x: 16, z: 4, len: 1.75, gp: 400, color: 0x1e3a8a, sched: 'all' },
      // 浅草・両国
      { name: '浅草の人力車車夫', x: 76, z: -92, len: 1.76, gp: 410, color: 0x0f172a, sched: 'day' },
      { name: '浅草寺の外国人観光客A', x: 84, z: -86, len: 1.82, gp: 430, color: 0x059669, sched: 'day' },
      { name: '仲見世通りの着物観光客', x: 80, z: -96, len: 1.63, gp: 360, color: 0xec4899, sched: 'day' },
      // 六本木
      { name: '六本木ヒルズのセレブ', x: -40, z: 64, len: 1.68, gp: 380, color: 0x8b5cf6, sched: 'night' },
      { name: '六本木クラブ街の警備員', x: -46, z: 60, len: 1.80, gp: 440, color: 0x1e293b, sched: 'night' },
      // 豊洲市場
      { name: '豊洲市場の競り人', x: 248, z: 152, len: 1.74, gp: 400, color: 0x0284c7, sched: 'day' },
      { name: '水産仲卸のターレ運転手', x: 254, z: 164, len: 1.70, gp: 385, color: 0x16a34a, sched: 'day' },
      // 品川
      { name: '品川の新幹線運転士', x: 8, z: 162, len: 1.75, gp: 410, color: 0x1e293b, sched: 'all' },
      { name: '品川駅港南口の通勤ラッシュ客', x: -4, z: 154, len: 1.71, gp: 390, color: 0x334155, sched: 'twilight' },
      // 池袋
      { name: '池袋サンシャイン通りの若者', x: -118, z: -198, len: 1.72, gp: 390, color: 0xa855f7, sched: 'day' },
      { name: '池袋西口の酔客', x: -126, z: -212, len: 1.68, gp: 370, color: 0xd97706, sched: 'night' },
      // 井の頭公園
      { name: '井の頭公園のスワンボート客', x: -272, z: 12, len: 1.66, gp: 375, color: 0x10b981, sched: 'day' },
      { name: '池畔ベンチの読書家', x: -282, z: 6, len: 1.64, gp: 365, color: 0x64748b, sched: 'day' },
      // 多摩川河川敷
      { name: '多摩川河川敷の投げ釣り人', x: -92, z: 292, len: 1.74, gp: 400, color: 0x84cc16, sched: 'day' },
      { name: '土手のサイクリング選手', x: -104, z: 282, len: 1.75, gp: 410, color: 0x06b6d4, sched: 'day' },
      // 新宿・渋谷・お台場
      { name: '西新宿のサラリーマン', x: -112, z: -58, len: 1.76, gp: 410, color: 0x1e293b, sched: 'day' },
      { name: '歌舞伎町の客引き', x: -116, z: -76, len: 1.73, gp: 395, color: 0x111827, sched: 'night' },
      { name: '渋谷スクランブルの若者A', x: -112, z: 76, len: 1.70, gp: 380, color: 0x2563eb, sched: 'all' },
      { name: '渋谷スクランブルの若者B', x: -106, z: 80, len: 1.68, gp: 375, color: 0xf43f5e, sched: 'all' },
      { name: '渋谷センター街の通行人', x: -124, z: 68, len: 1.72, gp: 390, color: 0x7c3aed, sched: 'night' },
      { name: '東京タワー観光客', x: 16, z: 38, len: 1.65, gp: 370, color: 0x6366f1, sched: 'day' },
      { name: 'お台場海浜公園のカップル', x: 132, z: 138, len: 1.71, gp: 390, color: 0xd97706, sched: 'twilight' }
    ];

    for (const h of humanCoords) {
      this.spawnEntity({
        category: 'humans',
        subType: 'human',
        displayName: h.name,
        requiredStage: 4,
        bodyLength: h.len,
        gpValue: h.gp,
        x: h.x,
        z: h.z,
        variantColor: h.color,
        activeSchedule: h.sched || 'all',
        isAggressivePredator: true
      });
    }

    // ---------------------------------------------------------
    // 5. 乗用車・パトカー・タクシー（Stage 5: 怪獣昆虫級解放）: 18台
    // UPDATE_1122 §4: 全車両のスポーンと走行経路を舗装道路レーンのみに厳格制限（森・公園ゾーンには0台）
    // ---------------------------------------------------------
    const carCoords = [
      { name: '芝公園通りコンパクトカー', x: -10, z: 54, len: 4.0, gp: 540, color: 0x3b82f6, axis: 'x', min: -44, max: 32 },
      { name: '東京タワー前通りセダン', x: 28, z: 34, len: 4.6, gp: 590, color: 0x94a3b8, axis: 'z', min: 4, max: 66 },
      { name: '東京中央通りイエロータクシー', x: -24, z: -6, len: 4.5, gp: 600, color: 0xfacc15, axis: 'x', min: -96, max: 48 },
      { name: '警視庁パトロールカー', x: 42, z: -6, len: 4.7, gp: 650, color: 0x1e293b, axis: 'x', min: -30, max: 60 },
      { name: '渋谷道玄坂スポーツクーペ', x: -74, z: 78, len: 4.4, gp: 590, color: 0xef4444, axis: 'x', min: -140, max: -20 },
      { name: '墨田清澄通りファミリーワゴン', x: 118, z: -52, len: 4.8, gp: 680, color: 0x10b981, axis: 'z', min: -115, max: 25 },
      { name: '新宿駅前通りタクシー', x: -112, z: -36, len: 4.5, gp: 620, color: 0xf59e0b, axis: 'z', min: -120, max: 40 },
      { name: 'お台場湾岸道路セダン', x: 124, z: 132, len: 4.7, gp: 720, color: 0x334155, axis: 'x', min: 98, max: 175 },
      { name: 'レインボーブリッジ走行車', x: 74, z: 100, len: 4.5, gp: 570, color: 0xe2e8f0, axis: 'x', min: 52, max: 96 },
      { name: '明治通りステーションワゴン', x: -112, z: 24, len: 4.8, gp: 690, color: 0x2563eb, axis: 'z', min: -60, max: 110 },
      // 新規地区車両（すべて舗装道路上のみ）
      { name: '秋葉原中央通りキャラクター痛車', x: 32, z: -38, len: 4.4, gp: 580, color: 0xf43f5e, axis: 'z', min: -60, max: -16 },
      { name: '丸の内仲通り役員専用黒塗りハイヤー', x: 14, z: 4, len: 4.9, gp: 640, color: 0x09090b, axis: 'z', min: -12, max: 24 },
      { name: '浅草雷門通り観光人力車（車扱い）', x: 78, z: -84, len: 2.8, gp: 510, color: 0x854d0e, axis: 'x', min: 68, max: 108 },
      { name: '六本木通り高級オープンクーペ', x: -46, z: 64, len: 4.6, gp: 620, color: 0x1d4ed8, axis: 'z', min: 25, max: 95 },
      { name: '六本木外苑東通りスーパーカー', x: -38, z: 78, len: 4.5, gp: 660, color: 0xe11d48, axis: 'x', min: -95, max: 15 },
      { name: '豊洲市場埠頭道路ターレットトラック', x: 252, z: 158, len: 3.2, gp: 530, color: 0x16a34a, axis: 'x', min: 215, max: 295 },
      { name: '品川第一京浜タクシー', x: -8, z: 146, len: 4.5, gp: 610, color: 0xfacc15, axis: 'z', min: 118, max: 188 },
      { name: '池袋明治通りパトカー', x: -112, z: -195, len: 4.7, gp: 640, color: 0x18181b, axis: 'z', min: -255, max: -150 }
    ];

    for (const c of carCoords) {
      this.spawnEntity({
        category: 'cars',
        subType: 'car',
        displayName: c.name,
        requiredStage: 5,
        bodyLength: c.len,
        gpValue: c.gp,
        x: c.x,
        z: c.z,
        roadAxis: c.axis,
        roadMinX: c.axis === 'x' ? c.min : c.x - 3.5,
        roadMaxX: c.axis === 'x' ? c.max : c.x + 3.5,
        roadMinZ: c.axis === 'z' ? c.min : c.z - 3.5,
        roadMaxZ: c.axis === 'z' ? c.max : c.z + 3.5,
        variantColor: c.color,
        activeSchedule: 'all',
        isAggressivePredator: false
      });
    }

    // ---------------------------------------------------------
    // 6. 大型トラック・バス・新幹線（Stage 6: 巨大昆虫王級解放）: 13台
    // UPDATE_1122 §4: 幹線道路・港湾道路・線路軌道上のみ（森・河川敷内スポーンを廃止）
    // ---------------------------------------------------------
    const truckCoords = [
      { name: '浅草通り配送トラック（2t）', x: 96, z: 12, len: 7.2, gp: 950, color: 0x059669, axis: 'z', min: -35, max: 45 },
      { name: '四ツ目通りスカイツリー搬入トラック', x: 152, z: -10, len: 8.5, gp: 1050, color: 0x2563eb, axis: 'z', min: -65, max: 35 },
      { name: '新宿甲州街道大型カーゴトラック', x: -112, z: -112, len: 11.5, gp: 1200, color: 0xd97706, axis: 'z', min: -145, max: -45 },
      { name: '渋谷玉川通り都営路線バス', x: -92, z: 78, len: 10.8, gp: 1250, color: 0x0284c7, axis: 'x', min: -140, max: -20 },
      { name: 'お台場臨海副都心コンテナトレーラー（10t）', x: 118, z: 154, len: 12.0, gp: 1400, color: 0xdc2626, axis: 'x', min: 96, max: 174 },
      { name: '靖国通りダンプトラック', x: -78, z: -6, len: 9.5, gp: 1120, color: 0xca8a04, axis: 'x', min: -135, max: -60 },
      { name: '海岸通り長距離輸送トラック', x: 32, z: 78, len: 11.8, gp: 1350, color: 0x4f46e5, axis: 'x', min: -25, max: 44 },
      { name: 'お台場湾岸メガコンボイトラック', x: 162, z: 156, len: 12.5, gp: 1500, color: 0x0f766e, axis: 'x', min: 102, max: 176 },
      // 新規地区大型車両・列車（すべて幹線道路・専用軌道上）
      { name: '秋葉原昭和通り電子パーツ配送トラック', x: 42, z: -44, len: 8.2, gp: 1020, color: 0xeab308, axis: 'z', min: -62, max: -18 },
      { name: '丸の内内堀通り定期観光バス（はとバス風）', x: -52, z: 18, len: 11.2, gp: 1450, color: 0xfacc15, axis: 'z', min: -8, max: 65 },
      { name: '豊洲環二通り大型活魚輸送冷凍車', x: 260, z: 150, len: 11.4, gp: 1350, color: 0x0284c7, axis: 'x', min: 215, max: 305 },
      { name: '品川産業道路工事ダンプトラック', x: -52, z: 165, len: 9.8, gp: 1150, color: 0xd97706, axis: 'z', min: 125, max: 195 },
      { name: '新幹線N700系（巨大新幹線）', x: 8, z: 165, len: 26.5, gp: 2500, color: 0xf8fafc, axis: 'z', min: 135, max: 195 }
    ];

    for (const t of truckCoords) {
      this.spawnEntity({
        category: 'trucks',
        subType: 'truck',
        displayName: t.name,
        requiredStage: 6,
        bodyLength: t.len,
        gpValue: t.gp,
        x: t.x,
        z: t.z,
        roadAxis: t.axis,
        roadMinX: t.axis === 'x' ? t.min : t.x - 4.0,
        roadMaxX: t.axis === 'x' ? t.max : t.x + 4.0,
        roadMinZ: t.axis === 'z' ? t.min : t.z - 4.0,
        roadMaxZ: t.axis === 'z' ? t.max : t.z + 4.0,
        variantColor: t.color,
        activeSchedule: 'all',
        isAggressivePredator: false
      });
    }

    // ---------------------------------------------------------
    // 7. §6 ミニ日本全土：全9地域の地域固有生態系＆地方地下8系統の生態配置
    // ---------------------------------------------------------
    this._spawnAllJapanRegionalFauna();

    // ---------------------------------------------------------
    // 8. V6: 地区ごとの名前のある強い獲物（ボス）を配置
    // ---------------------------------------------------------
    this._spawnDistrictBosses();
    this.worldManager?.v7?.spawnRareCreatures(this);

    console.log(`[PreyManager] Initial population spawned: ${this.entities.length} creatures across 17 Tokyo districts + 9 Japan regions.`);
  }

  _spawnDistrictBosses() {
    for (const b of NAMED_DISTRICT_BOSSES) {
      this.spawnEntity({
        category: b.category,
        subType: b.subType,
        displayName: b.displayName,
        requiredStage: b.requiredStage,
        bodyLength: b.bodyLength,
        gpValue: b.gp,
        x: b.x,
        z: b.z,
        variantColor: b.color,
        forceUnderground: !!b.ug,
        ugY: b.ugY,
        activeSchedule: b.sched || 'all',
        isAggressivePredator: true,
        isNamedBoss: true,
        bossId: b.bossId,
        districtId: b.districtId,
        districtName: b.districtName,
        bossQuote: b.quote,
        maxPreyHp: b.hp
      });
    }
  }

  /**
   * §6-3 地域ごとの生態差（北海道〜沖縄の地域固有獲物・天敵）および地方8地域の地下空間生態を配置
   * 遠方チャンクの個体はストリーミングにより FAR で非表示・AIスキップされるため描画負荷への影響を最小化
   */
  _spawnAllJapanRegionalFauna() {
    const regionalSpecs = [
      // 北海道 (hokkaido): 雪原・亜寒帯針葉樹＋雪解け排水路
      { category: 'other_insects', subType: 'beetle', displayName: 'エゾカブト（北海道）', requiredStage: 2, bodyLength: 0.048, gpValue: 62, x: 752, z: -1542, activeSchedule: 'all', isAggressivePredator: false },
      { category: 'same_species', subType: this.playerSpeciesId, displayName: '北海道・雪原小型虫', requiredStage: 1, bodyLength: 0.014, gpValue: 26, x: 568, z: -1308, activeSchedule: 'all', isAggressivePredator: false },
      { category: 'small_animals', subType: 'bird', displayName: '雪原のシマエナガ風小鳥', requiredStage: 3, bodyLength: 0.16, gpValue: 115, x: 775, z: -1572, variantColor: 0xf8fafc, activeSchedule: 'day', isAggressivePredator: false },
      { category: 'humans', subType: 'dog', displayName: '北海道キタキツネ風野犬', requiredStage: 4, bodyLength: 0.92, gpValue: 290, x: 1095, z: -1590, variantColor: 0xd97706, activeSchedule: 'all', isAggressivePredator: true },
      { category: 'humans', subType: 'human', displayName: '札幌時計台の観光客', requiredStage: 4, bodyLength: 1.70, gpValue: 380, x: 745, z: -1545, variantColor: 0x1d4ed8, activeSchedule: 'day', isAggressivePredator: false },
      { category: 'other_insects', subType: 'spider', displayName: '雪解け排水路・洞窟グモ', requiredStage: 2, bodyLength: 0.045, gpValue: 68, x: 760, z: -1575, forceUnderground: true, ugY: -8.5, activeSchedule: 'all', isAggressivePredator: false },
      { category: 'small_animals', subType: 'mouse', displayName: '札幌地下排水路ドブネズミ', requiredStage: 3, bodyLength: 0.24, gpValue: 120, x: 762, z: -1520, forceUnderground: true, ugY: -8.5, variantColor: 0x64748b, activeSchedule: 'all', isAggressivePredator: true },

      // 東北 (tohoku): 冷温帯林・仙台市街・松島湾・蔵王＋山間鍾乳洞
      { category: 'other_insects', subType: 'beetle', displayName: '蔵王ミヤマクワガタ風甲虫', requiredStage: 2, bodyLength: 0.052, gpValue: 66, x: 382, z: -800, activeSchedule: 'all', isAggressivePredator: false },
      { category: 'other_insects', subType: 'dragonfly', displayName: '仙台・杜のオニヤンマ', requiredStage: 2, bodyLength: 0.068, gpValue: 74, x: 635, z: -792, activeSchedule: 'day', isAggressivePredator: false },
      { category: 'small_animals', subType: 'bird', displayName: '松島湾のウミネコ', requiredStage: 3, bodyLength: 0.38, gpValue: 140, x: 822, z: -846, variantColor: 0xe2e8f0, activeSchedule: 'day', isAggressivePredator: true },
      { category: 'small_animals', subType: 'crab', displayName: '松島磯ガニ', requiredStage: 3, bodyLength: 0.14, gpValue: 96, x: 842, z: -872, variantColor: 0xdc2626, activeSchedule: 'all', isAggressivePredator: false },
      { category: 'humans', subType: 'human', displayName: '仙台市街の通勤客', requiredStage: 4, bodyLength: 1.72, gpValue: 390, x: 604, z: -822, variantColor: 0x059669, activeSchedule: 'day', isAggressivePredator: false },
      { category: 'other_insects', subType: 'spider', displayName: '東北鍾乳洞の盲目グモ', requiredStage: 2, bodyLength: 0.042, gpValue: 65, x: 560, z: -825, forceUnderground: true, ugY: -9.0, activeSchedule: 'all', isAggressivePredator: false },
      { category: 'small_animals', subType: 'frog', displayName: '東北鍾乳洞の湧水ガエル', requiredStage: 3, bodyLength: 0.18, gpValue: 105, x: 560, z: -768, forceUnderground: true, ugY: -9.0, variantColor: 0x10b981, activeSchedule: 'all', isAggressivePredator: false },

      // 関東・横浜みなとみらい (kanto): 臨海高層街・赤レンガ
      { category: 'small_animals', subType: 'bird', displayName: '横浜港のカモメ', requiredStage: 3, bodyLength: 0.36, gpValue: 135, x: 78, z: 515, variantColor: 0xf1f5f9, activeSchedule: 'day', isAggressivePredator: false },
      { category: 'small_animals', subType: 'crab', displayName: '横浜赤レンガ・埠頭ガニ', requiredStage: 3, bodyLength: 0.15, gpValue: 95, x: 35, z: 522, variantColor: 0xea580c, activeSchedule: 'all', isAggressivePredator: false },
      { category: 'humans', subType: 'human', displayName: '横浜みなとみらい観光客', requiredStage: 4, bodyLength: 1.68, gpValue: 380, x: 54, z: 482, variantColor: 0x0284c7, activeSchedule: 'all', isAggressivePredator: false },
      { category: 'humans', subType: 'cat', displayName: '横浜港の波止場猫', requiredStage: 4, bodyLength: 0.52, gpValue: 250, x: 84, z: 488, variantColor: 0x94a3b8, activeSchedule: 'all', isAggressivePredator: true },

      // 中部 (chubu): 富士山・日本アルプス・立山連峰・名古屋城＋山岳鍾乳洞
      { category: 'other_insects', subType: 'dragonfly', displayName: '富士山麓アキアカネ', requiredStage: 2, bodyLength: 0.044, gpValue: 58, x: -420, z: 295, activeSchedule: 'day', isAggressivePredator: false },
      { category: 'other_insects', subType: 'beetle', displayName: '日本アルプス高山甲虫', requiredStage: 2, bodyLength: 0.056, gpValue: 70, x: -690, z: -15, activeSchedule: 'all', isAggressivePredator: false },
      { category: 'small_animals', subType: 'mouse', displayName: '立山連峰の高山野ネズミ', requiredStage: 3, bodyLength: 0.19, gpValue: 108, x: -805, z: -260, variantColor: 0xd6d3d1, activeSchedule: 'all', isAggressivePredator: false },
      { category: 'small_animals', subType: 'bird', displayName: '名古屋城のドバト', requiredStage: 3, bodyLength: 0.32, gpValue: 125, x: -964, z: 278, variantColor: 0x94a3b8, activeSchedule: 'day', isAggressivePredator: false },
      { category: 'humans', subType: 'human', displayName: '名古屋城の観光客', requiredStage: 4, bodyLength: 1.71, gpValue: 390, x: -996, z: 282, variantColor: 0xd97706, activeSchedule: 'day', isAggressivePredator: false },
      { category: 'other_insects', subType: 'spider', displayName: '中部山岳鍾乳洞の洞窟グモ', requiredStage: 2, bodyLength: 0.048, gpValue: 70, x: -920, z: 236, forceUnderground: true, ugY: -9.0, activeSchedule: 'all', isAggressivePredator: false },
      { category: 'small_animals', subType: 'frog', displayName: '中部鍾乳洞の伏流水ガエル', requiredStage: 3, bodyLength: 0.17, gpValue: 102, x: -918, z: 292, forceUnderground: true, ugY: -9.0, variantColor: 0x22c55e, activeSchedule: 'all', isAggressivePredator: false },

      // 関西 (kansai): 琵琶湖・京都五重塔・大阪城・通天閣・神戸ポートタワー＋関西地下排水路
      { category: 'other_insects', subType: 'dragonfly', displayName: '琵琶湖オオヤマトンボ', requiredStage: 2, bodyLength: 0.072, gpValue: 78, x: -1245, z: 162, activeSchedule: 'day', isAggressivePredator: false },
      { category: 'small_animals', subType: 'frog', displayName: '琵琶湖トノサマガエル', requiredStage: 3, bodyLength: 0.18, gpValue: 102, x: -1278, z: 168, variantColor: 0x4ade80, activeSchedule: 'all', isAggressivePredator: false },
      { category: 'other_insects', subType: 'spider', displayName: '京都五重塔のジョロウグモ', requiredStage: 2, bodyLength: 0.046, gpValue: 64, x: -1402, z: 238, activeSchedule: 'all', isAggressivePredator: false },
      { category: 'small_animals', subType: 'bird', displayName: '大阪城公園のハト', requiredStage: 3, bodyLength: 0.34, gpValue: 128, x: -1505, z: 398, variantColor: 0x64748b, activeSchedule: 'day', isAggressivePredator: false },
      { category: 'humans', subType: 'human', displayName: '通天閣・新世界の歩行者', requiredStage: 4, bodyLength: 1.72, gpValue: 400, x: -1562, z: 492, variantColor: 0xf97316, activeSchedule: 'all', isAggressivePredator: false },
      { category: 'humans', subType: 'cat', displayName: '大阪城の三毛野良猫', requiredStage: 4, bodyLength: 0.54, gpValue: 260, x: -1535, z: 365, variantColor: 0xf59e0b, activeSchedule: 'all', isAggressivePredator: true },
      { category: 'small_animals', subType: 'bird', displayName: '神戸港のウミネコ', requiredStage: 3, bodyLength: 0.36, gpValue: 132, x: -1688, z: 446, variantColor: 0xf8fafc, activeSchedule: 'day', isAggressivePredator: false },
      { category: 'small_animals', subType: 'mouse', displayName: '関西地下排水路のドブネズミ', requiredStage: 3, bodyLength: 0.25, gpValue: 122, x: -1536, z: 412, forceUnderground: true, ugY: -9.5, variantColor: 0x475569, activeSchedule: 'all', isAggressivePredator: true },
      { category: 'other_insects', subType: 'ant', displayName: '関西地下暗渠の巨大アリ', requiredStage: 2, bodyLength: 0.038, gpValue: 55, x: -1536, z: 470, forceUnderground: true, ugY: -9.5, activeSchedule: 'all', isAggressivePredator: false },

      // 中国 (chugoku): 瀬戸内海の島々・原爆ドーム・宮島の大鳥居＋カルスト鍾乳洞
      { category: 'small_animals', subType: 'bird', displayName: '瀬戸内海カモメ', requiredStage: 3, bodyLength: 0.35, gpValue: 130, x: -1968, z: 646, variantColor: 0xf8fafc, activeSchedule: 'day', isAggressivePredator: false },
      { category: 'small_animals', subType: 'crab', displayName: '宮島干潟のシオマネキ風カニ', requiredStage: 3, bodyLength: 0.14, gpValue: 96, x: -2274, z: 572, variantColor: 0xfb923c, activeSchedule: 'all', isAggressivePredator: false },
      { category: 'other_insects', subType: 'dragonfly', displayName: '宮島沿岸ギンヤンマ', requiredStage: 2, bodyLength: 0.066, gpValue: 72, x: -2298, z: 542, activeSchedule: 'day', isAggressivePredator: false },
      { category: 'humans', subType: 'human', displayName: '広島市街の歩行者', requiredStage: 4, bodyLength: 1.69, gpValue: 380, x: -2165, z: 468, variantColor: 0x3b82f6, activeSchedule: 'day', isAggressivePredator: false },
      { category: 'other_insects', subType: 'spider', displayName: '中国カルスト鍾乳洞グモ', requiredStage: 2, bodyLength: 0.046, gpValue: 66, x: -2211, z: 472, forceUnderground: true, ugY: -9.0, activeSchedule: 'all', isAggressivePredator: false },
      { category: 'small_animals', subType: 'mouse', displayName: 'カルスト洞窟ネズミ', requiredStage: 3, bodyLength: 0.22, gpValue: 112, x: -2211, z: 526, forceUnderground: true, ugY: -9.0, variantColor: 0x78716c, activeSchedule: 'all', isAggressivePredator: false },

      // 四国 (shikoku): 鳴門の渦・四国山地・松山城＋防空壕跡地下坑道
      { category: 'other_insects', subType: 'mantis', displayName: '四国山地オオカマキリ', requiredStage: 2, bodyLength: 0.088, gpValue: 80, x: -1802, z: 912, activeSchedule: 'day', isAggressivePredator: false },
      { category: 'other_insects', subType: 'beetle', displayName: '四国深山カブトムシ', requiredStage: 2, bodyLength: 0.062, gpValue: 74, x: -1838, z: 958, activeSchedule: 'night', isAggressivePredator: false },
      { category: 'small_animals', subType: 'crab', displayName: '鳴門海峡の荒磯ガニ', requiredStage: 3, bodyLength: 0.16, gpValue: 100, x: -1566, z: 756, variantColor: 0xef4444, activeSchedule: 'all', isAggressivePredator: false },
      { category: 'humans', subType: 'cat', displayName: '松山城の城山野良猫', requiredStage: 4, bodyLength: 0.52, gpValue: 255, x: -2008, z: 878, variantColor: 0x475569, activeSchedule: 'all', isAggressivePredator: true },
      { category: 'other_insects', subType: 'spider', displayName: '四国防空壕跡の坑道グモ', requiredStage: 2, bodyLength: 0.050, gpValue: 70, x: -1990, z: 860, forceUnderground: true, ugY: -8.5, activeSchedule: 'all', isAggressivePredator: false },
      { category: 'small_animals', subType: 'mouse', displayName: '防空壕跡の地下ネズミ', requiredStage: 3, bodyLength: 0.23, gpValue: 116, x: -1990, z: 916, forceUnderground: true, ugY: -8.5, variantColor: 0x52525b, activeSchedule: 'all', isAggressivePredator: true },

      // 九州 (kyushu): 福岡タワー・熊本城・阿蘇カルデラ・桜島＋地方排水路＆溶岩洞
      { category: 'small_animals', subType: 'bird', displayName: '博多湾・福岡タワーのカモメ', requiredStage: 3, bodyLength: 0.36, gpValue: 135, x: -2766, z: 738, variantColor: 0xf8fafc, activeSchedule: 'day', isAggressivePredator: false },
      { category: 'humans', subType: 'human', displayName: '福岡海浜の観光客', requiredStage: 4, bodyLength: 1.72, gpValue: 390, x: -2796, z: 735, variantColor: 0x0ea5e9, activeSchedule: 'all', isAggressivePredator: false },
      { category: 'other_insects', subType: 'mantis', displayName: '阿蘇カルデラ草原カマキリ', requiredStage: 2, bodyLength: 0.085, gpValue: 78, x: -2605, z: 1045, activeSchedule: 'day', isAggressivePredator: false },
      { category: 'other_insects', subType: 'beetle', displayName: '桜島・火山麓カブトムシ', requiredStage: 2, bodyLength: 0.064, gpValue: 76, x: -2742, z: 1412, activeSchedule: 'all', isAggressivePredator: false },
      { category: 'humans', subType: 'cat', displayName: '熊本城石垣の黒猫', requiredStage: 4, bodyLength: 0.54, gpValue: 265, x: -2825, z: 1058, variantColor: 0x1e293b, activeSchedule: 'all', isAggressivePredator: true },
      { category: 'other_insects', subType: 'spider', displayName: '九州溶岩洞の玄武岩グモ', requiredStage: 2, bodyLength: 0.052, gpValue: 72, x: -2810, z: 1002, forceUnderground: true, ugY: -9.0, activeSchedule: 'all', isAggressivePredator: false },
      { category: 'small_animals', subType: 'mouse', displayName: '九州地下排水路ネズミ', requiredStage: 3, bodyLength: 0.24, gpValue: 118, x: -2810, z: 1056, forceUnderground: true, ugY: -9.0, variantColor: 0x57534e, activeSchedule: 'all', isAggressivePredator: true },

      // 沖縄 (okinawa): 首里城・珊瑚礁の浅瀬・琉球岬＋琉球石灰岩鍾乳洞
      { category: 'other_insects', subType: 'beetle', displayName: 'オキナワカブト（亜熱帯）', requiredStage: 2, bodyLength: 0.068, gpValue: 82, x: -2746, z: 2078, activeSchedule: 'all', isAggressivePredator: false },
      { category: 'other_insects', subType: 'dragonfly', displayName: '琉球亜熱帯ヤンマ', requiredStage: 2, bodyLength: 0.076, gpValue: 84, x: -2618, z: 2145, activeSchedule: 'day', isAggressivePredator: false },
      { category: 'small_animals', subType: 'crab', displayName: '沖縄珊瑚礁の大型ヤシガニ風', requiredStage: 3, bodyLength: 0.28, gpValue: 145, x: -2904, z: 2152, variantColor: 0x7c3aed, activeSchedule: 'all', isAggressivePredator: true },
      { category: 'small_animals', subType: 'bird', displayName: '沖縄珊瑚礁のアジサシ海鳥', requiredStage: 3, bodyLength: 0.34, gpValue: 130, x: -2935, z: 2124, variantColor: 0xe0f2fe, activeSchedule: 'day', isAggressivePredator: false },
      { category: 'humans', subType: 'human', displayName: '首里城の観光客', requiredStage: 4, bodyLength: 1.68, gpValue: 385, x: -2776, z: 2082, variantColor: 0xef4444, activeSchedule: 'day', isAggressivePredator: false },
      { category: 'small_animals', subType: 'frog', displayName: '琉球鍾乳洞の亜熱帯ガエル', requiredStage: 3, bodyLength: 0.16, gpValue: 108, x: -2760, z: 2090, forceUnderground: true, ugY: -8.5, variantColor: 0x2dd4bf, activeSchedule: 'all', isAggressivePredator: false },
      { category: 'other_insects', subType: 'spider', displayName: '琉球鍾乳洞のオオアシダカグモ', requiredStage: 2, bodyLength: 0.062, gpValue: 78, x: -2760, z: 2145, forceUnderground: true, ugY: -8.5, activeSchedule: 'all', isAggressivePredator: false }
    ];

    for (const sp of regionalSpecs) {
      this.spawnEntity(sp);
    }
  }

  _getInsectShortName(speciesId) {
    return INSECT_SPECIES[speciesId]?.shortName || '昆虫';
  }

  isHostile(ent) {
    if (ent.subType === 'exterminator' || ent.isNamedBoss) return true;
    if (!ent.isAggressivePredator) return false;
    if (ent.isUnderground) return true;
    return isInDangerZone(ent.homeX, ent.homeZ);
  }

  spawnEntity(cfg) {
    const isInsect = Boolean(INSECT_SPECIES[cfg.subType]);
    let meshRoot;
    if (isInsect) {
      const m = createInsectModel(cfg.subType, { isPrey: true });
      meshRoot = m.root;
    } else {
      meshRoot = createCreaturePrimitiveModel(cfg.subType, cfg.variantColor);
    }

    const worldScale = bodyLengthToWorldScale(cfg.bodyLength);
    meshRoot.scale.setScalar(worldScale);

    // 足元の状態リング（緑＝捕食可能、黄＝スタン／足止め、赤＝危険格上）
    const ringGeo = new THREE.RingGeometry(0.68, 0.85, 16);
    ringGeo.rotateX(-Math.PI * 0.5);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x22ff66,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.75
    });
    const statusRing = new THREE.Mesh(ringGeo, ringMat);
    statusRing.position.y = 0.06;
    meshRoot.add(statusRing);

    let bossRing = null;
    if (cfg.isNamedBoss) {
      const bossGeo = new THREE.RingGeometry(0.92, 1.08, 20);
      bossGeo.rotateX(-Math.PI * 0.5);
      const bossMat = new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85
      });
      bossRing = new THREE.Mesh(bossGeo, bossMat);
      bossRing.position.y = 0.07;
      meshRoot.add(bossRing);
    }

    let initY = 0;
    if (cfg.forceUnderground) {
      const ugBox = this.worldManager?.getUndergroundBoxAt
        ? this.worldManager.getUndergroundBoxAt(cfg.x, cfg.z, 2.0)
        : null;
      initY = cfg.ugY ?? (ugBox ? ugBox.floorY : -8.0);
    } else if (cfg.forceInsideCar) {
      initY = 1.15;
    } else if (this.worldManager) {
      initY = this.worldManager.getGroundHeightAt(cfg.x, cfg.z, 0, worldScale, false);
    }

    meshRoot.position.set(cfg.x, initY, cfg.z);
    this.scene.add(meshRoot);

    const chunk = this.worldManager ? this.worldManager.getChunkAt(cfg.x, cfg.z) : null;
    const initialStreamState = chunk ? chunk.state : 'NEAR';
    meshRoot.visible = initialStreamState === 'NEAR';

    const initialYaw =
      cfg.roadAxis === 'x'
        ? (Math.random() < 0.5 ? Math.PI * 0.5 : -Math.PI * 0.5)
        : cfg.roadAxis === 'z'
        ? (Math.random() < 0.5 ? 0 : Math.PI)
        : Math.random() * Math.PI * 2;

    const isBossPrey = !!cfg.isNamedBoss || ['cat', 'dog', 'human', 'exterminator'].includes(cfg.subType);
    const baseMaxHp = cfg.maxPreyHp || (
      cfg.category === 'same_species'
        ? 36
        : cfg.category === 'other_insects'
        ? 64
        : isBossPrey
        ? cfg.subType === 'exterminator'
          ? 320
          : cfg.subType === 'human'
          ? 260
          : 210
        : cfg.category === 'small_animals'
        ? 105
        : cfg.category === 'cars'
        ? 280
        : 420
    );

    const entity = {
      ...cfg,
      isUnderground: !!cfg.forceUnderground,
      mesh: meshRoot,
      statusRing,
      bossRing,
      worldScale,
      position: meshRoot.position,
      homeX: cfg.x,
      homeZ: cfg.z,
      homeY: initY,
      chunkKey: chunk ? chunk.key : '0_0',
      streamedState: initialStreamState,
      yaw: initialYaw,
      alive: true,
      respawnTimer: 0,
      stunnedTimer: 0,
      trappedTimer: 0,
      poisonTimer: 0,
      poisonDps: 0,
      parasitizedTimer: 0,
      isSleeping: false,
      wanderTimer: Math.random() * 3,
      // §5-1 獲物の状態機械（無警戒 → 警戒 → 逃走 → 追い詰め → 負傷 → 死）と格闘ステータス
      isBossPrey,
      isNamedBoss: !!cfg.isNamedBoss,
      _encounterCutinShown: false,
      maxPreyHp: baseMaxHp,
      preyHp: baseMaxHp,
      huntState: 'unaware',
      alertness: 0,
      inCombatWithPlayer: false,
      restraintType: null,
      restraintTimer: 0,
      counterAttackTimer: isBossPrey ? 0.95 : 1.35,
      bossPhase: 1,
      huntStartedAt: null,
      huntElapsedSec: 0,
      wasAmbushStruck: false,
      killedWithHuntStyle: false,
      eatenInSafeCover: false,
      wasDraggedToSafety: false,
      isBeingFedOn: false,
      trailNodes: [],
      trailDropTimer: 0,
      // R1 破壊全面化: Stage 7 における車両の段階ダメージ・破壊・残骸持続ステータス
      vehicleMaxHp:
        cfg.category === 'cars'
          ? 110
          : cfg.category === 'trucks'
          ? (cfg.bodyLength >= 20 ? 240 : 180)
          : 0,
      vehicleHp:
        cfg.category === 'cars'
          ? 110
          : cfg.category === 'trucks'
          ? (cfg.bodyLength >= 20 ? 240 : 180)
          : 0,
      vehicleState: 'pristine', // 'pristine' | 'cracked' | 'collapsed'
      vehicleWreckTimer: 0,
      vehicleDestructionStyle: null,
      vehicleHitCount: 0,
      vehicleDestroyedByCascade: false,
      _vehicleCrackedTilt: 0,
      _destructId: `veh_${this.entities.length + 1}`
    };

    this.entities.push(entity);
    return entity;
  }

  /**
   * §5-4 & Phase 1 (§4) 一体設計：
   * 視界（前方視界コーン＋木/茂み/ビル遮蔽＋樹冠下/森/地下隠蔽）＋ 音（速度段階×地面材質）＋ 匂い（捕食中・死骸・負傷）の複合検知判定
   */
  evaluateDetection(ent, player, stealthOverride = null) {
    const pPos = player.position;
    const dx = pPos.x - ent.position.x;
    const dz = pPos.z - ent.position.z;
    const dy = pPos.y - ent.position.y;
    const distXZ = Math.hypot(dx, dz);

    // 1. 地上階層と地下階層が異なる場合は原則検知不可（UPDATE_1122 §1-4, §2, §3）
    if (Boolean(player.isUnderground) !== Boolean(ent.isUnderground)) {
      return {
        canDetect: false,
        detectRange: 0,
        visionDetectRange: 0,
        soundDetectRange: 0,
        scentDetectRange: 0,
        detectedByVision: false,
        detectedBySound: false,
        detectedByScent: false,
        inVisionCone: false,
        facingDot: -1,
        baseRange: 0,
        distXZ: Number(distXZ.toFixed(2)),
        isStealthed: true,
        inForest: false,
        underCanopy: false,
        isOccluded: true,
        blockerType: 'layer',
        layerMismatch: true
      };
    }

    const stealth =
      stealthOverride ||
      (player.getStealthState
        ? player.getStealthState(this.worldManager)
        : { isStealthed: false, stealthFactor: 0, isExposed: true });

    const zone = this.worldManager?.getCurrentZone ? this.worldManager.getCurrentZone(pPos) : null;
    const zoneId = zone ? zone.id : '';
    const inForest =
      zoneId === 'north_forest' ||
      zoneId === 'inokashira' ||
      zoneId === 'park_grass' ||
      (zone?.name && (zone.name.includes('森林') || zone.name.includes('森')));
    const underCanopy = !!(
      this.worldManager?.isUnderTreeCanopy && this.worldManager.isUnderTreeCanopy(pPos.x, pPos.z, pPos.y)
    );
    const los = this.worldManager?.checkLineOfSightOcclusion
      ? this.worldManager.checkLineOfSightOcclusion(
          ent.position.x,
          ent.position.z,
          pPos.x,
          pPos.z,
          ent.position.y,
          pPos.y
        )
      : { occluded: false, blockerType: null };

    // 視界コーン判定（正面 +1.0 〜 背後 -1.0）
    const entYaw = ent.yaw || 0;
    const entFwdX = Math.sin(entYaw);
    const entFwdZ = Math.cos(entYaw);
    const toPlayerX = distXZ > 0.001 ? dx / distXZ : 0;
    const toPlayerZ = distXZ > 0.001 ? dz / distXZ : 1;
    const facingDot = entFwdX * toPlayerX + entFwdZ * toPlayerZ;

    const isHumanOrCar =
      ent.category === 'humans' ||
      ent.category === 'cars' ||
      ent.category === 'trucks' ||
      ent.subType === 'human' ||
      ent.subType === 'exterminator' ||
      ent.subType === 'car' ||
      ent.subType === 'truck' ||
      (ent.speciesId && (ent.speciesId === 'human' || ent.speciesId === 'car' || ent.speciesId === 'truck')) ||
      (ent.id &&
        (ent.id.includes('human') ||
          ent.id.includes('car') ||
          ent.id.includes('taxi') ||
          ent.id.includes('truck') ||
          ent.id.includes('bus')));

    const isPet =
      ent.subType === 'cat' ||
      ent.subType === 'dog' ||
      (ent.speciesId && (ent.speciesId === 'cat' || ent.speciesId === 'dog')) ||
      (ent.id && (ent.id.includes('cat') || ent.id.includes('dog')));

    // 視界コーン角度（人間は約120度正面コーン、ペットは150度、複眼昆虫・鳥は200度）
    const coneCosThreshold = isHumanOrCar ? 0.15 : isPet ? -0.10 : -0.25;
    const inVisionCone = facingDot >= coneCosThreshold;

    // 天候による視界係数
    const weatherId = this.worldManager?.currentWeatherId || 'clear';
    const weatherVisionMult = SURVIVAL_CONFIG.weatherTypes[weatherId]?.visionMult || 1.0;

    // プレイヤーの現在の足音ノイズ (0..100) と匂い (0..100)
    const noiseLevel = player.currentNoiseLevel || 0;
    const scentLevel = player.currentScentLevel || 10;

    let baseRange = 14;
    let visionDetectRange = 0;
    let soundDetectRange = 0;
    let scentDetectRange = 0;

    if (isHumanOrCar) {
      baseRange = player.worldScale < 1.0 ? 4.2 : Math.max(16, ent.worldScale * 8.5);
      // 人間・車両（Phase 1 §4 仕様完全統合）：
      // - 木・茂み・ビル等の遮蔽物で視線が遮られている場合は視覚検知 0
      // - 森・樹冠下・草むら・地下・排水溝・壁面等の隠蔽状態では原則検知不可（detectRange = 0）
      if (los.occluded || stealth.isStealthed || inForest || underCanopy || player.isUnderground) {
        visionDetectRange = 0;
        // ただし明示的に疾走(sprint)で大きな足音を立てた場合（>65）のみ、遮蔽物越しでも気配音として短距離検知
        if (player.activeMovementModeId === 'sprint' && noiseLevel >= 65 && !player.isUnderground && !inForest) {
          soundDetectRange = (noiseLevel / 100) * 8.5;
        } else {
          soundDetectRange = 0;
        }
      } else {
        // 開けた露出場所：至近距離(4.2m以内)は全方位気配で気づき、それ以遠は視界コーン内なら遠くまで見え、背後死角なら視界距離40%に短縮
        const coneMod = distXZ <= 4.2 || inVisionCone ? 1.0 : 0.42;
        visionDetectRange = baseRange * coneMod * weatherVisionMult;
        // 開けた道路での足音検知（疾走時は遠くまで足音が響く、忍び歩き時は極小）
        soundDetectRange = (noiseLevel / 100) * Math.max(10.5, baseRange * 0.95);
      }
      scentDetectRange = 0; // 人間は匂いでは昆虫を検知しない
    } else if (isPet) {
      // 猫・犬：鋭い聴覚と嗅覚で隠蔽・遮蔽を部分貫通
      baseRange = Math.max(18, ent.worldScale * 9.5);
      const coneMod = inVisionCone ? 1.0 : 0.48;
      if (stealth.isStealthed || inForest || underCanopy) {
        visionDetectRange = Math.max(5.8, ent.worldScale * 3.6) * (inVisionCone ? 1.0 : 0.72);
      } else {
        visionDetectRange = baseRange * coneMod * weatherVisionMult;
      }
      if (los.occluded) {
        visionDetectRange *= 0.78;
      }
      soundDetectRange = (noiseLevel / 100) * Math.max(16.5, ent.worldScale * 8.8);
      // 捕食中や死骸運搬中（scentLevel >= 60）は遠くから匂いを嗅ぎつけて接近！
      scentDetectRange =
        scentLevel >= 25
          ? (scentLevel / 100) * Math.max(20.0, ent.worldScale * 10.5)
          : Math.max(5.8, ent.worldScale * 3.4);
    } else {
      // 昆虫・小動物・鳥（獲物および野生捕食者）：
      // 視界コーン＋遮蔽＋隠蔽＋足音（忍び歩き vs 疾走の差が直結）＋捕食中の匂い
      baseRange = Math.max(12.5, ent.worldScale * 9.0);
      const stealthMod = stealth.isStealthed ? 1.0 - Math.min(0.68, stealth.stealthFactor * 0.34) : 1.0;
      const losMod = los.occluded ? 0.38 : 1.0;
      const coneMod = inVisionCone ? 1.0 : 0.35; // 背後死角から近づけば視界距離は35%に縮小！
      visionDetectRange = baseRange * stealthMod * losMod * coneMod * weatherVisionMult;

      // 足音検知：忍び歩き(noiseLevel ~5)なら ~0.8m で気づかれないが、疾走(noiseLevel ~70)なら ~12.5m 先から遮蔽物越しでも音で気づかれる！
      soundDetectRange = (noiseLevel / 100) * Math.max(15.5, baseRange * 1.18);

      // 匂い検知：捕食中(isFeeding)や死骸運搬中(draggingEntity)は周囲の肉食昆虫・鳥・ネズミが匂いで察知
      const canSmellPrey = ent.isAggressivePredator || ent.bodyLength > player.bodyLength * 0.9;
      scentDetectRange =
        canSmellPrey && scentLevel >= 30 ? (scentLevel / 100) * Math.max(18.0, baseRange * 1.25) : 0;
    }

    const detectedByVision = distXZ < visionDetectRange;
    const detectedBySound = distXZ < soundDetectRange;
    const detectedByScent = distXZ < scentDetectRange;
    const detectRange = Math.max(visionDetectRange, soundDetectRange, scentDetectRange);
    const canDetect = detectedByVision || detectedBySound || detectedByScent;

    return {
      canDetect,
      detectRange: Number(detectRange.toFixed(2)),
      visionDetectRange: Number(visionDetectRange.toFixed(2)),
      soundDetectRange: Number(soundDetectRange.toFixed(2)),
      scentDetectRange: Number(scentDetectRange.toFixed(2)),
      detectedByVision,
      detectedBySound,
      detectedByScent,
      inVisionCone,
      facingDot: Number(facingDot.toFixed(2)),
      noiseLevel,
      scentLevel,
      baseRange: Number(baseRange.toFixed(2)),
      distXZ: Number(distXZ.toFixed(2)),
      isStealthed: stealth.isStealthed,
      stealthReason: stealth.reason,
      inForest,
      underCanopy,
      isOccluded: los.occluded,
      blockerType: los.blockerType,
      blockerName: los.blockerName || null,
      layerMismatch: false
    };
  }

  canPlayerEat(player, ent, bonusSizeAllowance = 1.0, isSpecialAttack = false) {
    if (!ent.alive) return false;
    if (ent.vehicleState === 'collapsed') return false;
    // スタンまたはクモの巣拘束中は+1ステージ格上まで捕食可能
    const isStunnedOrTrapped = ent.stunnedTimer > 0 || ent.trappedTimer > 0;
    const stageAllowance = isStunnedOrTrapped || isSpecialAttack ? 1 : 0;

    if (player.stageObj.stage + stageAllowance < ent.requiredStage) {
      return false;
    }
    // 体長倍率判定
    const maxAllowedLength = player.bodyLength * (isStunnedOrTrapped ? 1.85 : 1.15) * bonusSizeAllowance;
    return ent.bodyLength <= maxAllowedLength;
  }

  performMantisSlash(player, onEventText) {
    return this.performConeSlash(player, onEventText, {
      reachMult: player.spec.ability.reachMultiplier || 3.4,
      bonusSizeAllowance: player.spec.ability.bonusSizeAllowance || 1.65,
      slashDmgBase: 95,
      restraintType: 'grappled'
    });
  }

  /**
   * 斬撃・大顎つかみ系能力の共通コーン判定（カマキリ・サムライアリ・ハキリアリ・グンタイアリ）
   */
  performConeSlash(player, onEventText, opts = {}) {
    const forwardX = Math.sin(player.yaw);
    const forwardZ = Math.cos(player.yaw);
    const reach = Math.max(3.2, player.worldScale * (opts.reachMult || 3.0));
    const bonusAllowance = opts.bonusSizeAllowance || player.spec.ability.bonusSizeAllowance || 1.5;
    const slashDmgBase = opts.slashDmgBase || 95;
    const restraintType = opts.restraintType || 'grappled';
    let count = 0;

    for (const ent of this.entities) {
      if (!ent.alive) continue;
      if (Boolean(ent.isUnderground) !== Boolean(player.isUnderground)) continue;
      const dx = ent.position.x - player.position.x;
      const dz = ent.position.z - player.position.z;
      const dy = Math.abs(ent.position.y - player.position.y);
      const dist = Math.hypot(dx, dz);
      if (dist > reach + ent.worldScale * 0.8 || dy > Math.max(3.0, player.worldScale * 2.2)) {
        continue;
      }

      const dot = (dx * forwardX + dz * forwardZ) / Math.max(0.001, dist);
      if (dot > 0.15) {
        if (this.canPlayerEat(player, ent, bonusAllowance, true)) {
          if (!ent.huntStartedAt) ent.huntStartedAt = performance.now();
          if (ent.huntState === 'unaware') ent.wasAmbushStruck = true;
          ent.restraintType = restraintType;
          ent.restraintTimer = 3.6;
          ent.killedWithHuntStyle = true;
          const slashDmg = ent.isBossPrey ? Math.min(ent.maxPreyHp * 0.44, slashDmgBase + 20) : slashDmgBase;
          ent.preyHp = Math.max(0, ent.preyHp - slashDmg);
          if (ent.preyHp <= 0) {
            ent.huntState = 'dead';
            ent.inCombatWithPlayer = false;
            const t = computePredationTiming(player, ent);
            if (t.instantEat || (player.stageObj.stage >= 7 && ent.bodyLength < player.bodyLength * 0.25)) {
              this._consumeEntity(player, ent, onEventText, null, true, { isBatchSuction: t.instantEat });
            } else {
              player.startFeeding(ent, onEventText);
            }
          } else {
            ent.huntState = 'wounded';
            ent.inCombatWithPlayer = true;
            player.grapplingTarget = ent;
          }
          count++;
        } else {
          ent.stunnedTimer = 3.0;
        }
      }
    }
    return count;
  }

  /**
   * ヒアリ：周囲の獲物に神経毒を注入（継続毒ダメージ＋大幅減速）
   */
  performVenomSting(player, onEventText) {
    const ab = player.spec.ability;
    const reach = Math.max(3.0, player.worldScale * 2.8);
    let count = 0;
    for (const ent of this.entities) {
      if (!ent.alive) continue;
      if (Boolean(ent.isUnderground) !== Boolean(player.isUnderground)) continue;
      const dist = Math.hypot(ent.position.x - player.position.x, ent.position.z - player.position.z);
      if (dist > reach + ent.worldScale * 0.8) continue;
      ent.poisonTimer = Math.max(ent.poisonTimer || 0, ab.poisonDuration || 5.5);
      ent.poisonDps = Math.max(ent.poisonDps || 0, ab.poisonDps || 18);
      ent.trappedTimer = Math.max(ent.trappedTimer, 3.2);
      ent.killedWithHuntStyle = true;
      if (!ent.huntStartedAt) ent.huntStartedAt = performance.now();
      if (this.canPlayerEat(player, ent, ab.bonusSizeAllowance || 1.45, true)) {
        ent.preyHp = Math.max(1, ent.preyHp - 28);
        ent.huntState = 'wounded';
      } else {
        ent.stunnedTimer = Math.max(ent.stunnedTimer, 2.2);
      }
      count++;
    }
    if (count > 0 && this.juiceManager) {
      this.juiceManager.spawnPredationBurst(player.position, player.worldScale, 16, [0xff5522, 0xfacc15]);
    }
    return count;
  }

  /**
   * エメラルドゴキブリバチ：脳神経へ毒針を撃ち込み麻痺・従属化（寄生ステート）
   */
  performParasiteSting(player, onEventText) {
    const ab = player.spec.ability;
    const reach = Math.max(3.8, player.worldScale * 3.4);
    let count = 0;
    for (const ent of this.entities) {
      if (!ent.alive) continue;
      if (Boolean(ent.isUnderground) !== Boolean(player.isUnderground)) continue;
      const dist = Math.hypot(ent.position.x - player.position.x, ent.position.z - player.position.z);
      if (dist > reach + ent.worldScale * 0.8) continue;
      ent.parasitizedTimer = Math.max(ent.parasitizedTimer || 0, 6.0);
      ent.poisonTimer = Math.max(ent.poisonTimer || 0, ab.poisonDuration || 6.0);
      ent.poisonDps = Math.max(ent.poisonDps || 0, ab.poisonDps || 14);
      ent.stunnedTimer = Math.max(ent.stunnedTimer, 4.5);
      ent.trappedTimer = Math.max(ent.trappedTimer, 5.0);
      ent.restraintType = 'parasitized';
      ent.restraintTimer = Math.max(ent.restraintTimer, 4.5);
      ent.killedWithHuntStyle = true;
      if (!ent.huntStartedAt) ent.huntStartedAt = performance.now();
      if (this.canPlayerEat(player, ent, ab.bonusSizeAllowance || 1.75, true)) {
        ent.preyHp = Math.max(0, ent.preyHp - (ent.isBossPrey ? 75 : 65));
        if (ent.preyHp <= 0) {
          ent.huntState = 'dead';
          ent.inCombatWithPlayer = false;
          const t = computePredationTiming(player, ent);
          if (t.instantEat) {
            this._consumeEntity(player, ent, onEventText, null, true, { isBatchSuction: true });
          } else {
            player.startFeeding(ent, onEventText);
          }
        } else {
          ent.huntState = 'wounded';
        }
      }
      count++;
    }
    if (count > 0 && this.juiceManager) {
      this.juiceManager.spawnPredationBurst(player.position, player.worldScale, 18, [0x10b981, 0x38bdf8, 0xef4444]);
    }
    return count;
  }

  /**
   * ロード完了したGLBモデルで既存昆虫エンティティのメッシュを差し替える
   */
  rebuildInsectModels() {
    for (const ent of this.entities) {
      if (!INSECT_SPECIES[ent.subType] || !ent.mesh) continue;
      const oldMesh = ent.mesh;
      const parent = oldMesh.parent;
      const newModel = createInsectModel(ent.subType, { isPrey: true });
      const newRoot = newModel.root;
      newRoot.scale.copy(oldMesh.scale);
      newRoot.position.copy(oldMesh.position);
      newRoot.rotation.copy(oldMesh.rotation);
      newRoot.visible = oldMesh.visible;
      if (ent.statusRing) {
        newRoot.add(ent.statusRing);
      }
      if (ent.bossRing) {
        newRoot.add(ent.bossRing);
      }
      if (parent) {
        parent.remove(oldMesh);
        parent.add(newRoot);
      }
      ent.mesh = newRoot;
    }
  }

  /**
   * §5-1 段階制の狩りにおける「襲撃 (Ambush/Strike) → 格闘/拘束 (Grapple/Restrain) → 仕留め (Dead)」進行処理
   * 接触即死を廃止し、5種それぞれの狩りの型・獲物の抵抗と反撃・ボス戦段階を実行する
   */
  _engagePreyCombat(player, ent, dt, onEventText, onPlayerDead, camera = null) {
    const huntStyle = player.huntStyle || INSECT_HUNT_STYLES[player.speciesId] || INSECT_HUNT_STYLES.ant;
    const timing = computePredationTiming(player, ent);

    // 自分よりずっと小さい獲物（体長32%以下・非ボス）はほぼ一瞬で飲み込む
    if (timing.instantEat) {
      ent.huntState = 'dead';
      ent.inCombatWithPlayer = false;
      this._consumeEntity(player, ent, onEventText, camera, true, {
        isBatchSuction: Boolean(player.hasVacuumChomp?.())
      });
      return;
    }

    // すでに仕留められた死骸（huntState === 'dead'）の場合は捕食（Feeding）を開始または継続
    if (ent.huntState === 'dead') {
      if ((player.feedingCancelCooldown || 0) > 0) {
        return;
      }
      if (player.draggingEntity === ent) {
        // 引きずり運搬中で静止した場合はその場で捕食開始可能
        const pSpeed = Math.hypot(player.velocity.x, player.velocity.z);
        if (pSpeed < 0.25 && !player.isFeeding) {
          player.startFeeding(ent, onEventText);
        }
        return;
      }
      if (!player.isFeeding) {
        if (player.stageObj.stage >= 7 && (ent.bodyLength < player.bodyLength * 0.25 || player.isCharging() || player.isPouncing || player.abilityActiveTimer > 0)) {
          this._consumeEntity(player, ent, onEventText, camera, true);
        } else {
          player.startFeeding(ent, onEventText);
        }
      }
      return;
    }

    // 1. 初回接触＝襲撃（Ambush / Strike）
    if (!ent.inCombatWithPlayer) {
      ent.inCombatWithPlayer = true;
      if (!ent.huntStartedAt) {
        ent.huntStartedAt = performance.now();
      }
      const isAmbush = ent.huntState === 'unaware' || ent.isSleeping;
      if (isAmbush) {
        ent.wasAmbushStruck = true;
      }

      // 昆虫ごとの狩りの型（拘束タイプ）を適用
      ent.restraintType = huntStyle.restraintType;
      const isUsingAbility = player.isCharging() || player.isPouncing || player.abilityActiveTimer > 0 || ent.trappedTimer > 0;
      ent.restraintTimer = isUsingAbility ? huntStyle.duration : huntStyle.duration * 0.65;
      if (isUsingAbility) {
        ent.killedWithHuntStyle = true;
      }

      // アリの場合は噛みついた瞬間から引きずり可能
      if (player.speciesId === 'ant' && isAmbush) {
        ent.killedWithHuntStyle = true;
      }

      // やや小さい獲物（体長32〜50%・非ボス）は初撃で仕留めて高速捕食へ
      if (timing.singleStrikeKill) {
        ent.preyHp = 0;
        ent.huntState = 'dead';
        ent.inCombatWithPlayer = false;
        player.grapplingTarget = null;
        ent.mesh.rotation.z = Math.PI * 0.5;
        player.startFeeding(ent, onEventText);
        return;
      }

      // 初撃ダメージ計算（部位負傷・空腹・奇襲・能力補正）
      const mandibleMult = player.injuries?.mandibles ? SURVIVAL_CONFIG.injuryTypes.mandibles.attackMult : 1.0;
      const hungerMult = player.isStarving ? 0.65 : player.isHungry ? 0.82 : 1.0;
      let strikeDmg = 24 * mandibleMult * hungerMult * timing.grappleDpsMult;
      if (isAmbush) strikeDmg *= 1.65;
      if (isUsingAbility) strikeDmg *= 1.45;
      if (ent.isBossPrey) {
        // ボス級は硬く一撃では倒れない
        strikeDmg = Math.min(strikeDmg, ent.maxPreyHp * (ent.isNamedBoss ? 0.24 : 0.35));
      } else {
        // 同等サイズ以上の獲物は格闘/拘束フェーズを経由する
        strikeDmg = Math.min(strikeDmg, ent.maxPreyHp * 0.78);
      }

      ent.preyHp = Math.max(1, ent.preyHp - strikeDmg);
      ent.huntState = 'wounded';
      ent.alertness = 100;
      player.grapplingTarget = ent;

      // 初撃のヒットストップ・シェイク・火花パーティクル（手触りジュース）
      this.soundManager?.playAbility(player.speciesId);
      if (this.juiceManager) {
        this.juiceManager.triggerHitStop(0.05);
        this.juiceManager.triggerCameraShake(0.16, 0.18);
        this.juiceManager.spawnPredationBurst(ent.position, ent.worldScale * 0.7, 14, [0xfacc15, 0xf97316, 0xffffff]);
      }

      const ambushTag = isAmbush ? '【奇襲成功！】' : '【襲撃！】';
      onEventText?.(
        `⚔️${ambushTag}${ent.displayName} に「${huntStyle.name}」で組みついた！（獲物HP: ${Math.ceil(ent.preyHp)}/${ent.maxPreyHp}）`
      );
      return;
    }

    // 2. 継続格闘・拘束フェーズ（Grapple / Struggle）
    player.grapplingTarget = ent;
    ent.huntState = 'wounded';

    // 昆虫ごとの狩りの型の3D挙動演出
    const nowSec = performance.now() * 0.001;
    if (ent.restraintType === 'flipped') {
      // カブトムシ：ひっくり返して仰向けに押さえ込む（相手が暴れる）
      ent.mesh.rotation.z = Math.PI + Math.sin(nowSec * 36) * 0.26;
    } else if (ent.restraintType === 'grappled') {
      // カマキリ：両鎌で正面にロックして反撃を抑える
      ent.mesh.rotation.z = Math.sin(nowSec * 28) * 0.18;
      const holdDist = Math.max(0.7, (player.worldScale + ent.worldScale) * 0.36);
      ent.position.x = THREE.MathUtils.lerp(ent.position.x, player.position.x + Math.sin(player.yaw) * holdDist, 12 * dt);
      ent.position.z = THREE.MathUtils.lerp(ent.position.z, player.position.z + Math.cos(player.yaw) * holdDist, 12 * dt);
    } else if (ent.restraintType === 'webbed') {
      // クモ：粘着糸で拘束して時間勝負
      ent.trappedTimer = Math.max(ent.trappedTimer, ent.restraintTimer);
      ent.mesh.rotation.z = Math.sin(nowSec * 18) * 0.12;
    } else if (ent.restraintType === 'air_snatched') {
      // トンボ：空中で捕捉し、着地して仕留める
      if (player.isFlying() || player.position.y > 0.6) {
        ent.position.x = THREE.MathUtils.lerp(ent.position.x, player.position.x, 15 * dt);
        ent.position.z = THREE.MathUtils.lerp(ent.position.z, player.position.z, 15 * dt);
        ent.position.y = Math.max(0, player.position.y - player.worldScale * 0.35);
      }
      ent.mesh.rotation.z = Math.sin(nowSec * 30) * 0.25;
    } else if (ent.restraintType === 'bitten_drag') {
      // アリ：噛みついて引きずる
      ent.mesh.rotation.z = Math.sin(nowSec * 24) * 0.16;
    }

    // 格闘継続ダメージ（DPS）
    const mandibleMult = player.injuries?.mandibles ? SURVIVAL_CONFIG.injuryTypes.mandibles.attackMult : 1.0;
    const hungerMult = player.isStarving ? 0.65 : player.isHungry ? 0.82 : 1.0;
    const restrainedBonus = ent.restraintTimer > 0 || ent.stunnedTimer > 0 || ent.trappedTimer > 0 ? 1.32 : 0.85;
    const baseDps = ent.isBossPrey ? 56 : 42;
    const dps = baseDps * huntStyle.dpsMult * mandibleMult * hungerMult * restrainedBonus * timing.grappleDpsMult;
    ent.preyHp = Math.max(0, ent.preyHp - dps * dt);

    // 犬・猫・人間のボス戦3段階エスカレーション（§5-1）
    if (ent.isBossPrey) {
      const hpRatio = ent.preyHp / ent.maxPreyHp;
      if (hpRatio <= 0.66 && ent.bossPhase === 1) {
        ent.bossPhase = 2;
        if (this.societyManager) {
          // R2: 目撃者なしの犯行は通報されない原則を厳守し、視界内の目撃人間のみ通報開始
          this.societyManager.reportIncident({
            type: 'predation',
            pos: ent.position,
            player,
            preyManager: this,
            label: `${ent.displayName}への襲撃`,
            onEventText
          });
        } else {
          this.humanAlertHeat = Math.min(100, this.humanAlertHeat + 32);
        }
        // 周囲の仲間・人間が騒ぎに気づいて警戒・接近
        for (const other of this.entities) {
          if (!other.alive || other === ent || Boolean(other.isUnderground) !== Boolean(ent.isUnderground)) continue;
          const dOther = Math.hypot(other.position.x - ent.position.x, other.position.z - ent.position.z);
          if (dOther < 34) {
            other.alertness = Math.max(other.alertness, 85);
            if (other.huntState === 'unaware') other.huntState = 'alert';
          }
        }
        onEventText?.(
          `🚨【ボス格闘 第2段階】${ent.displayName} が激しく暴れて悲鳴・咆哮！周囲の警戒が急上昇！`
        );
      } else if (hpRatio <= 0.33 && ent.bossPhase === 2) {
        ent.bossPhase = 3;
        onEventText?.(
          `🔥【ボス格闘 最終段階】${ent.displayName} が死に物狂いの猛反撃！[Space] 固有能力で押さえ込んで仕留めろ！`
        );
      }
    }

    // 3. 格闘中の獲物からの反撃（プレイヤーも傷・部位負傷を負う §5-1, §5-2）
    const counterSpeedMult =
      ent.restraintTimer > 0 ? Math.max(0.2, 1.0 - huntStyle.counterReduction) : 1.0;
    ent.counterAttackTimer -= dt * counterSpeedMult;
    if (ent.counterAttackTimer <= 0 && ent.preyHp > 0) {
      ent.counterAttackTimer = ent.isBossPrey ? 1.05 : 1.35;
      const rawCounterDmg = ent.isBossPrey ? 18 : 7;
      const reducedDmg =
        ent.restraintTimer > 0
          ? Math.max(3, Math.round(rawCounterDmg * (1.0 - huntStyle.counterReduction * 0.65)))
          : rawCounterDmg;

      // 格闘中の反撃ダメージ（組討ちを継続できるようノックバックは最小限、部位負傷を付与）
      if (player.invincibleTimer <= 0) {
        player.hp = Math.max(8, player.hp - reducedDmg);
        player.invincibleTimer = 0.65;
        this.soundManager?.playHitDamage();
        this.juiceManager?.triggerCameraShake(0.18, 0.15);
        // ボス獲物との格闘または反撃蓄積で部位負傷（脚または顎/翅）が発生
        if (ent.isBossPrey || reducedDmg >= 7) {
          const partToInjure = player.isFlying() ? 'wings' : !player.injuries.legs ? 'legs' : 'mandibles';
          player.inflictPartInjury(partToInjure, onEventText);
        } else {
          onEventText?.(
            `💢【格闘反撃】${ent.displayName} が暴れて反撃！ HP -${reducedDmg}（${huntStyle.shortLabel}で抑え込め！）`
          );
        }
      }
    }

    // 4. 獲物のHPを削りきったら「死（dead）」状態へ遷移し、時間がかかる「捕食（Feeding）」フェーズへ！
    if (ent.preyHp <= 0) {
      ent.preyHp = 0;
      ent.huntState = 'dead';
      ent.inCombatWithPlayer = false;
      player.grapplingTarget = null;
      ent.mesh.rotation.z = Math.PI * 0.5;

      this.soundManager?.playHitDamage();
      if (this.juiceManager) {
        this.juiceManager.triggerHitStop(0.07);
        this.juiceManager.triggerCameraShake(0.22, 0.22);
      }

      // アリで移動キーを押している場合はそのまま引きずり運搬に、それ以外はその場で捕食開始（[G]キーでいつでも運搬切替可）
      // Stage 7 怪獣サイズでは極小獲物・突進中は立ち止まらず飲み込みながら暴走を継続する
      const pMoving = Math.hypot(player.velocity.x, player.velocity.z) > 1.8;
      if (player.stageObj.stage >= 7 && (ent.bodyLength < player.bodyLength * 0.25 || player.isCharging() || player.isPouncing || player.abilityActiveTimer > 0)) {
        this._consumeEntity(player, ent, onEventText, camera, true);
      } else if (player.speciesId === 'ant' && pMoving) {
        player.draggingEntity = ent;
        onEventText?.(
          `🐜【仕留め＆引きずり】${ent.displayName} を仕留めて大顎で引きずり中！巣穴や茂みで立ち止まると安全に捕食します！`
        );
      } else {
        player.startFeeding(ent, onEventText);
      }
    }
  }

  _consumeEntity(player, ent, onEventText, camera = null, isSpecialAttack = false, options = {}) {
    ent.alive = false;
    ent.mesh.visible = false;
    ent.respawnTimer = ent.isNamedBoss ? 180.0 : 10.0;
    ent.inCombatWithPlayer = false;
    ent.isBeingFedOn = false;
    if (player.grapplingTarget === ent) player.grapplingTarget = null;
    if (player.feedingTarget === ent) {
      player.isFeeding = false;
      player.feedingTarget = null;
      player.feedingProgress = 0;
    }
    if (player.draggingEntity === ent) {
      player.draggingEntity = null;
    }

    // 狩り所要時間の記録（追跡/襲撃開始〜捕食完了までのシミュレーション経過秒数）
    if (ent.huntStartedAt || ent.huntElapsedSec > 0) {
      const simDur =
        ent.huntElapsedSec > 0
          ? ent.huntElapsedSec
          : (performance.now() - ent.huntStartedAt) / 1000;
      const huntDurSec = Math.max(0.8, simDur);
      if (player.huntDurationHistory) {
        player.huntDurationHistory.push(Number(huntDurSec.toFixed(2)));
      }
      ent.lastHuntDurationSec = Number(huntDurSec.toFixed(2));
    }

    // 隠密場所（地下・茂み・樹冠下）で食べたか、開けた場所で死骸痕跡を残したか（§5-2）
    const eatenSafely = Boolean(
      ent.wasDraggedToSafety || player.isUnderground || player.safeZoneState?.isSafe || player.stealthState?.isStealthed
    );
    ent.eatenInSafeCover = eatenSafely;
    if (!eatenSafely) {
      this._addWorldRemain(ent.position, ent.displayName, ent.worldScale, player.isUnderground);
      if (this.societyManager) {
        // R2: 目撃者が視認している場合のみスマホ通報が開始（目撃なしなら通報されない！）
        this.societyManager.reportIncident({
          type: 'predation',
          pos: ent.position,
          player,
          preyManager: this,
          label: `${ent.displayName}の捕食`,
          onEventText
        });
      } else {
        this.humanAlertHeat = Math.min(100, this.humanAlertHeat + (ent.isBossPrey ? 26 : 12));
      }
    }

    // 段階評価（コンボ・速さ・奇襲・大きさ・クリーンキル・隠密完食・総合ランク）を算出
    const rating = player.evaluatePredation
      ? player.evaluatePredation(ent, isSpecialAttack || ent.killedWithHuntStyle, this.soundManager)
      : {
          rank: 'C',
          rankObj: { label: 'C RANK', color: '#fff' },
          comboCount: 1,
          bonuses: [],
          multiplier: 1.0,
          totalGp: ent.gpValue
        };

    // V7: 得点は「体長が何%伸びるか」から逆算する（相手の大きさ比が質、コンボ等は平方根で加味）
    const quality = mealQuality(player.bodyLength, ent.bodyLength) * (ent.isNamedBoss ? 3 : ent.rare ? 2 : 1);
    const bonus = Math.min(1.5, Math.sqrt(rating.multiplier || 1)) * (player.getEvolutionMultiplier?.('growth_efficiency') || 1);
    const danger = !ent.isUnderground && isInDangerZone(ent.position.x, ent.position.z) ? 1.4 : 1;
    rating.totalGp = gpForGrowth(player.gp, player.bodyLength, digestStep(player, MEAL_GROWTH_STEP * quality * bonus * danger), player.spec.initialBodyLength);
    const stageUp = player.addGp(rating.totalGp);
    // エネルギー（満腹度）を獲物サイズに応じて大幅回復（§5-2）
    const energyGain = ent.isBossPrey ? 85 : ent.requiredStage >= 3 ? 55 : 32;
    if (player.addEnergy) {
      player.addEnergy(energyGain);
    }

    // 1. 捕食ジュース演出発動（ヒットストップ＋シェイク＋3Dエキス光球バースト＋段階評価/合算ポップアップ）
    if (this.juiceManager) {
      this.juiceManager.triggerPredationJuice(
        ent.position,
        ent.worldScale,
        rating.totalGp,
        ent.displayName,
        camera,
        rating,
        options
      );
    }

    // 2. プロシージャル効果音再生
    if (this.soundManager) {
      const isLarge = ent.requiredStage >= 3 || ent.bodyLength > 0.15;
      this.soundManager.playChomp(isLarge);
      if (stageUp) {
        this.soundManager.playStageUp();
      }
    }

    if (ent.isNamedBoss) {
      player.recordBossDefeat?.(ent, rating.totalGp);
      this.onBossDefeated?.(ent, rating.totalGp, stageUp);
    }

    const bonusStr = rating.bonuses && rating.bonuses.length > 0 ? ` [${rating.bonuses.join(' ')}]` : '';
    const comboStr = rating.comboCount > 1 ? ` (COMBO x${rating.comboCount}!)` : '';
    const traceStr = eatenSafely ? ' (🌿痕跡なし)' : ' (🩸死骸痕跡発生)';
    if (!options.isBatchSuction) {
      onEventText?.(
        `🍴【${rating.rankObj.label}】${ent.displayName}（${formatBodyLength(ent.bodyLength)}）捕食完了！ +${rating.totalGp} GP / +${energyGain} Energy${comboStr}${bonusStr}${traceStr}`,
        stageUp
      );
    } else if (stageUp) {
      onEventText?.(`${ent.displayName} たちをまとめて捕食！`, true);
    }
  }

  update(dt, player, onEventText, onPlayerDead, gameHour = 12.0, camera = null) {
    const pPos = player.position;
    let activeRenderedPrey = 0;
    let dangerClose = false;
    let closestThreat = null;
    let minThreatDist = 999;

    if (this.safeStartTimer > 0) {
      this.safeStartTimer = Math.max(0, this.safeStartTimer - dt);
    }
    const safeStartProtected = this.isPlayerProtectedBySafeStart(player);
    const playerSpawnPos = player.spec?.spawnPos || null;

    // §5-1, §5-2 逃走痕跡・死骸残骸・人間警戒ヒートの更新
    this._updateTrailsAndRemains(dt);

    // §5-1 時間経過による捕食（Feeding）進行処理
    if (player.isFeeding && player.feedingTarget) {
      const fEnt = player.feedingTarget;
      if (!fEnt.alive) {
        player.cancelFeeding();
      } else {
        player.feedingProgress += dt;
        this._feedChompFxTimer = (this._feedChompFxTimer || 0) + dt;
        if (this._feedChompFxTimer >= 0.42) {
          this._feedChompFxTimer = 0;
          this.soundManager?.playChomp(false);
          this.juiceManager?.spawnPredationBurst(fEnt.position, fEnt.worldScale * 0.55, 8, [0x4ade80, 0xfacc15]);
        }
        if (player.feedingProgress >= player.feedingDuration) {
          this._consumeEntity(player, fEnt, onEventText, camera, fEnt.killedWithHuntStyle);
        }
      }
    }

    // プレイヤーの隠蔽・擬態状態（§3 捕食者クラス分離）
    const stealth = player.getStealthState
      ? player.getStealthState(this.worldManager)
      : { isStealthed: false, stealthFactor: 0, isExposed: true };

    // 現在の時間帯フェーズ判定
    let currentPhase = 'day';
    if (gameHour >= 16.5 && gameHour < 19.5) {
      currentPhase = 'twilight';
    } else if (gameHour >= 19.5 || gameHour < 6.0) {
      currentPhase = 'night';
    }

    // §5-4 プレイヤー側の警戒メーター集計用変数
    let maxAlertAroundPlayer = 0;
    const activeTriggers = { vision: false, sound: false, scent: false };

    // ---------------------------------------------------------
    // 人間側エスカレーション: 害虫駆除特殊班の出動 (§6-1 互換維持 & R2 societyManager 連携)
    // ---------------------------------------------------------
    const pStage = player.stageObj.stage;
    const legacyFallbackSpawn = !this.societyManager ? (pStage >= 6 || this.humanAlertHeat >= 75) : (pStage >= 6 && this.exterminatorSpawnTimer <= 0);
    if (legacyFallbackSpawn && !safeStartProtected) {
      this.exterminatorSpawnTimer -= dt;
      const activeExterminators = this.entities.filter((e) => e.alive && e.subType === 'exterminator');
      if (this.exterminatorSpawnTimer <= 0 && activeExterminators.length < 4) {
        this.exterminatorSpawnTimer = 12.0;
        const angle = Math.random() * Math.PI * 2;
        const spawnDist = 48 + Math.random() * 16;
        const exX = pPos.x + Math.sin(angle) * spawnDist;
        const exZ = pPos.z + Math.cos(angle) * spawnDist;

        const dispatched = this.spawnEntity({
          category: 'humans',
          subType: 'exterminator',
          displayName: '防護服の害虫駆除隊員',
          requiredStage: 4,
          bodyLength: 1.76,
          gpValue: 950,
          x: exX,
          z: exZ,
          activeSchedule: 'all',
          isAggressivePredator: true
        });
        this.onExterminatorDispatch?.(dispatched);

        if (!this.hasAlertedExterminators) {
          this.hasAlertedExterminators = true;
          onEventText?.('🚨【厳戒警報】死骸の痕跡と目撃通報により害虫駆除特殊班が現場へ急行！');
        }
      }
    } else if (!this.societyManager) {
      this.hasAlertedExterminators = false;
    }

    if (player.grapplingTarget && (!player.grapplingTarget.alive || player.grapplingTarget.huntState === 'dead')) {
      player.grapplingTarget = null;
    }

    for (const ent of this.entities) {
      if (!ent.alive) {
        ent.respawnTimer -= dt;
        if (ent.respawnTimer <= 0) {
          const isHostileRespawn =
            ent.isAggressivePredator ||
            ent.subType === 'human' ||
            ent.subType === 'exterminator' ||
            ['cat', 'dog', 'bird'].includes(ent.subType);
          if (
            safeStartProtected &&
            isHostileRespawn &&
            !ent.isUnderground &&
            playerSpawnPos &&
            Math.hypot(ent.homeX - playerSpawnPos.x, ent.homeZ - playerSpawnPos.z) < this.spawnSafeRadius
          ) {
            ent.respawnTimer = 1.0;
            ent.mesh.visible = false;
            continue;
          }
          ent.alive = true;
          ent.stunnedTimer = 0;
          ent.trappedTimer = 0;
          ent.preyHp = ent.maxPreyHp;
          ent.huntState = 'unaware';
          ent.alertness = 0;
          ent.inCombatWithPlayer = false;
          ent.restraintType = null;
          ent.restraintTimer = 0;
          ent.bossPhase = 1;
          ent.huntStartedAt = null;
          ent.huntElapsedSec = 0;
          ent.wasAmbushStruck = false;
          ent.killedWithHuntStyle = false;
          ent.eatenInSafeCover = false;
          ent.wasDraggedToSafety = false;
          ent.isBeingFedOn = false;
          ent._encounterCutinShown = false;
          ent.vehicleState = 'pristine';
          ent.vehicleHp = ent.vehicleMaxHp || 0;
          ent.vehicleWreckTimer = 0;
          ent.vehicleDestructionStyle = null;
          ent.vehicleHitCount = 0;
          ent.vehicleDestroyedByCascade = false;
          ent._vehicleCrackedTilt = 0;
          ent.mesh.scale.setScalar(ent.worldScale);
          ent.mesh.rotation.set(0, ent.yaw, 0);
          ent.position.set(ent.homeX, ent.homeY, ent.homeZ);
        } else {
          ent.mesh.visible = false;
          continue;
        }
      }

      // プレイヤーとの距離（LODカリング）
      const dx = pPos.x - ent.position.x;
      const dz = pPos.z - ent.position.z;
      const dy = pPos.y - ent.position.y;
      const distXZ = Math.hypot(dx, dz);

      // R1: 破壊済み車両残骸の寿命・遠距離掃除（130m カリング前に処理し遠距離放置残骸を確実に回収）
      if ((ent.category === 'cars' || ent.category === 'trucks') && ent.vehicleState === 'collapsed') {
        ent.vehicleWreckTimer -= dt;
        if (ent.vehicleWreckTimer <= 0 || distXZ > 185) {
          ent.alive = false;
          ent.respawnTimer = 2.0;
          ent.mesh.visible = false;
          continue;
        }
        ent.mesh.visible = distXZ <= 130;
        if (ent.statusRing) ent.statusRing.visible = false;
        continue;
      }

      // 距離カリング（小型昆虫は体長スケール連動で42〜130m、中〜大型生物は130m）
      const cullDist =
        ent.category === 'same_species' || ent.category === 'other_insects'
          ? Math.min(130, Math.max(42, player.worldScale * 48))
          : 130;
      if (distXZ > cullDist) {
        ent.mesh.visible = false;
        continue;
      }

      // 近傍（距離55以内）のみ足元ステータスリングを表示してドローコール最適化
      const isVeryClose = distXZ < 55;
      ent.mesh.visible = true;
      ent.statusRing.visible = isVeryClose;
      if (ent.bossRing) ent.bossRing.visible = isVeryClose;
      activeRenderedPrey++;

      // ---------------------------------------------------------
      // 時間帯（昼・夕・夜）と天候による生活パターンの適用
      // ---------------------------------------------------------
      const sched = ent.activeSchedule || 'all';
      const weatherId = this.worldManager?.currentWeatherId || 'clear';
      const isRainActiveBonus = weatherId === 'rain' && (ent.subType === 'frog' || ent.subType === 'crab');
      const isActiveNow =
        isRainActiveBonus ||
        sched === 'all' ||
        sched === currentPhase ||
        (sched === 'night' && currentPhase === 'night') ||
        (sched === 'day' && currentPhase === 'day') ||
        (sched === 'twilight' && (currentPhase === 'twilight' || currentPhase === 'night'));

      ent.isSleeping = !isActiveNow && ent.huntState === 'unaware';

      if (ent.stunnedTimer > 0) {
        ent.stunnedTimer = Math.max(0, ent.stunnedTimer - dt);
      }
      if (ent.trappedTimer > 0) {
        ent.trappedTimer = Math.max(0, ent.trappedTimer - dt);
      }
      if (ent.restraintTimer > 0) {
        ent.restraintTimer = Math.max(0, ent.restraintTimer - dt);
      }
      if (ent.poisonTimer > 0) {
        ent.poisonTimer = Math.max(0, ent.poisonTimer - dt);
        if (ent.huntState !== 'dead') {
          ent.preyHp = Math.max(1, ent.preyHp - (ent.poisonDps || 14) * dt);
        }
      }
      if (ent.parasitizedTimer > 0) {
        ent.parasitizedTimer = Math.max(0, ent.parasitizedTimer - dt);
      }

      // クモの巣トラップ判定（§5-1 クモの狩りの型：糸で拘束して時間勝負）
      for (const trap of player.webTraps) {
        const tdx = ent.position.x - trap.position.x;
        const tdz = ent.position.z - trap.position.z;
        if (tdx * tdx + tdz * tdz <= Math.pow(trap.radius + ent.worldScale * 0.5, 2)) {
          ent.trappedTimer = Math.max(ent.trappedTimer, 2.2);
          if (ent.huntState !== 'dead') {
            ent.restraintType = 'webbed';
            ent.restraintTimer = Math.max(ent.restraintTimer, 2.2);
            ent.killedWithHuntStyle = true;
            if (!ent.huntStartedAt) ent.huntStartedAt = performance.now();
          }
        }
      }

      const edibleNow = this.canPlayerEat(player, ent);
      // V7: 襲ってくるのは危険地帯の捕食者・駆除隊・名前付きの主だけ。それ以外は大きくても素通りできる
      const isHostile = this.isHostile(ent);
      const isThreat = isHostile && !edibleNow && ent.bodyLength > player.bodyLength * 0.95;
      const isEnemyEntity =
        isThreat ||
        (isHostile && ent.isAggressivePredator) ||
        ent.subType === 'human' ||
        ent.subType === 'exterminator';
      // 駆除隊員は、捕食可能サイズでも格闘中でも、安全圏・猶予中は視認・攻撃を止める
      const protectFromThisEnemy =
        safeStartProtected &&
        isEnemyEntity &&
        (ent.subType === 'exterminator' || (!edibleNow && !ent.inCombatWithPlayer));

      // §5-4 複合検知判定（視界コーン＋遮蔽＋足音＋匂い）
      const det = this.evaluateDetection(ent, player, stealth);
      const canDetect = protectFromThisEnemy ? false : det.canDetect;

      // 人間が死骸の痕跡（worldRemains）を目撃すると個体警戒度が上昇（R2: 通報は societyManager の電話動作経由）
      if (ent.subType === 'human' && !ent.isUnderground && !protectFromThisEnemy && this.worldRemains.length > 0) {
        for (const rem of this.worldRemains) {
          if (rem.isUnderground) continue;
          const rDist = Math.hypot(ent.position.x - rem.x, ent.position.z - rem.z);
          if (rDist < 16) {
            ent.alertness = Math.max(ent.alertness || 0, 75);
            if (!this.societyManager) {
              this.humanAlertHeat = Math.min(100, this.humanAlertHeat + 8 * dt);
            }
          }
        }
      }

      // =========================================================
      // §5-1 獲物の状態機械（無警戒 → 警戒 → 逃走 → 追い詰め → 負傷 → 死）更新
      // =========================================================
      if (
        ent.huntState !== 'unaware' ||
        ent.inCombatWithPlayer ||
        ent.isBeingFedOn ||
        player.feedingTarget === ent
      ) {
        ent.huntElapsedSec = (ent.huntElapsedSec || 0) + dt;
      }
      if (ent.huntState !== 'dead') {
        if (protectFromThisEnemy) {
          ent.alertness = 0;
          ent.huntState = 'unaware';
        } else if (canDetect && !ent.isSleeping) {
          let alertGain = 52;
          if (det.detectedByVision && det.inVisionCone) alertGain = 90;
          if (det.detectedBySound && player.activeMovementModeId === 'sprint') alertGain = 125;
          if (det.detectedByScent) alertGain = 85;
          ent.alertness = Math.min(100, (ent.alertness || 0) + alertGain * dt);

          if (distXZ < 35) {
            if (det.detectedByVision) activeTriggers.vision = true;
            if (det.detectedBySound) activeTriggers.sound = true;
            if (det.detectedByScent) activeTriggers.scent = true;
            maxAlertAroundPlayer = Math.max(maxAlertAroundPlayer, ent.alertness);
          }
        } else if (!ent.inCombatWithPlayer) {
          ent.alertness = Math.max(0, (ent.alertness || 0) - 22 * dt);
          if (distXZ < 28 && ent.alertness > 0) {
            maxAlertAroundPlayer = Math.max(maxAlertAroundPlayer, ent.alertness);
          }
        }

        const vacuumMult = player.getVacuumMultiplier ? player.getVacuumMultiplier() : 1.0;
        const strikeRadius = (player.worldScale + ent.worldScale) * 0.54 * vacuumMult;

        if (ent.preyHp < ent.maxPreyHp || ent.inCombatWithPlayer) {
          ent.huntState = 'wounded';
          maxAlertAroundPlayer = Math.max(maxAlertAroundPlayer, 95);
        } else if (ent.restraintTimer > 0 || ent.stunnedTimer > 0 || ent.trappedTimer > 0) {
          ent.huntState = 'cornered';
          maxAlertAroundPlayer = Math.max(maxAlertAroundPlayer, 85);
        } else if (ent.alertness >= 70) {
          if (distXZ < strikeRadius * 1.65) {
            ent.huntState = 'cornered';
          } else {
            if (ent.huntState !== 'fleeing' && ent.huntState !== 'cornered') {
              ent.huntState = 'fleeing';
              if (!ent.huntStartedAt) ent.huntStartedAt = performance.now();
              if (edibleNow && distXZ < 22) {
                onEventText?.(
                  `💨【逃走開始】${ent.displayName} が気配に気づいて逃げ出した！痕跡リングを追跡せよ！`
                );
              }
            }
          }
        } else if (ent.alertness >= 32) {
          if (ent.huntState === 'unaware') {
            ent.huntState = 'alert';
            if (!ent.huntStartedAt) ent.huntStartedAt = performance.now();
          }
        } else {
          ent.huntState = 'unaware';
        }

        // 逃走中または負傷中は地面に追跡用の痕跡（匂い・足跡リング）を残す（§5-1）
        if ((ent.huntState === 'fleeing' || ent.huntState === 'wounded') && distXZ < 45) {
          ent.trailDropTimer = (ent.trailDropTimer || 0) - dt;
          if (ent.trailDropTimer <= 0) {
            ent.trailDropTimer = 0.48;
            this._dropTrailNode(ent);
          }
        }
      }

      // 捕食中のプレイヤーに対する天敵の嗅覚・聴覚誘引（受け入れ条件 b: 捕食中の脆弱さ）
      const isAttractedToMeal =
        !protectFromThisEnemy &&
        player.isFeeding &&
        (isThreat || (isHostile && ent.isAggressivePredator)) &&
        !ent.isUnderground === !player.isUnderground &&
        (det.detectedByScent || det.detectedBySound || distXZ < 26);

      // 天敵接近検出（距離30以内、かつ活動中でプレイヤーを検知している格上天敵）
      if (
        (!protectFromThisEnemy && isThreat && !ent.isSleeping && canDetect && distXZ < 30 && Math.abs(dy) < 5.5) ||
        isAttractedToMeal
      ) {
        dangerClose = true;
        if (distXZ < minThreatDist) {
          minThreatDist = distXZ;
          closestThreat = ent;
        }
      }

      // 足元リングの色（獲物の状態機械6段階＋睡眠＋危険を視覚化）
      if (isVeryClose) {
        if (ent.huntState === 'dead') {
          ent.statusRing.material.color.setHex(PREY_HUNT_STATES.dead.ringHex); // 紫：仕留め済み（捕食・引きずり可）
        } else if (ent.isSleeping) {
          ent.statusRing.material.color.setHex(0x38bdf8); // 水色：睡眠中（奇襲チャンス）
        } else if (ent.huntState === 'wounded') {
          ent.statusRing.material.color.setHex(PREY_HUNT_STATES.wounded.ringHex); // 赤橙：負傷・格闘中
        } else if (ent.huntState === 'cornered' || ent.stunnedTimer > 0 || ent.trappedTimer > 0) {
          ent.statusRing.material.color.setHex(0xffe600); // 黄色：追い詰め・拘束中
        } else if (ent.huntState === 'fleeing') {
          ent.statusRing.material.color.setHex(PREY_HUNT_STATES.fleeing.ringHex); // オレンジ：逃走中
        } else if (ent.huntState === 'alert') {
          ent.statusRing.material.color.setHex(PREY_HUNT_STATES.alert.ringHex); // 黄：警戒中（？）
        } else if (edibleNow) {
          ent.statusRing.material.color.setHex(0x22ff66); // 緑色：無警戒の獲物
        } else {
          // 危険な格上：接近時は警告パルス発光（開始安全圏・猶予中は脅威警告パルスを抑止）
          if (distXZ < 30 && !protectFromThisEnemy) {
            const pulse = (Math.sin(performance.now() * 0.02) + 1) * 0.5;
            ent.statusRing.material.color.setRGB(1.0, pulse * 0.25, pulse * 0.25);
          } else {
            ent.statusRing.material.color.setHex(0xff3344); // 赤色：危険な格上
          }
        }
      }

      // AI移動速度（負傷時・拘束時は大幅低下）
      let baseSpeed = 3.2 * Math.pow(ent.worldScale / 0.46, 0.52);
      if (ent.trappedTimer > 0 || ent.restraintTimer > 0) baseSpeed *= 0.12;
      else if (ent.huntState === 'wounded') baseSpeed *= 0.48;

      // Stage 4+ または威嚇進化取得時: 捕食者威嚇オーラ（接近時に周囲の小動物・人間が恐慌で逃げ足激減）
      if (player.hasIntimidationAura && player.hasIntimidationAura() && !isThreat) {
        const auraDist = player.getIntimidationRadius ? player.getIntimidationRadius() : Math.max(18, player.worldScale * 8.5);
        if (distXZ < auraDist) {
          baseSpeed *= 0.35;
        }
      }

      if (ent.huntState === 'dead') {
        // 死骸状態：自力では移動せず横たわる（プレイヤーが引きずり運搬中は player.update 側で位置追従）
        ent.mesh.rotation.z = Math.PI * 0.5;
      } else if (ent.stunnedTimer > 0) {
        ent.mesh.rotation.z = Math.sin(performance.now() * 0.025) * 0.45;
      } else if (ent.isSleeping) {
        // 睡眠中は移動停止（物陰や幹でじっと休眠）
        ent.mesh.rotation.z = 0;
      } else if (ent.category === 'cars' || ent.category === 'trucks') {
        // R1: Stage 7 破壊済みの車両残骸は路上で横転・大破状態を持続し、一定時間または遠距離で掃除・リスポーン
        if (ent.vehicleState === 'collapsed') {
          ent.vehicleWreckTimer -= dt;
          if (ent.vehicleWreckTimer <= 0 || distXZ > 185) {
            ent.alive = false;
            ent.respawnTimer = 2.0;
            ent.mesh.visible = false;
          }
          continue;
        }
        // 車両AI（UPDATE_1122 §4）：舗装道路レーンに沿ってのみ走行し、森・自然公園ゾーンには絶対に進入しない
        const dmgSpeedMult = ent.vehicleState === 'cracked' ? 0.42 : 1.0;
        ent.mesh.rotation.z = ent.vehicleState === 'cracked' ? (ent._vehicleCrackedTilt || 0.22) : 0;
        const nextX = ent.position.x + Math.sin(ent.yaw) * baseSpeed * 0.45 * dmgSpeedMult * dt;
        const nextZ = ent.position.z + Math.cos(ent.yaw) * baseSpeed * 0.45 * dmgSpeedMult * dt;
        if (this.worldManager?.constrainVehicleToRoad) {
          const roadRes = this.worldManager.constrainVehicleToRoad(ent, nextX, nextZ);
          ent.position.x = roadRes.x;
          ent.position.z = roadRes.z;
          ent.yaw = roadRes.yaw;
        } else {
          ent.position.x = nextX;
          ent.position.z = nextZ;
        }
      } else {
        if (!ent.inCombatWithPlayer) {
          ent.mesh.rotation.z = 0;
        }

        // R2: 目撃者がスマホで通報中の動作（右腕を耳元へ上げ、その場で通話に集中）
        if (ent.subType === 'human' && ent.mesh?.userData?.rightArm) {
          const rArm = ent.mesh.userData.rightArm;
          const targetArmX = ent.isWitnessCalling ? -2.25 : 0;
          const targetArmZ = ent.isWitnessCalling ? -0.35 : 0;
          rArm.rotation.x = THREE.MathUtils.lerp(rArm.rotation.x, targetArmX, Math.min(1, 10 * dt));
          rArm.rotation.z = THREE.MathUtils.lerp(rArm.rotation.z, targetArmZ, Math.min(1, 10 * dt));
        }

        if (ent.subType === 'human' && ent.isWitnessCalling) {
          // 通報中：立ち止まり少し後ずさりしつつ通報を継続（プレイヤーに阻止・逃走の余地を作る）
          if (distXZ < 12 && distXZ > 0.5) {
            ent.position.x -= (dx / distXZ) * baseSpeed * 0.22 * dt;
            ent.position.z -= (dz / distXZ) * baseSpeed * 0.22 * dt;
          }
        } else if (
          ent.subType === 'exterminator' &&
          this.societyManager &&
          this.societyManager.updateExterminatorTactics(ent, dt, player, baseSpeed, onEventText, onPlayerDead, this)
        ) {
          // R2: 連携包囲・捕獲ネット・高圧噴霧は societyManager 側で処理済み
        } else if (ent.huntState === 'alert' && edibleNow && Math.abs(dy) < 5) {
          // 警戒（alert）フェーズ：立ち止まって音源・気配の方向（プレイヤー方向）を向いて様子を伺う
          const targetYaw = Math.atan2(dx, dz);
          ent.yaw = THREE.MathUtils.lerp(ent.yaw, targetYaw, Math.min(1, 6 * dt));
        } else if (
          edibleNow &&
          (ent.huntState === 'fleeing' || ent.huntState === 'cornered' || (canDetect && ent.alertness >= 70)) &&
          Math.abs(dy) < 5
        ) {
          // 逃走／迎撃AI（人間エスカレーション§6-1対応・隠蔽中は検知されないため反応しない）
          let escapeMult = ent.huntState === 'cornered' ? 0.35 : 0.88;
          if (ent.subType === 'exterminator') {
            // 害虫駆除隊員は逃げず、プレイヤーへ向かって果敢に前進迎撃！
            ent.yaw = Math.atan2(dx, dz);
            ent.position.x += Math.sin(ent.yaw) * baseSpeed * 1.15 * dt;
            ent.position.z += Math.cos(ent.yaw) * baseSpeed * 1.15 * dt;
            escapeMult = 0;

            // 距離16m以内で高圧薬剤噴霧攻撃
            if (distXZ < 16 && Math.abs(dy) < 5) {
              ent.sprayTimer = (ent.sprayTimer || 0) + dt;
              if (ent.sprayTimer > 2.2) {
                ent.sprayTimer = 0;
                this.juiceManager?.spawnPredationBurst(ent.position, 1.6, 14, [0xf8fafc, 0xfef08a, 0x0284c7]);
                this.soundManager?.playHitDamage();
                player.takeDamage(16, new THREE.Vector3(-dx, 0, -dz).normalize(), { onEventText });
                onEventText?.('⚠️【化学殺虫噴霧！】害虫駆除特殊班の高圧薬剤攻撃！');
              }
            }
          } else if (ent.subType === 'human') {
            const pStage = player.stageObj.stage;
            if (pStage === 4) {
              escapeMult = 1.15;
            } else if (pStage === 5) {
              if (distXZ > 20) {
                ent.yaw = Math.atan2(dx, dz);
                escapeMult = 0.0;
              } else {
                escapeMult = 1.35;
              }
            } else if (pStage >= 6) {
              escapeMult = 1.55;
            }
          }
          if (escapeMult > 0 && !ent.inCombatWithPlayer) {
            ent.yaw = Math.atan2(-dx, -dz);
            ent.position.x += Math.sin(ent.yaw) * baseSpeed * escapeMult * dt;
            ent.position.z += Math.cos(ent.yaw) * baseSpeed * escapeMult * dt;
          }
        } else if (
          !protectFromThisEnemy &&
          (isThreat || isAttractedToMeal) &&
          ent.isAggressivePredator &&
          (canDetect || isAttractedToMeal) &&
          Math.abs(dy) < 4.5 &&
          !player.isFlying()
        ) {
          // 追跡AI（捕食中のプレイヤーの匂い・音を嗅ぎつけた天敵は1.25倍速で急接近！）
          ent.yaw = Math.atan2(dx, dz);
          const chaseMult = isAttractedToMeal ? 1.25 : 0.92;
          ent.position.x += Math.sin(ent.yaw) * baseSpeed * chaseMult * dt;
          ent.position.z += Math.cos(ent.yaw) * baseSpeed * chaseMult * dt;
        } else if (!ent.inCombatWithPlayer) {
          // 徘徊AI
          ent.wanderTimer -= dt;
          if (ent.wanderTimer <= 0) {
            ent.wanderTimer = 2.0 + Math.random() * 3.5;
            ent.yaw += (Math.random() * 2 - 1) * 1.5;
          }

          // 安全圏・開始猶予中は敵対生物がスポーン周辺へ進入しないよう外周へ誘導
          let wanderSpeedMult = 0.28;
          if (protectFromThisEnemy && playerSpawnPos && !ent.isUnderground) {
            const sdx = ent.position.x - playerSpawnPos.x;
            const sdz = ent.position.z - playerSpawnPos.z;
            const distFromSpawn = Math.hypot(sdx, sdz);
            if (distFromSpawn < this.spawnSafeRadius) {
              ent.yaw = Math.atan2(sdx, sdz);
              wanderSpeedMult = 0.65;
            } else if (distFromSpawn < this.spawnSafeRadius + 4.0) {
              const fwdDot = Math.sin(ent.yaw) * sdx + Math.cos(ent.yaw) * sdz;
              if (fwdDot < 0) {
                ent.yaw = Math.atan2(sdx, sdz);
              }
            }
          }

          ent.position.x += Math.sin(ent.yaw) * baseSpeed * wanderSpeedMult * dt;
          ent.position.z += Math.cos(ent.yaw) * baseSpeed * wanderSpeedMult * dt;

          // ホーム位置からの逸脱抑制
          const maxRoam = Math.max(22, ent.worldScale * 14);
          const fromHome = Math.hypot(ent.position.x - ent.homeX, ent.position.z - ent.homeZ);
          if (fromHome > maxRoam) {
            ent.yaw = Math.atan2(ent.homeX - ent.position.x, ent.homeZ - ent.position.z);
          }
        }
      }

      // 地形高さに追従（地上/地下を完全分離）
      if (ent.forceUnderground || ent.isUnderground) {
        if (this.worldManager?.resolveUndergroundMovement) {
          const ugRes = this.worldManager.resolveUndergroundMovement(
            ent.homeX,
            ent.homeZ,
            ent.position.x,
            ent.position.z,
            true,
            1
          );
          ent.position.x = ugRes.x;
          ent.position.z = ugRes.z;
          if (ugRes.hitWall) {
            ent.yaw += Math.PI * 0.75;
            if (ent.huntState === 'fleeing') ent.huntState = 'cornered';
          }
        }
        const ugH = this.worldManager?.getGroundHeightAt
          ? this.worldManager.getGroundHeightAt(ent.position.x, ent.position.z, ent.position.y, ent.worldScale, true)
          : ent.homeY;
        ent.position.y = THREE.MathUtils.lerp(ent.position.y, ugH, 10 * dt);
      } else if (!ent.forceInsideCar && this.worldManager && ent.restraintType !== 'air_snatched') {
        const gh = this.worldManager.getGroundHeightAt(ent.position.x, ent.position.z, ent.position.y, ent.worldScale, false);
        ent.position.y = THREE.MathUtils.lerp(ent.position.y, gh, 10 * dt);
      }
      ent.mesh.rotation.y = ent.yaw;

      // 地上と地下で階層が異なる場合は捕食・接触・検知を分離（スロープ接続口での至近高度差のみ許容）
      if (Boolean(player.isUnderground) !== Boolean(ent.isUnderground) && Math.abs(dy) > 2.4) {
        continue;
      }

      // ---------------------------------------------------------
      // V6: 名前のある強い獲物（ボス）への接近時遭遇カットイン
      // ---------------------------------------------------------
      if (
        ent.isNamedBoss &&
        ent.alive &&
        !ent._encounterCutinShown &&
        ent.huntState !== 'dead' &&
        Boolean(player.isUnderground) === Boolean(ent.isUnderground)
      ) {
        const encounterRange = Math.max(11.5, ent.worldScale * 9.0, player.worldScale * 7.5);
        if (distXZ <= encounterRange && Math.abs(dy) <= Math.max(4.5, player.worldScale * 3.0)) {
          ent._encounterCutinShown = true;
          this.onBossEncounter?.(ent);
        }
      }

      // ---------------------------------------------------------
      // §5-1 段階制の狩り判定（襲撃 → 格闘/拘束 → 仕留め → 時間経過捕食）
      // V6: 大きくなったら小さい獲物をまとめて吸い込む範囲捕食
      // ---------------------------------------------------------
      const vacuumMultiplier = player.getVacuumMultiplier ? player.getVacuumMultiplier() : 1.0;
      const contactRadius = (player.worldScale + ent.worldScale) * 0.52 * vacuumMultiplier;
      const vertAllowance = Math.max(1.8, (player.worldScale + ent.worldScale) * 0.6 * Math.min(1.8, vacuumMultiplier));
      const sizeRatio = ent.bodyLength / Math.max(0.001, player.bodyLength);
      const isSwarmSuctionTarget =
        Boolean(player.hasVacuumChomp?.()) &&
        edibleNow &&
        !ent.isNamedBoss &&
        !ent.isBossPrey &&
        sizeRatio <= 0.45 &&
        !player.isFeeding;

      if (isSwarmSuctionTarget && Math.abs(dy) < vertAllowance * 1.25) {
        const suctionRadius = Math.max(2.4, (player.worldScale + ent.worldScale) * 0.95 * vacuumMultiplier);
        if (distXZ < suctionRadius) {
          ent.position.x = THREE.MathUtils.lerp(ent.position.x, pPos.x, Math.min(1, 14 * dt));
          ent.position.z = THREE.MathUtils.lerp(ent.position.z, pPos.z, Math.min(1, 14 * dt));
          if (distXZ < Math.max(contactRadius * 1.25, suctionRadius * 0.55)) {
            this._consumeEntity(player, ent, onEventText, camera, true, { isBatchSuction: true });
            continue;
          }
        }
      }

      // 捕食吸引バキューム物理（近傍の捕食可能獲物を引き寄せる）
      if (vacuumMultiplier > 1.0 && edibleNow && !ent.isNamedBoss && distXZ < contactRadius * 1.45 && Math.abs(dy) < vertAllowance) {
        ent.position.x = THREE.MathUtils.lerp(ent.position.x, pPos.x, 7 * dt);
        ent.position.z = THREE.MathUtils.lerp(ent.position.z, pPos.z, 7 * dt);
      }

      // カブトムシの突進（ホーンチャージ）による転倒押さえ込み＆スタン体当たり判定（§1-2 & §5-1）
      if (player.isCharging && player.isCharging() && distXZ < contactRadius * 1.8 && Math.abs(dy) < vertAllowance * 1.2) {
        const pFwdX = Math.sin(player.yaw);
        const pFwdZ = Math.cos(player.yaw);
        const toEntX = ent.position.x - pPos.x;
        const toEntZ = ent.position.z - pPos.z;
        const dot = (pFwdX * toEntX + pFwdZ * toEntZ) / Math.max(0.001, distXZ);
        if (dot > 0.25) {
          if (ent.stunnedTimer <= 0) {
            ent.stunnedTimer = 4.5;
            ent.restraintType = 'flipped';
            ent.restraintTimer = 4.5;
            ent.killedWithHuntStyle = true;
            if (!ent.huntStartedAt) ent.huntStartedAt = performance.now();
            ent.position.x += pFwdX * 1.8;
            ent.position.z += pFwdZ * 1.8;
            this.soundManager?.playAbility('beetle');
            if (this.juiceManager) {
              this.juiceManager.triggerHitStop(0.06);
              this.juiceManager.triggerCameraShake(0.18, 0.2);
            }
            onEventText?.(
              `🐞【角突進・転倒！】${ent.displayName} をひっくり返して転倒させた！[Space]を離して押さえ込み仕留めよ！`
            );
          }
        }
      }

      if (distXZ < contactRadius && Math.abs(dy) < vertAllowance) {
        if (edibleNow) {
          // §5-1 接触即死を廃止し、段階制の格闘・拘束・捕食を実行！
          this._engagePreyCombat(player, ent, dt, onEventText, onPlayerDead, camera);
        } else if (
          isThreat && !protectFromThisEnemy && player.invincibleTimer <= 0 && !player.isFlying() &&
          !player.isClimbingWall && !(player.position.y > 3 && ent.position.y < 1.5)
        ) {
          // プレイヤーが格上からダメージを受ける（即死廃止・ノックバック・無敵・部位負傷連携）
          const baseDmg = 20 + Math.min(26, ent.bodyLength * 8.5);
          const kLen = Math.hypot(dx, dz) || 1;
          const knockDir = { x: dx / kLen, z: dz / kLen };

          const result = player.takeDamage(baseDmg, knockDir, {
            canCauseInjury: true,
            forceInjuryPart: 'legs',
            onEventText
          });

          if (result.damaged) {
            if (this.juiceManager) {
              this.juiceManager.triggerHitStop(0.08);
              this.juiceManager.triggerCameraShake(0.32, 0.28);
            }
            if (this.soundManager) {
              this.soundManager.playHitDamage();
            }

            if (result.killed) {
              onPlayerDead?.(ent);
              return;
            } else {
              const injTag = result.injuryInflicted ? ` / 🩹${result.injuryInflicted.name}` : '';
              onEventText?.(
                `⚠️ ${ent.displayName} から痛恨の一撃！ HP -${Math.round(result.actualDamage)}${injTag}（安全地帯へ退避せよ！）`
              );
            }
          }
        }
      } else if (ent.inCombatWithPlayer && distXZ > contactRadius * 1.65) {
        // プレイヤーが格闘中に距離を離した場合は組討ち解除（獲物は負傷状態で逃走）
        ent.inCombatWithPlayer = false;
        if (player.grapplingTarget === ent) {
          player.grapplingTarget = null;
        }
      }
    }

    // 遠方に離れた格闘対象（grapplingTarget）が残っていた場合は安全に解除
    if (player.grapplingTarget) {
      const gt = player.grapplingTarget;
      const gDist = Math.hypot(gt.position.x - pPos.x, gt.position.z - pPos.z);
      if (!gt.alive || gt.streamedState === 'FAR' || gDist > 35) {
        gt.inCombatWithPlayer = false;
        player.grapplingTarget = null;
      }
    }

    // §5-4 プレイヤー側の被警戒メーター（段階表示）を更新
    player.alertMeter = Math.round(THREE.MathUtils.clamp(maxAlertAroundPlayer, 0, 100));
    player.alertTriggers = activeTriggers;
    if (player.alertMeter >= 75) {
      player.alertStateLabel = '発覚・交戦 (！)';
    } else if (player.alertMeter >= 50) {
      player.alertStateLabel = '警戒・捜索 (？)';
    } else if (player.alertMeter >= 20) {
      player.alertStateLabel = '気配察知';
    } else {
      player.alertStateLabel = '未検知';
    }

    // ---------------------------------------------------------
    // 天敵接近警告（Danger Alert）のHUD・音響・ヴィネット連動
    // ---------------------------------------------------------
    if (this._dangerCloseCooldown === undefined) this._dangerCloseCooldown = 0;
    this._dangerCloseCooldown = Math.max(0, this._dangerCloseCooldown - dt);

    const dangerEl = document.getElementById('danger-vignette');
    if (dangerClose && closestThreat && player.invincibleTimer <= 0) {
      if (dangerEl) dangerEl.classList.add('active');
      if (this._dangerCloseCooldown <= 0) {
        this.soundManager?.playDangerAlert();
        this._dangerCloseCooldown = 1.8;
        if (player.isFeeding) {
          onEventText?.(
            `🩸⚠️【捕食中の危機！】死骸の匂いと音に引き寄せられ「${closestThreat.displayName}」が急接近！移動キーまたは[Shift]で捕食を中断して逃げろ！`
          );
        } else {
          onEventText?.(
            `⚠️ 警告！格上天敵「${closestThreat.displayName}」が接近中！ [Shift] パウンス等で回避せよ！`
          );
        }
      }
    } else {
      if (dangerEl) dangerEl.classList.remove('active');
    }
  }

  /**
   * R1「破壊の全面化」: Stage 7 での動的走行車両（乗用車・トラック・バス等）への段階ダメージ・破壊・残骸持続・連鎖
   * Stage 6 以下では一切破壊不可（現行ルール厳守）
   */
  damageVehiclesAt(
    pos,
    radius,
    damage,
    normStyle = 'charge',
    speciesId = 'beetle',
    soundManager = null,
    juiceManager = null,
    filterFn = null,
    options = {}
  ) {
    if (options.playerStage !== undefined && options.playerStage < 7 && !options.isCascade) {
      return [];
    }

    const hits = [];
    for (const ent of this.entities) {
      if (!ent.alive) continue;
      if (ent.category !== 'cars' && ent.category !== 'trucks') continue;
      if (ent.vehicleState === 'collapsed') continue;

      const targetProxy = {
        id: ent._destructId,
        name: ent.displayName,
        category: 'vehicle',
        isProp: true,
        isLandmark: false,
        maxHp: ent.vehicleMaxHp || 110,
        x: ent.position.x,
        z: ent.position.z,
        height: ent.category === 'trucks' ? 3.2 : 1.8,
        entity: ent
      };
      if (filterFn && !filterFn(targetProxy)) continue;

      const dx = ent.position.x - pos.x;
      const dz = ent.position.z - pos.z;
      const vehHalf = Math.max(2.2, ent.worldScale * 0.65);
      const edgeDist = Math.max(0, Math.hypot(dx, dz) - vehHalf);
      if (edgeDist > radius) continue;

      let effectiveDmg = damage;
      if (!options.isCascade) {
        if (normStyle === 'ram') {
          effectiveDmg = Math.min(damage, 48);
        } else {
          if (normStyle === 'grab') {
            effectiveDmg = Math.round(damage * 1.25);
          }
          if (edgeDist > radius * 0.55) {
            effectiveDmg = Math.round(effectiveDmg * 0.55);
          }
        }
      }

      ent.vehicleHp = (ent.vehicleHp || ent.vehicleMaxHp || 110) - effectiveDmg;
      ent.vehicleHitCount = (ent.vehicleHitCount || 0) + 1;
      ent.vehicleDestructionStyle = normStyle;

      let fallX = options.impactDir?.x ?? dx;
      let fallZ = options.impactDir?.z ?? dz;
      const flen = Math.hypot(fallX, fallZ);
      if (flen > 0.01) {
        fallX /= flen;
        fallZ /= flen;
      } else {
        fallX = 1;
        fallZ = 0;
      }
      if (normStyle === 'web_yank') {
        const toPlayerX = pos.x - ent.position.x;
        const toPlayerZ = pos.z - ent.position.z;
        const tpLen = Math.hypot(toPlayerX, toPlayerZ);
        if (tpLen > 0.01) {
          fallX = toPlayerX / tpLen;
          fallZ = toPlayerZ / tpLen;
        }
      }

      const sign = ent.vehicleHitCount % 2 === 0 ? 1 : -1;
      const sm = soundManager || this.soundManager;
      const jm = juiceManager || this.juiceManager;
      const gpBase = ent.category === 'trucks' ? 680 : 480;

      if (ent.vehicleHp <= 0) {
        ent.vehicleHp = 0;
        ent.vehicleState = 'collapsed';
        ent.vehicleWreckTimer = 65.0;
        ent.vehicleDestroyedByCascade = !!options.isCascade;

        // 昆虫ごとの技別車両破壊ポーズ（横転・切断・圧砕・引き倒し・圧潰）
        const ws = ent.worldScale || 1;
        if (normStyle === 'dive') {
          ent.mesh.scale.set(ws * 1.22, ws * 0.34, ws * 1.18);
          ent.mesh.rotation.z = 0.25 * sign;
        } else if (normStyle === 'slash') {
          ent.mesh.scale.set(ws * 1.0, ws * 0.64, ws * 1.0);
          ent.mesh.rotation.z = 1.15 * sign;
          ent.mesh.rotation.x = 0.35 * sign;
          ent.position.x += -fallZ * 1.8 * sign;
          ent.position.z += fallX * 1.8 * sign;
        } else if (normStyle === 'grab') {
          ent.mesh.scale.set(ws * 0.78, ws * 0.48, ws * 0.78);
          ent.mesh.rotation.z = 2.4 * sign;
          ent.mesh.rotation.x = 0.55 * sign;
          ent.position.x += fallX * 2.6;
          ent.position.z += fallZ * 2.6;
        } else if (normStyle === 'web_yank') {
          ent.mesh.scale.set(ws * 0.94, ws * 0.62, ws * 0.94);
          ent.mesh.rotation.z = 1.48 * sign;
          ent.position.x += fallX * 2.4;
          ent.position.z += fallZ * 2.4;
        } else {
          // charge / quake / cascade / ram: 吹き飛ばし横転大破
          ent.mesh.scale.set(ws * 1.0, ws * 0.76, ws * 1.0);
          ent.mesh.rotation.z = Math.PI * 0.88 * sign;
          ent.mesh.rotation.x = 0.28 * sign;
          const fling = normStyle === 'charge' ? 3.8 : 2.0;
          ent.position.x += fallX * fling;
          ent.position.z += fallZ * fling;
        }
        ent.mesh.position.copy(ent.position);
        if (ent.statusRing) ent.statusRing.visible = false;

        if (this.worldManager) {
          this.worldManager.destructionStats.totalDestroyed++;
          this.worldManager.destructionStats.byCategory.vehicle =
            (this.worldManager.destructionStats.byCategory.vehicle || 0) + 1;
          this.worldManager.spawnDebrisBurst(
            ent.position.x,
            1.2,
            ent.position.z,
            'vehicle',
            normStyle,
            10,
            fallX,
            fallZ,
            1.0
          );
          this.worldManager._queueCascade(
            targetProxy,
            fallX,
            fallZ,
            options.cascadeDepth || 0,
            sm,
            jm,
            options.onCascadeEvent || null
          );
        }

        sm?.playPropBreak?.('vehicle', speciesId, true);
        jm?.triggerPropDestructionJuice?.(ent.position, 'vehicle', normStyle, true, fallX, fallZ);

        hits.push({
          building: targetProxy,
          category: 'vehicle',
          isProp: true,
          isDynamicVehicle: true,
          destructionStyle: normStyle,
          isCascade: !!options.isCascade,
          destroyed: true,
          damageDealt: effectiveDmg,
          remainingHp: 0,
          maxHp: ent.vehicleMaxHp || 110,
          gpReward: gpBase
        });
      } else {
        const wasPristine = ent.vehicleState === 'pristine';
        ent.vehicleState = 'cracked';
        const dmgRatio = 1 - Math.max(0, ent.vehicleHp) / Math.max(1, ent.vehicleMaxHp || 110);
        ent._vehicleCrackedTilt = (0.2 + dmgRatio * 0.16) * sign;
        ent.mesh.rotation.z = ent._vehicleCrackedTilt;
        ent.mesh.scale.set(ent.worldScale, ent.worldScale * (1 - dmgRatio * 0.12), ent.worldScale);

        this.worldManager?.spawnDebrisBurst(
          ent.position.x,
          1.0,
          ent.position.z,
          'vehicle',
          normStyle,
          4,
          fallX,
          fallZ,
          0.6
        );
        sm?.playPropBreak?.('vehicle', speciesId, false);
        jm?.triggerPropDestructionJuice?.(ent.position, 'vehicle', normStyle, false, fallX, fallZ);

        hits.push({
          building: targetProxy,
          category: 'vehicle',
          isProp: true,
          isDynamicVehicle: true,
          destructionStyle: normStyle,
          isCascade: !!options.isCascade,
          destroyed: false,
          wasPristine,
          damageDealt: effectiveDmg,
          remainingHp: Math.ceil(ent.vehicleHp),
          maxHp: ent.vehicleMaxHp || 110,
          gpReward: wasPristine ? 110 : 50
        });
      }
    }

    return hits;
  }
}
