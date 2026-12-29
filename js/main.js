// js/main.js
// ゲームメインループ・昆虫選択画面3Dプレビュー・カメラ制御・HUD更新・入力管理

import { SavePanel } from './v13save.js';
import { SunGlow, dawnWeight } from './v11light.js';
import { drawLocalMap } from './v12map.js';
import { Zukan } from './v8zukan.js';
import { COASTLINES, RAILWAYS } from './japanGeo.js';
import { FirstEatCinema } from './v8firsteat.js';
import { V9 } from './v9.js';
import * as THREE from 'three';
import {
  INSECT_SPECIES,
  GROWTH_STAGES,
  EVOLUTION_UPGRADES,
  NAMED_DISTRICT_BOSSES,
  PREY_UNLOCK_LIST,
  ZONES,
  TOKYO_LANDMARKS,
  JAPAN_REGIONS,
  JAPAN_LANDMARKS,
  WATER_CURRENTS,
  WORLD_BOUNDS,
  TIME_OF_DAY_PHASES,
  INSECT_THREAT_LEVELS,
  TERRITORY_SYSTEM,
  UNDERGROUND_SYSTEMS,
  MOVEMENT_MODES,
  SURVIVAL_CONFIG,
  SAFE_START_CONFIG,
  getJapanRegionAt,
  getNearestJapanLandmark,
  formatBodyLength,
  GEO_TIERS
} from './constants.js';
import { syncScale, syncView } from './v15scale.js';
import { MicroAmbient } from './v15ambient.js';
import { createInsectModel, preloadInsectModels, setMainInsectEnvMap, PlayerInsect } from './insects.js';
import { WorldManager } from './world.js';
import { GeoWorld } from './v14world.js';
import { drawGeoMap } from './v14map.js';
import { PreyManager } from './prey.js';
import { HumanSocietyManager } from './society.js';
import { SoundManager } from './sound.js';
import { JuiceManager } from './juice.js';
import { hasSeenPrologue } from './prologueMovie.js';
import { selection, initSelectionUI, getPrologue, setStartButtonState } from './selectionUI.js';
import { MobileUIController, getEvolutionSvgIcon } from './mobileUi.js';

const SHADER_DEBUG = new URLSearchParams(window.location.search).has('debug');

class InsectWorldGame {
  constructor() {
    this.selectedSpeciesId = 'ant';
    this.selectedFilter = 'all';
    this.isPlaying = false;
    this.isGameOver = false;
    this.reachedTenMeters = false;
    this.currentZoneId = null;

    // 入力状態（キーボード＋スマホバーチャルスティック統合）
    this.input = {
      forward: false,
      backward: false,
      left: false,
      right: false,
      stickX: 0,
      stickY: 0,
      camLeft: false,
      camRight: false,
      abilityHold: false,
      sneakHold: false,
      sprintHold: false,
      restHold: false
    };

    // カメラ角度
    this.cameraYaw = 0;
    this.cameraPitch = 0.36;
    this.isPointerDragging = false;
    this.lastPointerX = 0;
    this.lastPointerY = 0;

    // 駆除隊出動カットイン（短いシネマティックカメラ＋黒帯テロップ）
    this.dispatchCutin = null; // { entity, elapsed, duration, startAngle, prevFov }
    this._lastDispatchCutinAtMs = -Infinity;

    // V6: ボス遭遇カットイン＆進化3択キュー
    this.bossCutin = null;
    this.evolutionQueue = [];
    this._lastOfferedUpgradeSetKey = '';
    this._currentEvolutionChoices = [];

    // ゲーム内時間（0.0〜24.0時、初期は12:00昼）と天候（clear / rain / fog）
    this.gameHour = 12.0;
    this.weatherId = 'clear';
    this.weatherTimer = 55.0;

    // サウンド＆ジュースシステム
    this.soundManager = new SoundManager();
    this.ambient = new MicroAmbient();
    this.juiceManager = null;

    // スマホ実機で選択画面だけ先に描画され、出発ボタンが無反応になる問題への対策。
    // 重い3Dワールド生成より先に選択UIとスマホUIを結び、読み込み中のタップは
    // 準備完了と同時に開始する予約として受け付ける。
    this._isReady = false;
    this._initError = null;
    this._pendingStartSpeciesId = null;
    this.modelsReadyPromise = new Promise((resolve) => {
      this._resolveModelsReady = resolve;
    });
    this._buildSelectionUI();
    this.mobileUi = new MobileUIController(this);
    if (selection.startRequested) {
      this._pendingStartSpeciesId = this.selectedSpeciesId;
      this._setStartButtonState('queued');
    } else {
      this._setStartButtonState('loading');
    }

    this.lastTime = performance.now();
    this.lastRawFrameTime = this.lastTime;
    this.frameTimeHistory = [];
    this.fpsFrameCount = 0;
    this.fpsAccumTime = 0;
    this.currentFps = 60;
    this.lastConsoleLogTime = 0;
    this._animate = this._animate.bind(this);

    // 一度描画とタップ受付を返してから重い初期化へ入る。
    requestAnimationFrame(() => {
      setTimeout(() => this._initHeavySystems(), 0);
    });
  }

  _setStartButtonState(state) {
    setStartButtonState(state);
  }

  async _initHeavySystems() {
    try {
      this._initMainRenderer();
      this._bindEvents();
      // プレビュー用WebGLは本体の後。選択画面の応答を優先する。
      await new Promise((resolve) => setTimeout(resolve, 0));
      this._initPreviewRenderer();

      // プロローグムービー: 初回だけ自動再生し、終わったら種選択へ。
      // 2回目以降は種選択画面の「プロローグを見る」から再生する。
      this.prologue = getPrologue();

      // 初回描画の前にシェーダーを非同期で用意し、待ち時間中もタップに応答する
      await this.renderer.compileAsync(this.scene, this.camera);

      this._isReady = true;
      this._setStartButtonState('ready');
      requestAnimationFrame(this._animate);

      const pendingSpeciesId = this._pendingStartSpeciesId;
      this._pendingStartSpeciesId = null;
      if (pendingSpeciesId) {
        this.startGame(pendingSpeciesId);
      } else if (!hasSeenPrologue()) {
        this.prologue.start();
      }

      // Blenderモデルは開始を止めない。選択中の種を先に、残りは順番に読み込む。
      preloadInsectModels((loadedId) => {
        if (loadedId === this.selectedSpeciesId && !this.isPlaying) {
          this._updatePreviewModel(loadedId);
        }
        if (this.player && this.player.speciesId === loadedId && !this.player.isBlenderAsset) {
          this.player._rebuildInsectMesh();
        }
      }, this.selectedSpeciesId).then((result) => {
        if (this.preyManager?.rebuildInsectModels) {
          this.preyManager.rebuildInsectModels();
        }
        this._resolveModelsReady?.(result);
      }).catch((err) => {
        console.warn('[InsectWorldGame] model preload failed', err);
        this._resolveModelsReady?.([]);
      });
    } catch (err) {
      console.error('[InsectWorldGame] initialization failed', err);
      this._initError = err;
      this._setStartButtonState('error');
      this._resolveModelsReady?.([]);
    }
  }

  _initMainRenderer() {
    this.canvasContainer = document.getElementById('game-canvas-container');
    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(
      60,
      window.innerWidth / window.innerHeight,
      0.08,
      2800
    );

    // 実寸の地図は足元の数ミリから遠くの街まで一度に描くので、奥行きの精度を対数で持つ
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', logarithmicDepthBuffer: !location.search.includes('map=classic') });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, document.body.classList.contains('is-mobile-ui') ? 1.5 : 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.sunGlow = new SunGlow(this.renderer);
    // シェーダーのエラー確認は同期待ちで画面を数秒固めるため、?debug の時だけ行う
    this.renderer.debug.checkShaderErrors = SHADER_DEBUG;
    this.canvasContainer.appendChild(this.renderer.domElement);

    // PMREM環境光は昆虫GLB専用に軽量スタジオドームから生成（初回フレーム描画後に遅延生成して起動時のUI表示を高速化）
    this.sceneEnvTexture = null;
    this._scheduleMainEnvMap();

    // 3Dワールドを初期生成（背景としても機能）
    // ふだんは実寸の地球。?map=classic で以前の作り物の街
    const classic = new URLSearchParams(location.search).get('map') === 'classic';
    this.worldManager = classic ? new WorldManager(this.scene) : new GeoWorld(this.scene);
    if (this.worldManager.isGeo) this.worldManager.onTravel = (lat, lon) => this.travel(lat, lon);
    this.juiceManager = new JuiceManager(this.scene);

    // ミニマップCanvas
    this.minimapCanvas = document.getElementById('minimap-canvas');
    this.minimapCtx = this.minimapCanvas ? this.minimapCanvas.getContext('2d') : null;
  }

  _initPreviewRenderer() {
    const previewContainer = document.getElementById('insect-3d-preview');
    if (!previewContainer) return;

    this.previewScene = new THREE.Scene();
    this.previewScene.background = new THREE.Color(0x131c26);

    this.previewCamera = new THREE.PerspectiveCamera(42, 300 / 175, 0.1, 50);
    this.previewCamera.position.set(2.1, 1.55, 2.5);
    this.previewCamera.lookAt(0, 0.45, 0);

    const amb = new THREE.AmbientLight(0xffffff, 0.75);
    this.previewScene.add(amb);
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.85);
    this.previewScene.add(hemi);
    const dir = new THREE.DirectionalLight(0xfff4d6, 1.85);
    dir.position.set(4, 6, 4);
    this.previewScene.add(dir);
    const rim = new THREE.DirectionalLight(0x93c5fd, 1.15);
    rim.position.set(-4, 3, -3);
    this.previewScene.add(rim);

    const pedGeo = new THREE.CylinderGeometry(1.35, 1.5, 0.16, 28);
    const pedMat = new THREE.MeshStandardMaterial({ color: 0x263545, roughness: 0.4, metalness: 0.3 });
    const pedestal = new THREE.Mesh(pedGeo, pedMat);
    pedestal.position.y = -0.08;
    this.previewScene.add(pedestal);

    this.previewRenderer = new THREE.WebGLRenderer({ antialias: true });
    this.previewRenderer.setSize(300, 175);
    this.previewRenderer.setPixelRatio(Math.min(window.devicePixelRatio, document.body.classList.contains('is-mobile-ui') ? 1 : 2));
    this.previewRenderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.previewRenderer.toneMappingExposure = 1.12;
    this.previewRenderer.debug.checkShaderErrors = SHADER_DEBUG;
    // プレビューは3点スタジオライトで光沢表現し、重複PMREMコンパイルによる起動遅延を回避
    previewContainer.innerHTML = '';
    previewContainer.appendChild(this.previewRenderer.domElement);

    this._updatePreviewModel(this.selectedSpeciesId);
  }

  _ensureMainEnvMap() {
    if (this.sceneEnvTexture || !this.renderer) return;
    this.sceneEnvTexture = this._createFastStudioEnvMap(this.renderer);
    setMainInsectEnvMap(this.sceneEnvTexture);
  }

  _scheduleMainEnvMap() {
    setTimeout(() => {
      if (!this.sceneEnvTexture && this.renderer) {
        this._ensureMainEnvMap();
      }
    }, 80);
  }

  /**
   * 昆虫の金属光沢・クチクラ反射用の軽量スタジオIBL環境マップを生成
   * （RoomEnvironmentの3D多重描画を避け、高速起動と鮮明なスペキュラ反射を両立）
   */
  _createFastStudioEnvMap(renderer) {
    const w = 64;
    const h = 32;
    const data = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) {
      const v = y / (h - 1); // 0=天頂, 1=地面
      for (let x = 0; x < w; x++) {
        const u = x / (w - 1);
        const sky = Math.max(0, 1 - v * 1.45);
        const horizon = Math.exp(-Math.pow((v - 0.52) * 5.0, 2));
        const keySpot = Math.exp(-Math.pow((u - 0.28) * 6.0, 2) - Math.pow((v - 0.22) * 5.5, 2));
        const rimSpot = Math.exp(-Math.pow((u - 0.78) * 6.5, 2) - Math.pow((v - 0.34) * 5.5, 2));
        const ground = Math.max(0, (v - 0.52) * 2.0);
        const r = Math.min(255, Math.round(38 + sky * 145 + horizon * 70 + keySpot * 140 + rimSpot * 85 + ground * 26));
        const g = Math.min(255, Math.round(44 + sky * 165 + horizon * 76 + keySpot * 136 + rimSpot * 105 + ground * 32));
        const b = Math.min(255, Math.round(48 + sky * 185 + horizon * 82 + keySpot * 124 + rimSpot * 125 + ground * 24));
        const idx = (y * w + x) * 4;
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = 255;
      }
    }
    const equirect = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
    equirect.mapping = THREE.EquirectangularReflectionMapping;
    equirect.colorSpace = THREE.SRGBColorSpace;
    equirect.needsUpdate = true;
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromEquirectangular(equirect).texture;
    equirect.dispose();
    pmrem.dispose();
    return envTex;
  }

  setTouchMoveVector(x, y) {
    this.input.stickX = Number.isFinite(x) ? THREE.MathUtils.clamp(x, -1, 1) : 0;
    this.input.stickY = Number.isFinite(y) ? THREE.MathUtils.clamp(y, -1, 1) : 0;
  }

  _updatePreviewModel(speciesId) {
    if (!this.previewScene) return;
    if (this.previewModelMesh) {
      this.previewScene.remove(this.previewModelMesh);
    }
    const model = createInsectModel(speciesId, { isPreview: true });
    this.previewModelMesh = model.root;
    this.previewScene.add(this.previewModelMesh);
  }

  // カード・タブ・出発ボタンは selectionUI.js が本体より先に結んでいる。ここでは本体側の処理を引き継ぐ。
  _buildSelectionUI() {
    initSelectionUI();
    this.selectedSpeciesId = selection.speciesId;
    selection.onSelect = (spec) => {
      this.selectedSpeciesId = spec.id;
      if (this._pendingStartSpeciesId) this._pendingStartSpeciesId = spec.id;
      this._updatePreviewModel(spec.id);
    };
    selection.onStart = () => {
      if (this._initError) {
        window.location.reload();
        return;
      }
      if (!this._isReady) {
        this._pendingStartSpeciesId = this.selectedSpeciesId;
        this._setStartButtonState('queued');
        return;
      }
      this.startGame(this.selectedSpeciesId);
    };

    const respawnBtn = document.getElementById('respawn-btn');
    respawnBtn.addEventListener('click', () => {
      this.respawnPlayer();
    });

    const reselectBtn = document.getElementById('reselect-btn');
    reselectBtn.addEventListener('click', () => {
      this.askReturnToTitle();
    });

    document.getElementById('reselect-cancel-btn')?.addEventListener('click', () => {
      this.closeReturnConfirm();
    });
    document.getElementById('reselect-ok-btn')?.addEventListener('click', () => {
      this.closeReturnConfirm();
      this.mobileUi?.openSettingsModal(false);
      this.returnToTitle();
    });
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape') this.closeReturnConfirm();
    });
  }

  // 押しっぱなし扱いの移動入力を解除する
  _resetMovementInput() {
    if (!this.input) return;
    for (const key of Object.keys(this.input)) {
      if (typeof this.input[key] === 'boolean') this.input[key] = false;
      else if (typeof this.input[key] === 'number') this.input[key] = 0;
    }
  }

  isReturnConfirmOpen() {
    const el = document.getElementById('reselect-confirm');
    return !!el && !el.classList.contains('hidden');
  }

  // 戻る操作は必ず確認を挟む。取り消すと元の画面（設定／ゲームオーバー）がそのまま残る。
  askReturnToTitle() {
    const el = document.getElementById('reselect-confirm');
    const ok = document.getElementById('reselect-ok-btn');
    if (!el || !ok) return;
    this._resetMovementInput();
    el.classList.remove('hidden');
    // 連打の2打目がそのまま確定にならないように、少しの間は押せなくする
    ok.disabled = true;
    clearTimeout(this._returnConfirmTimer);
    this._returnConfirmTimer = setTimeout(() => { ok.disabled = false; }, 600);
  }

  closeReturnConfirm() {
    clearTimeout(this._returnConfirmTimer);
    document.getElementById('reselect-confirm')?.classList.add('hidden');
  }

  setFirstPerson(on) {
    this.firstPerson = on;
    try { localStorage.setItem('insectWorldViewV13', on ? '1' : ''); } catch { /* 保存できない時はこのまま */ }
    if (!on && this.player?.mesh) this.player.mesh.visible = true;
    if (!on) {
      this.camera.near = this.thirdNear;
      this.camera.updateProjectionMatrix();
    }
    this._labelView();
    if (this.player) this._updateCamera(1);
  }

  _labelView() {
    for (const b of document.querySelectorAll('[data-v13="view"]')) b.textContent = `視点: ${this.firstPerson ? '一人称' : '三人称'}`;
  }

  /** 一人称。虫の目の高さから、向いている方向を見る */
  _updateFirstPerson() {
    const p = this.player;
    const ws = p.worldScale;
    const yaw = this.cameraYaw;
    const pitch = THREE.MathUtils.clamp(this.cameraPitch - 0.36, -0.9, 1.0);
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const eye = new THREE.Vector3(p.position.x + Math.sin(p.yaw) * ws * 0.62, p.position.y + ws * 0.66, p.position.z + Math.cos(p.yaw) * ws * 0.62);
    // 壁の中には入れない
    if (!p.isUnderground) this.worldManager.v7.clipCamera(p.position, eye, ws > 2 ? ws : 0);
    this.camera.position.copy(eye);
    if (this.juiceManager?.shakeRemaining > 0) this.camera.position.add(this.juiceManager.shakeOffset);
    this.camera.near = Math.max(0.008, ws * 0.06);
    const portrait = window.innerHeight > window.innerWidth;
    this.camera.fov = portrait ? 92 : 78;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(eye.x + fx * Math.cos(pitch), eye.y - Math.sin(pitch), eye.z + fz * Math.cos(pitch));
    p.mesh.visible = false;
  }

  startGame(speciesId) {
    this._ensureMainEnvMap();
    // プロローグ再生中に開始されたら、ムービーを畳んでから始める
    if (this.prologue?.active) this.prologue.finish(true, false);
    document.documentElement.classList.remove('prologue-pending');
    // 既存のプレイヤーや獲物をクリーンアップ
    this._cleanupActiveSession();

    this.selectedSpeciesId = speciesId;
    selection.speciesId = speciesId;
    // V11: 朝日から始める
    this.gameHour = 6.3;
    if (this.worldManager.isGeo) this.worldManager.setK(GEO_TIERS[1]);
    this.player = new PlayerInsect(this.scene, speciesId);
    if (this.worldManager.isGeo) this._spawnAt(0, 0);
    this.worldManager.primeChunksAt(
      this.player.position.x,
      this.player.position.z,
      this.player.worldScale,
      this.player.stageObj.stage
    );
    this.preyManager = new PreyManager(
      this.scene,
      this.worldManager,
      speciesId,
      this.juiceManager,
      this.soundManager
    );
    this.societyManager = new HumanSocietyManager(
      this.scene,
      this.worldManager,
      this.juiceManager,
      this.soundManager
    );
    this.worldManager.v7.reset();
    this.worldManager.town.reset();
    this.preyManager.setSocietyManager(this.societyManager);
    this.societyManager.onExterminatorDispatch = (ent) => this._maybeStartDispatchCutin(ent);
    this.preyManager.onExterminatorDispatch = (ent) => this._maybeStartDispatchCutin(ent);
    this.zukan ||= new Zukan(this);
    this.zukan.setup();
    this.firstEat ||= new FirstEatCinema(this);
    this.firstEat.reset();
    this.preyManager.onPreyEaten = (ent) => this.firstEat.onEaten(ent);
    this.preyManager.onBossEncounter = (ent) => {
      this.zukan.onEncounter(ent);
      this._startBossEncounterCutin(ent);
    };
    this.preyManager.onBossDefeated = (ent, gpEarned) => {
      this.zukan.onDefeat(ent);
      this.showEvolutionModal({
        source: 'boss',
        bossName: ent.displayName,
        districtName: ent.districtName || '東京',
        gpEarned
      });
    };
    this.player.onDestructionIncident = (hits, onEventText) => {
      if (!this.societyManager || !hits || hits.length === 0) return;
      const first = hits[0];
      const name = first?.building?.name || '街頭施設';
      this.societyManager.reportIncident({
        type: 'destruction',
        pos: this.player.position,
        player: this.player,
        preyManager: this.preyManager,
        label: `${name}の破壊`,
        onEventText
      });
    };
    this.worldManager.preyManager = this.preyManager;
    this.v9 ||= new V9(this);
    this.v9.start();

    this.cameraYaw = Math.PI;
    this.cameraPitch = 0.36;
    this._lastDispatchCutinAtMs = -Infinity;
    this.bossCutin = null;
    this.evolutionQueue = [];
    this._lastOfferedUpgradeSetKey = '';
    this._currentEvolutionChoices = [];
    this._lastHudEvoKey = '';
    this._lastHudBossKey = '';
    this.isPlaying = true;
    this.isGameOver = false;
    this.reachedTenMeters = false;
    this.currentZoneId = null;
    this._lastHudPreyStage = -1;
    this._lastMinimapDrawTime = 0;

    // 開始直後のカメラ位置をプレイヤー背後へ即座に合わせる
    this._updateCamera(1);

    document.getElementById('selection-screen').classList.add('hidden');
    document.getElementById('hud-overlay').classList.remove('hidden');
    document.getElementById('gameover-modal').classList.add('hidden');
    document.getElementById('evolution-modal')?.classList.add('hidden');
    document.getElementById('boss-cutin')?.classList.add('hidden');
    this.mobileUi?.updateForSpecies(speciesId);
    this.mobileUi?.syncModeClass();

    this.showEventBanner(
      `${this.player.spec.name}（${formatBodyLength(this.player.bodyLength)}）として出現`
    );
    this._updateHUD();
  }

  /** 実寸の地図での出発地点 */
  _spawnAt(x, z) {
    const world = this.worldManager;
    const p = this.player;
    const y = world.height(x, z);
    p.spec = { ...p.spec, spawnPos: { x, y, z } };
    p.position.set(x, y, z);
    p.velocity.set(0, 0, 0);
    p.flightOffset = 0;
    p.floorY = y;
    p.isClimbingWall = p.isClimbingTree = false;
    p.climbWall = null;
    world.wantSnap = true;
  }

  /** 地図で選んだ場所へ移る */
  travel(lat, lon, name) {
    const world = this.worldManager;
    if (!world.isGeo) return;
    const v9 = this.v9;
    if (v9 && this.player) {
      v9.war.reset();
      v9.cine.reset();
      // 出動中の部隊は、元の場所に置いていく
      for (const u of v9.crisis.units) {
        u.mesh.removeFromParent();
        if (u.v) world.traffic.removeVehicle(u.v);
      }
      for (const s of v9.crisis.shells) s.mesh.removeFromParent();
      v9.crisis.units = [];
      v9.crisis.shells = [];
      v9.crisis.fortress = null;
    }
    world.travel(lat, lon);
    if (!this.player) return;
    v9?.director._buildStations();
    this._spawnAt(0, 0);
    this.societyManager?.reset();
    this.preyManager?.resetSafeStart?.(SAFE_START_CONFIG.graceDurationSec);
    this.cameraYaw = Math.PI;
    this._lastMinimapDrawTime = 0;
    this._updateCamera(1);
    this.camera.position.set(0, this.player.position.y + 3, -6);
    this.showEventBanner(`${name || '選んだ場所'} へ移動しました`);
    this._updateHUD();
  }

  _cleanupActiveSession() {
    this._endDispatchCutin();
    this.v9?.stop();
    this.zukan?.close();
    this.zukan?.stopPv();
    this.firstEat?.reset();
    this._endBossCutin();
    this.evolutionQueue = [];
    document.getElementById('evolution-modal')?.classList.add('hidden');
    if (this.player) {
      this.scene.remove(this.player.mesh);
      for (const trap of this.player.webTraps) {
        this.scene.remove(trap.mesh);
      }
      this.player = null;
    }
    if (this.preyManager) {
      for (const ent of this.preyManager.entities) {
        this.scene.remove(ent.mesh);
      }
      this.preyManager = null;
    }
    if (this.societyManager) {
      this.societyManager.dispose();
      this.societyManager = null;
    }
    if (this.worldManager) {
      this.worldManager.preyManager = null;
    }
  }

  respawnPlayer() {
    if (!this.player) return;
    this._endDispatchCutin();
    this.player.hp = this.player.maxHp;
    this.player.invincibleTimer = 2.5;
    this.player.trapSlowTimer = 0;
    this.player.trapSlowMult = 1.0;
    this.societyManager?.reset();
    this.preyManager?.resetSafeStart?.(SAFE_START_CONFIG.graceDurationSec);
    if (this.worldManager.isGeo) this._spawnAt(this.player.position.x, this.player.position.z);
    else this.player.position.set(
      this.player.spec.spawnPos.x,
      this.player.spec.spawnPos.y,
      this.player.spec.spawnPos.z
    );
    this.player.velocity.set(0, 0, 0);
    this.worldManager.primeChunksAt(
      this.player.position.x,
      this.player.position.z,
      this.player.worldScale,
      this.player.stageObj.stage
    );
    this.isGameOver = false;
    document.getElementById('gameover-modal').classList.add('hidden');
    this.showEventBanner(this.worldManager.isGeo ? '現在の成長段階を維持したまま、その場に復活しました！' : '現在の成長段階を維持したまま公園に復活しました！');
  }

  returnToTitle() {
    this._cleanupActiveSession();
    this.isPlaying = false;
    this.isGameOver = false;
    document.getElementById('gameover-modal').classList.add('hidden');
    document.getElementById('hud-overlay').classList.add('hidden');
    document.getElementById('selection-screen').classList.remove('hidden');
  }

  _bindEvents() {
    this.savePanel = new SavePanel(this);
    try { this.firstPerson = localStorage.getItem('insectWorldViewV13') === '1'; } catch { this.firstPerson = false; }
    this._labelView();
    document.addEventListener('click', (e) => {
      const act = e.target.closest?.('[data-v13], #load-save-btn');
      if (!act) return;
      if (act.id === 'load-save-btn' || act.dataset.v13 === 'save') {
        document.getElementById('field-menu-close')?.click();
        this.savePanel.open();
      } else if (act.dataset.v13 === 'view') this.setFirstPerson(!this.firstPerson);
    });
    const fieldMenu = document.getElementById('field-menu');
    // 記録画面は HUD の外に出す。HUD はクリックを背後の3D画面へ通すので、中に置くと押せなくなる
    if (fieldMenu) document.body.appendChild(fieldMenu);
    const toggleFieldMenu = (force) => {
      if (!fieldMenu) return;
      const show = force !== undefined ? force : fieldMenu.classList.contains('hidden');
      fieldMenu.classList.toggle('hidden', !show);
      document.body.classList.toggle('field-menu-open', show);
      if (show) this._resetMovementInput();
    };
    this._toggleFieldMenu = toggleFieldMenu;
    const toggleMap = () => {
      if (this.worldManager?.isGeo) return this.v9?.map.open();
      this.mapLocal = this.mapLocal === false;
      this._lastMinimapDrawTime = 0;
      if (this.isPlaying) this._renderMinimap();
    };
    document.getElementById('minimap-canvas')?.addEventListener('click', toggleMap);
    window.addEventListener('keydown', (e) => e.code === 'KeyN' && this.isPlaying && toggleMap());
    document.getElementById('field-menu-btn')?.addEventListener('click', () => toggleFieldMenu());
    document.getElementById('field-menu-close')?.addEventListener('click', () => toggleFieldMenu(false));
    window.addEventListener('keydown', (e) => {
      if ((e.code === 'Tab' || e.code === 'KeyM') && this.isPlaying && !this.dispatchCutin) {
        e.preventDefault();
        toggleFieldMenu();
      } else if (e.code === 'Escape') {
        toggleFieldMenu(false);
      }
    });
    window.addEventListener('resize', () => {
      if (!this.camera || !this.renderer) return;
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    window.addEventListener('keydown', (e) => {
      // カットイン中は任意のキーでスキップ（入力は受け付けない）
      if (this.dispatchCutin) {
        e.preventDefault();
        this._endDispatchCutin();
        return;
      }
      if (this.bossCutin) {
        e.preventDefault();
        this._endBossCutin();
        return;
      }
      if (this.isEvolutionModalOpen()) {
        if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') {
          const idx = Number(e.code.replace('Digit', '')) - 1;
          const choice = this._currentEvolutionChoices?.[idx];
          if (choice) this._selectEvolutionUpgrade(choice.id);
        }
        return;
      }
      const code = e.code;
      if (code === 'KeyW' || code === 'ArrowUp') this.input.forward = true;
      if (code === 'KeyS' || code === 'ArrowDown') this.input.backward = true;
      if (code === 'KeyA' || code === 'ArrowLeft') this.input.left = true;
      if (code === 'KeyD' || code === 'ArrowRight') this.input.right = true;
      if (code === 'KeyQ') this.input.camLeft = true;
      if (code === 'KeyE') this.input.camRight = true;

      // Tキーでフェロモン縄張りマーキング発動（Stage 4+ 解禁、§6-2）
      if (code === 'KeyT' && this.isPlaying && !this.isGameOver) {
        e.preventDefault();
        this.player?.markTerritory(
          this.worldManager,
          (msg) => this.showEventBanner(msg),
          this.soundManager,
          this.juiceManager
        );
      }

      // §5-3 [C]キーで忍び歩き（Sneak）トグル、[Ctrl]キーで忍び歩きホールド
      if (code === 'KeyC' && this.isPlaying && !this.isGameOver) {
        e.preventDefault();
        if (this.player) {
          const nextMode = this.player.movementMode === 'sneak' ? 'normal' : 'sneak';
          this.player.setMovementMode(nextMode, (msg) => this.showEventBanner(msg));
        }
      }
      if (code === 'ControlLeft' || code === 'ControlRight') {
        this.input.sneakHold = true;
      }

      // §5-3 [V]キーで疾走（Sprint）トグル
      if (code === 'KeyV' && this.isPlaying && !this.isGameOver) {
        e.preventDefault();
        if (this.player) {
          const nextMode = this.player.movementMode === 'sprint' ? 'normal' : 'sprint';
          this.player.setMovementMode(nextMode, (msg) => this.showEventBanner(msg));
        }
      }

      // §5-1 [G]キーで仕留めた獲物（またはアリ拘束中の獲物）の引きずり運搬トグル
      if (code === 'KeyG' && this.isPlaying && !this.isGameOver) {
        e.preventDefault();
        this.player?.toggleDragEntity(this.preyManager, (msg) => this.showEventBanner(msg));
      }

      // §5-2 [R]キーで安全地帯（地下・巣穴・茂み）での休息・部位負傷回復
      if (code === 'KeyR' && this.isPlaying && !this.isGameOver) {
        this.input.restHold = true;
      }

      // §6-4 [F]キーで高空巡航飛行・上昇気流滑空の切替（ファストトラベルなしの長距離移動）
      if (code === 'KeyF' && this.isPlaying && !this.isGameOver) {
        e.preventDefault();
        this.player?.toggleHighAltitudeCruise(
          this.worldManager,
          (msg) => this.showEventBanner(msg),
          this.soundManager
        );
      }

      // F3キーでデバッグパネルの表示/非表示をトグル
      if (code === 'F3') {
        e.preventDefault();
        const dbgBox = document.getElementById('streaming-debug-box');
        if (dbgBox) dbgBox.classList.toggle('visible');
      }

      if (code === 'KeyV' && !e.repeat && this.isPlaying && !this.isGameOver) this.setFirstPerson(!this.firstPerson);

      if (code === 'Space' && this.isPlaying && !this.isGameOver) {
        e.preventDefault();
        // 押しっぱなしの連打で、すぐ着地してしまわないようにする
        if (e.repeat) return;
        this.input.abilityHold = true;
        this.player?.activateAbility(
          this.preyManager,
          (msg, stageUp) => {
            this.showEventBanner(msg, stageUp);
          },
          this.soundManager,
          this.worldManager,
          this.juiceManager
        );
      }

      if ((code === 'ShiftLeft' || code === 'ShiftRight') && this.isPlaying && !this.isGameOver) {
        if (this.player && this.player.canPounce && this.player.canPounce()) {
          this.player.triggerPounce(this.soundManager, (msg) => {
            this.showEventBanner(msg);
          });
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      const code = e.code;
      if (code === 'KeyW' || code === 'ArrowUp') this.input.forward = false;
      if (code === 'KeyS' || code === 'ArrowDown') this.input.backward = false;
      if (code === 'KeyA' || code === 'ArrowLeft') this.input.left = false;
      if (code === 'KeyD' || code === 'ArrowRight') this.input.right = false;
      if (code === 'KeyQ') this.input.camLeft = false;
      if (code === 'KeyE') this.input.camRight = false;
      if (code === 'ControlLeft' || code === 'ControlRight') this.input.sneakHold = false;
      if (code === 'KeyR') this.input.restHold = false;

      // Spaceキー離し（カブトムシ突進の即時停止）
      if (code === 'Space') {
        this.input.abilityHold = false;
        this.player?.releaseChargeAbility(this.soundManager, this.juiceManager);
      }
    });

    // マウスドラッグによるカメラ回転
    const dom = this.renderer.domElement;
    dom.addEventListener('mousedown', (e) => {
      if (this.dispatchCutin) {
        this._endDispatchCutin();
        return;
      }
      if (e.button === 0 || e.button === 2) {
        this.isPointerDragging = true;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.isPointerDragging) return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;

      this.cameraYaw -= dx * 0.0065;
      this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch + dy * 0.0045, 0.14, 1.15);
    });

    window.addEventListener('mouseup', () => {
      this.isPointerDragging = false;
    });

    // カットインの黒帯オーバーレイ自体へのタップ／クリックでもスキップ
    const cutinEl = document.getElementById('dispatch-cutin');
    if (cutinEl) {
      const skipCutin = (e) => {
        if (!this.dispatchCutin) return;
        e.preventDefault();
        this._endDispatchCutin();
      };
      cutinEl.addEventListener('mousedown', skipCutin);
      cutinEl.addEventListener('touchstart', skipCutin, { passive: false });
    }

    // ボス遭遇カットインのタップ／クリックでスキップ
    const bossCutinEl = document.getElementById('boss-cutin');
    if (bossCutinEl) {
      const skipBossCutin = (e) => {
        if (!this.bossCutin) return;
        e.preventDefault();
        this._endBossCutin();
      };
      bossCutinEl.addEventListener('mousedown', skipBossCutin);
      bossCutinEl.addEventListener('touchstart', skipBossCutin, { passive: false });
    }
  }

  /**
   * 駆除隊員が新規出動した瞬間のカットイン。
   * 出動は最短5.5秒間隔で最大4名まで続くため、毎回出すと操作を奪い続ける。
   * 前回表示から45秒以内は出さず、波の初回だけ見せる。
   */
  _maybeStartDispatchCutin(entity) {
    if (!this.isPlaying || this.isGameOver || !entity || this.dispatchCutin) return false;
    const nowMs = performance.now();
    if (nowMs - this._lastDispatchCutinAtMs < 45000) return false;
    this._lastDispatchCutinAtMs = nowMs;
    // 出動直後はメッシュ位置が未同期のため、映す前に合わせる
    if (entity.mesh) {
      entity.mesh.position.copy(entity.position);
      entity.mesh.rotation.y = entity.yaw || 0;
      entity.mesh.visible = true;
    }
    this.dispatchCutin = {
      entity,
      elapsed: 0,
      startedAtMs: nowMs,
      duration: 2.4,
      // プレイヤー側から隊員を捉える角度で入り、ゆっくり回り込みながら寄る
      startAngle:
        (this.player
          ? Math.atan2(this.player.position.x - entity.position.x, this.player.position.z - entity.position.z)
          : entity.yaw || 0) + 0.5,
      prevFov: this.camera.fov
    };
    // 入力を止める（押しっぱなし状態を持ち越さない）
    for (const k of Object.keys(this.input)) this.input[k] = false;
    this.isPointerDragging = false;
    document.getElementById('dispatch-cutin')?.classList.remove('hidden');
    document.getElementById('hud-overlay')?.classList.add('hidden');
    this.soundManager?.playPoliceSiren?.();
    this._updateDispatchCutinCamera();
    return true;
  }

  _endDispatchCutin() {
    if (!this.dispatchCutin) return;
    this.camera.fov = this.dispatchCutin.prevFov;
    this.camera.updateProjectionMatrix();
    this.dispatchCutin = null;
    document.getElementById('dispatch-cutin')?.classList.add('hidden');
    if (this.isPlaying) document.getElementById('hud-overlay')?.classList.remove('hidden');
    // カメラ位置は通常制御の補間で元の視点へ滑らかに戻る（yaw/pitchは変更していない）
  }

  _updateDispatchCutinCamera() {
    const cutin = this.dispatchCutin;
    if (!cutin) return;
    const ent = cutin.entity;
    if (!ent || !ent.alive) {
      this._endDispatchCutin();
      return;
    }
    const t = Math.min(1, cutin.elapsed / cutin.duration);
    const ease = t * t * (3 - 2 * t); // smoothstep
    const angle = cutin.startAngle + ease * 0.55;
    // 隊員モデルは worldScale 倍（約5.2倍）で描かれるため、距離・高さも連動させる
    const unit = Math.max(1, ent.worldScale || 1);
    const radius = unit * (3.2 - ease * 0.6);
    const height = unit * (0.85 - ease * 0.2);
    this.camera.position.set(
      ent.position.x + Math.sin(angle) * radius,
      ent.position.y + height,
      ent.position.z + Math.cos(angle) * radius
    );
    this.camera.fov = 46;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(ent.position.x, ent.position.y + unit * 1.0, ent.position.z);
  }

  /**
   * V6: 名前のある強い獲物（ボス）接近時の遭遇カットイン（短く、スキップ可）
   */
  _startBossEncounterCutin(ent) {
    if (!this.isPlaying || this.isGameOver || !ent || this.bossCutin || this.dispatchCutin) return false;
    if (this.isEvolutionModalOpen()) return false;

    const cutinEl = document.getElementById('boss-cutin');
    if (!cutinEl) return false;

    const tagEl = document.getElementById('boss-cutin-tag');
    const nameEl = document.getElementById('boss-cutin-name');
    const quoteEl = document.getElementById('boss-cutin-quote');
    const skipEl = cutinEl.querySelector('.boss-cutin-skip');
    if (tagEl) tagEl.textContent = `特殊個体 — ${ent.districtName || '東京'}`;
    if (nameEl) nameEl.textContent = ent.displayName;
    if (quoteEl) quoteEl.textContent = ent.bossQuote || '「縄張りを荒らす者は許さない」';
    if (skipEl) {
      skipEl.textContent = this.mobileUi?.isMobileViewport() ? 'タップでスキップ' : 'キー／タップでスキップ';
    }

    if (ent.mesh) {
      ent.mesh.position.copy(ent.position);
      ent.mesh.rotation.y = ent.yaw || 0;
      ent.mesh.visible = true;
    }

    this.bossCutin = {
      entity: ent,
      elapsed: 0,
      firstFrameRendered: false,
      startedAtMs: performance.now(),
      duration: 2.8,
      startAngle: Math.atan2(
        (this.player ? this.player.position.x : ent.position.x + 2) - ent.position.x,
        (this.player ? this.player.position.z : ent.position.z + 2) - ent.position.z
      ) + 0.35,
      prevFov: this.camera.fov
    };

    for (const k of Object.keys(this.input)) {
      this.input[k] = typeof this.input[k] === 'number' ? 0 : false;
    }
    this.isPointerDragging = false;
    this.juiceManager?.clearPopups?.();
    cutinEl.classList.remove('hidden');
    document.getElementById('hud-overlay')?.classList.add('hidden');
    this.soundManager?.playRankFanfare?.('S');
    this._updateBossCutinCamera();
    return true;
  }

  _endBossCutin() {
    if (!this.bossCutin) return;
    this.camera.fov = this.bossCutin.prevFov;
    this.camera.updateProjectionMatrix();
    this.bossCutin = null;
    document.getElementById('boss-cutin')?.classList.add('hidden');
    if (this.isPlaying && !this.dispatchCutin) {
      document.getElementById('hud-overlay')?.classList.remove('hidden');
    }
  }

  _updateBossCutinCamera() {
    const cutin = this.bossCutin;
    if (!cutin) return;
    const ent = cutin.entity;
    if (!ent || !ent.alive) {
      this._endBossCutin();
      return;
    }
    const t = Math.min(1, cutin.elapsed / cutin.duration);
    const ease = t * t * (3 - 2 * t);
    const angle = cutin.startAngle + ease * 0.45;
    const unit = Math.max(0.65, ent.worldScale || 0.8);
    const radius = unit * (4.1 - ease * 0.6);
    const height = unit * (2.5 - ease * 0.3);
    this.camera.position.set(
      ent.position.x + Math.sin(angle) * radius,
      ent.position.y + height,
      ent.position.z + Math.cos(angle) * radius
    );
    this.camera.fov = 48;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(ent.position.x, ent.position.y + unit * 0.45, ent.position.z);
  }

  _sanitizeMobileText(text) {
    const s = String(text ?? '');
    if (!this.mobileUi?.isMobileViewport()) return s;
    return s
      .replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF\uFE0F]/gu, '')
      .replace(/\[Space\]\s*/g, '固有能力ボタンで')
      .replace(/\[Shift\]\s*/g, '跳躍ボタンで')
      .replace(/\[F\]\s*/g, '飛行ボタンで')
      .replace(/\[G\]\s*/g, '運搬ボタンで')
      .replace(/\[C\]\s*/g, '忍び歩きで')
      .replace(/\[R\]\s*/g, '休息ボタンで')
      .replace(/\[Wキー\]/g, '前進操作')
      .replace(/キーで/g, 'で')
      .replace(/移動キー/g, 'スティック')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  showEventBanner(text, isStageUp = false) {
    const cleanText = this._sanitizeMobileText(text);
    const logEl = document.getElementById('hud-event-log');
    const isDanger = typeof cleanText === 'string' && (cleanText.includes('⚠️') || cleanText.includes('危険') || cleanText.includes('襲'));
    if (logEl) {
      logEl.textContent = String(cleanText).replace(/^[\s\u{1F300}-\u{1FAFF}\u2600-\u27BF\uFE0F]+/u, '');
      logEl.classList.remove('hidden');
      logEl.classList.toggle('stage-up-highlight', !!isStageUp && !isDanger);
      logEl.classList.toggle('danger-highlight', isDanger);
      clearTimeout(this._eventLogTimer);
      this._eventLogTimer = setTimeout(() => logEl.classList.add('hidden'), isDanger ? 6000 : 4200);
    }

    if (isStageUp && this.player) {
      const toast = document.getElementById('stage-up-banner');
      if (toast) {
        toast.textContent = `${this.player.stageObj.name} へ進化 — 「${this.player.stageObj.unlockedLabel}」が獲物になった`;
        toast.classList.remove('hidden');
        clearTimeout(this._stageToastTimer);
        this._stageToastTimer = setTimeout(() => {
          toast.classList.add('hidden');
        }, 4500);
      }
      // 成長の証明：できることの拡大（新エリア・新獲物・新アクション）モーダルを表示
      this.showEvolutionModal(this.player.stageObj);
    }
  }

  isEvolutionModalOpen() {
    const modal = document.getElementById('evolution-modal');
    return Boolean(modal && !modal.classList.contains('hidden'));
  }

  _pickEvolutionChoices() {
    const pool = [...EVOLUTION_UPGRADES];
    for (let attempt = 0; attempt < 8; attempt++) {
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      const picked = pool.slice(0, 3);
      const setKey = picked.map((u) => u.id).sort().join('|');
      if (setKey !== this._lastOfferedUpgradeSetKey) {
        this._lastOfferedUpgradeSetKey = setKey;
        return picked;
      }
    }
    const fallback = pool.slice(0, 3);
    this._lastOfferedUpgradeSetKey = fallback.map((u) => u.id).sort().join('|');
    return fallback;
  }

  _selectEvolutionUpgrade(upgradeId) {
    if (!this.player) return;
    const applied = this.player.applyEvolutionUpgrade(upgradeId);
    if (!applied) return;

    this.soundManager?.playStageUp?.();
    this._updateHUD();
    this.showEventBanner(`${applied.upgrade.shortLabel} が +${applied.upgrade.stepPct * applied.count}% になった`);

    if (this.evolutionQueue.length > 0) {
      const nextPayload = this.evolutionQueue.shift();
      this._renderEvolutionModal(nextPayload);
      return;
    }

    document.getElementById('evolution-modal')?.classList.add('hidden');
  }

  showEvolutionModal(payload) {
    const modal = document.getElementById('evolution-modal');
    if (!modal || !this.player) return;

    if (this.isEvolutionModalOpen()) {
      this.evolutionQueue.push(payload);
      return;
    }
    this._renderEvolutionModal(payload);
  }

  _renderEvolutionModal(payload) {
    const modal = document.getElementById('evolution-modal');
    const listEl = document.getElementById('evo-choice-list');
    if (!modal || !listEl || !this.player) return;

    // 入力状態をクリアし、選ぶまでゲームを完全に停止する
    for (const k of Object.keys(this.input)) {
      this.input[k] = typeof this.input[k] === 'number' ? 0 : false;
    }
    this.isPointerDragging = false;
    this._endBossCutin();

    const sparkleEl = document.getElementById('evo-sparkle-label');
    const titleEl = document.getElementById('evo-stage-title');
    const subEl = document.getElementById('evo-stage-sub');

    const isBossReward = payload && payload.source === 'boss';
    if (isBossReward) {
      if (sparkleEl) sparkleEl.textContent = '強敵撃破の報酬';
      if (titleEl) titleEl.textContent = `${payload.bossName} を討伐`;
      if (subEl) subEl.textContent = `追加報酬として進化を1つ選ぶ（+${payload.gpEarned} ポイント）`;
    } else if (payload && payload.source === 'level') {
      if (sparkleEl) sparkleEl.textContent = 'レベルアップ';
      if (titleEl) titleEl.textContent = `Lv.${this.player.level}`;
      if (subEl) subEl.textContent = `体長 ${formatBodyLength(this.player.bodyLength)} まで育った。進化を1つ選ぶ`;
    } else {
      const stageObj = payload && payload.stage ? payload : this.player.stageObj;
      if (sparkleEl) sparkleEl.textContent = '進化の選択';
      if (titleEl) titleEl.textContent = `成長段階 ${stageObj.stage}：${stageObj.name}`;
      if (subEl) {
        subEl.textContent = `体長 ${formatBodyLength(this.player.bodyLength)} / 解放：${stageObj.unlockedLabel}`;
      }
    }

    const choices = this._pickEvolutionChoices();
    this._currentEvolutionChoices = choices;

    listEl.innerHTML = '';
    choices.forEach((u) => {
      const curCount = this.player.getEvolutionCount(u.id);
      const curPct = curCount * u.stepPct;
      const nextPct = (curCount + 1) * u.stepPct;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'evo-choice-card';
      btn.dataset.upgradeId = u.id;
      btn.innerHTML = `
        <span class="evo-choice-icon" aria-hidden="true">${getEvolutionSvgIcon(u.iconType)}</span>
        <span class="evo-choice-body">
          <span class="evo-choice-head">
            <span class="evo-choice-name">${u.name}</span>
            <span class="evo-choice-stack">${curCount > 0 ? `${curCount}回 → ${curCount + 1}回` : '新獲得'}</span>
          </span>
          <span class="evo-choice-desc">${u.desc}</span>
          <span class="evo-choice-delta">+${curPct}% → +${nextPct}%</span>
        </span>
      `;
      btn.addEventListener('click', () => this._selectEvolutionUpgrade(u.id));
      listEl.appendChild(btn);
    });

    modal.classList.remove('hidden');
  }

  _updateCamera(dt) {
    if (this.dispatchCutin) {
      this._updateDispatchCutinCamera();
      return;
    }
    if (!this.player) return;
    this.thirdNear ??= this.camera.near;

    // 1. 手動カメラ回転（Q/Eキー）
    const keyRotSpeed = 2.4;
    const isManualRot = this.input.camLeft || this.input.camRight || this.isPointerDragging;
    if (this.input.camLeft) this.cameraYaw += keyRotSpeed * dt;
    if (this.input.camRight) this.cameraYaw -= keyRotSpeed * dt;

    // 2. GTA式オートセンター（前進時にプレイヤーの背後へ滑らかに回り込む。パターンBでは追従強め）
    const isMovingFwd = this.input.forward || (this.input.stickY || 0) > 0.25;
    const allowAutoCenter = this.mobileUi?.isMobileViewport() ? this.mobileUi.autoCenter : true;
    if (!isManualRot && isMovingFwd && allowAutoCenter) {
      // プレイヤーの前方向は player.yaw なので、背後は player.yaw - Math.PI
      const desiredYaw = this.player.yaw - Math.PI;
      let diff = desiredYaw - this.cameraYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const followRate = this.mobileUi?.isMobileViewport() && this.mobileUi.pattern === 'pattern_b' ? 2.5 : 2.0;
      this.cameraYaw += diff * Math.min(1.0, followRate * dt);
    }

    if (this.firstPerson) {
      this._updateFirstPerson();
      return;
    }

    // 3. ダイナミックFOV（速度感・疾走感の演出）
    const horizSpeed = Math.hypot(this.player.velocity.x, this.player.velocity.z);
    // V9 追記5: 大きさで速さが伸びる分を分母に入れ、視野の加算は最大6°
    const sizeFactor = Math.pow(Math.max(1, this.player.worldScale / 0.46), 0.48);
    const speedRatio = Math.min(1.0, horizSpeed / (this.player.spec.moveSpeed * sizeFactor));
    const isPortraitMobile = this.mobileUi?.isMobileViewport() && window.innerHeight > window.innerWidth;
    const baseFov = isPortraitMobile ? 74 : 56;
    const targetFov = baseFov + speedRatio * 6;
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, 5 * dt));
    this.camera.updateProjectionMatrix();

    // 4. 距離は大きさに比例させ、縦画面は1.5倍引く
    const ws = this.player.worldScale;
    const portraitDistMult = isPortraitMobile ? 1.5 : 1.0;
    // V7: 屋上に着いた直後は数秒引いて街を見渡す
    const roofT = this.player.roofViewTimer || 0;
    this.player.roofViewTimer = Math.max(0, roofT - dt);
    const roofZoom = 1 + Math.min(1, roofT) * 2.4;
    let dist = (0.7 + ws * 4.8) * portraitDistMult * roofZoom;
    const lookAtYOffset = isPortraitMobile ? ws * 0.16 : ws * 0.34;
    // 俯角: 小さい時は13.5°、巨大な時は9°(ドラッグした分は足す)
    const depress = THREE.MathUtils.lerp(0.236, 0.157, THREE.MathUtils.clamp((ws - 1) / 12, 0, 1)) + (this.cameraPitch - 0.36);
    let height = lookAtYOffset + Math.tan(THREE.MathUtils.clamp(depress, -0.1, 1.2)) * dist * Math.cos(this.cameraPitch);
    // V7: 壁にいる間は壁の外側から正対して見る（カメラが壁にめり込まず、足場と配管が見える）
    const wall = this.player.isClimbingWall ? this.player.climbWall : null;
    if (wall) {
      const dx = this.player.position.x - wall.x;
      const dz = this.player.position.z - wall.z;
      const onX = Math.abs(dx) - wall.width * 0.5 > Math.abs(dz) - wall.depth * 0.5;
      const n = wall.poly ? this.player.wallNormal : null;
      let diff = (n ? Math.atan2(n.x, n.z) : Math.atan2(onX ? Math.sign(dx) : 0, onX ? 0 : Math.sign(dz))) + 0.6 - this.cameraYaw;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      this.cameraYaw += diff * Math.min(1, 5 * dt);
      dist = Math.max(4.6, dist * 1.5);
      height = 0.2;
    }

    const targetCamX = this.player.position.x + Math.sin(this.cameraYaw) * dist * Math.cos(this.cameraPitch);
    const targetCamZ = this.player.position.z + Math.cos(this.cameraYaw) * dist * Math.cos(this.cameraPitch);
    let targetCamY = this.player.position.y + height;

    // 地下階層ではカメラが天井より上に突き抜けて視界を遮らないよう天井下に収める（UPDATE_1122 §1-3）
    if (this.player.isUnderground) {
      const ugBox = this.worldManager?.getUndergroundBoxAt
        ? this.worldManager.getUndergroundBoxAt(this.player.position.x, this.player.position.z, 2.0)
        : null;
      const ceilY = ugBox && ugBox.kind !== 'portal' ? (ugBox.ceilingY ?? -1.2) : -0.4;
      targetCamY = Math.min(targetCamY, ceilY - 0.35);
    }

    const camGoal = new THREE.Vector3(targetCamX, targetCamY, targetCamZ);
    // V7: 建物に入り込む位置なら、手前まで寄せる
    if (!this.player.isUnderground) {
      this.worldManager.v7.clipCamera(this.player.position, camGoal, ws > 2 ? ws : 0);
      // V8: 丘の斜面にカメラが埋まらないようにする
      const v8 = this.worldManager.v8;
      const mid = v8.heightAt((camGoal.x + this.player.position.x) / 2, (camGoal.z + this.player.position.z) / 2);
      camGoal.y = Math.max(camGoal.y, v8.heightAt(camGoal.x, camGoal.z) + 0.6, mid * 2 - this.player.position.y + 0.4);
    }
    // V9 追記5: 追従は前後左右7/秒、上下3.5/秒。瞬間移動した時はすぐ追いつく
    if (this.camera.position.distanceTo(camGoal) > dist * 3 + 30) this.camera.position.copy(camGoal);
    const flat = Math.min(1, 7 * dt);
    this.camera.position.x += (camGoal.x - this.camera.position.x) * flat;
    this.camera.position.z += (camGoal.z - this.camera.position.z) * flat;
    this.camera.position.y += (camGoal.y - this.camera.position.y) * Math.min(1, 3.5 * dt);
    // V10: 階段の穴の中では、カメラが段にめり込まない高さを保つ
    const gate = this.worldManager?.caveGatePortal;
    if (gate) {
      const c = this.camera.position;
      if (c.x > gate.minX - 0.3 && c.x < gate.maxX + 0.3 && c.z > gate.surfaceEnd && c.z < gate.ugEnd) {
        const stepY = gate.surfaceY - (gate.surfaceY - gate.floorY) * ((c.z - gate.surfaceEnd) / (gate.ugEnd - gate.surfaceEnd));
        c.y = Math.max(c.y, stepY + 0.55);
      }
    }

    // 5. 捕食インパクト時のカメラシェイク加算
    if (this.juiceManager && this.juiceManager.shakeRemaining > 0) {
      this.camera.position.add(this.juiceManager.shakeOffset);
    }

    // 6. 移動先を見通す先行注視（スマホ縦では下部ボタン群と重ならない位置に昆虫を収める）
    const lookAtTarget = new THREE.Vector3(
      this.player.position.x + this.player.velocity.x * 0.25,
      this.player.position.y + lookAtYOffset,
      this.player.position.z + this.player.velocity.z * 0.25
    );
    this.camera.lookAt(lookAtTarget);
  }

  _updateHUD() {
    if (!this.player) return;

    // 1. 体長と昆虫名
    const lenEl = document.getElementById('hud-body-length');
    if (lenEl) {
      lenEl.textContent = formatBodyLength(this.player.bodyLength);
    }

    // 10m超え達成時の祝福メッセージ
    if (!this.reachedTenMeters && this.player.bodyLength >= 10.0) {
      this.reachedTenMeters = true;
      this.showEventBanner('体長10mを超えた。都市を見下ろす大きさだ', true);
    }

    // 2. 成長段階名
    const stageEl = document.getElementById('hud-stage-name');
    if (stageEl) {
      stageEl.textContent = `Lv.${this.player.level || 1}　${this.player.stageObj.name}`;
    }

    // 3. GPと次段階までのバー
    const gpTextEl = document.getElementById('hud-gp-text');
    const gpBarEl = document.getElementById('hud-gp-bar');
    const st = this.player.stageObj;
    const progressRatio = Math.min(
      100,
      Math.max(0, ((this.player.gp - st.minGp) / Math.max(1, st.nextGp - st.minGp)) * 100)
    );
    if (gpTextEl) {
      if (st.stage < 7) {
        gpTextEl.textContent = `あと ${Math.max(0, st.nextGp - this.player.gp)} GP`;
      } else {
        gpTextEl.textContent = `${this.player.gp} GP`;
      }
    }
    if (gpBarEl) {
      gpBarEl.style.width = `${progressRatio}%`;
    }

    // 4. HP
    const hpTextEl = document.getElementById('hud-hp-text');
    const hpBarEl = document.getElementById('hud-hp-bar');
    const hpRatio = Math.max(0, (this.player.hp / this.player.maxHp) * 100);
    if (hpTextEl) {
      hpTextEl.textContent = `${Math.ceil(this.player.hp)}`;
    }
    if (hpBarEl) {
      hpBarEl.style.width = `${hpRatio}%`;
    }

    // 4.2 §5-2 空腹（エネルギー/代謝：GPと分離）
    const energyTextEl = document.getElementById('hud-energy-text');
    const energyBarEl = document.getElementById('hud-energy-bar');
    const energyPct = Math.max(0, Math.min(100, (this.player.energy / this.player.maxEnergy) * 100));
    if (energyTextEl) {
      const stateTag = this.player.isStarving ? ' 飢餓' : this.player.isHungry ? ' 要捕食' : '';
      energyTextEl.textContent = `${Math.ceil(this.player.energy)}${stateTag}`;
    }
    if (energyBarEl) {
      energyBarEl.style.width = `${energyPct}%`;
    }

    // 4.4 §5-2 部位負傷ステータス＆安全地帯休息インジケーター
    const injStatusEl = document.getElementById('hud-injury-status');
    const restStatusEl = document.getElementById('hud-rest-status');
    const restTrackEl = document.getElementById('hud-rest-track');
    const restBarEl = document.getElementById('hud-rest-bar');
    const activeInjuries = this.player.getActiveInjuryList ? this.player.getActiveInjuryList() : [];
    if (injStatusEl) {
      if (activeInjuries.length === 0) {
        injStatusEl.textContent = '部位: 正常';
        injStatusEl.className = 'injury-ok';
      } else {
        const names = activeInjuries.map((i) => i.name).join(' / ');
        injStatusEl.textContent = `負傷: ${names}`;
        injStatusEl.className = 'injury-warn';
      }
    }
    if (restStatusEl && restTrackEl && restBarEl) {
      if (this.player.isResting) {
        restStatusEl.textContent = `休息回復中（${this.player.safeZoneState?.placeName || '安全地帯'}）`;
        if (activeInjuries.length > 0) {
          restTrackEl.classList.remove('hidden');
          restBarEl.style.width = `${Math.round(this.player.injuryCureProgress)}%`;
        } else {
          restTrackEl.classList.add('hidden');
        }
      } else {
        restTrackEl.classList.add('hidden');
        restStatusEl.textContent = '';
      }
    }

    // 4.6 §5-3 移動速度モード・地面材質・足音ノイズ表示
    const moveModeEl = document.getElementById('hud-movement-mode');
    const surfMatEl = document.getElementById('hud-surface-mat');
    const noiseEl = document.getElementById('hud-noise-level');
    const curModeId = this.player.activeMovementModeId || this.player.movementMode || 'normal';
    const curModeCfg = MOVEMENT_MODES[curModeId] || MOVEMENT_MODES.normal;
    if (moveModeEl) {
      if (this.player.isHighAltitudeCruising) {
        const upTag = this.player.activeUpdraft ? '・上昇気流' : '';
        moveModeEl.textContent = `高空巡航 [F]${upTag}`;
        moveModeEl.className = 'move-mode-pill mode-sprint';
      } else if (this.player.activeWaterCurrent) {
        moveModeEl.textContent = '海流に乗っている';
        moveModeEl.className = 'move-mode-pill mode-sprint';
      } else {
        moveModeEl.textContent = curModeCfg.name;
        moveModeEl.className = `move-mode-pill mode-${curModeId}`;
      }
    }
    if (surfMatEl && this.player.surfaceMaterial) {
      surfMatEl.textContent = this.player.surfaceMaterial.name;
    }
    if (noiseEl) {
      noiseEl.textContent = `足音 ${this.player.currentNoiseLevel || 0}%`;
    }

    // 5. 現在ゾーン名（地下階層にいる時は地下空間名と最寄り出口の距離・方向も案内 §1-3）
    const zoneObj = this.worldManager.getCurrentZone(this.player.position);
    const zoneNameEl = document.getElementById('hud-zone-name');
    const zoneDescEl = document.getElementById('hud-zone-desc');
    if (this.player.isUnderground && this.worldManager.getUndergroundBoxAt) {
      const ugBox = this.worldManager.getUndergroundBoxAt(this.player.position.x, this.player.position.z, 2.0);
      const nearestExit = this.worldManager.getNearestUndergroundPortal(
        this.player.position.x,
        this.player.position.z,
        ugBox?.systemId || this.player.currentUndergroundSystemId
      );
      if (zoneNameEl) {
        zoneNameEl.textContent = ugBox ? `【地下階層】${ugBox.name}` : `【地下階層】${zoneObj.name}`;
      }
      if (zoneDescEl) {
        const exitHint = nearestExit
          ? `最寄り出口「${nearestExit.portal.name}」まで約 ${Math.round(nearestExit.distance)}m`
          : zoneObj.description;
        zoneDescEl.textContent = `${exitHint}（地上から完全隠蔽）`;
      }
    } else {
      const geo = this.worldManager.isGeo;
      const reg = geo ? null : getJapanRegionAt(this.player.position.x, this.player.position.z);
      const nearestLm = geo ? null : getNearestJapanLandmark(this.player.position.x, this.player.position.z);
      const lmHint = nearestLm
        ? `最寄り目印: ${nearestLm.dirLabel} ${Math.round(nearestLm.distance)}m「${nearestLm.landmark.name}」`
        : '';
      const navExtra = this.player.activeWaterCurrent
        ? ` | ${this.player.activeWaterCurrent.name}`
        : this.player.activeUpdraft
        ? ` | ${this.player.activeUpdraft.name}`
        : '';
      if (zoneNameEl) {
        zoneNameEl.textContent = reg && reg.id !== 'kanto' ? `【${reg.name}】${zoneObj.name}` : zoneObj.name;
      }
      if (zoneDescEl) {
        zoneDescEl.textContent = lmHint ? `${lmHint}${navExtra} — ${zoneObj.description}` : zoneObj.description;
      }
    }

    // 5.5 時間帯バッジ
    const timeEl = document.getElementById('hud-time-badge');
    if (timeEl) {
      let phaseName = '昼';
      let phaseIcon = '☀️';
      if (this.gameHour >= 16.5 && this.gameHour < 19.5) {
        phaseName = '夕';
        phaseIcon = '🌅';
      } else if (this.gameHour >= 19.5 || this.gameHour < 6.0) {
        phaseName = '夜';
        phaseIcon = '🌙';
      }
      const hourInt = Math.floor(this.gameHour);
      const minInt = Math.floor((this.gameHour % 1) * 60);
      const timeStr = `${String(hourInt).padStart(2, '0')}:${String(minInt).padStart(2, '0')}`;
      timeEl.textContent = `${timeStr}（${phaseName}）`;
    }

    // 5.55 §5-2 天候バッジ
    const weatherEl = document.getElementById('hud-weather-badge');
    if (weatherEl) {
      const wCfg = SURVIVAL_CONFIG.weatherTypes[this.weatherId] || SURVIVAL_CONFIG.weatherTypes.clear;
      weatherEl.textContent = wCfg.name;
    }

    // 5.58 §5-4 プレイヤー側警戒メーター（視界＋音＋匂いの段階表示）
    const alertLabelEl = document.getElementById('hud-alert-label');
    const alertChannelsEl = document.getElementById('hud-alert-channels');
    const alertBarEl = document.getElementById('hud-alert-bar');
    if (alertLabelEl && alertBarEl) {
      const am = this.player.alertMeter || 0;
      const alabel = this.player.alertStateLabel || '未検知';
      const icon = am >= 75 ? '🔴' : am >= 50 ? '🟠' : am >= 20 ? '🟡' : '🟢';
      const lvlClass = am >= 75 ? 'alert-lvl-3' : am >= 50 ? 'alert-lvl-2' : am >= 20 ? 'alert-lvl-1' : 'alert-lvl-0';
      alertLabelEl.textContent = `警戒 ${alabel} ${am}%`;
      alertLabelEl.className = lvlClass;
      alertBarEl.style.width = `${am}%`;
    }
    if (alertChannelsEl) {
      const tr = this.player.alertTriggers || { vision: false, sound: false, scent: false };
      const vTxt = tr.vision ? '検知!' : '安全';
      const sTxt = `${this.player.currentNoiseLevel || 0}%`;
      const cTxt = `${this.player.currentScentLevel || 10}%`;
      alertChannelsEl.textContent = `視界:${vTxt} 音:${sTxt} 匂い:${cTxt}`;
    }

    // 5.59 §5-1 段階狩り（格闘/拘束・捕食進行・引きずり運搬）ライブボックス
    const huntBoxEl = document.getElementById('hud-hunt-action-box');
    const huntTitleEl = document.getElementById('hud-hunt-action-title');
    const huntBarEl = document.getElementById('hud-hunt-action-bar');
    const huntSubEl = document.getElementById('hud-hunt-action-sub');
    if (huntBoxEl && huntTitleEl && huntBarEl && huntSubEl) {
      if (this.player.isFeeding && this.player.feedingTarget) {
        const ft = this.player.feedingTarget;
        const pct = Math.min(100, Math.round((this.player.feedingProgress / Math.max(0.1, this.player.feedingDuration)) * 100));
        const rem = Math.max(0, this.player.feedingDuration - this.player.feedingProgress).toFixed(1);
        huntBoxEl.classList.remove('hidden');
        huntTitleEl.textContent = `捕食中 ${ft.displayName} ${pct}%`;
        huntBarEl.style.width = `${pct}%`;
        huntSubEl.textContent = `完了まで ${rem}秒 — 匂いと音で天敵が接近中！危険なら移動キーまたは[Shift]で離脱！`;
      } else if (this.player.grapplingTarget && this.player.grapplingTarget.alive) {
        const gt = this.player.grapplingTarget;
        const hpPct = Math.max(0, Math.round((gt.preyHp / Math.max(1, gt.maxPreyHp)) * 100));
        huntBoxEl.classList.remove('hidden');
        huntTitleEl.textContent = `格闘中 ${gt.displayName}`;
        huntBarEl.style.width = `${hpPct}%`;
        huntSubEl.textContent = `獲物体力 ${Math.ceil(gt.preyHp)} / ${gt.maxPreyHp} — ${this.player.huntStyle?.actionVerb || '押さえ込んで仕留めろ！'}`;
      } else if (this.player.draggingEntity && this.player.draggingEntity.alive) {
        const de = this.player.draggingEntity;
        huntBoxEl.classList.remove('hidden');
        huntTitleEl.textContent = `引きずり中 ${de.displayName}`;
        huntBarEl.style.width = '100%';
        huntSubEl.textContent = '草むら・樹冠下・地下へ運んで立ち止まるか [G] キーで安全に捕食！';
      } else {
        huntBoxEl.classList.add('hidden');
      }
    }

    // 5.6 隠蔽・擬態ステータスバッジ（§3 隠蔽・擬態システム）
    const stealthEl = document.getElementById('hud-stealth-badge');
    const stealthVignetteEl = document.getElementById('stealth-vignette');
    const stState = this.player.stealthState;
    if (stState && stealthEl) {
      if (stState.isStealthed) {
        stealthEl.textContent = `隠蔽中 — ${stState.reason}`;
        stealthEl.className = 'stealth-line stealth-active';
        stealthVignetteEl?.classList.add('active');
      } else {
        stealthEl.textContent = '露出中 — 人間や車から見えやすい';
        stealthEl.className = 'stealth-line stealth-exposed';
        stealthVignetteEl?.classList.remove('active');
      }
    }

    // 5.7 人間社会のシステム反応・手配度バッジ＆増減理由・ニュース速報（R2 & §6-1）
    const threatBadgeEl = document.getElementById('hud-threat-badge');
    const socStatusEl = document.getElementById('hud-society-status');
    const socMeasuresEl = document.getElementById('hud-society-measures');
    const socBarEl = document.getElementById('hud-society-bar');
    const socReasonEl = document.getElementById('hud-wanted-reason');
    const newsBoxEl = document.getElementById('hud-news-ticker');
    const newsBadgeEl = document.getElementById('hud-news-badge');
    const newsHeadEl = document.getElementById('hud-news-headline');
    const newsSubEl = document.getElementById('hud-news-subline');

    const socSnap = this.societyManager ? this.societyManager.getHudSnapshot() : null;
    const curStage = this.player.stageObj.stage;
    let currentThreat = INSECT_THREAT_LEVELS[0];
    if (socSnap) {
      const lvlIdx = Math.max(0, Math.min(INSECT_THREAT_LEVELS.length - 1, socSnap.wantedLevel - 1));
      currentThreat = INSECT_THREAT_LEVELS[lvlIdx];
    } else {
      for (let i = INSECT_THREAT_LEVELS.length - 1; i >= 0; i--) {
        if (curStage >= INSECT_THREAT_LEVELS[i].minStage) {
          currentThreat = INSECT_THREAT_LEVELS[i];
          break;
        }
      }
    }
    if (threatBadgeEl) {
      threatBadgeEl.textContent = `${currentThreat.stars} ${currentThreat.name}`;
      threatBadgeEl.className = `hud-threat-badge threat-lvl-${currentThreat.level}`;
    }

    if (socSnap && socStatusEl && socBarEl) {
      const phaseMeta = {
        calm: { label: '平穏', cls: 'society-phase-calm', icon: '📡' },
        witness_calling: { label: '目撃者通報中!', cls: 'society-phase-witness', icon: '📞' },
        active: { label: '包囲・追尾中!', cls: 'society-phase-active', icon: '🚨' },
        searching: { label: '現場捜索中', cls: 'society-phase-searching', icon: '🔦' },
        evading: { label: '離脱・沈静化中', cls: 'society-phase-evading', icon: '🌿' }
      }[socSnap.responsePhase] || { label: '平穏', cls: 'society-phase-calm', icon: '📡' };

      socStatusEl.textContent = `通報 ${phaseMeta.label} ${socSnap.wantedScore}`;
      socStatusEl.className = phaseMeta.cls;
      socBarEl.style.width = `${socSnap.wantedScore}%`;

      if (socMeasuresEl) {
        const list = [...socSnap.activeMeasures];
        if (socSnap.captureProgress > 5) {
          list.unshift(`捕獲拘束 ${socSnap.captureProgress}%`);
        }
        socMeasuresEl.textContent = list.length > 0 ? list.join(' / ') : '対策: なし';
      }
      if (socReasonEl) {
        const latest = socSnap.recentReasons[0];
        socReasonEl.textContent = socSnap.lastReasonText;
        socReasonEl.className =
          'wanted-reason-line' +
          (latest ? (latest.type === 'up' ? ' reason-up' : ' reason-down') : '');
      }
    }

    if (newsBoxEl && newsHeadEl && newsSubEl) {
      if (!newsBoxEl.dataset.v10close) {
        // V10: 警報は指で触れると消える。同じ見出しは出し直さない
        newsBoxEl.dataset.v10close = '1';
        newsBoxEl.addEventListener('click', (e) => {
          e.stopPropagation();
          this._newsDismissed = newsHeadEl.textContent;
          newsBoxEl.classList.add('hidden');
        });
      }
      if (socSnap && socSnap.newsActive && socSnap.newsHeadline && socSnap.newsHeadline !== this._newsDismissed) {
        newsBoxEl.classList.remove('hidden');
        newsBoxEl.classList.toggle('priority-breaking', socSnap.newsPriority === 'breaking');
        if (newsBadgeEl) {
          newsBadgeEl.textContent = socSnap.heliActive ? 'ヘリ中継' : '速報';
        }
        newsHeadEl.textContent = socSnap.newsHeadline;
        newsSubEl.textContent = socSnap.newsSubline || '';
      } else {
        newsBoxEl.classList.add('hidden');
      }
    }

    // 5.8 フェロモン縄張り制覇バッジ（§6-2）
    const territoryBadgeEl = document.getElementById('hud-territory-badge');
    if (territoryBadgeEl) {
      const count = this.player.capturedTerritories?.length || 0;
      if (this.player.stageObj.stage >= TERRITORY_SYSTEM.minStageRequired) {
        territoryBadgeEl.textContent = `${count} 拠点 [T]`;
        territoryBadgeEl.style.display = '';
      } else {
        territoryBadgeEl.textContent = '未解禁';
      }
    }

    if (this.currentZoneId !== zoneObj.id) {
      this.currentZoneId = zoneObj.id;
      const zoneToast = document.getElementById('zone-toast');
      if (zoneToast) {
        const nameEl = document.getElementById('zone-toast-name');
        const subEl = document.getElementById('zone-toast-sub');
        if (nameEl) nameEl.textContent = zoneObj.name;
        if (subEl) {
          const wName = (SURVIVAL_CONFIG.weatherTypes[this.weatherId] || {}).name || '';
          subEl.textContent = `${zoneObj.description || ''}${wName ? `（${wName}）` : ''}`;
        }
        zoneToast.classList.remove('hidden');
        clearTimeout(this._zoneToastTimer);
        this._zoneToastTimer = setTimeout(() => {
          zoneToast.classList.add('hidden');
        }, 2200);
      }
    }

    // 6. 固有能力ステータス
    const abNameEl = document.getElementById('hud-ability-name');
    const abStatusEl = document.getElementById('hud-ability-status');
    const abBarEl = document.getElementById('hud-ability-bar');
    if (abNameEl) {
      if (this.player.speciesId === 'beetle') {
        abNameEl.textContent = `[Space長押し] ${this.player.spec.ability.name}`;
      } else {
        abNameEl.textContent = `[Space] ${this.player.spec.ability.name}`;
      }
    }
    if (abStatusEl && abBarEl) {
      if (this.player.isCharging && this.player.isCharging()) {
        abStatusEl.textContent = `突進中！[離して停止] (${this.player.abilityActiveTimer.toFixed(1)}s)`;
        abStatusEl.className = 'ability-state active';
        abBarEl.style.width = '100%';
      } else if (this.player.abilityActiveTimer > 0) {
        abStatusEl.textContent = this.player.canLandEarly() ? `飛行中 もう一度で着地 (${this.player.abilityActiveTimer.toFixed(1)}s)` : `発動中 (${this.player.abilityActiveTimer.toFixed(1)}s)`;
        abStatusEl.className = 'ability-state active';
        abBarEl.style.width = '100%';
      } else if (this.player.abilityCooldownTimer > 0) {
        const cd = this.player.spec.ability.cooldown;
        const pct = ((cd - this.player.abilityCooldownTimer) / cd) * 100;
        abStatusEl.textContent = `あと ${this.player.abilityCooldownTimer.toFixed(1)}秒`;
        abStatusEl.className = 'ability-state cooldown';
        abBarEl.style.width = `${pct}%`;
      } else {
        abStatusEl.textContent = '発動可能';
        abStatusEl.className = 'ability-state ready';
        abBarEl.style.width = '100%';
      }
    }

    // 7. 今食べられる獲物の一覧（ステージ変化時のみDOM再構築して毎フレームのリフローを回避）
    const preyListEl = document.getElementById('hud-prey-list');
    if (preyListEl && this._lastHudPreyStage !== this.player.stageObj.stage) {
      this._lastHudPreyStage = this.player.stageObj.stage;
      preyListEl.innerHTML = '';
      for (const item of PREY_UNLOCK_LIST) {
        const unlocked = this.player.stageObj.stage >= item.requiredStage;
        const li = document.createElement('li');
        li.className = unlocked ? 'prey-item unlocked' : 'prey-item locked';
        if (unlocked) {
          li.innerHTML = `<span class="prey-label">${item.label}</span> <span class="prey-tag ok">捕食可能</span>`;
        } else {
          li.innerHTML = `<span class="prey-label">${item.label}</span> <span class="prey-tag lock">${item.requiredStageName}で解放</span>`;
        }
        preyListEl.appendChild(li);
      }

      // できることの拡大：現在使える動きの常時表示
      const moves = this.player.stageObj.unlockedMovements || [];
      if (moves.length > 0) {
        const moveHeader = document.createElement('li');
        moveHeader.className = 'prey-item';
        moveHeader.innerHTML = `<span class="prey-label" style="letter-spacing:.2em;color:var(--moss);font-size:12px;">使える動き</span>`;
        preyListEl.appendChild(moveHeader);

        moves.forEach((m) => {
          const mLi = document.createElement('li');
          mLi.className = 'prey-item unlocked';
          mLi.innerHTML = `<span class="prey-label">${m.name}</span>`;
          preyListEl.appendChild(mLi);
        });
      }
    }

    // 7.2 V6 現在の進化一覧・討伐済み強敵記録（変化時のみ更新）
    const evoListEl = document.getElementById('hud-evolution-list');
    const evoKey = JSON.stringify(this.player.evolutionCounts || {}) + this.worldManager.v7.foundCount() + '/' + this.worldManager.v7.state.roofs.size;
    if (evoListEl && this._lastHudEvoKey !== evoKey) {
      this._lastHudEvoKey = evoKey;
      const counts = this.player.evolutionCounts || {};
      const active = EVOLUTION_UPGRADES.filter((u) => (counts[u.id] || 0) > 0);
      if (active.length === 0) {
        evoListEl.innerHTML = '<li class="prey-item locked"><span class="prey-label">まだ進化を選んでいません</span></li>';
      } else {
        evoListEl.innerHTML = active
          .map((u) => {
            const c = counts[u.id];
            return `<li class="prey-item unlocked"><span class="prey-label">${u.shortLabel} (${c}回)</span> <span class="prey-tag ok">+${u.stepPct * c}%</span></li>`;
          })
          .join('');
      }
      const v7 = this.worldManager.v7;
      evoListEl.insertAdjacentHTML(
        'beforeend',
        `<li class="prey-item unlocked"><span class="prey-label">発見 ${v7.foundCount()} / ${v7.total}</span> <span class="prey-tag ok">屋上 ${v7.state.roofs.size}</span></li>` +
          v7.foundList().map((d) => `<li class="prey-item unlocked"><span class="prey-label">${d.name}</span></li>`).join('') +
          (v7.remaining?.() || []).map((p) => `<li class="prey-item locked"><span class="prey-label">未発見: ${p.hint}</span> <span class="prey-tag">+${p.gp}GP</span></li>`).join('')
      );
    }

    const bossListEl = document.getElementById('hud-boss-list');
    const bossCountEl = document.getElementById('hud-boss-count');
    const bossKey = (this.player.defeatedBosses || []).map((b) => `${b.bossId}:${b.count}`).join('|');
    if (bossListEl && this._lastHudBossKey !== bossKey) {
      this._lastHudBossKey = bossKey;
      const bosses = this.player.defeatedBosses || [];
      if (bossCountEl) bossCountEl.textContent = `${bosses.length} / ${NAMED_DISTRICT_BOSSES.length} 体`;
      if (bosses.length === 0) {
        bossListEl.innerHTML = '<li class="prey-item locked"><span class="prey-label">まだ強敵を倒していません</span></li>';
      } else {
        bossListEl.innerHTML = bosses
          .map((b) => `<li class="prey-item unlocked"><span class="prey-label">${b.name}</span> <span class="prey-tag ok">${b.districtName}</span></li>`)
          .join('');
      }
    }

    // 7.5 コンボは節目(5・10・25…)に届いた瞬間だけ、画面端に約1秒
    const comboPanel = document.getElementById('hud-combo-container');
    const combo = this.player.comboCount;
    if (combo !== this._lastComboCount) {
      const last = this._lastComboCount || 0;
      this._lastComboCount = combo;
      const reached = [5, 10, 25, 50, 100, 200, 500, 1000].some((n) => last < n && combo >= n);
      if (reached && comboPanel) {
        document.getElementById('hud-combo-number').textContent = `${combo}連`;
        comboPanel.classList.remove('hidden');
        clearTimeout(this._comboTimer);
        this._comboTimer = setTimeout(() => comboPanel.classList.add('hidden'), 1100);
      }
    }

    // 8. ミニマップ描画（100ms間隔スロットルで高解像度Canvas描画負荷を抑制）
    const mapNow = performance.now();
    if (!this._lastMinimapDrawTime || mapNow - this._lastMinimapDrawTime >= 100) {
      this._lastMinimapDrawTime = mapNow;
      this._renderMinimap();
    }

    // 9. スマホ専用HUD更新
    this.mobileUi?.updateHud(this.player, this);
  }

  _renderMinimap() {
    if (!this.minimapCtx || !this.player) return;
    const ctx = this.minimapCtx;
    const w = this.minimapCanvas.width;
    const h = this.minimapCanvas.height;

    const mapHeaderEl = document.querySelector('.minimap-header');

    // =====================================================================
    // 【地下階層ミニマップ】プレイヤーが地下にいるときは地下ネットワーク専用レーダーに自動切替 (§1-3)
    // =====================================================================
    if (this.player.isUnderground) {
      if (mapHeaderEl) {
        mapHeaderEl.textContent = '地下ネットワーク';
      }
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#070b14';
      ctx.fillRect(0, 0, w, h);

      // 地下ネットワーク投影範囲（関東は従来3系統の全体、地方地下は該当地域の地下系統へ自動フォーカス）
      const systems = this.worldManager?.undergroundSystems || UNDERGROUND_SYSTEMS;
      const activeUgSys = systems.find((s) => s.id === this.player.currentUndergroundSystemId);
      let ugBounds = { minX: -165, maxX: 95, minZ: -245, maxZ: 135, width: 260, depth: 380 };
      if (activeUgSys && activeUgSys.regionId && activeUgSys.regionId !== 'kanto_tokyo') {
        const boxes = [...(activeUgSys.chambers || []), ...(activeUgSys.corridors || []), ...(activeUgSys.portals || [])];
        if (boxes.length > 0) {
          let bMinX = Infinity, bMaxX = -Infinity, bMinZ = Infinity, bMaxZ = -Infinity;
          for (const bx of boxes) {
            if (bx.minX < bMinX) bMinX = bx.minX;
            if (bx.maxX > bMaxX) bMaxX = bx.maxX;
            if (bx.minZ < bMinZ) bMinZ = bx.minZ;
            if (bx.maxZ > bMaxZ) bMaxZ = bx.maxZ;
          }
          const span = Math.max(150, bMaxX - bMinX + 60, bMaxZ - bMinZ + 60);
          const midX = (bMinX + bMaxX) * 0.5;
          const midZ = (bMinZ + bMaxZ) * 0.5;
          ugBounds = {
            minX: midX - span * 0.5,
            maxX: midX + span * 0.5,
            minZ: midZ - span * 0.5,
            maxZ: midZ + span * 0.5,
            width: span,
            depth: span
          };
        }
      }
      const pad = 20;
      const innerW = w - pad * 2;
      const innerH = h - pad * 2;
      const uMapX = (x) => pad + ((x - ugBounds.minX) / ugBounds.width) * innerW;
      const uMapZ = (z) => pad + ((z - ugBounds.minZ) / ugBounds.depth) * innerH;

      // 背景グリッド線
      ctx.strokeStyle = 'rgba(51, 65, 85, 0.35)';
      ctx.lineWidth = 1;
      for (let i = 0; i <= 8; i++) {
        const gx = ugBounds.minX + (ugBounds.width * i) / 8;
        const mx = uMapX(gx);
        ctx.beginPath();
        ctx.moveTo(mx, pad);
        ctx.lineTo(mx, h - pad);
        ctx.stroke();
        const gz = ugBounds.minZ + (ugBounds.depth * i) / 8;
        const mz = uMapZ(gz);
        ctx.beginPath();
        ctx.moveTo(pad, mz);
        ctx.lineTo(w - pad, mz);
        ctx.stroke();
      }

      // 全11系統のうち表示範囲内の地下部屋・通路を描画
      for (const sys of systems) {
        const fillCol =
          sys.type === 'drainage'
            ? 'rgba(6, 182, 212, 0.32)'
            : sys.type === 'subway'
            ? 'rgba(168, 85, 247, 0.30)'
            : sys.type === 'cavern'
            ? 'rgba(45, 212, 191, 0.32)'
            : sys.type === 'shelter'
            ? 'rgba(251, 191, 36, 0.30)'
            : 'rgba(245, 158, 11, 0.30)';
        const strokeCol = sys.themeColor || '#38bdf8';

        const spaces = [...(sys.chambers || []), ...(sys.corridors || [])];
        for (const sp of spaces) {
          if (sp.maxX < ugBounds.minX - 20 || sp.minX > ugBounds.maxX + 20 || sp.maxZ < ugBounds.minZ - 20 || sp.minZ > ugBounds.maxZ + 20) continue;
          const x1 = uMapX(sp.minX);
          const z1 = uMapZ(sp.minZ);
          const rw = Math.max(4, uMapX(sp.maxX) - x1);
          const rh = Math.max(4, uMapZ(sp.maxZ) - z1);
          ctx.fillStyle = fillCol;
          ctx.fillRect(x1, z1, rw, rh);
          ctx.strokeStyle = strokeCol;
          ctx.lineWidth = 1.6;
          ctx.strokeRect(x1, z1, rw, rh);
        }
      }

      // 地下の獲物・天敵ドット描画
      if (this.preyManager) {
        for (const ent of this.preyManager.entities) {
          if (!ent.alive || !ent.isUnderground) continue;
          const ex = uMapX(ent.position.x);
          const ez = uMapZ(ent.position.z);
          const edible = this.preyManager.canPlayerEat(this.player, ent);
          ctx.fillStyle = edible ? '#22ff66' : '#ff4455';
          ctx.beginPath();
          ctx.arc(ex, ez, edible ? 3.2 : 4.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 全出口（portals）と最寄り出口のハイライト＋誘導ライン描画
      const nearestInfo = this.worldManager?.getNearestUndergroundPortal
        ? this.worldManager.getNearestUndergroundPortal(
            this.player.position.x,
            this.player.position.z,
            this.player.currentUndergroundSystemId
          )
        : null;
      const nearestPortalId = nearestInfo?.portal?.id;
      const px = uMapX(this.player.position.x);
      const pz = uMapZ(this.player.position.z);

      if (nearestInfo?.portal) {
        const ex = uMapX(nearestInfo.portal.ugX);
        const ez = uMapZ(nearestInfo.portal.ugZ);
        ctx.save();
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(px, pz);
        ctx.lineTo(ex, ez);
        ctx.stroke();
        ctx.restore();
      }

      const portals = this.worldManager?.undergroundPortals || [];
      ctx.font = '700 13px -apple-system, BlinkMacSystemFont, "Noto Sans JP", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (const pt of portals) {
        const ex = uMapX(pt.ugX);
        const ez = uMapZ(pt.ugZ);
        const isNearest = pt.id === nearestPortalId;
        const isLarge = pt.maxStage >= 4;

        ctx.fillStyle = isNearest ? '#facc15' : isLarge ? '#00f2ff' : '#4ade80';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ex, ez, isNearest ? 7.5 : 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        if (isNearest) {
          const label = `★最寄り出口: ${pt.name} (${Math.round(nearestInfo.distance)}m)`;
          const tw = ctx.measureText(label).width + 14;
          const bx = Math.max(8, Math.min(w - tw - 8, ex - tw * 0.5));
          const by = Math.max(24, ez - 22);
          ctx.fillStyle = 'rgba(66, 32, 6, 0.94)';
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.roundRect(bx, by - 11, tw, 22, 5);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#fef08a';
          ctx.fillText(label, bx + tw * 0.5, by);
        }
      }

      // プレイヤーマーカー
      ctx.save();
      ctx.translate(px, pz);
      ctx.fillStyle = 'rgba(0, 242, 255, 0.28)';
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.rotate(-this.player.yaw + Math.PI);
      ctx.fillStyle = '#00f2ff';
      ctx.strokeStyle = '#082f49';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.lineTo(9, 9);
      ctx.lineTo(0, 4);
      ctx.lineTo(-9, 9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // 階層・凡例バッジ
      ctx.textAlign = 'left';
      ctx.font = '700 13px -apple-system, BlinkMacSystemFont, "Noto Sans JP", sans-serif';
      ctx.fillStyle = '#38bdf8';
      ctx.fillText('【地下階層: B1】 水色=排水路 / 紫=地下トンネル / 橙=巣穴 / 黄線=最寄り出口', 12, 14);
      return;
    }

    if (this.worldManager.isGeo) {
      if (mapHeaderEl) mapHeaderEl.textContent = '周辺（押すと地図）';
      drawGeoMap(ctx, w, h, this);
      return;
    }
    if (mapHeaderEl) {
      mapHeaderEl.textContent = '東京・日本';
    }

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#071726';
    ctx.fillRect(0, 0, w, h);

    if (this.mapLocal !== false) {
      if (mapHeaderEl) mapHeaderEl.textContent = '地域（押すと全国）';
      drawLocalMap(ctx, w, h, this);
      return;
    }
    if (mapHeaderEl) mapHeaderEl.textContent = '全国（押すと地域）';
    // 現行ワールド全域 (WORLD_BOUNDS: 4800×4400m ミニ日本全土) を高解像度キャンバスへ投影
    const pad = 16;
    const innerW = w - pad * 2;
    const innerH = h - pad * 2;
    const mapX = (x) => pad + ((x - WORLD_BOUNDS.minX) / WORLD_BOUNDS.width) * innerW;
    const mapZ = (z) => pad + ((z - WORLD_BOUNDS.minZ) / WORLD_BOUNDS.depth) * innerH;

    // 1. 海流・水流ガイド（淡い流線で海峡・黒潮を可視化）
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    for (const cur of WATER_CURRENTS) {
      const cx = (cur.minX + cur.maxX) * 0.5;
      const cz = (cur.minZ + cur.maxZ) * 0.5;
      ctx.beginPath();
      ctx.moveTo(mapX(cx - cur.dirX * 140), mapZ(cz - cur.dirZ * 140));
      ctx.lineTo(mapX(cx + cur.dirX * 140), mapZ(cz + cur.dirZ * 140));
      ctx.stroke();
    }
    ctx.restore();

    // 1.5 沖縄・珊瑚礁エメラルドラグーン
    ctx.fillStyle = 'rgba(45, 212, 191, 0.28)';
    ctx.beginPath();
    ctx.arc(mapX(-2800), mapZ(2090), Math.max(14, (390 / WORLD_BOUNDS.width) * innerW), 0, Math.PI * 2);
    ctx.fill();

    // 2. 実際の海岸線と鉄道(japanGeo.js)
    ctx.lineWidth = 1;
    ctx.fillStyle = 'rgba(72, 148, 96, 0.55)';
    ctx.strokeStyle = 'rgba(226, 232, 190, 0.8)';
    for (const ring of COASTLINES) {
      ctx.beginPath();
      for (const [rx, rz] of ring) ctx.lineTo(mapX(rx), mapZ(rz));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.55)';
    for (const [, , stops] of RAILWAYS) {
      ctx.beginPath();
      for (const [rx, rz] of stops) ctx.lineTo(mapX(rx), mapZ(rz));
      ctx.stroke();
    }

    // 2.5 主要湖沼・東京湾（琵琶湖・東京湾・隅田川）
    ctx.fillStyle = 'rgba(14, 165, 233, 0.48)';
    ctx.beginPath();
    ctx.ellipse(mapX(-1260), mapZ(140), Math.max(4, (62 / WORLD_BOUNDS.width) * innerW), Math.max(6, (112 / WORLD_BOUNDS.depth) * innerH), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(mapX(46), mapZ(56), mapX(380) - mapX(46), mapZ(380) - mapZ(56));

    // 3. 中央「東京17地区」コア枠
    const coreX1 = mapX(-360);
    const coreZ1 = mapZ(-285);
    const coreW = mapX(360) - coreX1;
    const coreH = mapZ(350) - coreZ1;
    ctx.fillStyle = 'rgba(30, 41, 59, 0.62)';
    ctx.fillRect(coreX1, coreZ1, coreW, coreH);
    ctx.save();
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.75)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(coreX1, coreZ1, coreW, coreH);
    ctx.restore();

    // 4. アクティブチャンク（NEAR のみ淡く表示しグリッドの潰れを防止）
    if (this.worldManager && this.worldManager.chunks) {
      for (const ch of this.worldManager.chunks) {
        if (ch.state !== 'NEAR') continue;
        const cx1 = mapX(ch.minX);
        const cz1 = mapZ(ch.minZ);
        const cw = Math.max(2, mapX(ch.maxX) - cx1);
        const chH = Math.max(2, mapZ(ch.maxZ) - cz1);
        ctx.fillStyle = 'rgba(34, 255, 102, 0.14)';
        ctx.fillRect(cx1, cz1, cw, chH);
      }
    }

    // 5. 制覇済み縄張り（半透明リングでラベルより背面に描画）
    if (this.player.capturedTerritories && this.player.capturedTerritories.length > 0) {
      ctx.save();
      for (const zId of this.player.capturedTerritories) {
        const z = ZONES.find((item) => item.id === zId);
        if (!z) continue;
        const cx = mapX((z.bounds.minX + z.bounds.maxX) * 0.5);
        const cz = mapZ((z.bounds.minZ + z.bounds.maxZ) * 0.5);
        ctx.fillStyle = 'rgba(168, 85, 247, 0.18)';
        ctx.strokeStyle = 'rgba(192, 132, 252, 0.55)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, cz, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // 5.5 地上ミニマップ上に地下入口マーカー（▼）を表示（Stage 3狭口=緑 / Stage 4大型口=シアン）
    if (this.worldManager && this.worldManager.undergroundPortals) {
      ctx.save();
      for (const pt of this.worldManager.undergroundPortals) {
        const ux = mapX(pt.surfaceX);
        const uz = mapZ(pt.surfaceZ);
        const isLarge = pt.maxStage >= 4;
        ctx.fillStyle = isLarge ? '#00f2ff' : '#4ade80';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(ux, uz + 4.5);
        ctx.lineTo(ux - 4.0, uz - 3.5);
        ctx.lineTo(ux + 4.0, uz - 3.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // 6. 獲物・捕食者ドット（NEAR/MID のみ、控えめなサイズでマーカーを邪魔しない）
    if (this.preyManager) {
      for (const ent of this.preyManager.entities) {
        if (!ent.alive || ent.streamedState === 'FAR') continue;
        const ex = mapX(ent.position.x);
        const ez = mapZ(ent.position.z);
        if (ent.subType === 'exterminator') {
          // 駆除隊員：赤いダイヤマーカー
          ctx.fillStyle = '#ef4444';
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(ex, ez - 4.5);
          ctx.lineTo(ex + 4.5, ez);
          ctx.lineTo(ex, ez + 4.5);
          ctx.lineTo(ex - 4.5, ez);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if (ent.isWitnessCalling) {
          // 通報中の目撃者：黄色点滅リング
          ctx.fillStyle = '#facc15';
          ctx.beginPath();
          ctx.arc(ex, ez, 4.4, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const edible = this.preyManager.canPlayerEat(this.player, ent);
          ctx.fillStyle = edible ? 'rgba(34, 255, 102, 0.72)' : 'rgba(255, 68, 85, 0.78)';
          ctx.beginPath();
          ctx.arc(ex, ez, edible ? 2.4 : 3.0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // 6.5 R2: 餌罠・道路封鎖・報道ヘリサーチライトの戦術マーカー
    if (this.societyManager) {
      ctx.save();
      for (const trap of this.societyManager.activeBaitTraps) {
        const tx = mapX(trap.position.x);
        const tz = mapZ(trap.position.z);
        ctx.fillStyle = '#e879f9';
        ctx.beginPath();
        ctx.arc(tx, tz, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const rb of this.societyManager.activeRoadblocks) {
        const rx = mapX(rb.position.x);
        const rz = mapZ(rb.position.z);
        ctx.strokeStyle = '#f97316';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(rx - rb.rightX * 5, rz - rb.rightZ * 5);
        ctx.lineTo(rx + rb.rightX * 5, rz + rb.rightZ * 5);
        ctx.stroke();
      }
      if (this.societyManager.heliActive) {
        const hx = mapX(this.societyManager.heliBeamTarget.x);
        const hz = mapZ(this.societyManager.heliBeamTarget.z);
        ctx.strokeStyle = this.societyManager.heliTracking ? '#ef4444' : '#38bdf8';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(hx, hz, 8.5, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 7. 全9地域・全29ランドマーク＋東京コア代表のピン描画＆重なり回避スマートラベル配置
    const allJapanPins = [
      ...JAPAN_LANDMARKS.map((lm) => ({
        lm,
        lx: mapX(lm.x),
        lz: mapZ(lm.z),
        dist: Math.hypot(this.player.position.x - lm.x, this.player.position.z - lm.z),
        isRegionHead: false
      })),
      ...TOKYO_LANDMARKS.filter((t) => ['ueno', 'skytree', 'tokyo_tower', 'shinjuku', 'shibuya'].includes(t.id)).map((t) => ({
        lm: { ...t, shortName: t.id === 'skytree' ? '東京' : t.name, regionId: 'kanto' },
        lx: mapX(t.x),
        lz: mapZ(t.z),
        dist: Math.hypot(this.player.position.x - t.x, this.player.position.z - t.z),
        isRegionHead: false
      }))
    ];

    // 全29地域ランドマーク＋東京代表のピンを描画
    for (const item of allJapanPins) {
      const pinR = 3.2;
      ctx.fillStyle = item.lm.color || '#38bdf8';
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.arc(item.lx, item.lz, pinR + 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1.0;
      ctx.fillStyle = item.lm.color || '#ffffff';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(item.lx, item.lz, pinR * 0.72, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // V7: 見つけた発見だけを小さな点で載せる
    ctx.fillStyle = '#ffe9a3';
    for (const d of this.worldManager.v7.foundList()) ctx.fillRect(mapX(d.x) - 1, mapZ(d.z) - 1, 2, 2);

    // ラベル候補の優先順：最寄りランドマーク → 全9地域ラベル（必ず全土の地理が読める）→ 代表ランドマーク
    const sortedByDist = [...allJapanPins].sort((a, b) => a.dist - b.dist);
    const nearest = sortedByDist[0];
    const regionLabelItems = JAPAN_REGIONS.map((reg) => ({
      lm: { id: `reg_${reg.id}`, name: reg.shortName, shortName: reg.shortName, color: reg.color },
      lx: mapX(reg.center.x),
      lz: mapZ(reg.center.z),
      dist: Math.hypot(this.player.position.x - reg.center.x, this.player.position.z - reg.center.z),
      isRegionHead: true
    }));
    const featuredLandmarkIds = ['lm_mt_fuji', 'lm_osaka_castle', 'lm_sapporo_clock', 'lm_sakurajima', 'lm_shuri_castle', 'lm_miyajima_torii', 'lm_naruto_whirlpool', 'lm_sendai_city'];
    const featuredItems = featuredLandmarkIds
      .map((id) => allJapanPins.find((it) => it.lm.id === id))
      .filter(Boolean);

    const labelCandidates = [];
    const addedIds = new Set();
    const pushUnique = (item, priorityTag) => {
      if (!item || addedIds.has(item.lm.id)) return;
      addedIds.add(item.lm.id);
      labelCandidates.push({ ...item, priorityTag });
    };
    pushUnique(nearest, 'nearest');
    regionLabelItems.forEach((it) => pushUnique(it, 'region'));
    featuredItems.forEach((it) => pushUnique(it, 'featured'));

    // 2D バウンディングボックス衝突回避で重なりを 0 に保証
    const placedBoxes = [];
    const boxMargin = 5;
    const overlaps = (a, b) =>
      !(a.x + a.w + boxMargin < b.x ||
        b.x + b.w + boxMargin < a.x ||
        a.y + a.h + boxMargin < b.y ||
        b.y + b.h + boxMargin < a.y);

    const px = mapX(this.player.position.x);
    const pz = mapZ(this.player.position.z);
    placedBoxes.push({ x: px - 13, y: pz - 13, w: 26, h: 26 });

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (const item of labelCandidates) {
      const isNearest = item.priorityTag === 'nearest';
      const isRegion = item.priorityTag === 'region';
      const fontSize = isNearest ? 15 : isRegion ? 14 : 12;
      ctx.font = `700 ${fontSize}px -apple-system, BlinkMacSystemFont, "Noto Sans JP", "Hiragino Kaku Gothic ProN", sans-serif`;

      const text = item.lm.shortName || item.lm.name;
      const textWidth = ctx.measureText(text).width;
      const boxW = textWidth + 12;
      const boxH = fontSize + 7;

      const offsets = isRegion
        ? [
            { dx: 0, dy: 0 },
            { dx: 0, dy: -boxH - 4 },
            { dx: 0, dy: boxH + 4 },
            { dx: boxW * 0.55, dy: 0 },
            { dx: -boxW * 0.55, dy: 0 }
          ]
        : [
            { dx: 0, dy: -boxH * 0.5 - 10 },
            { dx: 0, dy: boxH * 0.5 + 10 },
            { dx: boxW * 0.5 + 10, dy: 0 },
            { dx: -boxW * 0.5 - 10, dy: 0 }
          ];

      let chosen = null;
      for (const off of offsets) {
        const bx = Math.max(pad + 2, Math.min(w - pad - boxW - 2, item.lx + off.dx - boxW * 0.5));
        const by = Math.max(pad + 2, Math.min(h - pad - boxH - 2, item.lz + off.dy - boxH * 0.5));
        const candidateBox = { x: bx, y: by, w: boxW, h: boxH };
        if (!placedBoxes.some((pb) => overlaps(candidateBox, pb))) {
          chosen = candidateBox;
          break;
        }
      }
      if (!chosen) continue;

      placedBoxes.push(chosen);

      const labelCx = chosen.x + chosen.w * 0.5;
      const labelCy = chosen.y + chosen.h * 0.5;
      if (!isRegion && Math.hypot(labelCx - item.lx, labelCy - item.lz) > 18) {
        ctx.strokeStyle = item.lm.color || 'rgba(148, 163, 184, 0.5)';
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(item.lx, item.lz);
        ctx.lineTo(labelCx, labelCy);
        ctx.stroke();
        ctx.globalAlpha = 1.0;
      }

      ctx.fillStyle = isNearest ? 'rgba(15, 23, 42, 0.96)' : isRegion ? 'rgba(7, 23, 38, 0.84)' : 'rgba(15, 23, 42, 0.80)';
      ctx.strokeStyle = isNearest ? '#38bdf8' : (item.lm.color || '#64748b');
      ctx.lineWidth = isNearest ? 2.0 : isRegion ? 1.5 : 1.1;
      ctx.beginPath();
      ctx.roundRect(chosen.x, chosen.y, chosen.w, chosen.h, 5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isNearest ? '#ffffff' : isRegion ? (item.lm.color || '#f8fafc') : '#e2e8f0';
      ctx.fillText(text, labelCx, labelCy + 0.5);
    }

    // 8. 方位・スケールガイド（四辺に小さく明瞭に）
    ctx.font = '800 14px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillStyle = 'rgba(148, 163, 184, 0.85)';
    ctx.fillText('N', w * 0.5, 10);
    ctx.fillText('S', w * 0.5, h - 8);
    ctx.fillText('W', 10, h * 0.5);
    ctx.fillText('E', w - 10, h * 0.5);

    ctx.font = '600 12px monospace';
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(148, 163, 184, 0.82)';
    ctx.fillText(`${WORLD_BOUNDS.width}×${WORLD_BOUNDS.depth}m | 全9地域`, w - 10, h - 8);
    ctx.textAlign = 'center';

    // 9. プレイヤー位置＆向き（大きく高コントラストな方向矢印）
    ctx.save();
    ctx.translate(px, pz);

    // 外周ハロー
    ctx.fillStyle = 'rgba(0, 242, 255, 0.24)';
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.fill();

    // 向きシェブロン
    ctx.rotate(-this.player.yaw + Math.PI);
    ctx.fillStyle = '#00f2ff';
    ctx.strokeStyle = '#082f49';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(0, -12.5);
    ctx.lineTo(9.5, 9.5);
    ctx.lineTo(0, 4.5);
    ctx.lineTo(-9.5, 9.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  _handlePlayerDeath(killerEntity) {
    this.isGameOver = true;
    const modal = document.getElementById('gameover-modal');
    const msg = document.getElementById('gameover-message');
    if (msg) {
      msg.textContent = `格上の捕食者「${killerEntity.displayName}（${formatBodyLength(killerEntity.bodyLength)}）」に捕食されてしまいました…（到達体長: ${formatBodyLength(this.player.bodyLength)} / ${this.player.gp} GP）`;
    }
    if (modal) {
      modal.classList.remove('hidden');
    }
  }

  /**
   * 外部やコンソールから現在のストリーミング計測統計を取得するAPI
   */
  getStreamingStats() {
    const st = this.worldManager ? this.worldManager.streamingStats : {};
    const info = this.renderer ? this.renderer.info.render : { calls: 0, triangles: 0 };
    const samples = this.frameTimeHistory.length > 0 ? [...this.frameTimeHistory].sort((a, b) => a - b) : [16.7];
    const pick = (q) => Number(samples[Math.min(samples.length - 1, Math.floor(samples.length * q))].toFixed(2));
    const avg = Number((samples.reduce((a, b) => a + b, 0) / samples.length).toFixed(2));
    return {
      fps: this.currentFps,
      drawCalls: info.calls,
      triangles: info.triangles,
      frameTimeMs: {
        p50: pick(0.5),
        p95: pick(0.95),
        p99: pick(0.99),
        max: Number(samples[samples.length - 1].toFixed(2)),
        avg,
        samples: samples.length
      },
      v2BaselineDrawCalls: this.worldManager ? this.worldManager.v2BaselineDrawCalls : 640,
      v2BaselineMeshes: this.worldManager ? this.worldManager.v2BaselineMeshes : 1890,
      destructionStats: this.worldManager ? { ...this.worldManager.destructionStats } : null,
      destructibleCounts: this.worldManager?.getDestructibleCountsByCategory
        ? this.worldManager.getDestructibleCountsByCategory()
        : null,
      ...st
    };
  }

  _updateStreamingDebugUI(now, dt) {
    this.fpsFrameCount++;
    this.fpsAccumTime += dt;
    if (this.fpsAccumTime >= 0.4) {
      this.currentFps = Math.min(144, Math.round(this.fpsFrameCount / this.fpsAccumTime));
      this.fpsFrameCount = 0;
      this.fpsAccumTime = 0;

      const stats = this.getStreamingStats();
      const fpsEl = document.getElementById('debug-line-fps');
      const chunksEl = document.getElementById('debug-line-chunks');
      const objsEl = document.getElementById('debug-line-objects');
      const radiiEl = document.getElementById('debug-line-radii');

      if (fpsEl) {
        fpsEl.textContent = `FPS: ${stats.fps} | DrawCalls: ${stats.drawCalls} (v2: ~${stats.v2BaselineDrawCalls}) | Tris: ${stats.triangles}`;
      }
      if (chunksEl) {
        chunksEl.textContent = `Chunks [${stats.totalChunks || 256}]: Near(LOD0): ${stats.nearChunks} / Mid(LOD1): ${stats.midChunks} / Far(非表示): ${stats.farChunks}`;
      }
      if (objsEl) {
        objsEl.textContent = `Meshes: ${stats.visibleMeshes} / ${stats.v2BaselineMeshes} | Prey: ${stats.activePreyCount}/${stats.totalPreyCount} | Queue: ${stats.queueLength}`;
      }
      if (radiiEl && stats.radii) {
        const r = stats.radii;
        const microTag = stats.denseMicroActive ? 'DenseMicro:ON' : 'DenseMicro:OFF';
        radiiEl.textContent = `R(in/out): Near ${r.nearIn}/${r.nearOut}, Mid ${r.midIn}/${r.midOut} | Ch(${stats.activeChunkX},${stats.activeChunkZ})→(${stats.lookaheadChunkX},${stats.lookaheadChunkZ}) | ${microTag}`;
      }

      // 8秒ごとにコンソールへも計測ログを出力
      if (now - this.lastConsoleLogTime > 8000) {
        this.lastConsoleLogTime = now;
        console.debug(
          `[GTA Streamer v3] FPS:${stats.fps} | Chunks Near:${stats.nearChunks} Mid:${stats.midChunks} Far:${stats.farChunks} | VisibleMeshes:${stats.visibleMeshes}/${stats.v2BaselineMeshes} | DrawCalls:${stats.drawCalls}`
        );
      }
    }
  }

  _animate(now) {
    requestAnimationFrame(this._animate);

    const rawFrameMs = now - (this.lastRawFrameTime || now);
    this.lastRawFrameTime = now;
    if (rawFrameMs > 0 && rawFrameMs < 5000) {
      this.frameTimeHistory.push(rawFrameMs);
      if (this.frameTimeHistory.length > 180) {
        this.frameTimeHistory.shift();
      }
    }

    const dt = Math.max(0, Math.min(0.05, (now - this.lastTime) * 0.001));
    this.lastTime = now;

    // プロローグムービー中は映像が画面を覆うため、3D描画を止めて字幕だけ同期する
    if (this.prologue?.active) {
      this.prologue.update();
      return;
    }

    // タイトル選択画面中は3Dプレビューを回転させ、背景カメラは初回描画後に完了時刻基準で間引いてUI操作・描画の飢餓を防ぐ
    if (!this.isPlaying) {
      if (this.previewModelMesh && this.previewRenderer) {
        if (!this._lastPreviewRenderDone || now - this._lastPreviewRenderDone > 40) {
          this.previewModelMesh.rotation.y += dt * 0.9;
          this.previewRenderer.render(this.previewScene, this.previewCamera);
          this._lastPreviewRenderDone = performance.now();
        }
      }
      if (!this._bgRenderedOnce) {
        const t = now * 0.00018;
        const camX = -10 + Math.cos(t) * 28;
        const camZ = -58 + Math.sin(t) * 28;
        this.camera.position.set(camX, 24, camZ);
        this.camera.lookAt(-10, 4, -58);
        this.worldManager.updateLOD(0.46, this.camera.position, null, 1);
        this.renderer.render(this.scene, this.camera);
        this._updateStreamingDebugUI(now, dt);
        this._bgRenderedOnce = true;
        this._lastBgRenderDone = performance.now();
      }
      return;
    }

    // 図鑑とPVを見ている間はゲームを止める
    if (this.zukan?.blocking) {
      this.zukan.frame(now);
      return;
    }

    // 初回捕食カット中もゲームを止める(進化の選択はカットの後)
    // 設定を開いている間は始めない(閉じた後に流す)。始まっているカットは最後まで流す
    if (this.firstEat?.blocking && (this.firstEat.active || document.getElementById('mob-settings-modal')?.classList.contains('hidden') !== false)) {
      this.firstEat.frame(now);
      return;
    }

    // V9: PV・報道・写真の間はゲームを止める
    if (this.v9?.frame(now)) return;

    // カットイン中はゲーム進行を止め、カメラだけを動かす（操作不能の間に被弾しない）
    if (this.dispatchCutin) {
      // 実時間で進める（低FPSでも2.4秒で確実に終わる）
      this.dispatchCutin.elapsed = (now - this.dispatchCutin.startedAtMs) * 0.001;
      if (this.dispatchCutin.elapsed >= this.dispatchCutin.duration) {
        this._endDispatchCutin();
      } else {
        this._updateDispatchCutinCamera();
      }
      this.renderer.render(this.scene, this.camera);
      this._updateStreamingDebugUI(now, dt);
      return;
    }

    // 戻る確認を出している間はゲーム進行を止める（迷っている間に捕食されない）
    if (this.isReturnConfirmOpen()) {
      this.renderer.render(this.scene, this.camera);
      return;
    }

    // V6: ボス遭遇カットイン中もゲーム進行を止め、カメラだけ動かす
    if (this.bossCutin) {
      if (!this.bossCutin.firstFrameRendered) {
        this.bossCutin.firstFrameRendered = true;
      } else {
        this.bossCutin.elapsed += Math.min(0.12, Math.max(0.016, rawFrameMs * 0.001));
      }
      if (this.bossCutin.elapsed >= this.bossCutin.duration) {
        this._endBossCutin();
      } else {
        this._updateBossCutinCamera();
      }
      this.renderer.render(this.scene, this.camera);
      this._updateStreamingDebugUI(now, dt);
      return;
    }

    // V6: 進化3択を選んでいる間はゲーム進行を止める
    if (this.isEvolutionModalOpen()) {
      this.renderer.render(this.scene, this.camera);
      return;
    }

    // ヒットストップ更新＆実効dt計算
    const effectiveDt = this.juiceManager ? this.juiceManager.update(dt) : dt;

    // ゲーム内時間の進行（§1-1 夜の長さ50%短縮）
    this._updateGameTime(effectiveDt);

    if (!this.isGameOver && this.player && this.preyManager) {
      if (syncScale(this)) this.showEventBanner('体が大きくなった。同じ街が、小さく見える', true);
      this.player.update(
        effectiveDt,
        this.input,
        this.cameraYaw,
        this.worldManager,
        this.soundManager,
        this.juiceManager,
        (msg, stageUp) => this.showEventBanner(msg, stageUp)
      );
      // V8: 通りの壁・乗車で主人公の位置を直してから、周囲を更新する
      this.worldManager.town.update(effectiveDt, this);
      this.v9?.update(effectiveDt);
      this.worldManager.updateLOD(
        this.player.worldScale,
        this.player.position,
        this.player.velocity,
        this.player.stageObj.stage,
        effectiveDt
      );
      this.worldManager.traffic.update(effectiveDt, this);
      this.preyManager.update(
        effectiveDt,
        this.player,
        (msg, stageUp) => this.showEventBanner(msg, stageUp),
        (killer) => this._handlePlayerDeath(killer),
        this.gameHour,
        this.camera
      );
      this.worldManager.v7.update(effectiveDt, this.player, (msg, stageUp) => this.showEventBanner(msg, stageUp), this.gameHour, this.soundManager);
      this.ambient.update(effectiveDt, this);
      // V7: レベル（体長1.6倍ごと）の進化3択
      const menuOpen = document.getElementById('mob-settings-modal')?.classList.contains('hidden') === false; // 設定を見ている間は割り込まない
      if (this.player.pendingLevelUps > 0 && !menuOpen && !this.isEvolutionModalOpen()) {
        this.player.pendingLevelUps = 0;
        this.showEvolutionModal({ source: 'level' });
      }
      if (this.societyManager) {
        this.societyManager.update(
          effectiveDt,
          this.player,
          this.preyManager,
          (msg, stageUp) => this.showEventBanner(msg, stageUp)
        );
      }
      this._updateCamera(dt);
      this.worldManager.town.camera(this);
      this._updateHUD();
    }

    const night = !!this.worldManager.isNight;
    this.sunGlow.followSun(this.worldManager, this.player, this.gameHour);
    this.sunGlow.dressShadows(this.scene, this.player, dt);
    syncView(this);
    this.sunGlow.placeSun(this.scene, this.camera, this.gameHour, !this.player?.isUnderground && this.weatherId === 'clear' && this.worldManager.skyDome?.visible !== false);
    this.renderer.render(this.scene, this.camera);
    this.sunGlow.render(this.camera, this.gameHour, dt, {
      night,
      smoky: !!this.player?.isUnderground || this.worldManager.skyDome?.visible === false || this.weatherId !== 'clear'
    });
    this._updateStreamingDebugUI(now, dt);
  }

  /**
   * ゲーム内時間の進行処理（§1-1 夜の長さを半分に短縮）
   * @param {number} effectiveDt ヒットストップ補正後のフレーム経過時間
   */
  _updateGameTime(effectiveDt) {
    // 夜フェーズ（19.5h〜6.0h）は進行速度を2.0倍にし、夜の長さを現行の50%に短縮（§1-1）
    const isNight = this.gameHour >= 19.5 || this.gameHour < 6.0;
    const nightSpeedMult = isNight ? 2.0 : 1.0;
    // 朝日の時間はゆっくり進める
    const dawnSlow = 1 - 0.6 * dawnWeight(this.gameHour);
    this.gameHour = (this.gameHour + (effectiveDt / 15.0) * nightSpeedMult * dawnSlow) % 24.0;

    // §5-2 天候サイクルの進行（晴天 clear -> 雨天 rain -> 濃霧 fog）
    this.weatherTimer -= effectiveDt;
    if (this.weatherTimer <= 0) {
      const order = ['clear', 'rain', 'fog'];
      const nextIdx = (order.indexOf(this.weatherId) + 1) % order.length;
      this.setWeather(order[nextIdx]);
    }

    if (this.worldManager) {
      this.worldManager.setTimeOfDay(this.gameHour);
    }
    this._applyNightExposure();
  }

  // 夜は露出を上げて、獲物と地形の輪郭を残す。
  _applyNightExposure() {
    if (this.renderer) {
      this.renderer.toneMappingExposure = this.worldManager?.isNight ? 1.15 : 1.05;
    }
  }

  /**
   * §5-2 天候を切り替え（晴天 'clear' / 雨天 'rain' / 濃霧 'fog'）
   */
  setWeather(weatherId) {
    if (!SURVIVAL_CONFIG.weatherTypes[weatherId]) return;
    this.weatherId = weatherId;
    this.weatherTimer = weatherId === 'clear' ? 55.0 : 35.0;
    if (this.worldManager?.applyWeatherAtmosphere) {
      this.worldManager.applyWeatherAtmosphere(weatherId, this.gameHour);
      this._applyNightExposure();
    }
  }
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', () => {
    window.insectGame = new InsectWorldGame();
  });
} else {
  window.insectGame = new InsectWorldGame();
}
