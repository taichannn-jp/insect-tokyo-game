// js/insects.js
// 5種の昆虫のプロシージャル3Dモデル生成（将来Blenderモデルへ差し替え可能なファクトリ構造）と
// プレイヤー昆虫の移動物理・アニメーション・固有能力（Spaceキー）の実装

import * as THREE from 'three';
import { GLTFLoader } from '../three/examples/jsm/loaders/GLTFLoader.js';
import {
  INSECT_SPECIES,
  EVOLUTION_UPGRADES,
  computeGrowthFromGp,
  levelForLength,
  SATIETY_DECAY_SEC,
  MEAL_GROWTH_STEP,
  digestStep,
  gpForGrowth,
  computePredationTiming,
  bodyLengthToWorldScale,
  PREDATION_RATING,
  TERRITORY_SYSTEM,
  MOVEMENT_MODES,
  SURFACE_MATERIALS,
  INSECT_HUNT_STYLES,
  SURVIVAL_CONFIG
} from './constants.js';
import { WORLD_BOUNDS } from './world.js';
import { inRing, nearestOnLine } from './v14geo.js';
import { getInsectPhotoTextures } from './textures.js';

// Blender GLTF/GLB アセットレジストリ（ロード完了後は全10種でリアル造形GLBを使用）
const customAssetRegistry = new Map();
const mainSceneMaterialCache = new Map();
let _mainInsectEnvMap = null;
let _preloadPromise = null;

export function setMainInsectEnvMap(envMap) {
  _mainInsectEnvMap = envMap || null;
  mainSceneMaterialCache.clear();
}

export function registerCustomInsectAsset(speciesId, prototypeObject3D) {
  customAssetRegistry.set(speciesId, prototypeObject3D);
}

export function hasCustomInsectAsset(speciesId) {
  return customAssetRegistry.has(speciesId);
}

/**
 * Blenderで生成した全10種のGLBモデルをプリロードし、customAssetRegistryへ登録する
 * @param {(speciesId: string, scene: THREE.Object3D) => void} onModelLoaded
 */
export function preloadInsectModels(onModelLoaded = null, prioritySpeciesId = null) {
  if (_preloadPromise) return _preloadPromise;
  const loader = new GLTFLoader();
  const entries = Object.values(INSECT_SPECIES).sort((a, b) => {
    if (a.id === prioritySpeciesId) return -1;
    if (b.id === prioritySpeciesId) return 1;
    return 0;
  });
  const loadOne = (spec) => new Promise((resolve) => {
    const url = spec.modelUrl || `./assets/models/${spec.id}.glb`;
    const loadUrl = url.replace('./assets/models/', '').replace('.glb', '');
    import(`./models/${loadUrl}.js`).then((m) => {
      const bin = atob(m.default);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const blobUrl = URL.createObjectURL(new Blob([bytes], { type: 'model/gltf-binary' }));
      loader.load(blobUrl,
        (gltf) => {
          URL.revokeObjectURL(blobUrl);
          const sceneObj = gltf.scene;
          sceneObj.traverse((node) => {
            if (node.isMesh) {
              node.castShadow = true;
              node.receiveShadow = true;
            }
          });
          registerCustomInsectAsset(spec.id, sceneObj);
          onModelLoaded?.(spec.id, sceneObj);
          resolve({ id: spec.id, ok: true });
        },
        undefined,
        (err) => {
          URL.revokeObjectURL(blobUrl);
          console.warn(`[preloadInsectModels] Failed to load ${url}:`, err);
          resolve({ id: spec.id, ok: false, err });
        }
      );
    }).catch((err) => {
      console.warn(`[preloadInsectModels] Failed to load ${url}:`, err);
      resolve({ id: spec.id, ok: false, err });
    });
  });
  // スマホで10種を同時展開するとメモリとメインスレッドを圧迫するため、
  // 選択中の種を先頭に1種ずつ読み、合間に描画とタップへ処理を返す。
  _preloadPromise = (async () => {
    const results = [];
    for (const spec of entries) {
      results.push(await loadOne(spec));
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    return results;
  })();
  return _preloadPromise;
}

/**
 * Blender GLBクローンから脚・翅・武器の関節ノードを抽出しアニメーション接続する
 */
function _extractRigFromModel(cloned) {
  const legs = [];
  const wings = [];
  const weapons = [];

  cloned.traverse((node) => {
    const name = node.name || '';
    const legMatch = /^Leg_(L|R)(\d+)$/.exec(name);
    if (legMatch) {
      const side = legMatch[1] === 'L' ? 1 : -1;
      legs.push({
        pivot: node,
        side,
        baseYaw: node.rotation.y,
        baseZ: node.rotation.z,
        index: Number(legMatch[2]) - 1
      });
      return;
    }
    const wingMatch = /^Wing_(L|R)(\d+)$/.exec(name);
    if (wingMatch) {
      const side = wingMatch[1] === 'L' ? 1 : -1;
      wings.push({
        pivot: node,
        side,
        baseZ: node.rotation.z
      });
      return;
    }
    if (/^Weapon_/.test(name)) {
      weapons.push(node);
    }
  });

  // 左右・前後順にソートして歩容位相を安定化
  legs.sort((a, b) => a.index - b.index || a.side - b.side);
  return { legs, wings, weapons };
}

/**
 * Blender GLBモデル（ロード済み時）またはフォールバックモデルを生成
 * @param {string} speciesId
 * @param {object} options
 * @returns {{ root: THREE.Group, legs: Array, wings: Array, weapons: Array, isBlenderAsset?: boolean }}
 */
export function createInsectModel(speciesId, options = {}) {
  const spec = INSECT_SPECIES[speciesId] || INSECT_SPECIES.ant;
  const root = new THREE.Group();
  root.name = `insect_${speciesId}`;
  root.userData.assetKey = `insect:${speciesId}`;

  // Blender GLBアセットがロード済みならクローン＋関節抽出して返す
  if (customAssetRegistry.has(speciesId)) {
    const cloned = customAssetRegistry.get(speciesId).clone(true);
    cloned.traverse((node) => {
      if (!node.isMesh) return;
      if (options.isPrey) {
        // 小型獲物昆虫はシャドウパスを省略しDrawCalls負荷を抑制（プレイヤー本体・大型生物は影を維持）
        node.castShadow = false;
      }
      if (!options.isPreview && _mainInsectEnvMap && node.material) {
        const applyEnv = (mat) => {
          const key = `${speciesId}:${mat.uuid}`;
          if (!mainSceneMaterialCache.has(key)) {
            const c = mat.clone();
            c.envMap = _mainInsectEnvMap;
            c.envMapIntensity = 0.85;
            c.needsUpdate = true;
            mainSceneMaterialCache.set(key, c);
          }
          return mainSceneMaterialCache.get(key);
        };
        node.material = Array.isArray(node.material) ? node.material.map(applyEnv) : applyEnv(node.material);
      }
    });
    root.add(cloned);
    const rig = _extractRigFromModel(cloned);
    return { root, ...rig, isBlenderAsset: true };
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

  // 種別ごとのフォールバック造形（GLB未ロード時のみ使用）
  if (speciesId === 'ant' || speciesId === 'fire_ant' || speciesId === 'samurai_ant' || speciesId === 'army_ant' || speciesId === 'leafcutter_ant') {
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
  } else if (speciesId === 'dragonfly' || speciesId === 'emerald_wasp') {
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

    // 地下階層ステータス（UPDATE_1122 §1, §2, §3 地上/地下完全分離）
    this.isUnderground = false;
    this.currentUndergroundSystemId = null;
    this._portalSizeWarnCooldown = 0;
    this.lastHitUndergroundWall = false;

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

    // =============================================================
    // UPDATE_1122 Phase 2 (§5): サバイバル・段階狩り・移動/検知解像度ステータス
    // =============================================================
    // §5-2 空腹（エネルギー/代謝：GP＝成長と分離）
    this.maxEnergy = SURVIVAL_CONFIG.maxEnergy;
    this.energy = this.maxEnergy;
    this.isHungry = false;
    this.isStarving = false;

    // §5-2 部位別の負傷状態（脚・翅・顎/鎌）と安全地帯での休息回復
    this.injuries = {
      legs: false,
      wings: false,
      mandibles: false
    };
    this.injuryCureProgress = 0; // 0〜100%
    this.isResting = false;
    this.idleStillTimer = 0;
    this.safeZoneState = { isSafe: true, placeName: '草むら' };

    // §5-3 移動の解像度（忍び歩き sneak / 通常 normal / 疾走 sprint）と地面材質・音・匂い
    this.movementMode = 'normal';
    this.activeMovementModeId = 'normal';
    this.surfaceMaterial = SURFACE_MATERIALS.grass;
    this.currentNoiseLevel = 0; // 0〜100
    this.currentScentLevel = 10; // 0〜100
    this.lastEffectiveMaxSpeed = this.spec.moveSpeed;

    // §5-4 プレイヤー側の被警戒メーター（0〜100、視界・音・匂い複合）
    this.alertMeter = 0;
    this.alertStateLabel = '未検知';
    this.alertTriggers = { vision: false, sound: false, scent: false };

    // R2 人間社会システム反応：餌罠・捕獲ネット減速状態＆破壊通報フック
    this.trapSlowTimer = 0;
    this.trapSlowMult = 1.0;
    this.trapSlowSource = '';
    this.onDestructionIncident = null;

    // §5-1 段階制の狩り（追跡 → 襲撃 → 格闘/拘束 → 捕食・引きずり）
    this.huntStyle = INSECT_HUNT_STYLES[speciesId] || INSECT_HUNT_STYLES.ant;
    this.grapplingTarget = null;
    this.isFeeding = false;
    this.feedingTarget = null;
    this.feedingProgress = 0;
    this.feedingDuration = 1.4;
    this.feedingMoveCancelTimer = 0;
    this.feedingCancelCooldown = 0;
    this.draggingEntity = null;
    this.huntDurationHistory = []; // 狩り1件あたりの所要時間記録（計測報告用）

    // V6: 進化3択ボーナス累積＆討伐済みボス記録
    this.evolutionCounts = {};
    this.evolutionHistory = [];
    this.defeatedBosses = [];

    // 3Dモデル生成
    this._rebuildInsectMesh();

    // 能力エフェクト用メッシュ（突進オーラ、スラッシュ波、ダッシュリング）
    this.effectGroup = new THREE.Group();
    this.mesh.add(this.effectGroup);
    this._buildAbilityEffectMeshes();

    this.scene.add(this.mesh);
    this.syncTransform();
  }

  _rebuildInsectMesh() {
    const prevMesh = this.mesh;
    const modelData = createInsectModel(this.speciesId);
    this.mesh = modelData.root;
    this.legs = modelData.legs;
    this.wings = modelData.wings;
    this.weapons = modelData.weapons;
    this.isBlenderAsset = !!modelData.isBlenderAsset;
    if (this.effectGroup) {
      this.mesh.add(this.effectGroup);
    }
    if (prevMesh && prevMesh.parent === this.scene) {
      this.scene.remove(prevMesh);
      this.scene.add(this.mesh);
    }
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

  /** V7: 建物の壁面に張り付き、左右入力で壁沿いを歩く */
  _stickToWall(b, lateral, cameraYaw, step) {
    const pos = this.position;
    if (b.poly) return this._stickToEdge(b, lateral, cameraYaw, step);
    const hw = b.width * 0.5;
    const hd = b.depth * 0.5;
    const offset = Math.min(1.2, this.worldScale * 0.3);
    const dx = pos.x - b.x;
    const dz = pos.z - b.z;
    const onXFace = Math.abs(dx) - hw > Math.abs(dz) - hd;
    const nx = onXFace ? Math.sign(dx) || 1 : 0;
    const nz = onXFace ? 0 : Math.sign(dz) || 1;
    // 画面の右方向に近い壁の接線を選ぶ
    let tx = -nz;
    let tz = nx;
    if (Math.cos(cameraYaw) * tx - Math.sin(cameraYaw) * tz < 0) {
      tx = -tx;
      tz = -tz;
    }
    if (Math.abs(lateral) > 0.2) {
      pos.x += tx * lateral * step;
      pos.z += tz * lateral * step;
    }
    if (onXFace) {
      pos.x = b.x + nx * (hw + offset);
      pos.z = Math.min(b.z + hd, Math.max(b.z - hd, pos.z));
    } else {
      pos.z = b.z + nz * (hd + offset);
      pos.x = Math.min(b.x + hw, Math.max(b.x - hw, pos.x));
    }
    this.yaw = Math.atan2(-nx, -nz);
  }

  /** 実寸の地図の建物は多角形。一番近い辺の外側に張り付く */
  _stickToEdge(b, lateral, cameraYaw, step) {
    const pos = this.position;
    const offset = Math.min(1.2, this.worldScale * 0.3);
    const face = () => {
      const n = nearestOnLine(pos.x, pos.z, b.poly, true);
      const l = Math.hypot(n.bx - n.ax, n.bz - n.az) || 1;
      let nx = (n.bz - n.az) / l;
      let nz = -(n.bx - n.ax) / l;
      if (inRing(n.x + nx * 0.2, n.z + nz * 0.2, b.poly)) {
        nx = -nx;
        nz = -nz;
      }
      return { x: n.x, z: n.z, nx, nz };
    };
    let f = face();
    let tx = -f.nz;
    let tz = f.nx;
    if (Math.cos(cameraYaw) * tx - Math.sin(cameraYaw) * tz < 0) {
      tx = -tx;
      tz = -tz;
    }
    pos.x = f.x + f.nx * offset;
    pos.z = f.z + f.nz * offset;
    if (Math.abs(lateral) > 0.2) {
      pos.x += tx * lateral * step;
      pos.z += tz * lateral * step;
      f = face();
      pos.x = f.x + f.nx * offset;
      pos.z = f.z + f.nz * offset;
    }
    this.wallNormal = { x: f.nx, z: f.nz };
    this.yaw = Math.atan2(-f.nx, -f.nz);
  }

  addGp(amount) {
    const prevStage = this.stageObj.stage;
    this.gp += amount;
    const prevLevel = this.level || 1;
    const growth = computeGrowthFromGp(this.gp, this.spec.initialBodyLength);
    this.stageObj = growth.stageObj;
    this.bodyLength = growth.bodyLength;
    this.worldScale = bodyLengthToWorldScale(this.bodyLength);
    this.level = Math.max(prevLevel, levelForLength(this.bodyLength, this.spec.initialBodyLength));
    // 段階が上がった回は段階の進化選択が出るので、レベル分は重ねない
    if (this.level > prevLevel && this.stageObj.stage === prevStage) {
      this.pendingLevelUps = (this.pendingLevelUps || 0) + 1;
    }

    // 捕食で少しHP回復＋エネルギー（満腹度）回復
    this.hp = Math.min(this.maxHp, this.hp + Math.min(18, Math.max(3, amount * 0.15)));
    this.addEnergy(Math.min(65, Math.max(22, amount * 0.45)));
    return this.stageObj.stage > prevStage;
  }

  /**
   * §5-2 エネルギー（空腹度）の回復
   */
  addEnergy(amount) {
    this.energy = THREE.MathUtils.clamp(this.energy + amount, 0, this.maxEnergy);
    this.isHungry = this.energy < SURVIVAL_CONFIG.hungryThreshold;
    this.isStarving = this.energy < SURVIVAL_CONFIG.starvingThreshold;
  }

  /**
   * §5-3 移動速度段階の切替 ('sneak' | 'normal' | 'sprint')
   */
  setMovementMode(modeId, onEventText = null) {
    if (!MOVEMENT_MODES[modeId]) return false;
    this.movementMode = modeId;
    this.activeMovementModeId = modeId;
    const m = MOVEMENT_MODES[modeId];
    onEventText?.(`${m.icon}【移動モード：${m.name}】${m.desc}`);
    return true;
  }

  /**
   * §5-3 現在のスケール・地面材質における3段階の最高速度値（m/s）を返す（QA・数値報告用）
   */
  getMovementSpeedTiers() {
    const scaleSpeedFactor = Math.pow(Math.max(1.0, this.worldScale / 0.46), 0.48);
    const surfMult = this.surfaceMaterial ? this.surfaceMaterial.speedMult : 1.0;
    const evoMoveMult = this.getEvolutionMultiplier('move_speed');
    const base = this.spec.moveSpeed * scaleSpeedFactor * surfMult * evoMoveMult;
    return {
      speciesId: this.speciesId,
      surfaceMaterial: this.surfaceMaterial ? this.surfaceMaterial.id : 'grass',
      surfaceName: this.surfaceMaterial ? this.surfaceMaterial.name : '草むら',
      sneakSpeed: Number((base * MOVEMENT_MODES.sneak.speedMult).toFixed(2)),
      normalSpeed: Number((base * MOVEMENT_MODES.normal.speedMult).toFixed(2)),
      sprintSpeed: Number((base * MOVEMENT_MODES.sprint.speedMult).toFixed(2)),
      legacyUnstagedSpeed: Number((this.spec.moveSpeed * Math.pow(this.worldScale / 0.46, 0.58)).toFixed(2))
    };
  }

  /**
   * V6: 進化アップグレードの取得回数・現在倍率を取得
   */
  getEvolutionCount(upgradeId) {
    return this.evolutionCounts?.[upgradeId] || 0;
  }

  getEvolutionMultiplier(upgradeId) {
    const count = this.getEvolutionCount(upgradeId);
    if (count <= 0) return 1.0;
    const def = EVOLUTION_UPGRADES.find((u) => u.id === upgradeId);
    const stepPct = def ? def.stepPct : 20;
    return 1.0 + (stepPct / 100) * count;
  }

  /**
   * V6: 進化3択の選択結果を即座に実数値へ反映（重ねがけ可）
   */
  applyEvolutionUpgrade(upgradeId) {
    const def = EVOLUTION_UPGRADES.find((u) => u.id === upgradeId);
    if (!def) return null;
    const nextCount = (this.evolutionCounts[upgradeId] || 0) + 1;
    this.evolutionCounts[upgradeId] = nextCount;
    this.evolutionHistory.push({
      id: def.id,
      name: def.name,
      shortLabel: def.shortLabel,
      count: nextCount,
      stepPct: def.stepPct
    });

    if (upgradeId === 'max_hp') {
      const prevMax = this.maxHp;
      this.maxHp = Math.round(this.spec.maxHp * this.getEvolutionMultiplier('max_hp'));
      const gain = Math.max(20, this.maxHp - prevMax + Math.round(this.maxHp * 0.25));
      this.hp = Math.min(this.maxHp, this.hp + gain);
    } else if (upgradeId === 'ability_cycle' && this.abilityCooldownTimer > 0) {
      this.abilityCooldownTimer *= 0.8;
    } else if (upgradeId === 'jump_power' && this.pounceCooldown > 0) {
      this.pounceCooldown *= 0.75;
    }

    return {
      upgrade: def,
      count: nextCount,
      multiplier: this.getEvolutionMultiplier(upgradeId)
    };
  }

  /**
   * V6: 討伐した名前のある強い獲物（ボス）を記録
   */
  recordBossDefeat(ent, gpEarned = 0) {
    if (!ent) return;
    const bossId = ent.bossId || ent.displayName;
    const existing = this.defeatedBosses.find((b) => b.bossId === bossId);
    if (existing) {
      existing.count += 1;
      existing.gpEarned = Math.max(existing.gpEarned, gpEarned);
      return;
    }
    this.defeatedBosses.push({
      bossId,
      name: ent.displayName,
      districtName: ent.districtName || '東京',
      bodyLength: ent.bodyLength,
      gpEarned,
      count: 1
    });
  }

  /**
   * §5-2 部位損傷（脚・翅・顎/鎌）の有無と一覧
   */
  hasAnyInjury() {
    return Boolean(this.injuries.legs || this.injuries.wings || this.injuries.mandibles);
  }

  getActiveInjuryList() {
    const list = [];
    if (this.injuries.legs) list.push(SURVIVAL_CONFIG.injuryTypes.legs);
    if (this.injuries.wings) list.push(SURVIVAL_CONFIG.injuryTypes.wings);
    if (this.injuries.mandibles) list.push(SURVIVAL_CONFIG.injuryTypes.mandibles);
    return list;
  }

  /**
   * §5-2 部位負傷を付与
   */
  inflictPartInjury(partId = null, onEventText = null) {
    let targetPart = partId;
    if (!targetPart) {
      if (!this.injuries.legs) {
        targetPart = 'legs';
      } else if (this.spec.hasWings && !this.injuries.wings) {
        targetPart = 'wings';
      } else if (!this.injuries.mandibles) {
        targetPart = 'mandibles';
      } else {
        targetPart = 'legs';
      }
    }
    if (targetPart === 'wings' && !this.spec.hasWings) {
      targetPart = 'legs';
    }
    const wasInjured = this.injuries[targetPart];
    this.injuries[targetPart] = true;
    const cfg = SURVIVAL_CONFIG.injuryTypes[targetPart];
    if (!wasInjured && cfg && onEventText) {
      onEventText(`🩹【部位負傷：${cfg.name}】${cfg.desc}（地下・巣・茂みの安全地帯で休むと回復）`);
    }
    return cfg;
  }

  /**
   * §5-2 部位負傷を全回復
   */
  cureAllInjuries(onEventText = null) {
    const had = this.hasAnyInjury();
    this.injuries.legs = false;
    this.injuries.wings = false;
    this.injuries.mandibles = false;
    this.injuryCureProgress = 0;
    if (had && onEventText) {
      onEventText('🌿【部位負傷完治】安全な場所で休んで脚・翅・顎の損傷が完治しました！');
    }
    return had;
  }

  /**
   * §5-1 捕食（Feeding：時間経過で無防備に食べる）を開始
   */
  startFeeding(ent, onEventText = null) {
    if (!ent || !ent.alive) return false;
    const timing = computePredationTiming(this, ent);
    this.isFeeding = true;
    this.feedingTarget = ent;
    this.feedingProgress = 0;
    this.feedingDuration = timing.feedingDuration;
    this.feedingMoveCancelTimer = 0;
    this.velocity.set(0, 0, 0);
    ent.isBeingFedOn = true;
    if (this.draggingEntity === ent) {
      this.draggingEntity = null;
    }
    onEventText?.(
      `${ent.displayName} を捕食中（完了まで ${this.feedingDuration.toFixed(1)}秒）`
    );
    return true;
  }

  /**
   * §5-1 捕食の中断（天敵接近時や被弾時の緊急離脱）
   */
  cancelFeeding(reasonMsg = null, onEventText = null) {
    if (!this.isFeeding) return false;
    if (this.feedingTarget) {
      this.feedingTarget.isBeingFedOn = false;
    }
    this.isFeeding = false;
    this.feedingTarget = null;
    this.feedingProgress = 0;
    this.feedingMoveCancelTimer = 0;
    this.feedingCancelCooldown = 1.2;
    if (reasonMsg && onEventText) {
      onEventText(reasonMsg);
    }
    return true;
  }

  /**
   * §5-1 仕留めた獲物（またはアリの噛みつき拘束中の獲物）を引きずり運搬トグル [Gキー]
   */
  toggleDragEntity(preyManager, onEventText = null) {
    if (this.draggingEntity) {
      const dropped = this.draggingEntity;
      this.draggingEntity = null;
      onEventText?.(`📦 ${dropped.displayName} をその場に下ろしました。近づくと捕食を再開します。`);
      return false;
    }
    if (!preyManager) return false;
    // 最寄りの dead 獲物（またはアリの場合は wounded/cornered 獲物も可）を探す
    let best = null;
    let bestDist = Infinity;
    const maxGrabDist = Math.max(3.5, this.worldScale * 3.2);
    for (const ent of preyManager.entities) {
      if (!ent.alive) continue;
      if (Boolean(ent.isUnderground) !== Boolean(this.isUnderground)) continue;
      const canDragThis =
        ent.huntState === 'dead' ||
        (this.speciesId === 'ant' && (ent.huntState === 'wounded' || ent.huntState === 'cornered'));
      if (!canDragThis) continue;
      const d = Math.hypot(ent.position.x - this.position.x, ent.position.z - this.position.z);
      if (d <= maxGrabDist && d < bestDist) {
        bestDist = d;
        best = ent;
      }
    }
    if (best) {
      if (this.isFeeding) {
        this.cancelFeeding();
      }
      this.draggingEntity = best;
      best.wasDraggedToSafety = true;
      onEventText?.(
        `🐜【引きずり運搬】${best.displayName} をくわえて運搬中！茂みや地下の安全地帯へ運んで食べよう！`
      );
      return true;
    }
    onEventText?.('⚠️ 近くに引きずれる獲物（仕留めた獲物）がありません。');
    return false;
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
   * Stage 2+: 捕食吸引バキューム有効か（進化「捕食範囲+」取得時はStage 1から有効）
   */
  hasVacuumChomp() {
    return this.stageObj.stage >= 2 || this.getEvolutionCount('predation_range') > 0;
  }

  /**
   * 成長段階および進化「捕食範囲+」に応じた捕食吸引半径倍率
   */
  getVacuumMultiplier() {
    const s = this.stageObj.stage;
    let base = 1.0;
    if (s === 2) base = 1.45;
    else if (s === 3) base = 1.65;
    else if (s === 4) base = 1.95;
    else if (s === 5) base = 2.30;
    else if (s >= 6) base = 3.0;
    return Number((base * this.getEvolutionMultiplier('predation_range')).toFixed(3));
  }

  /**
   * Stage 3+: パウンス（大跳躍）を発動可能か（進化「跳躍+」取得時は早期解禁）
   */
  canPounce() {
    return (this.stageObj.stage >= 3 || this.getEvolutionCount('jump_power') > 0) && this.pounceCooldown <= 0 && !this.isPouncing;
  }

  /**
   * パウンス（大跳躍）を発動: 前方へ猛スピードで跳び出し、段差や水面を一気に飛び越える
   */
  triggerPounce(soundManager, onEventText) {
    if (!this.canPounce()) return false;

    const jumpMult = this.getEvolutionMultiplier('jump_power');
    this.isPouncing = true;
    this.pounceTimer = 0.48; // 跳躍持続時間
    const baseCd = this.stageObj.stage >= 7 ? 1.4 : 2.4;
    this.pounceCooldown = Number((baseCd / jumpMult).toFixed(2));
    this.pounceApexY = Math.max(2.0, this.worldScale * 2.2) * jumpMult;
    this._attackSeqId++;
    this._hitBuildingsInSeq.clear();
    this._buildingImpactCooldowns.clear();

    // 前方へ瞬時に初速加算（大ジャンプ）
    const scaleFactor = Math.pow(this.worldScale, 0.62);
    const jumpSpeed = this.spec.moveSpeed * 2.65 * scaleFactor * Math.sqrt(jumpMult);
    this.velocity.x = Math.sin(this.yaw) * jumpSpeed;
    this.velocity.z = Math.cos(this.yaw) * jumpSpeed;

    soundManager?.playPounce();
    onEventText?.('前方へ大きく跳躍した');
    return true;
  }

  /**
   * Stage 4+: 捕食者威嚇オーラ（進化「威嚇範囲+」取得時は早期から発動・範囲拡大）
   */
  hasIntimidationAura() {
    return this.stageObj.stage >= 4 || this.getEvolutionCount('intimidate_range') > 0;
  }

  getIntimidationRadius() {
    const base = Math.max(12, this.worldScale * 8.5);
    return base * this.getEvolutionMultiplier('intimidate_range');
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

    // 1. 連続捕食コンボ（4.2秒以内の連鎖判定、成長効率+で延長）
    if (this.comboTimer > 0) {
      this.comboCount += 1;
    } else {
      this.comboCount = 1;
    }
    const growthMult = this.getEvolutionMultiplier('growth_efficiency');
    this.comboTimer = PREDATION_RATING.comboWindow * (1 + (growthMult - 1) * 0.5);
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

    // 6. §5-1, §5-5 無警戒奇襲クリーンキル評価（CLEAN AMBUSH）
    if (ent.wasAmbushStruck && PREDATION_RATING.bonuses.cleanAmbush) {
      bonuses.push(PREDATION_RATING.bonuses.cleanAmbush.badge);
      multiplier += 0.35;
      score += 45;
    }

    // 7. §5-2, §5-5 痕跡を残さない隠密捕食評価（HIDDEN FEAST）
    if ((ent.eatenInSafeCover || this.isUnderground || this.stealthState?.isStealthed) && PREDATION_RATING.bonuses.hiddenFeast) {
      bonuses.push(PREDATION_RATING.bonuses.hiddenFeast.badge);
      multiplier += 0.30;
      score += 35;
    }

    // 8. §5-1 昆虫固有の狩りの型フィニッシュ評価（HUNT STYLE）
    if (ent.killedWithHuntStyle && PREDATION_RATING.bonuses.styleMaster) {
      bonuses.push(PREDATION_RATING.bonuses.styleMaster.badge);
      multiplier += 0.25;
      score += 30;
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
    const totalGp = Math.round(rawGp * multiplier * growthMult);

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

  takeDamage(amount, knockbackDir = null, options = {}) {
    if (this.invincibleTimer > 0) {
      return { damaged: false, killed: false, actualDamage: 0, injuryInflicted: null };
    }
    // 捕食中に被弾した場合は無防備ペナルティ（1.25倍、ただし最大HPの40%上限は絶対維持）＆捕食中断
    const vulnMult = this.isFeeding ? 1.25 : 1.0;
    const speciesTakenMult = this.spec.damageTakenMult ?? 1.0;
    // ハキリアリの能力発動中は硬質頭部による60%ダメージ軽減
    const armorMult =
      this.speciesId === 'leafcutter_ant' && this.abilityActiveTimer > 0
        ? (1 - (this.spec.ability.damageReduction ?? 0.6))
        : 1.0;
    // 事故死・即死を完全に防止：1発の被ダメージを最大HPの40%に上限制限
    const cappedDamage = Math.min(this.maxHp * 0.40, amount * vulnMult * speciesTakenMult * armorMult);
    this.hp = Math.max(0, this.hp - cappedDamage);
    this.invincibleTimer = 1.8; // 1.8秒の十分な無敵離脱時間

    if (this.isFeeding) {
      this.cancelFeeding('⚠️ 捕食中に襲撃を受け、食事を中断して弾き飛ばされた！', options.onEventText);
    }

    // §5-2 格闘中または強打被弾時の部位負傷判定
    let injuryInflicted = null;
    if (options.canCauseInjury !== false && (cappedDamage >= 15 || options.forceInjuryPart)) {
      const part = options.forceInjuryPart || (this.isFlying() ? 'wings' : 'legs');
      injuryInflicted = this.inflictPartInjury(part, options.onEventText);
    }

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
      actualDamage: cappedDamage,
      injuryInflicted
    };
  }

  /**
   * Stage 7 建造物・街路小物・樹木・車両への衝突インパクトダメージ適用（dt 比例ではなく一撃インパクト主体）
   */
  _applyBuildingImpact(
    worldManager,
    radius,
    damage,
    attackType,
    soundManager,
    juiceManager,
    onEventText,
    { cooldownSec = 0.65, oncePerSeq = false, propsOnly = false } = {}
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
        if (propsOnly && !b.isProp && (b.category || 'building') === 'building') return false;
        if (oncePerSeq && this._hitBuildingsInSeq.has(b.id)) return false;
        if ((this._buildingImpactCooldowns.get(b.id) || 0) > 0) return false;
        return true;
      },
      {
        playerStage: this.stageObj.stage,
        impactDir: { x: Math.sin(this.yaw), z: Math.cos(this.yaw) },
        onCascadeEvent: onEventText
      }
    );

    if (hits.length > 0) {
      let collapsedMsg = null;
      let hitMsg = null;
      const iconByCat = {
        building: '🏚️',
        tree: '🌳',
        vehicle: '🚗',
        streetlight: '💡',
        guardrail: '🚧',
        vending: '🥤',
        sign: '🪧',
        fence: '⛓️',
        bench: '🪑'
      };
      for (const hit of hits) {
        this._buildingImpactCooldowns.set(hit.building.id, cooldownSec);
        if (oncePerSeq) this._hitBuildingsInSeq.add(hit.building.id);
        // V7: 破壊の得点も食事と同じ伸び率換算にする（固定GPだと終盤に体長が暴走する）
        const gain = gpForGrowth(this.gp, this.bodyLength, digestStep(this, MEAL_GROWTH_STEP * (hit.destroyed ? 0.8 : 0.15)), this.spec.initialBodyLength);
        this.addGp(gain);
        const icon = iconByCat[hit.category || hit.building?.category || 'building'] || '💥';
        if (hit.destroyed) {
          collapsedMsg = `${icon}💥【完全破壊】${hit.building.name} を粉砕！ (+${gain} GP)`;
        } else if (!hitMsg) {
          hitMsg = `${icon} ${hit.building.name} に損傷！ (残り耐久 ${hit.remainingHp} / ${hit.maxHp})`;
        }
      }
      if (collapsedMsg) {
        onEventText?.(collapsedMsg);
      } else if (hitMsg) {
        onEventText?.(hitMsg);
      }
      if (this.onDestructionIncident) {
        this.onDestructionIncident(hits, onEventText);
      }
    }
    return hits;
  }

  /**
   * R2: 駆除チームのフェロモン粘着罠・捕獲ネットによる一時減速を付与
   * （飛行・パウンス跳躍・地下移動で対抗無効化可能）
   */
  applyMovementSlow(durationSec = 2.0, speedMult = 0.45, sourceLabel = '粘着罠') {
    if (this.isUnderground || this.isFlying() || this.isPouncing) return false;
    this.trapSlowTimer = Math.max(this.trapSlowTimer || 0, durationSec);
    this.trapSlowMult = Math.min(this.trapSlowMult || 1.0, speedMult);
    this.trapSlowSource = sourceLabel;
    return true;
  }

  /**
   * Spaceキーで固有能力を発動
   */
  activateAbility(preyManager, onEventText, soundManager, worldManager = null, juiceManager = null) {
    // エメラルドゴキブリバチは飛行中にもう一度押すと、途中で地面に降りる
    if (this.canLandEarly() && performance.now() - (this.abilityStartedAt || 0) > 300) {
      this.abilityActiveTimer = 0;
      onEventText?.('飛行をやめて着地した');
      return false;
    }
    if (this.abilityCooldownTimer > 0 || this.abilityActiveTimer > 0) {
      return false;
    }
    this.abilityStartedAt = performance.now();

    const ab = this.spec.ability;
    const abType = ab.type || this.speciesId;
    const abilityMult = this.getEvolutionMultiplier('ability_cycle');
    const cdScale = (this.stageObj.stage >= 7 ? 0.20 : 1.0) / abilityMult;
    const durScale = 1.0 + (abilityMult - 1.0) * 0.9;
    this._attackSeqId++;
    this._hitBuildingsInSeq.clear();
    this._buildingImpactCooldowns.clear();
    soundManager?.playAbility(this.speciesId);

    if (abType === 'dash' || this.speciesId === 'ant') {
      this.abilityCooldownTimer = ab.cooldown * cdScale;
      this.abilityActiveTimer = ab.duration * durScale;
      onEventText?.('【高速ダッシュ＆大顎つかみ】フェロモン加速発動！');
      if (this.stageObj.stage >= 7 && worldManager) {
        const grabRad = Math.min(20, Math.max(6.0, this.worldScale * 0.92));
        this._applyBuildingImpact(worldManager, grabRad, 115, 'grab', soundManager, juiceManager, onEventText, {
          cooldownSec: 0.45,
          oncePerSeq: true
        });
      }
    } else if (abType === 'venom_sting') {
      this.abilityCooldownTimer = ab.cooldown * cdScale;
      this.abilityActiveTimer = ab.duration * durScale;
      const hitCount = preyManager?.performVenomSting ? preyManager.performVenomSting(this, onEventText) : 0;
      onEventText?.(
        hitCount > 0
          ? `【毒針スティング】${hitCount}匹に神経毒を注入！持続ダメージ＆大幅減速！`
          : '【毒針スティング】周囲に神経毒針を構えた！'
      );
      if (this.stageObj.stage >= 7 && worldManager) {
        const rad = Math.min(20, Math.max(6.0, this.worldScale * 0.9));
        this._applyBuildingImpact(worldManager, rad, 110, 'grab', soundManager, juiceManager, onEventText, {
          cooldownSec: 0.45,
          oncePerSeq: true
        });
      }
    } else if (abType === 'mandible_slash' || abType === 'leaf_cleave') {
      this.abilityCooldownTimer = ab.cooldown * cdScale;
      this.abilityActiveTimer = ab.duration * durScale;
      const hitCount = preyManager?.performConeSlash
        ? preyManager.performConeSlash(this, onEventText, {
            reachMult: ab.reachMultiplier || 3.0,
            bonusSizeAllowance: ab.bonusSizeAllowance || 1.5,
            slashDmgBase: abType === 'leaf_cleave' ? 120 : 110,
            restraintType: abType === 'leaf_cleave' ? 'flipped' : 'grappled'
          })
        : 0;
      const label = ab.name;
      onEventText?.(
        hitCount > 0
          ? `【${label}】${hitCount}匹を大顎で斬り伏せた！`
          : `【${label}】強靭な大顎で前方を斬り払った！`
      );
      if (this.stageObj.stage >= 7 && worldManager) {
        const slashRad = Math.min(20, Math.max(6.0, this.worldScale * 0.95));
        this._applyBuildingImpact(worldManager, slashRad, 145, 'slash', soundManager, juiceManager, onEventText, {
          cooldownSec: 0.45,
          oncePerSeq: true
        });
      }
    } else if (abType === 'swarm_rush') {
      this.abilityCooldownTimer = ab.cooldown * cdScale;
      this.abilityActiveTimer = ab.duration * durScale;
      const hitCount = preyManager?.performConeSlash
        ? preyManager.performConeSlash(this, onEventText, {
            reachMult: 2.6,
            bonusSizeAllowance: ab.bonusSizeAllowance || 1.4,
            slashDmgBase: 95,
            restraintType: 'bitten_drag'
          })
        : 0;
      onEventText?.(
        hitCount > 0
          ? `【軍隊突進フレンジー】${hitCount}匹に噛みつき猛進！`
          : '【軍隊突進フレンジー】怒涛の行軍加速で突撃！'
      );
      if (this.stageObj.stage >= 7 && worldManager) {
        const grabRad = Math.min(20, Math.max(6.2, this.worldScale * 0.95));
        this._applyBuildingImpact(worldManager, grabRad, 130, 'grab', soundManager, juiceManager, onEventText, {
          cooldownSec: 0.45,
          oncePerSeq: true
        });
      }
    } else if (abType === 'parasite_sting') {
      this.abilityCooldownTimer = ab.cooldown * cdScale;
      this.abilityActiveTimer = ab.duration * durScale;
      const hitCount = preyManager?.performParasiteSting ? preyManager.performParasiteSting(this, onEventText) : 0;
      onEventText?.(
        hitCount > 0
          ? `【神経寄生スティング】${hitCount}匹の神経を麻痺させ完全従属化！`
          : '【神経寄生スティング】高速飛翔から毒針を構えた！'
      );
      if (this.stageObj.stage >= 7 && worldManager) {
        const diveRad = Math.min(20, Math.max(6.5, this.worldScale * 0.95));
        this._applyBuildingImpact(worldManager, diveRad, 125, 'dive', soundManager, juiceManager, onEventText, {
          cooldownSec: 0.45,
          oncePerSeq: true
        });
      }
    } else if (this.speciesId === 'beetle') {
      // カブトムシ長押し突進：長押し中のみ突進。クールダウンは停止（キー離しor最大時間到達）時に開始
      this.abilityActiveTimer = ab.duration * durScale;
      this.isChargingHorn = true;
      this.abilityCooldownTimer = 0;
      // 前方へ一気に初速を与える
      const scaleFactor = Math.pow(this.worldScale, 0.65);
      const speed = this.spec.moveSpeed * ab.chargeSpeedMultiplier * scaleFactor * this.getEvolutionMultiplier('move_speed');
      this.velocity.x = Math.sin(this.yaw) * speed;
      this.velocity.z = Math.cos(this.yaw) * speed;
      onEventText?.('【突進】ホーンチャージ！長押しで突進、離して即停止！');
    } else if (this.speciesId === 'mantis') {
      this.abilityCooldownTimer = ab.cooldown * cdScale;
      this.abilityActiveTimer = ab.duration * durScale;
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
      this.abilityActiveTimer = ab.duration * durScale;
      onEventText?.('【飛行・衝撃波ダイブ】上空へ飛翔！地上の敵を完全回避！');
      if (this.stageObj.stage >= 7 && worldManager) {
        const diveRad = Math.min(20, Math.max(6.5, this.worldScale * 0.95));
        this._applyBuildingImpact(worldManager, diveRad, 120, 'dive', soundManager, juiceManager, onEventText, {
          cooldownSec: 0.45,
          oncePerSeq: true
        });
      }
    } else if (this.speciesId === 'spider') {
      this.abilityCooldownTimer = ab.cooldown * cdScale;
      this.abilityActiveTimer = 0.4;
      this._deploySpiderWeb(ab.duration * durScale, ab.maxTraps);
      onEventText?.('【巣トラップ＆糸引き倒し】粘着の巣を展開！周囲の獲物と障害物を引き倒す！');
      if (this.stageObj.stage >= 7 && worldManager) {
        const webRad = Math.min(20, Math.max(6.0, this.worldScale * 0.95));
        this._applyBuildingImpact(worldManager, webRad, 120, 'web_yank', soundManager, juiceManager, onEventText, {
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

  canLandEarly() {
    return this.speciesId === 'emerald_wasp' && this.abilityActiveTimer > 0;
  }

  isFlying() {
    return (
      ((this.speciesId === 'dragonfly' || this.speciesId === 'emerald_wasp') && this.abilityActiveTimer > 0) ||
      !!this.isHighAltitudeCruising
    );
  }

  /**
   * §6-4 広大なミニ日本全土の移動手段（ファストトラベル非採用）：
   * 成長段階と種族に応じた高空巡航飛行・上昇気流滑空・風乗りバルーニングを [F] キーで切替
   */
  toggleHighAltitudeCruise(worldManager, onEventText, soundManager = null) {
    if (this.isUnderground) {
      onEventText?.('⚠️ 地下空間では高空飛行できません！地上へ出てから [F] キーを押そう！');
      return false;
    }
    if (this.isHighAltitudeCruising) {
      this.isHighAltitudeCruising = false;
      onEventText?.('🛬 高空巡航・滑空を終了し着陸態勢へ移行！');
      return false;
    }
    const updraft = worldManager?.getUpdraftAt
      ? worldManager.getUpdraftAt(this.position.x, this.position.z, this.position.y)
      : null;
    const canWingCruise =
      this.speciesId === 'dragonfly' ||
      (this.spec.hasWings && this.stageObj.stage >= 2) ||
      (this.speciesId === 'spider' && (updraft || this.stageObj.stage >= 2));

    if (!canWingCruise) {
      if (worldManager?.isGeo) {
        onEventText?.(this.spec.hasWings ? '⚠️ 高空巡航飛行は【Stage 2: 大型昆虫級】から解禁されます！' : '⚠️ 翅のない種族は飛べません。遠くへは「地図で移動」で行けます');
        return false;
      }
      onEventText?.(
        this.spec.hasWings
          ? '⚠️ 高空巡航飛行は【Stage 2: 大型昆虫級】から解禁されます！（海流ライドや海峡連絡橋は現在も利用可能）'
          : '⚠️ 翅のない種族は海流ライド・海峡連絡橋・[Space]高速ダッシュで日本全土を移動しよう！'
      );
      return false;
    }

    this.isHighAltitudeCruising = true;
    this.isClimbingWall = false;
    this.isClimbingTree = false;
    soundManager?.playAbility(this.speciesId === 'dragonfly' ? 'dragonfly' : 'beetle');
    const modeLabel = this.speciesId === 'spider' ? '風乗りバルーニング滑空' : '高空巡航飛行';
    onEventText?.(`🦅【${modeLabel} 開始】[F]で解除 — ランドマークを目印に日本列島を縦断しよう！`);
    return true;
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

    // 実寸の地図の側溝: 地面より下にもぐれば、人から見えない
    this.inDrain = Boolean(worldManager?.isGeo && pos.y - worldManager.surface(pos.x, pos.z) < -0.5);

    // 1. 地下空間（排水路ネットワーク・地下鉄トンネル・巣穴・土中空間：最深隠蔽 §1-4, §2）
    if (
      this.inDrain ||
      this.isUnderground ||
      zone?.isUnderground ||
      zoneId === 'drainage_pipe' ||
      zoneId === 'drainage_network_zone' ||
      zoneId === 'underground_tunnel' ||
      zoneId === 'subway_tunnel_zone' ||
      pos.y - (this.floorY || 0) < -0.5
    ) {
      isStealthed = true;
      stealthFactor = 1.0;
      reason = this.inDrain ? '側溝の中' : '排水溝・地下';
    }
    // 2. ビル壁面への張り付き（登攀中・地上階層のみ）
    else if (
      !this.isUnderground &&
      this.isClimbingWall &&
      worldManager?.getClimbableAt &&
      worldManager.getClimbableAt(pos.x, pos.z, pos.y, this.worldScale, false)?.type === 'building'
    ) {
      isStealthed = true;
      stealthFactor = 0.95;
      reason = 'ビル壁面潜伏';
    }
    // 3. 木の幹・葉の上（樹上登攀・地上階層のみ）
    else if (
      !this.isUnderground &&
      (this.isClimbingTree || (pos.y - (this.floorY || 0) > 1.8 && !this.isFlying())) &&
      worldManager?.getClimbableAt &&
      worldManager.getClimbableAt(pos.x, pos.z, pos.y, this.worldScale, false)?.type === 'tree'
    ) {
      isStealthed = true;
      stealthFactor = 0.95;
      reason = '樹上・幹';
    }
    // 4. 森・樹冠下・林床・自然公園・草むら・河川敷・田園・物陰（§4 森と隠蔽のバグ修正）
    else if (
      zoneId === 'north_forest' ||
      zoneId === 'inokashira' ||
      zoneId === 'park_grass' ||
      zoneId === 'tamagawa' ||
      zoneId === 'west_farmland' ||
      zoneId.startsWith('micro_') ||
      (worldManager?.isUnderTreeCanopy && worldManager.isUnderTreeCanopy(pos.x, pos.z)) ||
      (zone &&
        zone.name &&
        (zone.name.includes('森林') ||
          zone.name.includes('森') ||
          zone.name.includes('草むら') ||
          zone.name.includes('公園') ||
          zone.name.includes('河川敷') ||
          zone.name.includes('田園') ||
          zone.name.includes('裏')))
    ) {
      isStealthed = true;
      const isForestOrCanopy =
        zoneId === 'north_forest' ||
        zoneId === 'inokashira' ||
        (worldManager?.isUnderTreeCanopy && worldManager.isUnderTreeCanopy(pos.x, pos.z));
      stealthFactor = isForestOrCanopy ? 0.96 : 0.88;
      reason = isForestOrCanopy ? '森林・樹冠下' : '草むら・物陰';
    }

    // 5. 昆虫ごとの擬態（カモフラージュ）ボーナス
    if (this.speciesId === 'mantis' && (reason.includes('草') || reason.includes('樹') || zoneId === 'park_grass')) {
      mimicryBonus = true;
      stealthFactor = Math.min(1.2, stealthFactor + 0.25);
    } else if (this.speciesId === 'beetle' && (reason.includes('樹') || zoneId === 'park_grass' || zoneId === 'inokashira')) {
      mimicryBonus = true;
      stealthFactor = Math.min(1.2, stealthFactor + 0.2);
    } else if (this.speciesId === 'ant' && (reason.includes('排水') || pos.y - (this.floorY || 0) <= 0.12)) {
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
    if (this.trapSlowTimer > 0) {
      this.trapSlowTimer = Math.max(0, this.trapSlowTimer - dt);
      if (this.trapSlowTimer <= 0 || this.isUnderground || this.isFlying() || this.isPouncing) {
        this.trapSlowTimer = 0;
        this.trapSlowMult = 1.0;
        this.trapSlowSource = '';
      }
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

    // 隠蔽ステータスの常時更新（忍び歩き時は隠蔽係数にボーナス）
    this.stealthState = this.getStealthState(worldManager);
    const activeModeId = inputState?.sneakHold
      ? 'sneak'
      : inputState?.sprintHold
      ? 'sprint'
      : this.movementMode || 'normal';
    this.activeMovementModeId = activeModeId;
    const modeCfg = MOVEMENT_MODES[activeModeId] || MOVEMENT_MODES.normal;
    if (activeModeId === 'sneak') {
      this.stealthState.stealthFactor = Math.min(1.25, this.stealthState.stealthFactor + modeCfg.stealthBonus);
    }

    // §5-3 地面の材質（草・落ち葉・コンクリート・土・水・木）をリアルタイム取得
    this.surfaceMaterial = worldManager?.getSurfaceMaterialAt
      ? worldManager.getSurfaceMaterialAt(
          this.position.x,
          this.position.z,
          this.position.y,
          this.isUnderground,
          this.isClimbingTree,
          this.isClimbingWall
        )
      : SURFACE_MATERIALS.concrete;

    // §5-2 安全地帯判定と休息による部位負傷回復・HP治癒
    this.safeZoneState = worldManager?.isSafeRestingSpot
      ? worldManager.isSafeRestingSpot(
          this.position.x,
          this.position.z,
          this.position.y,
          this.isUnderground,
          this.stealthState,
          this.capturedTerritories
        )
      : { isSafe: this.isUnderground || this.stealthState.isStealthed, placeName: '草むら・物陰' };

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

    // カメラの向きを基準にした移動ベクトル計算（キーボード＋モバイルアナログスティック統合）
    this.satiety = (this.satiety || 0) * Math.exp(-dt / SATIETY_DECAY_SEC);
    let moveForward = inputState?.stickY || 0;
    let moveRight = inputState?.stickX || 0;
    if (inputState?.forward) moveForward += 1;
    if (inputState?.backward) moveForward -= 1;
    if (inputState?.right) moveRight += 1;
    if (inputState?.left) moveRight -= 1;
    // V7: 壁を下り切ったら、スティックを一度戻すまで前進しない（押しっぱなしで即登り返さない）
    if (this.holdAfterDescend) {
      if (moveForward > 0.15) moveForward = 0;
      else this.holdAfterDescend = false;
    }

    const inputMag = Math.min(1, Math.hypot(moveForward, moveRight));
    const hasInput = inputMag > 0.04;

    // §5-1 捕食中（isFeeding）に大きく移動キーを押し続けた場合は捕食を中断して緊急離脱可能
    if (this.feedingCancelCooldown > 0) {
      this.feedingCancelCooldown = Math.max(0, this.feedingCancelCooldown - dt);
    }
    if (this.isFeeding) {
      if (hasInput || this.isPouncing) {
        this.feedingMoveCancelTimer += dt;
        if (this.feedingMoveCancelTimer >= 0.12 || this.isPouncing) {
          this.cancelFeeding('🏃 捕食を中断してその場から離脱した！', onEventText);
        }
      } else {
        this.feedingMoveCancelTimer = 0;
      }
    }

    // §5-2 安全地帯での休息と部位負傷回復（静止または [R] キー休息保持中）
    if (!hasInput && !this.isFeeding && !this.isCharging()) {
      this.idleStillTimer += dt;
    } else {
      this.idleStillTimer = 0;
    }

    const wantsRest = Boolean(inputState?.restHold) || this.idleStillTimer >= 0.35;
    if (this.safeZoneState.isSafe && wantsRest && (this.hasAnyInjury() || this.hp < this.maxHp)) {
      this.isResting = true;
      // 安全地帯での急速HP回復
      if (this.hp < this.maxHp) {
        this.hp = Math.min(this.maxHp, this.hp + SURVIVAL_CONFIG.safeRestHealHpPerSec * dt);
      }
      // 部位負傷の治癒進行
      if (this.hasAnyInjury()) {
        this.injuryCureProgress = Math.min(
          100,
          this.injuryCureProgress + SURVIVAL_CONFIG.safeRestCureProgressPerSec * dt
        );
        if (this.injuryCureProgress >= 100) {
          this.cureAllInjuries(onEventText);
        }
      }
    } else {
      this.isResting = false;
    }

    // §5-2 空腹（代謝によるエネルギー消費：種ごとの代謝係数反映）
    const speciesHungerMult = this.spec.hungerDrainMult ?? 1.0;
    const drainRate =
      SURVIVAL_CONFIG.baseMetabolismPerSec *
      speciesHungerMult *
      modeCfg.energyDrainMult *
      (hasInput ? 1.0 : this.isResting ? 0.2 : 0.4);
    this.energy = Math.max(0, this.energy - drainRate * dt);
    this.isHungry = this.energy < SURVIVAL_CONFIG.hungryThreshold;
    this.isStarving = this.energy < SURVIVAL_CONFIG.starvingThreshold;
    if (this.energy <= 0 && this.hp > this.maxHp * 0.25) {
      // 飢餓状態ではHPが少しずつ減るが、25%で下げ止まり即死はしない（PLAYBOOK第0章5項）
      this.hp = Math.max(this.maxHp * 0.25, this.hp - 1.5 * dt);
    }

    // §5-3 スケール・速度段階・地面材質・空腹・部位負傷・進化ボーナスに応じた移動速度と慣性
    const scaleSpeedFactor = Math.pow(Math.max(1.0, this.worldScale / 0.46), 0.48);
    const evoMoveMult = this.getEvolutionMultiplier('move_speed');
    let maxSpeed =
      this.spec.moveSpeed *
      scaleSpeedFactor *
      modeCfg.speedMult *
      evoMoveMult *
      (this.surfaceMaterial ? this.surfaceMaterial.speedMult : 1.0);

    // 縄張りボーナス
    if (this.capturedTerritories.length > 0) {
      maxSpeed *= 1.0 + this.capturedTerritories.length * TERRITORY_SYSTEM.perTerritoryBonus.speedBoost;
    }

    // 空腹・飢餓による速度低下
    if (this.isStarving) {
      maxSpeed *= 0.68;
    } else if (this.isHungry) {
      maxSpeed *= 0.84;
    }

    // 脚の部位損傷・種族弱点（水辺・寒冷）による移動速度低下（§5-2）
    if (this.injuries.legs) {
      maxSpeed *= SURVIVAL_CONFIG.injuryTypes.legs.speedMult;
    }
    if (this.surfaceMaterial?.id === 'water' && this.spec.waterSlowMult) {
      maxSpeed /= this.spec.waterSlowMult;
    }
    if (this.surfaceMaterial?.id === 'snow' && this.spec.coldSlowMult) {
      maxSpeed /= this.spec.coldSlowMult;
    }

    // R2: 餌罠・捕獲ネットによる地上減速（飛行・パウンス・地下では無効）
    if (this.trapSlowTimer > 0 && !this.isUnderground && !this.isFlying() && !this.isPouncing) {
      maxSpeed *= this.trapSlowMult;
    }

    // 獲物の引きずり運搬中（アリ類は得意なので軽微、他種は減速）
    if (this.draggingEntity) {
      maxSpeed *= this.spec.categoryGroup === 'ant' ? 0.90 : 0.68;
    }

    if (this.isPouncing) {
      const pounceWingMult = this.injuries.wings ? SURVIVAL_CONFIG.injuryTypes.wings.pounceMult : 1.0;
      maxSpeed *= 2.25 * pounceWingMult; // パウンス跳躍ブースト
    } else if (this.isHighAltitudeCruising) {
      // §6-4 高空巡航・上昇気流滑空（成長段階と種族に応じた列島縦断速度）
      const wingMult = this.injuries.wings ? SURVIVAL_CONFIG.injuryTypes.wings.flightMult : 1.0;
      const stageCruise = 2.6 + Math.min(2.2, (this.stageObj.stage - 1) * 0.42);
      const speciesBonus = (this.speciesId === 'dragonfly' || this.speciesId === 'emerald_wasp') ? 1.35 : this.speciesId === 'spider' ? 0.95 : 1.1;
      maxSpeed *= stageCruise * speciesBonus * wingMult;
    } else if ((this.speciesId === 'ant' || this.speciesId === 'army_ant' || this.speciesId === 'fire_ant') && this.abilityActiveTimer > 0) {
      const boost = this.spec.ability.speedMultiplier || 1.32;
      maxSpeed *= boost * 0.88;
    } else if (this.speciesId === 'beetle' && this.abilityActiveTimer > 0) {
      maxSpeed *= this.spec.ability.chargeSpeedMultiplier * 0.92;
    } else if ((this.speciesId === 'dragonfly' || this.speciesId === 'emerald_wasp') && this.abilityActiveTimer > 0) {
      const wingMult = this.injuries.wings ? SURVIVAL_CONFIG.injuryTypes.wings.flightMult : 1.0;
      const weatherId = worldManager?.currentWeatherId || 'clear';
      const baseWeatherFlight = SURVIVAL_CONFIG.weatherTypes[weatherId]?.flightSpeedMult || 1.0;
      const rainPenalty = weatherId === 'rain' ? (this.spec.rainFlightMult ?? 1.0) : 1.0;
      const stageFlightBonus = 1.0 + Math.min(1.4, (this.stageObj.stage - 1) * 0.28);
      maxSpeed *= (this.spec.ability.flightSpeedMultiplier || 1.45) * stageFlightBonus * wingMult * baseWeatherFlight * rainPenalty;
    }

    // §6-4 山岳上昇気流（UPDRAFT_ZONES）による滑空・飛行ブースト
    const activeUpdraft =
      !this.isUnderground && worldManager?.getUpdraftAt
        ? worldManager.getUpdraftAt(this.position.x, this.position.z, this.position.y)
        : null;
    this.activeUpdraft = activeUpdraft;
    if (activeUpdraft && (this.isFlying() || this.isPouncing)) {
      maxSpeed *= Math.min(2.2, activeUpdraft.cruiseMult || 1.8);
    }

    // §6-4 海流・水流ライド（WATER_CURRENTS）：海峡や琵琶湖の水流に乗って高速移動
    const activeCurrent =
      !this.isUnderground && worldManager?.getWaterCurrentAt
        ? worldManager.getWaterCurrentAt(this.position.x, this.position.z, this.position.y)
        : null;
    this.activeWaterCurrent = activeCurrent;

    if (this.isFeeding) {
      maxSpeed = 0;
    }
    // V9 追記4: 地上の速さは人を操作するゲームに寄せて抑える(列島を渡る高空巡航はそのまま)
    if (!this.isHighAltitudeCruising) maxSpeed *= 0.6;
    this.lastEffectiveMaxSpeed = maxSpeed;

    // 慣性・旋回係数（V6: 初動立ち上がりと旋回追従を改善し、入力遅延感を減らす）
    const massInertiaDamp = 1.0 / (1.0 + Math.max(0, this.worldScale - 0.5) * 0.06);
    const gripMult = this.surfaceMaterial ? this.surfaceMaterial.gripMult : 1.0;
    const legTurnMult = this.injuries.legs ? SURVIVAL_CONFIG.injuryTypes.legs.turnMult : 1.0;
    const effectiveTurnSpeed = this.spec.turnSpeed * 2.2 * modeCfg.turnMult * legTurnMult * Math.max(0.6, massInertiaDamp);
    const effectiveAccel = this.spec.acceleration * 1.85 * evoMoveMult * modeCfg.accelMult * gripMult * Math.max(0.55, massInertiaDamp);
    const effectiveFriction = this.spec.friction * 2.0 * gripMult * Math.max(0.6, massInertiaDamp);

    if (this.isFeeding) {
      this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, 0, 14 * dt);
      this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, 0, 14 * dt);
    } else if (this.isCharging()) {
      // カブトムシの突進中は向いている方向へ猛進しつつ少しだけ舵が効く
      if (moveRight !== 0) {
        this.yaw -= moveRight * effectiveTurnSpeed * 0.45 * dt;
      }
      const targetVx = Math.sin(this.yaw) * maxSpeed;
      const targetVz = Math.cos(this.yaw) * maxSpeed;
      this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, targetVx, 10 * dt);
      this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, targetVz, 10 * dt);
    } else if (hasInput) {
      const inputAngle = Math.atan2(moveRight, moveForward);
      // カメラはプレイヤーの後方から見ているため、カメラの前方向は cameraYaw + PI
      const targetYaw = cameraYaw + Math.PI - inputAngle;

      // 昆虫ごとの旋回性能（turnSpeed）で機敏に追従
      let angleDiff = targetYaw - this.yaw;
      while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
      while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;

      const isSharpCutback = Math.abs(angleDiff) > Math.PI * 0.25;
      const cutbackTurnBoost = isSharpCutback ? (activeModeId === 'sprint' ? 1.85 : 1.6) : 1.15;
      const maxTurn = effectiveTurnSpeed * cutbackTurnBoost * dt;
      if (Math.abs(angleDiff) <= maxTurn) {
        this.yaw = targetYaw;
      } else {
        this.yaw += Math.sign(angleDiff) * maxTurn;
      }

      // 初速立ち上がりを引き上げ、入力してから動き出すまでの遅れを減らす
      const curHorizSpd = Math.hypot(this.velocity.x, this.velocity.z);
      const startupBoost = curHorizSpd < maxSpeed * 0.45 ? 1.85 : 1.0;
      const analogThrottle = inputMag >= 0.92 ? 1.0 : Math.max(0.24, Math.pow(inputMag, 1.5));
      const targetVx = Math.sin(this.yaw) * maxSpeed * analogThrottle;
      const targetVz = Math.cos(this.yaw) * maxSpeed * analogThrottle;
      const cutbackAccelBoost = isSharpCutback ? 1.45 : 1.0;
      const accelLerp = Math.min(1, effectiveAccel * cutbackAccelBoost * startupBoost * dt);
      this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, targetVx, accelLerp);
      this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, targetVz, accelLerp);
    } else {
      // 入力なし時は昆虫ごとの摩擦（慣性）で減速
      const frictionLerp = Math.min(1, effectiveFriction * dt);
      this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, 0, frictionLerp);
      this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, 0, frictionLerp);
    }

    // §5-3, §5-4 現在の足音ノイズレベル（0〜100）と匂いレベル（0〜100）の算出（気配遮断進化を反映）
    const stealthEvoMult = this.getEvolutionMultiplier('stealth_cover');
    const horizSpeedNow = Math.hypot(this.velocity.x, this.velocity.z);
    const refBaseSpeed = Math.max(1.0, this.spec.moveSpeed * scaleSpeedFactor);
    const speedRatioNow = horizSpeedNow / refBaseSpeed;
    const surfNoiseMult = this.surfaceMaterial ? this.surfaceMaterial.noiseMult : 1.0;
    let rawNoise = (speedRatioNow * 54 * modeCfg.noiseMult * surfNoiseMult) / stealthEvoMult;
    if (this.isCharging() || this.isPouncing) rawNoise = Math.max(rawNoise, 88 / stealthEvoMult);
    if (this.isFlying()) rawNoise = Math.max(rawNoise, 46 / stealthEvoMult);
    if (this.isFeeding) rawNoise = Math.max(rawNoise, 52 / stealthEvoMult);
    if (this.grapplingTarget) rawNoise = Math.max(rawNoise, 74 / stealthEvoMult);
    const weatherId = worldManager?.currentWeatherId || 'clear';
    const weatherCfg = SURVIVAL_CONFIG.weatherTypes[weatherId] || SURVIVAL_CONFIG.weatherTypes.clear;
    rawNoise *= weatherCfg.soundMult;
    this.currentNoiseLevel = THREE.MathUtils.clamp(Math.round(rawNoise), 0, 100);

    let rawScent = 10 / stealthEvoMult;
    if (this.isFeeding) rawScent += 75 / stealthEvoMult;
    if (this.draggingEntity) rawScent += 55 / stealthEvoMult;
    if (this.hasAnyInjury() || this.hp < this.maxHp * 0.65) rawScent += 22 / stealthEvoMult;
    rawScent *= weatherCfg.scentMult;
    this.currentScentLevel = THREE.MathUtils.clamp(Math.round(rawScent), 0, 100);

    // 位置更新と東京20倍拡張ワールド境界（3300×3085m）・地形高さ追従 (§4-1)
    const boundMinX = WORLD_BOUNDS ? WORLD_BOUNDS.minX + 6 : -1640;
    const boundMaxX = WORLD_BOUNDS ? WORLD_BOUNDS.maxX - 6 : 1640;
    const boundMinZ = WORLD_BOUNDS ? WORLD_BOUNDS.minZ + 6 : -1530;
    const boundMaxZ = WORLD_BOUNDS ? WORLD_BOUNDS.maxZ - 6 : 1535;
    // V10: 海外の舞台にいる間は、その範囲で止める
    const over = this.boundsOverride;

    const prevX = this.position.x;
    const prevZ = this.position.z;
    // §6-4 海流・水流ライドによる推進ベクトルを加算（水面・低空移動時）
    const curDriftX = this.activeWaterCurrent ? this.activeWaterCurrent.dirX * (this.activeWaterCurrent.boostSpeed || 20) : 0;
    const curDriftZ = this.activeWaterCurrent ? this.activeWaterCurrent.dirZ * (this.activeWaterCurrent.boostSpeed || 20) : 0;
    let nextX = THREE.MathUtils.clamp(prevX + (this.velocity.x + curDriftX) * dt, over ? over.minX : boundMinX, over ? over.maxX : boundMaxX);
    let nextZ = THREE.MathUtils.clamp(prevZ + (this.velocity.z + curDriftZ) * dt, over ? over.minZ : boundMinZ, over ? over.maxZ : boundMaxZ);

    if (this._portalSizeWarnCooldown > 0) {
      this._portalSizeWarnCooldown = Math.max(0, this._portalSizeWarnCooldown - dt);
    }

    // 直接座標設定（テストやリスポーン）時の階層自動同期
    // ※入口スロープ上端付近（t < 0.24）では resolveUndergroundMovement のヒステリシスを優先し地下再突入を防ぐ
    if (worldManager?.isPointInUndergroundWalkable) {
      const syncPortal = worldManager.getUndergroundPortalAt ? worldManager.getUndergroundPortalAt(prevX, prevZ, 0.5) : null;
      if (this.position.y < (syncPortal ? -1.6 : -1.35) && worldManager.isPointInUndergroundWalkable(prevX, prevZ, -1.5)) {
        this.isUnderground = true;
      } else if (this.position.y >= -0.4 && !syncPortal) {
        this.isUnderground = false;
      }
    }

    // 地下階層遷移＆壁衝突判定（UPDATE_1122 §1-2, §2, §3: 壁に当たっても地上へ排出せず止まる）
    this.lastHitUndergroundWall = false;
    if (worldManager?.resolveUndergroundMovement) {
      const ugRes = worldManager.resolveUndergroundMovement(
        prevX,
        prevZ,
        nextX,
        nextZ,
        this.isUnderground,
        this.stageObj.stage,
        this.position.y
      );
      nextX = ugRes.x;
      nextZ = ugRes.z;
      this.lastHitUndergroundWall = !!ugRes.hitWall;

      if (ugRes.blockedPortal && this._portalSizeWarnCooldown <= 0) {
        this._portalSizeWarnCooldown = 2.5;
        onEventText?.(
          `⚠️ 体長が大きすぎて「${ugRes.blockedPortal.name}（${ugRes.blockedPortal.sizeLabel}）」には入れません！体が小さいうちに使える入口です`
        );
      } else if (!this.isUnderground && ugRes.isUnderground) {
        this.isUnderground = true;
        this.currentUndergroundSystemId = ugRes.systemId;
        this.isClimbingWall = false;
        this.isClimbingTree = false;
        if (ugRes.enteredPortal) {
          onEventText?.(
            `🕳️【地下進入】「${ugRes.enteredPortal.name}」から「${ugRes.enteredPortal.systemName}」へ潜入！（地上から完全隠蔽）`
          );
        }
      } else if (this.isUnderground && !ugRes.isUnderground) {
        this.isUnderground = false;
        this.currentUndergroundSystemId = null;
        if (ugRes.exitedPortal) {
          this.position.y = Math.max(this.position.y, ugRes.exitSurfaceY ?? 0);
          onEventText?.(`☀️【地上帰還】「${ugRes.exitedPortal.name}」から地上へ出ました！`);
        }
      } else if (this.isUnderground && ugRes.systemId) {
        this.currentUndergroundSystemId = ugRes.systemId;
      }

      if (ugRes.hitWall) {
        // 壁衝突時は壁方向の速度成分を減衰して滑らかに止まる（地上へ浮上しない）
        if (Math.abs(nextX - prevX) < 0.0001) this.velocity.x = 0;
        if (Math.abs(nextZ - prevZ) < 0.0001) this.velocity.z = 0;
      }
    }

    // V7: 屋上の端を前進で越えたら、落ちずに壁へ回り込んで下りる（跳躍・飛行中は飛び降りる）
    let wrapRoof = null;
    if (!this.isClimbingWall && !this.isUnderground && !this.isPouncing && !this.isFlying() && moveForward > 0.3 && worldManager?.getClimbableAt) {
      const on = worldManager.getClimbableAt(prevX, prevZ, this.position.y, this.worldScale, false);
      const b = on?.type === 'building' ? on.building : null;
      if (
        b &&
        b.roofY - (b.base || 0) > Math.max(2, this.worldScale * 1.2) &&
        Math.abs(this.position.y - b.roofY) < 0.3 &&
        (b.poly
          ? inRing(prevX, prevZ, b.poly) && !inRing(nextX, nextZ, b.poly)
          : Math.abs(prevX - b.x) <= b.width * 0.5 &&
            Math.abs(prevZ - b.z) <= b.depth * 0.5 &&
            (Math.abs(nextX - b.x) > b.width * 0.5 || Math.abs(nextZ - b.z) > b.depth * 0.5))
      ) {
        wrapRoof = b;
      }
    }

    this.position.x = nextX;
    this.position.z = nextZ;
    if (wrapRoof) {
      this.position.y = wrapRoof.roofY - 0.3;
      this.isClimbingWall = true;
      this.wallDescend = true;
    }
    // スティックを一度戻すまでは「前＝下り」。戻せば通常の「前＝上り」
    if (!this.isClimbingWall || moveForward < 0.15) this.wallDescend = false;

    // 足元の地面の高さ(実寸の地図には坂がある)
    this.floorY = worldManager?.isGeo ? worldManager.height(this.position.x, this.position.z) : 0;

    // 建物・樹木の壁面登攀判定 (§2-2 / UPDATE_1122 §3: 地下階層にいる間は地上ビル・木の登攀判定を完全に無効化)
    // Stage 7 の突進・跳躍・固有能力・疾走体当たり中は壁面へ吸着せず建物・樹木を粉砕突破する
    const curHorizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    const isStage7Attacking =
      this.stageObj.stage >= 7 &&
      (this.isChargingHorn ||
        this.isPouncing ||
        this.abilityActiveTimer > 0 ||
        this.movementMode === 'sprint' ||
        curHorizSpeed > maxSpeed * 0.45);
    let climbable =
      !this.isUnderground && !isStage7Attacking && worldManager?.getClimbableAt
        ? worldManager.getClimbableAt(this.position.x, this.position.z, this.position.y, this.worldScale, this.isUnderground)
        : null;
    // Stage 7 怪獣サイズ（20m+）では小柄な樹木に登攀吸着せず押し倒す
    if (this.stageObj.stage >= 7 && climbable?.type === 'tree') {
      climbable = null;
    }
    // R2 移動の手触り改善: 地上逃走中のパウンス跳躍中、または地上(y<0.45)で前進せずに横/後ろへ回避中は壁面へ意図せず吸着しない
    if (
      climbable &&
      this.position.y - this.floorY < 0.45 &&
      (this.isPouncing || (hasInput && moveForward < 0.35))
    ) {
      climbable = null;
    }

    // 壁から離れる向き（屋上の縁から降りる等）では吸い付かない。壁の下端で後ろに引くと離れる
    if (climbable && !this.isClimbingWall && !this.isClimbingTree) {
      let c = climbable.type === 'building' ? climbable.building : climbable.tree;
      // 多角形の建物は、外にいる時は一番近い壁の点を向いているかで見る
      if (c.poly && !inRing(this.position.x, this.position.z, c.poly)) c = nearestOnLine(this.position.x, this.position.z, c.poly, true);
      if (Math.sin(this.yaw) * (c.x - this.position.x) + Math.cos(this.yaw) * (c.z - this.position.z) <= 0) climbable = null;
    } else if (climbable && this.position.y - this.floorY < 0.5 && moveForward < -0.3) {
      climbable = null;
    }

    if (climbable && !this.isFlying() && !this.isUnderground) {
      const topY = climbable.type === 'building' ? climbable.roofY : climbable.tree.canopyY;
      // V7: 壁を登る手応えが出る速さ（配管を伝うと2.4倍）
      const climbSpeed = this.spec.moveSpeed * 0.7 * Math.pow(this.worldScale, 0.45);

      // くぼんだ店の壁は、天井で行き止まり
      const ceiling = climbable.type === 'building' && climbable.building.ceiling;
      if (ceiling) this.position.y = Math.min(this.position.y, topY - 0.25);
      if (ceiling || this.position.y < topY - 0.2) {
        // 壁面・樹幹登攀中
        this.isClimbingWall = climbable.type === 'building';
        this.isClimbingTree = climbable.type === 'tree';

        const vert = Math.max(-1, Math.min(1, moveForward)) * (this.wallDescend ? -1 : 1);
        const lateral = Math.max(-1, Math.min(1, moveRight));
        const pipeBoost = climbable.type === 'building' && worldManager.isOnPipe?.(climbable.building, this.position.x, this.position.z) ? 2.4 : 1;
        if (Math.abs(vert) > 0.15) this.position.y += vert * climbSpeed * pipeBoost * dt;
        this.onPipe = pipeBoost > 1;
        this.climbWall = climbable.type === 'building' ? climbable.building : null;
        if (climbable.type === 'building') {
          this._stickToWall(climbable.building, lateral, cameraYaw, climbSpeed * 0.8 * dt);
        }
        // 壁面登攀中は壁面に吸着し、水平方向の抜け・滑り落ちを防止
        this.velocity.x *= 0.1;
        this.velocity.z *= 0.1;
        // 壁面を這う姿勢（上りは頭が上、下りは頭が下で背中は外向き）
        if (this.wallDescend) this.yaw += Math.PI;
        this.climbPitch = THREE.MathUtils.lerp(this.climbPitch, (this.wallDescend ? 1 : -1) * Math.PI * 0.5, 12 * dt);
        if (this.wallDescend && this.position.y - this.floorY < 0.7) {
          this.isClimbingWall = false;
          this.wallDescend = false;
          this.holdAfterDescend = true;
          this.climbPitch = 0;
        }
      } else {
        // 屋上／樹冠の上に登頂到達！通常歩行へ移行
        // 登ってきた直後だけ屋上の内側へ乗せる（屋上を歩いている間は縛らない）
        if (climbable.type === 'building' && this.isClimbingWall) {
          const b = climbable.building;
          if (b.poly) {
            const n = this.wallNormal || { x: 0, z: 0 };
            const inset = Math.min(1.2, this.worldScale * 0.3) + 0.6;
            this.position.x -= n.x * inset;
            this.position.z -= n.z * inset;
          } else this.position.x = Math.min(b.x + b.width * 0.5 - 0.6, Math.max(b.x - b.width * 0.5 + 0.6, this.position.x));
          if (!b.poly) this.position.z = Math.min(b.z + b.depth * 0.5 - 0.6, Math.max(b.z - b.depth * 0.5 + 0.6, this.position.z));
          this.position.y = b.roofY;
          this.pendingRoof = b;
        }
        this.isClimbingWall = false;
        this.isClimbingTree = false;
        this.climbPitch = THREE.MathUtils.lerp(this.climbPitch, 0, 10 * dt);
      }
    } else {
      this.isClimbingWall = false;
      this.isClimbingTree = false;
      this.climbPitch = THREE.MathUtils.lerp(this.climbPitch, 0, 10 * dt);
    }

    // 地形の高さ取得（UPDATE_1122 §3: 地上/地下で完全分離された地面高度を取得）
    let groundY = worldManager
      ? worldManager.getGroundHeightAt(
          this.position.x,
          this.position.z,
          this.position.y,
          this.worldScale,
          this.isUnderground
        )
      : 0;

    // Stage 3+: 水面浅瀬走破（地上階層のみ。地下階層では負の高度をそのまま維持！）
    if (!worldManager?.isGeo && !this.isUnderground && this.stageObj.stage >= 3 && groundY < 0.05 && groundY > -0.8 &&
      !worldManager?.getUndergroundPortalAt?.(this.position.x, this.position.z, 0)) {
      groundY = Math.max(groundY, 0.02);
    }

    // パウンス猛跳躍の放物線高度（地下では天井高を超えないようクランプ）
    let pounceHeight = 0;
    if (this.isPouncing && this.pounceTimer > 0) {
      const pProgress = 1.0 - (this.pounceTimer / 0.48);
      pounceHeight = Math.sin(pProgress * Math.PI) * this.pounceApexY;
    }

    // トンボ飛行・高空巡航・上昇気流高度の補間（翅の部位損傷時は高度低下 §5-2, §6-4）
    const wingAltMult = this.injuries.wings ? SURVIVAL_CONFIG.injuryTypes.wings.flightMult : 1.0;
    let targetFlight = 0;
    if (this.isHighAltitudeCruising && !this.isUnderground) {
      const baseCruiseAlt = 22.0 + Math.min(24.0, (this.stageObj.stage - 1) * 4.5);
      const updraftLift = this.activeUpdraft ? (this.activeUpdraft.liftY || 28) * 0.65 : 0;
      targetFlight = (baseCruiseAlt + updraftLift) * wingAltMult;
    } else if ((this.speciesId === 'dragonfly' || this.speciesId === 'emerald_wasp') && this.abilityActiveTimer > 0) {
      const altFactor = this.spec.ability.flightAltitudeFactor || 3.2;
      const updraftLift = this.activeUpdraft ? (this.activeUpdraft.liftY || 28) * 0.5 : 0;
      targetFlight = (Math.max(2.6, this.worldScale * altFactor) + updraftLift) * wingAltMult;
    }
    this.flightOffset = THREE.MathUtils.lerp(this.flightOffset, targetFlight, 5.5 * dt);

    if (!this.isClimbingWall && !this.isClimbingTree) {
      let targetY = groundY + this.flightOffset + pounceHeight;
      if (this.isUnderground) {
        // 地下階層では天井（ceilingY - 0.6m）を超えないよう安全にクランプし、地上への突き抜けを防止
        const ugBox = worldManager?.getUndergroundBoxAt
          ? worldManager.getUndergroundBoxAt(this.position.x, this.position.z, 2.0)
          : null;
        const maxUgY = ugBox && ugBox.kind !== 'portal' ? (ugBox.ceilingY ?? -1.2) - 0.6 : -0.2;
        targetY = Math.min(targetY, maxUgY);
      }
      // 段差登坂時のスタックを防止（登り段差は素早くステップアップし引っかかりを解消）
      const yFollowSpeed = targetY > this.position.y ? 20 : 14;
      this.position.y = THREE.MathUtils.lerp(this.position.y, targetY, yFollowSpeed * dt);
    } else {
      // 壁にいる間は屋上の上面判定で引き上げない（端から下りられるようにする）
      const roofSnap = this.isClimbingWall && this.climbWall && groundY === this.climbWall.roofY;
      if (!roofSnap) this.position.y = Math.max(groundY, this.position.y);
    }

    // §5-1 引きずり運搬中（draggingEntity）の獲物をプレイヤーの大顎・背後に追従させ、地下階層も同期
    if (this.draggingEntity) {
      if (!this.draggingEntity.alive) {
        this.draggingEntity = null;
      } else {
        const dragOffset = Math.max(0.85, (this.worldScale + this.draggingEntity.worldScale) * 0.45);
        this.draggingEntity.position.x = this.position.x - Math.sin(this.yaw) * dragOffset;
        this.draggingEntity.position.z = this.position.z - Math.cos(this.yaw) * dragOffset;
        this.draggingEntity.position.y = this.position.y;
        this.draggingEntity.isUnderground = this.isUnderground;
        this.draggingEntity.forceUnderground = this.isUnderground;
        this.draggingEntity.wasDraggedToSafety = this.safeZoneState?.isSafe || this.isUnderground;
      }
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
        // アリ大顎つかみ圧砕＆ダッシュ衝突インパクト
        this._applyBuildingImpact(
          worldManager,
          baseAttackRad * 1.12,
          115,
          'grab',
          soundManager,
          juiceManager,
          onEventText,
          { cooldownSec: 0.65, oncePerSeq: false }
        );
      } else if (this.abilityActiveTimer > 0 && this.speciesId === 'spider') {
        // クモ糸引き倒しインパクト
        this._applyBuildingImpact(
          worldManager,
          baseAttackRad * 1.2,
          120,
          'web_yank',
          soundManager,
          juiceManager,
          onEventText,
          { cooldownSec: 0.55, oncePerSeq: true }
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
        // Stage 7 怪獣サイズ移動時の体当たりインパクト（歩行接触で小物を無傷→損傷→破壊の段階ダメージ、高速走行で建物にも波及）
        const curSpeed = Math.hypot(this.velocity.x, this.velocity.z);
        if (curSpeed > maxSpeed * 0.20) {
          const isFastRam = curSpeed > maxSpeed * 0.55;
          this._applyBuildingImpact(
            worldManager,
            baseAttackRad * 0.92,
            75,
            'ram',
            soundManager,
            juiceManager,
            onEventText,
            { cooldownSec: 0.85, oncePerSeq: false, propsOnly: !isFastRam }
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
      this.speciesId === 'emerald_wasp' ||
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
    this.slashEffectMesh.visible =
      (this.speciesId === 'mantis' || this.speciesId === 'samurai_ant' || this.speciesId === 'leafcutter_ant') &&
      this.abilityActiveTimer > 0;
    this.dashEffectMesh.visible =
      (this.speciesId === 'ant' || this.speciesId === 'army_ant' || this.speciesId === 'fire_ant' || this.speciesId === 'emerald_wasp') &&
      this.abilityActiveTimer > 0;

    // 被ダメージ時の点滅
    if (this.invincibleTimer > 0) {
      this.mesh.visible = Math.floor(this.invincibleTimer * 16) % 2 === 0;
    } else {
      this.mesh.visible = true;
    }
  }

  syncTransform() {
    this.mesh.position.copy(this.position);
    this.mesh.rotation.order = 'YXZ';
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
