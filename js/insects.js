// js/insects.js
// 5種の昆虫のプロシージャル3Dモデル生成（将来Blenderモデルへ差し替え可能なファクトリ構造）と
// プレイヤー昆虫の移動物理・アニメーション・固有能力（Spaceキー）の実装

import * as THREE from 'three';
import {
  INSECT_SPECIES,
  computeGrowthFromGp,
  bodyLengthToWorldScale,
  PREDATION_RATING,
  TERRITORY_SYSTEM
} from './constants.js';
import { WORLD_BOUNDS } from './world.js';
import { getInsectPhotoTextures } from './textures.js';

// 将来BlenderのGLTFアセットに差し替えるためのレジストリ（未登録時はプリミティブ生成を使用）
const customAssetRegistry = new Map();

export function registerCustomInsectAsset(speciesId, prototypeObject3D) {
  customAssetRegistry.set(speciesId, prototypeObject3D);
}

/**
 * Three.jsプリミティブ（球・円柱・円錐・カプセル等）を組み合わせて昆虫の3Dモデルを生成
 * @param {string} speciesId - 'ant' | 'beetle' | 'mantis' | 'dragonfly' | 'spider'
 * @param {object} options - 色オーバーライドなど
 * @returns {{ root: THREE.Group, legs: Array, wings: Array, weapons: Array }}
 */
export function createInsectModel(speciesId, options = {}) {
  const spec = INSECT_SPECIES[speciesId] || INSECT_SPECIES.ant;
  const root = new THREE.Group();
  root.name = `insect_${speciesId}`;
  root.userData.assetKey = `insect:${speciesId}`;

  // カスタムBlenderアセットが登録されていればクローンして返す
  if (customAssetRegistry.has(speciesId)) {
    const cloned = customAssetRegistry.get(speciesId).clone(true);
    root.add(cloned);
    return { root, legs: [], wings: [], weapons: [] };
  }

  const primaryColor = options.colorPrimary ?? 0xffffff;
  const secondaryColor = options.colorSecondary ?? 0xffffff;
  const accentColor = options.colorAccent ?? spec.colorAccent;

  // v4: 5種それぞれの写真風体表・複眼・翅脈テクスチャ＋バンプマップを適用（単色マテリアルから脱却）
  const photoTex = getInsectPhotoTextures(speciesId);

  const matPrimary = new THREE.MeshStandardMaterial({
    map: photoTex.primaryMap,
    bumpMap: photoTex.bumpMap,
    bumpScale: speciesId === 'beetle' ? 0.014 : 0.022,
    color: primaryColor,
    roughness: speciesId === 'beetle' ? 0.14 : speciesId === 'ant' ? 0.26 : 0.42,
    metalness: speciesId === 'beetle' ? 0.42 : speciesId === 'ant' ? 0.25 : 0.12
  });
  const matSecondary = new THREE.MeshStandardMaterial({
    map: photoTex.secondaryMap,
    bumpMap: photoTex.bumpMap,
    bumpScale: 0.018,
    color: secondaryColor,
    roughness: speciesId === 'beetle' ? 0.2 : 0.36,
    metalness: 0.18
  });
  const matAccent = new THREE.MeshStandardMaterial({
    map: photoTex.secondaryMap,
    bumpMap: photoTex.bumpMap,
    bumpScale: 0.012,
    color: accentColor,
    roughness: 0.3,
    metalness: 0.22
  });
  const matEye = new THREE.MeshStandardMaterial({
    map: photoTex.eyeMap,
    color: 0xffffff,
    roughness: 0.12,
    metalness: 0.48
  });
  const matWing = new THREE.MeshStandardMaterial({
    map: photoTex.wingMap,
    color: 0xffffff,
    transparent: true,
    opacity: speciesId === 'dragonfly' ? 0.86 : 0.76,
    roughness: 0.08,
    metalness: 0.24,
    side: THREE.DoubleSide
  });

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const legs = [];
  const wings = [];
  const weapons = [];

  // 共通の関節付き脚生成ヘルパー（大腿節＋脛節の2段円柱・円錐）
  function addArticulatedLeg(attachX, attachY, attachZ, side, angleYaw, femurLen, tibiaLen, thickness) {
    const legPivot = new THREE.Group();
    legPivot.position.set(attachX * side, attachY, attachZ);
    legPivot.rotation.y = angleYaw * side;

    // 大腿節（斜め上外へ伸びる）
    const femurGeo = new THREE.CylinderGeometry(thickness, thickness * 0.8, femurLen, 8);
    femurGeo.translate(0, femurLen * 0.5, 0);
    const femur = new THREE.Mesh(femurGeo, matPrimary);
    femur.rotation.z = -side * 1.05;
    femur.castShadow = true;
    legPivot.add(femur);

    // 脛節（先端から地面へ伸びる円錐）
    const knee = new THREE.Group();
    knee.position.set(side * Math.sin(1.05) * femurLen, Math.cos(1.05) * femurLen, 0);
    const tibiaGeo = new THREE.ConeGeometry(thickness * 0.85, tibiaLen, 8);
    tibiaGeo.translate(0, -tibiaLen * 0.5, 0);
    const tibia = new THREE.Mesh(tibiaGeo, matSecondary);
    tibia.rotation.z = side * 0.28;
    tibia.castShadow = true;
    knee.add(tibia);
    legPivot.add(knee);

    bodyGroup.add(legPivot);
    legs.push({
      pivot: legPivot,
      side,
      baseYaw: angleYaw * side,
      index: legs.length
    });
  }

  // 種別ごとのプロシージャル造形（進行方向は +Z）
  if (speciesId === 'ant') {
    // 頭部・胸部・腹柄節・腹部のくびれ構造
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 12), matPrimary);
    head.scale.set(1.0, 0.82, 1.15);
    head.position.set(0, 0.36, 0.62);
    head.castShadow = true;
    bodyGroup.add(head);

    const thorax = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.38, 8, 12), matSecondary);
    thorax.rotation.x = Math.PI * 0.5;
    thorax.position.set(0, 0.34, 0.08);
    thorax.castShadow = true;
    bodyGroup.add(thorax);

    const petiole = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), matPrimary);
    petiole.position.set(0, 0.32, -0.28);
    bodyGroup.add(petiole);

    const abdomen = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 14), matPrimary);
    abdomen.scale.set(0.95, 0.9, 1.32);
    abdomen.position.set(0, 0.42, -0.78);
    abdomen.castShadow = true;
    bodyGroup.add(abdomen);

    // 複眼・大顎・触角
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), matEye);
      eye.position.set(s * 0.2, 0.42, 0.72);
      bodyGroup.add(eye);

      const mandible = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.24, 6), matAccent);
      mandible.rotation.x = Math.PI * 0.5;
      mandible.rotation.y = -s * 0.35;
      mandible.position.set(s * 0.11, 0.28, 0.96);
      bodyGroup.add(mandible);
      weapons.push(mandible);

      const antGeo = new THREE.CylinderGeometry(0.018, 0.012, 0.45, 6);
      const antenna = new THREE.Mesh(antGeo, matSecondary);
      antenna.position.set(s * 0.14, 0.55, 0.95);
      antenna.rotation.x = 0.75;
      antenna.rotation.z = -s * 0.35;
      bodyGroup.add(antenna);
    }

    // 6本脚
    const zOffsets = [0.28, 0.04, -0.2];
    const yaws = [0.45, 0.0, -0.45];
    for (let i = 0; i < 3; i++) {
      addArticulatedLeg(0.16, 0.3, zOffsets[i], -1, yaws[i], 0.38, 0.45, 0.032);
      addArticulatedLeg(0.16, 0.3, zOffsets[i], 1, yaws[i], 0.38, 0.45, 0.032);
    }
  } else if (speciesId === 'beetle') {
    // カブトムシ：重厚な前胸背板・光沢のある上翅・Y字長角＋小角
    const abdomen = new THREE.Mesh(new THREE.SphereGeometry(0.56, 18, 14), matPrimary);
    abdomen.scale.set(1.05, 0.72, 1.35);
    abdomen.position.set(0, 0.45, -0.32);
    abdomen.castShadow = true;
    bodyGroup.add(abdomen);

    const thorax = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), matSecondary);
    thorax.scale.set(1.05, 0.78, 0.95);
    thorax.position.set(0, 0.46, 0.36);
    thorax.castShadow = true;
    bodyGroup.add(thorax);

    // 胸部小角
    const smallHorn = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.45, 8), matPrimary);
    smallHorn.rotation.x = Math.PI * 0.38;
    smallHorn.position.set(0, 0.68, 0.68);
    bodyGroup.add(smallHorn);

    // 頭部＆巨大頭角（Y字先端）
    const hornGroup = new THREE.Group();
    hornGroup.position.set(0, 0.38, 0.65);
    const mainHorn = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.11, 0.92, 10), matAccent);
    mainHorn.rotation.x = Math.PI * 0.32;
    mainHorn.position.set(0, 0.22, 0.38);
    hornGroup.add(mainHorn);

    for (const s of [-1, 1]) {
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.22, 6), matAccent);
      tip.position.set(s * 0.08, 0.48, 0.78);
      tip.rotation.x = Math.PI * 0.25;
      tip.rotation.z = -s * 0.4;
      hornGroup.add(tip);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), matEye);
      eye.position.set(s * 0.24, 0.06, 0.05);
      hornGroup.add(eye);
    }
    bodyGroup.add(hornGroup);
    weapons.push(hornGroup);

    // 翅（内羽2枚）
    for (const s of [-1, 1]) {
      const wingPivot = new THREE.Group();
      wingPivot.position.set(s * 0.2, 0.68, 0.08);
      const wingMesh = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.02, 0.85), matWing);
      wingMesh.position.set(s * 0.28, 0, -0.35);
      wingPivot.add(wingMesh);
      bodyGroup.add(wingPivot);
      wings.push({ pivot: wingPivot, side: s });
    }

    // 太く力強い6本脚
    const zOffsets = [0.42, 0.02, -0.38];
    const yaws = [0.4, 0.0, -0.42];
    for (let i = 0; i < 3; i++) {
      addArticulatedLeg(0.36, 0.32, zOffsets[i], -1, yaws[i], 0.42, 0.48, 0.055);
      addArticulatedLeg(0.36, 0.32, zOffsets[i], 1, yaws[i], 0.42, 0.48, 0.055);
    }
  } else if (speciesId === 'mantis') {
    // カマキリ：逆三角形の頭部、細長い前胸、2本の巨大な捕脚（鎌）、細長い腹部と羽
    const abdomen = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.85, 8, 12), matPrimary);
    abdomen.rotation.x = Math.PI * 0.46;
    abdomen.position.set(0, 0.42, -0.58);
    abdomen.castShadow = true;
    bodyGroup.add(abdomen);

    // 立ち上がった長い前胸
    const prothorax = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.72, 10), matSecondary);
    prothorax.rotation.x = -Math.PI * 0.22;
    prothorax.position.set(0, 0.66, 0.28);
    prothorax.castShadow = true;
    bodyGroup.add(prothorax);

    // 逆三角形の頭部＋大きな複眼
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.32, 5), matSecondary);
    head.rotation.x = Math.PI;
    head.position.set(0, 0.96, 0.56);
    bodyGroup.add(head);

    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 10), matEye);
      eye.position.set(s * 0.19, 1.02, 0.6);
      bodyGroup.add(eye);

      // 巨大な鎌（前脚）
      const scythePivot = new THREE.Group();
      scythePivot.position.set(s * 0.14, 0.78, 0.46);
      const coxa = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.42, 8), matSecondary);
      coxa.rotation.x = Math.PI * 0.35;
      coxa.position.set(0, -0.1, 0.18);
      scythePivot.add(coxa);

      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.58, 6), matAccent);
      blade.rotation.x = Math.PI * 0.68;
      blade.position.set(0, -0.05, 0.48);
      scythePivot.add(blade);

      bodyGroup.add(scythePivot);
      weapons.push(scythePivot);

      // 背中の羽
      const wingPivot = new THREE.Group();
      wingPivot.position.set(s * 0.12, 0.58, -0.05);
      const wingMesh = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.02, 1.05), matWing);
      wingMesh.position.set(s * 0.1, 0, -0.48);
      wingPivot.add(wingMesh);
      bodyGroup.add(wingPivot);
      wings.push({ pivot: wingPivot, side: s });
    }

    // 歩行用の中脚・後脚（4本＋捕脚2本＝6本脚）
    const zOffsets = [-0.05, -0.45];
    const yaws = [0.15, -0.4];
    for (let i = 0; i < 2; i++) {
      addArticulatedLeg(0.18, 0.36, zOffsets[i], -1, yaws[i], 0.52, 0.58, 0.032);
      addArticulatedLeg(0.18, 0.36, zOffsets[i], 1, yaws[i], 0.52, 0.58, 0.032);
    }
  } else if (speciesId === 'dragonfly') {
    // トンボ（オニヤンマ）：黒と黄色の長い腹部、緑の巨大複眼、4枚の透明な翅
    const thorax = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), matPrimary);
    thorax.scale.set(0.9, 0.95, 1.25);
    thorax.position.set(0, 0.52, 0.25);
    thorax.castShadow = true;
    bodyGroup.add(thorax);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 12), matSecondary);
    head.position.set(0, 0.56, 0.68);
    bodyGroup.add(head);

    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 12), matEye);
      eye.position.set(s * 0.14, 0.6, 0.76);
      bodyGroup.add(eye);
    }

    // 縞模様の細長い尻尾（腹部）
    for (let seg = 0; seg < 6; seg++) {
      const segMat = seg % 2 === 0 ? matPrimary : matSecondary;
      const segMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.26, 10), segMat);
      segMesh.rotation.x = Math.PI * 0.5;
      segMesh.position.set(0, 0.5, -0.15 - seg * 0.24);
      segMesh.castShadow = true;
      bodyGroup.add(segMesh);
    }

    // 4枚の大きな透明翅（前翅2枚・後翅2枚）
    for (const zWing of [0.35, 0.1]) {
      for (const s of [-1, 1]) {
        const wingPivot = new THREE.Group();
        wingPivot.position.set(s * 0.22, 0.72, zWing);
        const wingGeo = new THREE.BoxGeometry(1.35, 0.015, 0.24);
        const wingMesh = new THREE.Mesh(wingGeo, matWing);
        wingMesh.position.set(s * 0.68, 0, 0);
        wingPivot.add(wingMesh);
        bodyGroup.add(wingPivot);
        wings.push({ pivot: wingPivot, side: s, offset: zWing });
      }
    }

    // 6本の脚
    const zOffsets = [0.42, 0.24, 0.06];
    const yaws = [0.35, 0.0, -0.35];
    for (let i = 0; i < 3; i++) {
      addArticulatedLeg(0.2, 0.34, zOffsets[i], -1, yaws[i], 0.35, 0.42, 0.026);
      addArticulatedLeg(0.2, 0.34, zOffsets[i], 1, yaws[i], 0.35, 0.42, 0.026);
    }
  } else if (speciesId === 'spider') {
    // クモ（ジョロウグモ）：頭胸部＋鮮やかな縞模様の腹部＋8本の長い脚＋単眼8個＋鋏角
    const cephalothorax = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 12), matPrimary);
    cephalothorax.scale.set(1.0, 0.72, 1.1);
    cephalothorax.position.set(0, 0.38, 0.32);
    cephalothorax.castShadow = true;
    bodyGroup.add(cephalothorax);

    const abdomen = new THREE.Mesh(new THREE.SphereGeometry(0.48, 16, 14), matSecondary);
    abdomen.scale.set(0.92, 0.85, 1.32);
    abdomen.position.set(0, 0.48, -0.45);
    abdomen.castShadow = true;
    bodyGroup.add(abdomen);

    // 腹部の赤・黒アクセント帯
    const band1 = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.055, 8, 18), matPrimary);
    band1.position.set(0, 0.48, -0.32);
    bodyGroup.add(band1);
    const band2 = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.06, 8, 18), matAccent);
    band2.position.set(0, 0.48, -0.62);
    bodyGroup.add(band2);

    // 複数の眼と鋏角
    for (const s of [-1, 1]) {
      const eye1 = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), matAccent);
      eye1.position.set(s * 0.09, 0.46, 0.59);
      bodyGroup.add(eye1);
      const eye2 = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), matAccent);
      eye2.position.set(s * 0.17, 0.45, 0.55);
      bodyGroup.add(eye2);

      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.22, 6), matPrimary);
      fang.rotation.x = Math.PI * 0.72;
      fang.position.set(s * 0.09, 0.28, 0.62);
      bodyGroup.add(fang);
      weapons.push(fang);
    }

    // クモ特有の8本脚（左右4対）
    const zOffsets = [0.46, 0.34, 0.20, 0.06];
    const yaws = [0.62, 0.22, -0.22, -0.65];
    for (let i = 0; i < 4; i++) {
      addArticulatedLeg(0.24, 0.36, zOffsets[i], -1, yaws[i], 0.55, 0.64, 0.034);
      addArticulatedLeg(0.24, 0.36, zOffsets[i], 1, yaws[i], 0.55, 0.64, 0.034);
    }
  }

  return { root, legs, wings, weapons };
}

/**
 * プレイヤーが操作する昆虫クラス
 */
export class PlayerInsect {
  constructor(scene, speciesId) {
    this.scene = scene;
    this.speciesId = speciesId;
    this.spec = INSECT_SPECIES[speciesId] || INSECT_SPECIES.ant;

    // 成長・ステータス
    this.gp = 0;
    this.maxHp = this.spec.maxHp;
    this.hp = this.maxHp;
    this.invincibleTimer = 0;

    const initialGrowth = computeGrowthFromGp(0, this.spec.initialBodyLength);
    this.stageObj = initialGrowth.stageObj;
    this.bodyLength = initialGrowth.bodyLength;
    this.worldScale = bodyLengthToWorldScale(this.bodyLength);

    // 位置・速度・向き
    this.position = new THREE.Vector3(
      this.spec.spawnPos.x,
      this.spec.spawnPos.y,
      this.spec.spawnPos.z
    );
    this.velocity = new THREE.Vector3();
    this.yaw = 0; // +Z方向が0
    this.flightOffset = 0; // トンボ飛行高度オフセット
    this.walkCycle = 0;

    // 能力ステータス
    this.abilityActiveTimer = 0;
    this.abilityCooldownTimer = 0;
    this.isChargingHorn = false; // カブトムシ長押し突進フラグ
    this.webTraps = []; // クモが設置した巣トラップ一覧

    // 隠蔽・擬態ステータス（§3 捕食者クラス分離）
    this.stealthState = {
      isStealthed: true,
      stealthFactor: 1.0,
      reason: '草むら',
      mimicryBonus: false,
      isExposed: false
    };

    // 登攀ステータス（§2 建物・木登り）
    this.isClimbingWall = false;
    this.isClimbingTree = false;
    this.climbHeight = 0;
    this.climbPitch = 0;

    // 縄張り制覇ステータス（§6-2）
    this.capturedTerritories = [];

    // コンボ＆段階評価ステータス（有能感の多面的一撃フィードバック）
    this.comboCount = 0;
    this.comboTimer = 0;
    this.lastEatTime = 0;

    // 成長段階に応じた解放アクション（できることの拡大）
    this.pounceTimer = 0;     // Stage 3: パウンス（大跳躍）持続タイマー
    this.pounceCooldown = 0;  // パウンスクールダウン
    this.isPouncing = false;
    this.pounceApexY = 0;     // パウンス時のジャンプ高度
    this.quakeEffectTimer = 0; // Stage 5: メガ地響きエフェクト

    // Stage 7 建造物破壊インパクト制御（衝突インパクト主体＋重複連打防止）
    this._buildingImpactCooldowns = new Map();
    this._attackSeqId = 0;
    this._hitBuildingsInSeq = new Set();

    // 3Dモデル生成
    const modelData = createInsectModel(speciesId);
    this.mesh = modelData.root;
    this.legs = modelData.legs;
    this.wings = modelData.wings;
    this.weapons = modelData.weapons;

    // 能力エフェクト用メッシュ（突進オーラ、スラッシュ波、ダッシュリング）
    this.effectGroup = new THREE.Group();
    this.mesh.add(this.effectGroup);
    this._buildAbilityEffectMeshes();

    this.scene.add(this.mesh);
    this.syncTransform();
  }

  _buildAbilityEffectMeshes() {
    // カブトムシ突進コーンエフェクト
    const chargeGeo = new THREE.ConeGeometry(0.95, 1.8, 16, 1, true);
    chargeGeo.rotateX(Math.PI * 0.5);
    const chargeMat = new THREE.MeshBasicMaterial({
      color: 0xffaa22,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide
    });
    this.chargeEffectMesh = new THREE.Mesh(chargeGeo, chargeMat);
    this.chargeEffectMesh.position.set(0, 0.5, 1.1);
    this.chargeEffectMesh.visible = false;
    this.effectGroup.add(this.chargeEffectMesh);

    // カマキリ鎌スラッシュ三日月エフェクト
    const slashGeo = new THREE.RingGeometry(0.7, 2.2, 24, 1, -Math.PI * 0.42, Math.PI * 0.84);
    slashGeo.rotateX(-Math.PI * 0.5);
    slashGeo.rotateY(Math.PI * 0.5);
    const slashMat = new THREE.MeshBasicMaterial({
      color: 0x88ff33,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide
    });
    this.slashEffectMesh = new THREE.Mesh(slashGeo, slashMat);
    this.slashEffectMesh.position.set(0, 0.65, 0.6);
    this.slashEffectMesh.visible = false;
    this.effectGroup.add(this.slashEffectMesh);

    // アリ高速ダッシュのオーラリング
    const dashGeo = new THREE.TorusGeometry(0.85, 0.06, 8, 24);
    dashGeo.rotateX(Math.PI * 0.5);
    const dashMat = new THREE.MeshBasicMaterial({
      color: 0x00e5ff,
      transparent: true,
      opacity: 0.65
    });
    this.dashEffectMesh = new THREE.Mesh(dashGeo, dashMat);
    this.dashEffectMesh.position.set(0, 0.4, 0);
    this.dashEffectMesh.visible = false;
    this.effectGroup.add(this.dashEffectMesh);
  }

  addGp(amount) {
    const prevStage = this.stageObj.stage;
    this.gp += amount;
    const growth = computeGrowthFromGp(this.gp, this.spec.initialBodyLength);
    this.stageObj = growth.stageObj;
    this.bodyLength = growth.bodyLength;
    this.worldScale = bodyLengthToWorldScale(this.bodyLength);

    // 捕食で少しHP回復
    this.hp = Math.min(this.maxHp, this.hp + Math.min(18, Math.max(3, amount * 0.15)));
    return this.stageObj.stage > prevStage;
  }

  /**
   * 現在のGPに基づいて成長（Stage・体長・スケール）を再計算
   */
  updateGrowth() {
    const growth = computeGrowthFromGp(this.gp, this.spec.initialBodyLength);
    this.stageObj = growth.stageObj;
    this.bodyLength = growth.bodyLength;
    this.worldScale = bodyLengthToWorldScale(this.bodyLength);
    if (this.mesh) {
      this.mesh.scale.setScalar(this.worldScale);
    }
  }

  // -------------------------------------------------------------
  // できることの拡大（成長段階ごとの解放アクション）判定・発動
  // -------------------------------------------------------------

  /**
   * Stage 2+: 捕食吸引バキューム有効か
   */
  hasVacuumChomp() {
    return this.stageObj.stage >= 2;
  }

  /**
   * 成長段階に応じた捕食吸引半径倍率
   */
  getVacuumMultiplier() {
    const s = this.stageObj.stage;
    if (s <= 1) return 1.0;
    if (s === 2) return 1.45; // Stage 2: 捕食吸引解禁
    if (s === 3) return 1.65;
    if (s === 4) return 1.95;
    if (s === 5) return 2.30;
    return 3.0; // Stage 6: カイジュウ・ランページ超巨大吸引
  }

  /**
   * Stage 3+: パウンス（大跳躍）を発動可能か
   */
  canPounce() {
    return this.stageObj.stage >= 3 && this.pounceCooldown <= 0 && !this.isPouncing;
  }

  /**
   * パウンス（大跳躍）を発動: 前方へ猛スピードで跳び出し、段差や水面を一気に飛び越える
   */
  triggerPounce(soundManager, onEventText) {
    if (!this.canPounce()) return false;

    this.isPouncing = true;
    this.pounceTimer = 0.48; // 跳躍持続時間
    this.pounceCooldown = this.stageObj.stage >= 7 ? 1.4 : 2.4; // Stage 7 は怪獣跳躍を軽快に
    this.pounceApexY = Math.max(2.0, this.worldScale * 2.2);
    this._attackSeqId++;
    this._hitBuildingsInSeq.clear();
    this._buildingImpactCooldowns.clear();

    // 前方へ瞬時に初速加算（大ジャンプ）
    const scaleFactor = Math.pow(this.worldScale, 0.62);
    const jumpSpeed = this.spec.moveSpeed * 2.65 * scaleFactor;
    this.velocity.x = Math.sin(this.yaw) * jumpSpeed;
    this.velocity.z = Math.cos(this.yaw) * jumpSpeed;

    soundManager?.playPounce();
    onEventText?.('🦘【パウンス猛跳躍】前方へ大ジャンプ！段差や水面を一気に跳躍！');
    return true;
  }

  /**
   * Stage 4+: 捕食者威嚇オーラ（周囲の人間・小動物が恐慌・立ちすくむ）
   */
  hasIntimidationAura() {
    return this.stageObj.stage >= 4;
  }

  /**
   * Stage 5+: メガクエイク地響き（着地や突進時に周囲の車を怯ませる）
   */
  hasMegaQuake() {
    return this.stageObj.stage >= 5;
  }

  /**
   * Stage 6: カイジュウ・ランページ（王者の暴走）
   */
  hasKaijuRampage() {
    return this.stageObj.stage >= 6;
  }

  /**
   * 捕食・活動の多面的段階評価システム（大きさ・速さ・奇襲・コンボ）
   * @param {object} ent 捕食された獲物
   * @param {boolean} isSpecialAttack 固有能力で捕食したか
   * @param {object} soundManager サウンドマネージャー
   * @returns {object} 評価結果 { rank, rankObj, comboCount, bonuses, multiplier, totalGp, rawGp }
   */
  evaluatePredation(ent, isSpecialAttack = false, soundManager = null) {
    const now = performance.now() * 0.001;

    // 1. 連続捕食コンボ（4.2秒以内の連鎖判定）
    if (this.comboTimer > 0) {
      this.comboCount += 1;
    } else {
      this.comboCount = 1;
    }
    this.comboTimer = PREDATION_RATING.comboWindow;
    this.lastEatTime = now;

    let score = 20; // 基本スコア
    let multiplier = 1.0 + Math.min(1.0, (this.comboCount - 1) * 0.15); // コンボ倍率
    const bonuses = [];

    // コンボスコア加算
    score += Math.min(100, (this.comboCount - 1) * 20);

    // 2. 速さ・跳躍評価（SPEED BITE / POUNCE STRIKE）
    const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    const speedRatio = horizSpeed / Math.max(1, this.spec.moveSpeed * Math.pow(this.worldScale / 0.46, 0.58));
    if (this.isPouncing) {
      bonuses.push(PREDATION_RATING.bonuses.pounceStrike.badge);
      multiplier += 0.35;
      score += 45;
    } else if (this.abilityActiveTimer > 0 || speedRatio > 1.35) {
      bonuses.push(PREDATION_RATING.bonuses.speedBite.badge);
      multiplier += 0.25;
      score += 35;
    }

    // 3. 奇襲評価（STEALTH AMBUSH）
    if (ent.isSleeping) {
      bonuses.push(PREDATION_RATING.bonuses.stealthAmbush.badge);
      multiplier += 0.30;
      score += 40;
    }

    // 4. 技あり特殊評価（TACTICAL STRIKE）
    if (isSpecialAttack || ent.stunnedTimer > 0 || ent.trappedTimer > 0) {
      bonuses.push(PREDATION_RATING.bonuses.tacticalStrike.badge);
      multiplier += 0.25;
      score += 35;
    }

    // 5. 大きさ・格上撃破評価（GIANT SLAYER）
    if (ent.bodyLength >= this.bodyLength * 0.88) {
      bonuses.push(PREDATION_RATING.bonuses.giantSlayer.badge);
      multiplier += 0.50;
      score += 60;
    }

    // 総合ランク判定（SSS / S / A / B / C / D）
    let rankObj = PREDATION_RATING.rankTiers[PREDATION_RATING.rankTiers.length - 1];
    for (const tier of PREDATION_RATING.rankTiers) {
      if (score >= tier.minScore) {
        rankObj = tier;
        break;
      }
    }

    const rawGp = ent.gpValue || 20;
    const totalGp = Math.round(rawGp * multiplier);

    // サウンド即時フィードバック
    if (soundManager) {
      soundManager.playCombo(this.comboCount);
      if (rankObj.rank === 'S' || rankObj.rank === 'SSS' || rankObj.rank === 'A') {
        soundManager.playRankFanfare(rankObj.rank);
      }
    }

    return {
      rank: rankObj.rank,
      rankObj,
      score,
      comboCount: this.comboCount,
      bonuses,
      multiplier,
      totalGp,
      rawGp
    };
  }

  takeDamage(amount, knockbackDir = null) {
    if (this.invincibleTimer > 0) {
      return { damaged: false, killed: false, actualDamage: 0 };
    }
    // 事故死・即死を完全に防止：1発の被ダメージを最大HPの40%に上限制限
    const cappedDamage = Math.min(this.maxHp * 0.40, amount);
    this.hp = Math.max(0, this.hp - cappedDamage);
    this.invincibleTimer = 1.8; // 1.8秒の十分な無敵離脱時間

    if (knockbackDir) {
      // 天敵から遠ざかる方向へ強力なノックバック（小型昆虫でも猫の攻撃から一撃で安全圏へ脱出）
      const kbStrength = Math.max(14.0, 24 * Math.pow(this.worldScale, 0.45));
      this.velocity.x += knockbackDir.x * kbStrength;
      this.velocity.z += knockbackDir.z * kbStrength;
      this.velocity.y += 4.5; // 上方向にポップアップして安全圏へ脱出
    }

    const killed = this.hp <= 0;
    return {
      damaged: true,
      killed,
      actualDamage: cappedDamage
    };
  }

  /**
   * Stage 7 建造物への衝突インパクトダメージ適用（dt 比例ではなく一撃インパクト主体）
   */
  _applyBuildingImpact(
    worldManager,
    radius,
    damage,
    attackType,
    soundManager,
    juiceManager,
    onEventText,
    { cooldownSec = 0.65, oncePerSeq = false } = {}
  ) {
    if (this.stageObj.stage < 7 || !worldManager?.attackBuildingAt) return [];
    const hits = worldManager.attackBuildingAt(
      this.position,
      radius,
      damage,
      attackType,
      this.speciesId,
      soundManager,
      juiceManager,
      (b) => {
        if (oncePerSeq && this._hitBuildingsInSeq.has(b.id)) return false;
        if ((this._buildingImpactCooldowns.get(b.id) || 0) > 0) return false;
        return true;
      }
    );

    if (hits.length > 0) {
      let collapsedMsg = null;
      let hitMsg = null;
      for (const hit of hits) {
        this._buildingImpactCooldowns.set(hit.building.id, cooldownSec);
        if (oncePerSeq) this._hitBuildingsInSeq.add(hit.building.id);
        this.addGp(hit.gpReward);
        if (hit.destroyed) {
          collapsedMsg = `🏚️💥【完全崩壊】${hit.building.name} を粉砕！ (+${hit.gpReward} GP)`;
        } else if (!hitMsg) {
          hitMsg = `💥 ${hit.building.name} に激突！ (残り耐久 ${hit.remainingHp} / ${hit.maxHp})`;
        }
      }
      if (collapsedMsg) {
        onEventText?.(collapsedMsg);
      } else if (hitMsg) {
        onEventText?.(hitMsg);
      }
    }
    return hits;
  }

  /**
   * Spaceキーで固有能力を発動
   */
  activateAbility(preyManager, onEventText, soundManager, worldManager = null, juiceManager = null) {
    if (this.abilityCooldownTimer > 0 || this.abilityActiveTimer > 0) {
      return false;
    }

    const ab = this.spec.ability;
    const cdScale = this.stageObj.stage >= 7 ? 0.20 : 1.0;
    this._attackSeqId++;
    this._hitBuildingsInSeq.clear();
    this._buildingImpactCooldowns.clear();
    soundManager?.playAbility(this.speciesId);

    if (this.speciesId === 'ant') {
      this.abilityCooldownTimer = ab.cooldown * cdScale;
      this.abilityActiveTimer = ab.duration;
      onEventText?.('【高速ダッシュ】フェロモン加速発動！');
    } else if (this.speciesId === 'beetle') {
      // カブトムシ長押し突進：長押し中のみ突進。クールダウンは停止（キー離しor最大時間到達）時に開始
      this.abilityActiveTimer = ab.duration;
      this.isChargingHorn = true;
      this.abilityCooldownTimer = 0;
      // 前方へ一気に初速を与える
      const scaleFactor = Math.pow(this.worldScale, 0.65);
      const speed = this.spec.moveSpeed * ab.chargeSpeedMultiplier * scaleFactor;
      this.velocity.x = Math.sin(this.yaw) * speed;
      this.velocity.z = Math.cos(this.yaw) * speed;
      onEventText?.('【突進】ホーンチャージ！長押しで突進、離して即停止！');
    } else if (this.speciesId === 'mantis') {
      this.abilityCooldownTimer = ab.cooldown * cdScale;
      this.abilityActiveTimer = ab.duration;
      // 前方の獲物を即座にスラッシュ＆捕食判定
      if (preyManager) {
        const hitCount = preyManager.performMantisSlash(this, onEventText);
        if (hitCount > 0) {
          onEventText?.(`【つかみ＆鎌スラッシュ】${hitCount}匹の獲物を斬り裂き捕食！`);
        } else {
          onEventText?.('【つかみ＆鎌スラッシュ】前方を鋭く薙ぎ払った！');
        }
      }
      if (this.stageObj.stage >= 7 && worldManager) {
        const slashRad = Math.min(20, Math.max(6.0, this.worldScale * 0.95));
        this._applyBuildingImpact(worldManager, slashRad, 150, 'slash', soundManager, juiceManager, onEventText, {
          cooldownSec: 0.45,
          oncePerSeq: true
        });
      }
    } else if (this.speciesId === 'dragonfly') {
      this.abilityCooldownTimer = ab.cooldown * cdScale;
      this.abilityActiveTimer = ab.duration;
      onEventText?.('【飛行】上空へ飛翔！地上の敵を完全回避！');
    } else if (this.speciesId === 'spider') {
      this.abilityCooldownTimer = ab.cooldown * cdScale;
      this.abilityActiveTimer = 0.4;
      this._deploySpiderWeb(ab.duration, ab.maxTraps);
      onEventText?.('【巣トラップ】粘着の巣を展開！触れた獲物を足止め！');
      if (this.stageObj.stage >= 7 && worldManager) {
        const webRad = Math.min(20, Math.max(6.0, this.worldScale * 0.95));
        this._applyBuildingImpact(worldManager, webRad, 120, 'quake', soundManager, juiceManager, onEventText, {
          cooldownSec: 0.45,
          oncePerSeq: true
        });
      }
    }
    return true;
  }

  /**
   * カブトムシのボタン離しによる突進即停止
   */
  releaseChargeAbility(soundManager, juiceManager) {
    if (this.speciesId === 'beetle' && this.isChargingHorn) {
      this.stopCharge(soundManager, juiceManager);
    }
  }

  /**
   * 突進停止処理：その場で即座に静止し、スタン獲物の手前で捕食可能にする
   */
  stopCharge(soundManager = null, juiceManager = null) {
    if (this.speciesId === 'beetle' && (this.abilityActiveTimer > 0 || this.isChargingHorn)) {
      this.isChargingHorn = false;
      this.abilityActiveTimer = 0;
      const cdScale = this.stageObj.stage >= 7 ? 0.20 : 1.0;
      this.abilityCooldownTimer = this.spec.ability.cooldown * cdScale;
      // 離した瞬間にその場で止まる（慣性を急激に遮断）
      this.velocity.x = 0;
      this.velocity.z = 0;
      soundManager?.playChargeSkid();
      juiceManager?.triggerCameraShake(0.12, 0.16);
      juiceManager?.triggerSkidParticles(this.position, this.yaw);
    }
  }

  _deploySpiderWeb(duration, maxTraps) {
    // 最大数を超えたら古い巣を消去
    while (this.webTraps.length >= maxTraps) {
      const oldest = this.webTraps.shift();
      this.scene.remove(oldest.mesh);
    }

    const radius = Math.max(2.2, this.worldScale * 2.8);
    const webGroup = new THREE.Group();
    webGroup.position.set(this.position.x, this.position.y + 0.08, this.position.z);

    const silkMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide
    });

    // 同心円状の糸
    for (let r = 0.25; r <= 1.0; r += 0.25) {
      const ringGeo = new THREE.RingGeometry(radius * (r - 0.025), radius * r, 16);
      ringGeo.rotateX(-Math.PI * 0.5);
      webGroup.add(new THREE.Mesh(ringGeo, silkMat));
    }
    // 放射状の糸
    for (let i = 0; i < 8; i++) {
      const spokeGeo = new THREE.PlaneGeometry(0.06 * Math.max(1, this.worldScale * 0.4), radius * 2);
      spokeGeo.rotateX(-Math.PI * 0.5);
      spokeGeo.rotateY((i * Math.PI) / 8);
      webGroup.add(new THREE.Mesh(spokeGeo, silkMat));
    }

    this.scene.add(webGroup);
    this.webTraps.push({
      mesh: webGroup,
      position: webGroup.position.clone(),
      radius,
      remainingTime: duration
    });
  }

  isFlying() {
    return this.speciesId === 'dragonfly' && this.abilityActiveTimer > 0;
  }

  isCharging() {
    return this.speciesId === 'beetle' && this.abilityActiveTimer > 0 && this.isChargingHorn;
  }

  /**
   * 隠蔽・擬態状態の判定（§3 捕食者クラス分離）
   */
  getStealthState(worldManager) {
    const pos = this.position;
    const zone = worldManager?.getCurrentZone ? worldManager.getCurrentZone(pos) : null;
    const zoneId = zone ? zone.id : '';

    let isStealthed = false;
    let stealthFactor = 0.0;
    let reason = '';
    let mimicryBonus = false;

    // 1. 排水溝・地下トンネル（最深隠蔽）
    if (zoneId === 'drainage_pipe' || zoneId === 'underground_tunnel' || pos.y < -0.5) {
      isStealthed = true;
      stealthFactor = 1.0;
      reason = '排水溝・地下';
    }
    // 2. ビル壁面への張り付き（登攀中）
    else if (this.isClimbingWall && worldManager?.getClimbableAt && worldManager.getClimbableAt(pos.x, pos.z, pos.y, this.worldScale)?.type === 'building') {
      isStealthed = true;
      stealthFactor = 0.95;
      reason = 'ビル壁面潜伏';
    }
    // 3. 木の幹・葉の上（樹上登攀）
    else if ((this.isClimbingTree || (pos.y > 1.8 && !this.isFlying())) && worldManager?.getClimbableAt && worldManager.getClimbableAt(pos.x, pos.z, pos.y, this.worldScale)?.type === 'tree') {
      isStealthed = true;
      stealthFactor = 0.95;
      reason = '樹上・幹';
    }
    // 4. 自然公園・草むら・河川敷・物陰
    else if (
      zoneId === 'park_grass' ||
      zoneId === 'inokashira' ||
      zoneId === 'tamagawa' ||
      zoneId.startsWith('micro_') ||
      (zone && zone.name && (zone.name.includes('草むら') || zone.name.includes('公園') || zone.name.includes('河川敷') || zone.name.includes('裏')))
    ) {
      isStealthed = true;
      stealthFactor = 0.88;
      reason = '草むら・物陰';
    }

    // 5. 昆虫ごとの擬態（カモフラージュ）ボーナス
    if (this.speciesId === 'mantis' && (reason.includes('草') || reason.includes('樹') || zoneId === 'park_grass')) {
      mimicryBonus = true;
      stealthFactor = Math.min(1.2, stealthFactor + 0.25);
    } else if (this.speciesId === 'beetle' && (reason.includes('樹') || zoneId === 'park_grass' || zoneId === 'inokashira')) {
      mimicryBonus = true;
      stealthFactor = Math.min(1.2, stealthFactor + 0.2);
    } else if (this.speciesId === 'ant' && (reason.includes('排水') || pos.y <= 0.12)) {
      mimicryBonus = true;
      stealthFactor = Math.min(1.2, stealthFactor + 0.2);
    }

    const isExposed = !isStealthed;

    return {
      isStealthed,
      stealthFactor,
      reason: isStealthed ? (mimicryBonus ? `${reason} (擬態)` : reason) : '開けた場所',
      mimicryBonus,
      isExposed
    };
  }

  /**
   * 毎フレーム更新
   */
  update(dt, inputState, cameraYawOrWorldManager, worldManagerOrSound, soundManager = null, juiceManager = null, onEventText = null) {
    let cameraYaw = 0;
    let worldManager = null;
    if (cameraYawOrWorldManager && typeof cameraYawOrWorldManager === 'object') {
      worldManager = cameraYawOrWorldManager;
      soundManager = (worldManagerOrSound && typeof worldManagerOrSound === 'object' && !worldManagerOrSound.getGroundHeightAt) ? worldManagerOrSound : soundManager;
    } else {
      cameraYaw = typeof cameraYawOrWorldManager === 'number' ? cameraYawOrWorldManager : 0;
      worldManager = worldManagerOrSound;
    }
    if (this.invincibleTimer > 0) {
      this.invincibleTimer = Math.max(0, this.invincibleTimer - dt);
    } else if (this.hp < this.maxHp) {
      // 非被弾時の緩やかなHP自然回復（毎秒4HP、プレイヤーを過剰に罰しない設計）
      this.hp = Math.min(this.maxHp, this.hp + 4.0 * dt);
    }

    // カブトムシ長押し突進のキー入力監視・自動停止
    if (this.speciesId === 'beetle' && this.isChargingHorn) {
      if (inputState && !inputState.abilityHold) {
        this.stopCharge(soundManager, juiceManager);
      } else if (this.abilityActiveTimer <= 0) {
        this.stopCharge(soundManager, juiceManager);
      }
    }

    if (this.abilityActiveTimer > 0) {
      this.abilityActiveTimer = Math.max(0, this.abilityActiveTimer - dt);
    }
    if (this.abilityCooldownTimer > 0) {
      this.abilityCooldownTimer = Math.max(0, this.abilityCooldownTimer - dt);
    }

    // 建造物衝突クールダウンの減衰
    if (this._buildingImpactCooldowns.size > 0) {
      for (const [bId, rem] of this._buildingImpactCooldowns.entries()) {
        const nextRem = rem - dt;
        if (nextRem <= 0) {
          this._buildingImpactCooldowns.delete(bId);
        } else {
          this._buildingImpactCooldowns.set(bId, nextRem);
        }
      }
    }

    // 隠蔽ステータスの常時更新
    this.stealthState = this.getStealthState(worldManager);

    // コンボタイマーの減衰
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.comboCount = 0;
      }
    }

    // パウンス（大跳躍）タイマー・クールダウンの減衰
    if (this.pounceCooldown > 0) {
      this.pounceCooldown = Math.max(0, this.pounceCooldown - dt);
    }
    if (this.pounceTimer > 0) {
      this.pounceTimer -= dt;
      if (this.pounceTimer <= 0) {
        this.isPouncing = false;
      }
    }

    // クモの巣トラップ寿命更新
    for (let i = this.webTraps.length - 1; i >= 0; i--) {
      const trap = this.webTraps[i];
      trap.remainingTime -= dt;
      if (trap.remainingTime <= 0) {
        this.scene.remove(trap.mesh);
        this.webTraps.splice(i, 1);
      }
    }

    // スケールに応じた移動速度係数（大きくなっても鈍重にならず快適に探索できるよう調整）
    const scaleSpeedFactor = Math.pow(this.worldScale / 0.46, 0.58);
    let maxSpeed = this.spec.moveSpeed * scaleSpeedFactor;

    if (this.isPouncing) {
      maxSpeed *= 2.4; // パウンス跳躍ブースト
    } else if (this.speciesId === 'ant' && this.abilityActiveTimer > 0) {
      maxSpeed *= this.spec.ability.speedMultiplier;
    } else if (this.speciesId === 'beetle' && this.abilityActiveTimer > 0) {
      maxSpeed *= this.spec.ability.chargeSpeedMultiplier;
    } else if (this.speciesId === 'dragonfly' && this.abilityActiveTimer > 0) {
      maxSpeed *= this.spec.ability.flightSpeedMultiplier;
    }

    // カメラの向きを基準にした移動ベクトル計算
    let moveForward = 0;
    let moveRight = 0;
    if (inputState.forward) moveForward += 1;
    if (inputState.backward) moveForward -= 1;
    if (inputState.right) moveRight += 1;
    if (inputState.left) moveRight -= 1;

    const hasInput = moveForward !== 0 || moveRight !== 0;

    if (this.isCharging()) {
      // カブトムシの突進中は向いている方向へ猛進しつつ少しだけ舵が効く
      if (moveRight !== 0) {
        this.yaw -= moveRight * this.spec.turnSpeed * 0.45 * dt;
      }
      const targetVx = Math.sin(this.yaw) * maxSpeed;
      const targetVz = Math.cos(this.yaw) * maxSpeed;
      this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, targetVx, 8 * dt);
      this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, targetVz, 8 * dt);
    } else if (hasInput) {
      const inputAngle = Math.atan2(moveRight, moveForward);
      // カメラはプレイヤーの後方から見ているため、カメラの前方向は cameraYaw + PI
      const targetYaw = cameraYaw + Math.PI - inputAngle;

      // 昆虫ごとの旋回性能（turnSpeed）で滑らかに回転
      let angleDiff = targetYaw - this.yaw;
      while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
      while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;

      const maxTurn = this.spec.turnSpeed * dt;
      if (Math.abs(angleDiff) <= maxTurn) {
        this.yaw = targetYaw;
      } else {
        this.yaw += Math.sign(angleDiff) * maxTurn;
      }

      // 昆虫ごとの加速度（脚の本数・羽の有無による慣性差）
      const targetVx = Math.sin(this.yaw) * maxSpeed;
      const targetVz = Math.cos(this.yaw) * maxSpeed;
      const accelLerp = Math.min(1, this.spec.acceleration * dt);
      this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, targetVx, accelLerp);
      this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, targetVz, accelLerp);
    } else {
      // 入力なし時は昆虫ごとの摩擦（慣性）で減速
      const frictionLerp = Math.min(1, this.spec.friction * dt);
      this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, 0, frictionLerp);
      this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, 0, frictionLerp);
    }

    // 位置更新と東京20倍拡張ワールド境界（3300×3085m）・地形高さ追従 (§4-1)
    const boundMinX = WORLD_BOUNDS ? WORLD_BOUNDS.minX + 6 : -1640;
    const boundMaxX = WORLD_BOUNDS ? WORLD_BOUNDS.maxX - 6 : 1640;
    const boundMinZ = WORLD_BOUNDS ? WORLD_BOUNDS.minZ + 6 : -1530;
    const boundMaxZ = WORLD_BOUNDS ? WORLD_BOUNDS.maxZ - 6 : 1535;

    const nextX = THREE.MathUtils.clamp(this.position.x + this.velocity.x * dt, boundMinX, boundMaxX);
    const nextZ = THREE.MathUtils.clamp(this.position.z + this.velocity.z * dt, boundMinZ, boundMaxZ);

    this.position.x = nextX;
    this.position.z = nextZ;

    // 建物・樹木の壁面登攀判定 (§2-2)
    // Stage 7 の突進・跳躍・固有能力発動中は壁面へ吸着せず建物を粉砕突破する
    const isStage7Attacking =
      this.stageObj.stage >= 7 &&
      (this.isChargingHorn || this.isPouncing || this.abilityActiveTimer > 0);
    const climbable =
      !isStage7Attacking && worldManager?.getClimbableAt
        ? worldManager.getClimbableAt(this.position.x, this.position.z, this.position.y, this.worldScale)
        : null;

    if (climbable && !this.isFlying()) {
      const topY = climbable.type === 'building' ? climbable.roofY : climbable.tree.canopyY;
      const climbSpeed = this.spec.moveSpeed * 1.35 * Math.pow(this.worldScale, 0.45);

      if (this.position.y < topY - 0.2) {
        // 壁面・樹幹登攀中
        this.isClimbingWall = climbable.type === 'building';
        this.isClimbingTree = climbable.type === 'tree';

        if (inputState?.forward) {
          this.position.y += climbSpeed * dt;
        } else if (inputState?.backward) {
          this.position.y -= climbSpeed * dt;
        }
        // 壁面登攀中は壁面に吸着し、水平方向の抜け・滑り落ちを防止
        this.velocity.x *= 0.1;
        this.velocity.z *= 0.1;
        // 壁面を這い登る姿勢（頭を上へ垂直傾斜）
        this.climbPitch = THREE.MathUtils.lerp(this.climbPitch, -Math.PI * 0.45, 12 * dt);
      } else {
        // 屋上／樹冠の上に登頂到達！通常歩行へ移行
        this.isClimbingWall = false;
        this.isClimbingTree = false;
        this.climbPitch = THREE.MathUtils.lerp(this.climbPitch, 0, 10 * dt);
      }
    } else {
      this.isClimbingWall = false;
      this.isClimbingTree = false;
      this.climbPitch = THREE.MathUtils.lerp(this.climbPitch, 0, 10 * dt);
    }

    // 地形の高さ取得（登攀中の上面、屋上、水面浅瀬、段差スロープを考慮）
    let groundY = worldManager
      ? worldManager.getGroundHeightAt(this.position.x, this.position.z, this.position.y, this.worldScale)
      : 0;

    // Stage 3+: 水面浅瀬走破（池や川の浅瀬でも沈まず水面を疾走）
    if (this.stageObj.stage >= 3 && groundY < 0.05) {
      groundY = Math.max(groundY, 0.02);
    }

    // パウンス猛跳躍の放物線高度
    let pounceHeight = 0;
    if (this.isPouncing && this.pounceTimer > 0) {
      const pProgress = 1.0 - (this.pounceTimer / 0.48);
      pounceHeight = Math.sin(pProgress * Math.PI) * this.pounceApexY;
    }

    // トンボ飛行高度の補間
    const targetFlight = this.isFlying()
      ? Math.max(3.8, this.worldScale * this.spec.ability.flightAltitudeFactor)
      : 0;
    this.flightOffset = THREE.MathUtils.lerp(this.flightOffset, targetFlight, 5.5 * dt);

    if (!this.isClimbingWall && !this.isClimbingTree) {
      const targetY = groundY + this.flightOffset + pounceHeight;
      // 段差登坂時のスタックを防止（登り段差は素早くステップアップし引っかかりを解消）
      const yFollowSpeed = targetY > this.position.y ? 20 : 12;
      this.position.y = THREE.MathUtils.lerp(this.position.y, targetY, yFollowSpeed * dt);
    } else {
      this.position.y = Math.max(groundY, this.position.y);
    }

    // Stage 7 建造物破壊アタック判定（§5-2 / FIX_1121 衝突インパクト主体）
    if (this.stageObj.stage >= 7 && worldManager?.attackBuildingAt) {
      const baseAttackRad = Math.min(18, Math.max(4.8, this.worldScale * 0.72));
      if (this.isChargingHorn) {
        // カブトムシ突進衝突インパクト（通常ビル1〜2発、大型ビル3〜4発、スカイツリー7発で崩壊）
        this._applyBuildingImpact(
          worldManager,
          baseAttackRad * 1.15,
          130,
          'charge',
          soundManager,
          juiceManager,
          onEventText,
          { cooldownSec: 0.65, oncePerSeq: true }
        );
      } else if (this.abilityActiveTimer > 0 && this.speciesId === 'mantis') {
        // カマキリ鎌切断インパクト
        this._applyBuildingImpact(
          worldManager,
          baseAttackRad * 1.35,
          150,
          'slash',
          soundManager,
          juiceManager,
          onEventText,
          { cooldownSec: 0.45, oncePerSeq: true }
        );
      } else if (this.isFlying() && this.speciesId === 'dragonfly') {
        // トンボ急降下ダイブ衝突インパクト
        this._applyBuildingImpact(
          worldManager,
          baseAttackRad * 1.2,
          120,
          'dive',
          soundManager,
          juiceManager,
          onEventText,
          { cooldownSec: 0.65, oncePerSeq: false }
        );
      } else if (this.abilityActiveTimer > 0 && this.speciesId === 'ant') {
        // アリ高速ダッシュ衝突インパクト
        this._applyBuildingImpact(
          worldManager,
          baseAttackRad * 1.1,
          110,
          'charge',
          soundManager,
          juiceManager,
          onEventText,
          { cooldownSec: 0.65, oncePerSeq: false }
        );
      } else if (this.isPouncing) {
        // パウンスクエイク衝撃波インパクト
        this._applyBuildingImpact(
          worldManager,
          baseAttackRad * 1.35,
          140,
          'quake',
          soundManager,
          juiceManager,
          onEventText,
          { cooldownSec: 0.65, oncePerSeq: true }
        );
      } else {
        // Stage 7 怪獣サイズ高速移動時の体当たりインパクト
        const curSpeed = Math.hypot(this.velocity.x, this.velocity.z);
        if (curSpeed > maxSpeed * 0.6) {
          this._applyBuildingImpact(
            worldManager,
            baseAttackRad * 0.85,
            75,
            'charge',
            soundManager,
            juiceManager,
            onEventText,
            { cooldownSec: 0.9, oncePerSeq: false }
          );
        }
      }
    }

    // 脚と羽・武器のアニメーション
    this._animateParts(dt);
    this.syncTransform();
  }

  _animateParts(dt) {
    const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    const normSpeed = horizSpeed / Math.max(0.5, this.worldScale);
    this.walkCycle += (normSpeed * 3.2 + 1.2) * dt;

    // 6本脚（トライポッド歩容）または8本脚（クモのオルタネイト歩容）の関節スイング
    for (let i = 0; i < this.legs.length; i++) {
      const leg = this.legs[i];
      const phaseOffset = (i % 2 === 0 ? 0 : Math.PI) + i * 0.65;
      const swing = Math.sin(this.walkCycle * 3.5 + phaseOffset) * Math.min(0.38, normSpeed * 0.08);
      const lift = Math.max(0, Math.cos(this.walkCycle * 3.5 + phaseOffset)) * Math.min(0.25, normSpeed * 0.06);
      leg.pivot.rotation.y = leg.baseYaw + swing * leg.side;
      leg.pivot.rotation.z = lift * leg.side;
    }

    // 羽ばたきアニメーション
    const isUsingWings =
      this.speciesId === 'dragonfly' ||
      this.isFlying() ||
      this.isCharging() ||
      normSpeed > 4.0;
    for (let i = 0; i < this.wings.length; i++) {
      const w = this.wings[i];
      if (isUsingWings) {
        const freq = this.isFlying() ? 48 : 26;
        const amp = this.isFlying() ? 0.55 : 0.28;
        w.pivot.rotation.z = Math.sin(performance.now() * 0.001 * freq + i) * amp * w.side;
      } else {
        w.pivot.rotation.z = THREE.MathUtils.lerp(w.pivot.rotation.z, 0, 10 * dt);
      }
    }

    // カマキリ鎌スラッシュモーション
    if (this.speciesId === 'mantis') {
      const slashRatio = this.abilityActiveTimer > 0
        ? this.abilityActiveTimer / this.spec.ability.duration
        : 0;
      for (let i = 0; i < this.weapons.length; i++) {
        const w = this.weapons[i];
        w.rotation.x = slashRatio > 0 ? Math.sin(slashRatio * Math.PI * 2) * 0.95 : 0;
      }
    }

    // 能力エフェクトの表示切替
    this.chargeEffectMesh.visible = this.speciesId === 'beetle' && this.abilityActiveTimer > 0;
    this.slashEffectMesh.visible = this.speciesId === 'mantis' && this.abilityActiveTimer > 0;
    this.dashEffectMesh.visible = this.speciesId === 'ant' && this.abilityActiveTimer > 0;

    // 被ダメージ時の点滅
    if (this.invincibleTimer > 0) {
      this.mesh.visible = Math.floor(this.invincibleTimer * 16) % 2 === 0;
    } else {
      this.mesh.visible = true;
    }
  }

  syncTransform() {
    this.mesh.position.copy(this.position);
    this.mesh.rotation.y = this.yaw;
    this.mesh.rotation.x = this.climbPitch !== 0 ? this.climbPitch : (this.isCharging() ? 0.22 : 0);
    this.mesh.scale.setScalar(this.worldScale);
  }

  /**
   * 中〜大型フェーズ新要素: フェロモン縄張りマーキング（§6-2）
   * ランドマーク周辺（45m以内）で発動し拠点を制覇・永続バフ付与
   */
  markTerritory(worldManager, onEventBanner, soundManager, juiceManager) {
    if (this.stageObj.stage < TERRITORY_SYSTEM.minStageRequired) {
      onEventBanner?.('⚠️ 縄張りマーキングは【Stage 4: 人間・中型動物級】から解禁されます！');
      return false;
    }

    const currentZone = worldManager?.getCurrentZone ? worldManager.getCurrentZone(this.position) : null;
    const zoneId = currentZone?.id || 'unknown_area';
    const zoneName = currentZone?.name || '未知のエリア';

    if (this.capturedTerritories.includes(zoneId)) {
      onEventBanner?.(`🏰「${zoneName}」は既にあなたの縄張りです！（制覇済み）`);
      return false;
    }

    this.capturedTerritories.push(zoneId);
    const count = this.capturedTerritories.length;

    // バフ適用: HP全回復、GPボーナス
    this.hp = this.maxHp;
    this.addGp(200);

    soundManager?.playStageUp();
    juiceManager?.triggerCameraShake(0.35, 0.4);
    juiceManager?.spawnPredationBurst(this.position, this.worldScale * 1.5, 36, [0xa855f7, 0xc084fc, 0x38bdf8]);

    onEventBanner?.(`👑【縄張り制覇！】「${zoneName}」にフェロモン拠点を確立！（制覇数: ${count} 拠点 / 永続バフ付与・全回復）`);
    return true;
  }
}
