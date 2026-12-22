// js/juice.js
// 捕食フィードバックのジュース（Juice）システム
// ヒットストップ・画面揺れ（Camera Shake）・捕食スプラッターパーティクル・GP獲得ポップアップ

import * as THREE from 'three';

export class JuiceManager {
  constructor(scene) {
    this.scene = scene;

    // 1. ヒットストップ
    this.hitStopRemaining = 0;
    this.hitStopCooldown = 0;
    this.hitStopTimeScale = 0.05; // 完全停止ではなく極低速にすることで滑らかさを維持

    // 2. カメラシェイク
    this.shakeRemaining = 0;
    this.shakeTotalDuration = 0;
    this.shakeIntensity = 0;
    this.shakeOffset = new THREE.Vector3(0, 0, 0);

    // 3. 3D捕食パーティクルプール
    this.maxParticles = 120;
    this.particles = [];
    this._initParticlePool();

    // 4. GPポップアップ用UIコンテナ
    this.hudContainer = null;
    this.batchPopup = null;
    this.lastBatchSummary = { totalGp: 0, count: 0, updatedAt: 0 };
    this._initHudContainer();
  }

  _initParticlePool() {
    const geo = new THREE.SphereGeometry(0.12, 6, 6);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x44ff88,
      transparent: true,
      opacity: 0.95
    });

    this.particleGroup = new THREE.Group();
    this.particleGroup.name = 'juice_particles';
    this.scene.add(this.particleGroup);

    for (let i = 0; i < this.maxParticles; i++) {
      const mesh = new THREE.Mesh(geo, mat.clone());
      mesh.visible = false;
      this.particleGroup.add(mesh);

      this.particles.push({
        mesh,
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.5,
        baseScale: 1.0,
        colorHex: 0x44ff88
      });
    }
  }

  _initHudContainer() {
    let container = document.getElementById('juice-popup-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'juice-popup-container';
      container.style.position = 'fixed';
      container.style.top = '0';
      container.style.left = '0';
      container.style.width = '100vw';
      container.style.height = '100vh';
      container.style.pointerEvents = 'none';
      container.style.zIndex = '9999';
      container.style.overflow = 'hidden';
      document.body.appendChild(container);
    }
    this.hudContainer = container;
  }

  /**
   * 捕食フィードバックを発動
   * @param {THREE.Vector3} preyPos 獲物の位置
   * @param {number} preyScale 獲物のスケール
   * @param {number} gpEarned 獲得GP
   * @param {string} preyName 獲物名
   * @param {THREE.Camera} camera カメラ（画面投影用）
   * @param {object} ratingResult 段階評価情報 { rank, rankObj, comboCount, bonuses, multiplier, totalGp }
   */
  triggerPredationJuice(preyPos, preyScale, gpEarned, preyName, camera, ratingResult = null, options = {}) {
    const isHighRank = ratingResult && (ratingResult.rank === 'S' || ratingResult.rank === 'SSS');
    const comboFactor = ratingResult ? Math.min(2.0, 1.0 + (ratingResult.comboCount - 1) * 0.12) : 1.0;

    if (options.isBatchSuction) {
      // まとめ食い範囲捕食時はヒットストップを最小にして連続処理の爽快感を維持し、合算ポップアップで数字を跳ねさせる
      this.triggerCameraShake(0.06, 0.1);
      this.spawnPredationBurst(preyPos, Math.max(0.35, preyScale), 10, [0x4ade80, 0xfacc15, 0x38bdf8]);
      const finalGp = ratingResult ? ratingResult.totalGp : gpEarned;
      this.addBatchGpPopup(preyPos, finalGp, 1, camera);
      return;
    }

    // 1. ヒットストップ（獲物のサイズ＋ランクに比例: 0.04s 〜 0.16s）
    const baseStop = 0.04 + preyScale * 0.02 + (isHighRank ? 0.04 : 0);
    const stopDur = THREE.MathUtils.clamp(baseStop, 0.04, 0.16);
    this.triggerHitStop(stopDur);

    // 2. カメラシェイク（獲物のサイズ＋コンボ・ランクに比例）
    const baseShake = (0.08 + preyScale * 0.045) * (isHighRank ? 1.5 : 1.0) * (comboFactor > 1.2 ? 1.2 : 1.0);
    const shakePower = THREE.MathUtils.clamp(baseShake, 0.08, 0.42);
    this.triggerCameraShake(shakePower, stopDur + 0.15);

    // 3. 3Dパーティクルバースト（20〜45個放射）
    const count = THREE.MathUtils.clamp(Math.round((18 + preyScale * 6) * (isHighRank ? 1.4 : 1.0)), 18, 48);
    const customColors = isHighRank ? [0xff0055, 0xffaa00, 0x00ffff, 0xffffff] : null;
    this.spawnPredationBurst(preyPos, preyScale, count, customColors);

    // 4. GP＆段階評価ポップアップ演出
    if (ratingResult) {
      this.showPredationRatingPopup(preyPos, ratingResult, camera);
    } else {
      this.showGpPopup(preyPos, gpEarned, camera);
    }
  }

  /**
   * 範囲捕食（まとめ食い）時の合算GPポップアップ：連続捕食で数値が跳ね上がる
   */
  addBatchGpPopup(worldPos, gpValue, countDelta = 1, camera = null) {
    if (!this.hudContainer) return;
    const vw = window.innerWidth || 390;
    const vh = window.innerHeight || 844;
    let x = vw * 0.5;
    let y = vh * 0.42;
    if (camera && worldPos) {
      const tempV = worldPos.clone();
      tempV.y += 0.45;
      tempV.project(camera);
      if (tempV.z <= 1) {
        x = THREE.MathUtils.clamp((tempV.x * 0.5 + 0.5) * vw, 64, vw - 64);
        y = THREE.MathUtils.clamp((-(tempV.y * 0.5) + 0.5) * vh, 72, vh - 140);
      }
    }

    if (this.batchPopup && this.batchPopup.timer > 0 && this.batchPopup.el?.parentNode) {
      this.batchPopup.totalGp += gpValue;
      this.batchPopup.count += countDelta;
      this.batchPopup.timer = 0.85;
      this.batchPopup.maxTimer = 0.85;
      this.batchPopup.x = x;
      this.batchPopup.y = y;
    } else {
      if (this.batchPopup?.el?.parentNode) {
        this.batchPopup.el.parentNode.removeChild(this.batchPopup.el);
      }
      const el = document.createElement('div');
      el.className = 'juice-batch-popup';
      this.hudContainer.appendChild(el);
      this.batchPopup = {
        el,
        totalGp: gpValue,
        count: countDelta,
        timer: 0.85,
        maxTimer: 0.85,
        x,
        y
      };
    }

    const bp = this.batchPopup;
    const countTag = bp.count >= 2 ? `<div class="batch-count-tag">${bp.count}体 まとめ食い</div>` : '';
    bp.el.innerHTML = `
      ${countTag}
      <div class="batch-gp-value"><span class="gp-plus">+</span>${bp.totalGp} <span class="gp-unit">GP</span></div>
    `;
    bp.el.style.left = `${bp.x}px`;
    bp.el.style.top = `${bp.y}px`;
    bp.el.classList.remove('pop-bump');
    void bp.el.offsetWidth;
    bp.el.classList.add('pop-bump');

    this.lastBatchSummary = {
      totalGp: bp.totalGp,
      count: bp.count,
      updatedAt: performance.now()
    };
  }

  clearPopups() {
    if (this.batchPopup?.el?.parentNode) {
      this.batchPopup.el.parentNode.removeChild(this.batchPopup.el);
    }
    this.batchPopup = null;
  }

  triggerHitStop(duration = 0.06, force = false) {
    if (!force && this.hitStopCooldown > 0) return;
    this.hitStopRemaining = Math.max(this.hitStopRemaining, duration);
    this.hitStopCooldown = Math.max(this.hitStopCooldown, 0.35);
  }

  triggerCameraShake(intensity = 0.15, duration = 0.18) {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeRemaining = Math.max(this.shakeRemaining, duration);
    this.shakeTotalDuration = Math.max(this.shakeTotalDuration, duration);
  }

  spawnPredationBurst(origin, scale, count = 22, customColors = null) {
    let spawned = 0;
    // 獲物の色合いに応じた蛍光エフェクト（緑／黄金／水色の光）
    const colors = customColors || [0x55ff77, 0xaaff33, 0xffea00, 0x00ffcc];

    for (let i = 0; i < this.particles.length && spawned < count; i++) {
      const p = this.particles[i];
      if (p.active) continue;

      p.active = true;
      p.mesh.visible = true;
      p.pos.copy(origin);
      p.mesh.position.copy(p.pos);

      // 球面ランダム速度（上向きバイアス）
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(Math.random() * 1.8 - 0.9);
      const speed = (2.2 + Math.random() * 4.8) * Math.min(3.2, 1.0 + scale * 0.28);

      p.vel.set(
        Math.sin(phi) * Math.cos(theta) * speed,
        Math.abs(Math.cos(phi)) * speed * 1.3 + 1.4,
        Math.sin(phi) * Math.sin(theta) * speed
      );

      p.life = 0;
      p.maxLife = 0.38 + Math.random() * 0.28;
      p.baseScale = THREE.MathUtils.clamp(scale * 0.48 + Math.random() * 0.18, 0.16, 1.1);

      const colorHex = colors[Math.floor(Math.random() * colors.length)];
      p.mesh.material.color.setHex(colorHex);
      p.mesh.material.opacity = 1.0;
      p.mesh.scale.setScalar(p.baseScale);

      spawned++;
    }
  }

  /**
   * 段階評価・コンボ・ボーナス付きの豪華リッチポップアップ
   */
  showPredationRatingPopup(worldPos, ratingResult, camera) {
    if (!this.hudContainer || !camera) return;

    const tempV = worldPos.clone();
    tempV.y += 0.45;
    tempV.project(camera);

    if (tempV.z > 1) return;

    const x = (tempV.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-(tempV.y * 0.5) + 0.5) * window.innerHeight;

    const el = document.createElement('div');
    el.className = `juice-rating-popup rank-${ratingResult.rank.toLowerCase()}`;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;

    // バッジ群のHTML
    let badgesHtml = '';
    if (ratingResult.bonuses && ratingResult.bonuses.length > 0) {
      badgesHtml = `<div class="rating-badges-row">${ratingResult.bonuses
        .map((b) => `<span class="rating-badge">${b}</span>`)
        .join('')}</div>`;
    }

    // コンボ表示HTML
    let comboHtml = '';
    if (ratingResult.comboCount > 1) {
      comboHtml = `<div class="rating-combo-label">COMBO <span class="combo-x">x${ratingResult.comboCount}</span></div>`;
    }

    el.innerHTML = `
      <div class="rating-rank-badge" style="color: ${ratingResult.rankObj.color}">
        ${ratingResult.rankObj.label}
      </div>
      ${comboHtml}
      <div class="rating-gp-row">
        <span class="gp-plus">+</span>${ratingResult.totalGp} <span class="gp-unit">GP</span>
        ${ratingResult.multiplier > 1.0 ? `<span class="rating-multiplier">(x${ratingResult.multiplier.toFixed(1)})</span>` : ''}
      </div>
      ${badgesHtml}
    `;

    this.hudContainer.appendChild(el);

    setTimeout(() => {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 1100);
  }

  showGpPopup(worldPos, gpValue, camera) {
    if (!this.hudContainer || !camera) return;

    // ワールド座標をスクリーン座標（px）に投影
    const tempV = worldPos.clone();
    tempV.y += 0.4;
    tempV.project(camera);

    // カメラ背面の場合は表示しない
    if (tempV.z > 1) return;

    const x = (tempV.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-(tempV.y * 0.5) + 0.5) * window.innerHeight;

    const el = document.createElement('div');
    el.className = 'juice-gp-popup';
    el.innerHTML = `<span class="gp-plus">+</span>${gpValue} <span class="gp-unit">GP</span>`;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;

    this.hudContainer.appendChild(el);

    // アニメーション完了後に削除
    setTimeout(() => {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 900);
  }

  /**
   * メインループから毎フレーム呼ばれる更新処理
   * @param {number} rawDt 実経過時間
   * @returns {number} ヒットストップ補正後のゲーム進行 dt
   */
  update(rawDt) {
    let effectiveDt = rawDt;

    // 1. ヒットストップ処理
    if (this.hitStopCooldown > 0) {
      this.hitStopCooldown = Math.max(0, this.hitStopCooldown - rawDt);
    }
    if (this.hitStopRemaining > 0) {
      this.hitStopRemaining -= rawDt;
      effectiveDt = rawDt * this.hitStopTimeScale;
    }

    // 2. カメラシェイク減衰
    if (this.shakeRemaining > 0) {
      this.shakeRemaining -= rawDt;
      const progress = Math.max(0, this.shakeRemaining / this.shakeTotalDuration);
      const curIntensity = this.shakeIntensity * (progress * progress); // 2次減衰

      this.shakeOffset.set(
        (Math.random() * 2 - 1) * curIntensity,
        (Math.random() * 2 - 1) * curIntensity * 0.8,
        (Math.random() * 2 - 1) * curIntensity
      );
    } else {
      this.shakeOffset.set(0, 0, 0);
      this.shakeIntensity = 0;
      this.shakeTotalDuration = 0;
    }

    // 3. パーティクル更新
    const gravity = -9.8;
    for (const p of this.particles) {
      if (!p.active) continue;

      p.life += rawDt;
      if (p.life >= p.maxLife) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }

      const lifeProgress = p.life / p.maxLife;

      // 物理挙動（速度＋重力）
      p.vel.y += gravity * rawDt;
      p.pos.addScaledVector(p.vel, rawDt);
      p.mesh.position.copy(p.pos);

      // スケールと透明度のフェード
      const scaleFactor = p.baseScale * (1 - lifeProgress * 0.6);
      p.mesh.scale.setScalar(Math.max(0.01, scaleFactor));
      p.mesh.material.opacity = 1 - lifeProgress;
    }

    // 4. 合算GPポップアップの更新・フェードアウト
    if (this.batchPopup) {
      this.batchPopup.timer -= rawDt;
      if (this.batchPopup.timer <= 0) {
        if (this.batchPopup.el?.parentNode) {
          this.batchPopup.el.parentNode.removeChild(this.batchPopup.el);
        }
        this.batchPopup = null;
      } else if (this.batchPopup.el) {
        const elapsed = this.batchPopup.maxTimer - this.batchPopup.timer;
        const floatY = this.batchPopup.y - elapsed * 28;
        const fadeRatio = Math.min(1, this.batchPopup.timer / 0.25);
        this.batchPopup.el.style.top = `${floatY}px`;
        this.batchPopup.el.style.opacity = String(fadeRatio);
      }
    }

    return effectiveDt;
  }

  /**
   * カブトムシ突進スキッド停止時の土煙・粉塵パーティクル
   */
  triggerSkidParticles(pos, yaw) {
    const count = 14;
    let spawned = 0;
    for (const p of this.particles) {
      if (p.active) continue;

      p.active = true;
      p.mesh.visible = true;
      p.pos.set(
        pos.x + (Math.random() - 0.5) * 0.8,
        pos.y + 0.1,
        pos.z + (Math.random() - 0.5) * 0.8
      );
      p.mesh.position.copy(p.pos);

      // 前方逆方向＋斜め上へ土煙が吹き出す
      const backwardX = -Math.sin(yaw);
      const backwardZ = -Math.cos(yaw);
      p.vel.set(
        backwardX * (4 + Math.random() * 4) + (Math.random() - 0.5) * 3,
        2.5 + Math.random() * 3.5,
        backwardZ * (4 + Math.random() * 4) + (Math.random() - 0.5) * 3
      );

      p.life = 0;
      p.maxLife = 0.35 + Math.random() * 0.25;
      p.baseScale = 0.8 + Math.random() * 0.6;
      p.mesh.material.color.setHex(0xc2b280); // 土色
      p.mesh.material.opacity = 0.85;

      spawned++;
      if (spawned >= count) break;
    }
  }

  /**
   * 建造物破壊ジュース（激震カメラシェイク・ヒットストップ・瓦礫飛散パーティクル）
   */
  triggerBuildingDestructionJuice(pos, attackType = 'charge') {
    // 1. ヒットストップ
    this.triggerHitStop(0.12, true);

    // 2. 超重力カメラシェイク
    this.triggerCameraShake(0.68, 0.45);

    // 3. 瓦礫・粉塵パーティクル飛散（36個）
    const count = 36;
    let spawned = 0;
    for (const p of this.particles) {
      if (p.active) continue;

      p.active = true;
      p.mesh.visible = true;
      p.pos.set(
        pos.x + (Math.random() - 0.5) * 8.0,
        pos.y + 2.0 + Math.random() * 8.0,
        pos.z + (Math.random() - 0.5) * 8.0
      );
      p.mesh.position.copy(p.pos);

      // 放射状に高速飛散
      const angle = Math.random() * Math.PI * 2;
      const speed = 8.0 + Math.random() * 12.0;
      p.vel.set(
        Math.cos(angle) * speed,
        6.0 + Math.random() * 10.0,
        Math.sin(angle) * speed
      );

      p.life = 0;
      p.maxLife = 0.55 + Math.random() * 0.35;
      p.baseScale = 1.4 + Math.random() * 1.2;
      // コンクリートグレー・レンガ色の瓦礫
      p.mesh.material.color.setHex(Math.random() > 0.5 ? 0x94a3b8 : 0x78350f);
      p.mesh.material.opacity = 0.95;

      spawned++;
      if (spawned >= count) break;
    }
  }

  /**
   * 小物・樹木・車両の段階ダメージ＆破壊ジュース（カテゴリ別カラー＋技別飛散）
   */
  triggerPropDestructionJuice(pos, category = 'prop', attackType = 'charge', isDestroyed = true, dirX = 0, dirZ = 0) {
    if (isDestroyed) {
      this.triggerHitStop(category === 'vehicle' ? 0.08 : 0.045, false);
      this.triggerCameraShake(category === 'vehicle' ? 0.44 : 0.24, category === 'vehicle' ? 0.30 : 0.18);
    } else {
      this.triggerCameraShake(0.16, 0.14);
    }

    const paletteByCategory = {
      tree: [0x6b4423, 0x8b5a2b, 0x22c55e, 0x15803d],
      vehicle: [0xf97316, 0xfef08a, 0x475569, 0xef4444],
      streetlight: [0xfef08a, 0x94a3b8, 0xe0f2fe, 0x64748b],
      guardrail: [0xe2e8f0, 0x94a3b8, 0xfacc15, 0x64748b],
      vending: [0xef4444, 0x3b82f6, 0xfef08a, 0x38bdf8],
      sign: [0x2563eb, 0xf8fafc, 0xfacc15, 0x94a3b8],
      fence: [0x94a3b8, 0x64748b, 0xcbd5e1, 0x475569],
      bench: [0x8b5a2b, 0xa16207, 0x334155, 0xd6a461]
    };
    const colors =
      attackType === 'web_yank'
        ? [0xf8fafc, 0xe2e8f0, ...(paletteByCategory[category] || [0x94a3b8])]
        : paletteByCategory[category] || [0x94a3b8, 0xcbd5e1, 0x78350f];

    const count = isDestroyed ? (category === 'vehicle' ? 22 : 14) : 7;
    let spawned = 0;
    for (const p of this.particles) {
      if (p.active) continue;

      p.active = true;
      p.mesh.visible = true;
      p.pos.set(
        pos.x + (Math.random() - 0.5) * 2.2,
        pos.y + 0.6 + Math.random() * 2.0,
        pos.z + (Math.random() - 0.5) * 2.2
      );
      p.mesh.position.copy(p.pos);

      const angle = Math.random() * Math.PI * 2;
      const speed = (isDestroyed ? 5.5 : 3.2) + Math.random() * (isDestroyed ? 7.5 : 4.0);
      const biasX = attackType === 'charge' ? dirX * 6.5 : attackType === 'slash' ? -dirZ * 5.0 : 0;
      const biasZ = attackType === 'charge' ? dirZ * 6.5 : attackType === 'slash' ? dirX * 5.0 : 0;
      p.vel.set(
        Math.cos(angle) * speed + biasX,
        (attackType === 'dive' ? 2.5 : 4.2) + Math.random() * 6.0,
        Math.sin(angle) * speed + biasZ
      );

      p.life = 0;
      p.maxLife = 0.40 + Math.random() * 0.28;
      p.baseScale = (isDestroyed ? 0.85 : 0.52) + Math.random() * 0.55;
      p.mesh.material.color.setHex(colors[Math.floor(Math.random() * colors.length)]);
      p.mesh.material.opacity = 0.95;

      spawned++;
      if (spawned >= count) break;
    }
  }
}
