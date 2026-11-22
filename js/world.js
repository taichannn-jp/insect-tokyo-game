// js/world.js
// 昆虫ワールド v3: GTA方式チャンク分割・非同期ストリーミング・多段階LOD・ヒステリシス・移動方向先読みシステム
// 東京の実在の東西南北（北=-Z, 南=+Z, 西=-X, 東=+X）に8ゾーンと主要ランドマーク（上野公園、東京スカイツリー、
// 隅田川、新宿高層ビル街、渋谷スクランブル交差点、東京タワー、レインボーブリッジ、お台場＆東京湾）を構築。

import * as THREE from 'three';
import { ZONES, TIME_OF_DAY_PHASES, WORLD_BOUNDS } from './constants.js';
import { TextureLibrary } from './textures.js';

export { WORLD_BOUNDS };

export const CHUNK_GRID = {
  cols: 32,
  rows: 32,
  total: 1024,
  chunkWidth: WORLD_BOUNDS.width / 32, // 103.125 ワールド単位
  chunkDepth: WORLD_BOUNDS.depth / 32  // 96.40625 ワールド単位
};

export class WorldManager {
  constructor(scene) {
    this.scene = scene;
    this.textures = new TextureLibrary();

    // ルートグループ階層
    this.rootGroup = new THREE.Group();
    this.baseTerrainGroup = new THREE.Group(); // 常時表示：広域地盤・海・隅田川・幹線道路ベース
    this.skylineGroup = new THREE.Group();     // 常時表示（遠景低LOD）：主要ランドマーク＆東京スカイライン簡易ビル群
    this.chunksRootGroup = new THREE.Group();  // 64チャンク個別グループ

    this.rootGroup.add(this.baseTerrainGroup);
    this.rootGroup.add(this.skylineGroup);
    this.rootGroup.add(this.chunksRootGroup);
    this.scene.add(this.rootGroup);

    // プレイヤーが内部に入った際に天井を半透明化してカメラ視界を確保する対象
    this.cutawayRoofs = [];

    // 登攀可能建造物・樹木、破壊可能建造物レジストリ (§2-2, §5-2)
    this.climbableBuildings = [];
    this.climbableTrees = [];
    this.destructibleBuildings = [];
    this.destructibleBuckets = new Map();
    this.climbableBuckets = new Map();
    this._buildingQueryStamp = 0;
    this._nextDestructibleId = 1;
    this.totalDestructibleRecipes = 0;
    this._collapsingAnimations = [];
    this._skylineProxiesMeta = [];
    this._midLodBuildingsMeta = [];

    // チャンク管理データ構造 (32x32 = 1024 chunks)
    this.chunks = [];
    this.chunkMap = new Map();
    this.streamingQueue = [];

    // 成長段階に応じた現在のストリーミング半径（チャンク単位）とヒステリシス設定
    this.currentRadii = {
      nearIn: 1.6,   // 近距離フルディテール(LOD0)への昇格半径
      nearOut: 2.4,  // 近距離から中距離(LOD1)への降格半径（ヒステリシス差 +0.8）
      midIn: 2.5,    // 中距離低LOD(LOD1)への昇格半径
      midOut: 3.5    // 中距離から遠距離非表示(LOD2)への降格半径（ヒステリシス差 +1.0）
    };

    // デバッグ・計測用メトリクス（v2 常時全ロード時の基準オブジェクト数 = 1890 メッシュ）
    this.v2BaselineMeshes = 1890;
    this.v2BaselineDrawCalls = 640;
    this.streamingStats = {
      totalChunks: CHUNK_GRID.total,
      nearChunks: 0,
      midChunks: 0,
      farChunks: CHUNK_GRID.total,
      builtNearChunks: 0,
      builtMidChunks: 0,
      activeChunkX: 3,
      activeChunkZ: 2,
      lookaheadChunkX: 3,
      lookaheadChunkZ: 2,
      lookaheadWorldX: 0,
      lookaheadWorldZ: -60,
      queueLength: 0,
      processedThisFrame: 0,
      visibleMeshes: 0,
      visibleSkylineMeshes: 0,
      activePreyCount: 0,
      totalPreyCount: 0,
      denseMicroActive: true,
      radii: { ...this.currentRadii }
    };

    this._initSharedMaterialsAndGeometries();
    this._initChunkGrid();
    this._initAtmosphereAndLights();

    // 1. 広域下地（地面・川・海・幹線道路下地）と常時表示の遠景スカイライン低LODを構築
    this._buildTokyoBaseTerrainWatersAndRoads();
    this._buildPermanentSkylineAndLandmarkLowLOD();

    // 2. 全8ゾーンのオブジェクト・小物・ミクロディテールをチャンクへ遅延レシピ登録
    this._registerZone1_UenoParkGrass();
    this._registerZone2_DrainagePipe();
    this._registerZone3_UndergroundTunnel();
    this._registerZone4_ConvenienceStore();
    this._registerZone5_MinatoTowerAndOdaibaBay();
    this._registerZone6_InsideCar();
    this._registerZone7_SumidaSkytreeAndResidential();
    this._registerZone8_ShinjukuAndShibuyaStation();

    // 3. 拡張地区（都心・東部エリア）のレシピ登録
    this._registerZone_Akihabara();
    this._registerZone_Marunouchi();
    this._registerZone_Asakusa();
    this._registerZone_Roppongi();

    // 4. 拡張地区（湾岸・南部・西部・北部エリア）のレシピ登録
    this._registerZone_Toyosu();
    this._registerZone_Shinagawa();
    this._registerZone_Ikebukuro();
    this._registerZone_Inokashira();
    this._registerZone_Tamagawa();

    // 5. 20倍拡張ミニ日本外周4大エリア（北・西・南・東）のレシピ登録 (§4)
    this._registerMiniJapanRegions();

    this._registerTokyoStreetDetailsPerChunk();
    this._registerDenseMicroDetailsForAllChunks();
    this._loadPlateauAndOsmOpenData();

    // 初期スポーン周辺（上野公園付近 x:-10, z:-60）を初回フレーム向けにシード更新
    this.primeChunksAt(-10, -60, 0.46, 1);
  }

  _initSharedMaterialsAndGeometries() {
    const barkTex = this.textures.getCC0Texture('bark', 1, 2);
    const weatheredMarkTex = this.textures.getWeatheredRoadMarkingTexture();
    const grassCardTex = this.textures.getAlphaCardTexture('grass_card');

    this.shared = {
      trunkMat: new THREE.MeshStandardMaterial({ map: barkTex, color: 0x8a6240, roughness: 0.9 }),
      leafMat: new THREE.MeshStandardMaterial({ color: 0x2d7a26, roughness: 0.78 }),
      sakuraMat: new THREE.MeshStandardMaterial({ color: 0xf9a8d4, roughness: 0.68 }),
      lowLodBldgMat: new THREE.MeshStandardMaterial({
        map: this.textures.getBuildingFacadeTexture('shinjuku_glass', 1, 2),
        color: 0x94a3b8,
        roughness: 0.65,
        metalness: 0.25
      }),
      lowLodHouseMat: new THREE.MeshStandardMaterial({
        map: this.textures.getBuildingFacadeTexture('residential_warm', 1, 1),
        color: 0xe7dfd3,
        roughness: 0.82
      }),
      lowLodTreeMat: new THREE.MeshStandardMaterial({ color: 0x367c2b, roughness: 0.85 }),
      whiteLineMat: new THREE.MeshStandardMaterial({
        map: weatheredMarkTex,
        color: 0xf8fafc,
        roughness: 0.78,
        polygonOffset: true,
        polygonOffsetFactor: -1
      }),
      grassCardMat: new THREE.MeshStandardMaterial({
        map: grassCardTex,
        color: 0xd9f99d,
        alphaTest: 0.28,
        side: THREE.DoubleSide,
        roughness: 0.68
      }),
      bladeGeo: new THREE.ConeGeometry(0.16, 2.7, 5),
      bladeMat1: new THREE.MeshStandardMaterial({ color: 0x4eb82f, roughness: 0.6 }),
      bladeMat2: new THREE.MeshStandardMaterial({ color: 0x6cd43f, roughness: 0.55 }),
      cloverGeo: new THREE.CylinderGeometry(0.32, 0.32, 0.04, 6),
      cloverMat: new THREE.MeshStandardMaterial({ color: 0x3ca628, roughness: 0.65 }),
      dropletGeo: new THREE.SphereGeometry(0.34, 9, 7),
      dropletMat: new THREE.MeshStandardMaterial({
        color: 0xbbeeff,
        roughness: 0.05,
        metalness: 0.3,
        transparent: true,
        opacity: 0.82
      }),
      crumbGeo: new THREE.DodecahedronGeometry(0.28, 0),
      crumbMatCookie: new THREE.MeshStandardMaterial({ color: 0xd99b4e, roughness: 0.85 }),
      crumbMatSugar: new THREE.MeshStandardMaterial({ color: 0xfff8e7, roughness: 0.3 }),
      pebbleMat: new THREE.MeshStandardMaterial({ color: 0x808487, roughness: 0.9 })
    };
    this.shared.bladeGeo.translate(0, 1.35, 0);

    // v4: 樹種4種（ケヤキ・イチョウ黄葉・ソメイヨシノ・クスノキ）の写真樹皮＆多面葉カード統合ジオメトリと草カード束を構築
    this._initPhotoTreeAndGrassCardAssets();
  }

  /**
   * 複数の BufferGeometry を 1 つの BufferGeometry にマージする軽量ヘルパー（draw call 削減用）
   */
  _mergeBufferGeometries(geometries) {
    const nonIndexed = geometries.map((g) => (g.index ? g.toNonIndexed() : g.clone()));
    let totalVerts = 0;
    let hasColor = false;
    for (const g of nonIndexed) {
      totalVerts += g.attributes.position.count;
      if (g.attributes.color) hasColor = true;
    }

    const positions = new Float32Array(totalVerts * 3);
    const normals = new Float32Array(totalVerts * 3);
    const uvs = new Float32Array(totalVerts * 2);
    const colors = hasColor ? new Float32Array(totalVerts * 3) : null;

    let offset = 0;
    for (const g of nonIndexed) {
      const count = g.attributes.position.count;
      positions.set(g.attributes.position.array, offset * 3);
      if (g.attributes.normal) {
        normals.set(g.attributes.normal.array, offset * 3);
      }
      if (g.attributes.uv) {
        uvs.set(g.attributes.uv.array, offset * 2);
      }
      if (hasColor) {
        if (g.attributes.color) {
          colors.set(g.attributes.color.array, offset * 3);
        } else {
          colors.fill(1.0, offset * 3, (offset + count) * 3);
        }
      }
      offset += count;
    }

    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    if (hasColor) {
      merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    }
    return merged;
  }

  /**
   * v4 最重点項目：4樹種（ケヤキ・イチョウ・サクラ・クスノキ）の実写樹皮マテリアル、
   * 透過写真葉カードマテリアル、近距離(LOD0: 主幹+枝5本 / 葉カード28枚)・中距離(LOD1: 簡易幹 / 葉カード6枚)の
   * 統合ジオメトリ、および実写草カード束ジオメトリを生成
   */
  _initPhotoTreeAndGrassCardAssets() {
    this.treeAssets = {};

    const speciesConfigs = {
      zelkova: {
        barkKey: 'bark_zelkova',
        foliageKey: 'foliage_zelkova',
        barkTint: 0xd6cfc7,
        foliageTint: 0xffffff,
        crownScale: { x: 1.18, y: 1.06, z: 1.18 },
        trunkRadius: 1.0
      },
      ginkgo: {
        barkKey: 'bark_ginkgo',
        foliageKey: 'foliage_ginkgo',
        barkTint: 0xc2b5a3,
        foliageTint: 0xfffbeb,
        crownScale: { x: 0.92, y: 1.24, z: 0.92 },
        trunkRadius: 1.05
      },
      sakura: {
        barkKey: 'bark_sakura',
        foliageKey: 'foliage_sakura',
        barkTint: 0xd4c4c8,
        foliageTint: 0xfff5f8,
        crownScale: { x: 1.28, y: 0.94, z: 1.28 },
        trunkRadius: 1.08
      },
      camphor: {
        barkKey: 'bark_camphor',
        foliageKey: 'foliage_camphor',
        barkTint: 0xcab8a2,
        foliageTint: 0xf0fdf4,
        crownScale: { x: 1.15, y: 1.02, z: 1.15 },
        trunkRadius: 1.18
      }
    };

    // 共通の根元木漏れ日シャドウ円盤ジオメトリ
    this.treeShadowGeo = new THREE.CircleGeometry(7.2, 14);
    this.treeShadowGeo.rotateX(-Math.PI * 0.5);
    this.treeShadowGeo.translate(0, 0.04, 0);

    for (const [spKey, cfg] of Object.entries(speciesConfigs)) {
      const barkTex = this.textures.getCC0Texture(cfg.barkKey, 1, 3);
      const foliageTex = this.textures.getAlphaCardTexture(cfg.foliageKey);
      const shadowTex = this.textures.getTreeShadowDecalTexture(spKey);

      const trunkMat = new THREE.MeshStandardMaterial({
        map: barkTex,
        bumpMap: barkTex,
        bumpScale: 0.045,
        color: cfg.barkTint,
        roughness: 0.88,
        metalness: 0.04
      });

      const crownMat = new THREE.MeshStandardMaterial({
        map: foliageTex,
        color: cfg.foliageTint,
        alphaTest: 0.32,
        side: THREE.DoubleSide,
        vertexColors: true,
        roughness: spKey === 'camphor' ? 0.54 : 0.72,
        metalness: 0.04
      });

      const shadowMat = new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.88,
        depthWrite: false
      });

      // 1. LOD0 (近距離) 樹幹＋根張り＋5本の主枝マージジオメトリ
      const trParts = [];
      const rScale = cfg.trunkRadius;
      // 根張り（Root flare）
      const flareGeo = new THREE.CylinderGeometry(1.15 * rScale, 1.95 * rScale, 2.6, 9);
      flareGeo.translate(0, 1.3, 0);
      trParts.push(flareGeo);

      // 主幹（Main trunk）
      const mainTrunkGeo = new THREE.CylinderGeometry(0.68 * rScale, 1.18 * rScale, 8.8, 10);
      mainTrunkGeo.translate(0, 6.6, 0);
      trParts.push(mainTrunkGeo);

      // 5本の主枝（樹冠の葉塊へ向かって斜め上へ伸びるリアルな枝構造）
      for (let b = 0; b < 5; b++) {
        const azim = (b / 5) * Math.PI * 2 + 0.35;
        const tilt = spKey === 'ginkgo' ? 0.48 : spKey === 'sakura' ? 0.82 : 0.68;
        const brLen = spKey === 'sakura' ? 6.8 : 5.8;
        const brGeo = new THREE.CylinderGeometry(0.22 * rScale, 0.52 * rScale, brLen, 7);
        brGeo.translate(0, brLen * 0.5, 0);
        brGeo.rotateZ(-tilt);
        brGeo.rotateY(azim);
        brGeo.translate(0, 7.6 + (b % 2) * 1.1, 0);
        trParts.push(brGeo);
      }
      const nearTrunkGeo = this._mergeBufferGeometries(trParts);

      // 2. LOD0 (近距離) 多面交差葉カード樹冠ジオメトリ（7クラスタ × 4交差カード = 28枚の透過写真プレーン）
      const crownCards = [];
      const cs = cfg.crownScale;
      const clusters = [
        { x: 0, y: 15.2 * cs.y, z: 0, w: 8.6 * cs.x, h: 7.8 * cs.y, shade: 1.04 },
        { x: 0, y: 10.6 * cs.y, z: 0, w: 8.2 * cs.x, h: 6.6 * cs.y, shade: 0.76 }
      ];
      for (let b = 0; b < 5; b++) {
        const azim = (b / 5) * Math.PI * 2 + 0.35;
        const rad = (b % 2 === 0 ? 3.6 : 4.2) * cs.x;
        const cy = (11.8 + (b % 3) * 1.25) * cs.y;
        clusters.push({
          x: Math.cos(azim) * rad,
          y: cy,
          z: Math.sin(azim) * rad,
          w: 7.4 * cs.x,
          h: 6.8 * cs.y,
          shade: 0.92 + (b % 2) * 0.08
        });
      }

      const cardConfigs = [
        { yaw: 0.0, pitch: 0.24 },
        { yaw: Math.PI * 0.5, pitch: -0.24 },
        { yaw: Math.PI * 0.25, pitch: 0.42 },
        { yaw: Math.PI * 0.75, pitch: 0.98 } // 斜め水平ドームカード（俯瞰・見上げ両対応）
      ];

      for (let ci = 0; ci < clusters.length; ci++) {
        const cl = clusters[ci];
        for (let k = 0; k < cardConfigs.length; k++) {
          const cc = cardConfigs[k];
          const pGeo = new THREE.PlaneGeometry(cl.w, cl.h);
          pGeo.rotateX(cc.pitch);
          pGeo.rotateY(cc.yaw + ci * 0.62);
          pGeo.translate(cl.x, cl.y, cl.z);

          // 頂点カラーによる樹冠内部アンビエントオクルージョン（下部・内側ほど深く、上部・外側ほど明るい立体陰影）
          const posAttr = pGeo.attributes.position;
          const colArr = new Float32Array(posAttr.count * 3);
          for (let v = 0; v < posAttr.count; v++) {
            const vx = posAttr.getX(v);
            const vy = posAttr.getY(v);
            const vz = posAttr.getZ(v);
            const distOut = Math.hypot(vx, vz) / (6.5 * cs.x);
            const heightFactor = THREE.MathUtils.clamp((vy - 7.5) / (10.5 * cs.y), 0, 1);
            const ao = THREE.MathUtils.clamp(
              (0.62 + heightFactor * 0.34 + distOut * 0.12) * cl.shade,
              0.58,
              1.08
            );
            colArr[v * 3] = ao;
            colArr[v * 3 + 1] = ao;
            colArr[v * 3 + 2] = ao * (spKey === 'ginkgo' ? 0.94 : 1.0);
          }
          pGeo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
          crownCards.push(pGeo);
        }
      }

      const nearCrownGeo = this._mergeBufferGeometries(crownCards);
      // 球面化法線（Canopy Sphericalized Normals）：交差プレーン特有の角張った明暗差を消し、自然な立体樹冠ライティングを実現
      const nPos = nearCrownGeo.attributes.position;
      const nNorm = nearCrownGeo.attributes.normal;
      const centerVec = new THREE.Vector3(0, 11.8 * cs.y, 0);
      const tmpVec = new THREE.Vector3();
      for (let v = 0; v < nPos.count; v++) {
        tmpVec.set(nPos.getX(v), nPos.getY(v), nPos.getZ(v)).sub(centerVec).normalize();
        nNorm.setXYZ(v, tmpVec.x, tmpVec.y, tmpVec.z);
      }

      // 3. LOD1 (中距離) 簡易樹幹＋削減葉カード（6枚交差プレーン）
      const midTrunkParts = [];
      const mTrunk = new THREE.CylinderGeometry(0.65 * rScale, 1.35 * rScale, 10.2, 6);
      mTrunk.translate(0, 5.1, 0);
      midTrunkParts.push(mTrunk);
      for (const s of [-1, 1]) {
        const mBr = new THREE.CylinderGeometry(0.28 * rScale, 0.5 * rScale, 4.8, 5);
        mBr.translate(0, 2.4, 0);
        mBr.rotateZ(s * 0.62);
        mBr.rotateY(s * 0.4);
        mBr.translate(0, 7.8, 0);
        midTrunkParts.push(mBr);
      }
      const midTrunkGeo = this._mergeBufferGeometries(midTrunkParts);

      const midCards = [];
      const midAngles = [
        { yaw: 0, pitch: 0.18 },
        { yaw: Math.PI / 3, pitch: -0.18 },
        { yaw: (Math.PI * 2) / 3, pitch: 0.18 },
        { yaw: 0.5, pitch: 0.85 },
        { yaw: 2.6, pitch: -0.85 },
        { yaw: 1.55, pitch: 0.45 }
      ];
      for (let k = 0; k < midAngles.length; k++) {
        const ma = midAngles[k];
        const mp = new THREE.PlaneGeometry(11.8 * cs.x, 10.4 * cs.y);
        mp.rotateX(ma.pitch);
        mp.rotateY(ma.yaw);
        mp.translate(0, 12.6 * cs.y, 0);
        const posAttr = mp.attributes.position;
        const colArr = new Float32Array(posAttr.count * 3);
        for (let v = 0; v < posAttr.count; v++) {
          const vy = posAttr.getY(v);
          const ao = THREE.MathUtils.clamp(0.68 + ((vy - 7.5) / 10.0) * 0.36, 0.65, 1.05);
          colArr[v * 3] = ao;
          colArr[v * 3 + 1] = ao;
          colArr[v * 3 + 2] = ao;
        }
        mp.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
        midCards.push(mp);
      }
      const midCrownGeo = this._mergeBufferGeometries(midCards);
      const mPos = midCrownGeo.attributes.position;
      const mNorm = midCrownGeo.attributes.normal;
      for (let v = 0; v < mPos.count; v++) {
        tmpVec.set(mPos.getX(v), mPos.getY(v), mPos.getZ(v)).sub(centerVec).normalize();
        mNorm.setXYZ(v, tmpVec.x, tmpVec.y, tmpVec.z);
      }

      this.treeAssets[spKey] = {
        trunkMat,
        crownMat,
        shadowMat,
        nearTrunkGeo,
        nearCrownGeo,
        midTrunkGeo,
        midCrownGeo
      };
    }

    // 4. 近距離用の実写草カード束ジオメトリ（3枚の透過草プレーンを星型に交差マージ）
    const grassPlanes = [];
    for (let i = 0; i < 3; i++) {
      const gp = new THREE.PlaneGeometry(2.8, 2.1);
      gp.translate(0, 0.98, 0);
      gp.rotateX(0.16);
      gp.rotateY((i * Math.PI) / 3);
      grassPlanes.push(gp);
    }
    this.shared.grassCardTuftGeo = this._mergeBufferGeometries(grassPlanes);
    const gNorm = this.shared.grassCardTuftGeo.attributes.normal;
    for (let v = 0; v < gNorm.count; v++) {
      gNorm.setXYZ(v, 0, 0.92, 0.38);
    }
  }

  /**
   * 樹木リスト `[{ x, z, s, species }]` をチャンク別にバケット分けし、
   * NEAR(LOD0: 実写樹皮＋多面葉カード＋根元木漏れ日影) と MID(LOD1: 削減葉カード＋簡易樹幹) を
   * 樹種ごとの InstancedMesh で一括登録する共通ヘルパー（draw call 爆発を防止）
   */
  _registerInstancedTreesByChunk(treeDefs) {
    const byChunk = new Map();
    for (const td of treeDefs) {
      const ch = this.getChunkAt(td.x, td.z);
      if (!ch) continue;
      if (!byChunk.has(ch.key)) byChunk.set(ch.key, []);
      byChunk.get(ch.key).push(td);
    }

    for (const [key, list] of byChunk.entries()) {
      const chunk = this.chunkMap.get(key);
      // 樹種別にグループ化
      const bySpecies = new Map();
      for (const item of list) {
        const sp = item.species || 'zelkova';
        if (!bySpecies.has(sp)) bySpecies.set(sp, []);
        bySpecies.get(sp).push(item);
      }

      // NEAR (LOD0): 樹皮＋多面葉カード28枚＋根元木漏れ日デカールを樹種ごとに InstancedMesh 化
      chunk.nearRecipes.push(() => {
        const dummy = new THREE.Object3D();
        for (const [spKey, spList] of bySpecies.entries()) {
          const asset = this.treeAssets[spKey] || this.treeAssets.zelkova;
          const trunkInst = new THREE.InstancedMesh(asset.nearTrunkGeo, asset.trunkMat, spList.length);
          const crownInst = new THREE.InstancedMesh(asset.nearCrownGeo, asset.crownMat, spList.length);
          const shadowInst = new THREE.InstancedMesh(this.treeShadowGeo, asset.shadowMat, spList.length);
          trunkInst.castShadow = true;
          trunkInst.receiveShadow = true;
          crownInst.castShadow = true;
          crownInst.receiveShadow = true;

          spList.forEach((tc, i) => {
            const yaw = tc.rotY ?? (i * 1.37 + tc.x * 0.13);
            dummy.position.set(tc.x, 0, tc.z);
            dummy.rotation.set(0, yaw, 0);
            dummy.scale.setScalar(tc.s);
            dummy.updateMatrix();
            trunkInst.setMatrixAt(i, dummy.matrix);
            crownInst.setMatrixAt(i, dummy.matrix);

            dummy.position.set(tc.x, 0.02, tc.z);
            dummy.rotation.set(0, yaw, 0);
            dummy.scale.set(tc.s, 1, tc.s);
            dummy.updateMatrix();
            shadowInst.setMatrixAt(i, dummy.matrix);
          });

          trunkInst.instanceMatrix.needsUpdate = true;
          crownInst.instanceMatrix.needsUpdate = true;
          shadowInst.instanceMatrix.needsUpdate = true;
          chunk.nearGroup.add(trunkInst);
          chunk.nearGroup.add(crownInst);
          chunk.nearGroup.add(shadowInst);
        }
      });

      // MID (LOD1): 葉カード削減(6枚)＋簡易樹幹を樹種ごとに InstancedMesh 化
      chunk.midRecipes.push(() => {
        const dummy = new THREE.Object3D();
        for (const [spKey, spList] of bySpecies.entries()) {
          const asset = this.treeAssets[spKey] || this.treeAssets.zelkova;
          const trunkInst = new THREE.InstancedMesh(asset.midTrunkGeo, asset.trunkMat, spList.length);
          const crownInst = new THREE.InstancedMesh(asset.midCrownGeo, asset.crownMat, spList.length);

          spList.forEach((tc, i) => {
            const yaw = tc.rotY ?? (i * 1.37 + tc.x * 0.13);
            dummy.position.set(tc.x, 0, tc.z);
            dummy.rotation.set(0, yaw, 0);
            dummy.scale.setScalar(tc.s);
            dummy.updateMatrix();
            trunkInst.setMatrixAt(i, dummy.matrix);
            crownInst.setMatrixAt(i, dummy.matrix);
          });

          trunkInst.instanceMatrix.needsUpdate = true;
          crownInst.instanceMatrix.needsUpdate = true;
          chunk.midLodGroup.add(trunkInst);
          chunk.midLodGroup.add(crownInst);
        }
      });
    }
  }

  /**
   * 8×8 = 64 チャンクの初期化
   */
  _initChunkGrid() {
    for (let cz = 0; cz < CHUNK_GRID.rows; cz++) {
      for (let cx = 0; cx < CHUNK_GRID.cols; cx++) {
        const minX = WORLD_BOUNDS.minX + cx * CHUNK_GRID.chunkWidth;
        const maxX = minX + CHUNK_GRID.chunkWidth;
        const minZ = WORLD_BOUNDS.minZ + cz * CHUNK_GRID.chunkDepth;
        const maxZ = minZ + CHUNK_GRID.chunkDepth;
        const centerX = (minX + maxX) * 0.5;
        const centerZ = (minZ + maxZ) * 0.5;
        const key = `${cx}_${cz}`;

        const root = new THREE.Group();
        root.name = `chunk_${key}`;

        const nearGroup = new THREE.Group();       // LOD0: 高精細建物・内部空間・大樹
        const midLodGroup = new THREE.Group();     // LOD1: 中距離用簡易建物・簡易樹木・道路白線
        const streetGroup = new THREE.Group();     // LOD0専用: 信号機・標識・自販機・ベンチ
        const microGroup = new THREE.Group();      // LOD0専用(Stage1-3): 草・水滴・食べかす
        const denseMicroGroup = new THREE.Group(); // LOD0専用(Stage1-2微小サイズ限定): 高密度クローバー・小枝・露

        nearGroup.visible = false;
        midLodGroup.visible = false;
        streetGroup.visible = false;
        microGroup.visible = false;
        denseMicroGroup.visible = false;

        root.add(nearGroup);
        root.add(midLodGroup);
        root.add(streetGroup);
        root.add(microGroup);
        root.add(denseMicroGroup);
        this.chunksRootGroup.add(root);

        const chunk = {
          cx,
          cz,
          key,
          minX,
          maxX,
          minZ,
          maxZ,
          centerX,
          centerZ,
          state: 'FAR',        // 'FAR' (非表示/スカイラインのみ) | 'MID' (低LOD) | 'NEAR' (フルディテール)
          targetState: 'FAR',
          queued: false,
          priority: 0,
          builtNear: false,
          builtMid: false,
          nearRecipes: [],     // 初回NEAR遷移時に実行される遅延構築関数リスト
          midRecipes: [],      // 初回MID遷移時に実行される遅延構築関数リスト
          skylineProxies: [],  // このチャンクに属する常時表示ランドマーク低LODメッシュ（NEAR時に非表示化）
          root,
           nearGroup,
          midLodGroup,
          streetGroup,
          microGroup,
          denseMicroGroup,
          meshCountNearBase: 0,
          meshCountMicro: 0,
          meshCountDenseMicro: 0,
          meshCountMid: 0
        };

        this.chunks.push(chunk);
        this.chunkMap.set(key, chunk);
      }
    }
  }

  /**
   * ワールド座標 (x, z) からチャンク座標 { cx, cz } へ変換
   */
  worldToChunkCoords(x, z) {
    const normX = (x - WORLD_BOUNDS.minX) / WORLD_BOUNDS.width;
    const normZ = (z - WORLD_BOUNDS.minZ) / WORLD_BOUNDS.depth;
    const cx = Math.max(0, Math.min(CHUNK_GRID.cols - 1, Math.floor(normX * CHUNK_GRID.cols)));
    const cz = Math.max(0, Math.min(CHUNK_GRID.rows - 1, Math.floor(normZ * CHUNK_GRID.rows)));
    return { cx, cz };
  }

  getChunk(cx, cz) {
    return this.chunkMap.get(`${cx}_${cz}`) || null;
  }

  getChunkAt(x, z) {
    const { cx, cz } = this.worldToChunkCoords(x, z);
    return this.getChunk(cx, cz);
  }

  /**
   * 指定座標が属するチャンクに フルディテール(NEAR) と 低LOD(MID) の生成レシピを登録
   */
  _addChunkRecipeAt(x, z, nearBuilder, midBuilder = null) {
    const chunk = this.getChunkAt(x, z);
    if (!chunk) return;
    if (nearBuilder) chunk.nearRecipes.push(nearBuilder);
    if (midBuilder) chunk.midRecipes.push(midBuilder);
  }

  _countGroupMeshes(group) {
    let count = 0;
    group.traverse((obj) => {
      if (obj.isMesh || obj.isInstancedMesh) count++;
    });
    return count;
  }

  _initAtmosphereAndLights() {
    // v4: 360°の雲のある写真風スカイパノラマ画像を背景＆スカイドームに適用（単色グラデーションから脱却）
    const skyTex = this.textures.getSkyPanoramaTexture();
    this.scene.background = skyTex || new THREE.Color(0x9bc5e8);
    this.scene.fog = new THREE.Fog(0x9bc5e8, 180, 2400);

    const skyDomeGeo = new THREE.SphereGeometry(2600, 36, 20);
    const skyDomeMat = new THREE.MeshBasicMaterial({
      map: skyTex,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false
    });
    this.skyDome = new THREE.Mesh(skyDomeGeo, skyDomeMat);
    this.skyDome.name = 'sky_panorama_dome';
    this.skyDome.renderOrder = -10;
    this.rootGroup.add(this.skyDome);

    this.hemiLight = new THREE.HemisphereLight(0xeef7ff, 0x4b5842, 0.95);
    this.hemiLight.position.set(0, 150, 0);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xfff5e4, 1.42);
    this.dirLight.position.set(-85, 135, -60);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.width = 2048;
    this.dirLight.shadow.mapSize.height = 2048;
    this.dirLight.shadow.camera.near = 5;
    this.dirLight.shadow.camera.far = 380;
    const d = 175;
    this.dirLight.shadow.camera.left = -d;
    this.dirLight.shadow.camera.right = d;
    this.dirLight.shadow.camera.top = d;
    this.dirLight.shadow.camera.bottom = -d;
    this.scene.add(this.dirLight);
  }

  /**
   * 時間帯（0.0〜24.0時）に応じたライティングと空の色の滑らかな補間更新
   */
  setTimeOfDay(hour) {
    let phase = TIME_OF_DAY_PHASES.day;
    if (hour >= 16.5 && hour < 19.5) {
      phase = TIME_OF_DAY_PHASES.twilight;
    } else if (hour >= 19.5 || hour < 6.0) {
      phase = TIME_OF_DAY_PHASES.night;
    }

    // 太陽光・月光の向きと強さ
    const rad = ((hour - 6.0) / 24.0) * Math.PI * 2;
    const sunY = Math.sin(rad) * 150;
    const sunX = -Math.cos(rad) * 160;
    const sunZ = -60 + Math.sin(rad * 0.5) * 40;

    if (this.dirLight) {
      this.dirLight.position.set(sunX, Math.max(15, sunY), sunZ);
      this.dirLight.color.setHex(phase.sunColor);
      this.dirLight.intensity = phase.sunIntensity;
    }

    if (this.hemiLight) {
      this.hemiLight.color.setHex(phase.skyHemiColor);
      this.hemiLight.groundColor.setHex(phase.groundHemiColor);
      this.hemiLight.intensity = phase.id === 'night' ? 0.45 : 0.95;
    }

    if (this.skyDome && this.skyDome.material) {
      if (this.skyDome.material.color) {
        this.skyDome.material.color.setHex(phase.skyColor);
      }
    }
  }

  /**
   * 1. 広域下地（地盤・隅田川・多摩川・神田川・井の頭池・東京湾・幹線道路ベース・ミニ日本4大地域）の構築（常時表示で地面抜けを防止）
   * 3300×3085（20倍拡張ワールド全体）を完全カバーする
   */
  _buildTokyoBaseTerrainWatersAndRoads() {
    const pavementTex = this.textures.getCC0Texture('pavement', 128, 128);
    const baseGeo = new THREE.PlaneGeometry(3450, 3250);
    baseGeo.rotateX(-Math.PI * 0.5);
    const baseMat = new THREE.MeshStandardMaterial({
      map: pavementTex,
      color: 0x94a3b8,
      roughness: 0.90
    });
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.position.y = -0.12;
    baseMesh.receiveShadow = true;
    this.baseTerrainGroup.add(baseMesh);

    // 20倍拡張ミニ日本4大一般地形ベース地盤 (§4-2)
    // 北: 奥羽・北関東広大森林（深緑の原生林土壌・苔地盤）
    const northForestLeavesTex = this.textures.getCC0Texture('forest_leaves', 32, 24);
    const northForestBaseGeo = new THREE.PlaneGeometry(3300, 1220);
    northForestBaseGeo.rotateX(-Math.PI * 0.5);
    const northForestBaseMat = new THREE.MeshStandardMaterial({
      map: northForestLeavesTex,
      color: 0x2e5c27,
      roughness: 0.92
    });
    const northForestBase = new THREE.Mesh(northForestBaseGeo, northForestBaseMat);
    northForestBase.position.set(0, -0.06, -935);
    northForestBase.receiveShadow = true;
    this.baseTerrainGroup.add(northForestBase);

    // 西: 武蔵野田園・富士山麓（黄金緑の水田・畦道ベース）
    const westFarmlandBaseGeo = new THREE.PlaneGeometry(1290, 1875);
    westFarmlandBaseGeo.rotateX(-Math.PI * 0.5);
    const westFarmlandBaseMat = new THREE.MeshStandardMaterial({
      color: 0x859e38,
      roughness: 0.88
    });
    const westFarmlandBase = new THREE.Mesh(westFarmlandBaseGeo, westFarmlandBaseMat);
    westFarmlandBase.position.set(-1005, -0.06, 605);
    westFarmlandBase.receiveShadow = true;
    this.baseTerrainGroup.add(westFarmlandBase);

    // 南: 相模・多摩川郊外住宅地（郊外アスファルト・庭木芝生ベース）
    const southSuburbBaseGeo = new THREE.PlaneGeometry(720, 1195);
    southSuburbBaseGeo.rotateX(-Math.PI * 0.5);
    const southSuburbBaseMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.85
    });
    const southSuburbBase = new THREE.Mesh(southSuburbBaseGeo, southSuburbBaseMat);
    southSuburbBase.position.set(0, -0.06, 945);
    southSuburbBase.receiveShadow = true;
    this.baseTerrainGroup.add(southSuburbBase);

    // 東: 東京湾巨大臨海コンテナ埠頭（コンクリート岸壁・アスファルトヤード）
    const eastPortBaseGeo = new THREE.PlaneGeometry(1290, 1875);
    eastPortBaseGeo.rotateX(-Math.PI * 0.5);
    const eastPortBaseMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.82
    });
    const eastPortBase = new THREE.Mesh(eastPortBaseGeo, eastPortBaseMat);
    eastPortBase.position.set(1005, -0.06, 605);
    eastPortBase.receiveShadow = true;
    this.baseTerrainGroup.add(eastPortBase);

    // 上野公園のメイン実写草地（高解像度タイリング）
    const grassTex = this.textures.getCC0Texture('grass', 24, 28);
    const grassMat = new THREE.MeshStandardMaterial({
      map: grassTex,
      color: 0x8ad472,
      roughness: 0.86
    });
    this.shared.grassMat = grassMat;

    const uenoGround = new THREE.Mesh(new THREE.BoxGeometry(118, 0.18, 148), grassMat);
    uenoGround.position.set(5, -0.07, -85);
    uenoGround.receiveShadow = true;
    this.baseTerrainGroup.add(uenoGround);

    // v4: 場所ごとの地面テクスチャ使い分け（1. 西側雑木林・蟻塚周辺の腐葉土＆落ち葉 / 2. 東側イチョウ並木の黄葉じゅうたん / 3. 中央園路の土道）
    const forestLeavesTex = this.textures.getCC0Texture('forest_leaves', 10, 14);
    const forestFloorMat = new THREE.MeshStandardMaterial({
      map: forestLeavesTex,
      color: 0xb89f7d,
      roughness: 0.92
    });
    this.shared.forestFloorMat = forestFloorMat;

    const westWoodsFloor = new THREE.Mesh(new THREE.PlaneGeometry(46, 82), forestFloorMat);
    westWoodsFloor.rotation.x = -Math.PI * 0.5;
    westWoodsFloor.position.set(-28, 0.022, -84);
    westWoodsFloor.receiveShadow = true;
    this.baseTerrainGroup.add(westWoodsFloor);

    const ginkgoLeavesTex = this.textures.getCC0Texture('ginkgo_fallen_leaves', 8, 12);
    const ginkgoFloorMat = new THREE.MeshStandardMaterial({
      map: ginkgoLeavesTex,
      color: 0xf5d547,
      roughness: 0.88
    });
    const eastGinkgoFloor = new THREE.Mesh(new THREE.PlaneGeometry(34, 78), ginkgoFloorMat);
    eastGinkgoFloor.rotation.x = -Math.PI * 0.5;
    eastGinkgoFloor.position.set(34, 0.024, -96);
    eastGinkgoFloor.receiveShadow = true;
    this.baseTerrainGroup.add(eastGinkgoFloor);

    const parkSoilTex = this.textures.getCC0Texture('soil', 4, 22);
    const parkPathMat = new THREE.MeshStandardMaterial({
      map: parkSoilTex,
      color: 0x9c7e60,
      roughness: 0.92
    });
    this.shared.parkPathMat = parkPathMat;

    const uenoPromenade = new THREE.Mesh(new THREE.PlaneGeometry(9.5, 126), parkPathMat);
    uenoPromenade.rotation.x = -Math.PI * 0.5;
    uenoPromenade.position.set(4, 0.026, -82);
    uenoPromenade.receiveShadow = true;
    this.baseTerrainGroup.add(uenoPromenade);

    const asphaltTex = this.textures.getCC0Texture('asphalt', 28, 28);
    const asphaltMat = new THREE.MeshStandardMaterial({
      map: asphaltTex,
      color: 0x8f96a0,
      roughness: 0.86
    });
    this.shared.asphaltMat = asphaltMat;

    // 既存都市下地
    const westUrbanGround = new THREE.Mesh(new THREE.BoxGeometry(128, 0.14, 335), asphaltMat);
    westUrbanGround.position.set(-120, -0.06, 5);
    westUrbanGround.receiveShadow = true;
    this.baseTerrainGroup.add(westUrbanGround);

    const minatoGround = new THREE.Mesh(new THREE.BoxGeometry(102, 0.14, 185), asphaltMat);
    minatoGround.position.set(-5, -0.06, 82);
    minatoGround.receiveShadow = true;
    this.baseTerrainGroup.add(minatoGround);

    const sumidaGround = new THREE.Mesh(new THREE.BoxGeometry(102, 0.14, 215), baseMat);
    sumidaGround.position.set(135, -0.05, -52);
    sumidaGround.receiveShadow = true;
    this.baseTerrainGroup.add(sumidaGround);

    // --- 新規地区ベース地盤 ---
    // 1. 池袋地区（北西：アスファルト＋歩道）
    const ikebukuroGround = new THREE.Mesh(new THREE.BoxGeometry(130, 0.14, 140), asphaltMat);
    ikebukuroGround.position.set(-125, -0.06, -210);
    ikebukuroGround.receiveShadow = true;
    this.baseTerrainGroup.add(ikebukuroGround);

    // 2. 井の頭公園地区（西：広大な武蔵野の緑地＆腐葉土）
    const inokashiraWoodsGround = new THREE.Mesh(new THREE.BoxGeometry(180, 0.16, 170), forestFloorMat);
    inokashiraWoodsGround.position.set(-270, -0.06, 10);
    inokashiraWoodsGround.receiveShadow = true;
    this.baseTerrainGroup.add(inokashiraWoodsGround);

    const inokashiraGrass = new THREE.Mesh(new THREE.PlaneGeometry(160, 150), grassMat);
    inokashiraGrass.rotation.x = -Math.PI * 0.5;
    inokashiraGrass.position.set(-270, 0.023, 10);
    inokashiraGrass.receiveShadow = true;
    this.baseTerrainGroup.add(inokashiraGrass);

    // 3. 品川地区（南：アスファルト＋線路バラスト敷設地帯）
    const shinagawaGround = new THREE.Mesh(new THREE.BoxGeometry(110, 0.14, 105), asphaltMat);
    shinagawaGround.position.set(10, -0.06, 160);
    shinagawaGround.receiveShadow = true;
    this.baseTerrainGroup.add(shinagawaGround);

    // 4. 豊洲市場・埠頭地区（南東：巨大埠頭コンクリート）
    const concreteTex = this.textures.getCC0Texture('concrete', 12, 2);
    const seawallMat = new THREE.MeshStandardMaterial({ map: concreteTex, color: 0xb0b7c0, roughness: 0.8 });
    this.shared.seawallMat = seawallMat;

    const toyosuWharf = new THREE.Mesh(new THREE.BoxGeometry(165, 0.45, 160), seawallMat);
    toyosuWharf.position.set(260, 0.05, 165);
    toyosuWharf.receiveShadow = true;
    this.baseTerrainGroup.add(toyosuWharf);

    const toyosuPavement = new THREE.Mesh(new THREE.PlaneGeometry(155, 150), asphaltMat);
    toyosuPavement.rotation.x = -Math.PI * 0.5;
    toyosuPavement.position.set(260, 0.28, 165);
    toyosuPavement.receiveShadow = true;
    this.baseTerrainGroup.add(toyosuPavement);

    // 5. 多摩川河川敷地区（南西：広大な草地・砂利土手）
    const tamagawaMeadow = new THREE.Mesh(new THREE.BoxGeometry(250, 0.15, 135), grassMat);
    tamagawaMeadow.position.set(-95, -0.06, 285);
    tamagawaMeadow.receiveShadow = true;
    this.baseTerrainGroup.add(tamagawaMeadow);

    const gravelMat = new THREE.MeshStandardMaterial({
      map: parkSoilTex,
      color: 0x8a847a,
      roughness: 0.94
    });
    const tamagawaGravelBank = new THREE.Mesh(new THREE.PlaneGeometry(230, 48), gravelMat);
    tamagawaGravelBank.rotation.x = -Math.PI * 0.5;
    tamagawaGravelBank.position.set(-95, 0.024, 298);
    tamagawaGravelBank.receiveShadow = true;
    this.baseTerrainGroup.add(tamagawaGravelBank);

    // --- 水域：隅田川・東京湾・多摩川・神田川・井の頭池 ---
    const riverWaterTex = this.textures.createWaterTexture(3, 18);
    const bayWaterTex = this.textures.createWaterTexture(14, 14);
    const riverMat = new THREE.MeshStandardMaterial({
      map: riverWaterTex,
      color: 0x38bdf8,
      roughness: 0.14,
      metalness: 0.55
    });
    const bayMat = new THREE.MeshStandardMaterial({
      map: bayWaterTex,
      color: 0x0284c7,
      roughness: 0.16,
      metalness: 0.6
    });

    // 隅田川（北東の浅草から東京湾へ延伸）
    const sumidaRiver = new THREE.Mesh(new THREE.PlaneGeometry(18, 310), riverMat);
    sumidaRiver.rotation.x = -Math.PI * 0.5;
    sumidaRiver.position.set(75, -0.01, -40);
    this.baseTerrainGroup.add(sumidaRiver);

    for (const bankX of [65.2, 84.8]) {
      const bank = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.85, 310), seawallMat);
      bank.position.set(bankX, 0.25, -40);
      bank.receiveShadow = true;
      this.baseTerrainGroup.add(bank);
    }

    // 神田川（井の頭池から新宿・秋葉原を経て隅田川に合流）
    const kandaRiver1 = new THREE.Mesh(new THREE.PlaneGeometry(190, 8), riverMat);
    kandaRiver1.rotation.x = -Math.PI * 0.5;
    kandaRiver1.position.set(-180, -0.012, 10);
    this.baseTerrainGroup.add(kandaRiver1);

    const kandaRiver2 = new THREE.Mesh(new THREE.PlaneGeometry(130, 8), riverMat);
    kandaRiver2.rotation.x = -Math.PI * 0.5;
    kandaRiver2.position.set(10, -0.012, -38);
    this.baseTerrainGroup.add(kandaRiver2);

    // 井の頭池（西の自然湧水池）
    const inokashiraPond = new THREE.Mesh(new THREE.PlaneGeometry(75, 42), riverMat);
    inokashiraPond.rotation.x = -Math.PI * 0.5;
    inokashiraPond.position.set(-275, -0.01, 10);
    this.baseTerrainGroup.add(inokashiraPond);

    // 多摩川（南西の大河：幅広の本流）
    const tamagawaRiver = new THREE.Mesh(new THREE.PlaneGeometry(260, 36), riverMat);
    tamagawaRiver.rotation.x = -Math.PI * 0.5;
    tamagawaRiver.position.set(-95, -0.01, 320);
    this.baseTerrainGroup.add(tamagawaRiver);

    // 東京湾（南〜南東：お台場・豊洲沖へ大きく拡張）
    const tokyoBay = new THREE.Mesh(new THREE.PlaneGeometry(330, 260), bayMat);
    tokyoBay.rotation.x = -Math.PI * 0.5;
    tokyoBay.position.set(200, -0.01, 190);
    this.baseTerrainGroup.add(tokyoBay);

    // お台場島
    const odaibaIsland = new THREE.Mesh(new THREE.BoxGeometry(92, 0.65, 62), seawallMat);
    odaibaIsland.position.set(138, 0.02, 143);
    odaibaIsland.receiveShadow = true;
    this.baseTerrainGroup.add(odaibaIsland);

    const odaibaTop = new THREE.Mesh(new THREE.PlaneGeometry(88, 58), asphaltMat);
    odaibaTop.rotation.x = -Math.PI * 0.5;
    odaibaTop.position.set(138, 0.36, 143);
    odaibaTop.receiveShadow = true;
    this.baseTerrainGroup.add(odaibaTop);

    // 幹線道路の路面ベース（破線や横断歩道は各チャンクのNEAR/MIDに分割登録）
    const roadTex = this.textures.getCC0Texture('asphalt', 20, 4);
    const roadMat = new THREE.MeshStandardMaterial({
      map: roadTex,
      color: 0x525862,
      roughness: 0.82
    });
    const ewRoadNorth = new THREE.Mesh(new THREE.PlaneGeometry(350, 14), roadMat);
    ewRoadNorth.rotation.x = -Math.PI * 0.5;
    ewRoadNorth.position.set(0, 0.03, -10);
    ewRoadNorth.receiveShadow = true;
    this.baseTerrainGroup.add(ewRoadNorth);

    const ewRoadSouth = new THREE.Mesh(new THREE.PlaneGeometry(220, 15), roadMat);
    ewRoadSouth.rotation.x = -Math.PI * 0.5;
    ewRoadSouth.position.set(-65, 0.03, 78);
    ewRoadSouth.receiveShadow = true;
    this.baseTerrainGroup.add(ewRoadSouth);

    const nsRoadWest = new THREE.Mesh(new THREE.PlaneGeometry(16, 325), roadMat);
    nsRoadWest.rotation.x = -Math.PI * 0.5;
    nsRoadWest.position.set(-112, 0.03, 8);
    nsRoadWest.receiveShadow = true;
    this.baseTerrainGroup.add(nsRoadWest);

    const nsRoadCenter = new THREE.Mesh(new THREE.PlaneGeometry(14, 310), roadMat);
    nsRoadCenter.rotation.x = -Math.PI * 0.5;
    nsRoadCenter.position.set(-52, 0.03, 0);
    nsRoadCenter.receiveShadow = true;
    this.baseTerrainGroup.add(nsRoadCenter);

    // 道路の破線・横断歩道をチャンク別に分割登録
    this._registerRoadMarkingsPerChunk();
  }

  /**
   * 道路の白線破線・横断歩道をチャンクごとに分割して登録（遠距離FARチャンクでは非表示化）
   */
  _registerRoadMarkingsPerChunk() {
    const dashTransforms = [];
    for (let x = -168; x <= 168; x += 10) {
      if (Math.abs(x - (-112)) < 10 || Math.abs(x - (-52)) < 10) continue;
      dashTransforms.push({ x, y: 0.05, z: -13.2, rotY: 0, w: 4.5, d: 0.36 });
      dashTransforms.push({ x, y: 0.05, z: -6.8, rotY: 0, w: 4.5, d: 0.36 });
    }
    for (let x = -168; x <= 38; x += 10) {
      if (Math.abs(x - (-112)) < 14 || Math.abs(x - (-52)) < 10) continue;
      dashTransforms.push({ x, y: 0.05, z: 74.5, rotY: 0, w: 4.5, d: 0.36 });
      dashTransforms.push({ x, y: 0.05, z: 81.5, rotY: 0, w: 4.5, d: 0.36 });
    }
    for (let z = -148; z <= 160; z += 10) {
      if (Math.abs(z - (-10)) < 10 || Math.abs(z - 78) < 14) continue;
      dashTransforms.push({ x: -115.5, y: 0.05, z, rotY: Math.PI * 0.5, w: 4.5, d: 0.36 });
      dashTransforms.push({ x: -108.5, y: 0.05, z, rotY: Math.PI * 0.5, w: 4.5, d: 0.36 });
      dashTransforms.push({ x: -55.2, y: 0.05, z, rotY: Math.PI * 0.5, w: 4.5, d: 0.36 });
      dashTransforms.push({ x: -48.8, y: 0.05, z, rotY: Math.PI * 0.5, w: 4.5, d: 0.36 });
    }

    const crosswalkCenters = [
      { x: -52, z: -18, horizontal: false },
      { x: -52, z: -2, horizontal: false },
      { x: -60, z: -10, horizontal: true },
      { x: -44, z: -10, horizontal: true },
      { x: 55, z: -10, horizontal: true },
      { x: 96, z: -10, horizontal: true },
      { x: -112, z: -78, horizontal: false },
      { x: -52, z: 78, horizontal: false }
    ];
    for (const cw of crosswalkCenters) {
      for (let s = -5; s <= 5; s += 1.25) {
        dashTransforms.push({
          x: cw.horizontal ? cw.x : cw.x + s,
          y: 0.055,
          z: cw.horizontal ? cw.z + s : cw.z,
          rotY: cw.horizontal ? 0 : Math.PI * 0.5,
          w: 3.2,
          d: 0.55
        });
      }
    }

    // チャンクごとにバケット分けして InstancedMesh として遅延生成
    const byChunk = new Map();
    for (const item of dashTransforms) {
      const ch = this.getChunkAt(item.x, item.z);
      if (!ch) continue;
      if (!byChunk.has(ch.key)) byChunk.set(ch.key, []);
      byChunk.get(ch.key).push(item);
    }

    const markGeo = new THREE.PlaneGeometry(1, 1);
    markGeo.rotateX(-Math.PI * 0.5);

    for (const [key, list] of byChunk.entries()) {
      const chunk = this.chunkMap.get(key);
      chunk.midRecipes.push(() => {
        const inst = new THREE.InstancedMesh(markGeo, this.shared.whiteLineMat, list.length);
        const dummy = new THREE.Object3D();
        list.forEach((t, idx) => {
          dummy.position.set(t.x, t.y, t.z);
          dummy.rotation.set(0, t.rotY, 0);
          dummy.scale.set(t.w, 1, t.d);
          dummy.updateMatrix();
          inst.setMatrixAt(idx, dummy.matrix);
        });
        inst.instanceMatrix.needsUpdate = true;
        chunk.midLodGroup.add(inst);
      });
    }
  }

  /**
   * 2. 常時表示の遠景ランドマーク＆東京スカイライン低LODプロキシ構築
   * チャンクが FAR または MID の間はこの軽量低LODモデルを表示して東京の見渡し感を維持し、
   * プレイヤーが近づいて該当チャンクが NEAR になるとフルディテール版とシームレスに差し替える。
   */
  _buildPermanentSkylineAndLandmarkLowLOD() {
    // (A) 東京スカイツリー遠景低LODプロキシ (x=142, z=-88)
    const skytreeLow = new THREE.Group();
    skytreeLow.position.set(142, 0, -88);
    const skyBase = new THREE.Mesh(
      new THREE.BoxGeometry(32, 11, 20),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.6 })
    );
    skyBase.position.y = 5.5;
    skytreeLow.add(skyBase);
    const skyShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(1.8, 7.5, 84, 6),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4, metalness: 0.4 })
    );
    skyShaft.position.y = 42;
    skytreeLow.add(skyShaft);
    const skyDeck = new THREE.Mesh(
      new THREE.CylinderGeometry(5.4, 4.5, 5, 8),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    skyDeck.position.y = 58;
    skytreeLow.add(skyDeck);
    const skySpire = new THREE.Mesh(
      new THREE.CylinderGeometry(0.3, 1.6, 30, 6),
      new THREE.MeshBasicMaterial({ color: 0xf1f5f9 })
    );
    skySpire.position.y = 99;
    skytreeLow.add(skySpire);
    this._registerSkylineProxyAt(142, -88, skytreeLow);

    // (B) 東京タワー遠景低LODプロキシ (x=10, z=50)
    const towerLow = new THREE.Group();
    towerLow.position.set(10, 0, 50);
    const ftBox = new THREE.Mesh(
      new THREE.BoxGeometry(15, 4.5, 15),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 })
    );
    ftBox.position.y = 2.25;
    towerLow.add(ftBox);
    const towerCone = new THREE.Mesh(
      new THREE.CylinderGeometry(0.8, 6.2, 68, 6),
      new THREE.MeshStandardMaterial({ color: 0xff3b00, emissive: 0x220500, roughness: 0.45 })
    );
    towerCone.position.y = 36;
    towerLow.add(towerCone);
    const towerBand = new THREE.Mesh(
      new THREE.BoxGeometry(10.5, 4.2, 10.5),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    towerBand.position.y = 31;
    towerLow.add(towerBand);
    const towerSpire = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.5, 14, 6),
      new THREE.MeshBasicMaterial({ color: 0xf8fafc })
    );
    towerSpire.position.y = 77;
    towerLow.add(towerSpire);
    this._registerSkylineProxyAt(10, 50, towerLow);

    // (C) 新宿都庁＆西新宿スカイライン遠景低LODプロキシ (x=-128, z=-86 他)
    const tochoLow = new THREE.Group();
    tochoLow.position.set(-128, 0, -86);
    const tochoMatLow = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.55 });
    const tBase = new THREE.Mesh(new THREE.BoxGeometry(27, 44, 15), tochoMatLow);
    tBase.position.y = 22;
    tochoLow.add(tBase);
    for (const tx of [-9, 9]) {
      const twin = new THREE.Mesh(new THREE.BoxGeometry(9, 32, 13), tochoMatLow);
      twin.position.set(tx, 60, 0);
      tochoLow.add(twin);
    }
    this._registerSkylineProxyAt(-128, -86, tochoLow);

    const shinjukuSkylineDefs = [
      { x: -86, z: -64, w: 15, h: 62, d: 15, color: 0x7dd3fc },
      { x: -156, z: -48, w: 19, h: 66, d: 17, color: 0x64748b },
      { x: -154, z: -126, w: 21, h: 58, d: 19, color: 0x64748b },
      { x: -92, z: -128, w: 19, h: 54, d: 17, color: 0x64748b },
      { x: -74, z: -28, w: 17, h: 48, d: 15, color: 0x64748b }
    ];
    for (const b of shinjukuSkylineDefs) {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(b.w, b.h, b.d),
        new THREE.MeshStandardMaterial({ color: b.color, roughness: 0.5 })
      );
      m.position.set(b.x, b.h * 0.5, b.z);
      this._registerSkylineProxyAt(b.x, b.z, m);
    }

    // (D) レインボーブリッジ遠景低LODプロキシ (x=74, z=100)
    const bridgeLow = new THREE.Group();
    bridgeLow.position.set(74, 0, 100);
    bridgeLow.rotation.y = Math.atan2(64, 48);
    const lowDeck = new THREE.Mesh(
      new THREE.BoxGeometry(13, 0.8, 80),
      new THREE.MeshStandardMaterial({ color: 0x64748b })
    );
    lowDeck.position.y = 2.0;
    bridgeLow.add(lowDeck);
    const whiteLowMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9 });
    for (const tz of [-18, 18]) {
      for (const tx of [-6.5, 6.5]) {
        const pylon = new THREE.Mesh(new THREE.BoxGeometry(1.8, 33, 1.8), whiteLowMat);
        pylon.position.set(tx, 16.5, tz);
        bridgeLow.add(pylon);
      }
      const topBar = new THREE.Mesh(
        new THREE.BoxGeometry(15, 1.4, 1.6),
        new THREE.MeshBasicMaterial({ color: 0x34d399 })
      );
      topBar.position.set(0, 31.5, tz);
      bridgeLow.add(topBar);
    }
    this._registerSkylineProxyAt(74, 100, bridgeLow);

    // (E) お台場フジテレビ風球体ビル＆大観覧車 遠景低LODプロキシ (x=145, z=148)
    const odaibaLow = new THREE.Group();
    odaibaLow.position.set(145, 0.35, 148);
    const odMat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.4 });
    for (const tx of [-12, 12]) {
      const tw = new THREE.Mesh(new THREE.BoxGeometry(11, 35, 12), odMat);
      tw.position.set(tx, 17.5, 0);
      odaibaLow.add(tw);
    }
    const odBar = new THREE.Mesh(new THREE.BoxGeometry(35, 3, 5), odMat);
    odBar.position.set(0, 21, 0);
    odaibaLow.add(odBar);
    const odSphere = new THREE.Mesh(
      new THREE.SphereGeometry(5.6, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.7, roughness: 0.2 })
    );
    odSphere.position.set(0, 25.5, 1.5);
    odaibaLow.add(odSphere);
    this._registerSkylineProxyAt(145, 148, odaibaLow);

    const wheelLow = new THREE.Mesh(
      new THREE.TorusGeometry(13, 0.6, 6, 16),
      new THREE.MeshBasicMaterial({ color: 0xf43f5e })
    );
    wheelLow.position.set(172, 16.35, 132);
    this._registerSkylineProxyAt(172, 132, wheelLow);

    // (F) 渋谷109＆渋谷駅ビル遠景低LODプロキシ
    const shibuya109Low = new THREE.Mesh(
      new THREE.CylinderGeometry(7.2, 7.2, 38, 10),
      new THREE.MeshStandardMaterial({ color: 0xd4d4d8, roughness: 0.4 })
    );
    shibuya109Low.position.set(-140, 19, 58);
    this._registerSkylineProxyAt(-144, 54, shibuya109Low);

    const shibuyaStaLow = new THREE.Mesh(
      new THREE.BoxGeometry(66, 33, 20),
      new THREE.MeshStandardMaterial({ color: 0x60a5fa, roughness: 0.45 })
    );
    shibuyaStaLow.position.set(-112, 16.5, 126);
    this._registerSkylineProxyAt(-112, 126, shibuyaStaLow);

    const qfrontLow = new THREE.Mesh(
      new THREE.BoxGeometry(21, 31, 19),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.45 })
    );
    qfrontLow.position.set(-78, 15.5, 50);
    this._registerSkylineProxyAt(-78, 50, qfrontLow);
  }

  _registerSkylineProxyAt(x, z, obj3D) {
    this.skylineGroup.add(obj3D);
    const chunk = this.getChunkAt(x, z);
    if (chunk) {
      chunk.skylineProxies.push(obj3D);
    }
    this._skylineProxiesMeta.push({ x, z, obj: obj3D });
  }

  _registerMidLodBuilding(chunk, obj3D, x, z) {
    chunk.midLodGroup.add(obj3D);
    this._midLodBuildingsMeta.push({ x, z, obj: obj3D });
  }

  /**
   * ゾーン1: 上野公園（4樹種の実写樹皮＆多面葉カード大樹・不忍池・弁天堂・実写草カード＆ミクロディテール）をチャンクごとに登録
   */
  _registerZone1_UenoParkGrass() {
    // 上野公園の樹木配置（場所に合わせて4樹種：ケヤキ・イチョウ黄葉・ソメイヨシノ・クスノキを使い分け）
    const uenoTreeCoords = [
      // カマキリ初期スポーン(x:10, z:-96)周辺：歩行開始直後に間近で写真樹皮と多面葉カードが確認できる配置
      { x: 10, z: -108, s: 1.32, species: 'zelkova' },
      { x: 2, z: -85, s: 1.28, species: 'sakura' },
      { x: 20, z: -88, s: 1.36, species: 'ginkgo' },
      { x: -2, z: -98, s: 1.26, species: 'camphor' },
      { x: 22, z: -105, s: 1.38, species: 'ginkgo' },

      // カブトムシ初期スポーン(x:-28, z:-86)周辺：ケヤキ大樹とクスノキの雑木林（腐葉土エリア）
      { x: -32, z: -88, s: 1.44, species: 'zelkova' },
      { x: -22, z: -76, s: 1.30, species: 'camphor' },
      { x: -38, z: -102, s: 1.36, species: 'zelkova' },
      { x: -42, z: -125, s: 1.45, species: 'camphor' },
      { x: -18, z: -122, s: 1.35, species: 'zelkova' },
      { x: -44, z: -64, s: 1.34, species: 'zelkova' },

      // 中央園路・クモ(x:-4, z:-68)＆アリ(x:-18, z:-46)周辺：ソメイヨシノの桜並木とケヤキ
      { x: 6, z: -124, s: 1.32, species: 'sakura' },
      { x: -12, z: -62, s: 1.28, species: 'sakura' },
      { x: 8, z: -66, s: 1.32, species: 'zelkova' },
      { x: -26, z: -52, s: 1.25, species: 'camphor' },
      { x: -12, z: -32, s: 1.24, species: 'sakura' },

      // 東側イチョウ並木エリア（黄金色の黄葉＆落ち葉じゅうたんエリア）
      { x: 28, z: -122, s: 1.38, species: 'ginkgo' },
      { x: 42, z: -115, s: 1.42, species: 'ginkgo' },
      { x: 36, z: -86, s: 1.36, species: 'ginkgo' },
      { x: 46, z: -72, s: 1.32, species: 'ginkgo' },

      // 不忍池・弁天堂・トンボ初期スポーン(x:22, z:-36)周辺：池畔のサクラとクスノキ
      { x: 12, z: -46, s: 1.26, species: 'sakura' },
      { x: 38, z: -42, s: 1.28, species: 'sakura' },
      { x: 28, z: -24, s: 1.22, species: 'camphor' }
    ];

    // チャンク別・樹種別 InstancedMesh として NEAR(LOD0) / MID(LOD1) レシピを一括登録
    this._registerInstancedTreesByChunk(uenoTreeCoords);

    // 遠距離(FAR)チャンク時にも上野公園の緑の樹林シルエットが見えるよう skylineGroup に軽量シルエットを登録
    for (const tc of uenoTreeCoords.filter((_, idx) => idx % 3 === 0)) {
      const asset = this.treeAssets[tc.species] || this.treeAssets.zelkova;
      const proxyCrown = new THREE.Mesh(asset.midCrownGeo, asset.crownMat);
      proxyCrown.position.set(tc.x, 0, tc.z);
      proxyCrown.scale.setScalar(tc.s);
      this._registerSkylineProxyAt(tc.x, tc.z, proxyCrown);
    }

    // 不忍池＆弁天堂 (x=24, z=-38)
    this._addChunkRecipeAt(
      24,
      -38,
      () => {
        const chunk = this.getChunkAt(24, -38);
        const pondWaterTex = this.textures.createWaterTexture(4, 4, 0.65);
        const pondGeo = new THREE.CircleGeometry(15, 28);
        pondGeo.rotateX(-Math.PI * 0.5);
        const pondMat = new THREE.MeshStandardMaterial({
          map: pondWaterTex,
          color: 0x2b9eb3,
          roughness: 0.16,
          metalness: 0.48
        });
        const pond = new THREE.Mesh(pondGeo, pondMat);
        pond.position.set(24, 0.04, -38);
        chunk.nearGroup.add(pond);

        const bentenGroup = new THREE.Group();
        bentenGroup.position.set(24, 0, -38);
        const island = new THREE.Mesh(
          new THREE.CylinderGeometry(3.8, 4.4, 0.6, 12),
          new THREE.MeshStandardMaterial({
            map: this.textures.getCC0Texture('pavement', 2, 2),
            color: 0x8b929a,
            roughness: 0.85
          })
        );
        island.position.y = 0.25;
        bentenGroup.add(island);
        const hallBody = new THREE.Mesh(
          new THREE.CylinderGeometry(2.2, 2.2, 3.2, 8),
          new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.5 })
        );
        hallBody.position.y = 2.0;
        bentenGroup.add(hallBody);
        const hallRoof = new THREE.Mesh(
          new THREE.ConeGeometry(3.4, 2.2, 8),
          new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.4, metalness: 0.3 })
        );
        hallRoof.position.y = 4.6;
        bentenGroup.add(hallRoof);
        chunk.nearGroup.add(bentenGroup);
        this.registerDestructibleBuilding(bentenGroup, 24, -38, 8.8, 8.8, 6.2, '上野不忍池・弁天堂', 110, {
          gpReward: 1400
        });
      },
      () => {
        const chunk = this.getChunkAt(24, -38);
        const lowPond = new THREE.Mesh(
          new THREE.CircleGeometry(14.8, 12),
          new THREE.MeshBasicMaterial({ color: 0x1d7a8c })
        );
        lowPond.rotation.x = -Math.PI * 0.5;
        lowPond.position.set(24, 0.04, -38);
        chunk.midLodGroup.add(lowPond);
        const lowBenten = new THREE.Mesh(
          new THREE.CylinderGeometry(2.5, 3.0, 5.2, 6),
          new THREE.MeshStandardMaterial({ color: 0xb91c1c })
        );
        lowBenten.position.set(24, 2.6, -38);
        this._registerMidLodBuilding(chunk, lowBenten, 24, -38);
      }
    );
    this.totalDestructibleRecipes += 1;

    // 上野公園のミクロディテール（v4: 透過写真草カード束＋3D草ブレード＋水滴＋食べかす）を各該当チャンクの microGroup に統合登録
    for (let cx = -42; cx <= 48; cx += 18) {
      for (let cz = -142; cz <= -24; cz += 18) {
        const clusterX = cx;
        const clusterZ = cz;
        this._addChunkRecipeAt(clusterX, clusterZ, () => {
          const chunk = this.getChunkAt(clusterX, clusterZ);
          const cluster = new THREE.Group();
          cluster.position.set(clusterX, 0, clusterZ);
          const dummy = new THREE.Object3D();

          // v4: 実写透過草カード束（grass_card.png を貼った交差カード）を散らす
          const grassCardInst = new THREE.InstancedMesh(
            this.shared.grassCardTuftGeo,
            this.shared.grassCardMat,
            14
          );
          for (let i = 0; i < 14; i++) {
            const ox = Math.sin(i * 19.31 + clusterX * 0.7) * 8.2;
            const oz = Math.cos(i * 43.17 + clusterZ * 0.7) * 8.2;
            const wx = clusterX + ox;
            const wz = clusterZ + oz;
            // 不忍池の水面内は除外
            if (Math.hypot(wx - 24, wz - (-38)) < 14.5) {
              dummy.scale.setScalar(0);
            } else {
              const s = 0.75 + (i % 4) * 0.28;
              dummy.position.set(ox, 0, oz);
              dummy.rotation.set(0, i * 1.15, 0);
              dummy.scale.set(s, s * (0.85 + (i % 3) * 0.2), s);
            }
            dummy.updateMatrix();
            grassCardInst.setMatrixAt(i, dummy.matrix);
          }
          grassCardInst.instanceMatrix.needsUpdate = true;
          cluster.add(grassCardInst);

          const bladeInst = new THREE.InstancedMesh(this.shared.bladeGeo, this.shared.bladeMat1, 16);
          for (let i = 0; i < 16; i++) {
            const ox = Math.sin(i * 12.9898 + clusterX) * 8;
            const oz = Math.cos(i * 78.233 + clusterZ) * 8;
            const hScale = 0.65 + (i % 5) * 0.25;
            dummy.position.set(ox, 0, oz);
            dummy.rotation.set(0, i * 1.1, ((i % 3) - 1) * 0.22);
            dummy.scale.set(1, hScale, 1);
            dummy.updateMatrix();
            bladeInst.setMatrixAt(i, dummy.matrix);
          }
          bladeInst.instanceMatrix.needsUpdate = true;
          cluster.add(bladeInst);

          const dropInst = new THREE.InstancedMesh(this.shared.dropletGeo, this.shared.dropletMat, 3);
          for (let d = 0; d < 3; d++) {
            dummy.position.set((d - 1) * 4.5, 0.22, ((d * 3.7) % 7) - 3);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(1.1, 0.72, 1.1);
            dummy.updateMatrix();
            dropInst.setMatrixAt(d, dummy.matrix);
          }
          dropInst.instanceMatrix.needsUpdate = true;
          cluster.add(dropInst);

          const crumbInst = new THREE.InstancedMesh(this.shared.crumbGeo, this.shared.crumbMatCookie, 5);
          for (let c = 0; c < 5; c++) {
            const s = 0.6 + (c % 3) * 0.35;
            dummy.position.set(((c * 5.3) % 12) - 6, 0.15, ((c * 7.1) % 12) - 6);
            dummy.rotation.set(c, c * 2, 0);
            dummy.scale.set(s, s * 0.7, s * 1.1);
            dummy.updateMatrix();
            crumbInst.setMatrixAt(c, dummy.matrix);
          }
          crumbInst.instanceMatrix.needsUpdate = true;
          cluster.add(crumbInst);

          chunk.microGroup.add(cluster);
        });
      }
    }
  }

  /**
   * ゾーン2: 排水溝パイプ内部 (x=22, z=-7)
   */
  _registerZone2_DrainagePipe() {
    this._addChunkRecipeAt(
      22,
      -7,
      () => {
        const chunk = this.getChunkAt(22, -7);
        const pipeGroup = new THREE.Group();
        pipeGroup.position.set(22, 0, -7);

        const concreteTex = this.textures.getCC0Texture('concrete', 4, 6);
        const pipeGeo = new THREE.CylinderGeometry(4.6, 4.6, 34, 20, 1, true, 0, Math.PI * 1.15);
        pipeGeo.rotateX(Math.PI * 0.5);
        pipeGeo.rotateZ(-Math.PI * 0.425);
        const pipeMat = new THREE.MeshStandardMaterial({
          map: concreteTex,
          color: 0x82888e,
          roughness: 0.85,
          side: THREE.DoubleSide
        });
        const pipeArch = new THREE.Mesh(pipeGeo, pipeMat);
        pipeArch.position.y = 0.2;
        pipeArch.castShadow = true;
        pipeArch.receiveShadow = true;
        pipeGroup.add(pipeArch);
        this.cutawayRoofs.push({
          mesh: pipeArch,
          bounds: { minX: 14, maxX: 30, minZ: -24, maxZ: 10, maxY: 4.8 }
        });

        const floorMesh = new THREE.Mesh(
          new THREE.BoxGeometry(8.2, 0.3, 34),
          new THREE.MeshStandardMaterial({ map: concreteTex, color: 0x5c646c, roughness: 0.9 })
        );
        floorMesh.position.y = -0.05;
        pipeGroup.add(floorMesh);

        const streamTex = this.textures.createWaterTexture(1, 6);
        const streamMesh = new THREE.Mesh(
          new THREE.PlaneGeometry(2.8, 34),
          new THREE.MeshStandardMaterial({
            map: streamTex,
            color: 0x38bdf8,
            roughness: 0.15,
            metalness: 0.5,
            transparent: true,
            opacity: 0.85
          })
        );
        streamMesh.rotation.x = -Math.PI * 0.5;
        streamMesh.position.y = 0.12;
        pipeGroup.add(streamMesh);

        const mossMat = new THREE.MeshStandardMaterial({ color: 0x2e5c1e, roughness: 0.9 });
        for (let z = -14; z <= 14; z += 7) {
          const moss = new THREE.Mesh(new THREE.SphereGeometry(0.65, 8, 6), mossMat);
          moss.scale.set(1.2, 0.3, 1.5);
          moss.position.set(z % 14 === 0 ? 2.4 : -2.4, 0.15, z);
          pipeGroup.add(moss);
        }

        const rimGeo = new THREE.TorusGeometry(4.6, 0.35, 10, 24, Math.PI);
        const rimMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.7 });
        for (const rz of [-17, 17]) {
          const rim = new THREE.Mesh(rimGeo, rimMat);
          rim.position.set(0, 0.2, rz);
          pipeGroup.add(rim);
        }

        chunk.nearGroup.add(pipeGroup);
      },
      () => {
        // 中距離(MID)用：簡易かまぼこ型パイプ外形のみ
        const chunk = this.getChunkAt(22, -7);
        const lowPipe = new THREE.Mesh(
          new THREE.BoxGeometry(8.8, 4.4, 34),
          new THREE.MeshStandardMaterial({ color: 0x7c848c, roughness: 0.85 })
        );
        lowPipe.position.set(22, 2.2, -7);
        chunk.midLodGroup.add(lowPipe);
      }
    );
  }

  /**
   * ゾーン3: 地中トンネル（上野公園地下アリの巣 x=-18, z=-82 & 入口マウンド x=-18, z=-48）
   */
  _registerZone3_UndergroundTunnel() {
    this._addChunkRecipeAt(
      -18,
      -82,
      () => {
        const chunk = this.getChunkAt(-18, -82);
        const tunnelGroup = new THREE.Group();

        const soilTex = this.textures.getCC0Texture('soil', 10, 10);
        const barkTex = this.textures.getCC0Texture('bark', 1, 3);
        const soilFloorMat = new THREE.MeshStandardMaterial({ map: soilTex, color: 0x6e482b, roughness: 0.95 });
        const soilWallMat = new THREE.MeshStandardMaterial({
          map: soilTex,
          color: 0x7a5132,
          roughness: 0.92,
          side: THREE.DoubleSide
        });

        const chamberFloor = new THREE.Mesh(new THREE.BoxGeometry(58, 0.5, 56), soilFloorMat);
        chamberFloor.position.set(-18, -7.45, -82);
        chamberFloor.receiveShadow = true;
        tunnelGroup.add(chamberFloor);

        const wallNorth = new THREE.Mesh(new THREE.BoxGeometry(58, 7.2, 1.5), soilWallMat);
        wallNorth.position.set(-18, -3.6, -110);
        tunnelGroup.add(wallNorth);
        const wallSouth = new THREE.Mesh(new THREE.BoxGeometry(58, 7.2, 1.5), soilWallMat);
        wallSouth.position.set(-18, -3.6, -54);
        tunnelGroup.add(wallSouth);
        const wallWest = new THREE.Mesh(new THREE.BoxGeometry(1.5, 7.2, 56), soilWallMat);
        wallWest.position.set(-47, -3.6, -82);
        tunnelGroup.add(wallWest);

        const rampLen = Math.hypot(20, 7.2);
        const rampMesh = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.4, rampLen), soilFloorMat);
        rampMesh.position.set(-18, -3.6, -58);
        rampMesh.rotation.x = Math.atan2(7.2, 20);
        tunnelGroup.add(rampMesh);

        const moundGeo = new THREE.TorusGeometry(5.2, 1.2, 10, 20);
        moundGeo.rotateX(Math.PI * 0.5);
        const mound = new THREE.Mesh(moundGeo, soilWallMat);
        mound.position.set(-18, 0.3, -48);
        tunnelGroup.add(mound);

        const ceilingMat = new THREE.MeshStandardMaterial({
          map: soilTex,
          color: 0x54361e,
          roughness: 0.9,
          transparent: true,
          opacity: 0.95,
          side: THREE.DoubleSide
        });
        const ceilingMesh = new THREE.Mesh(new THREE.PlaneGeometry(58, 56), ceilingMat);
        ceilingMesh.rotation.x = Math.PI * 0.5;
        ceilingMesh.position.set(-18, -0.3, -82);
        tunnelGroup.add(ceilingMesh);
        this.cutawayRoofs.push({
          mesh: ceilingMesh,
          bounds: { minX: -48, maxX: 12, minZ: -112, maxZ: -46, maxY: -0.8 }
        });

        const rootMat = new THREE.MeshStandardMaterial({ map: barkTex, color: 0x8a5a34, roughness: 0.85 });
        const glowCapMat = new THREE.MeshStandardMaterial({
          color: 0x00ffcc,
          emissive: 0x00aa88,
          emissiveIntensity: 0.9,
          roughness: 0.3
        });
        const stemMat = new THREE.MeshStandardMaterial({ color: 0xddffee, roughness: 0.6 });

        const rootPositions = [
          [-32, -92], [-8, -96], [-36, -72], [-4, -76], [-22, -68], [-38, -88]
        ];
        for (const [rx, rz] of rootPositions) {
          const rootPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.7, 7.2, 8), rootMat);
          rootPillar.position.set(rx, -3.6, rz);
          rootPillar.rotation.z = 0.08;
          tunnelGroup.add(rootPillar);

          const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.22, 1.1, 8), stemMat);
          stem.position.set(rx + 1.2, -6.65, rz + 0.8);
          tunnelGroup.add(stem);
          const cap = new THREE.Mesh(new THREE.ConeGeometry(0.65, 0.55, 10), glowCapMat);
          cap.position.set(rx + 1.2, -6.0, rz + 0.8);
          tunnelGroup.add(cap);
        }

        const tunnelLight = new THREE.PointLight(0x66ffdd, 1.8, 55);
        tunnelLight.position.set(-18, -2.5, -82);
        tunnelGroup.add(tunnelLight);

        chunk.nearGroup.add(tunnelGroup);
      },
      () => {
        // 中距離(MID)用：地表の蟻塚リングのみ表示
        const chunk = this.getChunkAt(-18, -82);
        const moundGeo = new THREE.TorusGeometry(5.2, 1.2, 6, 12);
        moundGeo.rotateX(Math.PI * 0.5);
        const mound = new THREE.Mesh(
          moundGeo,
          new THREE.MeshStandardMaterial({ color: 0x7a5132, roughness: 0.9 })
        );
        mound.position.set(-18, 0.3, -48);
        chunk.midLodGroup.add(mound);
      }
    );
  }

  /**
   * ゾーン4: コンビニ店内（浅草通り INSECT MART x=109, z=-17）
   */
  _registerZone4_ConvenienceStore() {
    this._addChunkRecipeAt(
      109,
      -17,
      () => {
        const chunk = this.getChunkAt(109, -17);
        const storeGroup = new THREE.Group();
        storeGroup.position.set(109, 0, -17);

        const concreteTex = this.textures.getCC0Texture('concrete', 3, 2);
        const tileMat = new THREE.MeshStandardMaterial({ color: 0xf2f4f7, roughness: 0.32 });
        const floor = new THREE.Mesh(new THREE.BoxGeometry(44, 0.2, 40), tileMat);
        floor.position.y = 0.08;
        floor.receiveShadow = true;
        storeGroup.add(floor);

        const wallMat = new THREE.MeshStandardMaterial({ map: concreteTex, color: 0xf4f0e8, roughness: 0.65 });
        const glassMat = new THREE.MeshStandardMaterial({
          color: 0xaaddff,
          transparent: true,
          opacity: 0.32,
          roughness: 0.1,
          side: THREE.DoubleSide
        });

        const backWall = new THREE.Mesh(new THREE.BoxGeometry(44, 11, 0.8), wallMat);
        backWall.position.set(0, 5.5, -20);
        backWall.castShadow = true;
        storeGroup.add(backWall);

        const eastWall = new THREE.Mesh(new THREE.BoxGeometry(0.8, 11, 40), wallMat);
        eastWall.position.set(22, 5.5, 0);
        eastWall.castShadow = true;
        storeGroup.add(eastWall);

        for (const sx of [-15, 15]) {
          const glassPane = new THREE.Mesh(new THREE.BoxGeometry(14, 9, 0.3), glassMat);
          glassPane.position.set(sx, 4.5, 20);
          storeGroup.add(glassPane);
        }

        const signGroup = new THREE.Group();
        signGroup.position.set(0, 10.2, 0);
        const colors = [0xff6600, 0x009944, 0xe60012];
        for (let i = 0; i < 3; i++) {
          const band = new THREE.Mesh(
            new THREE.BoxGeometry(44.8, 0.65, 40.8),
            new THREE.MeshStandardMaterial({ color: colors[i], roughness: 0.4 })
          );
          band.position.y = (1 - i) * 0.68;
          signGroup.add(band);
        }
        storeGroup.add(signGroup);

        const martSignTex = this.textures.createSignboardTexture(
          'INSECT MART 24H',
          '東京浅草通り店・ATM・酒・たばこ',
          '#ffffff',
          '#007a33',
          '#ff6600'
        );
        const martSign = new THREE.Mesh(
          new THREE.PlaneGeometry(18, 4.2),
          new THREE.MeshBasicMaterial({ map: martSignTex })
        );
        martSign.position.set(0, 12.6, 20.5);
        storeGroup.add(martSign);

        const roofMat = new THREE.MeshStandardMaterial({
          color: 0xd0d5dd,
          roughness: 0.6,
          transparent: true,
          opacity: 0.96,
          side: THREE.DoubleSide
        });
        const roof = new THREE.Mesh(new THREE.BoxGeometry(44.6, 0.5, 40.6), roofMat);
        roof.position.y = 11.2;
        storeGroup.add(roof);
        this.cutawayRoofs.push({
          mesh: roof,
          bounds: { minX: 86, maxX: 132, minZ: -38, maxZ: 4, maxY: 11.0 }
        });

        const shelfMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
        const itemColors = [0xff3355, 0x33aaee, 0xffcc00, 0x55cc44, 0xff8822];
        for (const sx of [-10, 0, 10]) {
          const gondola = new THREE.Group();
          gondola.position.set(sx, 0, -2);
          const body = new THREE.Mesh(new THREE.BoxGeometry(2.6, 4.8, 16), shelfMat);
          body.position.y = 2.4;
          body.castShadow = true;
          gondola.add(body);

          for (let row = 0; row < 3; row++) {
            for (let z = -6; z <= 6; z += 3) {
              const itemMat = new THREE.MeshStandardMaterial({
                color: itemColors[(row + Math.abs(z)) % itemColors.length],
                roughness: 0.35
              });
              const item = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.75, 1.4), itemMat);
              item.position.set(0, 1.2 + row * 1.35, z);
              gondola.add(item);
            }
          }
          storeGroup.add(gondola);
        }

        const counter = new THREE.Mesh(
          new THREE.BoxGeometry(10, 2.8, 3.2),
          new THREE.MeshStandardMaterial({ color: 0x3c4048, roughness: 0.5 })
        );
        counter.position.set(-14, 1.4, 12);
        counter.castShadow = true;
        storeGroup.add(counter);

        const storeLight = new THREE.PointLight(0xffffff, 1.4, 55);
        storeLight.position.set(0, 9.5, 0);
        storeGroup.add(storeLight);

        // 店内ミクロ食べかす
        const riceMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
        const chipMat = new THREE.MeshStandardMaterial({ color: 0xf4b41a, roughness: 0.7 });
        const storeMicro = new THREE.Group();
        storeMicro.position.set(109, 0.18, -17);
        for (let i = 0; i < 24; i++) {
          const m = new THREE.Mesh(this.shared.crumbGeo, i % 2 === 0 ? riceMat : chipMat);
          m.position.set(((i * 7.3) % 34) - 17, 0.1, ((i * 5.9) % 30) - 15);
          storeMicro.add(m);
        }
        chunk.microGroup.add(storeMicro);
        chunk.nearGroup.add(storeGroup);
        this.registerDestructibleBuilding(storeGroup, 109, -17, 44, 40, 12.0, '浅草通りコンビニ INSECT MART', 200, {
          gpReward: 1800
        });
      },
      () => {
        // 中距離(MID)用：商品棚やライトを省いた軽量コンビニ外観ボックス
        const chunk = this.getChunkAt(109, -17);
        const lowStore = new THREE.Group();
        lowStore.position.set(109, 0, -17);
        const box = new THREE.Mesh(
          new THREE.BoxGeometry(44, 11, 40),
          new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.75 })
        );
        box.position.y = 5.5;
        lowStore.add(box);
        const stripe = new THREE.Mesh(
          new THREE.BoxGeometry(44.6, 1.8, 40.6),
          new THREE.MeshBasicMaterial({ color: 0x009944 })
        );
        stripe.position.y = 10.2;
        lowStore.add(stripe);
        this._registerMidLodBuilding(chunk, lowStore, 109, -17);
      }
    );
    this.totalDestructibleRecipes += 1;
  }

  /**
   * ゾーン5: 東京タワー (x=10, z=50)、レインボーブリッジ (x=74, z=100)、お台場 (x=145, z=148)
   * および隅田川の橋（吾妻橋・清洲橋・水上バス）を各チャンクに登録
   */
  _registerZone5_MinatoTowerAndOdaibaBay() {
    // 5A. 東京タワー フルディテール (x=10, z=50)
    this._addChunkRecipeAt(10, 50, () => {
      const chunk = this.getChunkAt(10, 50);
      const towerGroup = new THREE.Group();
      towerGroup.position.set(10, 0, 50);

      const orangeMat = new THREE.MeshStandardMaterial({
        color: 0xff3b00,
        emissive: 0x330800,
        roughness: 0.35,
        metalness: 0.55
      });
      const whiteMat = new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        roughness: 0.35,
        metalness: 0.5
      });
      const deckWindowMat = new THREE.MeshStandardMaterial({
        map: this.textures.getBuildingFacadeTexture('odaiba_tech', 3, 1),
        emissive: 0xffd166,
        emissiveIntensity: 0.35
      });

      const footTown = new THREE.Mesh(
        new THREE.BoxGeometry(16, 4.5, 16),
        new THREE.MeshStandardMaterial({ map: this.textures.getBuildingFacadeTexture('odaiba_tech', 2, 1), roughness: 0.4 })
      );
      footTown.position.y = 2.25;
      footTown.castShadow = true;
      towerGroup.add(footTown);

      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.55, 32, 8), orangeMat);
          leg.position.set(sx * 5.8, 15, sz * 5.8);
          leg.rotation.z = sx * 0.24;
          leg.rotation.x = -sz * 0.24;
          leg.castShadow = true;
          towerGroup.add(leg);
        }
      }

      const mainDeck = new THREE.Mesh(new THREE.BoxGeometry(11.5, 4.6, 11.5), deckWindowMat);
      mainDeck.position.y = 31;
      mainDeck.castShadow = true;
      towerGroup.add(mainDeck);

      const segHeights = [
        { y: 37, h: 7.5, rBottom: 3.6, rTop: 2.8, mat: whiteMat },
        { y: 44.5, h: 7.5, rBottom: 2.8, rTop: 2.1, mat: orangeMat },
        { y: 52, h: 7.5, rBottom: 2.1, rTop: 1.5, mat: whiteMat },
        { y: 59.5, h: 7.5, rBottom: 1.5, rTop: 1.0, mat: orangeMat },
        { y: 67, h: 7.0, rBottom: 1.0, rTop: 0.65, mat: whiteMat }
      ];
      for (const seg of segHeights) {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(seg.rTop, seg.rBottom, seg.h, 8), seg.mat);
        m.position.y = seg.y;
        m.castShadow = true;
        towerGroup.add(m);
      }

      const topDeck = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.8, 2.6, 12), deckWindowMat);
      topDeck.position.y = 53.5;
      towerGroup.add(topDeck);

      const spire1 = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.55, 8, 8), orangeMat);
      spire1.position.y = 74.5;
      towerGroup.add(spire1);
      const spire2 = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.28, 6, 8), whiteMat);
      spire2.position.y = 81.5;
      towerGroup.add(spire2);

      // 芝公園駐車場の駐車枠白線（地面装飾のためタワー本体から分離して配置）
      for (let z = 12; z <= 64; z += 13) {
        for (const px of [-26, 32]) {
          const line = new THREE.Mesh(new THREE.PlaneGeometry(12, 0.35), this.shared.whiteLineMat);
          line.rotation.x = -Math.PI * 0.5;
          line.position.set(px, 0.04, z);
          chunk.nearGroup.add(line);
        }
      }

      chunk.nearGroup.add(towerGroup);
      this.registerDestructibleBuilding(towerGroup, 10, 50, 18, 18, 84, '東京タワー', 780, {
        isLandmark: true,
        gpReward: 3200
      });
    });
    this.totalDestructibleRecipes += 1;

    // 5B. レインボーブリッジ フルディテール (x=74, z=100)
    this._addChunkRecipeAt(74, 100, () => {
      const chunk = this.getChunkAt(74, 100);
      const startX = 42;
      const startZ = 76;
      const endX = 106;
      const endZ = 124;
      const midX = (startX + endX) * 0.5;
      const midZ = (startZ + endZ) * 0.5;
      const dx = endX - startX;
      const dz = endZ - startZ;
      const spanLen = Math.hypot(dx, dz);
      const angle = Math.atan2(dx, dz);

      const bridgeGroup = new THREE.Group();
      bridgeGroup.position.set(midX, 0, midZ);
      bridgeGroup.rotation.y = angle;

      const roadTex = this.textures.getCC0Texture('asphalt', 2, 14);
      const deckMat = new THREE.MeshStandardMaterial({ map: roadTex, color: 0x5c6470, roughness: 0.8 });
      const whiteTowerMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.35, metalness: 0.5 });
      const greenLightMat = new THREE.MeshStandardMaterial({
        color: 0x34d399,
        emissive: 0x10b981,
        emissiveIntensity: 0.75
      });

      const segments = 7;
      const segLen = spanLen / segments;
      for (let i = 0; i < segments; i++) {
        const t0 = i / segments;
        const t1 = (i + 1) / segments;
        const tm = (t0 + t1) * 0.5;
        const y0 = Math.sin(t0 * Math.PI) * 2.8;
        const y1 = Math.sin(t1 * Math.PI) * 2.8;
        const ym = (y0 + y1) * 0.5;
        const pitch = Math.atan2(y1 - y0, segLen);

        const segMesh = new THREE.Mesh(new THREE.BoxGeometry(14, 0.55, segLen + 0.4), deckMat);
        segMesh.position.set(0, ym, (tm - 0.5) * spanLen);
        segMesh.rotation.x = -pitch;
        segMesh.receiveShadow = true;
        bridgeGroup.add(segMesh);
      }

      for (const tz of [-18, 18]) {
        const tower = new THREE.Group();
        tower.position.set(0, 0, tz);
        for (const tx of [-6.8, 6.8]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(1.8, 34, 1.8), whiteTowerMat);
          leg.position.set(tx, 17, 0);
          leg.castShadow = true;
          tower.add(leg);
        }
        for (const by of [11, 21, 31]) {
          const beam = new THREE.Mesh(new THREE.BoxGeometry(15.2, 1.5, 1.5), whiteTowerMat);
          beam.position.set(0, by, 0);
          tower.add(beam);
        }
        const glowBar = new THREE.Mesh(new THREE.BoxGeometry(15.4, 0.5, 1.7), greenLightMat);
        glowBar.position.set(0, 32.2, 0);
        tower.add(glowBar);
        bridgeGroup.add(tower);
      }

      for (const cx of [-6.8, 6.8]) {
        for (let z = -36; z <= 36; z += 4) {
          const normZ = Math.abs(z) <= 18 ? Math.abs(z) / 18 : (38 - Math.abs(z)) / 20;
          const cableY = 6 + Math.pow(normZ, 1.6) * 25;
          const hanger = new THREE.Mesh(
            new THREE.CylinderGeometry(0.08, 0.08, Math.max(1, cableY - 2.2), 6),
            whiteTowerMat
          );
          hanger.position.set(cx, 2.2 + (cableY - 2.2) * 0.5, z);
          bridgeGroup.add(hanger);

          const nodeBulb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 6, 6), greenLightMat);
          nodeBulb.position.set(cx, cableY, z);
          bridgeGroup.add(nodeBulb);
        }
      }

      chunk.nearGroup.add(bridgeGroup);
      this.registerDestructibleBuilding(bridgeGroup, midX, midZ, 68, 56, 34, 'レインボーブリッジ', 720, {
        isLandmark: true,
        climbable: false,
        gpReward: 3000
      });
    });
    this.totalDestructibleRecipes += 1;

    // 5C. お台場フジテレビ本社風ビル (x=145, z=148) ＆ 大観覧車 (x=172, z=132)
    this._addChunkRecipeAt(145, 148, () => {
      const chunk = this.getChunkAt(145, 148);
      const fujiGroup = new THREE.Group();
      fujiGroup.position.set(145, 0.35, 148);

      const techFacadeTex = this.textures.getBuildingFacadeTexture('odaiba_tech', 2, 3);
      const towerMat = new THREE.MeshStandardMaterial({
        map: techFacadeTex,
        color: 0xdbeafe,
        roughness: 0.3,
        metalness: 0.45
      });
      const frameMat = new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        roughness: 0.25,
        metalness: 0.7
      });
      const sphereMat = new THREE.MeshStandardMaterial({
        color: 0xf1f5f9,
        roughness: 0.12,
        metalness: 0.88
      });

      for (const tx of [-12, 12]) {
        const tower = new THREE.Mesh(new THREE.BoxGeometry(12, 36, 13), towerMat);
        tower.position.set(tx, 18, 0);
        tower.castShadow = true;
        tower.receiveShadow = true;
        fujiGroup.add(tower);
      }

      for (const cy of [12, 21, 31]) {
        const corridor = new THREE.Mesh(new THREE.BoxGeometry(36, 2.2, 5.5), frameMat);
        corridor.position.set(0, cy, 0);
        corridor.castShadow = true;
        fujiGroup.add(corridor);
      }

      const sphereObs = new THREE.Mesh(new THREE.SphereGeometry(5.8, 24, 20), sphereMat);
      sphereObs.position.set(0, 25.5, 1.5);
      sphereObs.castShadow = true;
      fujiGroup.add(sphereObs);

      const odaibaSignTex = this.textures.createSignboardTexture(
        'ODAIBA BAY TV',
        'お台場海浜公園・球体展望室',
        '#0284c7',
        '#ffffff',
        '#fde047'
      );
      const odaibaSign = new THREE.Mesh(
        new THREE.PlaneGeometry(16, 4.2),
        new THREE.MeshBasicMaterial({ map: odaibaSignTex })
      );
      odaibaSign.position.set(0, 38.5, -4);
      odaibaSign.rotation.y = Math.PI;
      fujiGroup.add(odaibaSign);

      chunk.nearGroup.add(fujiGroup);
      this.registerDestructibleBuilding(fujiGroup, 145, 148, 38, 16, 40, 'お台場球体展望ビル', 650, {
        isLandmark: true,
        gpReward: 2800
      });
    });
    this.totalDestructibleRecipes += 1;

    this._addChunkRecipeAt(172, 132, () => {
      const chunk = this.getChunkAt(172, 132);
      const wheelGroup = new THREE.Group();
      wheelGroup.position.set(172, 0.35, 132);
      const wheelRing = new THREE.Mesh(
        new THREE.TorusGeometry(13, 0.55, 10, 28),
        new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0x881337, roughness: 0.3 })
      );
      wheelRing.position.y = 16;
      wheelGroup.add(wheelRing);
      for (const sx of [-3.5, 3.5]) {
        const leg = new THREE.Mesh(
          new THREE.CylinderGeometry(0.45, 0.7, 17, 8),
          new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.6 })
        );
        leg.position.set(sx, 8.2, 0);
        leg.rotation.z = -sx * 0.18;
        wheelGroup.add(leg);
      }
      chunk.nearGroup.add(wheelGroup);
      this.registerDestructibleBuilding(wheelGroup, 172, 132, 26, 10, 30, 'お台場大観覧車', 520, {
        isLandmark: true,
        climbable: false,
        gpReward: 2400
      });
    });
    this.totalDestructibleRecipes += 1;

    // 5D. 隅田川の吾妻橋 (x=75, z=-86)、清洲橋 (x=75, z=16)、水上バス (x=75, z=-38)
    this._addChunkRecipeAt(
      75,
      -86,
      () => {
        const chunk = this.getChunkAt(75, -86);
        const azumaGroup = new THREE.Group();
        azumaGroup.position.set(75, 0, -86);
        const deck = new THREE.Mesh(new THREE.BoxGeometry(24, 0.45, 12), this.shared.asphaltMat);
        deck.position.y = 0.45;
        deck.receiveShadow = true;
        azumaGroup.add(deck);

        const redRailMat = new THREE.MeshStandardMaterial({ color: 0xc81e1e, roughness: 0.4, metalness: 0.3 });
        for (const rz of [-5.6, 5.6]) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(24, 1.3, 0.45), redRailMat);
          rail.position.set(0, 1.2, rz);
          azumaGroup.add(rail);

          const arch = new THREE.Mesh(new THREE.TorusGeometry(10, 0.35, 8, 24, Math.PI), redRailMat);
          arch.scale.set(1.1, 0.38, 1);
          arch.position.set(0, 0.6, rz);
          azumaGroup.add(arch);
        }
        chunk.nearGroup.add(azumaGroup);
      },
      () => {
        const chunk = this.getChunkAt(75, -86);
        const lowBridge = new THREE.Mesh(
          new THREE.BoxGeometry(24, 0.9, 12),
          new THREE.MeshStandardMaterial({ color: 0xc81e1e })
        );
        lowBridge.position.set(75, 0.6, -86);
        chunk.midLodGroup.add(lowBridge);
      }
    );

    this._addChunkRecipeAt(
      75,
      16,
      () => {
        const chunk = this.getChunkAt(75, 16);
        const kiyosuGroup = new THREE.Group();
        kiyosuGroup.position.set(75, 0, 16);
        const kDeck = new THREE.Mesh(new THREE.BoxGeometry(24, 0.45, 11), this.shared.asphaltMat);
        kDeck.position.y = 0.45;
        kiyosuGroup.add(kDeck);

        const blueSteelMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.35, metalness: 0.5 });
        for (const rz of [-5.2, 5.2]) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(24, 1.2, 0.4), blueSteelMat);
          rail.position.set(0, 1.15, rz);
          kiyosuGroup.add(rail);
        }
        chunk.nearGroup.add(kiyosuGroup);
      },
      () => {
        const chunk = this.getChunkAt(75, 16);
        const lowBridge = new THREE.Mesh(
          new THREE.BoxGeometry(24, 0.9, 11),
          new THREE.MeshStandardMaterial({ color: 0x1d4ed8 })
        );
        lowBridge.position.set(75, 0.6, 16);
        chunk.midLodGroup.add(lowBridge);
      }
    );

    this._addChunkRecipeAt(75, -38, () => {
      const chunk = this.getChunkAt(75, -38);
      const boatGroup = new THREE.Group();
      boatGroup.position.set(75, 0.15, -38);
      const hull = new THREE.Mesh(
        new THREE.CapsuleGeometry(1.8, 7.5, 8, 16),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.65, roughness: 0.2 })
      );
      hull.rotation.x = Math.PI * 0.5;
      hull.scale.set(1.2, 0.55, 1.0);
      boatGroup.add(hull);
      const canopy = new THREE.Mesh(
        new THREE.SphereGeometry(2.1, 14, 10),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.8, roughness: 0.1 })
      );
      canopy.scale.set(0.95, 0.45, 1.8);
      canopy.position.y = 0.65;
      boatGroup.add(canopy);
      chunk.nearGroup.add(boatGroup);
    });
  }

  /**
   * ゾーン6: 車の中（芝公園パーキングの開放ドアセダン x=-27, z=24）
   */
  _registerZone6_InsideCar() {
    this._addChunkRecipeAt(
      -27,
      24,
      () => {
        const chunk = this.getChunkAt(-27, 24);
        const carGroup = new THREE.Group();
        carGroup.position.set(-27, 0, 24);

        const bodyMat = new THREE.MeshStandardMaterial({
          color: 0xd9232e,
          roughness: 0.25,
          metalness: 0.45,
          side: THREE.DoubleSide
        });
        const interiorMat = new THREE.MeshStandardMaterial({ color: 0x2b2d34, roughness: 0.8 });
        const seatMat = new THREE.MeshStandardMaterial({ color: 0x454954, roughness: 0.75 });
        const tireMat = new THREE.MeshStandardMaterial({ color: 0x181818, roughness: 0.9 });

        const floorPan = new THREE.Mesh(new THREE.BoxGeometry(15.5, 0.35, 8.6), interiorMat);
        floorPan.position.set(0, 1.0, 0);
        floorPan.receiveShadow = true;
        carGroup.add(floorPan);

        const rampMat = new THREE.MeshStandardMaterial({ color: 0x5c4632, roughness: 0.85 });
        const sideRamp = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.2, 4.2), rampMat);
        sideRamp.position.set(0, 0.52, 5.8);
        sideRamp.rotation.x = 0.26;
        carGroup.add(sideRamp);

        const frontRamp = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.2, 5.5), rampMat);
        frontRamp.position.set(-9.2, 0.52, 0);
        frontRamp.rotation.z = -0.26;
        carGroup.add(frontRamp);

        const tireGeo = new THREE.CylinderGeometry(1.35, 1.35, 1.1, 16);
        tireGeo.rotateX(Math.PI * 0.5);
        for (const tx of [-5.2, 5.2]) {
          for (const tz of [-4.4, 4.4]) {
            const tire = new THREE.Mesh(tireGeo, tireMat);
            tire.position.set(tx, 1.35, tz);
            tire.castShadow = true;
            carGroup.add(tire);
          }
        }

        const hood = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.8, 8.4), bodyMat);
        hood.position.set(-5.8, 2.0, 0);
        hood.castShadow = true;
        carGroup.add(hood);

        const trunk = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.8, 8.4), bodyMat);
        trunk.position.set(6.2, 2.0, 0);
        trunk.castShadow = true;
        carGroup.add(trunk);

        const backDoor = new THREE.Mesh(new THREE.BoxGeometry(8.2, 1.9, 0.4), bodyMat);
        backDoor.position.set(0, 2.0, -4.2);
        carGroup.add(backDoor);

        for (const sz of [-2.0, 2.0]) {
          const seatBase = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.7, 2.6), seatMat);
          seatBase.position.set(-1.2, 1.5, sz);
          carGroup.add(seatBase);
          const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.6, 2.4, 2.6), seatMat);
          seatBack.position.set(-0.2, 2.7, sz);
          carGroup.add(seatBack);
        }
        const rearSeat = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.8, 7.6), seatMat);
        rearSeat.position.set(3.2, 1.55, 0);
        carGroup.add(rearSeat);

        const wheel = new THREE.Mesh(
          new THREE.TorusGeometry(0.68, 0.1, 8, 18),
          new THREE.MeshStandardMaterial({ color: 0x111111 })
        );
        wheel.rotation.y = Math.PI * 0.5;
        wheel.rotation.x = 0.35;
        wheel.position.set(-2.9, 2.7, -2.0);
        carGroup.add(wheel);

        const roofMat = new THREE.MeshStandardMaterial({
          color: 0xd9232e,
          roughness: 0.25,
          metalness: 0.4,
          transparent: true,
          opacity: 0.95
        });
        const carRoof = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.35, 8.2), roofMat);
        carRoof.position.set(0.4, 5.2, 0);
        carGroup.add(carRoof);
        this.cutawayRoofs.push({
          mesh: carRoof,
          bounds: { minX: -36, maxX: -18, minZ: 18, maxZ: 30, maxY: 5.5 }
        });

        for (const px of [-3.6, 4.4]) {
          for (const pz of [-3.9, 3.9]) {
            const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 3.2, 8), bodyMat);
            pillar.position.set(px, 3.6, pz);
            carGroup.add(pillar);
          }
        }

        const chipMat = new THREE.MeshStandardMaterial({ color: 0xf5c242, roughness: 0.65 });
        for (let i = 0; i < 14; i++) {
          const chip = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.05, 8), chipMat);
          chip.position.set(((i * 3.1) % 7) - 3.2, 1.24, ((i * 2.3) % 6) - 3.0);
          carGroup.add(chip);
        }

        chunk.nearGroup.add(carGroup);
      },
      () => {
        // 中距離(MID)用：簡易セダンボックス
        const chunk = this.getChunkAt(-27, 24);
        const lowCar = new THREE.Mesh(
          new THREE.BoxGeometry(15.5, 4.2, 8.4),
          new THREE.MeshStandardMaterial({ color: 0xd9232e, roughness: 0.5 })
        );
        lowCar.position.set(-27, 2.3, 24);
        chunk.midLodGroup.add(lowCar);
      }
    );
  }

  /**
   * ゾーン7: 東京スカイツリー (x=142, z=-88) ＆ 墨田区・押上の下町住宅街をチャンクごとに登録
   */
  _registerZone7_SumidaSkytreeAndResidential() {
    // 7A. 東京スカイツリー フルディテール (x=142, z=-88)
    this._addChunkRecipeAt(142, -88, () => {
      const chunk = this.getChunkAt(142, -88);
      const skytreeGroup = new THREE.Group();
      skytreeGroup.position.set(142, 0, -88);

      const solamachiMat = new THREE.MeshStandardMaterial({
        map: this.textures.getBuildingFacadeTexture('odaiba_tech', 3, 1),
        color: 0xe2e8f0,
        roughness: 0.4
      });
      const solamachi = new THREE.Mesh(new THREE.BoxGeometry(34, 11, 22), solamachiMat);
      solamachi.position.set(0, 5.5, 0);
      solamachi.castShadow = true;
      solamachi.receiveShadow = true;
      skytreeGroup.add(solamachi);

      const steelWhiteMat = new THREE.MeshStandardMaterial({
        color: 0xf1f5f9,
        roughness: 0.3,
        metalness: 0.55
      });
      const latticeWireMat = new THREE.MeshBasicMaterial({
        color: 0xcbd5e1,
        wireframe: true
      });
      const ikiBlueMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.85,
        roughness: 0.2
      });
      const deckGlassMat = new THREE.MeshStandardMaterial({
        map: this.textures.getBuildingFacadeTexture('shinjuku_glass', 4, 1),
        color: 0xbae6fd,
        metalness: 0.7,
        roughness: 0.15
      });

      const lowerCore = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 7.8, 56, 6), steelWhiteMat);
      lowerCore.position.y = 28;
      lowerCore.castShadow = true;
      skytreeGroup.add(lowerCore);

      const lowerCage = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 8.4, 56, 9, 10, true), latticeWireMat);
      lowerCage.position.y = 28;
      skytreeGroup.add(lowerCage);

      const temboDeck = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 4.6, 5.5, 20), deckGlassMat);
      temboDeck.position.y = 58;
      temboDeck.castShadow = true;
      skytreeGroup.add(temboDeck);

      const deckGlow1 = new THREE.Mesh(new THREE.TorusGeometry(5.7, 0.3, 8, 24), ikiBlueMat);
      deckGlow1.rotation.x = Math.PI * 0.5;
      deckGlow1.position.y = 60.8;
      skytreeGroup.add(deckGlow1);

      const midCore = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 3.6, 22, 12), steelWhiteMat);
      midCore.position.y = 70;
      midCore.castShadow = true;
      skytreeGroup.add(midCore);

      const midCage = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 3.9, 22, 10, 6, true), latticeWireMat);
      midCage.position.y = 70;
      skytreeGroup.add(midCage);

      const temboGalleria = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.2, 3.8, 18), deckGlassMat);
      temboGalleria.position.y = 80;
      skytreeGroup.add(temboGalleria);

      const deckGlow2 = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.25, 8, 24), ikiBlueMat);
      deckGlow2.rotation.x = Math.PI * 0.5;
      deckGlow2.position.y = 82.0;
      skytreeGroup.add(deckGlow2);

      const gainTower = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 1.8, 32, 10), steelWhiteMat);
      gainTower.position.y = 98;
      skytreeGroup.add(gainTower);

      const skytreeSignTex = this.textures.createSignboardTexture(
        'TOKYO SKYTREE 634',
        '東京スカイツリータウン・押上',
        '#0f172a',
        '#ffffff',
        '#38bdf8'
      );
      const skytreeSign = new THREE.Mesh(
        new THREE.PlaneGeometry(18, 4.2),
        new THREE.MeshBasicMaterial({ map: skytreeSignTex })
      );
      skytreeSign.position.set(0, 14, 11.2);
      skytreeGroup.add(skytreeSign);

      chunk.nearGroup.add(skytreeGroup);
      this.registerDestructibleBuilding(skytreeGroup, 142, -88, 34, 22, 114, '東京スカイツリー', 760, {
        isLandmark: true,
        gpReward: 4000
      });
    });
    this.totalDestructibleRecipes += 1;

    // 7B. 墨田区・押上の下町住宅街（各住宅をその座標のチャンクへ登録）
    const brickTex = this.textures.getCC0Texture('brick', 2, 2);
    const houseWallTex = this.textures.getBuildingFacadeTexture('residential_warm', 1, 1);

    const houseConfigs = [
      { x: 102, z: -132, w: 16, d: 14, h: 9.5, wall: 0xf4eee1, roof: 0x8c3b2b, useBrick: true },
      { x: 132, z: -132, w: 17, d: 14, h: 9.0, wall: 0xe6eef2, roof: 0x2c4d75, useBrick: false },
      { x: 162, z: -132, w: 16, d: 14, h: 10.0, wall: 0xf7ebd2, roof: 0x4a6b3b, useBrick: false },
      { x: 152, z: -38, w: 18, d: 15, h: 10.5, wall: 0xefe6dd, roof: 0x6b3a2e, useBrick: true },
      { x: 156, z: 12, w: 17, d: 15, h: 9.5, wall: 0xf0f4e8, roof: 0x3b495e, useBrick: false },
      { x: 124, z: 28, w: 18, d: 15, h: 10.0, wall: 0xfae8e0, roof: 0x9e3636, useBrick: true },
      { x: 96, z: 28, w: 16, d: 14, h: 9.2, wall: 0xf3f4f6, roof: 0x1e3a8a, useBrick: false },
      { x: 156, z: 38, w: 18, d: 14, h: 10.2, wall: 0xfef3c7, roof: 0x7c2d12, useBrick: false }
    ];

    for (let hIdx = 0; hIdx < houseConfigs.length; hIdx++) {
      const hc = houseConfigs[hIdx];
      this.totalDestructibleRecipes += 1;
      this._addChunkRecipeAt(
        hc.x,
        hc.z,
        () => {
          const chunk = this.getChunkAt(hc.x, hc.z);
          const hGroup = new THREE.Group();
          hGroup.position.set(hc.x, 0, hc.z);

          const wallMat = new THREE.MeshStandardMaterial({
            map: hc.useBrick ? brickTex : houseWallTex,
            color: hc.wall,
            roughness: 0.72
          });
          const body = new THREE.Mesh(new THREE.BoxGeometry(hc.w, hc.h, hc.d), wallMat);
          body.position.y = hc.h * 0.5;
          body.castShadow = true;
          body.receiveShadow = true;
          hGroup.add(body);

          const roofGeo = new THREE.ConeGeometry(Math.hypot(hc.w, hc.d) * 0.58, 4.6, 4);
          roofGeo.rotateY(Math.PI * 0.25);
          const roofMat = new THREE.MeshStandardMaterial({ color: hc.roof, roughness: 0.6 });
          const roof = new THREE.Mesh(roofGeo, roofMat);
          roof.position.y = hc.h + 2.3;
          roof.castShadow = true;
          hGroup.add(roof);

          chunk.nearGroup.add(hGroup);
          this.registerDestructibleBuilding(
            hGroup,
            hc.x,
            hc.z,
            hc.w,
            hc.d,
            hc.h + 2.3,
            `墨田下町住宅#${hIdx + 1}`,
            115,
            { gpReward: 1200 }
          );
        },
        () => {
          // 中距離(MID)用：屋根を統合した1個の低LODボックス
          const chunk = this.getChunkAt(hc.x, hc.z);
          const lowBox = new THREE.Mesh(
            new THREE.BoxGeometry(hc.w, hc.h + 2.2, hc.d),
            this.shared.lowLodHouseMat
          );
          lowBox.position.set(hc.x, (hc.h + 2.2) * 0.5, hc.z);
          this._registerMidLodBuilding(chunk, lowBox, hc.x, hc.z);
        }
      );
    }
  }

  /**
   * ゾーン8: 新宿高層ビル街（東京都庁・西新宿ビル群）＆ 渋谷スクランブル交差点・駅ビルを各チャンクに登録
   */
  _registerZone8_ShinjukuAndShibuyaStation() {
    // 8A. 東京都庁 フルディテール (x=-128, z=-86)
    this._addChunkRecipeAt(-128, -86, () => {
      const chunk = this.getChunkAt(-128, -86);
      const shinjukuGroup = new THREE.Group();
      shinjukuGroup.position.set(-128, 0, -86);

      const tochoTex = this.textures.getBuildingFacadeTexture('tocho_granite', 2, 4);
      const tochoMat = new THREE.MeshStandardMaterial({
        map: tochoTex,
        color: 0xdbe2ea,
        roughness: 0.42,
        metalness: 0.3
      });

      const tochoBase = new THREE.Mesh(new THREE.BoxGeometry(28, 44, 16), tochoMat);
      tochoBase.position.set(0, 22, 0);
      tochoBase.castShadow = true;
      tochoBase.receiveShadow = true;
      shinjukuGroup.add(tochoBase);

      for (const tx of [-9, 9]) {
        const twin = new THREE.Mesh(new THREE.BoxGeometry(9.5, 32, 14), tochoMat);
        twin.position.set(tx, 60, 0);
        twin.castShadow = true;
        shinjukuGroup.add(twin);
      }

      const tochoSignTex = this.textures.createSignboardTexture(
        'SHINJUKU SKYLINE',
        '西新宿超高層ビル街・東京都庁',
        '#1e293b',
        '#ffffff',
        '#c084fc'
      );
      const tochoSign = new THREE.Mesh(
        new THREE.PlaneGeometry(18, 4.2),
        new THREE.MeshBasicMaterial({ map: tochoSignTex })
      );
      tochoSign.position.set(0, 46, 8.2);
      shinjukuGroup.add(tochoSign);

      chunk.nearGroup.add(shinjukuGroup);
      this.registerDestructibleBuilding(shinjukuGroup, -128, -86, 28, 16, 76, '東京都庁', 780, {
        isLandmark: true,
        gpReward: 3200
      });
    });
    this.totalDestructibleRecipes += 1;

    // 西新宿の超高層ビル群（各チャンクへ登録）
    const glassFacadeTex = this.textures.getBuildingFacadeTexture('shinjuku_glass', 2, 4);
    const shinjukuSkyscrapers = [
      { x: -86, z: -64, w: 16, h: 62, d: 16, cocoon: true, name: '西新宿コクーンタワー' },
      { x: -156, z: -48, w: 20, h: 66, d: 18, cocoon: false, name: '西新宿超高層ビルA' },
      { x: -154, z: -126, w: 22, h: 58, d: 20, cocoon: false, name: '西新宿超高層ビルB' },
      { x: -92, z: -128, w: 20, h: 54, d: 18, cocoon: false, name: '西新宿超高層ビルC' },
      { x: -74, z: -28, w: 18, h: 48, d: 16, cocoon: false, name: '西新宿オフィスビルD' }
    ];
    for (const b of shinjukuSkyscrapers) {
      this.totalDestructibleRecipes += 1;
      this._addChunkRecipeAt(b.x, b.z, () => {
        const chunk = this.getChunkAt(b.x, b.z);
        const mat = new THREE.MeshStandardMaterial({
          map: glassFacadeTex,
          color: b.cocoon ? 0xbae6fd : 0x94a3b8,
          roughness: 0.28,
          metalness: 0.55
        });
        const hp = Math.round(180 + b.h * 2.5);
        if (b.cocoon) {
          const cocoon = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 8.2, b.h, 16), mat);
          cocoon.position.set(b.x, b.h * 0.5, b.z);
          cocoon.castShadow = true;
          chunk.nearGroup.add(cocoon);
          this.registerDestructibleBuilding(cocoon, b.x, b.z, b.w, b.d, b.h, b.name, hp, { gpReward: 2000 });
        } else {
          const mesh = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), mat);
          mesh.position.set(b.x, b.h * 0.5, b.z);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          chunk.nearGroup.add(mesh);
          this.registerDestructibleBuilding(mesh, b.x, b.z, b.w, b.d, b.h, b.name, hp, { gpReward: 1800 });
        }
      });
    }

    // 8B. 渋谷スクランブル交差点デカール (x=-112, z=78)
    const scrambleTex = this.textures.getShibuyaScrambleTexture();
    const scramblePlane = new THREE.Mesh(
      new THREE.PlaneGeometry(36, 36),
      new THREE.MeshStandardMaterial({ map: scrambleTex, roughness: 0.8 })
    );
    scramblePlane.rotation.x = -Math.PI * 0.5;
    scramblePlane.position.set(-112, 0.06, 78);
    scramblePlane.receiveShadow = true;
    this.baseTerrainGroup.add(scramblePlane);

    // SHIBUYA 109 (x=-144, z=54)
    const shibuyaFacade = this.textures.getBuildingFacadeTexture('shibuya_modern', 2, 3);
    this._addChunkRecipeAt(-144, 54, () => {
      const chunk = this.getChunkAt(-144, 54);
      const shibuya109Group = new THREE.Group();
      shibuya109Group.position.set(-144, 0, 54);
      const tower109Mat = new THREE.MeshStandardMaterial({
        map: shibuyaFacade,
        color: 0xd4d4d8,
        roughness: 0.32,
        metalness: 0.5
      });
      const base109 = new THREE.Mesh(new THREE.BoxGeometry(20, 30, 18), tower109Mat);
      base109.position.set(-4, 15, -3);
      base109.castShadow = true;
      shibuya109Group.add(base109);

      const cyl109 = new THREE.Mesh(
        new THREE.CylinderGeometry(6.8, 6.8, 38, 20),
        new THREE.MeshStandardMaterial({
          color: 0xe4e4e7,
          metalness: 0.65,
          roughness: 0.22
        })
      );
      cyl109.position.set(5, 19, 5);
      cyl109.castShadow = true;
      shibuya109Group.add(cyl109);

      const sign109Tex = this.textures.createSignboardTexture(
        'SHIBUYA 109',
        'SCRAMBLE CROSSING',
        '#be123c',
        '#ffffff',
        '#fde047'
      );
      const sign109 = new THREE.Mesh(
        new THREE.PlaneGeometry(11, 5.5),
        new THREE.MeshBasicMaterial({ map: sign109Tex })
      );
      sign109.position.set(9.5, 33, 9.5);
      sign109.rotation.y = Math.PI * 0.25;
      shibuya109Group.add(sign109);
      chunk.nearGroup.add(shibuya109Group);
      this.registerDestructibleBuilding(shibuya109Group, -144, 54, 24, 22, 38, 'SHIBUYA 109', 460, {
        isLandmark: true,
        gpReward: 2400
      });
    });
    this.totalDestructibleRecipes += 1;

    // 渋谷駅ビル＆ハチ公前ロータリー (x=-112, z=126)
    this._addChunkRecipeAt(-112, 126, () => {
      const chunk = this.getChunkAt(-112, 126);
      const stationGroup = new THREE.Group();
      stationGroup.position.set(-112, 0, 126);

      const mainBldg = new THREE.Mesh(
        new THREE.BoxGeometry(68, 34, 22),
        new THREE.MeshStandardMaterial({ map: shibuyaFacade, color: 0x93c5fd, roughness: 0.3, metalness: 0.5 })
      );
      mainBldg.position.y = 17;
      mainBldg.castShadow = true;
      mainBldg.receiveShadow = true;
      stationGroup.add(mainBldg);

      const visionTex = this.textures.createSignboardTexture(
        'SHIBUYA STATION',
        '渋谷スクランブル交差点・山手線',
        '#0284c7',
        '#ffffff',
        '#f472b6'
      );
      const giantVision = new THREE.Mesh(
        new THREE.PlaneGeometry(34, 10),
        new THREE.MeshBasicMaterial({ map: visionTex })
      );
      giantVision.position.set(0, 22, -11.2);
      giantVision.rotation.y = Math.PI;
      stationGroup.add(giantVision);

      const rotary = new THREE.Mesh(
        new THREE.CylinderGeometry(9.5, 10, 0.5, 24),
        new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.7 })
      );
      rotary.position.set(22, 0.25, -24);
      stationGroup.add(rotary);

      const clockTower = new THREE.Mesh(
        new THREE.CylinderGeometry(1.1, 1.4, 12, 12),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4 })
      );
      clockTower.position.set(22, 6.2, -24);
      stationGroup.add(clockTower);

      chunk.nearGroup.add(stationGroup);
      this.registerDestructibleBuilding(stationGroup, -112, 126, 68, 22, 34, '渋谷駅ビル', 540, {
        isLandmark: true,
        gpReward: 2600
      });
    });
    this.totalDestructibleRecipes += 1;

    // QFRONT風ビル (x=-78, z=50)
    this._addChunkRecipeAt(-78, 50, () => {
      const chunk = this.getChunkAt(-78, 50);
      const qfront = new THREE.Mesh(
        new THREE.BoxGeometry(22, 32, 20),
        new THREE.MeshStandardMaterial({ map: shibuyaFacade, color: 0x38bdf8, roughness: 0.25, metalness: 0.5 })
      );
      qfront.position.set(-78, 16, 50);
      qfront.castShadow = true;
      chunk.nearGroup.add(qfront);
      this.registerDestructibleBuilding(qfront, -78, 50, 22, 20, 32, '渋谷QFRONTビル', 220, {
        gpReward: 1700
      });
    });
    this.totalDestructibleRecipes += 1;
  }

  /**
   * 新地区: 秋葉原（電気街・高架下・自販機裏ミクロ拠点 x=35, z=-42）
   */
  _registerZone_Akihabara() {
    const neonTex = this.textures.getBuildingFacadeTexture('akihabara_neon', 2, 2);
    const concreteTex = this.textures.getCC0Texture('concrete', 4, 2);
    const girderMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.5, metalness: 0.6 });
    const pierMat = new THREE.MeshStandardMaterial({ map: concreteTex, color: 0xa1a1aa, roughness: 0.85 });

    // 1. ラジオ会館風電気街ビル (x=35, z=-36)
    this._addChunkRecipeAt(35, -36, () => {
      const chunk = this.getChunkAt(35, -36);
      const bldgGroup = new THREE.Group();
      bldgGroup.position.set(35, 0, -36);

      const mainBldg = new THREE.Mesh(
        new THREE.BoxGeometry(22, 44, 20),
        new THREE.MeshStandardMaterial({ map: neonTex, color: 0xf8fafc, roughness: 0.4 })
      );
      mainBldg.position.y = 22;
      mainBldg.castShadow = true;
      bldgGroup.add(mainBldg);

      // 屋上大型看板（黄色「AKIHABARA RADIO」風）
      const signBoard = new THREE.Mesh(
        new THREE.BoxGeometry(18, 5.5, 1.2),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3, emissive: 0x713f12 })
      );
      signBoard.position.set(0, 47, 0);
      bldgGroup.add(signBoard);

      chunk.nearGroup.add(bldgGroup);
      this.registerDestructibleBuilding(bldgGroup, 35, -36, 22, 20, 48, '秋葉原ラジオ会館ビル', 220, {
        gpReward: 1800
      });
    });
    this.totalDestructibleRecipes += 1;

    // 2. 総武線高架橋＆アニメショップビル (x=24, z=-48)
    this._addChunkRecipeAt(24, -48, () => {
      const chunk = this.getChunkAt(24, -48);
      const viaductGroup = new THREE.Group();
      viaductGroup.position.set(24, 0, -48);

      // 高架橋桁（東西に走る）
      const girder = new THREE.Mesh(new THREE.BoxGeometry(44, 2.2, 7.5), girderMat);
      girder.position.set(0, 6.8, 0);
      girder.castShadow = true;
      viaductGroup.add(girder);

      // 橋脚2基
      for (const px of [-14, 14]) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(3.5, 6.8, 5.5), pierMat);
        pier.position.set(px, 3.4, 0);
        pier.castShadow = true;
        viaductGroup.add(pier);
      }
      chunk.nearGroup.add(viaductGroup);
      this.registerDestructibleBuilding(viaductGroup, 24, -48, 44, 8, 8.2, '秋葉原・総武線高架橋', 200, {
        climbable: false,
        gpReward: 1600
      });

      // 雑居ビル（高架橋から独立させて個別崩壊可能に）
      const shopBldg = new THREE.Mesh(
        new THREE.BoxGeometry(18, 32, 16),
        new THREE.MeshStandardMaterial({ map: neonTex, color: 0xf43f5e, roughness: 0.5 })
      );
      shopBldg.position.set(18, 16, -32);
      shopBldg.castShadow = true;
      chunk.nearGroup.add(shopBldg);
      this.registerDestructibleBuilding(shopBldg, 18, -32, 18, 16, 32, '秋葉原アニメショップビル', 130, {
        gpReward: 1500
      });
    });
    this.totalDestructibleRecipes += 2;

    // 3. ミクロ拠点: 自販機裏の配線溝＆小銭・基板くず (x=38, z=-40)
    this._addChunkRecipeAt(38, -40, () => {
      const chunk = this.getChunkAt(38, -40);
      const microGroup = new THREE.Group();
      microGroup.position.set(38, 0, -40);

      // 自販機3台（並列配置）
      const vmColors = [0xdc2626, 0x2563eb, 0x16a34a];
      vmColors.forEach((col, idx) => {
        const vm = this._buildVendingMachineMesh(idx * 2.6 - 2.6, 0, 0, `#${col.toString(16).padStart(6, '0')}`);
        microGroup.add(vm);
      });

      // 自販機の裏壁（路地裏コンクリート壁）
      const backWall = new THREE.Mesh(new THREE.BoxGeometry(10, 5, 0.4), pierMat);
      backWall.position.set(0, 2.5, -1.3);
      microGroup.add(backWall);

      // 床の側溝コンクリート＆鉄格子グレーチング
      const ditchMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.95 });
      const ditch = new THREE.Mesh(new THREE.BoxGeometry(8, 0.35, 1.2), ditchMat);
      ditch.position.set(0, -0.15, -0.6);
      microGroup.add(ditch);

      // ミクロディテール：電子基板くず（緑の小板）
      const pcbMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.4, metalness: 0.5 });
      const pcb = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.04, 0.25), pcbMat);
      pcb.position.set(0.6, 0.05, -0.7);
      pcb.rotation.y = 0.4;
      microGroup.add(pcb);

      // ミクロディテール：落ちた100円玉（銀貨）
      const coinMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2, metalness: 0.9 });
      const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.03, 16), coinMat);
      coin.position.set(-0.8, 0.02, -0.6);
      microGroup.add(coin);

      chunk.nearGroup.add(microGroup);
    });

    // 常時遠景低LOD（秋葉原ラジオ会館＆高架プロキシ）
    const akibaProxy = new THREE.Mesh(
      new THREE.BoxGeometry(22, 44, 20),
      this.shared.lowLodBldgMat
    );
    akibaProxy.position.set(35, 22, -36);
    this._registerSkylineProxyAt(35, -36, akibaProxy);
  }

  /**
   * 新地区: 東京駅・丸の内オフィス街（赤レンガ駅舎・ケヤキ並木・地下換気口ミクロ拠点 x=10, z=0）
   */
  _registerZone_Marunouchi() {
    const brickTex = this.textures.getCC0Texture('brick', 6, 3);
    const glassTex = this.textures.getBuildingFacadeTexture('marunouchi_glass', 2, 4);
    const domeMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.7 });
    const graniteMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.7 });
    const brickMat = new THREE.MeshStandardMaterial({ map: brickTex, color: 0x991b1b, roughness: 0.75 });

    // 1. 東京駅赤レンガ駅舎 (x=10, z=-5)
    this._addChunkRecipeAt(10, -5, () => {
      const chunk = this.getChunkAt(10, -5);
      const stationGroup = new THREE.Group();
      stationGroup.position.set(10, 0, -5);

      // 本館赤レンガボディ（3層構造）
      const body = new THREE.Mesh(new THREE.BoxGeometry(46, 14, 12), brickMat);
      body.position.y = 7;
      body.castShadow = true;
      stationGroup.add(body);

      // 白帯花崗岩ライン（東京駅特有の白水平ライン2本）
      for (const ly of [5, 10]) {
        const line = new THREE.Mesh(new THREE.BoxGeometry(46.2, 0.6, 12.2), graniteMat);
        line.position.y = ly;
        stationGroup.add(line);
      }

      // 南北ドーム屋根（八角形ドーム）
      for (const dx of [-20, 20]) {
        const domeBase = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 6.2, 3.5, 8), brickMat);
        domeBase.position.set(dx, 15.5, 0);
        stationGroup.add(domeBase);

        const domeRoof = new THREE.Mesh(new THREE.ConeGeometry(5.8, 5.2, 8), domeMat);
        domeRoof.position.set(dx, 19.8, 0);
        stationGroup.add(domeRoof);
      }

      // 中央塔尖塔
      const centerRoof = new THREE.Mesh(new THREE.ConeGeometry(4.2, 6.5, 4), domeMat);
      centerRoof.position.set(0, 17.5, 0);
      centerRoof.rotation.y = Math.PI * 0.25;
      stationGroup.add(centerRoof);

      chunk.nearGroup.add(stationGroup);
      this.registerDestructibleBuilding(stationGroup, 10, -5, 46, 12, 23, '東京駅赤レンガ駅舎', 650, {
        isLandmark: true,
        gpReward: 2800
      });
    });
    this.totalDestructibleRecipes += 1;

    // 2. 丸の内超高層ツインタワー (x=-14, z=-10 & x=-14, z=12)
    this._addChunkRecipeAt(-14, -10, () => {
      const chunk = this.getChunkAt(-14, -10);
      const tower1 = new THREE.Mesh(
        new THREE.BoxGeometry(24, 68, 22),
        new THREE.MeshStandardMaterial({ map: glassTex, color: 0x94a3b8, roughness: 0.3, metalness: 0.4 })
      );
      tower1.position.set(-14, 34, -10);
      tower1.castShadow = true;
      chunk.nearGroup.add(tower1);
      this.registerDestructibleBuilding(tower1, -14, -10, 24, 22, 68, '丸の内超高層タワー北棟', 360, {
        gpReward: 2000
      });
    });
    this.totalDestructibleRecipes += 1;

    this._addChunkRecipeAt(-14, 12, () => {
      const chunk = this.getChunkAt(-14, 12);
      const tower2 = new THREE.Mesh(
        new THREE.BoxGeometry(24, 72, 22),
        new THREE.MeshStandardMaterial({ map: glassTex, color: 0x64748b, roughness: 0.25, metalness: 0.5 })
      );
      tower2.position.set(-14, 36, 12);
      tower2.castShadow = true;
      chunk.nearGroup.add(tower2);
      this.registerDestructibleBuilding(tower2, -14, 12, 24, 22, 72, '丸の内超高層タワー南棟', 380, {
        gpReward: 2000
      });
    });
    this.totalDestructibleRecipes += 1;

    // 3. ミクロ拠点: 丸の内地下換気口グリル＆枯れ葉・パンくず (x=10, z=2)
    this._addChunkRecipeAt(10, 2, () => {
      const chunk = this.getChunkAt(10, 2);
      const microGroup = new THREE.Group();
      microGroup.position.set(10, 0, 2);

      // 金属格子グリルフレーム
      const frameMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6, metalness: 0.8 });
      const frame = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.15, 3.8), frameMat);
      frame.position.y = 0.08;
      microGroup.add(frame);

      // 格子メッシュ（中を覗き込める半透明暗色）
      const grillMat = new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        roughness: 0.9,
        transparent: true,
        opacity: 0.85
      });
      const grillHole = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.8, 3.2), grillMat);
      grillHole.position.y = -1.35;
      microGroup.add(grillHole);

      // ミクロディテール：パンくず
      for (let i = 0; i < 4; i++) {
        const crumb = new THREE.Mesh(this.shared.crumbGeo, this.shared.crumbMatCookie);
        crumb.scale.setScalar(0.45);
        crumb.position.set((i - 1.5) * 0.8 + 0.2, 0.12, (i % 2) * 0.6 - 0.3);
        microGroup.add(crumb);
      }

      chunk.nearGroup.add(microGroup);
    });

    // 行幸通りのケヤキ並木（実写樹木）
    const marunouchiTrees = [
      { x: -2, z: -16, s: 0.92, species: 'zelkova' },
      { x: -2, z: 0, s: 0.95, species: 'zelkova' },
      { x: -2, z: 16, s: 0.92, species: 'zelkova' },
      { x: 22, z: -16, s: 0.92, species: 'zelkova' },
      { x: 22, z: 16, s: 0.92, species: 'zelkova' }
    ];
    this._registerInstancedTreesByChunk(marunouchiTrees);

    // 遠景スカイライン
    const marunouchiProxy = new THREE.Mesh(
      new THREE.BoxGeometry(24, 70, 22),
      this.shared.lowLodBldgMat
    );
    marunouchiProxy.position.set(-14, 35, 0);
    this._registerSkylineProxyAt(-14, 0, marunouchiProxy);
  }

  /**
   * 新地区: 浅草・両国（雷門・仲見世・五重塔・軒下瓦ミクロ拠点 x=82, z=-92）
   */
  _registerZone_Asakusa() {
    const woodTex = this.textures.getBuildingFacadeTexture('asakusa_wood', 2, 2);
    const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 });
    const tileMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.85 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.3, metalness: 0.8 });

    // 1. 浅草寺雷門＆大提灯 (x=82, z=-92)
    this._addChunkRecipeAt(82, -92, () => {
      const chunk = this.getChunkAt(82, -92);
      const gateGroup = new THREE.Group();
      gateGroup.position.set(82, 0, -92);

      // 朱色の主柱4本
      for (const px of [-5.5, 5.5]) {
        for (const pz of [-2.5, 2.5]) {
          const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.8, 8.5, 12), redMat);
          pillar.position.set(px, 4.25, pz);
          pillar.castShadow = true;
          gateGroup.add(pillar);
        }
      }

      // 切妻大屋根
      const roof = new THREE.Mesh(new THREE.ConeGeometry(11, 4.2, 4), tileMat);
      roof.rotation.y = Math.PI * 0.25;
      roof.scale.set(1.4, 1.0, 1.1);
      roof.position.y = 10.5;
      roof.castShadow = true;
      gateGroup.add(roof);

      // 雷門大提灯（巨大赤提灯）
      const lantern = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.3, 3.4, 16), redMat);
      lantern.position.set(0, 5.5, 0);
      gateGroup.add(lantern);

      // 提灯下部の金輪金具
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 0.3, 16), goldMat);
      ring.position.set(0, 3.7, 0);
      gateGroup.add(ring);

      chunk.nearGroup.add(gateGroup);
      this.registerDestructibleBuilding(gateGroup, 82, -92, 15, 10, 13, '浅草寺・雷門', 240, {
        isLandmark: true,
        gpReward: 2000
      });
    });
    this.totalDestructibleRecipes += 1;

    // 2. 仲見世木造店舗通り (x=82, z=-106)
    this._addChunkRecipeAt(82, -106, () => {
      const chunk = this.getChunkAt(82, -106);
      // 東側・西側の長屋店舗（個別に崩壊可能）
      for (const sideX of [-8, 8]) {
        const nagayaGroup = new THREE.Group();
        nagayaGroup.position.set(82 + sideX, 0, -106);

        const nagaya = new THREE.Mesh(
          new THREE.BoxGeometry(5.5, 5.8, 22),
          new THREE.MeshStandardMaterial({ map: woodTex, color: 0x78350f, roughness: 0.75 })
        );
        nagaya.position.set(0, 2.9, 0);
        nagaya.castShadow = true;
        nagayaGroup.add(nagaya);

        // 瓦屋根
        const nRoof = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.8, 22.4), tileMat);
        nRoof.position.set(0, 6.0, 0);
        nagayaGroup.add(nRoof);

        chunk.nearGroup.add(nagayaGroup);
        this.registerDestructibleBuilding(
          nagayaGroup,
          82 + sideX,
          -106,
          6.2,
          22.4,
          6.5,
          sideX < 0 ? '仲見世通り店舗・西棟' : '仲見世通り店舗・東棟',
          110,
          { gpReward: 1200 }
        );
      }
    });
    this.totalDestructibleRecipes += 2;

    // 3. 五重塔 (x=68, z=-108)
    this._addChunkRecipeAt(68, -108, () => {
      const chunk = this.getChunkAt(68, -108);
      const pagodaGroup = new THREE.Group();
      pagodaGroup.position.set(68, 0, -108);

      const baseTier = new THREE.Mesh(new THREE.BoxGeometry(10, 4, 10), redMat);
      baseTier.position.y = 2;
      pagodaGroup.add(baseTier);

      // 5重の屋根
      for (let t = 0; t < 5; t++) {
        const y = 4 + t * 6.5;
        const scale = 1.0 - t * 0.12;

        const wall = new THREE.Mesh(new THREE.BoxGeometry(8 * scale, 4.5, 8 * scale), redMat);
        wall.position.y = y + 2.25;
        wall.castShadow = true;
        pagodaGroup.add(wall);

        const pRoof = new THREE.Mesh(new THREE.ConeGeometry(7.5 * scale, 2.4, 4), tileMat);
        pRoof.rotation.y = Math.PI * 0.25;
        pRoof.position.y = y + 5.2;
        pRoof.castShadow = true;
        pagodaGroup.add(pRoof);
      }

      // 相輪（頂部の九輪＋水煙）
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.45, 9.5, 8), goldMat);
      spire.position.y = 41;
      pagodaGroup.add(spire);

      chunk.nearGroup.add(pagodaGroup);
      this.registerDestructibleBuilding(pagodaGroup, 68, -108, 12, 12, 46, '浅草寺・五重塔', 580, {
        isLandmark: true,
        gpReward: 2600
      });
    });
    this.totalDestructibleRecipes += 1;

    // 4. ミクロ拠点: 仲見世軒下の瓦隙間＆クモの巣 (x=82, z=-94)
    this._addChunkRecipeAt(82, -94, () => {
      const chunk = this.getChunkAt(82, -94);
      const microGroup = new THREE.Group();
      microGroup.position.set(82, 0, -94);

      // 木製の梁（高さ3.2m）
      const beamMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.8 });
      const beam = new THREE.Mesh(new THREE.BoxGeometry(6, 0.4, 0.4), beamMat);
      beam.position.set(5.5, 3.2, 0);
      microGroup.add(beam);

      // 軒瓦の段差隙間
      const eaveMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.9 });
      const eave = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.25, 1.2), eaveMat);
      eave.position.set(5.5, 3.5, 0.3);
      microGroup.add(eave);

      // クモの巣（半透明網）
      const webMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide
      });
      const web = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.8), webMat);
      web.position.set(6.2, 3.35, 0);
      web.rotation.x = 0.3;
      microGroup.add(web);

      chunk.nearGroup.add(microGroup);
    });

    // 遠景スカイライン用（五重塔プロキシ）
    const pagodaProxy = new THREE.Mesh(
      new THREE.ConeGeometry(5.5, 38, 4),
      new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.8 })
    );
    pagodaProxy.rotation.y = Math.PI * 0.25;
    pagodaProxy.position.set(68, 19, -108);
    this._registerSkylineProxyAt(68, -108, pagodaProxy);
  }

  /**
   * 新地区: 六本木（六本木ヒルズ森タワー風・高級車ホイールハウスミクロ拠点 x=-42, z=62）
   */
  _registerZone_Roppongi() {
    const curvedTex = this.textures.getBuildingFacadeTexture('roppongi_curved', 2, 4);

    // 1. 六本木ヒルズ（森タワー風超高層）(x=-44, z=58)
    this._addChunkRecipeAt(-44, 58, () => {
      const chunk = this.getChunkAt(-44, 58);
      const hillsGroup = new THREE.Group();
      hillsGroup.position.set(-44, 0, 58);

      // 円錐台形にそり上がる主棟（底面半径18m、頂部半径13m、高さ84m）
      const towerGeo = new THREE.CylinderGeometry(13, 18, 84, 18);
      towerGeo.scale(1.25, 1.0, 0.85); // 楕円断面
      const towerMat = new THREE.MeshStandardMaterial({
        map: curvedTex,
        color: 0x94a3b8,
        roughness: 0.28,
        metalness: 0.45
      });
      const towerMesh = new THREE.Mesh(towerGeo, towerMat);
      towerMesh.position.y = 42;
      towerMesh.castShadow = true;
      hillsGroup.add(towerMesh);

      // 頂部傾斜スリットクラウン
      const crownGeo = new THREE.CylinderGeometry(11.5, 12.8, 6.5, 18);
      crownGeo.scale(1.25, 1.0, 0.85);
      const crownMesh = new THREE.Mesh(
        crownGeo,
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3, metalness: 0.7 })
      );
      crownMesh.position.y = 86;
      hillsGroup.add(crownMesh);

      // 低層エントランス・商業ポディウム
      const podium = new THREE.Mesh(
        new THREE.BoxGeometry(38, 8, 28),
        new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6 })
      );
      podium.position.y = 4;
      podium.castShadow = true;
      hillsGroup.add(podium);

      chunk.nearGroup.add(hillsGroup);
      this.registerDestructibleBuilding(hillsGroup, -44, 58, 40, 30, 88, '六本木ヒルズ森タワー', 780, {
        isLandmark: true,
        gpReward: 3200
      });
    });
    this.totalDestructibleRecipes += 1;

    // 2. 歓楽街・ブティックビル (x=-34, z=72)
    this._addChunkRecipeAt(-34, 72, () => {
      const chunk = this.getChunkAt(-34, 72);
      const bldg = new THREE.Mesh(
        new THREE.BoxGeometry(20, 38, 18),
        new THREE.MeshStandardMaterial({ map: curvedTex, color: 0x334155, roughness: 0.35 })
      );
      bldg.position.set(-34, 19, 72);
      bldg.castShadow = true;
      chunk.nearGroup.add(bldg);
      this.registerDestructibleBuilding(bldg, -34, 72, 20, 18, 38, '六本木ブティックビル', 220, {
        gpReward: 1600
      });
    });
    this.totalDestructibleRecipes += 1;

    // 3. ミクロ拠点: 高級オープンカーのホイールハウス＆アンダーカバー (x=-42, z=62)
    this._addChunkRecipeAt(-42, 62, () => {
      const chunk = this.getChunkAt(-42, 62);
      const carGroup = new THREE.Group();
      carGroup.position.set(-42, 0, 62);

      // ダークメタリックブルーのボディ
      const bodyMat = new THREE.MeshStandardMaterial({
        color: 0x1e3a8a,
        roughness: 0.15,
        metalness: 0.85
      });
      const carBody = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.9, 4.8), bodyMat);
      carBody.position.y = 0.85;
      carBody.castShadow = true;
      carGroup.add(carBody);

      // タイヤ4輪（ゴムマテリアル）
      const tireMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9 });
      for (const wx of [-1.15, 1.15]) {
        for (const wz of [-1.5, 1.5]) {
          const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.32, 16), tireMat);
          tire.rotation.z = Math.PI * 0.5;
          tire.position.set(wx, 0.42, wz);
          carGroup.add(tire);
        }
      }

      // ホイールハウス内側のアーチ状アンダーカバー（昆虫が潜れる空洞）
      const archMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.95 });
      const arch = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.75, 1.1), archMat);
      arch.position.set(1.05, 0.65, 1.5);
      carGroup.add(arch);

      // 昆虫用のスロープ（タイヤからホイールハウスへ登る小石）
      const pebble = new THREE.Mesh(this.shared.crumbGeo, this.shared.pebbleMat);
      pebble.scale.setScalar(0.7);
      pebble.position.set(1.2, 0.1, 1.5);
      carGroup.add(pebble);

      chunk.nearGroup.add(carGroup);
    });

    // 遠景スカイライン用（森タワープロキシ）
    const hillsProxy = new THREE.Mesh(
      new THREE.CylinderGeometry(12, 17, 82, 12),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.3 })
    );
    hillsProxy.scale.set(1.25, 1.0, 0.85);
    hillsProxy.position.set(-44, 41, 58);
    this._registerSkylineProxyAt(-44, 58, hillsProxy);
  }

  /**
   * 新地区: 豊洲市場・湾岸埠頭（水産仲卸棟・埠頭クレーン・発泡スチロール山ミクロ拠点 x=255, z=160）
   */
  _registerZone_Toyosu() {
    const marketTex = this.textures.getBuildingFacadeTexture('toyosu_market', 3, 2);
    const craneMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4, metalness: 0.6 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
    const asphaltMat = this.shared.asphaltMat;

    // 1. 豊洲水産仲卸売場棟 (x=245, z=155)
    this._addChunkRecipeAt(245, 155, () => {
      const chunk = this.getChunkAt(245, 155);
      const marketGroup = new THREE.Group();
      marketGroup.position.set(245, 0, 155);

      // 主棟（巨大スレート屋根）
      const mainBldg = new THREE.Mesh(
        new THREE.BoxGeometry(56, 16, 42),
        new THREE.MeshStandardMaterial({ map: marketTex, color: 0xf1f5f9, roughness: 0.55 })
      );
      mainBldg.position.y = 8;
      mainBldg.castShadow = true;
      marketGroup.add(mainBldg);

      // 青色換気ルーバー帯（豊洲市場の特徴）
      const louverMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.3 });
      const louver = new THREE.Mesh(new THREE.BoxGeometry(56.4, 2.2, 42.4), louverMat);
      louver.position.y = 13.5;
      marketGroup.add(louver);

      // トラックヤード屋根
      const canopy = new THREE.Mesh(
        new THREE.BoxGeometry(48, 0.8, 14),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.6 })
      );
      canopy.position.set(0, 5.5, 26);
      canopy.castShadow = true;
      marketGroup.add(canopy);

      chunk.nearGroup.add(marketGroup);
      this.registerDestructibleBuilding(marketGroup, 245, 155, 56, 42, 16, '豊洲市場・水産仲卸棟', 650, {
        isLandmark: true,
        gpReward: 2800
      });
    });
    this.totalDestructibleRecipes += 1;

    // 2. 埠頭ガントリークレーン (x=285, z=175)
    this._addChunkRecipeAt(285, 175, () => {
      const chunk = this.getChunkAt(285, 175);
      const craneGroup = new THREE.Group();
      craneGroup.position.set(285, 0, 175);

      // 4脚鉄骨ベース
      for (const lx of [-6, 6]) {
        for (const lz of [-5, 5]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.6, 26, 6), craneMat);
          leg.position.set(lx, 13, lz);
          leg.castShadow = true;
          craneGroup.add(leg);
        }
      }

      // 上部機械室・運転台
      const cab = new THREE.Mesh(new THREE.BoxGeometry(14, 6.5, 12), whiteMat);
      cab.position.y = 28;
      cab.castShadow = true;
      craneGroup.add(cab);

      // 海へ突き出るブーム（水平鉄骨トラスアーム）
      const boom = new THREE.Mesh(new THREE.BoxGeometry(42, 2.8, 3.5), craneMat);
      boom.position.set(12, 33, 0);
      boom.castShadow = true;
      craneGroup.add(boom);

      chunk.nearGroup.add(craneGroup);
      this.registerDestructibleBuilding(craneGroup, 285, 175, 42, 14, 34, '豊洲埠頭ガントリークレーン', 520, {
        isLandmark: true,
        climbable: false,
        gpReward: 2400
      });
    });
    this.totalDestructibleRecipes += 1;

    // 3. ミクロ拠点: 発泡スチロール集積所＆排水溝・魚のアラ (x=255, z=160)
    this._addChunkRecipeAt(255, 160, () => {
      const chunk = this.getChunkAt(255, 160);
      const microGroup = new THREE.Group();
      microGroup.position.set(255, 0, 160);

      // 発泡スチロール箱の山（白キューブ）
      const boxMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
      const boxCoords = [
        { x: -1.2, y: 0.35, z: -0.8, r: 0.1 },
        { x: 0.2, y: 0.35, z: -0.6, r: -0.2 },
        { x: 1.4, y: 0.35, z: -0.9, r: 0.3 },
        { x: -0.6, y: 1.05, z: -0.7, r: -0.15 },
        { x: 0.8, y: 1.05, z: -0.8, r: 0.2 },
        { x: 0.1, y: 1.75, z: -0.75, r: 0.05 }
      ];
      boxCoords.forEach((bc) => {
        const box = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.7, 0.9), boxMat);
        box.position.set(bc.x, bc.y, bc.z);
        box.rotation.y = bc.r;
        box.castShadow = true;
        microGroup.add(box);
      });

      // 排水溝コンクリート＆鉄筋グレーチング
      const ditchMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.9 });
      const ditch = new THREE.Mesh(new THREE.BoxGeometry(6, 0.3, 1.2), ditchMat);
      ditch.position.set(0, -0.12, 0.8);
      microGroup.add(ditch);

      // 魚のアラ・ウロコ（ミクロの餌）
      const fishScrapMat = new THREE.MeshStandardMaterial({
        color: 0xf43f5e,
        roughness: 0.3,
        metalness: 0.4
      });
      const scrap = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), fishScrapMat);
      scrap.position.set(0.4, 0.06, 0.7);
      microGroup.add(scrap);

      chunk.nearGroup.add(microGroup);
    });

    // 遠景スカイライン用（豊洲市場プロキシ）
    const toyosuProxy = new THREE.Mesh(
      new THREE.BoxGeometry(56, 16, 42),
      new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.7 })
    );
    toyosuProxy.position.set(245, 8, 155);
    this._registerSkylineProxyAt(245, 155, toyosuProxy);
  }

  /**
   * 新地区: 品川（新幹線車両基地・レールバラストミクロ拠点 x=8, z=155）
   */
  _registerZone_Shinagawa() {
    const railTex = this.textures.getBuildingFacadeTexture('shinagawa_rail', 2, 2);
    const railSteelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.3, metalness: 0.85 });
    const sleeperMat = new THREE.MeshStandardMaterial({ color: 0x3f3f46, roughness: 0.9 });
    const ballastMat = new THREE.MeshStandardMaterial({ color: 0x52525b, roughness: 0.95 });

    // 1. 品川駅港南口高層オフィス (x=-10, z=142)
    this._addChunkRecipeAt(-10, 142, () => {
      const chunk = this.getChunkAt(-10, 142);
      const bldgGroup = new THREE.Group();
      bldgGroup.position.set(-10, 0, 142);

      const bldg1 = new THREE.Mesh(
        new THREE.BoxGeometry(26, 58, 22),
        new THREE.MeshStandardMaterial({ map: railTex, color: 0x64748b, roughness: 0.35, metalness: 0.4 })
      );
      bldg1.position.y = 29;
      bldg1.castShadow = true;
      bldgGroup.add(bldg1);

      chunk.nearGroup.add(bldgGroup);
      this.registerDestructibleBuilding(bldgGroup, -10, 142, 26, 22, 58, '品川港南口高層オフィス', 340, {
        gpReward: 1900
      });
    });
    this.totalDestructibleRecipes += 1;

    // 2. 新幹線車両基地・N700系風列車＆レール敷設 (x=8, z=165)
    this._addChunkRecipeAt(8, 165, () => {
      const chunk = this.getChunkAt(8, 165);
      const railGroup = new THREE.Group();
      railGroup.position.set(8, 0, 165);

      // バラスト砕石地盤（幅48m、長さ56m）
      const ballastBed = new THREE.Mesh(new THREE.PlaneGeometry(48, 56), ballastMat);
      ballastBed.rotation.x = -Math.PI * 0.5;
      ballastBed.position.y = 0.04;
      ballastBed.receiveShadow = true;
      railGroup.add(ballastBed);

      // 並列レール4線（2本の鋼鉄レール×4組）
      for (const trackX of [-15, -5, 5, 15]) {
        for (const rx of [-0.65, 0.65]) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 54), railSteelMat);
          rail.position.set(trackX + rx, 0.18, 0);
          railGroup.add(rail);
        }
        // 枕木（スリーパー）
        for (let sz = -24; sz <= 24; sz += 3.5) {
          const sleeper = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.45), sleeperMat);
          sleeper.position.set(trackX, 0.1, sz);
          railGroup.add(sleeper);
        }
      }

      // 新幹線N700系風列車（白＋青ライン、長さ36m、留置線に停車）
      const shinkansenMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 });
      const blueLineMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.4 });
      const trainBody = new THREE.Mesh(new THREE.BoxGeometry(3.1, 3.4, 36), shinkansenMat);
      trainBody.position.set(5, 1.9, 0);
      trainBody.castShadow = true;
      railGroup.add(trainBody);

      // 青帯（側面の青ライン）
      for (const sx of [-1.56, 1.56]) {
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.4, 35.8), blueLineMat);
        stripe.position.set(5 + sx, 1.3, 0);
        railGroup.add(stripe);
      }

      // 流線型ノーズ（先頭部）
      const nose = new THREE.Mesh(new THREE.ConeGeometry(1.6, 6.5, 12), shinkansenMat);
      nose.rotation.x = Math.PI * 0.5;
      nose.scale.set(0.95, 1.0, 0.65);
      nose.position.set(5, 1.4, 20.5);
      railGroup.add(nose);

      chunk.nearGroup.add(railGroup);
    });

    // 3. ミクロ拠点: 新幹線バラスト砕石隙間 (x=8, z=155)
    this._addChunkRecipeAt(8, 155, () => {
      const chunk = this.getChunkAt(8, 155);
      const microGroup = new THREE.Group();
      microGroup.position.set(8, 0, 155);

      // バラスト砕石の山（多数の小石メッシュ）
      for (let i = 0; i < 12; i++) {
        const stone = new THREE.Mesh(this.shared.crumbGeo, this.shared.pebbleMat);
        stone.scale.setScalar(0.55 + (i % 4) * 0.15);
        stone.position.set(
          (i % 4) * 0.5 - 0.75,
          0.12 + Math.floor(i / 4) * 0.2,
          Math.floor(i / 4) * 0.4 - 0.4
        );
        microGroup.add(stone);
      }

      // レールの継ぎ目金具（魚尾板）
      const fishplate = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.8), railSteelMat);
      fishplate.position.set(0.65, 0.18, 0);
      microGroup.add(fishplate);

      chunk.nearGroup.add(microGroup);
    });

    // 遠景スカイライン用（品川ビルプロキシ）
    const shinagawaProxy = new THREE.Mesh(
      new THREE.BoxGeometry(26, 58, 22),
      this.shared.lowLodBldgMat
    );
    shinagawaProxy.position.set(-10, 29, 142);
    this._registerSkylineProxyAt(-10, 142, shinagawaProxy);
  }

  /**
   * 新地区: 池袋（サンシャイン60超高層・繁華街・路地裏ゴミ箱ミクロ拠点 x=-125, z=-205）
   */
  _registerZone_Ikebukuro() {
    const glassTex = this.textures.getBuildingFacadeTexture('shinjuku_glass', 2, 4);
    const neonTex = this.textures.getBuildingFacadeTexture('akihabara_neon', 2, 2);

    // 1. サンシャイン60風超高層タワー (x=-130, z=-210)
    this._addChunkRecipeAt(-130, -210, () => {
      const chunk = this.getChunkAt(-130, -210);
      const sunshineGroup = new THREE.Group();
      sunshineGroup.position.set(-130, 0, -210);

      // メインタワー（高さ96m）
      const tower = new THREE.Mesh(
        new THREE.BoxGeometry(28, 96, 26),
        new THREE.MeshStandardMaterial({ map: glassTex, color: 0x94a3b8, roughness: 0.25, metalness: 0.45 })
      );
      tower.position.y = 48;
      tower.castShadow = true;
      sunshineGroup.add(tower);

      // 頂部段差展望台
      const obs = new THREE.Mesh(
        new THREE.BoxGeometry(22, 6, 20),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3 })
      );
      obs.position.y = 99;
      sunshineGroup.add(obs);

      chunk.nearGroup.add(sunshineGroup);
      this.registerDestructibleBuilding(sunshineGroup, -130, -210, 28, 26, 102, '池袋サンシャイン60', 780, {
        isLandmark: true,
        gpReward: 3200
      });
    });
    this.totalDestructibleRecipes += 1;

    // 2. 東口繁華街商業ビル (x=-115, z=-198)
    this._addChunkRecipeAt(-115, -198, () => {
      const chunk = this.getChunkAt(-115, -198);
      const bldgGroup = new THREE.Group();
      bldgGroup.position.set(-115, 0, -198);

      const bldg = new THREE.Mesh(
        new THREE.BoxGeometry(20, 36, 18),
        new THREE.MeshStandardMaterial({ map: neonTex, color: 0xec4899, roughness: 0.4 })
      );
      bldg.position.y = 18;
      bldg.castShadow = true;
      bldgGroup.add(bldg);

      chunk.nearGroup.add(bldgGroup);
      this.registerDestructibleBuilding(bldgGroup, -115, -198, 20, 18, 36, '池袋東口商業ビル', 220, {
        gpReward: 1600
      });
    });
    this.totalDestructibleRecipes += 1;

    // 3. ミクロ拠点: 路地裏ゴミ集積コンテナ裏＆ダンボール (x=-125, z=-200)
    this._addChunkRecipeAt(-125, -200, () => {
      const chunk = this.getChunkAt(-125, -200);
      const microGroup = new THREE.Group();
      microGroup.position.set(-125, 0, -200);

      // 大型ゴミ収集コンテナ（緑色金属）
      const containerMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.7, metalness: 0.4 });
      const container = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.8, 1.8), containerMat);
      container.position.y = 0.9;
      container.castShadow = true;
      microGroup.add(container);

      // ダンボール箱（茶色キューブ）
      const cbMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.9 });
      for (let i = 0; i < 3; i++) {
        const cb = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.6, 0.7), cbMat);
        cb.position.set(1.8, 0.3 + i * 0.55, (i % 2) * 0.3 - 0.2);
        cb.rotation.y = i * 0.3;
        microGroup.add(cb);
      }

      // 生ゴミ袋（半透明ビニール）
      const bagMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        roughness: 0.3,
        transparent: true,
        opacity: 0.75
      });
      const bag = new THREE.Mesh(new THREE.SphereGeometry(0.38, 8, 8), bagMat);
      bag.scale.set(1.0, 0.8, 1.2);
      bag.position.set(-1.8, 0.3, 0.3);
      microGroup.add(bag);

      chunk.nearGroup.add(microGroup);
    });

    // 遠景スカイライン用（サンシャイン60プロキシ）
    const ikebukuroProxy = new THREE.Mesh(
      new THREE.BoxGeometry(28, 96, 26),
      this.shared.lowLodBldgMat
    );
    ikebukuroProxy.position.set(-130, 48, -210);
    this._registerSkylineProxyAt(-130, -210, ikebukuroProxy);
  }

  /**
   * 新地区: 井の頭公園（武蔵野森林・井の頭池・ボート桟橋ミクロ拠点 x=-275, z=10）
   */
  _registerZone_Inokashira() {
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 });

    // 1. 井の頭池の木道桟橋＆スワンボート (x=-275, z=10)
    this._addChunkRecipeAt(-275, 10, () => {
      const chunk = this.getChunkAt(-275, 10);
      const pierGroup = new THREE.Group();
      pierGroup.position.set(-275, 0, 10);

      // 木製桟橋デッキ（長さ28m、幅4m）
      const deck = new THREE.Mesh(new THREE.BoxGeometry(28, 0.25, 4), woodMat);
      deck.position.set(0, 0.45, 0);
      deck.receiveShadow = true;
      pierGroup.add(deck);

      // スワンボート（白鳥型ペダルボート）
      const swanMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
      const beakMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5 });
      for (const bx of [-8, 8]) {
        const boatBody = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.9, 3.8), swanMat);
        boatBody.position.set(bx, 0.25, 3.8);
        pierGroup.add(boatBody);

        const swanNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 2.2, 8), swanMat);
        swanNeck.position.set(bx, 1.4, 5.2);
        swanNeck.rotation.x = -0.3;
        pierGroup.add(swanNeck);

        const swanHead = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 8), swanMat);
        swanHead.position.set(bx, 2.4, 4.8);
        pierGroup.add(swanHead);

        const beak = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.5, 4), beakMat);
        beak.rotation.x = Math.PI * 0.5;
        beak.position.set(bx, 2.3, 5.2);
        pierGroup.add(beak);
      }

      chunk.nearGroup.add(pierGroup);
    });

    // 2. ミクロ拠点: ボート桟橋の木杭下＆水苔 (x=-275, z=10)
    this._addChunkRecipeAt(-275, 10, () => {
      const chunk = this.getChunkAt(-275, 10);
      const microGroup = new THREE.Group();
      microGroup.position.set(-275, 0, 10);

      // 水中に刺さる木杭4本（苔むしたテクスチャ）
      const mossMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.95 });
      for (const px of [-10, -3, 3, 10]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.28, 2.2, 8), woodMat);
        post.position.set(px, 0.1, 1.8);
        microGroup.add(post);

        // 水際木杭の苔
        const mossRing = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 0.4, 8), mossMat);
        mossRing.position.set(px, 0.05, 1.8);
        microGroup.add(mossRing);
      }

      chunk.nearGroup.add(microGroup);
    });

    // 3. 武蔵野の深い雑木林（ケヤキ・クヌギ・クスノキ・サクラ）
    const inokashiraTrees = [];
    for (let tx = -330; tx <= -220; tx += 20) {
      for (let tz = -50; tz <= 70; tz += 22) {
        if (Math.abs(tx - (-275)) > 14 || Math.abs(tz - 10) > 16) {
          const sps = ['zelkova', 'camphor', 'sakura', 'ginkgo'];
          const species = sps[Math.abs(tx + tz) % sps.length];
          inokashiraTrees.push({ x: tx, z: tz, s: 0.95 + (Math.abs(tx) % 3) * 0.12, species });
        }
      }
    }
    this._registerInstancedTreesByChunk(inokashiraTrees);

    // 遠景スカイライン用（井の頭の森シルエット）
    const forestProxy = new THREE.Mesh(
      new THREE.SphereGeometry(18, 8, 6),
      this.shared.lowLodTreeMat
    );
    forestProxy.scale.set(2.4, 0.8, 1.8);
    forestProxy.position.set(-275, 12, 10);
    this.skylineGroup.add(forestProxy);
  }

  /**
   * 新地区: 多摩川河川敷（多摩川大橋・ススキ野原・流木＆テトラミクロ拠点 x=-95, z=290）
   */
  _registerZone_Tamagawa() {
    const bridgeMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.6, metalness: 0.3 });
    const pierMat = this.shared.seawallMat;

    // 1. 多摩川大橋 (x=-95, z=275)
    this._addChunkRecipeAt(-95, 275, () => {
      const chunk = this.getChunkAt(-95, 275);
      const bridgeGroup = new THREE.Group();
      bridgeGroup.position.set(-95, 0, 275);

      // 橋桁（東西に90m）
      const deck = new THREE.Mesh(new THREE.BoxGeometry(92, 1.8, 12), bridgeMat);
      deck.position.y = 8.5;
      deck.castShadow = true;
      bridgeGroup.add(deck);

      // 橋脚3基
      for (const px of [-30, 0, 30]) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(4.2, 8.5, 9.5), pierMat);
        pier.position.set(px, 4.25, 0);
        pier.castShadow = true;
        bridgeGroup.add(pier);
      }

      chunk.nearGroup.add(bridgeGroup);
      this.registerDestructibleBuilding(bridgeGroup, -95, 275, 92, 12, 10, '多摩川大橋', 520, {
        isLandmark: true,
        climbable: false,
        gpReward: 2200
      });
    });
    this.totalDestructibleRecipes += 1;

    // 2. ミクロ拠点: 漂着流木の洞＆テトラポッド消波ブロック (x=-95, z=290)
    this._addChunkRecipeAt(-95, 290, () => {
      const chunk = this.getChunkAt(-95, 290);
      const microGroup = new THREE.Group();
      microGroup.position.set(-95, 0, 290);

      // 倒木・流木の幹（洞があり中に入れる）
      const logMat = this.shared.trunkMat;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.2, 7.5, 8), logMat);
      trunk.rotation.z = Math.PI * 0.5;
      trunk.position.set(0, 0.75, 0);
      trunk.castShadow = true;
      microGroup.add(trunk);

      // テトラポッド（消波ブロック4個）
      const tetraMat = this.shared.seawallMat;
      const tetraCoords = [
        { x: -3.5, z: 2.2 },
        { x: 3.2, z: 2.5 },
        { x: -1.2, z: 3.8 },
        { x: 2.0, z: 4.0 }
      ];
      tetraCoords.forEach((tc) => {
        const tGroup = new THREE.Group();
        tGroup.position.set(tc.x, 0.8, tc.z);
        // 4本の円錐突起
        for (let i = 0; i < 4; i++) {
          const arm = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.6, 6), tetraMat);
          arm.position.y = 0.5;
          arm.rotation.z = (i * Math.PI * 2) / 3;
          tGroup.add(arm);
        }
        microGroup.add(tGroup);
      });

      // 河原の丸石群
      for (let i = 0; i < 8; i++) {
        const stone = new THREE.Mesh(this.shared.crumbGeo, this.shared.pebbleMat);
        stone.scale.setScalar(0.6 + (i % 3) * 0.2);
        stone.position.set((i - 3.5) * 0.8, 0.15, (i % 2) * 0.6 - 0.3);
        microGroup.add(stone);
      }

      chunk.nearGroup.add(microGroup);
    });

    // 3. 広大なススキ・草むらクラスタ（microGroup に透過写真カード束を多数配置）
    for (let gx = -160; gx <= -30; gx += 32) {
      const clusterX = gx;
      const clusterZ = 295;
      this._addChunkRecipeAt(clusterX, clusterZ, () => {
        const chunk = this.getChunkAt(clusterX, clusterZ);
        const meadowGroup = new THREE.Group();
        meadowGroup.position.set(clusterX, 0, clusterZ);

        // 草カード束の配置
        for (let i = 0; i < 6; i++) {
          const tuft = new THREE.Mesh(this.shared.grassCardTuftGeo, this.shared.grassCardMat);
          tuft.scale.setScalar(1.6 + (i % 3) * 0.4); // 背の高いススキ
          tuft.position.set((i - 2.5) * 4.2, 0, (i % 2) * 3.5 - 1.7);
          meadowGroup.add(tuft);
        }

        chunk.microGroup.add(meadowGroup);
      });
    }

    // 遠景スカイライン用（多摩川大橋プロキシ）
    const bridgeProxy = new THREE.Mesh(
      new THREE.BoxGeometry(92, 1.8, 12),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.7 })
    );
    bridgeProxy.position.set(-95, 8.5, 275);
    this._registerSkylineProxyAt(-95, 275, bridgeProxy);
  }

  /**
   * 20倍拡張ミニ日本外周4大エリア（北・西・南・東）のレシピ登録 (§4-2, §2-2, §5-2)
   * 既存の東京17地区（中央）を核に、外側に森・水田・郊外住宅・港湾コンテナ群をプロシージャル配置
   */
  _registerMiniJapanRegions() {
    const trunkMat = this.shared.trunkMat;
    const leafMat = this.shared.leafMat;
    const houseFacadeTex = this.textures.getBuildingFacadeTexture('residential_warm', 1, 1);
    const officeFacadeTex = this.textures.getBuildingFacadeTexture('shinjuku_glass', 1, 2);

    // =========================================================================
    // 1. 北: 奥羽・北関東広大森林（巨木・山小屋）
    // =========================================================================
    const northTreeSteps = [
      { x: -950, z: -650 }, { x: -650, z: -850 }, { x: -350, z: -1100 }, { x: 0, z: -680 },
      { x: 350, z: -950 }, { x: 650, z: -1200 }, { x: 950, z: -750 }, { x: -800, z: -1150 },
      { x: -500, z: -600 }, { x: -200, z: -900 }, { x: 200, z: -1150 }, { x: 500, z: -700 },
      { x: 800, z: -950 }, { x: 0, z: -1250 }, { x: -1150, z: -900 }, { x: 1150, z: -900 }
    ];

    for (let i = 0; i < northTreeSteps.length; i++) {
      const def = northTreeSteps[i];
      const chunk = this.getChunkAt(def.x, def.z);
      if (!chunk) continue;

      const tRadius = 1.4 + (i % 3) * 0.4;
      const tHeight = 22 + (i % 4) * 4;
      const cRadius = 11 + (i % 3) * 3;
      const cY = tHeight;

      chunk.nearRecipes.push(() => {
        const treeGroup = new THREE.Group();
        treeGroup.position.set(def.x, 0, def.z);

        const trunkGeo = new THREE.CylinderGeometry(tRadius * 0.75, tRadius, tHeight, 10);
        trunkGeo.translate(0, tHeight * 0.5, 0);
        const trunkMesh = new THREE.Mesh(trunkGeo, trunkMat);
        trunkMesh.castShadow = true;
        treeGroup.add(trunkMesh);

        const canopyGeo = new THREE.SphereGeometry(cRadius, 10, 8);
        canopyGeo.translate(0, cY, 0);
        const canopyMesh = new THREE.Mesh(canopyGeo, leafMat);
        canopyMesh.castShadow = true;
        treeGroup.add(canopyMesh);

        chunk.nearGroup.add(treeGroup);
        this.registerClimbableTree(trunkMesh, def.x, def.z, tRadius, tHeight, cY, cRadius, `奥羽原生林の巨木#${i + 1}`);
      });

      chunk.midRecipes.push(() => {
        const midTree = new THREE.Mesh(
          new THREE.ConeGeometry(cRadius * 0.9, tHeight + cRadius * 0.8, 6),
          this.shared.lowLodTreeMat
        );
        midTree.position.set(def.x, (tHeight + cRadius * 0.8) * 0.5, def.z);
        chunk.midLodGroup.add(midTree);
      });
    }

    // 北部山岳ロッジ（破壊可能＆登攀可能）
    const cabinLocs = [
      { x: -450, z: -780, name: '奥羽山系・山岳ロッヂ' },
      { x: 380, z: -860, name: '北関東・森林調査ロッジ' },
      { x: 0, z: -1050, name: '深山・峠の木造避難小屋' }
    ];
    for (const c of cabinLocs) {
      const chunk = this.getChunkAt(c.x, c.z);
      if (!chunk) continue;
      this.totalDestructibleRecipes += 1;
      chunk.nearRecipes.push(() => {
        const cabinMat = new THREE.MeshStandardMaterial({
          map: houseFacadeTex,
          color: 0x8b5a2b,
          roughness: 0.85
        });
        const cabinMesh = new THREE.Mesh(new THREE.BoxGeometry(16, 9.5, 20), cabinMat);
        cabinMesh.position.set(c.x, 4.75, c.z);
        cabinMesh.castShadow = true;
        chunk.nearGroup.add(cabinMesh);
        this.registerDestructibleBuilding(cabinMesh, c.x, c.z, 16, 20, 9.5, c.name, 90);
      });
    }

    // =========================================================================
    // 2. 西: 武蔵野田園・富士山麓（水田・農家・畦道）
    // =========================================================================
    const farmlandHouses = [
      { x: -650, z: -100, name: '武蔵野田園・築百年の古民家' },
      { x: -950, z: 250, name: '富士山麓・水田の大型農家' },
      { x: -750, z: 650, name: '多摩川上流・農協集出荷場' },
      { x: -1150, z: 850, name: '相模野・茅葺き農家母屋' }
    ];
    for (const h of farmlandHouses) {
      const chunk = this.getChunkAt(h.x, h.z);
      if (!chunk) continue;
      this.totalDestructibleRecipes += 1;
      chunk.nearRecipes.push(() => {
        const farmMat = new THREE.MeshStandardMaterial({
          map: houseFacadeTex,
          color: 0xe2d9cc,
          roughness: 0.88
        });
        const houseMesh = new THREE.Mesh(new THREE.BoxGeometry(20, 8.5, 18), farmMat);
        houseMesh.position.set(h.x, 4.25, h.z);
        houseMesh.castShadow = true;
        chunk.nearGroup.add(houseMesh);
        this.registerDestructibleBuilding(houseMesh, h.x, h.z, 20, 18, 8.5, h.name, 85);
      });
      chunk.midRecipes.push(() => {
        const midHouse = new THREE.Mesh(new THREE.BoxGeometry(20, 8.5, 18), this.shared.lowLodHouseMat);
        midHouse.position.set(h.x, 4.25, h.z);
        this._registerMidLodBuilding(chunk, midHouse, h.x, h.z);
      });
    }

    // =========================================================================
    // 3. 南: 相模・多摩川郊外住宅地（郊外民家・生垣・庭木）
    // =========================================================================
    const suburbHouses = [
      { x: -180, z: 580, name: '多摩川沿い・郊外分譲住宅A' },
      { x: 120, z: 620, name: '多摩川沿い・郊外分譲住宅B' },
      { x: -120, z: 920, name: '相模原台地・庭付き一戸建て' },
      { x: 180, z: 1050, name: '相模湾岸・2階建テラスハウス' }
    ];
    for (const sh of suburbHouses) {
      const chunk = this.getChunkAt(sh.x, sh.z);
      if (!chunk) continue;
      this.totalDestructibleRecipes += 1;
      chunk.nearRecipes.push(() => {
        const sMat = new THREE.MeshStandardMaterial({
          map: houseFacadeTex,
          color: 0xf1f5f9,
          roughness: 0.82
        });
        const subMesh = new THREE.Mesh(new THREE.BoxGeometry(15, 9.2, 16), sMat);
        subMesh.position.set(sh.x, 4.6, sh.z);
        subMesh.castShadow = true;
        chunk.nearGroup.add(subMesh);
        this.registerDestructibleBuilding(subMesh, sh.x, sh.z, 15, 16, 9.2, sh.name, 80);
      });
      chunk.midRecipes.push(() => {
        const midH = new THREE.Mesh(new THREE.BoxGeometry(15, 9.2, 16), this.shared.lowLodHouseMat);
        midH.position.set(sh.x, 4.6, sh.z);
        this._registerMidLodBuilding(chunk, midH, sh.x, sh.z);
      });
    }

    // =========================================================================
    // 4. 東: 東京湾巨大臨海コンテナ埠頭（港湾大型倉庫・コンテナ集積群）
    // =========================================================================
    const portWarehouses = [
      { x: 620, z: 180, name: '東京湾第3号岸壁・巨大保税倉庫' },
      { x: 920, z: 450, name: '臨海コンテナターミナル中央倉庫' },
      { x: 750, z: 820, name: '東湾岸・大型低温物流センター' },
      { x: 1100, z: 950, name: '東京湾外港・国際貨物保管上屋' }
    ];
    for (const pw of portWarehouses) {
      const chunk = this.getChunkAt(pw.x, pw.z);
      if (!chunk) continue;
      this.totalDestructibleRecipes += 1;
      chunk.nearRecipes.push(() => {
        const whMat = new THREE.MeshStandardMaterial({
          map: officeFacadeTex,
          color: 0x94a3b8,
          roughness: 0.65,
          metalness: 0.3
        });
        const whMesh = new THREE.Mesh(new THREE.BoxGeometry(34, 15.5, 46), whMat);
        whMesh.position.set(pw.x, 7.75, pw.z);
        whMesh.castShadow = true;
        chunk.nearGroup.add(whMesh);
        this.registerDestructibleBuilding(whMesh, pw.x, pw.z, 34, 46, 15.5, pw.name, 160);
      });
      chunk.midRecipes.push(() => {
        const midWh = new THREE.Mesh(new THREE.BoxGeometry(34, 15.5, 46), this.shared.lowLodBldgMat);
        midWh.position.set(pw.x, 7.75, pw.z);
        this._registerMidLodBuilding(chunk, midWh, pw.x, pw.z);
      });
    }

    // コンテナ集積群（登攀可能＆破壊可能！）
    const containerLocations = [
      { x: 550, z: 280, color: 0xd97706 },
      { x: 820, z: 580, color: 0x2563eb },
      { x: 680, z: 920, color: 0xdc2626 }
    ];
    for (const cl of containerLocations) {
      const chunk = this.getChunkAt(cl.x, cl.z);
      if (!chunk) continue;
      this.totalDestructibleRecipes += 1;
      chunk.nearRecipes.push(() => {
        const cMat = new THREE.MeshStandardMaterial({ color: cl.color, roughness: 0.7, metalness: 0.4 });
        const cMesh = new THREE.Mesh(new THREE.BoxGeometry(14, 8.0, 24), cMat);
        cMesh.position.set(cl.x, 4.0, cl.z);
        cMesh.castShadow = true;
        chunk.nearGroup.add(cMesh);
        this.registerDestructibleBuilding(cMesh, cl.x, cl.z, 14, 24, 8.0, '埠頭海上コンテナ集積群', 110, {
          gpReward: 1100
        });
      });
    }

    // =========================================================================
    // 5. 都心中央17地区の代表的建築を破壊可能＆登攀可能に登録 (§5-2, §2-2)
    // =========================================================================
    const centralCityDestructibles = [
      { x: -110, z: -58, w: 26, d: 26, h: 54, name: '西新宿超高層オフィスビル', hp: 240 },
      { x: -124, z: 68, w: 28, d: 24, h: 36, name: '渋谷スクランブル商業ビル', hp: 200 },
      { x: 12, z: -12, w: 28, d: 26, h: 44, name: '丸の内総合金融タワー', hp: 220 },
      { x: 36, z: -32, w: 22, d: 24, h: 32, name: '秋葉原電子街大型ビル', hp: 130 },
      { x: 82, z: -82, w: 24, d: 22, h: 16, name: '浅草通り木造下町商業館', hp: 120 },
      { x: -40, z: 72, w: 30, d: 28, h: 48, name: '六本木グランドヒルズ別館', hp: 220 },
      { x: 132, z: -76, w: 32, d: 28, h: 24, name: '墨田タウンモール複合館', hp: 160 },
      { x: -28, z: -92, w: 26, d: 30, h: 18, name: '上野恩賜公園文化会館', hp: 120 }
    ];
    for (const bd of centralCityDestructibles) {
      const chunk = this.getChunkAt(bd.x, bd.z);
      if (!chunk) continue;
      this.totalDestructibleRecipes += 1;
      chunk.nearRecipes.push(() => {
        const bMat = new THREE.MeshStandardMaterial({
          map: officeFacadeTex,
          color: 0x94a3b8,
          roughness: 0.6,
          metalness: 0.3
        });
        const bMesh = new THREE.Mesh(new THREE.BoxGeometry(bd.w, bd.h, bd.d), bMat);
        bMesh.position.set(bd.x, bd.h * 0.5, bd.z);
        bMesh.castShadow = true;
        chunk.nearGroup.add(bMesh);
        this.registerDestructibleBuilding(bMesh, bd.x, bd.z, bd.w, bd.d, bd.h, bd.name, bd.hp);
      });
    }
  }

  /**
   * 街路樹・信号機・青看板・自動販売機・ベンチをチャンク単位で分割して登録
   */
  _registerTokyoStreetDetailsPerChunk() {
    // 1. 街路樹をチャンク別にバケット分け
    const streetTreeCoords = [];
    for (let x = -160; x <= 160; x += 26) {
      if (Math.abs(x - (-112)) > 14 && Math.abs(x - (-52)) > 14 && Math.abs(x - 75) > 14) {
        streetTreeCoords.push({ x, z: -20, s: 0.85 });
        streetTreeCoords.push({ x, z: 0, s: 0.85 });
      }
    }
    for (let z = -145; z <= 155; z += 26) {
      if (Math.abs(z - (-10)) > 14 && Math.abs(z - 78) > 18) {
        streetTreeCoords.push({ x: -123, z, s: 0.9 });
        streetTreeCoords.push({ x: -101, z, s: 0.9 });
        streetTreeCoords.push({ x: -62, z, s: 0.85 });
        streetTreeCoords.push({ x: -42, z, s: 0.85 });
      }
    }

    const trunkGeo = new THREE.CylinderGeometry(0.42, 0.65, 6.5, 7);
    trunkGeo.translate(0, 3.25, 0);
    const crownGeo = new THREE.SphereGeometry(2.8, 9, 8);
    crownGeo.translate(0, 7.2, 0);
    const lowCrownGeo = new THREE.BoxGeometry(4.2, 5.2, 4.2);
    lowCrownGeo.translate(0, 6.5, 0);

    const treesByChunk = new Map();
    for (const tc of streetTreeCoords) {
      const ch = this.getChunkAt(tc.x, tc.z);
      if (!ch) continue;
      if (!treesByChunk.has(ch.key)) treesByChunk.set(ch.key, []);
      treesByChunk.get(ch.key).push(tc);
    }

    for (const [key, list] of treesByChunk.entries()) {
      const chunk = this.chunkMap.get(key);
      // NEAR: フル街路樹（幹＋球体葉冠）
      chunk.nearRecipes.push(() => {
        const trunkInst = new THREE.InstancedMesh(trunkGeo, this.shared.trunkMat, list.length);
        const crownInst = new THREE.InstancedMesh(crownGeo, this.shared.leafMat, list.length);
        const dummy = new THREE.Object3D();
        list.forEach((tc, i) => {
          dummy.position.set(tc.x, 0, tc.z);
          dummy.scale.setScalar(tc.s);
          dummy.rotation.set(0, i * 0.7, 0);
          dummy.updateMatrix();
          trunkInst.setMatrixAt(i, dummy.matrix);
          crownInst.setMatrixAt(i, dummy.matrix);
        });
        trunkInst.instanceMatrix.needsUpdate = true;
        crownInst.instanceMatrix.needsUpdate = true;
        chunk.nearGroup.add(trunkInst);
        chunk.nearGroup.add(crownInst);
      });
      // MID: 間引き低LOD街路樹（半数のみ簡易ボックス葉冠）
      chunk.midRecipes.push(() => {
        const halfList = list.filter((_, idx) => idx % 2 === 0);
        if (halfList.length === 0) return;
        const lowInst = new THREE.InstancedMesh(lowCrownGeo, this.shared.lowLodTreeMat, halfList.length);
        const dummy = new THREE.Object3D();
        halfList.forEach((tc, i) => {
          dummy.position.set(tc.x, 0, tc.z);
          dummy.scale.setScalar(tc.s);
          dummy.updateMatrix();
          lowInst.setMatrixAt(i, dummy.matrix);
        });
        lowInst.instanceMatrix.needsUpdate = true;
        chunk.midLodGroup.add(lowInst);
      });
    }

    // 2. 信号機（NEARチャンクの streetGroup に登録）
    const signalLocations = [
      { x: -122, z: 66, rotY: 0 },
      { x: -102, z: 90, rotY: Math.PI },
      { x: -102, z: 66, rotY: -Math.PI * 0.5 },
      { x: -122, z: 90, rotY: Math.PI * 0.5 },
      { x: -122, z: -20, rotY: 0 },
      { x: -60, z: -18, rotY: 0 },
      { x: -44, z: -2, rotY: Math.PI },
      { x: 58, z: -18, rotY: 0 },
      { x: 92, z: -2, rotY: Math.PI },
      { x: -44, z: 70, rotY: 0 }
    ];
    for (const sl of signalLocations) {
      this.totalDestructibleRecipes += 1;
      this._addChunkRecipeAt(sl.x, sl.z, () => {
        const chunk = this.getChunkAt(sl.x, sl.z);
        const mesh = this._buildTrafficLightMesh(sl.x, sl.z, sl.rotY);
        chunk.streetGroup.add(mesh);
        this.registerDestructibleBuilding(mesh, sl.x, sl.z, 3.0, 3.0, 9.0, '交差点信号機', 60, {
          climbable: false,
          gpReward: 400
        });
      });
    }

    // 3. 道路案内青看板（NEARチャンクの streetGroup に登録）
    const roadSigns = [
      { x: -52, z: -26, title: '↑上野公園 Ueno', sub: '←新宿 Shinjuku  東京スカイツリー→' },
      { x: -112, z: 46, title: '↑渋谷スクランブル', sub: '←東京タワー  新宿都庁↓' },
      { x: 40, z: 68, title: '↑レインボーブリッジ', sub: 'お台場海浜公園・東京湾岸→' },
      { x: 88, z: -18, title: '↑東京スカイツリー', sub: '隅田川・浅草・押上エリア' }
    ];
    for (const rs of roadSigns) {
      this.totalDestructibleRecipes += 1;
      this._addChunkRecipeAt(rs.x, rs.z, () => {
        const chunk = this.getChunkAt(rs.x, rs.z);
        const mesh = this._buildRoadGuideSignMesh(rs.x, rs.z, rs.title, rs.sub);
        chunk.streetGroup.add(mesh);
        this.registerDestructibleBuilding(mesh, rs.x, rs.z, 12.0, 2.5, 11.0, `道路案内看板(${rs.title})`, 70, {
          climbable: false,
          gpReward: 450
        });
      });
    }

    // 4. 自動販売機（NEARチャンクの streetGroup に登録）
    const vendingSpots = [
      { x: 88, z: 4.5, rotY: 0, color: '#dc2626' },
      { x: 91, z: 4.5, rotY: 0, color: '#2563eb' },
      { x: 118, z: 24, rotY: Math.PI * 0.5, color: '#dc2626' },
      { x: -96, z: 48, rotY: -Math.PI * 0.5, color: '#16a34a' },
      { x: -96, z: 51, rotY: -Math.PI * 0.5, color: '#dc2626' },
      { x: -98, z: -56, rotY: 0, color: '#2563eb' },
      { x: -14, z: 16, rotY: 0, color: '#dc2626' },
      { x: 126, z: 138, rotY: Math.PI * 0.5, color: '#0284c7' }
    ];
    for (const vs of vendingSpots) {
      this.totalDestructibleRecipes += 1;
      this._addChunkRecipeAt(vs.x, vs.z, () => {
        const chunk = this.getChunkAt(vs.x, vs.z);
        const mesh = this._buildVendingMachineMesh(vs.x, vs.z, vs.rotY, vs.color);
        chunk.streetGroup.add(mesh);
        this.registerDestructibleBuilding(mesh, vs.x, vs.z, 2.4, 2.0, 4.2, '自動販売機', 50, {
          climbable: false,
          gpReward: 350
        });
      });
    }

    // 5. ベンチ（上野公園・隅田川・お台場・渋谷）
    const benchSpots = [
      { x: -6, z: -72, rotY: 0 },
      { x: 16, z: -64, rotY: -Math.PI * 0.25 },
      { x: 62, z: -45, rotY: Math.PI * 0.5 },
      { x: 62, z: -25, rotY: Math.PI * 0.5 },
      { x: 122, z: 122, rotY: 0 },
      { x: -92, z: 98, rotY: -Math.PI * 0.5 }
    ];
    for (const bs of benchSpots) {
      this.totalDestructibleRecipes += 1;
      this._addChunkRecipeAt(bs.x, bs.z, () => {
        const chunk = this.getChunkAt(bs.x, bs.z);
        const mesh = this._buildBenchMesh(bs.x, bs.z, bs.rotY);
        chunk.streetGroup.add(mesh);
        this.registerDestructibleBuilding(mesh, bs.x, bs.z, 3.6, 1.8, 1.8, '公園ベンチ', 45, {
          climbable: false,
          gpReward: 300
        });
      });
    }
  }

  /**
   * 成長段階連動：微小サイズ時（Stage 1〜2）に近距離チャンクのミクロディテールを濃くする高密度ミクロ層を登録
   */
  _registerDenseMicroDetailsForAllChunks() {
    for (const chunk of this.chunks) {
      chunk.nearRecipes.push(() => {
        // 微小昆虫（Stage 1〜2）の視点で地面がスカスカにならないよう、各チャンク内に高密度ミクロクラスタ（クローバー・小石・草・朝露）を生成
        const bladeCount = 26;
        const bladeInst = new THREE.InstancedMesh(
          this.shared.bladeGeo,
          this.shared.bladeMat2,
          bladeCount
        );
        const cloverInst = new THREE.InstancedMesh(
          this.shared.cloverGeo,
          this.shared.cloverMat,
          18
        );
        const pebbleInst = new THREE.InstancedMesh(
          this.shared.crumbGeo,
          this.shared.pebbleMat,
          14
        );

        const dummy = new THREE.Object3D();
        const seedBase = chunk.cx * 31 + chunk.cz * 97;

        for (let i = 0; i < bladeCount; i++) {
          const rx = Math.sin(seedBase + i * 17.3) * (CHUNK_GRID.chunkWidth * 0.44);
          const rz = Math.cos(seedBase + i * 29.7) * (CHUNK_GRID.chunkDepth * 0.44);
          const wx = chunk.centerX + rx;
          const wz = chunk.centerZ + rz;
          // 水域（隅田川・東京湾）上は除外
          if ((wx > 65 && wx < 85 && wz < 60) || (wx > 48 && wz > 56 && !(wx > 92 && wz > 112))) {
            dummy.scale.setScalar(0);
          } else {
            dummy.position.set(wx, 0, wz);
            dummy.rotation.set(0, i * 1.3, ((i % 3) - 1) * 0.2);
            dummy.scale.set(0.85, 0.55 + (i % 4) * 0.22, 0.85);
          }
          dummy.updateMatrix();
          bladeInst.setMatrixAt(i, dummy.matrix);
        }

        for (let i = 0; i < 18; i++) {
          const rx = Math.sin(seedBase + i * 43.1) * (CHUNK_GRID.chunkWidth * 0.42);
          const rz = Math.cos(seedBase + i * 61.9) * (CHUNK_GRID.chunkDepth * 0.42);
          const wx = chunk.centerX + rx;
          const wz = chunk.centerZ + rz;
          if ((wx > 65 && wx < 85 && wz < 60) || (wx > 48 && wz > 56 && !(wx > 92 && wz > 112))) {
            dummy.scale.setScalar(0);
          } else {
            dummy.position.set(wx, 0.08, wz);
            dummy.rotation.set(0, i * 0.9, 0);
            dummy.scale.setScalar(0.8 + (i % 3) * 0.35);
          }
          dummy.updateMatrix();
          cloverInst.setMatrixAt(i, dummy.matrix);
        }

        for (let i = 0; i < 14; i++) {
          const rx = Math.sin(seedBase + i * 71.3) * (CHUNK_GRID.chunkWidth * 0.45);
          const rz = Math.cos(seedBase + i * 89.1) * (CHUNK_GRID.chunkDepth * 0.45);
          const wx = chunk.centerX + rx;
          const wz = chunk.centerZ + rz;
          dummy.position.set(wx, 0.12, wz);
          dummy.rotation.set(i, i * 1.7, 0);
          const s = 0.45 + (i % 3) * 0.3;
          dummy.scale.set(s, s * 0.65, s * 1.1);
          dummy.updateMatrix();
          pebbleInst.setMatrixAt(i, dummy.matrix);
        }

        bladeInst.instanceMatrix.needsUpdate = true;
        cloverInst.instanceMatrix.needsUpdate = true;
        pebbleInst.instanceMatrix.needsUpdate = true;

        chunk.denseMicroGroup.add(bladeInst);
        chunk.denseMicroGroup.add(cloverInst);
        chunk.denseMicroGroup.add(pebbleInst);
      });
    }
  }

  _buildBenchMesh(x, z, rotY = 0) {
    const benchGroup = new THREE.Group();
    benchGroup.position.set(x, 0, z);
    benchGroup.rotation.y = rotY;
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.7 });
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x222222, metalness: 0.6 });
    const seat = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.35, 2.6), woodMat);
    seat.position.y = 2.0;
    seat.castShadow = true;
    benchGroup.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(8.2, 2.1, 0.3), woodMat);
    back.position.set(0, 3.2, -1.15);
    benchGroup.add(back);
    for (const lx of [-3.4, 3.4]) {
      for (const lz of [-0.95, 0.95]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.0, 0.32), ironMat);
        leg.position.set(lx, 1.0, lz);
        benchGroup.add(leg);
      }
    }
    return benchGroup;
  }

  _buildTrafficLightMesh(x, z, rotY = 0) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = rotY;

    const poleMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.6, roughness: 0.35 });
    const boxMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 9.5, 8), poleMat);
    pole.position.y = 4.75;
    pole.castShadow = true;
    group.add(pole);

    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 4.6, 8), poleMat);
    arm.rotation.z = Math.PI * 0.5;
    arm.position.set(2.2, 8.8, 0);
    group.add(arm);

    const housing = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.85, 0.85), boxMat);
    housing.position.set(3.2, 8.8, 0);
    group.add(housing);

    const lampColors = [0xef4444, 0xfacc15, 0x22c55e];
    for (let i = 0; i < 3; i++) {
      const lamp = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 8, 8),
        new THREE.MeshBasicMaterial({ color: lampColors[i] })
      );
      lamp.position.set(2.45 + i * 0.75, 8.8, 0.42);
      group.add(lamp);
    }
    return group;
  }

  _buildRoadGuideSignMesh(x, z, title, sub) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    const poleMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.6, roughness: 0.3 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.32, 11.5, 8), poleMat);
    pole.position.set(-6.5, 5.75, 0);
    group.add(pole);

    const signTex = this.textures.createSignboardTexture(title, sub, '#1d4ed8', '#ffffff', '#93c5fd');
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(10.5, 3.6, 0.25),
      new THREE.MeshBasicMaterial({ map: signTex })
    );
    board.position.set(-1.2, 10.2, 0);
    group.add(board);
    return group;
  }

  _buildVendingMachineMesh(x, z, rotY = 0, brandColor = '#dc2626') {
    const vmGroup = new THREE.Group();
    vmGroup.position.set(x, 0, z);
    vmGroup.rotation.y = rotY;

    const frontTex = this.textures.getVendingMachineTexture(brandColor);
    const sideMat = new THREE.MeshStandardMaterial({ color: brandColor, roughness: 0.4, metalness: 0.2 });
    const frontMat = new THREE.MeshStandardMaterial({
      map: frontTex,
      emissive: 0x222222,
      roughness: 0.3
    });

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 4.2, 1.5),
      [sideMat, sideMat, sideMat, sideMat, frontMat, sideMat]
    );
    body.position.y = 2.1;
    body.castShadow = true;
    vmGroup.add(body);
    return vmGroup;
  }

  /**
   * 国土交通省 PLATEAU 3D都市モデル（東京都6区）＆ OpenStreetMap のローカル同梱データを読み込み、
   * 遠景スカイライン用の簡易ビル群として skylineGroup に配置（常時低LODで東京のスカイラインを維持）
   */
  async _loadPlateauAndOsmOpenData() {
    try {
      const res = await fetch('./assets/data/tokyo_open_data.json');
      if (!res.ok) return;
      const openData = await res.json();

      const wardOffsets = {
        shinjuku: { baseX: -145, baseZ: -105 },
        shibuya: { baseX: -145, baseZ: 95 },
        minato: { baseX: -25, baseZ: 95 },
        taito: { baseX: -15, baseZ: -145 },
        sumida: { baseX: 135, baseZ: -115 },
        koto: { baseX: 145, baseZ: 155 }
      };

      const blocks = [];
      for (const [wardKey, wardInfo] of Object.entries(openData.plateauWards || {})) {
        const off = wardOffsets[wardKey];
        if (!off || !wardInfo.samples) continue;
        wardInfo.samples.slice(0, 8).forEach((s, idx) => {
          const angle = (idx / 8) * Math.PI * 2;
          const rad = 22 + (idx % 3) * 14;
          const bx = off.baseX + Math.cos(angle) * rad;
          const bz = off.baseZ + Math.sin(angle) * rad;
          if (Math.abs(bx) > 158 || Math.abs(bz) > 152) {
            const h = Math.min(72, Math.max(14, s.height * 0.28));
            blocks.push({ x: bx, z: bz, w: 14 + (idx % 3) * 4, h, d: 14 + ((idx + 1) % 3) * 4 });
          }
        });
      }

      if (blocks.length === 0) return;

      const bldgGeo = new THREE.BoxGeometry(1, 1, 1);
      bldgGeo.translate(0, 0.5, 0);
      const bldgMat = new THREE.MeshStandardMaterial({
        map: this.textures.getBuildingFacadeTexture('shinjuku_glass', 1, 2),
        color: 0x94a3b8,
        roughness: 0.45,
        metalness: 0.35
      });

      const instMesh = new THREE.InstancedMesh(bldgGeo, bldgMat, blocks.length);
      const dummy = new THREE.Object3D();
      blocks.forEach((b, i) => {
        dummy.position.set(b.x, 0, b.z);
        dummy.scale.set(b.w, b.h, b.d);
        dummy.updateMatrix();
        instMesh.setMatrixAt(i, dummy.matrix);
        const hp = Math.round(120 + b.h * 2.2);
        this.totalDestructibleRecipes += 1;
        this.registerDestructibleBuilding(
          instMesh,
          b.x,
          b.z,
          b.w,
          b.d,
          b.h,
          `都心PLATEAU高層ビル#${i + 1}`,
          hp,
          {
            climbable: true,
            instancedMesh: instMesh,
            instanceIndex: i,
            baseMatrixParams: { x: b.x, z: b.z, w: b.w, h: b.h, d: b.d },
            gpReward: 1600
          }
        );
      });
      instMesh.instanceMatrix.needsUpdate = true;
      this.skylineGroup.add(instMesh);
    } catch (_) {
      // オフライン環境でもフォールバック済み
    }
  }

  /**
   * 成長段階と体長スケールから、ヒステリシス付きのチャンク具体化半径（チャンク単位）を算出
   * - 微小サイズ時（Stage 1〜2）は半径を絞り（Near 1.35〜1.50）、近傍のミクロディテール密度を高める
   * - 巨大化時（Stage 4〜6）は視点が高くなるため、Nearを適度に広げつつ遠景のMid（低LOD）半径を大きく広げる
   */
  _computeStreamingRadiiForGrowth(playerWorldScale = 0.46, playerStage = 1) {
    const stageFactor = Math.min(6, Math.max(0, playerStage - 1));
    const scaleBonus = Math.min(0.35, Math.max(0, (playerWorldScale - 0.46) * 0.025));

    // 無限巨大化(Stage 7)でもチャンク爆発によるDrawCalls過多を防ぐため上限を適正化（遠景はskylineGroupで維持）
    const nearIn = Number(Math.min(2.15, 1.35 + stageFactor * 0.10 + scaleBonus).toFixed(2));
    const nearOut = Number((nearIn + 0.65).toFixed(2));
    const midIn = Number(Math.min(3.55, 2.25 + stageFactor * 0.20 + scaleBonus * 1.4).toFixed(2));
    const midOut = Number((midIn + 0.75).toFixed(2));

    this.currentRadii = { nearIn, nearOut, midIn, midOut };
    return this.currentRadii;
  }

  /**
   * 単一チャンクのターゲット状態 ('FAR' | 'MID' | 'NEAR') を適用（遅延生成レシピの実行＋表示切替）
   */
  _applyChunkState(chunk, newState, playerWorldScale = 0.46, playerStage = 1) {
    // 1. 必要なジオメトリレシピが未構築なら遅延生成する
    if ((newState === 'MID' || newState === 'NEAR') && !chunk.builtMid) {
      for (const fn of chunk.midRecipes) fn();
      chunk.builtMid = true;
      chunk.meshCountMid = this._countGroupMeshes(chunk.midLodGroup);
      this.streamingStats.builtMidChunks++;
    }
    if (newState === 'NEAR' && !chunk.builtNear) {
      for (const fn of chunk.nearRecipes) fn();
      chunk.builtNear = true;
      chunk.meshCountNearBase =
        this._countGroupMeshes(chunk.nearGroup) +
        this._countGroupMeshes(chunk.streetGroup);
      chunk.meshCountMicro = this._countGroupMeshes(chunk.microGroup);
      chunk.meshCountDenseMicro = this._countGroupMeshes(chunk.denseMicroGroup);
      this.streamingStats.builtNearChunks++;
    }

    chunk.state = newState;

    const showMicro = playerWorldScale <= 2.4;
    const showDenseMicro = playerStage <= 2 && playerWorldScale <= 1.25;

    if (newState === 'NEAR') {
      // 近距離チャンク（LOD0）：フルディテール表示、遠景スカイライン重複プロキシは非表示
      chunk.nearGroup.visible = true;
      chunk.midLodGroup.visible = true; // 道路白線・簡易補完用
      chunk.streetGroup.visible = true;
      chunk.microGroup.visible = showMicro;
      chunk.denseMicroGroup.visible = showDenseMicro;
      for (const proxy of chunk.skylineProxies) {
        proxy.visible = false;
      }
    } else if (newState === 'MID') {
      // 中距離チャンク（LOD1）：小物・ミクロを非表示にし、簡易建物・低LOD樹木のみ表示
      chunk.nearGroup.visible = false;
      chunk.midLodGroup.visible = true;
      chunk.streetGroup.visible = false;
      chunk.microGroup.visible = false;
      chunk.denseMicroGroup.visible = false;
      for (const proxy of chunk.skylineProxies) {
        proxy.visible = !proxy.userData?.collapsed;
      }
    } else {
      // 遠距離チャンク（LOD2 / FAR）：チャンク固有オブジェクトをすべて非表示（ランドマーク低LODのみ常時表示）
      chunk.nearGroup.visible = false;
      chunk.midLodGroup.visible = false;
      chunk.streetGroup.visible = false;
      chunk.microGroup.visible = false;
      chunk.denseMicroGroup.visible = false;
      for (const proxy of chunk.skylineProxies) {
        proxy.visible = !proxy.userData?.collapsed;
      }
    }
  }

  /**
   * 初期スポーン時またはリスポーン時に、プレイヤー直下のチャンクだけ即座に具体化し、残りは非同期キューに任せる
   */
  primeChunksAt(x, z, playerWorldScale = 0.46, playerStage = 1) {
    this._computeStreamingRadiiForGrowth(playerWorldScale, playerStage);
    const center = this.worldToChunkCoords(x, z);
    for (const chunk of this.chunks) {
      const dist = Math.hypot(chunk.cx - center.cx, chunk.cz - center.cz);
      if (dist <= 1.1) {
        chunk.targetState = 'NEAR';
        this._applyChunkState(chunk, 'NEAR', playerWorldScale, playerStage);
      } else if (dist <= 2.2) {
        chunk.targetState = 'MID';
        this._applyChunkState(chunk, 'MID', playerWorldScale, playerStage);
      }
    }
    this._refreshStreamingStats(playerWorldScale, playerStage);
  }

  /**
   * チャンクストリーミング＆LOD更新 (updateLOD へのラッパー)
   */
  update(...args) {
    if (typeof args[0] === 'number') {
      return this.updateLOD(...args);
    }
    const pos = args[0];
    const vel = args[2] || null;
    const scale = typeof args[4] === 'number' ? args[4] : 1.0;
    const stage = typeof args[5] === 'number' ? args[5] : 1;
    return this.updateLOD(scale, pos, vel, stage);
  }

  /**
   * 毎フレーム呼ばれる GTA方式チャンクストリーミング＆LOD更新
   * - 移動速度・方向から進行方向のチャンクを先読み（プリフェッチ）
   * - ヒステリシス判定で境界のチラつきを防止
   * - 1フレーム最大2チャンク（または 2.0ms 以内）に分散処理してカクつきを防止
   */
  updateLOD(playerWorldScale, playerPos, playerVelocity = null, playerStage = 1) {
    // 水面UVアニメーション＆崩壊アニメーション更新
    this.textures.updateAnimations(0.016);
    this._updateCollapsingAnimations(0.016);

    // 1. 成長段階・体長スケールに応じたヒステリシス半径の更新
    const radii = this._computeStreamingRadiiForGrowth(playerWorldScale, playerStage);

    // 2. プレイヤーの移動方向・速度から先読み（Lookahead）座標を算出
    const vx = playerVelocity ? playerVelocity.x : 0;
    const vz = playerVelocity ? playerVelocity.z : 0;
    const speed = Math.hypot(vx, vz);

    // 先読み時間 1.65 秒（最大1.35チャンク分まで前方を先読み）
    const lookaheadSeconds = 1.65;
    const maxLookaheadDist = CHUNK_GRID.chunkWidth * 1.35;
    let offsetX = vx * lookaheadSeconds;
    let offsetZ = vz * lookaheadSeconds;
    const offsetLen = Math.hypot(offsetX, offsetZ);
    if (offsetLen > maxLookaheadDist && offsetLen > 0.001) {
      offsetX = (offsetX / offsetLen) * maxLookaheadDist;
      offsetZ = (offsetZ / offsetLen) * maxLookaheadDist;
    }

    const lookaheadX = THREE.MathUtils.clamp(playerPos.x + offsetX, WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX);
    const lookaheadZ = THREE.MathUtils.clamp(playerPos.z + offsetZ, WORLD_BOUNDS.minZ, WORLD_BOUNDS.maxZ);

    const curCoord = this.worldToChunkCoords(playerPos.x, playerPos.z);
    const lookCoord = this.worldToChunkCoords(lookaheadX, lookaheadZ);
    this.streamingStats.activeChunkX = curCoord.cx;
    this.streamingStats.activeChunkZ = curCoord.cz;
    this.streamingStats.lookaheadChunkX = lookCoord.cx;
    this.streamingStats.lookaheadChunkZ = lookCoord.cz;
    this.streamingStats.lookaheadWorldX = lookaheadX;
    this.streamingStats.lookaheadWorldZ = lookaheadZ;
    this.streamingStats.radii = { ...radii };

    const dirX = speed > 0.5 ? vx / speed : 0;
    const dirZ = speed > 0.5 ? vz / speed : 0;

    // 3. 全64チャンクに対してヒステリシス＆先読み付きの目標ステートを判定
    const showMicro = playerWorldScale <= 2.4;
    const showDenseMicro = playerStage <= 2 && playerWorldScale <= 1.25;
    this.streamingStats.denseMicroActive = showDenseMicro;

    for (let i = 0; i < this.chunks.length; i++) {
      const chunk = this.chunks[i];

      // 現在位置からのチャンク距離
      const dx = (chunk.centerX - playerPos.x) / CHUNK_GRID.chunkWidth;
      const dz = (chunk.centerZ - playerPos.z) / CHUNK_GRID.chunkDepth;
      const distCurrent = Math.hypot(dx, dz);

      // 先読み位置からのチャンク距離
      const ldx = (chunk.centerX - lookaheadX) / CHUNK_GRID.chunkWidth;
      const ldz = (chunk.centerZ - lookaheadZ) / CHUNK_GRID.chunkDepth;
      const distLookahead = Math.hypot(ldx, ldz);

      // 進行方向との内積（前方チャンクほど先読み距離を優先して早めに具体化）
      let dot = 0;
      if (speed > 0.5 && distCurrent > 0.01) {
        dot = (dx * dirX + dz * dirZ) / distCurrent;
      }

      // 昇格（具体化）判定には先読み距離をブレンド、降格（破棄）判定には現在距離を使用して後方の早すぎる消失を防ぐ
      const distForPromote = dot > 0.15
        ? Math.min(distCurrent, distLookahead * (1.0 - 0.18 * dot))
        : Math.min(distCurrent, (distCurrent + distLookahead) * 0.5);
      const distForDemote = distCurrent;

      // ヒステリシス付き3段階ステートマシン (NEAR / MID / FAR)
      const basisState = chunk.targetState;
      let desiredState = basisState;

      if (basisState === 'FAR') {
        if (distForPromote <= radii.nearIn) {
          desiredState = 'NEAR';
        } else if (distForPromote <= radii.midIn) {
          desiredState = 'MID';
        }
      } else if (basisState === 'MID') {
        if (distForPromote <= radii.nearIn) {
          desiredState = 'NEAR';
        } else if (distForDemote > radii.midOut) {
          desiredState = 'FAR';
        }
      } else if (basisState === 'NEAR') {
        if (distForDemote > radii.nearOut) {
          desiredState = distForDemote <= radii.midOut ? 'MID' : 'FAR';
        }
      }

      if (desiredState !== chunk.targetState) {
        chunk.targetState = desiredState;
        // 優先度計算：進行方向のNEAR具体化 ＞ 周囲のNEAR具体化 ＞ MID具体化 ＞ FAR非表示化
        const stateWeight = desiredState === 'NEAR' ? 100 : desiredState === 'MID' ? 50 : 10;
        const forwardBonus = dot > 0 ? dot * 25 : 0;
        chunk.priority = stateWeight + forwardBonus - distForPromote * 6;

        if (!chunk.queued) {
          chunk.queued = true;
          this.streamingQueue.push(chunk);
        }
      } else if (chunk.state === 'NEAR') {
        // 既にNEAR表示中のチャンクでも、プレイヤーの成長段階変化に合わせてミクロ層表示フラグを同期
        chunk.microGroup.visible = showMicro;
        chunk.denseMicroGroup.visible = showDenseMicro;
      }
    }

    // 4. 非同期フレーム分散処理キュー：1フレーム最大2チャンク（かつ2.0msバジェット内）ずつ具体化/破棄を実行
    let processed = 0;
    if (this.streamingQueue.length > 0) {
      this.streamingQueue.sort((a, b) => b.priority - a.priority);
      const frameStart = performance.now();
      const maxOpsPerFrame = 2;
      const maxFrameBudgetMs = 2.0;

      while (this.streamingQueue.length > 0 && processed < maxOpsPerFrame) {
        const chunk = this.streamingQueue.shift();
        chunk.queued = false;
        if (chunk.state !== chunk.targetState) {
          this._applyChunkState(chunk, chunk.targetState, playerWorldScale, playerStage);
          processed++;
        }
        if (performance.now() - frameStart >= maxFrameBudgetMs) {
          break;
        }
      }
    }
    this.streamingStats.processedThisFrame = processed;
    this.streamingStats.queueLength = this.streamingQueue.length;

    // 5. フォグ距離の動的スケーリング（巨大化するほど東京全域のランドマークまで見渡せる）
    if (this.scene.fog) {
      this.scene.fog.near = 65 + playerWorldScale * 16;
      this.scene.fog.far = 240 + playerWorldScale * 42;
    }

    // 6. 屋内・地下・車内・パイプ内にいるとき天井を半透明化してカメラ視界を確保
    for (const roofItem of this.cutawayRoofs) {
      const b = roofItem.bounds;
      const inside =
        playerPos.x >= b.minX &&
        playerPos.x <= b.maxX &&
        playerPos.z >= b.minZ &&
        playerPos.z <= b.maxZ &&
        playerPos.y <= b.maxY;
      if (roofItem.mesh.material) {
        roofItem.mesh.material.transparent = true;
        roofItem.mesh.material.opacity = inside ? 0.18 : 0.95;
      }
    }

    this._refreshStreamingStats(playerWorldScale, playerStage);
  }

  _refreshStreamingStats() {
    let near = 0;
    let mid = 0;
    let far = 0;
    let visibleMeshes = 18; // baseTerrainGroup 固定メッシュ数

    for (let i = 0; i < this.chunks.length; i++) {
      const ch = this.chunks[i];
      if (ch.state === 'NEAR') {
        near++;
        visibleMeshes += ch.meshCountNearBase + ch.meshCountMid;
        if (ch.microGroup.visible) visibleMeshes += ch.meshCountMicro;
        if (ch.denseMicroGroup.visible) visibleMeshes += ch.meshCountDenseMicro;
      } else if (ch.state === 'MID') {
        mid++;
        visibleMeshes += ch.meshCountMid;
      } else {
        far++;
      }
    }

    let skylineVis = 0;
    this.skylineGroup.traverse((obj) => {
      if ((obj.isMesh || obj.isInstancedMesh) && obj.visible) {
        skylineVis++;
      }
    });

    this.streamingStats.nearChunks = near;
    this.streamingStats.midChunks = mid;
    this.streamingStats.farChunks = far;
    this.streamingStats.visibleSkylineMeshes = skylineVis;
    this.streamingStats.visibleMeshes = visibleMeshes + skylineVis;
  }

  /**
   * 空間分割バケット（チャンク単位）へ建造物を登録（毎フレーム全件走査を回避）
   */
  _addToChunkBuckets(bucketMap, item, pad = 6) {
    const cMin = this.worldToChunkCoords(item.minX - pad, item.minZ - pad);
    const cMax = this.worldToChunkCoords(item.maxX + pad, item.maxZ + pad);
    for (let cz = cMin.cz; cz <= cMax.cz; cz++) {
      for (let cx = cMin.cx; cx <= cMax.cx; cx++) {
        const key = `${cx}_${cz}`;
        let list = bucketMap.get(key);
        if (!list) {
          list = [];
          bucketMap.set(key, list);
        }
        list.push(item);
      }
    }
  }

  /**
   * 指定座標と半径が交差するチャンクバケットから候補建造物のみを取得
   */
  _queryChunkBuckets(bucketMap, x, z, radius) {
    const cMin = this.worldToChunkCoords(x - radius, z - radius);
    const cMax = this.worldToChunkCoords(x + radius, z + radius);
    this._buildingQueryStamp++;
    const stamp = this._buildingQueryStamp;
    const result = [];
    for (let cz = cMin.cz; cz <= cMax.cz; cz++) {
      for (let cx = cMin.cx; cx <= cMax.cx; cx++) {
        const list = bucketMap.get(`${cx}_${cz}`);
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const item = list[i];
          if (item._queryStamp !== stamp) {
            item._queryStamp = stamp;
            result.push(item);
          }
        }
      }
    }
    return result;
  }

  /**
   * 登攀可能建造物レジストリ登録 (§2-2)
   */
  registerClimbableBuilding(mesh, x, z, width, depth, height, name = 'Building') {
    const halfW = width * 0.5;
    const halfD = depth * 0.5;
    const item = {
      mesh,
      x,
      z,
      width,
      depth,
      height,
      name,
      minX: x - halfW,
      maxX: x + halfW,
      minZ: z - halfD,
      maxZ: z + halfD,
      roofY: height,
      _queryStamp: 0
    };
    this.climbableBuildings.push(item);
    this._addToChunkBuckets(this.climbableBuckets, item);
    return item;
  }

  /**
   * 登攀可能樹木レジストリ登録 (§2-2)
   */
  registerClimbableTree(trunkMesh, x, z, trunkRadius, height, canopyY, canopyRadius, name = 'Tree') {
    const item = {
      trunkMesh,
      x,
      z,
      trunkRadius,
      height,
      canopyY,
      canopyRadius,
      name
    };
    this.climbableTrees.push(item);
    return item;
  }

  /**
   * 破壊可能建造物レジストリ登録 (§5-2 / FIX_1121 全ビル＋ランドマーク対応)
   */
  registerDestructibleBuilding(mesh, x, z, width, depth, height, name = 'Building', hp = 100, options = {}) {
    const halfW = width * 0.5;
    const halfD = depth * 0.5;
    const isInstanced = !!options.instancedMesh;
    const isGroupPivotBase = !isInstanced && (mesh.isGroup || mesh.position.y < height * 0.25);
    const item = {
      id: this._nextDestructibleId++,
      mesh,
      x,
      z,
      width,
      depth,
      height,
      name,
      hp,
      maxHp: hp,
      state: 'pristine', // 'pristine' | 'cracked' | 'collapsed'
      isLandmark: !!options.isLandmark,
      gpReward: options.gpReward || (options.isLandmark ? 2800 : 1400),
      hitCount: 0,
      minX: x - halfW,
      maxX: x + halfW,
      minZ: z - halfD,
      maxZ: z + halfD,
      roofY: height,
      isGroupPivotBase,
      initialScaleY: isInstanced ? 1 : mesh.scale.y,
      initialPosX: isInstanced ? x : mesh.position.x,
      initialPosY: isInstanced ? 0 : mesh.position.y,
      initialPosZ: isInstanced ? z : mesh.position.z,
      initialRotX: isInstanced ? 0 : mesh.rotation.x,
      initialRotZ: isInstanced ? 0 : mesh.rotation.z,
      instancedMesh: options.instancedMesh || null,
      instanceIndex: options.instanceIndex ?? -1,
      baseMatrixParams: options.baseMatrixParams || null,
      _queryStamp: 0
    };
    this.destructibleBuildings.push(item);
    this._addToChunkBuckets(this.destructibleBuckets, item);
    if (options.climbable !== false) {
      this.climbableBuildings.push(item);
      this._addToChunkBuckets(this.climbableBuckets, item);
    }
    return item;
  }

  /**
   * 崩壊した建物に対応する低LOD / 遠景スカイラインプロキシも同時に非表示化
   */
  _hideLinkedProxiesForBuilding(b) {
    const matchRadius = Math.max(12, Math.max(b.width, b.depth) * 0.55);
    for (const meta of this._skylineProxiesMeta) {
      if (meta.obj.userData?.collapsed) continue;
      if (Math.hypot(meta.x - b.x, meta.z - b.z) <= matchRadius) {
        meta.obj.userData.collapsed = true;
        meta.obj.visible = false;
      }
    }
    for (const meta of this._midLodBuildingsMeta) {
      if (meta.obj.userData?.collapsed) continue;
      if (Math.hypot(meta.x - b.x, meta.z - b.z) <= matchRadius) {
        meta.obj.userData.collapsed = true;
        meta.obj.visible = false;
      }
    }
  }

  /**
   * InstancedMesh（PLATEAUビル等）の個別インスタンスを変形・崩壊反映
   */
  _updateInstancedBuildingTransform(b, scaleYMult, rotX, rotZ, yOffset) {
    if (!b.instancedMesh || b.instanceIndex < 0 || !b.baseMatrixParams) return;
    const p = b.baseMatrixParams;
    const dummy = new THREE.Object3D();
    dummy.position.set(p.x, yOffset, p.z);
    dummy.rotation.set(rotX, 0, rotZ);
    dummy.scale.set(p.w, Math.max(0.5, p.h * scaleYMult), p.d);
    dummy.updateMatrix();
    b.instancedMesh.setMatrixAt(b.instanceIndex, dummy.matrix);
    b.instancedMesh.instanceMatrix.needsUpdate = true;
  }

  /**
   * 崩壊中建造物の滑らかな倒壊・沈降アニメーション更新
   */
  _updateCollapsingAnimations(dt) {
    if (this._collapsingAnimations.length === 0) return;
    for (let i = this._collapsingAnimations.length - 1; i >= 0; i--) {
      const anim = this._collapsingAnimations[i];
      anim.elapsed += dt;
      const t = Math.min(1, anim.elapsed / anim.duration);
      const ease = 1 - Math.pow(1 - t, 3);
      const b = anim.building;

      if (b.instancedMesh) {
        const sy = THREE.MathUtils.lerp(anim.startScaleY, anim.targetScaleY, ease);
        const rx = THREE.MathUtils.lerp(anim.startRotX, anim.targetRotX, ease);
        const rz = THREE.MathUtils.lerp(anim.startRotZ, anim.targetRotZ, ease);
        const py = THREE.MathUtils.lerp(anim.startPosY, anim.targetPosY, ease);
        this._updateInstancedBuildingTransform(b, sy, rx, rz, py);
      } else {
        b.mesh.rotation.x = THREE.MathUtils.lerp(anim.startRotX, anim.targetRotX, ease);
        b.mesh.rotation.z = THREE.MathUtils.lerp(anim.startRotZ, anim.targetRotZ, ease);
        b.mesh.scale.y = THREE.MathUtils.lerp(anim.startScaleY, anim.targetScaleY, ease);
        b.mesh.position.x = THREE.MathUtils.lerp(anim.startPosX, anim.targetPosX, ease);
        b.mesh.position.y = THREE.MathUtils.lerp(anim.startPosY, anim.targetPosY, ease);
      }

      if (t >= 1) {
        this._collapsingAnimations.splice(i, 1);
      }
    }
  }

  /**
   * プレイヤー位置における壁面・樹木接触の判定 (§2-2・空間バケット最適化)
   */
  getClimbableAt(x, z, y, playerWorldScale = 0.5) {
    const margin = 0.95 + playerWorldScale * 0.65;
    // 1. 建造物の壁面判定（近傍チャンクバケットのみ走査）
    const nearbyBuildings = this._queryChunkBuckets(this.climbableBuckets, x, z, margin + 2);
    for (const b of nearbyBuildings) {
      if (b.state === 'collapsed') continue;
      const dx = Math.max(0, Math.abs(x - b.x) - b.width * 0.5);
      const dz = Math.max(0, Math.abs(z - b.z) - b.depth * 0.5);
      const dist = Math.hypot(dx, dz);
      if (dist <= margin && y < b.roofY + 0.3) {
        return {
          type: 'building',
          building: b,
          roofY: b.roofY,
          height: b.height,
          dist
        };
      }
    }

    // 2. 樹木の幹判定
    for (const t of this.climbableTrees) {
      const dist = Math.hypot(x - t.x, z - t.z);
      if (Math.abs(dist - t.trunkRadius) <= margin && y < t.canopyY + 0.5) {
        return {
          type: 'tree',
          tree: t,
          roofY: t.canopyY,
          height: t.height,
          canopyY: t.canopyY,
          dist
        };
      }
    }

    return null;
  }

  /**
   * 建造物への攻撃判定と破壊状態更新 (§5-2 / FIX_1121 空間バケット走査＋全ビル＆ランドマーク崩壊対応)
   */
  attackBuildingAt(pos, radius, damage, attackType = 'charge', speciesId = 'beetle', soundManager = null, juiceManager = null, filterFn = null) {
    const hits = [];
    const candidates = this._queryChunkBuckets(this.destructibleBuckets, pos.x, pos.z, radius + 4);

    for (const b of candidates) {
      if (b.state === 'collapsed') continue;
      if (filterFn && !filterFn(b)) continue;

      // 正確な矩形AABB〜点距離（長大な駅ビル・橋梁・高層ビルでも全周から確実にヒット）
      const dx = Math.max(0, Math.abs(pos.x - b.x) - b.width * 0.5);
      const dz = Math.max(0, Math.abs(pos.z - b.z) - b.depth * 0.5);
      const edgeDist = Math.hypot(dx, dz);

      if (edgeDist <= radius) {
        b.hp -= damage;
        b.hitCount++;

        if (b.hp <= 0 && b.state !== 'collapsed') {
          b.state = 'collapsed';
          b.hp = 0;
          this._hideLinkedProxiesForBuilding(b);

          // 能力種別・ピボット位置に応じた崩壊目標姿勢を計算
          const isSlash = speciesId === 'mantis' || attackType === 'slice' || attackType === 'slash';
          const isDive = speciesId === 'dragonfly' || attackType === 'dive';
          const collapseSign = (b.x + b.z) % 2 === 0 ? 1 : -1;

          let targetRotX = b.initialRotX;
          let targetRotZ = b.initialRotZ;
          let targetScaleY = b.initialScaleY * 0.16;
          let targetPosX = b.initialPosX;
          let targetPosY = b.initialPosY - b.height * 0.42;

          if (b.isGroupPivotBase) {
            // スカイツリー・東京タワー・都庁・住宅グループなど底面ピボット構造物：大きく傾倒＋沈降
            if (isSlash) {
              targetRotZ = b.initialRotZ + 0.72 * collapseSign;
              targetPosX = b.initialPosX + 3.5 * collapseSign;
              targetScaleY = b.initialScaleY * 0.42;
              targetPosY = b.initialPosY - Math.min(8, b.height * 0.15);
            } else if (isDive) {
              targetScaleY = b.initialScaleY * 0.22;
              targetPosY = b.initialPosY - Math.min(6, b.height * 0.12);
            } else {
              targetRotZ = b.initialRotZ + (b.isLandmark ? 1.08 : 0.78) * collapseSign;
              targetRotX = b.initialRotX + 0.24 * collapseSign;
              targetScaleY = b.initialScaleY * (b.isLandmark ? 0.52 : 0.28);
              targetPosY = b.initialPosY - Math.min(10, b.height * 0.16);
            }
          } else if (isSlash) {
            targetRotZ = b.initialRotZ + 0.45 * collapseSign;
            targetPosX = b.initialPosX + 2.2 * collapseSign;
            targetScaleY = b.initialScaleY * 0.42;
            targetPosY = b.initialPosY - b.height * 0.28;
          } else if (isDive) {
            targetScaleY = b.initialScaleY * 0.22;
            targetPosY = b.initialPosY - b.height * 0.38;
          } else {
            targetRotX = b.initialRotX + 0.28 * collapseSign;
            targetRotZ = b.initialRotZ + 0.32 * collapseSign;
            targetScaleY = b.initialScaleY * 0.16;
            targetPosY = b.initialPosY - b.height * 0.42;
          }

          // 即時反映（同期検証でも変形が見える）＋ 0.55秒で完全倒壊する滑らかアニメーション
          const initLerp = 0.42;
          const startRotX = b.instancedMesh ? 0 : b.mesh.rotation.x;
          const startRotZ = b.instancedMesh ? 0 : b.mesh.rotation.z;
          const startScaleY = b.instancedMesh ? 1 : b.mesh.scale.y;
          const startPosX = b.instancedMesh ? b.x : b.mesh.position.x;
          const startPosY = b.instancedMesh ? 0 : b.mesh.position.y;

          const midRotX = THREE.MathUtils.lerp(startRotX, targetRotX, initLerp);
          const midRotZ = THREE.MathUtils.lerp(startRotZ, targetRotZ, initLerp);
          const midScaleY = THREE.MathUtils.lerp(startScaleY, targetScaleY, initLerp);
          const midPosX = THREE.MathUtils.lerp(startPosX, targetPosX, initLerp);
          const midPosY = THREE.MathUtils.lerp(startPosY, targetPosY, initLerp);

          if (b.instancedMesh) {
            this._updateInstancedBuildingTransform(b, midScaleY, midRotX, midRotZ, midPosY);
          } else {
            b.mesh.rotation.x = midRotX;
            b.mesh.rotation.z = midRotZ;
            b.mesh.scale.y = midScaleY;
            b.mesh.position.x = midPosX;
            b.mesh.position.y = midPosY;
          }

          this._collapsingAnimations.push({
            building: b,
            elapsed: 0,
            duration: b.isLandmark ? 0.7 : 0.48,
            startRotX: midRotX,
            startRotZ: midRotZ,
            startScaleY: midScaleY,
            startPosX: midPosX,
            startPosY: midPosY,
            targetRotX,
            targetRotZ,
            targetScaleY,
            targetPosX,
            targetPosY
          });

          const impactWorldPos = new THREE.Vector3(b.x, Math.min(20, b.height * 0.35), b.z);
          hits.push({
            building: b,
            destroyed: true,
            damageDealt: damage,
            remainingHp: 0,
            maxHp: b.maxHp,
            gpReward: b.gpReward
          });
          soundManager?.playBuildingCrash(speciesId);
          juiceManager?.triggerBuildingDestructionJuice(impactWorldPos, attackType);
        } else {
          // ダメージ蓄積・ひび割れ進行
          const wasPristine = b.state === 'pristine';
          b.state = 'cracked';
          const dmgRatio = 1 - Math.max(0, b.hp) / Math.max(1, b.maxHp);
          const crackTilt = (0.04 + dmgRatio * 0.14) * ((b.hitCount % 2 === 0) ? 1 : -1);

          if (b.instancedMesh) {
            this._updateInstancedBuildingTransform(b, 1 - dmgRatio * 0.08, 0, crackTilt, 0);
          } else {
            b.mesh.rotation.z = b.initialRotZ + crackTilt;
            b.mesh.scale.y = b.initialScaleY * (1 - dmgRatio * 0.06);
          }

          const impactWorldPos = new THREE.Vector3(b.x, Math.min(12, b.height * 0.25), b.z);
          hits.push({
            building: b,
            destroyed: false,
            wasPristine,
            damageDealt: damage,
            remainingHp: Math.ceil(b.hp),
            maxHp: b.maxHp,
            gpReward: wasPristine ? 350 : 120
          });
          soundManager?.playBuildingCrash(speciesId);
          juiceManager?.triggerCameraShake(0.38, 0.24);
          juiceManager?.spawnPredationBurst(impactWorldPos, 3.2, 16, [0x94a3b8, 0xcbd5e1, 0x78350f]);
        }
      }
    }
    return hits;
  }

  /**
   * 指定座標 (x, z) における地面・床・橋・水面の高さを返す
   */
  getGroundHeightAt(x, z, currentY = 0, playerWorldScale = 0.5) {
    // 0. 登攀可能な建造物の屋上・樹木の樹冠の上にいる場合の上面当たり判定 (§2-2・空間バケット最適化)
    const nearbyClimbables = this._queryChunkBuckets(this.climbableBuckets, x, z, 2.0);
    for (const b of nearbyClimbables) {
      if (b.state === 'collapsed') continue;
      if (x >= b.minX - 0.3 && x <= b.maxX + 0.3 && z >= b.minZ - 0.3 && z <= b.maxZ + 0.3) {
        if (currentY >= b.roofY - 1.8) {
          return b.roofY;
        }
      }
    }
    for (const t of this.climbableTrees) {
      const dist = Math.hypot(x - t.x, z - t.z);
      if (dist <= t.canopyRadius) {
        if (currentY >= t.canopyY - 2.0) {
          return t.canopyY;
        }
      }
    }
    // 1. 地中トンネル（上野公園地下: スロープ x in [-23, -13], z in [-68, -48]）
    if (playerWorldScale < 3.4) {
      if (x >= -23 && x <= -13 && z >= -68 && z <= -48) {
        const t = (-48 - z) / 20;
        return -7.2 * t;
      }
      if (currentY < -1.5 && x >= -48 && x <= 12 && z >= -112 && z <= -52) {
        return -7.2;
      }
    }

    // 2. 車の中（芝公園パーキング x: -36..-18, z: 18..30）の床とスロープ高さ
    if (playerWorldScale < 2.8) {
      if (x >= -35 && x <= -19 && z >= 19.5 && z <= 28.5) {
        return 1.15;
      }
      if (x >= -31 && x <= -23 && z > 28.5 && z <= 32.5) {
        const t = 1 - (z - 28.5) / 4.0;
        return Math.max(0, 1.15 * t);
      }
      if (x >= -39.5 && x < -35 && z >= 21 && z <= 27) {
        const t = 1 - (-35 - x) / 4.5;
        return Math.max(0, 1.15 * t);
      }
    }

    // 3. 排水溝パイプ内部 (x: 17..27, z: -24..10)
    if (x >= 17 && x <= 27 && z >= -24 && z <= 10) {
      return 0.12;
    }

    // 4. コンビニ店内 (x: 87..131, z: -37..3)
    if (x >= 87 && x <= 131 && z >= -37 && z <= 3) {
      return 0.18;
    }

    // 5. レインボーブリッジ上 (始点 42,76 〜 終点 106,124)
    const bx = x - 42;
    const bz = z - 76;
    const bridgeLen = 80;
    const ux = 64 / bridgeLen;
    const uz = 48 / bridgeLen;
    const proj = bx * ux + bz * uz;
    const perp = Math.abs(-bx * uz + bz * ux);
    if (proj >= -2 && proj <= bridgeLen + 2 && perp <= 7.8) {
      const t = Math.max(0, Math.min(1, proj / bridgeLen));
      return Math.sin(t * Math.PI) * 2.8 + 0.25;
    }

    // 6. 隅田川の吾妻橋 (z: -92..-80) ＆ 清洲橋 (z: 10..22)
    if (x >= 63 && x <= 87) {
      if ((z >= -92 && z <= -80) || (z >= 10 && z <= 22)) {
        return 0.68;
      }
    }

    // 7. お台場人工島 (x: 92..184, z: 112..174)
    if (x >= 92 && x <= 184 && z >= 112 && z <= 174) {
      return 0.36;
    }

    // 8. 浅草・雷門境内スロープ (x: 70..94, z: -105..-75)
    if (x >= 70 && x <= 94 && z >= -105 && z <= -75) {
      return 0.45;
    }

    // 9. 豊洲市場・水産埠頭岸壁デッキ (x: 235..275, z: 140..175)
    if (x >= 235 && x <= 275 && z >= 140 && z <= 175) {
      return 0.28;
    }

    // 10. 品川・新幹線車両基地バラスト築堤 (x: -10..26, z: 140..170)
    if (x >= -10 && x <= 26 && z >= 140 && z <= 170) {
      return 0.32;
    }

    // 11. 井の頭公園・ボート桟橋 (x: -285..-265, z: 2..18)
    if (x >= -285 && x <= -265 && z >= 2 && z <= 18) {
      return 0.22;
    }

    // 12. 多摩川河川敷の緩傾斜水際 (x: -120..-70, z: 270..315)
    if (x >= -120 && x <= -70 && z >= 270 && z <= 315) {
      return 0.15;
    }

    return 0;
  }

  /**
   * プレイヤーの3D座標から現在のゾーンオブジェクトを判定して返す
   */
  getCurrentZone(position) {
    const sorted = [...ZONES].sort((a, b) => b.priority - a.priority);
    for (const z of sorted) {
      const b = z.bounds;
      if (
        position.x >= b.minX &&
        position.x <= b.maxX &&
        position.y >= b.minY &&
        position.y <= b.maxY &&
        position.z >= b.minZ &&
        position.z <= b.maxZ
      ) {
        return z;
      }
    }
    return ZONES.find((z) => z.id === 'park_grass') || ZONES[0];
  }
}
