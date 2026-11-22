// js/main.js
// ゲームメインループ・昆虫選択画面3Dプレビュー・カメラ制御・HUD更新・入力管理

import * as THREE from 'three';
import {
  INSECT_SPECIES,
  GROWTH_STAGES,
  PREY_UNLOCK_LIST,
  ZONES,
  TOKYO_LANDMARKS,
  WORLD_BOUNDS,
  TIME_OF_DAY_PHASES,
  INSECT_THREAT_LEVELS,
  TERRITORY_SYSTEM,
  formatBodyLength
} from './constants.js';
import { createInsectModel, PlayerInsect } from './insects.js';
import { WorldManager } from './world.js';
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
    this._lastHudPreyStage = -1;
    this._lastMinimapDrawTime = 0;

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
    const isDanger = typeof text === 'string' && text.includes('⚠️');
    if (logEl) {
      logEl.textContent = text;
      logEl.classList.toggle('stage-up-highlight', !!isStageUp && !isDanger);
      logEl.classList.toggle('danger-highlight', isDanger);
    }
    const bottomBar = document.querySelector('.hud-bottom-bar');
    if (bottomBar) {
      bottomBar.classList.toggle('has-danger', isDanger);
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
      if (st.stage < 7) {
        gpTextEl.textContent = `${this.player.gp} / ${st.nextGp} GP（次段階まであと ${Math.max(0, st.nextGp - this.player.gp)} GP）`;
      } else {
        gpTextEl.textContent = `${this.player.gp} GP（最大段階・無限巨大化＆全建造物破壊モード）`;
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

    // 8. ミニマップ描画（100ms間隔スロットルで高解像度Canvas描画負荷を抑制）
    const mapNow = performance.now();
    if (!this._lastMinimapDrawTime || mapNow - this._lastMinimapDrawTime >= 100) {
      this._lastMinimapDrawTime = mapNow;
      this._renderMinimap();
    }
  }

  _renderMinimap() {
    if (!this.minimapCtx || !this.player) return;
    const ctx = this.minimapCtx;
    const w = this.minimapCanvas.width;
    const h = this.minimapCanvas.height;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0b1320';
    ctx.fillRect(0, 0, w, h);

    // 現行ワールド全域 (WORLD_BOUNDS: 3300×3085) を高解像度キャンバスへ投影
    const pad = 16;
    const innerW = w - pad * 2;
    const innerH = h - pad * 2;
    const mapX = (x) => pad + ((x - WORLD_BOUNDS.minX) / WORLD_BOUNDS.width) * innerW;
    const mapZ = (z) => pad + ((z - WORLD_BOUNDS.minZ) / WORLD_BOUNDS.depth) * innerH;

    // 1. ミニ日本4大広域エリア（最背面・低彩度でラベルを埋めない）
    const macroRegions = [
      { id: 'north_forest', fill: 'rgba(22, 101, 52, 0.28)', stroke: 'rgba(74, 222, 128, 0.22)' },
      { id: 'west_farmland', fill: 'rgba(133, 158, 56, 0.22)', stroke: 'rgba(234, 179, 8, 0.2)' },
      { id: 'south_suburb', fill: 'rgba(71, 85, 105, 0.28)', stroke: 'rgba(148, 163, 184, 0.22)' },
      { id: 'east_port', fill: 'rgba(14, 116, 144, 0.28)', stroke: 'rgba(56, 189, 248, 0.24)' }
    ];
    for (const mr of macroRegions) {
      const z = ZONES.find((item) => item.id === mr.id);
      if (!z) continue;
      const b = z.bounds;
      const x1 = mapX(b.minX);
      const z1 = mapZ(b.minZ);
      const rw = mapX(b.maxX) - x1;
      const rh = mapZ(b.maxZ) - z1;
      ctx.fillStyle = mr.fill;
      ctx.fillRect(x1, z1, rw, rh);
      ctx.strokeStyle = mr.stroke;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(x1, z1, rw, rh);
    }

    // 2. 水域（東京湾・隅田川・多摩川・井の頭池）
    ctx.fillStyle = 'rgba(14, 165, 233, 0.36)';
    // 東京湾（南東〜東湾岸）
    ctx.fillRect(mapX(46), mapZ(56), mapX(420) - mapX(46), mapZ(380) - mapZ(56));
    // 隅田川
    ctx.fillRect(mapX(66), mapZ(-162), Math.max(2.5, mapX(84) - mapX(66)), mapZ(62) - mapZ(-162));
    // 多摩川
    ctx.fillRect(mapX(-260), mapZ(300), mapX(50) - mapX(-260), Math.max(3, mapZ(340) - mapZ(300)));
    // 井の頭池
    ctx.fillRect(mapX(-310), mapZ(-10), Math.max(4, mapX(-240) - mapX(-310)), Math.max(4, mapZ(30) - mapZ(-10)));

    // 3. 中央「東京17地区」コア枠（過密な全30矩形重ね描きを廃し、視認性の高いコア領域として描画）
    const coreX1 = mapX(-360);
    const coreZ1 = mapZ(-285);
    const coreW = mapX(360) - coreX1;
    const coreH = mapZ(350) - coreZ1;
    ctx.fillStyle = 'rgba(30, 41, 59, 0.58)';
    ctx.fillRect(coreX1, coreZ1, coreW, coreH);
    ctx.save();
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);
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

    // 6. 獲物・捕食者ドット（NEAR/MID のみ、控えめなサイズでマーカーを邪魔しない）
    if (this.preyManager) {
      for (const ent of this.preyManager.entities) {
        if (!ent.alive || ent.streamedState === 'FAR') continue;
        const ex = mapX(ent.position.x);
        const ez = mapZ(ent.position.z);
        const edible = this.preyManager.canPlayerEat(this.player, ent);
        ctx.fillStyle = edible ? 'rgba(34, 255, 102, 0.72)' : 'rgba(255, 68, 85, 0.78)';
        ctx.beginPath();
        ctx.arc(ex, ez, edible ? 2.4 : 3.0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 7. 主要ランドマークのピン描画＆重なり回避スマートラベル配置
    const majorIds = new Set([
      'north_forest',
      'west_farmland',
      'south_suburb',
      'east_port',
      'ueno',
      'skytree',
      'shinjuku',
      'shibuya',
      'tokyo_tower',
      'odaiba',
      'ikebukuro',
      'inokashira',
      'tamagawa',
      'toyosu'
    ]);
    const shortLabels = {
      north_forest: '奥羽・北関東森林',
      west_farmland: '武蔵野・富士田園',
      south_suburb: '相模・多摩川郊外',
      east_port: '東京湾コンテナ港',
      ueno: '上野公園',
      skytree: 'スカイツリー',
      shinjuku: '新宿(都庁)',
      shibuya: '渋谷',
      tokyo_tower: '東京タワー',
      odaiba: 'お台場',
      ikebukuro: '池袋',
      inokashira: '井の頭公園',
      tamagawa: '多摩川',
      toyosu: '豊洲市場',
      marunouchi: '東京駅',
      akihabara: '秋葉原',
      asakusa: '浅草',
      roppongi: '六本木',
      shinagawa: '品川',
      rainbow_bridge: 'レインボーB',
      sumida: '隅田川'
    };

    const allLandmarks = TOKYO_LANDMARKS.map((lm) => ({
      lm,
      lx: mapX(lm.x),
      lz: mapZ(lm.z),
      dist: Math.hypot(this.player.position.x - lm.x, this.player.position.z - lm.z),
      isOuter: lm.id === 'north_forest' || lm.id === 'west_farmland' || lm.id === 'south_suburb' || lm.id === 'east_port',
      isMajor: majorIds.has(lm.id)
    }));

    // 主要ランドマークのみピンを描画（中心密集の点群を間引き）
    for (const item of allLandmarks) {
      if (!item.isMajor) continue;
      const pinR = item.isOuter ? 5.5 : 3.4;
      ctx.fillStyle = item.lm.color || '#38bdf8';
      ctx.globalAlpha = 0.42;
      ctx.beginPath();
      ctx.arc(item.lx, item.lz, pinR + 3.0, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = 1.0;
      ctx.fillStyle = item.isOuter ? (item.lm.color || '#38bdf8') : '#ffffff';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(item.lx, item.lz, pinR * 0.72, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // ラベル候補の優先順：最寄りランドマーク → 外周4大エリア → 主要ランドマーク（距離・外周優先）
    const sortedByDist = [...allLandmarks].sort((a, b) => a.dist - b.dist);
    const nearest = sortedByDist[0];
    const outerItems = allLandmarks.filter((item) => item.isOuter);
    const keyTokyoOrder = ['skytree', 'ikebukuro', 'inokashira', 'tamagawa', 'toyosu', 'shinjuku', 'tokyo_tower'];
    const keyTokyoItems = keyTokyoOrder
      .map((id) => allLandmarks.find((item) => item.lm.id === id))
      .filter(Boolean);

    const labelCandidates = [];
    const addedIds = new Set();
    const pushUnique = (item, priorityTag) => {
      if (!item || addedIds.has(item.lm.id)) return;
      addedIds.add(item.lm.id);
      labelCandidates.push({ ...item, priorityTag });
    };
    pushUnique(nearest, 'nearest');
    outerItems.forEach((it) => pushUnique(it, 'outer'));
    keyTokyoItems.forEach((it) => pushUnique(it, 'tokyo'));

    // 2D バウンディングボックス衝突回避で重なりを 0 に保証
    const placedBoxes = [];
    const boxMargin = 8;
    const overlaps = (a, b) =>
      !(a.x + a.w + boxMargin < b.x ||
        b.x + b.w + boxMargin < a.x ||
        a.y + a.h + boxMargin < b.y ||
        b.y + b.h + boxMargin < a.y);

    // プレイヤー位置付近も小ボックスとして予約（プレイヤーマーカーをラベルで隠さない）
    const px = mapX(this.player.position.x);
    const pz = mapZ(this.player.position.z);
    placedBoxes.push({ x: px - 14, y: pz - 14, w: 28, h: 28 });

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    let tokyoLabelsPlaced = 0;
    for (const item of labelCandidates) {
      if (item.priorityTag === 'tokyo' && tokyoLabelsPlaced >= 3) continue;

      const isNearest = item.priorityTag === 'nearest';
      const fontSize = isNearest ? 17 : item.isOuter ? 16 : 15;
      ctx.font = `700 ${fontSize}px -apple-system, BlinkMacSystemFont, "Noto Sans JP", "Hiragino Kaku Gothic ProN", sans-serif`;

      const text = shortLabels[item.lm.id] || item.lm.name;
      const textWidth = ctx.measureText(text).width;
      const boxW = textWidth + 16;
      const boxH = fontSize + 10;

      // 配置オフセット候補（上・下・右・左）を順に試し、重ならない位置を採用
      const offsets = item.isOuter
        ? [
            { dx: 0, dy: -boxH * 0.5 - 10 },
            { dx: 0, dy: boxH * 0.5 + 10 }
          ]
        : [
            { dx: 0, dy: -boxH * 0.5 - 12 },
            { dx: boxW * 0.5 + 12, dy: 0 },
            { dx: -boxW * 0.5 - 12, dy: 0 },
            { dx: 0, dy: boxH * 0.5 + 12 }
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
      if (item.priorityTag === 'tokyo') tokyoLabelsPlaced++;

      // ピンからラベルへの細い引き出し線（少し離れている場合のみ）
      const labelCx = chosen.x + chosen.w * 0.5;
      const labelCy = chosen.y + chosen.h * 0.5;
      if (Math.hypot(labelCx - item.lx, labelCy - item.lz) > 22) {
        ctx.strokeStyle = item.lm.color || 'rgba(148, 163, 184, 0.5)';
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(item.lx, item.lz);
        ctx.lineTo(labelCx, labelCy);
        ctx.stroke();
        ctx.globalAlpha = 1.0;
      }

      // 背景ピル
      ctx.fillStyle = isNearest ? 'rgba(15, 23, 42, 0.94)' : 'rgba(15, 23, 42, 0.84)';
      ctx.strokeStyle = isNearest ? '#38bdf8' : (item.lm.color || '#64748b');
      ctx.lineWidth = isNearest ? 2.2 : 1.4;
      ctx.beginPath();
      ctx.roundRect(chosen.x, chosen.y, chosen.w, chosen.h, 6);
      ctx.fill();
      ctx.stroke();

      // テキスト
      ctx.fillStyle = isNearest ? '#ffffff' : '#e2e8f0';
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
    ctx.fillStyle = 'rgba(148, 163, 184, 0.75)';
    ctx.fillText(`${WORLD_BOUNDS.width}×${WORLD_BOUNDS.depth}m`, w - 10, h - 8);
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
      this.player.update(
        effectiveDt,
        this.input,
        this.cameraYaw,
        this.worldManager,
        this.soundManager,
        this.juiceManager,
        (msg, stageUp) => this.showEventBanner(msg, stageUp)
      );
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
