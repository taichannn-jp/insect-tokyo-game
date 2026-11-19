// js/main.js
// ゲームメインループ・昆虫選択画面3Dプレビュー・カメラ制御・HUD更新・入力管理

import * as THREE from 'three';
import {
  INSECT_SPECIES,
  GROWTH_STAGES,
  PREY_UNLOCK_LIST,
  ZONES,
  TOKYO_LANDMARKS,
  formatBodyLength
} from './constants.js';
import { createInsectModel, PlayerInsect } from './insects.js';
import { WorldManager } from './world.js';
import { PreyManager } from './prey.js';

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
      camRight: false
    };

    // カメラ角度
    this.cameraYaw = 0;
    this.cameraPitch = 0.36;
    this.isPointerDragging = false;
    this.lastPointerX = 0;
    this.lastPointerY = 0;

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
    this.preyManager = new PreyManager(this.scene, this.worldManager, speciesId);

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

      if (code === 'Space' && this.isPlaying && !this.isGameOver) {
        e.preventDefault();
        this.player?.activateAbility(this.preyManager, (msg, stageUp) => {
          this.showEventBanner(msg, stageUp);
        });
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
    }
  }

  _updateCamera(dt) {
    if (!this.player) return;

    // Q/Eキーでのカメラ水平回転
    const keyRotSpeed = 2.1;
    if (this.input.camLeft) this.cameraYaw += keyRotSpeed * dt;
    if (this.input.camRight) this.cameraYaw -= keyRotSpeed * dt;

    // プレイヤーが大きくなるにつれてカメラが滑らかに引いていく
    const ws = this.player.worldScale;
    const dist = 3.2 + ws * 4.4;
    const height = (1.6 + ws * 2.5) * Math.sin(this.cameraPitch + 0.25);

    const targetCamX = this.player.position.x + Math.sin(this.cameraYaw) * dist * Math.cos(this.cameraPitch);
    const targetCamZ = this.player.position.z + Math.cos(this.cameraYaw) * dist * Math.cos(this.cameraPitch);
    const targetCamY = this.player.position.y + height;

    this.camera.position.lerp(new THREE.Vector3(targetCamX, targetCamY, targetCamZ), Math.min(1, 10 * dt));

    const lookAtTarget = new THREE.Vector3(
      this.player.position.x,
      this.player.position.y + ws * 0.55,
      this.player.position.z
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
      abNameEl.textContent = `[Space] ${this.player.spec.ability.name}`;
    }
    if (abStatusEl && abBarEl) {
      if (this.player.abilityActiveTimer > 0) {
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

    // 東京ワールド座標 (X: -185..+185 [西→東], Z: -165..+180 [北→南]) をミニマップに投影
    const mapX = (x) => ((x + 185) / 370) * w;
    const mapZ = (z) => ((z + 165) / 345) * h;

    // 隅田川と東京湾の水域描画
    ctx.fillStyle = 'rgba(14, 165, 233, 0.35)';
    ctx.fillRect(mapX(66), mapZ(-162), mapX(84) - mapX(66), mapZ(62) - mapZ(-162));
    ctx.fillRect(mapX(46), mapZ(56), mapX(185) - mapX(46), mapZ(178) - mapZ(56));

    // v3 GTA方式 8×8 チャンクグリッド状態の可視化（NEAR=緑枠/薄緑、MID=水色枠、FAR=暗枠）
    if (this.worldManager && this.worldManager.chunks) {
      for (const ch of this.worldManager.chunks) {
        const cx1 = mapX(ch.minX);
        const cz1 = mapZ(ch.minZ);
        const cw = mapX(ch.maxX) - cx1;
        const chH = mapZ(ch.maxZ) - cz1;
        if (ch.state === 'NEAR') {
          ctx.fillStyle = 'rgba(34, 255, 102, 0.11)';
          ctx.fillRect(cx1, cz1, cw, chH);
          ctx.strokeStyle = 'rgba(34, 255, 102, 0.35)';
          ctx.strokeRect(cx1, cz1, cw, chH);
        } else if (ch.state === 'MID') {
          ctx.fillStyle = 'rgba(56, 189, 248, 0.07)';
          ctx.fillRect(cx1, cz1, cw, chH);
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
          ctx.strokeRect(cx1, cz1, cw, chH);
        } else {
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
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
      station_plaza: 'rgba(59, 130, 246, 0.24)'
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

    // 東京主要ランドマークのラベル描画
    ctx.font = 'bold 8.5px sans-serif';
    ctx.textAlign = 'center';
    for (const lm of TOKYO_LANDMARKS) {
      const lx = mapX(lm.x);
      const lz = mapZ(lm.z);
      ctx.fillStyle = lm.color;
      ctx.fillRect(lx - 2, lz - 2, 4, 4);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.fillText(lm.name, lx, lz - 4);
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
        chunksEl.textContent = `Chunks [64]: Near(LOD0): ${stats.nearChunks} / Mid(LOD1): ${stats.midChunks} / Far(非表示): ${stats.farChunks}`;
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

    if (!this.isGameOver && this.player && this.preyManager) {
      this.player.update(dt, this.input, this.cameraYaw, this.worldManager);
      this.worldManager.updateLOD(
        this.player.worldScale,
        this.player.position,
        this.player.velocity,
        this.player.stageObj.stage
      );
      this.preyManager.update(
        dt,
        this.player,
        (msg, stageUp) => this.showEventBanner(msg, stageUp),
        (killer) => this._handlePlayerDeath(killer)
      );
      this._updateCamera(dt);
      this._updateHUD();
    }

    this.renderer.render(this.scene, this.camera);
    this._updateStreamingDebugUI(now, dt);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.insectGame = new InsectWorldGame();
});
