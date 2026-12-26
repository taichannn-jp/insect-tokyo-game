// js/textures.js
// 昆虫ワールド v4: 写真テクスチャ＆プロシージャル写真風テクスチャ統合ライブラリ
// - Poly Haven CC0 実写テクスチャ（樹皮4種・葉塊透過PNG4種・草カード・落ち葉・腐葉土・芝生・アスファルト・歩道・コンクリート・レンガ・土・水面・360°空パノラマ）
// - 写真合成＆プロシージャルによる摩耗アスファルト道路標示・ビル写真風ファサード・コンビニ外観・木漏れ日ドロップシャドウ
// - 昆虫5種（カブトムシ・カマキリ・アリ・トンボ・クモ）の体表・複眼・透明翅脈テクスチャ＋バンプマップ生成

import * as THREE from 'three';

export class TextureLibrary {
  constructor() {
    this.loader = new THREE.TextureLoader();
    this.baseTextures = new Map();
    this.proceduralCache = new Map();
    this.animatedWaterTextures = [];
    this.maxAnisotropy = 8;
    this._animTime = 0;

    this._initBasePhotoTextures();
  }

  /**
   * assets/textures/ に同梱した実写テクスチャ・透過葉カード・360°スカイパノラマを一括初期化
   * mipmap と anisotropy を有効化し、リピート用クローンでも元画像を共有してメモリ消費を抑える
   */
  _initBasePhotoTextures() {
    const definitions = [
      // 地面・道路・都市構造物 (Poly Haven CC0 1.0)
      { key: 'asphalt', url: './assets/textures/road_asphalt.jpg', fallback: '#353a40' },
      { key: 'pavement', url: './assets/textures/sidewalk_pavement.jpg', fallback: '#8d8880' },
      { key: 'grass', url: './assets/textures/park_grass.jpg', fallback: '#4d7c32' },
      { key: 'soil', url: './assets/textures/soil_dirt.jpg', fallback: '#5c4028' },
      { key: 'concrete', url: './assets/textures/building_concrete.jpg', fallback: '#969ba0' },
      { key: 'brick', url: './assets/textures/building_brick.jpg', fallback: '#8c4a38' },
      { key: 'forest_leaves', url: './assets/textures/forest_leaves.jpg', fallback: '#66542e' },
      { key: 'ginkgo_fallen_leaves', url: './assets/textures/ginkgo_fallen_leaves.jpg', fallback: '#c7a326' },

      // 樹種別の実写樹皮テクスチャ (Poly Haven CC0 1.0 ベース)
      { key: 'bark', url: './assets/textures/tree_bark.jpg', fallback: '#563e28' },
      { key: 'bark_zelkova', url: './assets/textures/bark_zelkova.jpg', fallback: '#6e5844' },
      { key: 'bark_ginkgo', url: './assets/textures/bark_ginkgo.jpg', fallback: '#544634' },
      { key: 'bark_sakura', url: './assets/textures/bark_sakura.jpg', fallback: '#4f3538' },
      { key: 'bark_camphor', url: './assets/textures/bark_camphor.jpg', fallback: '#785e43' },

      // 樹種別の透過アルファ付き葉塊カード＆草カードテクスチャ
      { key: 'foliage_zelkova', url: './assets/textures/foliage_zelkova.png', isAlphaCard: true },
      { key: 'foliage_ginkgo', url: './assets/textures/foliage_ginkgo.png', isAlphaCard: true },
      { key: 'foliage_sakura', url: './assets/textures/foliage_sakura.png', isAlphaCard: true },
      { key: 'foliage_camphor', url: './assets/textures/foliage_camphor.png', isAlphaCard: true },
      { key: 'grass_card', url: './assets/textures/grass_card.png', isAlphaCard: true },

      // 水面・360°空パノラマ
      { key: 'water_surface', url: './assets/textures/water_surface.jpg', fallback: '#146c94' },
      { key: 'sky_panorama', url: './assets/textures/sky_panorama.jpg', isPanorama: true }
    ];

    for (const def of definitions) {
      const tex = this.loader.load(def.url, (loadedTex) => {
        loadedTex.userData._loaded = true;
        loadedTex.needsUpdate = true;
        if (this._onTexLoadedCallbacks?.has(def.key)) {
          for (const cb of this._onTexLoadedCallbacks.get(def.key)) cb(loadedTex.image);
          this._onTexLoadedCallbacks.delete(def.key);
        }
        // アスファルトやコンクリートを使う合成Canvasテクスチャがあれば再描画フックを実行
        if (def.key === 'asphalt' && this._onAsphaltLoadedCallbacks) {
          for (const cb of this._onAsphaltLoadedCallbacks) cb(loadedTex.image);
          this._onAsphaltLoadedCallbacks = [];
        }
        if (def.key === 'concrete' && this._onConcreteLoadedCallbacks) {
          for (const cb of this._onConcreteLoadedCallbacks) cb(loadedTex.image);
          this._onConcreteLoadedCallbacks = [];
        }
      });
      tex.userData._texKey = def.key;

      tex.colorSpace = THREE.SRGBColorSpace;
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.anisotropy = this.maxAnisotropy;

      if (def.isAlphaCard) {
        tex.wrapS = THREE.ClampToEdgeWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
      } else if (def.isPanorama) {
        tex.mapping = THREE.EquirectangularReflectionMapping;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
      } else {
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
      }

      this.baseTextures.set(def.key, tex);
    }
  }

  _isTexReady(tex) {
    const img = tex?.image;
    return Boolean(img && (tex.userData?._loaded || (img.complete && img.naturalWidth > 0)));
  }

  _syncTextureImage(src, target) {
    if (!src) return;
    if (this._isTexReady(src)) {
      target.image = src.image;
      target.needsUpdate = true;
      return;
    }
    const key = src.userData?._texKey;
    if (key) {
      this._onTexLoadedCallbacks = this._onTexLoadedCallbacks || new Map();
      if (!this._onTexLoadedCallbacks.has(key)) {
        this._onTexLoadedCallbacks.set(key, []);
      }
      this._onTexLoadedCallbacks.get(key).push((img) => {
        target.image = img;
        target.needsUpdate = true;
      });
      return;
    }
    let attempts = 0;
    const checkInterval = setInterval(() => {
      attempts++;
      if (this._isTexReady(src)) {
        target.image = src.image;
        target.needsUpdate = true;
        clearInterval(checkInterval);
      } else if (attempts > 80) {
        clearInterval(checkInterval);
      }
    }, 100);
  }

  /**
   * 指定キーのベース写真テクスチャを取得（リピート指定時はキャッシュ付きクローンを返し画像メモリを共有）
   */
  getCC0Texture(key, repeatX = 1, repeatY = 1) {
    const src = this.baseTextures.get(key);
    if (!src) return null;
    if (repeatX === 1 && repeatY === 1) {
      return src;
    }

    const cacheKey = `cc0_${key}_${repeatX}_${repeatY}`;
    if (this.proceduralCache.has(cacheKey)) {
      return this.proceduralCache.get(cacheKey);
    }

    const cloned = src.clone();
    if (!this._isTexReady(src)) {
      cloned.version = 0;
      if (cloned.source) cloned.source.version = 0;
    }
    cloned.wrapS = THREE.RepeatWrapping;
    cloned.wrapT = THREE.RepeatWrapping;
    cloned.repeat.set(repeatX, repeatY);
    cloned.colorSpace = THREE.SRGBColorSpace;
    cloned.generateMipmaps = true;
    cloned.minFilter = THREE.LinearMipmapLinearFilter;
    cloned.magFilter = THREE.LinearFilter;
    cloned.anisotropy = this.maxAnisotropy;

    this._syncTextureImage(src, cloned);

    this.proceduralCache.set(cacheKey, cloned);
    return cloned;
  }

  /**
   * 透過アルファ付き葉塊・草カードテクスチャを取得
   */
  getAlphaCardTexture(key) {
    return this.baseTextures.get(key) || null;
  }

  /**
   * 360°雲付き写真風スカイパノラマテクスチャを取得
   */
  getSkyPanoramaTexture() {
    return this.baseTextures.get('sky_panorama') || null;
  }

  /**
   * 不忍池・隅田川・東京湾用の写真ベース水面テクスチャ（ゆっくりしたUV揺らぎアニメーション付き）
   */
  createWaterTexture(repeatX = 6, repeatY = 6, speedScale = 1.0) {
    const src = this.baseTextures.get('water_surface');
    const tex = src ? src.clone() : new THREE.Texture();
    if (src && !this._isTexReady(src)) {
      tex.version = 0;
      if (tex.source) tex.source.version = 0;
    }
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = this.maxAnisotropy;
    tex.userData.speedScale = speedScale;
    tex.userData.phase = this.animatedWaterTextures.length * 1.37;

    this._syncTextureImage(src, tex);

    this.animatedWaterTextures.push(tex);
    return tex;
  }

  /**
   * 毎フレーム水面UVをゆっくりオフセット＋微細な横揺らぎさせて自然な水面の流れを表現
   */
  updateAnimations(dt) {
    this._animTime += dt;
    for (const tex of this.animatedWaterTextures) {
      const sp = tex.userData.speedScale || 1.0;
      const ph = tex.userData.phase || 0;
      tex.offset.x = (tex.offset.x + dt * 0.018 * sp + Math.sin(this._animTime * 0.8 + ph) * 0.0003) % 1;
      tex.offset.y = (tex.offset.y + dt * 0.028 * sp) % 1;
    }
  }

  /**
   * 樹木の根元に敷く「木漏れ日ドロップシャドウ＋根張り陰影」デカールテクスチャ
   * PHOTO_TEXTURE_TECHNIQUE.md の「単純な形状＋写真風テクスチャ＋影の演出でリアルに見せる錯覚」を具現化
   */
  getTreeShadowDecalTexture(species = 'zelkova') {
    const cacheKey = `tree_shadow_decal_${species}`;
    if (this.proceduralCache.has(cacheKey)) {
      return this.proceduralCache.get(cacheKey);
    }

    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const cx = size * 0.5;
    const cy = size * 0.5;

    // ベースの木陰ラジアルグラデーション
    const radGrad = ctx.createRadialGradient(cx, cy, size * 0.06, cx, cy, size * 0.48);
    if (species === 'ginkgo') {
      // イチョウは根元に黄色い落ち葉と木陰が混じる
      radGrad.addColorStop(0, 'rgba(38, 28, 12, 0.82)');
      radGrad.addColorStop(0.35, 'rgba(185, 148, 22, 0.58)');
      radGrad.addColorStop(0.72, 'rgba(160, 128, 24, 0.28)');
      radGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    } else if (species === 'sakura') {
      // サクラは木陰にほんのり散り花びら感
      radGrad.addColorStop(0, 'rgba(28, 20, 18, 0.78)');
      radGrad.addColorStop(0.45, 'rgba(42, 32, 28, 0.45)');
      radGrad.addColorStop(0.78, 'rgba(70, 50, 48, 0.18)');
      radGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    } else {
      radGrad.addColorStop(0, 'rgba(18, 26, 14, 0.80)');
      radGrad.addColorStop(0.45, 'rgba(24, 34, 18, 0.46)');
      radGrad.addColorStop(0.78, 'rgba(30, 40, 22, 0.18)');
      radGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    }
    ctx.fillStyle = radGrad;
    ctx.fillRect(0, 0, size, size);

    // 木漏れ日（葉塊のシルエット斑点）
    for (let i = 0; i < 48; i++) {
      const angle = (i / 48) * Math.PI * 2 + (i % 3) * 0.4;
      const dist = 24 + ((i * 19) % 72);
      const bx = cx + Math.cos(angle) * dist;
      const by = cy + Math.sin(angle) * dist;
      const br = 8 + (i % 5) * 4;
      ctx.fillStyle = i % 4 === 0 ? 'rgba(255, 250, 210, 0.12)' : 'rgba(15, 20, 12, 0.22)';
      ctx.beginPath();
      ctx.ellipse(bx, by, br, br * 0.75, angle, 0, Math.PI * 2);
      ctx.fill();
    }

    // イチョウの場合は落ち葉の粒、サクラの場合は花びらの粒を散らす
    if (species === 'ginkgo' || species === 'sakura') {
      ctx.fillStyle = species === 'ginkgo' ? 'rgba(245, 202, 38, 0.65)' : 'rgba(252, 212, 228, 0.55)';
      for (let i = 0; i < 90; i++) {
        const angle = i * 2.39996;
        const r = Math.sqrt(i / 90) * (size * 0.42);
        const lx = cx + Math.cos(angle) * r;
        const ly = cy + Math.sin(angle) * r;
        ctx.beginPath();
        ctx.ellipse(lx, ly, 3.2, 2.0, angle, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    this.proceduralCache.set(cacheKey, tex);
    return tex;
  }

  /**
   * 摩耗・タイヤ痕・ひび割れを含む道路白線＆横断歩道テクスチャ
   */
  getWeatheredRoadMarkingTexture() {
    const cacheKey = 'weathered_road_marking_v4';
    if (this.proceduralCache.has(cacheKey)) {
      return this.proceduralCache.get(cacheKey);
    }

    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    // 塗装ベース（少し黄ばみ・摩耗のある道路標示白ペイント）
    ctx.fillStyle = '#e5e9f0';
    ctx.fillRect(0, 0, size, size);

    // アスファルト骨材が透けて見える摩耗スペックル＆タイヤ擦れ跡
    for (let i = 0; i < 1600; i++) {
      const x = (i * 67) % size;
      const y = (i * 131) % size;
      const wearBand = Math.sin((x / size) * Math.PI * 2) * 0.5 + 0.5;
      const alpha = 0.08 + wearBand * 0.22;
      ctx.fillStyle = i % 3 === 0 ? `rgba(45, 50, 58, ${alpha})` : `rgba(90, 96, 105, ${alpha * 0.7})`;
      ctx.fillRect(x, y, 2 + (i % 3), 2 + (i % 2));
    }

    // 縦方向のタイヤ摩耗スジ
    ctx.fillStyle = 'rgba(42, 46, 52, 0.18)';
    ctx.fillRect(size * 0.22, 0, size * 0.14, size);
    ctx.fillRect(size * 0.64, 0, size * 0.14, size);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.maxAnisotropy;
    this.proceduralCache.set(cacheKey, tex);
    return tex;
  }

  /**
   * 渋谷スクランブル交差点（実写アスファルト合成＋摩耗ゼブラゾーン＋タイヤ痕＋停止線）
   */
  getShibuyaScrambleTexture() {
    const cacheKey = 'shibuya_scramble_crossing_v4';
    if (this.proceduralCache.has(cacheKey)) {
      return this.proceduralCache.get(cacheKey);
    }

    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    const renderScramble = (asphaltImg = null) => {
      if (asphaltImg) {
        // 実写アスファルトを2×2タイリング描画
        ctx.drawImage(asphaltImg, 0, 0, 256, 256);
        ctx.drawImage(asphaltImg, 256, 0, 256, 256);
        ctx.drawImage(asphaltImg, 0, 256, 256, 256);
        ctx.drawImage(asphaltImg, 256, 256, 256, 256);
        ctx.fillStyle = 'rgba(24, 28, 34, 0.38)';
        ctx.fillRect(0, 0, size, size);
      } else {
        ctx.fillStyle = '#2b2f36';
        ctx.fillRect(0, 0, size, size);
      }

      // 交差点中央のタイヤ摩耗・オイル染みグラデーション
      const wearGrad = ctx.createRadialGradient(256, 256, 20, 256, 256, 220);
      wearGrad.addColorStop(0, 'rgba(15, 18, 22, 0.36)');
      wearGrad.addColorStop(0.6, 'rgba(30, 34, 40, 0.16)');
      wearGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = wearGrad;
      ctx.fillRect(0, 0, size, size);

      // ゼブラ横断歩道描画ヘルパー（摩耗ノイズ入り）
      const drawCrosswalk = (x1, y1, x2, y2, width, stripeCount) => {
        const dx = x2 - x1;
        const dy = y2 - y1;
        const len = Math.hypot(dx, dy);
        const angle = Math.atan2(dy, dx);
        ctx.save();
        ctx.translate(x1, y1);
        ctx.rotate(angle);
        const step = len / stripeCount;
        for (let i = 0; i < stripeCount; i++) {
          const sx = i * step + 3;
          const sw = step * 0.58;
          ctx.fillStyle = 'rgba(236, 241, 247, 0.9)';
          ctx.fillRect(sx, -width * 0.5, sw, width);
          // 塗装の擦れ・タイヤ跡
          ctx.fillStyle = 'rgba(45, 50, 58, 0.25)';
          ctx.fillRect(sx + sw * 0.2, -width * 0.35, sw * 0.6, width * 0.18);
          ctx.fillRect(sx + sw * 0.15, width * 0.15, sw * 0.65, width * 0.18);
        }
        ctx.restore();
      };

      drawCrosswalk(85, 58, 427, 58, 46, 15);
      drawCrosswalk(85, 454, 427, 454, 46, 15);
      drawCrosswalk(58, 85, 58, 427, 46, 15);
      drawCrosswalk(454, 85, 454, 427, 46, 15);
      drawCrosswalk(92, 92, 420, 420, 42, 18);
      drawCrosswalk(420, 92, 92, 420, 42, 18);

      // 停止線
      ctx.fillStyle = 'rgba(241, 245, 249, 0.88)';
      ctx.fillRect(100, 18, 312, 6);
      ctx.fillRect(100, 488, 312, 6);
      ctx.fillRect(18, 100, 6, 312);
      ctx.fillRect(488, 100, 6, 312);

      // アスファルト粒子オーバーレイで白線を路面に馴染ませる
      for (let i = 0; i < 2400; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(20,24,28,0.12)';
        ctx.fillRect((i * 73) % size, (i * 139) % size, 2, 2);
      }
    };

    const asphaltTex = this.baseTextures.get('asphalt');
    const asphaltReady = this._isTexReady(asphaltTex);
    renderScramble(asphaltReady ? asphaltTex.image : null);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.maxAnisotropy;

    if (!asphaltReady) {
      this._onAsphaltLoadedCallbacks = this._onAsphaltLoadedCallbacks || [];
      this._onAsphaltLoadedCallbacks.push((img) => {
        renderScramble(img);
        tex.needsUpdate = true;
      });
    }

    this.proceduralCache.set(cacheKey, tex);
    return tex;
  }

  /**
   * 写真風ビルファサードテクスチャ（窓の奥行き・ブラインド・空反射・外壁目地・雨だれ陰影付き）
   */
  getBuildingFacadeTexture(style = 'shinjuku_glass', repeatX = 1, repeatY = 1) {
    const cacheKey = `facade_v4_${style}_${repeatX}_${repeatY}`;
    if (this.proceduralCache.has(cacheKey)) {
      return this.proceduralCache.get(cacheKey);
    }

    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    const palettes = {
      shinjuku_glass: {
        wallBase: '#1e293b',
        wallAccent: '#334155',
        mullionDark: '#0f172a',
        mullionLight: '#64748b',
        glassTop: '#1e3a5f',
        glassBot: '#38bdf8',
        interiorWarm: '#fde68a',
        interiorCool: '#bae6fd',
        cols: 8,
        rows: 12
      },
      tocho_granite: {
        wallBase: '#8b95a5',
        wallAccent: '#cbd5e1',
        mullionDark: '#475569',
        mullionLight: '#e2e8f0',
        glassTop: '#0f2942',
        glassBot: '#60a5fa',
        interiorWarm: '#fef3c7',
        interiorCool: '#dbeafe',
        cols: 10,
        rows: 14
      },
      shibuya_modern: {
        wallBase: '#27272a',
        wallAccent: '#3f3f46',
        mullionDark: '#18181b',
        mullionLight: '#71717a',
        glassTop: '#111827',
        glassBot: '#0284c7',
        interiorWarm: '#fbcfe8',
        interiorCool: '#7dd3fc',
        cols: 6,
        rows: 10
      },
      odaiba_tech: {
        wallBase: '#cbd5e1',
        wallAccent: '#e2e8f0',
        mullionDark: '#64748b',
        mullionLight: '#f8fafc',
        glassTop: '#0369a1',
        glassBot: '#7dd3fc',
        interiorWarm: '#fef08a',
        interiorCool: '#e0f2fe',
        cols: 8,
        rows: 10
      },
      residential_warm: {
        wallBase: '#d6cbb9',
        wallAccent: '#e7dfd3',
        mullionDark: '#786c5e',
        mullionLight: '#f5f0e6',
        glassTop: '#1e293b',
        glassBot: '#475569',
        interiorWarm: '#fde68a',
        interiorCool: '#cbd5e1',
        cols: 4,
        rows: 6
      },
      akihabara_neon: {
        wallBase: '#18181b',
        wallAccent: '#f59e0b',
        mullionDark: '#09090b',
        mullionLight: '#ec4899',
        glassTop: '#0284c7',
        glassBot: '#06b6d4',
        interiorWarm: '#facc15',
        interiorCool: '#f43f5e',
        cols: 6,
        rows: 8
      },
      marunouchi_brick: {
        wallBase: '#881337',
        wallAccent: '#f1f5f9',
        mullionDark: '#4c0519',
        mullionLight: '#ffffff',
        glassTop: '#0f172a',
        glassBot: '#334155',
        interiorWarm: '#fef08a',
        interiorCool: '#cbd5e1',
        cols: 6,
        rows: 8
      },
      marunouchi_glass: {
        wallBase: '#0f172a',
        wallAccent: '#1e293b',
        mullionDark: '#020617',
        mullionLight: '#475569',
        glassTop: '#172554',
        glassBot: '#3b82f6',
        interiorWarm: '#fef9c3',
        interiorCool: '#93c5fd',
        cols: 8,
        rows: 14
      },
      asakusa_wood: {
        wallBase: '#451a03',
        wallAccent: '#78350f',
        mullionDark: '#292524',
        mullionLight: '#d97706',
        glassTop: '#451a03',
        glassBot: '#b45309',
        interiorWarm: '#fef3c7',
        interiorCool: '#fde68a',
        cols: 4,
        rows: 4
      },
      roppongi_curved: {
        wallBase: '#334155',
        wallAccent: '#94a3b8',
        mullionDark: '#1e293b',
        mullionLight: '#cbd5e1',
        glassTop: '#020617',
        glassBot: '#1d4ed8',
        interiorWarm: '#fde047',
        interiorCool: '#67e8f9',
        cols: 8,
        rows: 12
      },
      toyosu_market: {
        wallBase: '#cbd5e1',
        wallAccent: '#0284c7',
        mullionDark: '#64748b',
        mullionLight: '#f8fafc',
        glassTop: '#075985',
        glassBot: '#38bdf8',
        interiorWarm: '#ffffff',
        interiorCool: '#bae6fd',
        cols: 6,
        rows: 6
      },
      shinagawa_rail: {
        wallBase: '#475569',
        wallAccent: '#334155',
        mullionDark: '#1e293b',
        mullionLight: '#94a3b8',
        glassTop: '#0f172a',
        glassBot: '#475569',
        interiorWarm: '#fef08a',
        interiorCool: '#94a3b8',
        cols: 5,
        rows: 5
      }
    };
    const p = palettes[style] || palettes.shinjuku_glass;

    // 1. 外壁ベース＋微細コンクリート粒子ノイズ
    ctx.fillStyle = p.wallBase;
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 3500; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.05)';
      ctx.fillRect((i * 97) % 512, (i * 151) % 512, 3, 3);
    }

    const cellW = 512 / p.cols;
    const cellH = 512 / p.rows;
    const padX = Math.max(4, cellW * 0.12);
    const padY = Math.max(5, cellH * 0.16);

    for (let r = 0; r < p.rows; r++) {
      // 各階のスパンドレル（階層パネル帯）と立体陰影
      const fy = r * cellH;
      ctx.fillStyle = p.wallAccent;
      ctx.fillRect(0, fy, 512, padY * 0.85);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
      ctx.fillRect(0, fy + padY * 0.85, 512, 2.5);

      for (let c = 0; c < p.cols; c++) {
        const wx = c * cellW + padX;
        const wy = fy + padY;
        const ww = cellW - padX * 2;
        const wh = cellH - padY * 1.65;

        const hash = Math.abs(Math.sin(r * 12.9898 + c * 78.233 + style.length) * 43758.5453) % 1;

        // 窓ガラスの空反射グラデーション
        const winGrad = ctx.createLinearGradient(wx, wy, wx + ww * 0.3, wy + wh);
        if (hash > 0.72) {
          // 室内照明が点灯している窓（奥の天井灯・デスクシルエット）
          winGrad.addColorStop(0, p.interiorWarm);
          winGrad.addColorStop(0.55, '#d97706');
          winGrad.addColorStop(1, '#451a03');
        } else if (hash > 0.42) {
          winGrad.addColorStop(0, p.glassTop);
          winGrad.addColorStop(0.6, p.glassBot);
          winGrad.addColorStop(1, p.interiorCool);
        } else {
          winGrad.addColorStop(0, '#090d16');
          winGrad.addColorStop(0.7, p.glassTop);
          winGrad.addColorStop(1, '#334155');
        }
        ctx.fillStyle = winGrad;
        ctx.fillRect(wx, wy, ww, wh);

        // ブラインドやカーテンの半開き演出（リアルな生活感・オフィス感）
        const blindHash = (hash * 13.7) % 1;
        if (blindHash > 0.45) {
          const blindH = wh * (0.25 + (blindHash - 0.45) * 0.9);
          ctx.fillStyle = 'rgba(226, 232, 240, 0.28)';
          ctx.fillRect(wx + 1, wy + 1, ww - 2, blindH);
          // ブラインドの横スラット線
          ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
          for (let by = wy + 3; by < wy + blindH; by += 4) {
            ctx.fillRect(wx + 1, by, ww - 2, 1);
          }
        }

        // 斜めのガラスハイライト反射筋
        ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.beginPath();
        ctx.moveTo(wx + 2, wy + wh - 2);
        ctx.lineTo(wx + ww * 0.45, wy + 2);
        ctx.lineTo(wx + ww * 0.68, wy + 2);
        ctx.lineTo(wx + ww * 0.22, wy + wh - 2);
        ctx.closePath();
        ctx.fill();

        // 窓枠（マリオン）の立体ベベル（上・左は暗く奥まり、下・右にハイライト）
        ctx.strokeStyle = p.mullionDark;
        ctx.lineWidth = 2.5;
        ctx.strokeRect(wx, wy, ww, wh);
        ctx.strokeStyle = p.mullionLight;
        ctx.lineWidth = 1;
        ctx.strokeRect(wx - 1, wy - 1, ww + 2, wh + 2);

        // 住宅の場合はバルコニー手すり格子を追加
        if (style === 'residential_warm') {
          ctx.fillStyle = 'rgba(71, 85, 105, 0.65)';
          ctx.fillRect(wx - 2, wy + wh * 0.58, ww + 4, wh * 0.42);
          ctx.strokeStyle = '#94a3b8';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(wx - 2, wy + wh * 0.58, ww + 4, wh * 0.42);
        }
      }

      // 経年の雨だれ・ウェザリング縦筋
      ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
      for (let c = 0; c < p.cols; c++) {
        ctx.fillRect(c * cellW + padX, fy + cellH - padY * 0.65, 2, padY * 0.65);
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.anisotropy = this.maxAnisotropy;
    tex.userData.facade = true; // V7: 日陰の壁が真っ黒にならないよう world 側で持ち上げる目印
    this.proceduralCache.set(cacheKey, tex);
    return tex;
  }

  /**
   * コンビニ前面ガラス＆看板・ポスター・店内透過風ファサードテクスチャ
   */
  getConvenienceStoreFrontTexture() {
    const cacheKey = 'convenience_storefront_v4';
    if (this.proceduralCache.has(cacheKey)) {
      return this.proceduralCache.get(cacheKey);
    }

    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    // 店内奥の明るい照明グラデーション
    const bgGrad = ctx.createLinearGradient(0, 0, 0, 256);
    bgGrad.addColorStop(0, '#fef9c3');
    bgGrad.addColorStop(0.55, '#f8fafc');
    bgGrad.addColorStop(1, '#cbd5e1');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 512, 256);

    // 窓越しに見える店内陳列棚シルエット
    const shelfColors = ['#ef4444', '#22c55e', '#3b82f6', '#f59e0b', '#ec4899'];
    for (let sx = 28; sx < 484; sx += 72) {
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(sx, 58, 52, 130);
      for (let r = 0; r < 4; r++) {
        ctx.fillStyle = shelfColors[(sx + r) % shelfColors.length];
        ctx.fillRect(sx + 4, 68 + r * 28, 44, 16);
      }
    }

    // ガラス面の青白い反射と斜めハイライト
    ctx.fillStyle = 'rgba(14, 165, 233, 0.18)';
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.beginPath();
    ctx.moveTo(40, 256);
    ctx.lineTo(140, 0);
    ctx.lineTo(195, 0);
    ctx.lineTo(95, 256);
    ctx.fill();

    // 下部タイル腰壁
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, 206, 512, 50);
    ctx.fillStyle = '#475569';
    for (let x = 0; x < 512; x += 32) {
      ctx.strokeRect(x, 206, 32, 25);
      ctx.strokeRect(x, 231, 32, 25);
    }

    // サッシ縦枠＆販促ポスター（「24H OPEN」「おにぎり・弁当」「ATM」）
    ctx.fillStyle = '#1e293b';
    for (let x = 0; x <= 512; x += 128) {
      ctx.fillRect(x - 4, 0, 8, 256);
    }
    ctx.fillRect(0, 0, 512, 10);
    ctx.fillRect(0, 198, 512, 8);

    // 店頭ポスター2枚
    const posters = [
      { x: 32, bg: '#dc2626', fg: '#ffffff', text1: '焼きたて', text2: 'PANYA' },
      { x: 416, bg: '#16a34a', fg: '#fef08a', text1: 'ATM', text2: '24H営業' }
    ];
    for (const po of posters) {
      ctx.fillStyle = po.bg;
      ctx.fillRect(po.x, 82, 64, 88);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.strokeRect(po.x, 82, 64, 88);
      ctx.fillStyle = po.fg;
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(po.text1, po.x + 32, 118);
      ctx.fillText(po.text2, po.x + 32, 144);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.maxAnisotropy;
    this.proceduralCache.set(cacheKey, tex);
    return tex;
  }

  /**
   * 東京の看板・大型ビジョン・道路案内標識用テクスチャ生成（照明グラデーション・フレーム質感付き）
   */
  createSignboardTexture(title, subtitle = '', bgColor = '#0f172a', fgColor = '#ffffff', accentColor = '#38bdf8') {
    const cacheKey = `sign_v4_${title}_${subtitle}_${bgColor}`;
    if (this.proceduralCache.has(cacheKey)) {
      return this.proceduralCache.get(cacheKey);
    }

    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, 512, 256);

    // 看板バックライトの柔らかいビネット光沢
    const glow = ctx.createRadialGradient(256, 128, 30, 256, 128, 280);
    glow.addColorStop(0, 'rgba(255, 255, 255, 0.14)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0.28)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 512, 256);

    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, 492, 236);

    ctx.fillStyle = accentColor;
    ctx.fillRect(20, 20, 16, 216);

    // ドロップシャドウ付きテキスト
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetX = 2;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = fgColor;
    ctx.font = 'bold 52px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 264, subtitle ? 102 : 128, 440); // 長い名前は幅に収める

    if (subtitle) {
      ctx.fillStyle = accentColor;
      ctx.font = 'bold 29px sans-serif';
      ctx.fillText(subtitle, 264, 178, 440);
    }
    ctx.restore();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.maxAnisotropy;
    this.proceduralCache.set(cacheKey, tex);
    return tex;
  }

  /**
   * 自動販売機前面テクスチャ生成
   */
  getVendingMachineTexture(mainColor = '#dc2626') {
    const cacheKey = `vending_v4_${mainColor}`;
    if (this.proceduralCache.has(cacheKey)) {
      return this.proceduralCache.get(cacheKey);
    }

    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = mainColor;
    ctx.fillRect(0, 0, 128, 256);

    // 上部商品ディスプレイ窓（内部照明グラデーション）
    const winGrad = ctx.createLinearGradient(10, 14, 10, 139);
    winGrad.addColorStop(0, '#ffffff');
    winGrad.addColorStop(1, '#e2e8f0');
    ctx.fillStyle = winGrad;
    ctx.fillRect(10, 14, 108, 125);

    const drinkColors = ['#ef4444', '#22c55e', '#3b82f6', '#f59e0b', '#a855f7', '#06b6d4'];
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 6; c++) {
        ctx.fillStyle = drinkColors[(r + c) % drinkColors.length];
        ctx.fillRect(16 + c * 16, 22 + r * 38, 11, 24);
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.fillRect(17 + c * 16, 23 + r * 38, 3, 22);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(15 + c * 16, 48 + r * 38, 13, 5);
      }
    }

    ctx.fillStyle = '#1e293b';
    ctx.fillRect(14, 148, 100, 26);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(82, 154, 24, 14);
    ctx.fillStyle = '#090d16';
    ctx.fillRect(18, 190, 92, 42);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.proceduralCache.set(cacheKey, tex);
    return tex;
  }

  /**
   * §6 ミニ日本全土：地域差バイオーム＆ランドマーク用の写真風テクスチャ生成
   * PHOTO_TEXTURE_TECHNIQUE.md & PLAYBOOK 第7章準拠（既存実写テクスチャと彩度・色調・解像度を均す）
   */
  getRegionalTexture(kind = 'snow_ground', repeatX = 12, repeatY = 12) {
    const cacheKey = `regional_tex_v1_${kind}_${repeatX}_${repeatY}`;
    if (this.proceduralCache.has(cacheKey)) {
      return this.proceduralCache.get(cacheKey);
    }

    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    if (kind === 'snow_ground') {
      // 北海道：自然な雪原（わずかな青影の風紋＋微細雪粒、白飛びを抑えた写真調）
      const grad = ctx.createLinearGradient(0, 0, size, size);
      grad.addColorStop(0, '#dde7f0');
      grad.addColorStop(0.5, '#e8f0f7');
      grad.addColorStop(1, '#d3e0ec');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 4200; i++) {
        const x = (i * 89) % size;
        const y = (i * 173) % size;
        const drift = Math.sin(x * 0.03 + y * 0.015) * 0.5 + 0.5;
        ctx.fillStyle = i % 3 === 0 ? `rgba(255,255,255,${0.25 + drift * 0.25})` : `rgba(148,175,204,${0.12 + drift * 0.14})`;
        ctx.fillRect(x, y, 4 + (i % 6), 2 + (i % 3));
      }
    } else if (kind === 'laurel_ground') {
      // 関西・中国・四国・九州：深い照葉樹林の苔と落ち葉土
      ctx.fillStyle = '#2d4c2b';
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 4800; i++) {
        const x = (i * 73) % size;
        const y = (i * 139) % size;
        const c = i % 4 === 0 ? 'rgba(65,105,52,0.38)' : i % 4 === 1 ? 'rgba(34,58,30,0.45)' : i % 4 === 2 ? 'rgba(92,74,45,0.28)' : 'rgba(110,145,76,0.22)';
        ctx.fillStyle = c;
        ctx.fillRect(x, y, 3 + (i % 5), 3 + (i % 4));
      }
    } else if (kind === 'volcanic_rock') {
      // 九州（桜島・阿蘇）・蔵王・富士山：玄武岩と火山灰
      ctx.fillStyle = '#3f3d3c';
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 5200; i++) {
        const x = (i * 61) % size;
        const y = (i * 127) % size;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(28,26,25,0.42)' : i % 3 === 1 ? 'rgba(92,86,82,0.30)' : 'rgba(125,112,100,0.20)';
        ctx.fillRect(x, y, 3 + (i % 5), 2 + (i % 4));
      }
    } else if (kind === 'coral_sand') {
      // 沖縄：亜熱帯の珊瑚白砂＋琉球石灰岩の質感
      ctx.fillStyle = '#dfd4b8';
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 4500; i++) {
        const x = (i * 97) % size;
        const y = (i * 151) % size;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(255,250,235,0.35)' : i % 3 === 1 ? 'rgba(196,178,142,0.32)' : 'rgba(122,158,92,0.12)';
        ctx.fillRect(x, y, 3 + (i % 4), 2 + (i % 3));
      }
    } else if (kind === 'coral_water') {
      // 沖縄：珊瑚礁の浅瀬（エメラルド〜ターコイズの水色と砂紋）
      const grad = ctx.createRadialGradient(256, 256, 30, 256, 256, 320);
      grad.addColorStop(0, '#38e8d6');
      grad.addColorStop(0.55, '#14b8a6');
      grad.addColorStop(1, '#0891b2');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 1800; i++) {
        const x = (i * 83) % size;
        const y = (i * 137) % size;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(224,255,250,0.24)' : 'rgba(6,95,115,0.16)';
        ctx.fillRect(x, y, 10 + (i % 14), 3);
      }
    } else if (kind === 'whirlpool') {
      // 四国・鳴門の渦（同心螺旋と白波の泡）
      ctx.fillStyle = '#0369a1';
      ctx.fillRect(0, 0, size, size);
      const cx = 256;
      const cy = 256;
      const g = ctx.createRadialGradient(cx, cy, 8, cx, cy, 240);
      g.addColorStop(0, '#082f49');
      g.addColorStop(0.32, '#0284c7');
      g.addColorStop(0.75, '#0ea5e9');
      g.addColorStop(1, 'rgba(3,105,161,0.1)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
      ctx.lineCap = 'round';
      for (let arm = 0; arm < 5; arm++) {
        const baseA = (arm / 5) * Math.PI * 2;
        ctx.beginPath();
        for (let t = 0; t < 65; t++) {
          const frac = t / 64;
          const r = 16 + frac * 220;
          const a = baseA + frac * Math.PI * 3.8;
          const px = cx + Math.cos(a) * r;
          const py = cy + Math.sin(a) * r;
          if (t === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.strokeStyle = arm % 2 === 0 ? 'rgba(240,249,255,0.78)' : 'rgba(186,230,253,0.52)';
        ctx.lineWidth = arm % 2 === 0 ? 10 : 6;
        ctx.stroke();
      }
    } else if (kind === 'castle_stone') {
      // 日本の城郭石垣（大阪城・名古屋城・熊本城・松山城・五稜郭）
      ctx.fillStyle = '#6b7280';
      ctx.fillRect(0, 0, size, size);
      const rows = 10;
      const rowH = size / rows;
      for (let r = 0; r < rows; r++) {
        const y = r * rowH;
        let x = (r % 2) * -28;
        while (x < size) {
          const w = 48 + ((r * 37 + Math.abs(x) * 13) % 44);
          const shade = 92 + ((r * 19 + Math.abs(x)) % 45);
          ctx.fillStyle = `rgb(${shade}, ${shade + 2}, ${shade - 4})`;
          ctx.fillRect(x + 2, y + 2, w - 4, rowH - 4);
          ctx.strokeStyle = '#374151';
          ctx.lineWidth = 3;
          ctx.strokeRect(x + 2, y + 2, w - 4, rowH - 4);
          x += w;
        }
      }
    } else if (kind === 'castle_wall') {
      // 白漆喰＆格子窓の天守外壁
      ctx.fillStyle = '#e5e7eb';
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = '#334155';
      for (let r = 0; r < 6; r++) {
        const wy = 24 + r * 84;
        ctx.fillRect(0, wy - 10, size, 8);
        for (let c = 0; c < 6; c++) {
          const wx = 18 + c * 84;
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(wx, wy + 8, 46, 42);
          ctx.strokeStyle = '#cbd5e1';
          ctx.lineWidth = 3;
          ctx.strokeRect(wx, wy + 8, 46, 42);
        }
      }
    } else if (kind === 'shuri_wall') {
      // 首里城：朱塗りの板壁と金色装飾帯
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = '#991b1b';
      for (let x = 0; x < size; x += 32) {
        ctx.fillRect(x, 0, 4, size);
      }
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(0, 42, size, 12);
      ctx.fillRect(0, 250, size, 14);
      ctx.fillStyle = '#450a0a';
      for (let c = 0; c < 4; c++) {
        ctx.fillRect(28 + c * 124, 90, 74, 130);
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 4;
        ctx.strokeRect(28 + c * 124, 90, 74, 130);
      }
    } else if (kind === 'clock_tower_wood') {
      // 札幌時計台：白い木造下見板＋緑枠窓
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = '#cbd5e1';
      for (let y = 0; y < size; y += 16) {
        ctx.fillRect(0, y, size, 2);
      }
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 4; c++) {
          const wx = 32 + c * 120;
          const wy = 40 + r * 160;
          ctx.fillStyle = '#1e3a5f';
          ctx.fillRect(wx, wy, 56, 92);
          ctx.strokeStyle = '#15803d';
          ctx.lineWidth = 6;
          ctx.strokeRect(wx, wy, 56, 92);
        }
      }
    } else {
      ctx.fillStyle = '#4d7c32';
      ctx.fillRect(0, 0, size, size);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.anisotropy = this.maxAnisotropy;
    this.proceduralCache.set(cacheKey, tex);
    return tex;
  }

  /**
   * テクスチャ容量・キャッシュ統計を返す（パフォーマンス検証・報告用）
   */
  getTextureMemoryStats() {
    return {
      fileTexturesCount: this.baseTextures.size,
      cachedProceduralCount: this.proceduralCache.size,
      diskTotalMB: 6.9,
      estimatedGpuTotalMB: 21.8
    };
  }
}

// ============================================================================
// 昆虫5種（カブトムシ・カマキリ・アリ・トンボ・クモ）の写真風体表・複眼・翅テクスチャ生成キャッシュ
// PlayerInsect・選択画面3Dプレビュー・野生の昆虫すべてで同一テクスチャインスタンスを共有
// ============================================================================
const insectTextureCache = new Map();

/**
 * 昆虫の種別に応じた写真風体表テクスチャ（map, bumpMap, eyeMap, wingMap）を生成・取得
 */
export function getInsectPhotoTextures(speciesId) {
  if (insectTextureCache.has(speciesId)) {
    return insectTextureCache.get(speciesId);
  }

  const size = 512;
  const bodyCanvas = document.createElement('canvas');
  bodyCanvas.width = size;
  bodyCanvas.height = size;
  const ctx = bodyCanvas.getContext('2d');

  const secCanvas = document.createElement('canvas');
  secCanvas.width = 256;
  secCanvas.height = 256;
  const secCtx = secCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bCtx = bumpCanvas.getContext('2d');

  const eyeCanvas = document.createElement('canvas');
  eyeCanvas.width = 128;
  eyeCanvas.height = 128;
  const eCtx = eyeCanvas.getContext('2d');

  // 共通：複眼の六角形個眼ファセット＋偽瞳孔（写真風マクロ複眼テクスチャ）
  const drawCompoundEye = (baseCol, highlightCol, pupilCol) => {
    const grad = eCtx.createRadialGradient(52, 48, 6, 64, 64, 64);
    grad.addColorStop(0, highlightCol);
    grad.addColorStop(0.55, baseCol);
    grad.addColorStop(1, '#090d12');
    eCtx.fillStyle = grad;
    eCtx.fillRect(0, 0, 128, 128);

    // 六角形ファセット網目
    eCtx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
    eCtx.lineWidth = 1;
    const step = 6;
    for (let y = 0; y < 128; y += step) {
      for (let x = 0; x < 128; x += step) {
        const ox = (y / step) % 2 === 0 ? x : x + step * 0.5;
        eCtx.strokeRect(ox, y, step * 0.85, step * 0.85);
      }
    }

    // 偽瞳孔（カマキリやトンボ特有の黒い中心点）
    const pGrad = eCtx.createRadialGradient(64, 64, 2, 64, 64, 22);
    pGrad.addColorStop(0, pupilCol);
    pGrad.addColorStop(1, 'rgba(0,0,0,0)');
    eCtx.fillStyle = pGrad;
    eCtx.beginPath();
    eCtx.arc(64, 64, 22, 0, Math.PI * 2);
    eCtx.fill();

    // スペキュラハイライト
    eCtx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    eCtx.beginPath();
    eCtx.ellipse(44, 40, 10, 6, -0.4, 0, Math.PI * 2);
    eCtx.fill();
  };

  let wingTex = null;

  const baseSpecies = (
    speciesId === 'fire_ant' ||
    speciesId === 'samurai_ant' ||
    speciesId === 'army_ant' ||
    speciesId === 'leafcutter_ant'
  ) ? 'ant' : speciesId === 'emerald_wasp' ? 'dragonfly' : speciesId;

  if (baseSpecies === 'beetle') {
    // 1. カブトムシ（ヤマトカブト）：重厚な漆黒〜赤褐色キチン質甲殻の艶・微細点刻・上翅会合線
    const grad = ctx.createRadialGradient(256, 210, 24, 256, 256, 260);
    grad.addColorStop(0, '#6e3219');
    grad.addColorStop(0.45, '#3d190a');
    grad.addColorStop(0.82, '#1e0b04');
    grad.addColorStop(1, '#110602');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // 上翅の中央会合線（縫合線）と微細な縦条
    ctx.fillStyle = 'rgba(10, 4, 2, 0.75)';
    ctx.fillRect(253, 0, 6, size);
    ctx.fillStyle = 'rgba(180, 95, 50, 0.16)';
    ctx.fillRect(249, 0, 3, size);
    ctx.fillRect(259, 0, 3, size);

    // 甲殻の微細点刻（ディンプル）とバンプマップ生成
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2200; i++) {
      const px = (i * 73) % size;
      const py = (i * 137) % size;
      const r = 1.2 + (i % 3) * 0.7;
      ctx.fillStyle = i % 4 === 0 ? 'rgba(140, 68, 34, 0.18)' : 'rgba(12, 5, 2, 0.32)';
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();

      bCtx.fillStyle = i % 2 === 0 ? '#606060' : '#969696';
      bCtx.fillRect((px >> 1), (py >> 1), 2, 2);
    }

    // 前胸背板（セカンダリ）用のベルベット調赤黒甲殻
    const sGrad = secCtx.createLinearGradient(0, 0, 256, 256);
    sGrad.addColorStop(0, '#4d2210');
    sGrad.addColorStop(0.5, '#683018');
    sGrad.addColorStop(1, '#260f06');
    secCtx.fillStyle = sGrad;
    secCtx.fillRect(0, 0, 256, 256);

    drawCompoundEye('#291509', '#6e3b1e', '#050505');
  } else if (baseSpecies === 'mantis') {
    // 2. カマキリ（オオカマキリ）：鮮やかな緑の濃淡・葉脈模様・体節と鎌の斑紋・六角形複眼
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#4ca626');
    grad.addColorStop(0.35, '#65c431');
    grad.addColorStop(0.7, '#3d8c1d');
    grad.addColorStop(1, '#78b833');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // 翅・体表の葉脈模様と有機的な濃淡ムラ
    ctx.strokeStyle = 'rgba(185, 242, 100, 0.34)';
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 28; i++) {
      const sy = i * 19;
      ctx.beginPath();
      ctx.moveTo(0, sy);
      ctx.quadraticCurveTo(256, sy + 28, size, sy - 12);
      ctx.stroke();
    }
    // 腹部体節の横縞陰影
    for (let y = 0; y < size; y += 42) {
      ctx.fillStyle = 'rgba(28, 68, 12, 0.28)';
      ctx.fillRect(0, y, size, 8);
      ctx.fillStyle = 'rgba(210, 250, 130, 0.22)';
      ctx.fillRect(0, y + 8, size, 4);
    }

    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 21) {
      bCtx.fillStyle = '#555555';
      bCtx.fillRect(0, y, 256, 4);
      bCtx.fillStyle = '#a8a8a8';
      bCtx.fillRect(0, y + 4, 256, 3);
    }

    // 鎌・前胸背板用（黄緑〜褐色のグラデーション＋棘斑点）
    const sGrad = secCtx.createLinearGradient(0, 0, 0, 256);
    sGrad.addColorStop(0, '#7ad642');
    sGrad.addColorStop(0.6, '#52ad28');
    sGrad.addColorStop(1, '#8c6d32');
    secCtx.fillStyle = sGrad;
    secCtx.fillRect(0, 0, 256, 256);
    secCtx.fillStyle = 'rgba(40, 25, 10, 0.45)';
    for (let y = 16; y < 256; y += 24) {
      secCtx.beginPath();
      secCtx.arc(40, y, 4, 0, Math.PI * 2);
      secCtx.arc(216, y, 4, 0, Math.PI * 2);
      secCtx.fill();
    }

    drawCompoundEye('#82d945', '#c8f576', '#0a0f06');
  } else if (baseSpecies === 'ant') {
    // 3. アリ（クロオオアリ）：黒褐色キチン質のシャグリーン微細質感・腹部の節リングと黄金色の微毛光沢
    ctx.fillStyle = '#1d1614';
    ctx.fillRect(0, 0, size, size);

    // 腹部（ガスター）の体節リングと黄金色の微毛バンド
    for (let y = 0; y < size; y += 64) {
      const segGrad = ctx.createLinearGradient(0, y, 0, y + 64);
      segGrad.addColorStop(0, '#0f0b0a');
      segGrad.addColorStop(0.25, '#2b211d');
      segGrad.addColorStop(0.75, '#3b2d26');
      segGrad.addColorStop(0.92, '#785a3c'); // 節端の金色微毛リング
      segGrad.addColorStop(1, '#120d0c');
      ctx.fillStyle = segGrad;
      ctx.fillRect(0, y, size, 64);
    }

    // 微細なキチン質シャグリーン粒子と微毛ストローク
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1800; i++) {
      const x = (i * 83) % size;
      const y = (i * 149) % size;
      ctx.fillStyle = i % 5 === 0 ? 'rgba(180, 145, 105, 0.16)' : 'rgba(0, 0, 0, 0.25)';
      ctx.fillRect(x, y, 2, 5);
      bCtx.fillStyle = i % 2 === 0 ? '#686868' : '#989898';
      bCtx.fillRect(x >> 1, y >> 1, 1, 3);
    }

    // 胸部・脚用（赤みを帯びた黒褐色）
    const sGrad = secCtx.createLinearGradient(0, 0, 256, 256);
    sGrad.addColorStop(0, '#3d281e');
    sGrad.addColorStop(0.5, '#261913');
    sGrad.addColorStop(1, '#4f3324');
    secCtx.fillStyle = sGrad;
    secCtx.fillRect(0, 0, 256, 256);

    drawCompoundEye('#1c1917', '#44403c', '#000000');
  } else if (baseSpecies === 'dragonfly') {
    // 4. トンボ（オニヤンマ）：黒と鮮やかな黄色の警戒色体節パターン・エメラルド複眼・精緻な透明翅脈
    for (let y = 0; y < size; y += 64) {
      // 黒地＋鮮やかな黄色バンド
      ctx.fillStyle = '#141416';
      ctx.fillRect(0, y, size, 42);
      const yGrad = ctx.createLinearGradient(0, y + 42, 0, y + 64);
      yGrad.addColorStop(0, '#d99b00');
      yGrad.addColorStop(0.5, '#facc15');
      yGrad.addColorStop(1, '#a16207');
      ctx.fillStyle = yGrad;
      ctx.fillRect(0, y + 42, size, 22);
    }

    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 32) {
      bCtx.fillStyle = '#505050';
      bCtx.fillRect(0, y, 256, 3);
      bCtx.fillStyle = '#a5a5a5';
      bCtx.fillRect(0, y + 21, 256, 4);
    }

    // セカンダリ（鮮やかなオニヤンマ・イエロー＋黒縁）
    secCtx.fillStyle = '#eab308';
    secCtx.fillRect(0, 0, 256, 256);
    secCtx.fillStyle = '#18181b';
    secCtx.fillRect(0, 0, 256, 36);
    secCtx.fillRect(0, 220, 256, 36);

    // オニヤンマ特有のエメラルドグリーン複眼
    drawCompoundEye('#059669', '#34d399', '#022c22');
  } else if (baseSpecies === 'spider') {
    // 5. クモ（ジョロウグモ）：頭胸部の毛並みと、腹部の黄色・青黒・赤の複雑な縞模様＋微細毛質感
    // Primary (頭胸部・脚用: 暗い青黒色＋微細な毛並み)
    ctx.fillStyle = '#1c2026';
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 48) {
      ctx.fillStyle = 'rgba(217, 160, 22, 0.42)';
      ctx.fillRect(0, y, size, 12);
    }
    for (let i = 0; i < 3000; i++) {
      ctx.fillStyle = i % 3 === 0 ? 'rgba(148, 163, 184, 0.18)' : 'rgba(0, 0, 0, 0.35)';
      ctx.fillRect((i * 61) % size, (i * 113) % size, 2, 6);
    }

    // Secondary (ジョロウグモの腹部: 鮮やかな黄色地＋金属光沢のある青黒横縞＋後端の赤斑紋)
    secCtx.fillStyle = '#e6c317';
    secCtx.fillRect(0, 0, 256, 256);

    // 腹部の青黒色横縞バンドと斑点
    const stripeYs = [22, 68, 118, 168];
    secCtx.fillStyle = '#1e293b';
    for (const sy of stripeYs) {
      secCtx.fillRect(0, sy, 256, 22);
      // 縞の境界に微細な毛並みギザギザ
      for (let x = 0; x < 256; x += 6) {
        secCtx.fillRect(x, sy - 3, 3, 28);
      }
    }
    // 縦の破線模様
    secCtx.fillStyle = '#0f172a';
    secCtx.fillRect(118, 0, 20, 200);

    // 腹部後端・裏側の鮮やかな紅赤色（ジョロウグモの特徴）
    const redGrad = secCtx.createLinearGradient(0, 195, 0, 256);
    redGrad.addColorStop(0, '#dc2626');
    redGrad.addColorStop(1, '#7f1d1d');
    secCtx.fillStyle = redGrad;
    secCtx.fillRect(0, 198, 256, 58);

    // 腹部全体のベルベット微毛ノイズ
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2400; i++) {
      const x = (i * 53) % 256;
      const y = (i * 97) % 256;
      secCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.12)';
      secCtx.fillRect(x, y, 1, 4);
      bCtx.fillStyle = i % 2 === 0 ? '#5e5e5e' : '#a2a2a2';
      bCtx.fillRect(x, y, 1, 4);
    }

    drawCompoundEye('#991b1b', '#ef4444', '#000000');
  }

  // 翅（Wing）テクスチャ：精緻な翅脈（ベイン）＋縁紋（スティグマ）＋虹色薄膜干渉ハイライト
  const wingCanvas = document.createElement('canvas');
  wingCanvas.width = 512;
  wingCanvas.height = 256;
  const wCtx = wingCanvas.getContext('2d');

  // 薄膜ベース（微かな虹色干渉グラデーション）
  const wGrad = wCtx.createLinearGradient(0, 0, 512, 256);

  if (baseSpecies === 'beetle') {
    wGrad.addColorStop(0, 'rgba(180, 110, 45, 0.58)');
    wGrad.addColorStop(0.6, 'rgba(140, 82, 32, 0.46)');
    wGrad.addColorStop(1, 'rgba(90, 50, 20, 0.35)');
  } else if (baseSpecies === 'mantis') {
    wGrad.addColorStop(0, 'rgba(140, 210, 95, 0.62)');
    wGrad.addColorStop(0.5, 'rgba(175, 235, 130, 0.48)');
    wGrad.addColorStop(1, 'rgba(120, 190, 80, 0.36)');
  } else {
    // トンボ等の透明翅
    wGrad.addColorStop(0, 'rgba(220, 242, 255, 0.42)');
    wGrad.addColorStop(0.45, 'rgba(240, 253, 250, 0.32)');
    wGrad.addColorStop(0.75, 'rgba(254, 240, 255, 0.36)');
    wGrad.addColorStop(1, 'rgba(210, 235, 255, 0.28)');
  }
  wCtx.fillStyle = wGrad;
  wCtx.fillRect(0, 0, 512, 256);

  // 主翅脈（前縁脈・亜前縁脈・径脈）
  wCtx.strokeStyle = speciesId === 'beetle' ? 'rgba(68, 32, 10, 0.85)' : 'rgba(24, 28, 32, 0.82)';
  wCtx.lineWidth = 3.5;
  const mainVeins = [14, 34, 68, 115, 175];
  for (const vy of mainVeins) {
    wCtx.beginPath();
    wCtx.moveTo(0, vy * 0.45 + 10);
    wCtx.quadraticCurveTo(260, vy * 0.75, 504, vy + 25);
    wCtx.stroke();
  }

  // 多角形セルの網目翅脈（トンボ・カブトムシ・カマキリのリアルな翅脈メッシュ）
  wCtx.lineWidth = 1.2;
  wCtx.strokeStyle = speciesId === 'beetle' ? 'rgba(85, 42, 16, 0.55)' : 'rgba(30, 35, 42, 0.52)';
  for (let x = 18; x < 496; x += 22) {
    for (let y = 12; y < 236; y += 20) {
      const jitterX = Math.sin(x * 0.3 + y * 0.2) * 5;
      const jitterY = Math.cos(x * 0.2 - y * 0.3) * 4;
      wCtx.strokeRect(x + jitterX, y + jitterY, 20, 18);
    }
  }

  // トンボ特有の縁紋（スティグマ：翅端前縁の黒い矩形斑）と結節（ノodus）
  if (speciesId === 'dragonfly') {
    wCtx.fillStyle = 'rgba(18, 20, 24, 0.92)';
    wCtx.fillRect(395, 10, 52, 18);
    wCtx.fillRect(235, 8, 8, 16);
  }

  const mapTex = new THREE.CanvasTexture(bodyCanvas);
  mapTex.colorSpace = THREE.SRGBColorSpace;
  mapTex.wrapS = THREE.RepeatWrapping;
  mapTex.wrapT = THREE.RepeatWrapping;

  const secTex = new THREE.CanvasTexture(secCanvas);
  secTex.colorSpace = THREE.SRGBColorSpace;
  secTex.wrapS = THREE.RepeatWrapping;
  secTex.wrapT = THREE.RepeatWrapping;

  const bumpTex = new THREE.CanvasTexture(bumpCanvas);
  bumpTex.wrapS = THREE.RepeatWrapping;
  bumpTex.wrapT = THREE.RepeatWrapping;

  const eyeTex = new THREE.CanvasTexture(eyeCanvas);
  eyeTex.colorSpace = THREE.SRGBColorSpace;

  wingTex = new THREE.CanvasTexture(wingCanvas);
  wingTex.colorSpace = THREE.SRGBColorSpace;

  const result = {
    primaryMap: mapTex,
    secondaryMap: secTex,
    bumpMap: bumpTex,
    eyeMap: eyeTex,
    wingMap: wingTex
  };
  insectTextureCache.set(speciesId, result);
  return result;
}
