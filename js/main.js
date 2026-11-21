// js/main.js
// ゲームメインループ・昆虫選択画面3Dプレビュー・カメラ制御・HUD更新・入力管理

import * as THREE from 'three';
import {
  INSECT_SPECIES,
  GROWTH_STAGES,
  PREY_UNLOCK_LIST,
  ZONES,
  TOKYO_LANDMARKS,
  TIME_OF_DAY_PHASES,
  INSECT_THREAT_LEVELS,
  TERRITORY_SYSTEM,
  formatBodyLength
} from './constants.js';
import { createInsectModel, PlayerInsect } from './insects.js';
import { WorldManager, WORLD_BOUNDS } from './world.js';
import { PreyManager } from './prey.js';
import { SoundManager } from './sound.js';
import { JuiceManager } from './juice.js';

class InsectWorldGame {
  constructor() {
    this.selectedSpeciesId = 'ant';
    this.isPlaying = false;
    this.isGameOver = false;
    this.reachedTenMeters = false;
    this.currentZoneId = null;

    // 入力状態
    this.input = {
      forward: false,
      backward: false,
      left: false,
      right: false,
      camLeft: false,
      camRight: false,
      abilityHold: false
    };

    // カメラ角度
    this.cameraYaw = 0;
    this.cameraPitch = 0.36;
    this.isPointerDragging = false;
    this.lastPointerX = 0;
    this.lastPointerY = 0;

    // ゲーム内時間（0.0〜24.0時、初期は12:00昼）
    this.gameHour = 12.0;

    // サウンド＆ジュースシステム
    this.soundManager = new SoundManager();
    this.juiceManager = null;

    this._initMainRenderer();
    this._initPreviewRenderer();
    this._buildSelectionUI();
    this._bindEvents();

    this.lastTime = performance.now();
    this.fpsFrameCount = 0;
    this.fpsAccumTime = 0;
    this.currentFps = 60;
    this.lastConsoleLogTime = 0;

    this._animate = this._animate.bind(this);
    requestAnimationFrame(this._animate);
  }

  _initMainRenderer() {
    this.canvasContainer = document.getElementById('game-canvas-container');
    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(
      60,
      window.innerWidth / window.innerHeight,
      0.08,
      900
    );

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.canvasContainer.appendChild(this.renderer.domElement);

    // 3Dワールドを初期生成（背景としても機能）
    this.worldManager = new WorldManager(this.scene);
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

    this.previewCamera = new THREE.PerspectiveCamera(42, 300 / 210, 0.1, 50);
    this.previewCamera.position.set(2.1, 1.55, 2.5);
    this.previewCamera.lookAt(0, 0.45, 0);

    const amb = new THREE.AmbientLight(0xffffff, 0.9);
    this.previewScene.add(amb);
    const dir = new THREE.DirectionalLight(0xfff4d6, 1.5);
    dir.position.set(4, 6, 4);
    this.previewScene.add(dir);

    const pedGeo = new THREE.CylinderGeometry(1.35, 1.5, 0.16, 28);
    const pedMat = new THREE.MeshStandardMaterial({ color: 0x263545, roughness: 0.4, metalness: 0.3 });
    const pedestal = new THREE.Mesh(pedGeo, pedMat);
    pedestal.position.y = -0.08;
    this.previewScene.add(pedestal);

    this.previewRenderer = new THREE.WebGLRenderer({ antialias: true });
    this.previewRenderer.setSize(300, 210);
    this.previewRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    previewContainer.innerHTML = '';
    previewContainer.appendChild(this.previewRenderer.domElement);

    this._updatePreviewModel(this.selectedSpeciesId);
  }

  _updatePreviewModel(speciesId) {
    if (!this.previewScene) return;
    if (this.previewModelMesh) {
      this.previewScene.remove(this.previewModelMesh);
    }
    const model = createInsectModel(speciesId);
    this.previewModelMesh = model.root;
    this.previewScene.add(this.previewModelMesh);
  }

  _buildSelectionUI() {
    const cardsContainer = document.getElementById('insect-cards');
    cardsContainer.innerHTML = '';

    Object.values(INSECT_SPECIES).forEach((spec) => {
      const card = document.createElement('div');
      card.className = `insect-card ${spec.id === this.selectedSpeciesId ? 'selected' : ''}`;
      card.dataset.species = spec.id;

      const wingLabel = spec.hasWings ? '翅あり' : '翅なし';
      card.innerHTML = `
        <div class="card-header">
          <span class="insect-title">${spec.shortName}</span>
          <span class="insect-badge">${spec.legs}本脚・${wingLabel}</span>
        </div>
        <div class="insect-fullname">${spec.name}</div>
        <div class="insect-ability-box">
          <div class="ability-title">★ 固有能力 [Space]: ${spec.ability.name}</div>
          <div class="ability-desc">${spec.ability.description}</div>
        </div>
        <div class="insect-meta">
          <span>初期体長: <strong>${formatBodyLength(spec.initialBodyLength)}</strong></span>
          <span>初期HP: <strong>${spec.maxHp}</strong></span>
        </div>
        <div class="insect-spawn-hint">スポーン: ${spec.spawnZoneHint}</div>
      `;

      card.addEventListener('click', () => {
        this.selectedSpeciesId = spec.id;
        document.querySelectorAll('.insect-card').forEach((el) => {
          el.classList.toggle('selected', el.dataset.species === spec.id);
        });
        this._updatePreviewModel(spec.id);
        this._updateSelectedDetailPanel(spec);
      });

      cardsContainer.appendChild(card);
    });

    this._updateSelectedDetailPanel(INSECT_SPECIES[this.selectedSpeciesId]);

    const startBtn = document.getElementById('start-game-btn');
    startBtn.addEventListener('click', () => {
      this.startGame(this.selectedSpeciesId);
    });

    const respawnBtn = document.getElementById('respawn-btn');
    respawnBtn.addEventListener('click', () => {
      this.respawnPlayer();
    });

    const reselectBtn = document.getElementById('reselect-btn');
    reselectBtn.addEventListener('click', () => {
      this.returnToTitle();
    });
  }

  _updateSelectedDetailPanel(spec) {
    const titleEl = document.getElementById('preview-species-name');
    const subEl = document.getElementById('preview-species-sub');
    if (titleEl) titleEl.textContent = spec.name;
    if (subEl) {
      subEl.textContent = `${spec.legs}本脚 / ${spec.hasWings ? '羽あり' : '羽なし'} | 固有能力: ${spec.ability.name}`;
    }
  }

  startGame(speciesId) {
    // 既存のプレイヤーや獲物をクリーンアップ
    this._cleanupActiveSession();

    this.selectedSpeciesId = speciesId;
    this.player = new PlayerInsect(this.scene, speciesId);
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

    this.cameraYaw = 0;
    this.cameraPitch = 0.36;
    this.isPlaying = true;
    this.isGameOver = false;
    this.reachedTenMeters = false;
    this.currentZoneId = null;

    document.getElementById('selection-screen').classList.add('hidden');
    document.getElementById('hud-overlay').classList.remove('hidden');
    document.getElementById('gameover-modal').classList.add('hidden');

    this.showEventBanner(
      `🐞 ${this.player.spec.name}（${formatBodyLength(this.player.bodyLength)}）として「${this.player.spec.spawnZoneHint}」にスポーン！まずは同種の小型昆虫を食べよう！`
    );
    this._updateHUD();
  }

  _cleanupActiveSession() {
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
  }

  respawnPlayer() {
    if (!this.player) return;
    this.player.hp = this.player.maxHp;
    this.player.invincibleTimer = 2.5;
    this.player.position.set(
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
    this.showEventBanner('現在の成長段階を維持したまま公園に復活しました！');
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
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    window.addEventListener('keydown', (e) => {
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

      // F3キーでデバッグパネルの表示/非表示をトグル
      if (code === 'F3') {
        e.preventDefault();
        const dbgBox = document.getElementById('streaming-debug-box');
        if (dbgBox) dbgBox.classList.toggle('visible');
      }

      if (code === 'Space' && this.isPlaying && !this.isGameOver) {
        e.preventDefault();
        this.input.abilityHold = true;
        this.player?.activateAbility(
          this.preyManager,
          (msg, stageUp) => {
            this.showEventBanner(msg, stageUp);
          },
          this.soundManager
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

      // Spaceキー離し（カブトムシ突進の即時停止）
      if (code === 'Space') {
        this.input.abilityHold = false;
        this.player?.releaseChargeAbility(this.soundManager, this.juiceManager);
      }
    });

    // マウスドラッグによるカメラ回転
    const dom = this.renderer.domElement;
    dom.addEventListener('mousedown', (e) => {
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
  }

  showEventBanner(text, isStageUp = false) {
    const logEl = document.getElementById('hud-event-log');
    if (logEl) {
      logEl.textContent = text;
      logEl.classList.toggle('stage-up-highlight', !!isStageUp);
      logEl.classList.toggle('danger-highlight', text.includes('⚠️'));
    }

    if (isStageUp && this.player) {
      const toast = document.getElementById('stage-up-banner');
      if (toast) {
        toast.innerHTML = `🎉 <strong>${this.player.stageObj.name}</strong> に進化！ 新たな獲物「${this.player.stageObj.unlockedLabel}」が解放！`;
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

  showEvolutionModal(stageObj) {
    const modal = document.getElementById('evolution-modal');
    if (!modal || !this.player) return;

    const titleEl = document.getElementById('evo-stage-title');
    const subEl = document.getElementById('evo-stage-sub');
    const areasEl = document.getElementById('evo-unlocked-areas');
    const preyEl = document.getElementById('evo-unlocked-prey');
    const movesEl = document.getElementById('evo-unlocked-moves');

    if (titleEl) {
      titleEl.textContent = `Stage ${stageObj.stage}: ${stageObj.name} に進化！`;
    }
    if (subEl) {
      subEl.textContent = `体長が ${formatBodyLength(this.player.bodyLength)} に巨大化！ ${stageObj.agencyHighlight || ''}`;
    }

    // 1. 新しく行ける場所
    if (areasEl) {
      const areas = stageObj.unlockedAreas || [];
      areasEl.innerHTML = areas
        .map(
          (a) => `
        <div class="evo-item-row">
          <div class="evo-item-title">📍 ${a.name}</div>
          <div class="evo-item-desc">${a.desc}</div>
        </div>
      `
        )
        .join('');
    }

    // 2. 新しく食べられる獲物
    if (preyEl) {
      const prey = stageObj.unlockedPreyList || [];
      preyEl.innerHTML =
        `
        <div class="evo-item-row" style="border-left: 3px solid #22ff66; padding-left: 8px;">
          <div class="evo-item-title">解放カテゴリ</div>
          <div class="evo-item-desc" style="color:#ffffff; font-weight:700;">${stageObj.unlockedLabel}</div>
        </div>
      ` +
        prey
          .map(
            (p) => `
        <div class="evo-item-row">
          <div class="evo-item-title">🍖 ${p.name}</div>
          <div class="evo-item-desc">${p.reward}</div>
        </div>
      `
          )
          .join('');
    }

    // 3. 新しく使える動き
    if (movesEl) {
      const moves = stageObj.unlockedMovements || [];
      movesEl.innerHTML = moves
        .map(
          (m) => `
        <div class="evo-item-row" style="background: rgba(245, 158, 11, 0.12);">
          <div class="evo-item-title" style="color: #fbbf24;">⚡ ${m.name}</div>
          <div class="evo-item-desc">${m.desc}</div>
        </div>
      `
        )
        .join('');
    }

    modal.classList.remove('hidden');

    const closeEvo = () => {
      modal.classList.add('hidden');
      window.removeEventListener('keydown', onAnyKey);
    };

    const continueBtn = document.getElementById('evo-continue-btn');
    if (continueBtn) {
      continueBtn.onclick = closeEvo;
    }

    const onAnyKey = (e) => {
      if (e.code === 'Space' || e.code === 'KeyW' || e.code === 'Enter') {
        closeEvo();
      }
    };
    window.addEventListener('keydown', onAnyKey);

    clearTimeout(this._evoTimer);
    this._evoTimer = setTimeout(() => {
      closeEvo();
    }, 4500);
  }

  _updateCamera(dt) {
    if (!this.player) return;

    // 1. 手動カメラ回転（Q/Eキー）
    const keyRotSpeed = 2.4;
    const isManualRot = this.input.camLeft || this.input.camRight || this.isPointerDragging;
    if (this.input.camLeft) this.cameraYaw += keyRotSpeed * dt;
    if (this.input.camRight) this.cameraYaw -= keyRotSpeed * dt;

    // 2. GTA式オートセンター（前進時にプレイヤーの背後へ滑らかに回り込む）
    if (!isManualRot && this.input.forward) {
      // プレイヤーの前方向は player.yaw なので、背後は player.yaw - Math.PI
      const desiredYaw = this.player.yaw - Math.PI;
      let diff = desiredYaw - this.cameraYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      // 緩やかなスプリング追従（急激に回らず、運転・歩行に寄り添う）
      this.cameraYaw += diff * Math.min(1.0, 3.2 * dt);
    }

    // 3. ダイナミックFOV（速度感・疾走感の演出）
    const horizSpeed = Math.hypot(this.player.velocity.x, this.player.velocity.z);
    const speedRatio = Math.min(1.0, horizSpeed / (this.player.spec.moveSpeed * 2.2));
    const targetFov = 60 + speedRatio * 12; // 60度 〜 72度
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, 5 * dt));
    this.camera.updateProjectionMatrix();

    // 4. プレイヤーの体長に応じた滑らかなカメラ距離と高さ
    const ws = this.player.worldScale;
    const dist = 3.2 + ws * 4.4;
    const height = (1.6 + ws * 2.5) * Math.sin(this.cameraPitch + 0.25);

    const targetCamX = this.player.position.x + Math.sin(this.cameraYaw) * dist * Math.cos(this.cameraPitch);
    const targetCamZ = this.player.position.z + Math.cos(this.cameraYaw) * dist * Math.cos(this.cameraPitch);
    const targetCamY = this.player.position.y + height;

    this.camera.position.lerp(new THREE.Vector3(targetCamX, targetCamY, targetCamZ), Math.min(1, 12 * dt));

    // 5. 捕食インパクト時のカメラシェイク加算
    if (this.juiceManager && this.juiceManager.shakeRemaining > 0) {
      this.camera.position.add(this.juiceManager.shakeOffset);
    }

    // 6. 移動先を見通す先行注視（Lookahead）
    const lookAtTarget = new THREE.Vector3(
      this.player.position.x + this.player.velocity.x * 0.14,
      this.player.position.y + ws * 0.55,
      this.player.position.z + this.player.velocity.z * 0.14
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
      this.showEventBanner('👑 体長10m超え達成！都市を見下ろす究極巨大昆虫王に君臨しました！', true);
    }

    // 2. 成長段階名
    const stageEl = document.getElementById('hud-stage-name');
    if (stageEl) {
      stageEl.textContent = `Stage ${this.player.stageObj.stage}: ${this.player.stageObj.name}`;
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
      if (st.stage < 6) {
        gpTextEl.textContent = `${this.player.gp} / ${st.nextGp} GP（次段階まであと ${Math.max(0, st.nextGp - this.player.gp)} GP）`;
      } else {
        gpTextEl.textContent = `${this.player.gp} GP（最大段階・10m超成長モード）`;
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
      hpTextEl.textContent = `${Math.ceil(this.player.hp)} / ${this.player.maxHp}`;
    }
    if (hpBarEl) {
      hpBarEl.style.width = `${hpRatio}%`;
    }

    // 5. 現在ゾーン名
    const zoneObj = this.worldManager.getCurrentZone(this.player.position);
    const zoneNameEl = document.getElementById('hud-zone-name');
    const zoneDescEl = document.getElementById('hud-zone-desc');
    if (zoneNameEl) zoneNameEl.textContent = zoneObj.name;
    if (zoneDescEl) zoneDescEl.textContent = zoneObj.description;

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
      timeEl.textContent = `${phaseIcon} ${timeStr} (${phaseName})`;
    }

    // 5.6 隠蔽・擬態ステータスバッジ（§3 隠蔽・擬態システム）
    const stealthEl = document.getElementById('hud-stealth-badge');
    const stealthVignetteEl = document.getElementById('stealth-vignette');
    const stState = this.player.stealthState;
    if (stState && stealthEl) {
      if (stState.isStealthed) {
        stealthEl.textContent = `🌿 隠蔽中：${stState.reason}`;
        stealthEl.className = 'hud-stealth-badge stealth-active';
        stealthVignetteEl?.classList.add('active');
      } else {
        stealthEl.textContent = '⚠️ 露出中！人間・車から見えやすい';
        stealthEl.className = 'hud-stealth-badge stealth-exposed';
        stealthVignetteEl?.classList.remove('active');
      }
    }

    // 5.7 人間側エスカレーション手配度バッジ（§6-1）
    const threatBadgeEl = document.getElementById('hud-threat-badge');
    if (threatBadgeEl) {
      const curStage = this.player.stageObj.stage;
      let currentThreat = INSECT_THREAT_LEVELS[0];
      for (let i = INSECT_THREAT_LEVELS.length - 1; i >= 0; i--) {
        if (curStage >= INSECT_THREAT_LEVELS[i].minStage) {
          currentThreat = INSECT_THREAT_LEVELS[i];
          break;
        }
      }
      threatBadgeEl.textContent = `警報 [${currentThreat.stars}]: ${currentThreat.name}`;
      threatBadgeEl.className = `hud-threat-badge threat-lvl-${currentThreat.level}`;
    }

    // 5.8 フェロモン縄張り制覇バッジ（§6-2）
    const territoryBadgeEl = document.getElementById('hud-territory-badge');
    if (territoryBadgeEl) {
      const count = this.player.capturedTerritories?.length || 0;
      if (this.player.stageObj.stage >= TERRITORY_SYSTEM.minStageRequired) {
        territoryBadgeEl.textContent = `🏰 縄張り制覇: ${count} 拠点 [Tキー]`;
        territoryBadgeEl.style.display = 'inline-block';
      } else {
        territoryBadgeEl.style.display = 'none';
      }
    }

    if (this.currentZoneId !== zoneObj.id) {
      this.currentZoneId = zoneObj.id;
      const zoneToast = document.getElementById('zone-toast');
      if (zoneToast) {
        zoneToast.textContent = `📍 エリア進入：${zoneObj.name}`;
        zoneToast.classList.remove('hidden');
        clearTimeout(this._zoneToastTimer);
        this._zoneToastTimer = setTimeout(() => {
          zoneToast.classList.add('hidden');
        }, 2800);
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
        abStatusEl.textContent = `発動中 (${this.player.abilityActiveTimer.toFixed(1)}s)`;
        abStatusEl.className = 'ability-state active';
        abBarEl.style.width = '100%';
      } else if (this.player.abilityCooldownTimer > 0) {
        const cd = this.player.spec.ability.cooldown;
        const pct = ((cd - this.player.abilityCooldownTimer) / cd) * 100;
        abStatusEl.textContent = `クールダウン (${this.player.abilityCooldownTimer.toFixed(1)}s)`;
        abStatusEl.className = 'ability-state cooldown';
        abBarEl.style.width = `${pct}%`;
      } else {
        abStatusEl.textContent = 'READY (発動可能)';
        abStatusEl.className = 'ability-state ready';
        abBarEl.style.width = '100%';
      }
    }

    // 7. 今食べられる獲物の一覧（未解放は「○○級で解放」と表示）
    const preyListEl = document.getElementById('hud-prey-list');
    if (preyListEl) {
      preyListEl.innerHTML = '';
      for (const item of PREY_UNLOCK_LIST) {
        const unlocked = this.player.stageObj.stage >= item.requiredStage;
        const li = document.createElement('li');
        li.className = unlocked ? 'prey-item unlocked' : 'prey-item locked';
        if (unlocked) {
          li.innerHTML = `<span class="prey-icon">✔</span> <span class="prey-label">${item.label}</span> <span class="prey-tag ok">捕食可能</span>`;
        } else {
          li.innerHTML = `<span class="prey-icon">🔒</span> <span class="prey-label">${item.label}</span> <span class="prey-tag lock">${item.requiredStageName}で解放</span>`;
        }
        preyListEl.appendChild(li);
      }

      // できることの拡大：現在使える動きの常時表示
      const moves = this.player.stageObj.unlockedMovements || [];
      if (moves.length > 0) {
        const moveHeader = document.createElement('li');
        moveHeader.className = 'prey-item';
        moveHeader.style.cssText =
          'font-weight:700; color:#fbbf24; border-top:1px solid rgba(255,255,255,0.12); margin-top:5px; padding-top:4px;';
        moveHeader.innerHTML = `<span>⚡ 使える動き（解放済）</span>`;
        preyListEl.appendChild(moveHeader);

        moves.forEach((m) => {
          const mLi = document.createElement('li');
          mLi.className = 'prey-item unlocked';
          mLi.innerHTML = `<span style="color:#fbbf24;">▶</span> <span class="prey-label" style="color:#fde047; font-weight:600;">${m.name}</span>`;
          preyListEl.appendChild(mLi);
        });
      }
    }

    // 7.5 コンボ＆段階評価パネル更新
    const comboPanel = document.getElementById('hud-combo-container');
    const comboNumEl = document.getElementById('hud-combo-number');
    const comboBarEl = document.getElementById('hud-combo-timer-bar');
    const comboTagEl = document.getElementById('hud-combo-rating');
    if (comboPanel && comboNumEl && comboBarEl && comboTagEl) {
      if (this.player.comboCount > 1 && this.player.comboTimer > 0) {
        comboPanel.classList.remove('hidden');
        comboNumEl.textContent = `x${this.player.comboCount}`;
        const ratio = Math.max(0, Math.min(100, (this.player.comboTimer / 4.2) * 100));
        comboBarEl.style.width = `${ratio}%`;

        let tag = 'COMBO STREAK!';
        if (this.player.comboCount >= 8) tag = 'APEX PREDATOR!!';
        else if (this.player.comboCount >= 5) tag = 'FRENZY CHAIN!';
        else if (this.player.comboCount >= 3) tag = 'GREAT CHAIN!';
        comboTagEl.textContent = tag;
      } else {
        comboPanel.classList.add('hidden');
      }
    }

    // 8. ミニマップ描画
    this._renderMinimap();
  }

  _renderMinimap() {
    if (!this.minimapCtx || !this.player) return;
    const ctx = this.minimapCtx;
    const w = this.minimapCanvas.width;
    const h = this.minimapCanvas.height;

    ctx.fillStyle = '#0f1722';
    ctx.fillRect(0, 0, w, h);

    // 東京ワールド座標 (新740×690範囲) をミニマップに動的投影
    const mapX = (x) => ((x - WORLD_BOUNDS.minX) / WORLD_BOUNDS.width) * w;
    const mapZ = (z) => ((z - WORLD_BOUNDS.minZ) / WORLD_BOUNDS.depth) * h;

    // 水域（隅田川・東京湾・多摩川・神田川・井の頭池）のミニマップ描画
    ctx.fillStyle = 'rgba(14, 165, 233, 0.35)';
    // 隅田川
    ctx.fillRect(mapX(66), mapZ(-162), Math.max(1, mapX(84) - mapX(66)), mapZ(62) - mapZ(-162));
    // 東京湾
    ctx.fillRect(mapX(46), mapZ(56), mapX(360) - mapX(46), mapZ(340) - mapZ(56));
    // 多摩川
    ctx.fillRect(mapX(-220), mapZ(300), mapX(30) - mapX(-220), Math.max(2, mapZ(336) - mapZ(300)));
    // 井の頭池
    ctx.fillRect(mapX(-310), mapZ(-10), mapX(-240) - mapX(-310), mapZ(30) - mapZ(-10));

    // GTA方式 16×16=256 チャンクグリッド状態の可視化（NEAR=緑枠/薄緑、MID=水色枠、FAR=暗枠）
    if (this.worldManager && this.worldManager.chunks) {
      for (const ch of this.worldManager.chunks) {
        const cx1 = mapX(ch.minX);
        const cz1 = mapZ(ch.minZ);
        const cw = Math.max(1, mapX(ch.maxX) - cx1);
        const chH = Math.max(1, mapZ(ch.maxZ) - cz1);
        if (ch.state === 'NEAR') {
          ctx.fillStyle = 'rgba(34, 255, 102, 0.15)';
          ctx.fillRect(cx1, cz1, cw, chH);
          ctx.strokeStyle = 'rgba(34, 255, 102, 0.4)';
          ctx.strokeRect(cx1, cz1, cw, chH);
        } else if (ch.state === 'MID') {
          ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
          ctx.fillRect(cx1, cz1, cw, chH);
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
          ctx.strokeRect(cx1, cz1, cw, chH);
        } else {
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
          ctx.strokeRect(cx1, cz1, cw, chH);
        }
      }
    }

    // ゾーン領域の枠線表示
    const zoneColors = {
      park_grass: 'rgba(46, 160, 67, 0.26)',
      parking_lot: 'rgba(110, 118, 129, 0.22)',
      convenience_store: 'rgba(255, 140, 0, 0.42)',
      inside_car: 'rgba(239, 68, 68, 0.5)',
      drainage_pipe: 'rgba(56, 189, 248, 0.45)',
      underground_tunnel: 'rgba(168, 85, 247, 0.34)',
      residential: 'rgba(234, 179, 8, 0.22)',
      station_plaza: 'rgba(59, 130, 246, 0.24)',
      akihabara: 'rgba(245, 158, 11, 0.28)',
      marunouchi: 'rgba(239, 68, 68, 0.28)',
      asakusa: 'rgba(225, 29, 72, 0.28)',
      roppongi: 'rgba(139, 92, 246, 0.28)',
      toyosu: 'rgba(6, 182, 212, 0.28)',
      shinagawa: 'rgba(100, 116, 139, 0.28)',
      ikebukuro: 'rgba(168, 85, 247, 0.28)',
      inokashira: 'rgba(16, 185, 129, 0.28)',
      tamagawa: 'rgba(132, 204, 22, 0.28)'
    };

    for (const z of ZONES) {
      const b = z.bounds;
      const x1 = mapX(b.minX);
      const z1 = mapZ(b.minZ);
      const rw = mapX(b.maxX) - x1;
      const rh = mapZ(b.maxZ) - z1;
      ctx.fillStyle = zoneColors[z.id] || 'rgba(255,255,255,0.1)';
      ctx.fillRect(x1, z1, rw, rh);
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.strokeRect(x1, z1, rw, rh);
    }

    // 東京主要ランドマークのマーカー＆スマートラベル描画
    // 1. 全ランドマークをピン（発光ドット＋グロー）で描画
    const sortedLandmarks = [];
    for (const lm of TOKYO_LANDMARKS) {
      const lx = mapX(lm.x);
      const lz = mapZ(lm.z);
      const dist = Math.hypot(this.player.position.x - lm.x, this.player.position.z - lm.z);
      sortedLandmarks.push({ lm, lx, lz, dist });

      // 発光グロー
      ctx.fillStyle = lm.color || '#38bdf8';
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.arc(lx, lz, 3.8, 0, Math.PI * 2);
      ctx.fill();

      // 中心ピン
      ctx.globalAlpha = 1.0;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(lx, lz, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. プレイヤーから最寄りの2件のランドマークのみ、背景ピル付きのクリアなテキストラベルを描画
    // （全件描画による文字の重なり・潰れを100%解消）
    sortedLandmarks.sort((a, b) => a.dist - b.dist);
    const closestTwo = sortedLandmarks.slice(0, 2);

    ctx.font = 'bold 8.5px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (const item of closestTwo) {
      const text = item.lm.name;
      const textWidth = ctx.measureText(text).width;
      const boxW = textWidth + 8;
      const boxH = 13;
      const boxX = Math.max(2, Math.min(w - boxW - 2, item.lx - boxW / 2));
      const boxY = Math.max(2, Math.min(h - boxH - 2, item.lz - 11));

      // 背景ダークピル
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.strokeStyle = item.lm.color || '#38bdf8';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(boxX, boxY, boxW, boxH, 3);
      ctx.fill();
      ctx.stroke();

      // テキスト
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(text, boxX + boxW / 2, boxY + boxH / 2 + 0.5);
    }

    // 獲物・捕食者ドット（現在具体化されているNEAR/MIDチャンク内の個体を表示）
    if (this.preyManager) {
      for (const ent of this.preyManager.entities) {
        if (!ent.alive || ent.streamedState === 'FAR') continue;
        const ex = mapX(ent.position.x);
        const ez = mapZ(ent.position.z);
        const edible = this.preyManager.canPlayerEat(this.player, ent);
        ctx.fillStyle = edible ? '#22ff66' : '#ff3344';
        ctx.beginPath();
        ctx.arc(ex, ez, edible ? 2.2 : 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 移動方向の先読み（Lookahead）ターゲット座標インジケータ
    if (this.worldManager && this.worldManager.streamingStats) {
      const st = this.worldManager.streamingStats;
      const lx = mapX(st.lookaheadWorldX);
      const lz = mapZ(st.lookaheadWorldZ);
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.75)';
      ctx.beginPath();
      ctx.arc(lx, lz, 3.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // プレイヤー位置＆向き
    const px = mapX(this.player.position.x);
    const pz = mapZ(this.player.position.z);
    ctx.save();
    ctx.translate(px, pz);
    ctx.rotate(-this.player.yaw + Math.PI);
    ctx.fillStyle = '#00f2ff';
    ctx.beginPath();
    ctx.moveTo(0, -5.5);
    ctx.lineTo(4.2, 4.5);
    ctx.lineTo(-4.2, 4.5);
    ctx.closePath();
    ctx.fill();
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
    return {
      fps: this.currentFps,
      drawCalls: info.calls,
      triangles: info.triangles,
      v2BaselineDrawCalls: this.worldManager ? this.worldManager.v2BaselineDrawCalls : 640,
      v2BaselineMeshes: this.worldManager ? this.worldManager.v2BaselineMeshes : 1890,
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

    const dt = Math.min(0.05, (now - this.lastTime) * 0.001);
    this.lastTime = now;

    // タイトル選択画面中は3Dプレビューを回転させ、背景カメラも東京ランドマークを一望できるようゆっくり旋回
    if (!this.isPlaying) {
      if (this.previewModelMesh && this.previewRenderer) {
        this.previewModelMesh.rotation.y += dt * 0.9;
        this.previewRenderer.render(this.previewScene, this.previewCamera);
      }
      const t = now * 0.00018;
      const camX = Math.cos(t) * 95;
      const camZ = Math.sin(t) * 95 - 15;
      this.camera.position.set(camX, 36, camZ);
      this.camera.lookAt(0, 10, -10);
      this.worldManager.updateLOD(1.1, this.camera.position, null, 2);
      this.renderer.render(this.scene, this.camera);
      this._updateStreamingDebugUI(now, dt);
      return;
    }

    // ヒットストップ更新＆実効dt計算
    const effectiveDt = this.juiceManager ? this.juiceManager.update(dt) : dt;

    // ゲーム内時間の進行（§1-1 夜の長さ50%短縮）
    this._updateGameTime(effectiveDt);

    if (!this.isGameOver && this.player && this.preyManager) {
      this.player.update(effectiveDt, this.input, this.cameraYaw, this.worldManager, this.soundManager, this.juiceManager);
      this.worldManager.updateLOD(
        this.player.worldScale,
        this.player.position,
        this.player.velocity,
        this.player.stageObj.stage
      );
      this.preyManager.update(
        effectiveDt,
        this.player,
        (msg, stageUp) => this.showEventBanner(msg, stageUp),
        (killer) => this._handlePlayerDeath(killer),
        this.gameHour,
        this.camera
      );
      this._updateCamera(dt);
      this._updateHUD();
    }

    this.renderer.render(this.scene, this.camera);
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
    this.gameHour = (this.gameHour + (effectiveDt / 15.0) * nightSpeedMult) % 24.0;
    if (this.worldManager) {
      this.worldManager.setTimeOfDay(this.gameHour);
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.insectGame = new InsectWorldGame();
});
