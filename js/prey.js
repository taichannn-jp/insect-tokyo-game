// js/prey.js
// 獲物・捕食者・車両のプロシージャル3Dモデル生成（将来Blenderモデルへ差し替え可能な構造）と
// スポーン管理・AI行動（追跡／逃走／巡回）・捕食および被ダメージ判定

import * as THREE from 'three';
import { createInsectModel } from './insects.js';
import { bodyLengthToWorldScale, formatBodyLength } from './constants.js';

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
    // 鳥（カラス／野鳥）：流線型の体・くちばし・広がった翼（捕食者として上空旋回）
    const featherMat = new THREE.MeshStandardMaterial({ color: 0x222836, roughness: 0.5 });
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
    }
  } else if (subType === 'car') {
    // 乗用車（セダン／パトカー）：ボディ＋キャビン＋4輪タイヤ＋ヘッドライト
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
    // 大型トラック：運転席キャブ＋巨大コンテナ荷台＋6輪タイヤ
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
  constructor(scene, worldManager, playerSpeciesId) {
    this.scene = scene;
    this.worldManager = worldManager;
    this.playerSpeciesId = playerSpeciesId;
    this.entities = [];

    this._spawnInitialPopulation();
  }

  _spawnInitialPopulation() {
    // 1. 同種の昆虫（微小昆虫級 Stage 1 から捕食可能）: 28匹
    // 上野公園、地中トンネル、排水溝、車の中、コンビニ店内など各所に配置
    const sameLocations = [
      // 上野公園の草むら（各昆虫のスポーン周辺に多めに配置）
      [-14, -48], [-22, -52], [-8, -60], [6, -86], [14, -92], [-26, -82], [-32, -90],
      [18, -38], [26, -42], [-2, -66], [8, -72], [-10, -78], [0, -56], [-18, -68],
      // 地中トンネル内（上野公園地下）
      [-28, -78], [-36, -88], [-16, -94], [-12, -74],
      // 排水溝パイプ内（上野〜港区連絡管）
      [22, -18], [22, -6], [22, 4],
      // 車の中（芝公園パーキング）
      [-29, 24], [-25, 23], [-27, 26],
      // コンビニ店内（浅草通り店）
      [102, -22], [114, -16], [108, -10], [98, -14]
    ];
    for (let i = 0; i < sameLocations.length; i++) {
      const [x, z] = sameLocations[i];
      const length = 0.006 + (i % 5) * 0.0028; // 6mm 〜 17mm
      this.spawnEntity({
        category: 'same_species',
        subType: this.playerSpeciesId,
        displayName: `小型の${this._getInsectShortName(this.playerSpeciesId)}`,
        requiredStage: 1,
        bodyLength: length,
        gpValue: Math.round(18 + length * 1100),
        x,
        z,
        forceUnderground: i >= 14 && i < 18,
        forceInsideCar: i >= 21 && i < 24,
        isAggressivePredator: false
      });
    }

    // 2. 他の昆虫（大型昆虫級 Stage 2 で解放、Stage 1 にとっては強敵も含む）: 24匹
    const allInsectIds = ['ant', 'beetle', 'mantis', 'dragonfly', 'spider'].filter(
      (id) => id !== this.playerSpeciesId
    );
    for (let i = 0; i < 24; i++) {
      const spId = allInsectIds[i % allInsectIds.length];
      const length = 0.018 + (i % 6) * 0.011; // 18mm 〜 73mm
      const angle = (i / 24) * Math.PI * 2;
      const dist = 16 + (i % 5) * 14;
      const x = Math.cos(angle) * dist + 2;
      const z = Math.sin(angle) * dist - 72;
      this.spawnEntity({
        category: 'other_insects',
        subType: spId,
        displayName: `野生の${this._getInsectShortName(spId)}`,
        requiredStage: 2,
        bodyLength: length,
        gpValue: Math.round(38 + length * 550),
        x,
        z,
        isAggressivePredator: i % 2 === 0
      });
    }

    // 3. ネズミ・猫・犬・鳥（小動物ハンター級 Stage 3 で解放、それ以前は危険な捕食者！）: 18匹
    const smallAnimalDefs = [
      { subType: 'mouse', name: '排水溝のドブネズミ', len: 0.11, gp: 90, x: 22, z: -8 }, // 排水溝
      { subType: 'mouse', name: '車内のハツカネズミ', len: 0.095, gp: 85, x: -27, z: 24, insideCar: true }, // 車の中
      { subType: 'mouse', name: 'コンビニネズミ', len: 0.12, gp: 95, x: 112, z: -18 }, // コンビニ
      { subType: 'mouse', name: '上野地下モグラネズミ', len: 0.13, gp: 95, x: -24, z: -84, underground: true }, // 地中
      { subType: 'mouse', name: '上野公園の野ネズミ', len: 0.11, gp: 90, x: -15, z: -98 },
      { subType: 'mouse', name: '芝公園の野ネズミ', len: 0.14, gp: 100, x: 18, z: 28 },
      { subType: 'bird', name: '上野公園のカラス（捕食者）', len: 0.24, gp: 130, x: -8, z: -82 },
      { subType: 'bird', name: '不忍池のムクドリ（捕食者）', len: 0.19, gp: 115, x: 24, z: -48 },
      { subType: 'bird', name: '渋谷スクランブルのカラス（捕食者）', len: 0.26, gp: 135, x: -98, z: 86 },
      { subType: 'cat', name: '谷中・上野の野良猫タマ（捕食者）', len: 0.28, gp: 145, x: -28, z: -34 },
      { subType: 'cat', name: '隅田川沿いのトラ猫（捕食者）', len: 0.32, gp: 155, x: 60, z: -28 },
      { subType: 'cat', name: '押上路地裏の黒猫', len: 0.30, gp: 150, x: 118, z: -58, color: 0x222222 },
      { subType: 'cat', name: '墨田下町の三毛猫', len: 0.27, gp: 140, x: 134, z: 18, color: 0xd97724 },
      { subType: 'dog', name: '墨田の柴犬ポチ', len: 0.42, gp: 175, x: 142, z: -32 },
      { subType: 'dog', name: '浅草通りの番犬ブル', len: 0.48, gp: 190, x: 112, z: 22, color: 0x5c4033 },
      { subType: 'dog', name: '新宿中央公園の散歩犬', len: 0.39, gp: 170, x: -94, z: -56 },
      { subType: 'dog', name: '渋谷ハチ公前の中型犬', len: 0.45, gp: 185, x: -94, z: 96 },
      { subType: 'mouse', name: '歌舞伎町の路地ネズミ', len: 0.12, gp: 90, x: -86, z: -24 }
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
        forceUnderground: !!def.underground,
        forceInsideCar: !!def.insideCar,
        isAggressivePredator: def.subType === 'cat' || def.subType === 'bird' || def.subType === 'dog'
      });
    }

    // 4. 人間（都市の脅威級 Stage 4 で解放）: 14人
    const humanCoords = [
      { name: 'コンビニ店員', x: 98, z: -12, len: 0.85, gp: 260, color: 0x10b981 },
      { name: 'コンビニ買い物客', x: 114, z: -18, len: 1.05, gp: 280, color: 0x3b82f6 },
      { name: '上野公園のランナー', x: -34, z: -64, len: 1.15, gp: 290, color: 0xef4444 },
      { name: '不忍池の散歩者', x: 14, z: -48, len: 0.95, gp: 270, color: 0xf59e0b },
      { name: '東京タワー観光客', x: 16, z: 38, len: 1.25, gp: 310, color: 0x6366f1 },
      { name: 'スカイツリー観光客', x: 126, z: -68, len: 1.1, gp: 290, color: 0xec4899 },
      { name: '墨田区の住民A', x: 146, z: -46, len: 1.35, gp: 320, color: 0x14b8a6 },
      { name: '墨田区の住民B', x: 132, z: 16, len: 1.45, gp: 330, color: 0x8b5cf6 },
      { name: '西新宿のサラリーマン', x: -112, z: -58, len: 1.55, gp: 350, color: 0x1e293b },
      { name: '渋谷スクランブルの若者', x: -112, z: 76, len: 1.3, gp: 310, color: 0x2563eb },
      { name: '渋谷駅の駅員', x: -112, z: 102, len: 1.68, gp: 370, color: 0x1e3a8a },
      { name: 'お台場の観光客', x: 132, z: 138, len: 1.4, gp: 330, color: 0xd97706 },
      { name: '浅草通りの通行人', x: 46, z: -10, len: 1.2, gp: 300, color: 0x059669 },
      { name: '渋谷センター街の通行人', x: -124, z: 68, len: 1.5, gp: 340, color: 0x7c3aed }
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
        isAggressivePredator: true
      });
    }

    // 5. 車（怪獣昆虫級 Stage 5 で解放）: 10台
    const carCoords = [
      { name: '芝公園コンパクトカー', x: -10, z: 54, len: 2.3, gp: 520, color: 0x3b82f6 },
      { name: '東京タワー前セダン', x: 28, z: 34, len: 2.7, gp: 560, color: 0x94a3b8 },
      { name: '東京イエロータクシー', x: -24, z: -10, len: 3.1, gp: 600, color: 0xfacc15 },
      { name: '警視庁パトロールカー', x: 42, z: -10, len: 3.5, gp: 650, color: 0x1e293b },
      { name: '渋谷スポーツクーペ', x: -74, z: 78, len: 3.0, gp: 590, color: 0xef4444 },
      { name: '墨田ファミリーワゴン', x: 118, z: -52, len: 3.8, gp: 680, color: 0x10b981 },
      { name: '新宿駅前タクシー', x: -112, z: -36, len: 3.3, gp: 620, color: 0xf59e0b },
      { name: 'お台場湾岸セダン', x: 124, z: 132, len: 4.2, gp: 720, color: 0x334155 },
      { name: 'レインボーブリッジ走行車', x: 74, z: 100, len: 2.8, gp: 570, color: 0xe2e8f0 },
      { name: '明治通りステーションワゴン', x: -112, z: 24, len: 3.9, gp: 690, color: 0x2563eb }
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
        variantColor: c.color,
        isAggressivePredator: false
      });
    }

    // 6. トラック（究極巨大昆虫王級 Stage 6 で解放・10m超えへ成長！）: 8台
    const truckCoords = [
      { name: '浅草配送トラック（2t）', x: 96, z: 12, len: 5.6, gp: 950, color: 0x059669 },
      { name: 'スカイツリー搬入トラック', x: 152, z: -10, len: 6.2, gp: 1050, color: 0x2563eb },
      { name: '新宿大型カーゴトラック', x: -112, z: -112, len: 7.4, gp: 1180, color: 0xd97706 },
      { name: '渋谷都営路線バス', x: -92, z: 78, len: 8.2, gp: 1250, color: 0x0284c7 },
      { name: 'お台場コンテナトレーラー（10t）', x: 118, z: 154, len: 9.5, gp: 1400, color: 0xdc2626 },
      { name: '靖国通りダンプトラック', x: -78, z: -10, len: 6.8, gp: 1120, color: 0xca8a04 },
      { name: '湾岸長距離輸送トラック', x: 32, z: 78, len: 8.6, gp: 1300, color: 0x4f46e5 },
      { name: 'お台場メガコンボイトラック', x: 162, z: 156, len: 10.2, gp: 1500, color: 0x0f766e }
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
        variantColor: t.color,
        isAggressivePredator: false
      });
    }
  }

  _getInsectShortName(speciesId) {
    const names = {
      ant: 'アリ',
      beetle: 'カブトムシ',
      mantis: 'カマキリ',
      dragonfly: 'トンボ',
      spider: 'クモ'
    };
    return names[speciesId] || '昆虫';
  }

  spawnEntity(cfg) {
    const isInsect = ['ant', 'beetle', 'mantis', 'dragonfly', 'spider'].includes(cfg.subType);
    let meshRoot;
    if (isInsect) {
      const m = createInsectModel(cfg.subType);
      meshRoot = m.root;
    } else {
      meshRoot = createCreaturePrimitiveModel(cfg.subType, cfg.variantColor);
    }

    const worldScale = bodyLengthToWorldScale(cfg.bodyLength);
    meshRoot.scale.setScalar(worldScale);

    // 足元の状態リング（緑＝捕食可能、黄＝スタン／巣拘束中、赤＝危険な格上捕食者）
    const ringGeo = new THREE.RingGeometry(0.68, 0.85, 20);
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

    let initY = 0;
    if (cfg.forceUnderground) {
      initY = -7.2;
    } else if (cfg.forceInsideCar) {
      initY = 1.15;
    } else if (this.worldManager) {
      initY = this.worldManager.getGroundHeightAt(cfg.x, cfg.z, 0, worldScale);
    }

    meshRoot.position.set(cfg.x, initY, cfg.z);
    this.scene.add(meshRoot);

    const chunk = this.worldManager ? this.worldManager.getChunkAt(cfg.x, cfg.z) : null;
    const initialStreamState = chunk ? chunk.state : 'NEAR';
    meshRoot.visible = initialStreamState === 'NEAR';

    const entity = {
      ...cfg,
      mesh: meshRoot,
      statusRing,
      worldScale,
      position: meshRoot.position,
      homeX: cfg.x,
      homeZ: cfg.z,
      homeY: initY,
      chunkKey: chunk ? chunk.key : '0_0',
      streamedState: initialStreamState,
      yaw: Math.random() * Math.PI * 2,
      wanderTimer: Math.random() * 3,
      stunnedTimer: 0,
      trappedTimer: 0,
      alive: true,
      respawnTimer: 0
    };
    this.entities.push(entity);
    if (this.worldManager && this.worldManager.streamingStats) {
      this.worldManager.streamingStats.totalPreyCount = this.entities.length;
    }
    return entity;
  }

  /**
   * プレイヤーがこのエンティティを捕食可能かどうか判定
   */
  canPlayerEat(player, entity, extraSizeMultiplier = 1.0, allowPlusOneStage = false) {
    const maxStageAllowed = player.stageObj.stage + (allowPlusOneStage ? 1 : 0);
    if (entity.requiredStage > maxStageAllowed) {
      return false;
    }

    // カブトムシの突進でスタン中、またはクモの巣で足止め中はより大きな相手まで捕食可能
    let sizeAllowance = 1.12 * extraSizeMultiplier;
    if (entity.stunnedTimer > 0) {
      sizeAllowance = Math.max(sizeAllowance, 1.85);
      if (entity.requiredStage <= player.stageObj.stage + 1) {
        return player.bodyLength * sizeAllowance >= entity.bodyLength;
      }
    }
    if (entity.trappedTimer > 0) {
      sizeAllowance = Math.max(sizeAllowance, 1.45);
    }

    // 同じ成長段階が解放されていれば、原則として自分より小さいか同格の個体を捕食可能
    // すでに解放された下位ステージの獲物は無条件で捕食可能
    if (entity.requiredStage < player.stageObj.stage) {
      return true;
    }
    return player.bodyLength * sizeAllowance >= entity.bodyLength * 0.78;
  }

  /**
   * カマキリの「つかみ＆鎌スラッシュ」による前方扇状範囲の即座捕食
   */
  performMantisSlash(player, onEventText) {
    const reach = Math.max(2.6, player.worldScale * player.spec.ability.reachMultiplier);
    const forwardX = Math.sin(player.yaw);
    const forwardZ = Math.cos(player.yaw);
    let count = 0;

    for (const ent of this.entities) {
      if (!ent.alive) continue;
      const dx = ent.position.x - player.position.x;
      const dz = ent.position.z - player.position.z;
      const dy = Math.abs(ent.position.y - player.position.y);
      const dist = Math.hypot(dx, dz);
      if (dist > reach + ent.worldScale * 0.8 || dy > Math.max(3.0, player.worldScale * 2.2)) {
        continue;
      }

      // 前方130度以内かチェック
      const dot = (dx * forwardX + dz * forwardZ) / Math.max(0.001, dist);
      if (dot > 0.15) {
        // 少し格上（+1ステージ、体長1.65倍まで）も捕食可能
        if (this.canPlayerEat(player, ent, player.spec.ability.bonusSizeAllowance, true)) {
          this._consumeEntity(player, ent, onEventText);
          count++;
        } else {
          // まだ食べられない巨大捕食者でも鎌スラッシュでスタンさせて撃退できる
          ent.stunnedTimer = 3.0;
        }
      }
    }
    return count;
  }

  _consumeEntity(player, ent, onEventText) {
    ent.alive = false;
    ent.mesh.visible = false;
    ent.respawnTimer = 10.0; // 10秒後に再スポーンして常に獲物が枯渇しないようにする

    const stageUp = player.addGp(ent.gpValue);
    onEventText?.(
      `🍴 ${ent.displayName}（${formatBodyLength(ent.bodyLength)}）を捕食！ +${ent.gpValue} GP`,
      stageUp
    );
  }

  update(dt, player, onEventText, onPlayerDead) {
    const pPos = player.position;
    let activeRenderedPrey = 0;

    for (const ent of this.entities) {
      if (!ent.alive) {
        ent.respawnTimer -= dt;
        if (ent.respawnTimer <= 0) {
          ent.alive = true;
          ent.stunnedTimer = 0;
          ent.trappedTimer = 0;
          ent.position.set(ent.homeX, ent.homeY, ent.homeZ);
        } else {
          ent.mesh.visible = false;
          continue;
        }
      }

      // GTA方式チャンクストリーミング連動：現在位置のチャンク状態（NEAR / MID / FAR）を取得
      const chunk = this.worldManager ? this.worldManager.getChunkAt(ent.position.x, ent.position.z) : null;
      const chunkState = chunk ? chunk.state : 'NEAR';
      ent.chunkKey = chunk ? chunk.key : ent.chunkKey;
      ent.streamedState = chunkState;

      // 遠距離チャンク（FAR）の動的エンティティは非表示＆AI更新スキップ（メモリ・CPU・GPU負荷削減）
      if (chunkState === 'FAR') {
        ent.mesh.visible = false;
        continue;
      }

      // 中距離チャンク（MID）では小型の虫・小動物を間引き、大型オブジェクト（人間・車・トラック）または格上のみ簡易表示
      if (chunkState === 'MID') {
        const showInMid = ent.requiredStage >= 4 || ent.requiredStage >= player.stageObj.stage + 1;
        if (!showInMid) {
          ent.mesh.visible = false;
          continue;
        }
        ent.mesh.visible = true;
        ent.statusRing.visible = false; // 中距離では足元リングを非表示にしてドローコール削減
        activeRenderedPrey++;
      } else {
        // 近距離チャンク（NEAR）：フル表示＆足元ステータスリング表示
        ent.mesh.visible = true;
        ent.statusRing.visible = true;
        activeRenderedPrey++;
      }

      if (ent.stunnedTimer > 0) {
        ent.stunnedTimer = Math.max(0, ent.stunnedTimer - dt);
      }
      if (ent.trappedTimer > 0) {
        ent.trappedTimer = Math.max(0, ent.trappedTimer - dt);
      }

      // クモの巣トラップ接触判定
      for (const trap of player.webTraps) {
        const tdx = ent.position.x - trap.position.x;
        const tdz = ent.position.z - trap.position.z;
        if (tdx * tdx + tdz * tdz <= Math.pow(trap.radius + ent.worldScale * 0.5, 2)) {
          ent.trappedTimer = Math.max(ent.trappedTimer, 1.5);
        }
      }

      const edibleNow = this.canPlayerEat(player, ent);
      const isThreat = !edibleNow && ent.bodyLength > player.bodyLength * 0.95;

      // ステータスリングの色更新
      if (ent.stunnedTimer > 0 || ent.trappedTimer > 0) {
        ent.statusRing.material.color.setHex(0xffe600); // 黄色：スタン／足止め中
      } else if (edibleNow) {
        ent.statusRing.material.color.setHex(0x22ff66); // 緑：今食べられる獲物
      } else {
        ent.statusRing.material.color.setHex(0xff3344); // 赤：危険な格上／未解放
      }

      // プレイヤーとの距離計算
      const dx = pPos.x - ent.position.x;
      const dz = pPos.z - ent.position.z;
      const dy = pPos.y - ent.position.y;
      const distXZ = Math.hypot(dx, dz);

      // AI移動速度
      let baseSpeed = 3.2 * Math.pow(ent.worldScale / 0.46, 0.52);
      if (ent.trappedTimer > 0) {
        baseSpeed *= 0.15; // クモの巣で85%減速
      }

      if (ent.stunnedTimer > 0) {
        // スタン中はひっくり返って回転
        ent.mesh.rotation.z = Math.sin(performance.now() * 0.025) * 0.45;
      } else {
        ent.mesh.rotation.z = 0;
        const detectRange = Math.max(14, ent.worldScale * 9);

        if (edibleNow && distXZ < detectRange && Math.abs(dy) < 5) {
          // 食べられる獲物はプレイヤーから逃げる
          ent.yaw = Math.atan2(-dx, -dz);
          ent.position.x += Math.sin(ent.yaw) * baseSpeed * 0.85 * dt;
          ent.position.z += Math.cos(ent.yaw) * baseSpeed * 0.85 * dt;
        } else if (
          isThreat &&
          ent.isAggressivePredator &&
          distXZ < detectRange &&
          Math.abs(dy) < 4.5 &&
          !player.isFlying()
        ) {
          // 格上の捕食者（鳥・猫・犬・上位昆虫など）はプレイヤーを追いかけてくる
          ent.yaw = Math.atan2(dx, dz);
          ent.position.x += Math.sin(ent.yaw) * baseSpeed * 0.92 * dt;
          ent.position.z += Math.cos(ent.yaw) * baseSpeed * 0.92 * dt;
        } else {
          // 通常巡回（ホーム座標の周辺をランダムウォーク）
          ent.wanderTimer -= dt;
          if (ent.wanderTimer <= 0) {
            ent.wanderTimer = 2.0 + Math.random() * 3.5;
            const toHomeX = ent.homeX - ent.position.x;
            const toHomeZ = ent.homeZ - ent.position.z;
            if (Math.hypot(toHomeX, toHomeZ) > 18) {
              ent.yaw = Math.atan2(toHomeX, toHomeZ);
            } else {
              ent.yaw += (Math.random() - 0.5) * 2.2;
            }
          }
          ent.position.x += Math.sin(ent.yaw) * baseSpeed * 0.5 * dt;
          ent.position.z += Math.cos(ent.yaw) * baseSpeed * 0.5 * dt;
        }

        // 鳥は少し浮遊する
        const flyOffset = ent.subType === 'bird' ? 1.2 + Math.sin(performance.now() * 0.004 + ent.homeX) * 0.6 : 0;
        ent.position.y = ent.homeY + flyOffset;
        ent.mesh.rotation.y = ent.yaw;
      }

      // 接触判定（捕食 or 被ダメージ）
      const hitRadius = player.worldScale * 0.72 + ent.worldScale * 0.68;
      const verticalReach = Math.max(1.8, (player.worldScale + ent.worldScale) * 0.95);

      if (distXZ <= hitRadius && Math.abs(dy) <= verticalReach) {
        // カブトムシの突進（チャージ）中は格上の相手もスタンさせる！
        if (
          player.isCharging() &&
          ent.stunnedTimer <= 0 &&
          ent.bodyLength <= player.bodyLength * player.spec.ability.bonusSizeAllowance
        ) {
          ent.stunnedTimer = player.spec.ability.stunDuration;
          onEventText?.(`💥 突進ヒット！${ent.displayName}を怯ませた！今なら食べられる！`);
        }

        if (this.canPlayerEat(player, ent)) {
          this._consumeEntity(player, ent, onEventText);
        } else if (ent.stunnedTimer <= 0 && !player.isFlying()) {
          // 自分より大きい捕食者・車両に触れるとダメージを受ける
          const kbDir = {
            x: distXZ > 0.01 ? dx / distXZ : 1,
            z: distXZ > 0.01 ? dz / distXZ : 0
          };
          const dmg = ent.bodyLength > player.bodyLength * 3.0 ? 34 : 20;
          const took = player.takeDamage(dmg, kbDir);
          if (took) {
            onEventText?.(`⚠️ 危険！格上の「${ent.displayName}」に襲われた！（-${dmg} HP）`);
            if (player.hp <= 0) {
              if (this.worldManager && this.worldManager.streamingStats) {
                this.worldManager.streamingStats.activePreyCount = activeRenderedPrey;
              }
              onPlayerDead?.(ent);
              return;
            }
          }
        }
      }
    }

    if (this.worldManager && this.worldManager.streamingStats) {
      this.worldManager.streamingStats.activePreyCount = activeRenderedPrey;
    }
  }
}
