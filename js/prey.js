// js/prey.js
// 獲物・捕食者・生物のプロシージャル3Dモデル生成と、
// 全17地区の超高密度生態系・時間帯生活パターン（昼・夕・夜）・捕食フィードバックジュース管理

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

    this._spawnInitialPopulation();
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

      // トンボ 初期スポーン: x:22, z:-36 の目の前
      { x: 22, z: -33.8, intro: 'dragonfly' }, { x: 22, z: -31.2, intro: 'dragonfly' },
      { x: 22, z: -28.2, intro: 'dragonfly' }, { x: 22, z: -24.8, intro: 'dragonfly' },

      // クモ 初期スポーン: x:-4, z:-68 の目の前
      { x: -4, z: -65.8, intro: 'spider' }, { x: -4, z: -63.2, intro: 'spider' },
      { x: -4, z: -60.2, intro: 'spider' }, { x: -4, z: -56.8, intro: 'spider' }
    ];

    const sameLocations = [
      ...introRunDefs,
      // 上野公園 草むら・大樹根元・池周辺
      { x: -14, z: -48 }, { x: -22, z: -52 }, { x: -8, z: -60 }, { x: 6, z: -86 },
      { x: 14, z: -92 }, { x: -26, z: -82 }, { x: -32, z: -90 }, { x: 18, z: -38 },
      { x: 26, z: -42 }, { x: -2, z: -66 }, { x: 8, z: -72 }, { x: -10, z: -78 },
      // 地中トンネル
      { x: -28, z: -78, ug: true }, { x: -36, z: -88, ug: true }, { x: -16, z: -94, ug: true }, { x: -12, z: -74, ug: true },
      // 排水溝パイプ
      { x: 22, z: -18 }, { x: 22, z: -6 }, { x: 22, z: 4 },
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
        forceInsideCar: !!loc.car,
        activeSchedule: 'all', // 小型昆虫は1日中どこかの隙間に生息
        isAggressivePredator: false
      });
    }

    // ---------------------------------------------------------
    // 2. 他の野生昆虫（Stage 2: 大型昆虫級解放、時間帯生態差あり）: 62匹
    // 昼行性（バッタ・チョウ・トンボ）と夜行性（ガ・甲虫・ゴキブリ）の生活スケジュール
    // ---------------------------------------------------------
    const allInsectIds = ['ant', 'beetle', 'mantis', 'dragonfly', 'spider'].filter(
      (id) => id !== this.playerSpeciesId
    );

    const wildInsectDefs = [
      // 上野公園（バッタ・甲虫・カマキリ）
      { sp: 'beetle', name: 'ケヤキのヤマトカブト', x: -24, z: -82, sched: 'night', len: 0.048, gp: 65 },
      { sp: 'mantis', name: '草むらのオオカマキリ', x: -6, z: -68, sched: 'day', len: 0.065, gp: 75 },
      { sp: 'dragonfly', name: '不忍池のシオカラトンボ', x: 12, z: -54, sched: 'day', len: 0.052, gp: 68 },
      { sp: 'ant', name: '大樹のクロオオアリ兵隊', x: -18, z: -76, sched: 'all', len: 0.016, gp: 42 },
      { sp: 'spider', name: '藪の中のジョロウグモ', x: -30, z: -88, sched: 'all', len: 0.028, gp: 52 },

      // 秋葉原（自販機・ネオン街の走光性昆虫・蛾・ゴキブリ）
      { sp: 'spider', name: '自販機裏のアシダカグモ', x: 36, z: -40, sched: 'night', len: 0.038, gp: 58 },
      { sp: 'ant', name: 'メイドカフェ裏のイエヒメアリ群', x: 32, z: -44, sched: 'all', len: 0.012, gp: 38 },
      { sp: 'mantis', name: 'ネオン街の迷いカマキリ', x: 40, z: -38, sched: 'night', len: 0.058, gp: 70 },
      { sp: 'beetle', name: '配電盤に潜むチャバネ甲虫', x: 34, z: -46, sched: 'night', len: 0.025, gp: 48 },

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
      { sp: 'beetle', name: 'お台場海浜公園の甲虫', x: 136, z: 142, sched: 'night', len: 0.036, gp: 56 }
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
        activeSchedule: def.sched,
        isAggressivePredator: true
      });
    }

    // ---------------------------------------------------------
    // 3. ネズミ・猫・犬・鳥・カエル・カニ（Stage 3: 小動物級）: 68匹
    // 昼行性鳥類・カエル、夜行性ネズミ・野良猫の生活サイクル
    // ---------------------------------------------------------
    const smallAnimalDefs = [
      // 上野公園（カラス、スズメ、不忍池のカエル、野良猫、野ネズミ）
      { subType: 'bird', name: '上野公園のハシブトガラス（捕食者）', len: 0.26, gp: 135, x: -8, z: -82, sched: 'day' },
      { subType: 'bird', name: '不忍池のカルガモ', len: 0.28, gp: 140, x: 20, z: -46, sched: 'day' },
      { subType: 'frog', name: '不忍池のトウキョウダルマガエル', len: 0.09, gp: 80, x: 6, z: -50, sched: 'twilight' },
      { subType: 'cat', name: '谷中・上野の野良猫タマ（捕食者）', len: 0.30, gp: 145, x: -28, z: -34, sched: 'night' },
      { subType: 'mouse', name: '上野公園の野ネズミ', len: 0.11, gp: 90, x: -15, z: -98, sched: 'night' },
      { subType: 'mouse', name: '排水溝のドブネズミ', len: 0.12, gp: 92, x: 22, z: -8, sched: 'all' },
      { subType: 'mouse', name: '車内のハツカネズミ', len: 0.095, gp: 85, x: -27, z: 24, car: true, sched: 'all' },

      // 秋葉原（路地裏クマネズミ、自販機猫、鳩）
      { subType: 'mouse', name: '秋葉原ジャンク通りのクマネズミ', len: 0.13, gp: 95, x: 38, z: -42, sched: 'night' },
      { subType: 'cat', name: '秋葉原自販機裏の三毛猫', len: 0.28, gp: 142, x: 34, z: -48, sched: 'night', color: 0xd97724 },
      { subType: 'bird', name: '万世橋のドバト', len: 0.20, gp: 110, x: 42, z: -32, sched: 'day' },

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
        forceInsideCar: !!def.car,
        activeSchedule: def.sched || 'all',
        isAggressivePredator: ['cat', 'bird', 'dog'].includes(def.subType)
      });
    }

    // ---------------------------------------------------------
    // 4. 人間（Stage 4: 都市の脅威級解放、通勤・観光・生活スケジュール）: 46人
    // 昼間は観光客・店員、夕方は帰宅ラッシュ、夜は歓楽街の酔客・メイド
    // ---------------------------------------------------------
    const humanCoords = [
      // 上野公園
      { name: '上野公園の朝ランナー', x: -34, z: -64, len: 1.15, gp: 290, color: 0xef4444, sched: 'day' },
      { name: '不忍池の散歩老人', x: 14, z: -48, len: 0.95, gp: 270, color: 0xf59e0b, sched: 'day' },
      { name: '西郷銅像前の観光ガイド', x: -6, z: -78, len: 1.25, gp: 310, color: 0x3b82f6, sched: 'day' },
      // コンビニ
      { name: 'コンビニ店員（昼番）', x: 98, z: -12, len: 0.85, gp: 260, color: 0x10b981, sched: 'day' },
      { name: 'コンビニ夜勤バイト', x: 104, z: -14, len: 0.90, gp: 270, color: 0x64748b, sched: 'night' },
      { name: 'コンビニ買い物客', x: 114, z: -18, len: 1.05, gp: 280, color: 0x3b82f6, sched: 'all' },
      // 秋葉原
      { name: '秋葉原のメイドカフェ店員', x: 36, z: -38, len: 1.15, gp: 290, color: 0xf43f5e, sched: 'all' },
      { name: '秋葉原の電子工作マニア', x: 30, z: -44, len: 1.35, gp: 310, color: 0x3b82f6, sched: 'day' },
      { name: '中央通りのコスプレイヤー', x: 42, z: -40, len: 1.20, gp: 300, color: 0xa855f7, sched: 'twilight' },
      // 東京駅・丸の内
      { name: '丸の内のエリート銀行員', x: 12, z: -8, len: 1.6, gp: 360, color: 0x1e293b, sched: 'day' },
      { name: '行幸通りの散歩ビジネスマン', x: -6, z: 2, len: 1.45, gp: 330, color: 0x475569, sched: 'day' },
      { name: '東京駅丸の内口の駅員', x: 16, z: 4, len: 1.55, gp: 350, color: 0x1e3a8a, sched: 'all' },
      // 浅草・両国
      { name: '浅草の人力車車夫', x: 76, z: -92, len: 1.55, gp: 350, color: 0x0f172a, sched: 'day' },
      { name: '浅草寺の外国人観光客A', x: 84, z: -86, len: 1.4, gp: 320, color: 0x059669, sched: 'day' },
      { name: '仲見世通りの着物観光客', x: 80, z: -96, len: 1.25, gp: 310, color: 0xec4899, sched: 'day' },
      // 六本木
      { name: '六本木ヒルズのセレブ', x: -40, z: 64, len: 1.5, gp: 340, color: 0x8b5cf6, sched: 'night' },
      { name: '六本木クラブ街の警備員', x: -46, z: 60, len: 1.65, gp: 365, color: 0x1e293b, sched: 'night' },
      // 豊洲市場
      { name: '豊洲市場の競り人', x: 248, z: 152, len: 1.5, gp: 340, color: 0x0284c7, sched: 'day' },
      { name: '水産仲卸のターレ運転手', x: 254, z: 164, len: 1.4, gp: 325, color: 0x16a34a, sched: 'day' },
      // 品川
      { name: '品川の新幹線運転士', x: 8, z: 162, len: 1.6, gp: 355, color: 0x1e293b, sched: 'all' },
      { name: '品川駅港南口の通勤ラッシュ客', x: -4, z: 154, len: 1.45, gp: 330, color: 0x334155, sched: 'twilight' },
      // 池袋
      { name: '池袋サンシャイン通りの若者', x: -118, z: -198, len: 1.35, gp: 320, color: 0xa855f7, sched: 'day' },
      { name: '池袋西口の酔客', x: -126, z: -212, len: 1.3, gp: 310, color: 0xd97706, sched: 'night' },
      // 井の頭公園
      { name: '井の頭公園のスワンボート客', x: -272, z: 12, len: 1.4, gp: 325, color: 0x10b981, sched: 'day' },
      { name: '池畔ベンチの読書家', x: -282, z: 6, len: 1.25, gp: 310, color: 0x64748b, sched: 'day' },
      // 多摩川河川敷
      { name: '多摩川河川敷の投げ釣り人', x: -92, z: 292, len: 1.55, gp: 350, color: 0x84cc16, sched: 'day' },
      { name: '土手のサイクリング選手', x: -104, z: 282, len: 1.45, gp: 335, color: 0x06b6d4, sched: 'day' },
      // 新宿・渋谷・お台場
      { name: '西新宿のサラリーマン', x: -112, z: -58, len: 1.55, gp: 350, color: 0x1e293b, sched: 'day' },
      { name: '歌舞伎町の客引き', x: -116, z: -76, len: 1.4, gp: 325, color: 0x111827, sched: 'night' },
      { name: '渋谷スクランブルの若者A', x: -112, z: 76, len: 1.3, gp: 310, color: 0x2563eb, sched: 'all' },
      { name: '渋谷スクランブルの若者B', x: -106, z: 80, len: 1.35, gp: 320, color: 0xf43f5e, sched: 'all' },
      { name: '渋谷センター街の通行人', x: -124, z: 68, len: 1.5, gp: 340, color: 0x7c3aed, sched: 'night' },
      { name: '東京タワー観光客', x: 16, z: 38, len: 1.25, gp: 310, color: 0x6366f1, sched: 'day' },
      { name: 'お台場海浜公園のカップル', x: 132, z: 138, len: 1.4, gp: 330, color: 0xd97706, sched: 'twilight' }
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
    // 5. 乗用車・パトカー・タクシー（Stage 5: 怪獣昆虫級解放）: 24台
    // ---------------------------------------------------------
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
      { name: '明治通りステーションワゴン', x: -112, z: 24, len: 3.9, gp: 690, color: 0x2563eb },
      // 新規地区車両
      { name: '秋葉原キャラクター痛車', x: 28, z: -38, len: 2.9, gp: 580, color: 0xf43f5e },
      { name: '丸の内役員専用黒塗りハイヤー', x: 14, z: 4, len: 3.4, gp: 640, color: 0x09090b },
      { name: '浅草観光人力車（車扱い）', x: 78, z: -84, len: 2.4, gp: 510, color: 0x854d0e },
      { name: '六本木高級オープンクーペ', x: -46, z: 64, len: 3.2, gp: 620, color: 0x1d4ed8 },
      { name: '六本木スーパーカー', x: -38, z: 70, len: 3.6, gp: 660, color: 0xe11d48 },
      { name: '豊洲市場小型ターレットトラック', x: 252, z: 158, len: 2.4, gp: 530, color: 0x16a34a },
      { name: '品川駅前タクシー', x: -8, z: 146, len: 3.2, gp: 610, color: 0xfacc15 },
      { name: '池袋明治通りパトカー', x: -120, z: -200, len: 3.4, gp: 640, color: 0x18181b }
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
        activeSchedule: 'all',
        isAggressivePredator: false
      });
    }

    // ---------------------------------------------------------
    // 6. 大型トラック・バス・新幹線（Stage 6: 巨大昆虫王級解放）: 16台
    // ---------------------------------------------------------
    const truckCoords = [
      { name: '浅草配送トラック（2t）', x: 96, z: 12, len: 5.6, gp: 950, color: 0x059669 },
      { name: 'スカイツリー搬入トラック', x: 152, z: -10, len: 6.2, gp: 1050, color: 0x2563eb },
      { name: '新宿大型カーゴトラック', x: -112, z: -112, len: 7.4, gp: 1180, color: 0xd97706 },
      { name: '渋谷都営路線バス', x: -92, z: 78, len: 8.2, gp: 1250, color: 0x0284c7 },
      { name: 'お台場コンテナトレーラー（10t）', x: 118, z: 154, len: 9.5, gp: 1400, color: 0xdc2626 },
      { name: '靖国通りダンプトラック', x: -78, z: -10, len: 6.8, gp: 1120, color: 0xca8a04 },
      { name: '湾岸長距離輸送トラック', x: 32, z: 78, len: 8.6, gp: 1300, color: 0x4f46e5 },
      { name: 'お台場メガコンボイトラック', x: 162, z: 156, len: 10.2, gp: 1500, color: 0x0f766e },
      // 新規地区大型車両・列車
      { name: '秋葉原電子パーツ配送トラック', x: 42, z: -44, len: 6.0, gp: 1020, color: 0xeab308 },
      { name: '丸の内定期観光バス（はとバス風）', x: 4, z: -12, len: 9.8, gp: 1450, color: 0xfacc15 },
      { name: '豊洲大型活魚輸送冷凍車', x: 260, z: 150, len: 8.8, gp: 1350, color: 0x0284c7 },
      { name: '多摩川河川工事ダンプトラック', x: -98, z: 280, len: 7.2, gp: 1150, color: 0xd97706 },
      { name: '新幹線N700系（巨大新幹線）', x: 8, z: 165, len: 12.8, gp: 2200, color: 0xf8fafc }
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
        activeSchedule: 'all',
        isAggressivePredator: false
      });
    }

    console.log(`[PreyManager] Initial population spawned: ${this.entities.length} creatures across 17 districts.`);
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
      alive: true,
      respawnTimer: 0,
      stunnedTimer: 0,
      trappedTimer: 0,
      isSleeping: false,
      wanderTimer: Math.random() * 3
    };

    this.entities.push(entity);
    return entity;
  }

  canPlayerEat(player, ent, bonusSizeAllowance = 1.0, isSpecialAttack = false) {
    if (!ent.alive) return false;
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
    const forwardX = Math.sin(player.yaw);
    const forwardZ = Math.cos(player.yaw);
    const reach = Math.max(3.2, player.worldScale * player.spec.ability.reachMultiplier);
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
        if (this.canPlayerEat(player, ent, player.spec.ability.bonusSizeAllowance, true)) {
          this._consumeEntity(player, ent, onEventText, null, true);
          count++;
        } else {
          ent.stunnedTimer = 3.0;
        }
      }
    }
    return count;
  }

  _consumeEntity(player, ent, onEventText, camera = null, isSpecialAttack = false) {
    ent.alive = false;
    ent.mesh.visible = false;
    ent.respawnTimer = 10.0;

    // 段階評価（コンボ・速さ・奇襲・大きさ・総合ランク）を算出
    const rating = player.evaluatePredation
      ? player.evaluatePredation(ent, isSpecialAttack, this.soundManager)
      : {
          rank: 'C',
          rankObj: { label: 'C RANK', color: '#fff' },
          comboCount: 1,
          bonuses: [],
          multiplier: 1.0,
          totalGp: ent.gpValue
        };

    const stageUp = player.addGp(rating.totalGp);

    // 1. 捕食ジュース演出発動（ヒットストップ＋シェイク＋3Dエキス光球バースト＋段階評価ポップアップ）
    if (this.juiceManager) {
      this.juiceManager.triggerPredationJuice(
        ent.position,
        ent.worldScale,
        rating.totalGp,
        ent.displayName,
        camera,
        rating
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

    const bonusStr = rating.bonuses && rating.bonuses.length > 0 ? ` [${rating.bonuses.join(' ')}]` : '';
    const comboStr = rating.comboCount > 1 ? ` (COMBO x${rating.comboCount}!)` : '';
    onEventText?.(
      `🍴【${rating.rankObj.label}】${ent.displayName}（${formatBodyLength(ent.bodyLength)}）捕食！ +${rating.totalGp} GP${comboStr}${bonusStr}`,
      stageUp
    );
  }

  update(dt, player, onEventText, onPlayerDead, gameHour = 12.0, camera = null) {
    const pPos = player.position;
    let activeRenderedPrey = 0;
    let dangerClose = false;
    let closestThreat = null;
    let minThreatDist = 999;

    // 現在の時間帯フェーズ判定
    let currentPhase = 'day';
    if (gameHour >= 16.5 && gameHour < 19.5) {
      currentPhase = 'twilight';
    } else if (gameHour >= 19.5 || gameHour < 6.0) {
      currentPhase = 'night';
    }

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

      // プレイヤーとの距離（LODカリング）
      const dx = pPos.x - ent.position.x;
      const dz = pPos.z - ent.position.z;
      const dy = pPos.y - ent.position.y;
      const distXZ = Math.hypot(dx, dz);

      // 距離130以上は非表示＆AI更新スキップ（DrawCallsとCPU負荷の大幅削減）
      if (distXZ > 130) {
        ent.mesh.visible = false;
        continue;
      }

      // 近傍（距離55以内）のみ足元ステータスリングを表示してドローコール最適化
      const isVeryClose = distXZ < 55;
      ent.mesh.visible = true;
      ent.statusRing.visible = isVeryClose;
      activeRenderedPrey++;

      // ---------------------------------------------------------
      // 時間帯（昼・夕・夜）による生活パターンの適用
      // ---------------------------------------------------------
      const sched = ent.activeSchedule || 'all';
      const isActiveNow =
        sched === 'all' ||
        sched === currentPhase ||
        (sched === 'night' && currentPhase === 'night') ||
        (sched === 'day' && currentPhase === 'day') ||
        (sched === 'twilight' && (currentPhase === 'twilight' || currentPhase === 'night'));

      ent.isSleeping = !isActiveNow;

      if (ent.stunnedTimer > 0) {
        ent.stunnedTimer = Math.max(0, ent.stunnedTimer - dt);
      }
      if (ent.trappedTimer > 0) {
        ent.trappedTimer = Math.max(0, ent.trappedTimer - dt);
      }

      // クモの巣トラップ判定
      for (const trap of player.webTraps) {
        const tdx = ent.position.x - trap.position.x;
        const tdz = ent.position.z - trap.position.z;
        if (tdx * tdx + tdz * tdz <= Math.pow(trap.radius + ent.worldScale * 0.5, 2)) {
          ent.trappedTimer = Math.max(ent.trappedTimer, 1.5);
        }
      }

      const edibleNow = this.canPlayerEat(player, ent);
      const isThreat = !edibleNow && ent.bodyLength > player.bodyLength * 0.95;

      // 天敵接近検出（距離30以内、かつ活動中の格上天敵）
      if (isThreat && !ent.isSleeping && distXZ < 30 && Math.abs(dy) < 5.5) {
        dangerClose = true;
        if (distXZ < minThreatDist) {
          minThreatDist = distXZ;
          closestThreat = ent;
        }
      }

      // 足元リングの色
      if (isVeryClose) {
        if (ent.isSleeping) {
          ent.statusRing.material.color.setHex(0x38bdf8); // 水色：睡眠中（捕食しやすいボーナス）
        } else if (ent.stunnedTimer > 0 || ent.trappedTimer > 0) {
          ent.statusRing.material.color.setHex(0xffe600); // 黄色：スタン／拘束中
        } else if (edibleNow) {
          ent.statusRing.material.color.setHex(0x22ff66); // 緑色：今食べられる獲物
        } else {
          // 危険な格上：接近時は警告パルス発光
          if (distXZ < 30) {
            const pulse = (Math.sin(performance.now() * 0.02) + 1) * 0.5;
            ent.statusRing.material.color.setRGB(1.0, pulse * 0.25, pulse * 0.25);
          } else {
            ent.statusRing.material.color.setHex(0xff3344); // 赤色：危険な格上
          }
        }
      }

      // AI移動速度
      let baseSpeed = 3.2 * Math.pow(ent.worldScale / 0.46, 0.52);
      if (ent.trappedTimer > 0) baseSpeed *= 0.15;

      // Stage 4+: 捕食者威嚇オーラ（接近時に周囲の小動物・人間が恐慌で逃げ足激減）
      if (player.hasIntimidationAura && player.hasIntimidationAura() && !isThreat) {
        const auraDist = Math.max(18, player.worldScale * 8.5);
        if (distXZ < auraDist) {
          baseSpeed *= 0.35;
        }
      }

      if (ent.stunnedTimer > 0) {
        ent.mesh.rotation.z = Math.sin(performance.now() * 0.025) * 0.45;
      } else if (ent.isSleeping) {
        // 睡眠中は移動停止（物陰や幹でじっと休眠）
        ent.mesh.rotation.z = 0;
      } else {
        ent.mesh.rotation.z = 0;
        const detectRange = Math.max(14, ent.worldScale * 9);

        if (edibleNow && distXZ < detectRange && Math.abs(dy) < 5) {
          // 逃走AI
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
          // 追跡AI
          ent.yaw = Math.atan2(dx, dz);
          ent.position.x += Math.sin(ent.yaw) * baseSpeed * 0.92 * dt;
          ent.position.z += Math.cos(ent.yaw) * baseSpeed * 0.92 * dt;
        } else {
          // 徘徊AI
          ent.wanderTimer -= dt;
          if (ent.wanderTimer <= 0) {
            ent.wanderTimer = 2.0 + Math.random() * 3.5;
            ent.yaw += (Math.random() * 2 - 1) * 1.5;
          }
          ent.position.x += Math.sin(ent.yaw) * baseSpeed * 0.28 * dt;
          ent.position.z += Math.cos(ent.yaw) * baseSpeed * 0.28 * dt;

          // ホーム位置からの逸脱抑制
          const maxRoam = Math.max(22, ent.worldScale * 14);
          const fromHome = Math.hypot(ent.position.x - ent.homeX, ent.position.z - ent.homeZ);
          if (fromHome > maxRoam) {
            ent.yaw = Math.atan2(ent.homeX - ent.position.x, ent.homeZ - ent.position.z);
          }
        }
      }

      // 地形高さに追従
      if (!ent.forceUnderground && !ent.forceInsideCar && this.worldManager) {
        const gh = this.worldManager.getGroundHeightAt(ent.position.x, ent.position.z, ent.position.y, ent.worldScale);
        ent.position.y = THREE.MathUtils.lerp(ent.position.y, gh, 10 * dt);
      }
      ent.mesh.rotation.y = ent.yaw;

      // ---------------------------------------------------------
      // 接触・捕食判定（Stage 2+: 捕食吸引バキュームで拡大＆引き寄せ）
      // ---------------------------------------------------------
      const vacuumMultiplier = player.getVacuumMultiplier ? player.getVacuumMultiplier() : 1.0;
      const contactRadius = (player.worldScale + ent.worldScale) * 0.52 * vacuumMultiplier;
      const vertAllowance = Math.max(1.8, (player.worldScale + ent.worldScale) * 0.6 * Math.min(1.8, vacuumMultiplier));

      // 捕食吸引バキューム物理（近傍の捕食可能獲物をプレイヤー口元へ引き寄せる）
      if (vacuumMultiplier > 1.0 && edibleNow && distXZ < contactRadius * 1.45 && Math.abs(dy) < vertAllowance) {
        ent.position.x = THREE.MathUtils.lerp(ent.position.x, pPos.x, 7 * dt);
        ent.position.z = THREE.MathUtils.lerp(ent.position.z, pPos.z, 7 * dt);
      }

      if (distXZ < contactRadius && Math.abs(dy) < vertAllowance) {
        if (edibleNow) {
          // プレイヤーが獲物を捕食！
          this._consumeEntity(player, ent, onEventText, camera);
        } else if (isThreat && player.invincibleTimer <= 0 && !player.isFlying()) {
          // プレイヤーが格上からダメージを受ける（即死廃止・ノックバック・無敵連携）
          const baseDmg = 20 + Math.min(26, ent.bodyLength * 8.5);
          const kLen = Math.hypot(dx, dz) || 1;
          const knockDir = { x: dx / kLen, z: dz / kLen };

          const result = player.takeDamage(baseDmg, knockDir);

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
              onEventText?.(
                `⚠️ ${ent.displayName} から痛恨の一撃！ HP -${Math.round(result.actualDamage)}（ノックバック回避！）`
              );
            }
          }
        }
      }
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
        onEventText?.(`⚠️ 警告！格上天敵「${closestThreat.displayName}」が接近中！ [Shift] パウンス等で回避せよ！`);
      }
    } else {
      if (dangerEl) dangerEl.classList.remove('active');
    }
  }
}
