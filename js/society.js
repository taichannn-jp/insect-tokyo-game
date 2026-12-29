// js/society.js
// R2「人間社会のシステム反応」マネージャー
// - 目撃者通報システム（スマホ電話動作→遅延通報 / 目撃なしの犯行は通報されない原則を厳守）
// - 高レベル駆除チームの連携（ロール別包囲フォーメーション・フェロモン餌罠設置・舗装道路限定バリケード封鎖）
// - 各対策に対する昆虫能力（飛行・潜伏・擬態・地下移動・固有技）の対抗抜け道
// - 3D報道ヘリ（ライト追加なし・サーチライト円錐メッシュ）＆緊急ニュース速報テロップ＆指名度増減理由ログ

import * as THREE from 'three';
import { HUMAN_SOCIETY_CONFIG, INSECT_THREAT_LEVELS, GEO_SCALE } from './constants.js';

export class HumanSocietyManager {
  constructor(scene, worldManager, juiceManager = null, soundManager = null) {
    this.scene = scene;
    this.worldManager = worldManager;
    this.juiceManager = juiceManager;
    this.soundManager = soundManager;
    // 駆除隊員の新規出動をメイン側（カットイン演出）へ知らせるコールバック
    this.onExterminatorDispatch = null;
    this._lastPreyManager = null;

    // 社会反応・指名度コア状態
    this.wantedScore = 0; // 0〜100
    this.wantedLevel = 1; // 1〜5
    this.prevWantedLevel = 1;
    this.responsePhase = 'calm'; // 'calm' | 'witness_calling' | 'active' | 'searching' | 'evading'

    // 目撃者通報キュー・進行中目撃者リスト
    this.activeWitnessCalls = []; // { entity, progress, duration, reasonType, crimeLabel, markerSlot }
    this.pendingReports = [];     // { delayRemaining, delta, reason, reporterName, x, z, crimeType }
    this.witnessCooldowns = new WeakMap();

    // 最終目撃位置＆視線追跡状態
    this.lastKnownPlayerPos = new THREE.Vector3();
    this.hasLastKnownPos = false;
    this.timeSinceLastVisual = 99;
    this.visualLockCount = 0;
    this.decayReasonTickTimer = 0;
    this.spotterGainCooldown = 0;
    this.heliGainCooldown = 0;

    // 指名度の増減理由ログ（画面HUDでリアルタイム読解可能）
    this.reasonHistory = []; // { delta, reason, type: 'up'|'down'|'info', time }
    this.lastReasonText = '平穏：目撃なしの行動は通報されません';

    // ニュース速報状態
    this.newsActive = false;
    this.newsHeadline = '';
    this.newsSubline = '';
    this.newsPriority = 'normal'; // 'normal' | 'alert' | 'breaking'
    this.newsHoldTimer = 0;
    this.newsHistory = [];

    // 駆除チーム連携・罠・道路封鎖のタイマーと統計
    this.baitDeployTimer = 5.0;
    this.roadblockDeployTimer = 6.5;
    this.squadCalloutTimer = 0;
    this.squadSharedNetCooldown = 0;
    this.activeBaitTraps = [];
    this.activeRoadblocks = [];
    this.captureProgress = 0; // 0〜100（連携包囲・捕獲ネット・粘着罠による拘束圧。100で捕獲！）
    this.lastCaptorEntity = null;

    // 報道ヘリ状態
    this.heliActive = false;
    this.heliTracking = false;
    this.heliOrbitAngle = 0;
    this.heliPos = new THREE.Vector3(0, HUMAN_SOCIETY_CONFIG.helicopter.altitude, 0);
    this.heliBeamTarget = new THREE.Vector3(0, 0, 0);

    // 対抗手段・定量検証用カウンタ
    this.stats = {
      witnessCallsStarted: 0,
      witnessCallsCompleted: 0,
      witnessCallsInterrupted: 0,
      unwitnessedCrimesIgnored: 0,
      reportsDispatched: 0,
      trapsDeployed: 0,
      trapsTriggered: 0,
      trapsEvadedByFlightOrUnderground: 0,
      roadblocksDeployed: 0,
      roadblocksBypassedByFlight: 0,
      roadblocksBypassedByUnderground: 0,
      roadblocksSmashed: 0,
      encirclementBreaks: 0,
      stealthEvades: 0,
      undergroundEvades: 0,
      flightEvades: 0,
      heliLocks: 0,
      heliLostLocks: 0,
      newsBroadcasts: 0
    };

    // 固定3Dビジュアルプール（動的ライト0・DrawCall最小化）
    this.rootGroup = new THREE.Group();
    this.rootGroup.name = 'human_society_reaction_group';
    this.scene.add(this.rootGroup);

    this._initWitnessMarkerPool();
    this._initBaitTrapPool();
    this._initRoadblockPool();
    this._initMediaHelicopter();
  }

  _initWitnessMarkerPool() {
    this.witnessMarkerPool = [];
    const ringGeo = new THREE.RingGeometry(0.45, 0.72, 18);
    ringGeo.rotateX(-Math.PI * 0.5);
    const phoneGeo = new THREE.BoxGeometry(0.18, 0.32, 0.06);
    const beaconGeo = new THREE.ConeGeometry(0.28, 0.65, 6);

    for (let i = 0; i < 6; i++) {
      const grp = new THREE.Group();
      grp.visible = false;

      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = 0.05;
      grp.add(ring);

      const beaconMat = new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.92
      });
      const beacon = new THREE.Mesh(beaconGeo, beaconMat);
      beacon.rotation.x = Math.PI;
      beacon.position.y = 1.0;
      grp.add(beacon);

      const phoneMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
      const phone = new THREE.Mesh(phoneGeo, phoneMat);
      phone.position.set(0.32, -0.35, 0.25);
      grp.add(phone);

      this.rootGroup.add(grp);
      this.witnessMarkerPool.push({
        inUse: false,
        group: grp,
        ring,
        ringMat,
        beacon,
        beaconMat,
        phone
      });
    }
  }

  _initBaitTrapPool() {
    this.baitPool = [];
    const baseGeo = new THREE.CylinderGeometry(1.15, 1.35, 0.16, 14);
    const ringGeo = new THREE.RingGeometry(2.3, 2.7, 20);
    ringGeo.rotateX(-Math.PI * 0.5);
    const auraGeo = new THREE.RingGeometry(7.8, 8.4, 24);
    auraGeo.rotateX(-Math.PI * 0.5);
    const coreGeo = new THREE.OctahedronGeometry(0.42, 0);

    for (let i = 0; i < HUMAN_SOCIETY_CONFIG.baitTrap.maxActive; i++) {
      const grp = new THREE.Group();
      grp.visible = false;

      const baseMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.55,
        metalness: 0.4
      });
      const base = new THREE.Mesh(baseGeo, baseMat);
      base.position.y = 0.08;
      grp.add(base);

      const coreMat = new THREE.MeshStandardMaterial({
        color: 0xd946ef,
        emissive: 0xa21caf,
        emissiveIntensity: 0.85,
        roughness: 0.25
      });
      const core = new THREE.Mesh(coreGeo, coreMat);
      core.position.y = 0.46;
      grp.add(core);

      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xe879f9,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.72
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = 0.06;
      grp.add(ring);

      const auraMat = new THREE.MeshBasicMaterial({
        color: 0xc026d3,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.22
      });
      const aura = new THREE.Mesh(auraGeo, auraMat);
      aura.position.y = 0.04;
      grp.add(aura);

      this.rootGroup.add(grp);
      this.baitPool.push({
        active: false,
        id: `bait_${i + 1}`,
        mesh: grp,
        core,
        ring,
        aura,
        position: grp.position,
        remainingTime: 0,
        triggerCooldown: 0,
        evadedCounted: false
      });
    }
  }

  _initRoadblockPool() {
    this.roadblockPool = [];
    const barGeo = new THREE.BoxGeometry(HUMAN_SOCIETY_CONFIG.roadblock.width, 1.35, 0.75);
    const stripeGeo = new THREE.BoxGeometry(HUMAN_SOCIETY_CONFIG.roadblock.width + 0.08, 0.34, 0.8);
    const coneGeo = new THREE.ConeGeometry(0.36, 0.9, 8);
    const beaconGeo = new THREE.SphereGeometry(0.24, 10, 8);

    const barMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.65 });
    const coneMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.5 });

    for (let i = 0; i < HUMAN_SOCIETY_CONFIG.roadblock.maxActive; i++) {
      const grp = new THREE.Group();
      grp.visible = false;

      const bar = new THREE.Mesh(barGeo, barMat);
      bar.position.y = 0.72;
      grp.add(bar);

      const stripe = new THREE.Mesh(stripeGeo, stripeMat);
      stripe.position.y = 0.85;
      grp.add(stripe);

      for (const sx of [-4.1, 0, 4.1]) {
        const cone = new THREE.Mesh(coneGeo, coneMat);
        cone.position.set(sx, 0.45, 0.95);
        grp.add(cone);
      }

      const beaconMatL = new THREE.MeshBasicMaterial({ color: 0xef4444 });
      const beaconMatR = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
      const beaconL = new THREE.Mesh(beaconGeo, beaconMatL);
      beaconL.position.set(-3.4, 1.56, 0);
      grp.add(beaconL);
      const beaconR = new THREE.Mesh(beaconGeo, beaconMatR);
      beaconR.position.set(3.4, 1.56, 0);
      grp.add(beaconR);

      this.rootGroup.add(grp);
      this.roadblockPool.push({
        active: false,
        id: `roadblock_${i + 1}`,
        mesh: grp,
        beaconMatL,
        beaconMatR,
        position: grp.position,
        yaw: 0,
        normalX: 0,
        normalZ: 1,
        rightX: 1,
        rightZ: 0,
        halfWidth: HUMAN_SOCIETY_CONFIG.roadblock.width * 0.5,
        halfThick: HUMAN_SOCIETY_CONFIG.roadblock.thickness * 0.5,
        remainingTime: 0,
        bypassedFlyCounted: false,
        bypassedUgCounted: false
      });
    }
  }

  _initMediaHelicopter() {
    const heli = new THREE.Group();
    heli.name = 'media_news_helicopter';
    heli.visible = false;

    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.3 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.2 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.15, metalness: 0.8 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });

    const fuselage = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.8, 5.2), bodyMat);
    heli.add(fuselage);

    const newsBand = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.55, 3.6), stripeMat);
    newsBand.position.set(0, -0.1, -0.2);
    heli.add(newsBand);

    const cockpit = new THREE.Mesh(new THREE.BoxGeometry(2.05, 1.1, 1.9), glassMat);
    cockpit.position.set(0, 0.25, 2.25);
    heli.add(cockpit);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.55, 5.0), bodyMat);
    tail.position.set(0, 0.25, -4.6);
    heli.add(tail);

    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.6, 1.0), stripeMat);
    fin.position.set(0, 0.8, -6.9);
    heli.add(fin);

    // メインローター
    const mainRotor = new THREE.Group();
    mainRotor.position.set(0, 1.25, 0);
    const blade1 = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.08, 0.42), darkMat);
    const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 10.5), darkMat);
    mainRotor.add(blade1, blade2);
    heli.add(mainRotor);

    // テールローター
    const tailRotor = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.8, 0.22), darkMat);
    tailRotor.position.set(0.32, 0.75, -6.9);
    heli.add(tailRotor);

    // 点滅ストロボ（エミッシブ・動的ライトなし）
    const strobeMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const strobe = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), strobeMat);
    strobe.position.set(0, -1.05, 1.4);
    heli.add(strobe);

    this.rootGroup.add(heli);

    // サーチライト光錐＆地面スポットディスク（動的ライト追加なしのゼロ・リコンパイル演出）
    const beamH = HUMAN_SOCIETY_CONFIG.helicopter.altitude;
    const beamGeo = new THREE.ConeGeometry(HUMAN_SOCIETY_CONFIG.helicopter.spotlightRadius * 0.72, beamH, 18, 1, true);
    beamGeo.translate(0, -beamH * 0.5, 0);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const beamMesh = new THREE.Mesh(beamGeo, beamMat);
    beamMesh.visible = false;
    this.rootGroup.add(beamMesh);

    const spotGeo = new THREE.RingGeometry(1.5, HUMAN_SOCIETY_CONFIG.helicopter.spotlightRadius * 0.85, 24);
    spotGeo.rotateX(-Math.PI * 0.5);
    const spotMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.42,
      depthWrite: false
    });
    const spotDisc = new THREE.Mesh(spotGeo, spotMat);
    spotDisc.visible = false;
    this.rootGroup.add(spotDisc);

    this.heliGroup = heli;
    this.heliMainRotor = mainRotor;
    this.heliTailRotor = tailRotor;
    this.heliStrobeMat = strobeMat;
    this.heliBeamMesh = beamMesh;
    this.heliBeamMat = beamMat;
    this.heliSpotDisc = spotDisc;
    this.heliSpotMat = spotMat;
  }

  /**
   * 現在の通報スコア (0..100) から警報レベル (1..5) を算出
   */
  computeLevelFromScore(score) {
    const th = HUMAN_SOCIETY_CONFIG.levelThresholds;
    let lvl = 1;
    for (let i = th.length - 1; i >= 0; i--) {
      if (score >= th[i]) {
        lvl = i + 1;
        break;
      }
    }
    return lvl;
  }

  getThreatLevelInfo(playerStage = 1) {
    const effectiveLevel = this.wantedLevel;
    const cfg = INSECT_THREAT_LEVELS[Math.max(0, Math.min(INSECT_THREAT_LEVELS.length - 1, effectiveLevel - 1))];
    return {
      ...cfg,
      wantedScore: Math.round(this.wantedScore),
      wantedLevel: effectiveLevel,
      playerStage
    };
  }

  /**
   * 指名度の増減と画面で読める理由ログを記録
   */
  adjustWanted(delta, reason, onEventText = null, options = {}) {
    if (!Number.isFinite(delta) || Math.abs(delta) < 0.05) return;
    const prevScore = this.wantedScore;
    this.wantedScore = THREE.MathUtils.clamp(this.wantedScore + delta, 0, HUMAN_SOCIETY_CONFIG.wantedMax);
    const actualDelta = Math.round(this.wantedScore - prevScore);
    const newLevel = this.computeLevelFromScore(this.wantedScore);
    const levelChanged = newLevel !== this.wantedLevel;
    this.prevWantedLevel = this.wantedLevel;
    this.wantedLevel = newLevel;

    const sign = delta > 0 ? '+' : '';
    const displayDelta = actualDelta !== 0 ? actualDelta : Math.round(delta);
    const entry = {
      delta: displayDelta,
      reason,
      type: delta > 0 ? 'up' : 'down',
      levelAfter: newLevel,
      scoreAfter: Math.round(this.wantedScore),
      time: performance.now()
    };
    this.reasonHistory.unshift(entry);
    if (this.reasonHistory.length > 8) this.reasonHistory.pop();
    this.lastReasonText = `${sign}${displayDelta} ${reason}`;

    if (levelChanged) {
      this._onWantedLevelChanged(this.prevWantedLevel, newLevel, reason, onEventText, options.zoneName || '都心エリア');
    }
  }

  _onWantedLevelChanged(oldLvl, newLvl, reason, onEventText, zoneName) {
    const lvlInfo = INSECT_THREAT_LEVELS[newLvl - 1] || INSECT_THREAT_LEVELS[0];
    if (newLvl > oldLvl) {
      if (newLvl === 2) {
        this.pushNews(
          `【速報】${zoneName}で巨大昆虫の目撃通報！`,
          `市民からの通報が相次ぐ（理由: ${reason}）`,
          'alert'
        );
        this.soundManager?.playNewsFlash();
      } else if (newLvl === 3) {
        this.pushNews(
          `【緊急速報】害虫駆除特殊班が出動！${zoneName}へ急行`,
          `フェロモン餌・粘着化学罠を展開開始 — 飛行・地下・忍び歩きで回避せよ！`,
          'alert'
        );
        this.soundManager?.playPoliceSiren();
        this.soundManager?.playNewsFlash();
      } else if (newLvl === 4) {
        this.pushNews(
          `【テレビ特番】駆除チーム連携包囲＆道路封鎖を実施！報道ヘリ現場上空へ`,
          `主要道路にバリケード展開中 — 飛行跳躍・地下網・擬態潜伏で突破可能！`,
          'breaking'
        );
        this.soundManager?.playPoliceSiren();
        this.soundManager?.playNewsFlash();
      } else if (newLvl >= 5) {
        this.pushNews(
          `【都市戒厳令】報道ヘリ完全生中継！駆除特殊班が総力包囲網`,
          `上空サーチライト照射中 — 樹冠・地下へ潜伏して追跡網を断ち切れ！`,
          'breaking'
        );
        this.soundManager?.playPoliceSiren();
        this.soundManager?.playNewsFlash();
      }
      onEventText?.(`🚨【社会反応 Lv.${newLvl} ${lvlInfo.name}】${reason}（通報度 ${Math.round(this.wantedScore)}/100）`);
    } else if (newLvl < oldLvl) {
      if (newLvl === 1) {
        this.pushNews(
          `【続報】巨大昆虫の目撃途絶 — 駆除班は捜索態勢を解除`,
          `完全離脱に成功（理由: ${reason}）`,
          'normal',
          7.0
        );
        onEventText?.(`🌿【追跡完全離脱！】通報度が沈静化しました（${reason}）`);
      } else {
        onEventText?.(`📉【警戒緩和 Lv.${newLvl}】${reason}（通報度 ${Math.round(this.wantedScore)}/100）`);
      }
    }
  }

  pushNews(headline, subline = '', priority = 'alert', holdSec = 11.0) {
    this.newsActive = true;
    this.newsHeadline = headline;
    this.newsSubline = subline;
    this.newsPriority = priority;
    this.newsHoldTimer = holdSec;
    this.stats.newsBroadcasts++;
    this.newsHistory.unshift({ headline, subline, priority, time: performance.now() });
    if (this.newsHistory.length > 10) this.newsHistory.pop();
  }

  /**
   * 犯罪・捕食・破壊などのイベント時に、周囲の「視界が通る活動中の人間」を目撃者として判定する
   * ★現行原則厳守：目撃者が1人もいなければ絶対に通報されない！
   */
  reportIncident({ type = 'predation', pos, player, preyManager, label = '異常行動', onEventText = null }) {
    if (!player || !preyManager) return { witnessed: false, witnessCount: 0 };

    // 地下空間での行動は地上の人間から絶対に目撃されない
    if (player.isUnderground || (pos && pos.y - (player.floorY || 0) < -1.1)) {
      this.stats.unwitnessedCrimesIgnored++;
      return { witnessed: false, witnessCount: 0, reason: 'underground' };
    }

    // 開始直後の安全圏・猶予中は通報を発生させない
    if (type !== 'destruction' && preyManager.isPlayerProtectedBySafeStart?.(player)) {
      this.stats.unwitnessedCrimesIgnored++;
      return { witnessed: false, witnessCount: 0, reason: 'safe_start' };
    }

    const stealth = player.getStealthState
      ? player.getStealthState(this.worldManager)
      : { isStealthed: false, isExposed: true };

    const sightMax =
      type === 'destruction'
        ? HUMAN_SOCIETY_CONFIG.witnessSightRange * 1.45
        : HUMAN_SOCIETY_CONFIG.witnessSightRange;

    const nowSec = performance.now() * 0.001;
    let startedCount = 0;

    for (const ent of preyManager.entities) {
      if (!ent.alive || ent.subType !== 'human' || ent.isUnderground || ent.isSleeping) continue;
      if (ent.huntState === 'dead' || ent.stunnedTimer > 0 || ent.trappedTimer > 0 || ent.inCombatWithPlayer) continue;

      const dist = Math.hypot(ent.position.x - pos.x, ent.position.z - pos.z);
      if (dist > sightMax) continue;

      // 視線遮蔽（ビル・樹木）チェック
      const los = this.worldManager?.checkLineOfSightOcclusion
        ? this.worldManager.checkLineOfSightOcclusion(ent.position.x, ent.position.z, pos.x, pos.z, ent.position.y, pos.y || 0)
        : { occluded: false };
      if (los.occluded) continue;

      // 破壊以外の通常捕食・行動では、森林・樹冠下・隠蔽中なら目撃されない（現行原則厳守）
      if (type !== 'destruction' && stealth.isStealthed) {
        const det = preyManager.evaluateDetection(ent, player, stealth);
        if (!det.canDetect) continue;
      }

      // 既にこの人間が通報中なら重複開始しない
      if (this.activeWitnessCalls.some((w) => w.entity === ent)) {
        startedCount++;
        continue;
      }

      const lastCd = this.witnessCooldowns.get(ent);
      if (lastCd !== undefined && nowSec - lastCd < HUMAN_SOCIETY_CONFIG.witnessCooldownSec) continue;

      if (this._startWitnessCall(ent, type, label, onEventText, pos)) {
        this.witnessCooldowns.set(ent, nowSec);
        startedCount++;
        if (startedCount >= 2) break; // 同時通報は最大2名まで
      }
    }

    if (startedCount === 0) {
      this.stats.unwitnessedCrimesIgnored++;
      return { witnessed: false, witnessCount: 0, reason: 'no_witness' };
    }
    return { witnessed: true, witnessCount: startedCount };
  }

  _startWitnessCall(ent, crimeType, crimeLabel, onEventText = null, sightingPos = null) {
    const slot = this.witnessMarkerPool.find((m) => !m.inUse);
    if (!slot) return false;

    slot.inUse = true;
    slot.group.visible = true;
    slot.ringMat.color.setHex(0xfacc15);
    slot.beaconMat.color.setHex(0xf59e0b);

    const callObj = {
      entity: ent,
      progress: 0,
      duration: HUMAN_SOCIETY_CONFIG.witnessCallDuration,
      crimeType,
      crimeLabel,
      markerSlot: slot,
      sightingX: sightingPos?.x ?? ent.position.x,
      sightingZ: sightingPos?.z ?? ent.position.z
    };
    ent.isWitnessCalling = true;
    ent.witnessCallProgress = 0;
    this.activeWitnessCalls.push(callObj);
    this.stats.witnessCallsStarted++;

    this.soundManager?.playWitnessCall();
    onEventText?.(
      `📞【目撃者が通報開始！】「${ent.displayName}」がスマホで通報中！（${callObj.duration.toFixed(1)}秒以内に阻止または隠蔽離脱せよ！）`
    );
    return true;
  }

  _releaseWitnessCall(idx, interrupted = false, onEventText = null) {
    const call = this.activeWitnessCalls[idx];
    if (!call) return;
    if (call.entity) {
      call.entity.isWitnessCalling = false;
      call.entity.witnessCallProgress = 0;
    }
    if (call.markerSlot) {
      call.markerSlot.inUse = false;
      call.markerSlot.group.visible = false;
    }
    this.activeWitnessCalls.splice(idx, 1);

    if (interrupted) {
      this.stats.witnessCallsInterrupted++;
      onEventText?.(`✋【通報阻止！】「${call.entity?.displayName || '目撃者'}」のスマホ通報を中断させた！`);
    }
  }

  /**
   * 毎フレーム更新（目撃通報→遅延ディスパッチ→駆除チーム連携→罠/道路封鎖→報道ヘリ→離脱減衰）
   */
  update(dt, player, preyManager, onEventText = null) {
    if (!player || !preyManager) return;
    this._lastPreyManager = preyManager;
    // 開始安全圏・復活猶予中は駆除班の出動・視認・捕獲圧を止める（天敵側と同じ判定）
    const safeStartProtected = Boolean(preyManager.isPlayerProtectedBySafeStart?.(player));

    const pPos = player.position;
    const pStage = player.stageObj.stage;
    const stealth = player.getStealthState
      ? player.getStealthState(this.worldManager)
      : { isStealthed: false, isExposed: true, stealthFactor: 0 };
    const zoneObj = this.worldManager?.getCurrentZone ? this.worldManager.getCurrentZone(pPos) : null;
    const zoneName = zoneObj?.name || '都心エリア';
    const nowSec = performance.now() * 0.001;

    if (this.spotterGainCooldown > 0) this.spotterGainCooldown = Math.max(0, this.spotterGainCooldown - dt);
    if (this.heliGainCooldown > 0) this.heliGainCooldown = Math.max(0, this.heliGainCooldown - dt);
    if (this.squadCalloutTimer > 0) this.squadCalloutTimer = Math.max(0, this.squadCalloutTimer - dt);
    if (this.squadSharedNetCooldown > 0) this.squadSharedNetCooldown = Math.max(0, this.squadSharedNetCooldown - dt);

    // ------------------------------------------------------------------
    // 1. 目撃者検出（Stage 3+ の露出大型虫・放置死骸の発見）
    //    ※Stage 1〜2 の微小昆虫は街を歩いただけでは通報されない（序盤の鬼ごっこ感を保つ）
    // ------------------------------------------------------------------
    if (!player.isUnderground && !preyManager.isPlayerProtectedBySafeStart?.(player)) {
      for (const ent of preyManager.entities) {
        if (!ent.alive || ent.subType !== 'human' || ent.isUnderground || ent.isSleeping) continue;
        if (ent.huntState === 'dead' || ent.stunnedTimer > 0 || ent.trappedTimer > 0 || ent.inCombatWithPlayer) continue;
        if (ent.isWitnessCalling) continue;

        const dist = Math.hypot(ent.position.x - pPos.x, ent.position.z - pPos.z);
        if (dist > HUMAN_SOCIETY_CONFIG.witnessSightRange) continue;

        const lastCd = this.witnessCooldowns.get(ent);
        if (lastCd !== undefined && nowSec - lastCd < HUMAN_SOCIETY_CONFIG.witnessCooldownSec) continue;

        // (a) Stage 3 以上の大型虫が露出状態で人間に視認された場合
        if (pStage >= 3 && !stealth.isStealthed) {
          const det = preyManager.evaluateDetection(ent, player, stealth);
          if (det.canDetect && det.detectedByVision && !det.isOccluded) {
            if (this.activeWitnessCalls.length < 2 && this._startWitnessCall(ent, 'sighting', '巨大昆虫の街頭目撃', onEventText, pPos)) {
              this.witnessCooldowns.set(ent, nowSec);
              continue;
            }
          }
        }

        // (b) 人間が路上の死骸痕跡（worldRemains）を発見した場合
        if (preyManager.worldRemains && preyManager.worldRemains.length > 0 && this.activeWitnessCalls.length < 2) {
          for (const rem of preyManager.worldRemains) {
            if (rem.isUnderground) continue;
            const rDist = Math.hypot(ent.position.x - rem.x, ent.position.z - rem.z);
            if (rDist < 15.0) {
              if (this._startWitnessCall(ent, 'remains', `死骸発見(${rem.label})`, onEventText, rem)) {
                this.witnessCooldowns.set(ent, nowSec);
                break;
              }
            }
          }
        }
      }
    }

    // ------------------------------------------------------------------
    // 2. 通報中目撃者の電話モーション更新 & 完了→遅延ディスパッチキュー投入
    // ------------------------------------------------------------------
    for (let i = this.activeWitnessCalls.length - 1; i >= 0; i--) {
      const call = this.activeWitnessCalls[i];
      const ent = call.entity;
      const isIncapacitated =
        !ent ||
        !ent.alive ||
        ent.huntState === 'dead' ||
        ent.stunnedTimer > 0 ||
        ent.trappedTimer > 0 ||
        ent.inCombatWithPlayer;

      if (isIncapacitated) {
        this._releaseWitnessCall(i, true, onEventText);
        continue;
      }

      // 電話をかける3D視覚演出（頭上プログレスリング＆スマホ点滅）
      call.progress += dt;
      const ratio = Math.min(1, call.progress / call.duration);
      ent.witnessCallProgress = ratio;

      // 目撃者はプレイヤー方向を気にしつつ電話する（地下・隠蔽中は最終目撃位置のみ保持）
      if (!player.isUnderground && !stealth.isStealthed) {
        call.sightingX = pPos.x;
        call.sightingZ = pPos.z;
      }
      const toPlayerYaw = Math.atan2(call.sightingX - ent.position.x, call.sightingZ - ent.position.z);
      ent.yaw = THREE.MathUtils.lerp(ent.yaw, toPlayerYaw, Math.min(1, 5 * dt));

      const slot = call.markerSlot;
      if (slot) {
        const headY = ent.position.y + ent.worldScale * 2.1;
        slot.group.position.set(ent.position.x, headY, ent.position.z);
        slot.group.rotation.y = ent.yaw;
        const pulse = 1.0 + Math.sin(nowSec * 16) * 0.14;
        slot.ring.scale.setScalar((0.75 + ratio * 0.85) * pulse);
        slot.beacon.position.y = 0.85 + Math.sin(nowSec * 12) * 0.15;
        if (ratio > 0.65) {
          slot.ringMat.color.setHex(0xef4444);
          slot.beaconMat.color.setHex(0xef4444);
        }
      }

      if (call.progress >= call.duration) {
        // 通話完了 → 遅延ディスパッチ（遅れて通報度が上がる！）
        const gainMap = {
          sighting: HUMAN_SOCIETY_CONFIG.gains.witnessSighting,
          predation: HUMAN_SOCIETY_CONFIG.gains.witnessPredation,
          destruction: HUMAN_SOCIETY_CONFIG.gains.witnessDestruction,
          remains: HUMAN_SOCIETY_CONFIG.gains.remainsDiscovered
        };
        const delta = gainMap[call.crimeType] || HUMAN_SOCIETY_CONFIG.gains.witnessSighting;
        this.pendingReports.push({
          delayRemaining: HUMAN_SOCIETY_CONFIG.reportDispatchDelay,
          delta,
          reason: `目撃通報（${ent.displayName}・${call.crimeLabel}）`,
          reporterName: ent.displayName,
          x: call.sightingX,
          z: call.sightingZ,
          crimeType: call.crimeType,
          zoneName
        });
        this.stats.witnessCallsCompleted++;
        onEventText?.(
          `📡【通報発信完了！】「${ent.displayName}」の通報が駆除指令センターへ送信中…（まもなく通報度上昇！）`
        );
        this._releaseWitnessCall(i, false, null);
      }
    }

    // ------------------------------------------------------------------
    // 3. 遅延ディスパッチキューの消化（電話完了から遅れて通報度が上がる）
    // ------------------------------------------------------------------
    for (let i = this.pendingReports.length - 1; i >= 0; i--) {
      const rep = this.pendingReports[i];
      rep.delayRemaining -= dt;
      if (rep.delayRemaining <= 0) {
        this.pendingReports.splice(i, 1);
        this.stats.reportsDispatched++;
        if (!player.isUnderground && !stealth.isStealthed) {
          this.lastKnownPlayerPos.set(rep.x, 0, rep.z);
          this.hasLastKnownPos = true;
          this.timeSinceLastVisual = 0;
        } else if (!this.hasLastKnownPos) {
          this.lastKnownPlayerPos.set(rep.x, 0, rep.z);
          this.hasLastKnownPos = true;
        }
        this.adjustWanted(rep.delta, rep.reason, onEventText, { zoneName: rep.zoneName });
      }
    }

    // ------------------------------------------------------------------
    // 4. 駆除チームの展開管理（Lv.3+ または既存互換の Stage 6+）
    // ------------------------------------------------------------------
    const activeExterminators = preyManager.entities.filter((e) => e.alive && e.subType === 'exterminator');
    const desiredSquadCount =
      this.wantedLevel >= 5
        ? HUMAN_SOCIETY_CONFIG.squad.maxExterminatorsLv5
        : this.wantedLevel >= 4
        ? HUMAN_SOCIETY_CONFIG.squad.maxExterminatorsLv4
        : this.wantedLevel >= 3
        ? HUMAN_SOCIETY_CONFIG.squad.maxExterminatorsLv3
        : 0;

    if (!safeStartProtected && desiredSquadCount > 0 && activeExterminators.length < desiredSquadCount) {
      preyManager.exterminatorSpawnTimer -= dt;
      if (preyManager.exterminatorSpawnTimer <= 0) {
        preyManager.exterminatorSpawnTimer = this.wantedLevel >= 4 ? 5.5 : 8.0;
        const slotIdx = activeExterminators.length;
        const roles = ['point_chaser', 'flanker_left', 'flanker_right', 'interceptor'];
        const role = roles[slotIdx % roles.length];
        const baseYaw = Math.atan2(player.velocity.x || Math.sin(player.yaw), player.velocity.z || Math.cos(player.yaw));
        const angleOffsets = [0, Math.PI * 0.48, -Math.PI * 0.48, Math.PI];
        const spawnAngle = baseYaw + angleOffsets[slotIdx % angleOffsets.length];
        const spawnDist = 30 + Math.random() * 10;
        let exX = pPos.x + Math.sin(spawnAngle) * spawnDist;
        let exZ = pPos.z + Math.cos(spawnAngle) * spawnDist;

        const spawned = preyManager.spawnEntity({
          category: 'humans',
          subType: 'exterminator',
          displayName:
            role === 'interceptor'
              ? '駆除班・退路遮断担当'
              : role === 'flanker_left' || role === 'flanker_right'
              ? '駆除班・側面包囲担当'
              : '防護服の害虫駆除隊員',
          requiredStage: 4,
          bodyLength: 1.76,
          gpValue: 950,
          x: exX,
          z: exZ,
          activeSchedule: 'all',
          isAggressivePredator: true,
          squadRole: role
        });
        activeExterminators.push(spawned);
        this.onExterminatorDispatch?.(spawned);
        if (!preyManager.hasAlertedExterminators) {
          preyManager.hasAlertedExterminators = true;
          onEventText?.('🚨【駆除チーム展開】連携包囲班が現場へ急行！飛行・潜伏・地下移動で包囲網を抜けろ！');
        }
      }
    }

    // 駆除隊員の視認状態を集計＆ロール再割当て
    let squadVisualCount = 0;
    const roleOrder = ['point_chaser', 'flanker_left', 'flanker_right', 'interceptor'];
    activeExterminators.forEach((ex, idx) => {
      if (!ex.squadRole) ex.squadRole = roleOrder[idx % roleOrder.length];
      if (safeStartProtected) {
        // 猶予中は視認集計・最終目撃位置の更新をしない
        ex._societyCanSeePlayer = false;
        return;
      }
      const det = preyManager.evaluateDetection(ex, player, stealth);
      ex._societyCanSeePlayer = det.canDetect && !player.isUnderground;
      if (ex._societyCanSeePlayer) {
        squadVisualCount++;
        this.lastKnownPlayerPos.set(pPos.x, pPos.y, pPos.z);
        this.hasLastKnownPos = true;
      }
    });

    // ------------------------------------------------------------------
    // 5. 高レベル対策①：フェロモン誘引餌＆粘着化学罠（Lv.3+）
    // ------------------------------------------------------------------
    this._updateBaitTraps(dt, player, activeExterminators, onEventText, safeStartProtected);

    // ------------------------------------------------------------------
    // 6. 高レベル対策②：道路封鎖バリケード（Lv.4+、舗装道路のみ・森林0厳守）
    // ------------------------------------------------------------------
    this._updateRoadblocks(dt, player, onEventText);

    // ------------------------------------------------------------------
    // 7. 高レベル演出＆追尾：3D報道ヘリ（Lv.4+）
    // ------------------------------------------------------------------
    this._updateMediaHelicopter(dt, player, stealth, onEventText, safeStartProtected);

    // ------------------------------------------------------------------
    // 7.5 連携包囲の捕獲拘束圧（captureProgress: 0..100）更新
    //    地上露出で包囲・粘着減速されると急上昇、飛行・地下・潜伏・離脱で即座に解除！
    // ------------------------------------------------------------------
    const playerAirborneNow = Boolean((player.isFlying && player.isFlying()) || player.isPouncing || pPos.y - (player.floorY || 0) > 2.2);
    const isImmuneToCapture = Boolean(
      safeStartProtected || player.isUnderground || playerAirborneNow || stealth.isStealthed
    );
    if (!isImmuneToCapture && activeExterminators.length > 0 && this.wantedLevel >= 3) {
      const sqCfg = HUMAN_SOCIETY_CONFIG.squad;
      let unitsInRange = 0;
      let closestEx = null;
      let closestDist = 999;
      for (const ex of activeExterminators) {
        if (!ex.alive || ex.stunnedTimer > 0 || ex.trappedTimer > 0) continue;
        const d = Math.hypot(pPos.x - ex.position.x, pPos.z - ex.position.z);
        if (d <= sqCfg.containmentRadius) {
          unitsInRange++;
          if (d < closestDist) {
            closestDist = d;
            closestEx = ex;
          }
        }
      }
      if (unitsInRange > 0) {
        let gainPerSec = unitsInRange * sqCfg.captureRatePerUnit;
        if (unitsInRange >= 2) gainPerSec *= 1.2; // 連携包囲ボーナス（2名以上で挟み撃ち）
        gainPerSec = Math.min(sqCfg.maxCaptureRatePerSec || 25, gainPerSec);
        if (player.trapSlowTimer > 0) gainPerSec += sqCfg.captureTrapBonusPerSec;
        this.captureProgress = Math.min(100, this.captureProgress + gainPerSec * dt);
        this.lastCaptorEntity = closestEx;
      } else {
        this.captureProgress = Math.max(0, this.captureProgress - sqCfg.captureDecayPerSec * 0.55 * dt);
      }
    } else {
      this.captureProgress = Math.max(0, this.captureProgress - HUMAN_SOCIETY_CONFIG.squad.captureDecayPerSec * dt);
    }

    // ------------------------------------------------------------------
    // 8. 視認継続 vs 対抗離脱（地下・潜伏/擬態・飛行）による指名度の増減理由更新
    // ------------------------------------------------------------------
    this.visualLockCount =
      squadVisualCount + (!safeStartProtected && this.heliTracking ? 1 : 0);
    if (this.visualLockCount > 0) {
      this.timeSinceLastVisual = 0;
      this.responsePhase = 'active';
      if (squadVisualCount > 0 && this.spotterGainCooldown <= 0 && this.wantedLevel >= 2 && this.wantedScore < 98) {
        this.spotterGainCooldown = 7.5;
        this.adjustWanted(
          HUMAN_SOCIETY_CONFIG.gains.exterminatorSpotted,
          `駆除チーム連携視認（${squadVisualCount}名が包囲追尾中）`,
          onEventText,
          { zoneName }
        );
      }
    } else {
      this.timeSinceLastVisual += dt;
      if (this.activeWitnessCalls.length > 0 && !player.isUnderground && !stealth.isStealthed) {
        this.responsePhase = 'witness_calling';
      } else if (this.wantedScore > 0 && !this.emergencyLock) { // V9 追記9: 緊急事態中は下がらない
        this.responsePhase =
          this.timeSinceLastVisual < HUMAN_SOCIETY_CONFIG.decays.lostSightGraceSec ? 'searching' : 'evading';

        if (this.timeSinceLastVisual >= HUMAN_SOCIETY_CONFIG.decays.lostSightGraceSec) {
          let decayRate = HUMAN_SOCIETY_CONFIG.decays.baseOutOfSightPerSec;
          let decayReason = '視線外へ逃走・捜索打切り';

          if (player.isUnderground) {
            decayRate += HUMAN_SOCIETY_CONFIG.decays.undergroundBonusPerSec;
            decayReason = '地下移動で追跡網を完全離脱';
          } else if (stealth.isStealthed) {
            decayRate += HUMAN_SOCIETY_CONFIG.decays.stealthMimicBonusPerSec;
            decayReason = `潜伏・擬態（${stealth.reason}）で発見不能`;
          } else if (player.isFlying && player.isFlying()) {
            decayRate += HUMAN_SOCIETY_CONFIG.decays.flightEscapeBonusPerSec;
            decayReason = '飛行で地上包囲網から離脱';
          }

          this.wantedScore = Math.max(0, this.wantedScore - decayRate * dt);
          const nextLvl = this.computeLevelFromScore(this.wantedScore);

          this.decayReasonTickTimer += dt;
          if (this.decayReasonTickTimer >= 2.2 || nextLvl !== this.wantedLevel) {
            this.decayReasonTickTimer = 0;
            const dropAmt = Math.max(2, Math.round(decayRate * 2.2));
            if (player.isUnderground) this.stats.undergroundEvades++;
            else if (stealth.isStealthed) this.stats.stealthEvades++;
            else if (player.isFlying && player.isFlying()) this.stats.flightEvades++;

            if (nextLvl !== this.wantedLevel) {
              const prevL = this.wantedLevel;
              this.prevWantedLevel = prevL;
              this.wantedLevel = nextLvl;
              this._onWantedLevelChanged(prevL, nextLvl, decayReason, onEventText, zoneName);
            }
            this.reasonHistory.unshift({
              delta: -dropAmt,
              reason: decayReason,
              type: 'down',
              levelAfter: this.wantedLevel,
              scoreAfter: Math.round(this.wantedScore),
              time: performance.now()
            });
            if (this.reasonHistory.length > 8) this.reasonHistory.pop();
            this.lastReasonText = `-${dropAmt} ${decayReason}`;
          }
        }
      } else {
        this.responsePhase = 'calm';
      }
    }

    // ニュース速報バーの自動フェード
    if (this.newsActive && this.wantedLevel <= 1) {
      this.newsHoldTimer -= dt;
      if (this.newsHoldTimer <= 0) {
        this.newsActive = false;
      }
    }

    // 互換プロパティ同期
    preyManager.humanAlertHeat = this.wantedScore;
  }

  /**
   * 駆除隊員の連携包囲AI（PreyManager のループから呼び出される）
   * 戻り値: true ならこの隊員の移動・攻撃を処理済み
   */
  updateExterminatorTactics(ent, dt, player, baseSpeed, onEventText, onPlayerDead, preyManager = null) {
    if (!ent || ent.subType !== 'exterminator') return false;
    // 開始安全圏・復活猶予中は連携包囲・ネット・噴霧を行わない。
    // false を返すことで prey 側の徘徊（安全圏外への誘導）へ戻す。
    const pm = preyManager || this._lastPreyManager;
    if (pm?.isPlayerProtectedBySafeStart?.(player)) {
      ent._societyCanSeePlayer = false;
      return false;
    }
    const pPos = player.position;
    const dx = pPos.x - ent.position.x;
    const dz = pPos.z - ent.position.z;
    const dy = pPos.y - ent.position.y;
    const distXZ = Math.hypot(dx, dz);
    // 実寸の地図では隊員が大きいので、包囲や噴霧の届く距離も体に合わせる
    const reach = GEO_SCALE.K ? Math.max(1, ent.worldScale / 5) : 1;

    // 地下にいるプレイヤーへは地上から攻撃できない → 入口付近の最終目撃地点を捜索
    const knowsLivePos = Boolean(ent._societyCanSeePlayer || this.heliTracking);
    let targetX = this.hasLastKnownPos ? this.lastKnownPlayerPos.x : pPos.x;
    let targetZ = this.hasLastKnownPos ? this.lastKnownPlayerPos.z : pPos.z;

    if (knowsLivePos && !player.isUnderground) {
      // 連携包囲ロールに応じた目標座標を計算
      const pSpeed = Math.hypot(player.velocity.x, player.velocity.z);
      const leadHeading = pSpeed > 1.2 ? Math.atan2(player.velocity.x, player.velocity.z) : player.yaw;
      const flankRad =
        distXZ < 14 * reach
          ? HUMAN_SOCIETY_CONFIG.squad.tightenRadius * reach
          : HUMAN_SOCIETY_CONFIG.squad.flankRadius * reach;

      const role = ent.squadRole || 'point_chaser';
      if (role === 'flanker_left') {
        const ang = leadHeading + Math.PI * 0.52;
        targetX = pPos.x + Math.sin(ang) * flankRad;
        targetZ = pPos.z + Math.cos(ang) * flankRad;
      } else if (role === 'flanker_right') {
        const ang = leadHeading - Math.PI * 0.52;
        targetX = pPos.x + Math.sin(ang) * flankRad;
        targetZ = pPos.z + Math.cos(ang) * flankRad;
      } else if (role === 'interceptor') {
        // 退路遮断：プレイヤーの進行方向先読み地点へ回り込む
        targetX = pPos.x + Math.sin(leadHeading) * (flankRad * 1.15);
        targetZ = pPos.z + Math.cos(leadHeading) * (flankRad * 1.15);
      } else {
        targetX = pPos.x;
        targetZ = pPos.z;
      }

      // 十分近づいたら包囲を収縮して直接詰め寄る
      if (distXZ < 8.5 * reach) {
        targetX = pPos.x;
        targetZ = pPos.z;
      }
    } else if (!this.hasLastKnownPos) {
      return false; // 通常徘徊へフォールバック
    }

    const toTx = targetX - ent.position.x;
    const toTz = targetZ - ent.position.z;
    const toTDist = Math.hypot(toTx, toTz);

    if (toTDist > 1.2) {
      ent.yaw = Math.atan2(toTx, toTz);
      // R2バランス調整: 高レベル駆除班の移動速度をプレイヤーの通常地上速度基準にスケーリング（序盤の通常人間は不変）
      // → 無策の通常歩行では包囲から逃げ切れず、疾走・跳躍・飛行・潜伏・地下移動の判断が活きる！
      const scaleFactor = Math.pow(Math.max(1.0, (player.worldScale || 0.46) / 0.46), 0.48);
      const playerNormalRef = (player.spec?.moveSpeed || 10.0) * scaleFactor * 0.88;
      const roleRatio =
        ent.squadRole === 'interceptor'
          ? 1.06
          : ent.squadRole === 'flanker_left' || ent.squadRole === 'flanker_right'
          ? 0.99
          : 0.93;
      const lvlBoost = this.wantedLevel >= 5 ? 1.05 : this.wantedLevel >= 4 ? 1.0 : 0.94;
      const tacticalSpeed = knowsLivePos
        ? Math.max(baseSpeed * 1.12, playerNormalRef * roleRatio * lvlBoost)
        : baseSpeed * 0.65;

      ent.position.x += Math.sin(ent.yaw) * tacticalSpeed * dt;
      ent.position.z += Math.cos(ent.yaw) * tacticalSpeed * dt;
    } else if (!knowsLivePos) {
      // 最終目撃地点で周囲をキョロキョロ捜索
      ent.yaw += dt * 1.6;
    }

    // 攻撃・捕獲ネット（飛行中・地下・高所は回避可能＝明確な抜け道！）
    if (knowsLivePos && !player.isUnderground && !player.inDrain) {
      const playerAirborne = Boolean((player.isFlying && player.isFlying()) || player.isPouncing || player.position.y - (player.floorY || 0) > 2.4);

      if (playerAirborne) {
        if (distXZ < 12 * reach && this.squadCalloutTimer <= 0) {
          this.squadCalloutTimer = 4.5;
          this.stats.encirclementBreaks++;
          onEventText?.('🦅【包囲突破！】飛行・跳躍で地上駆除チームの包囲網を飛び越えた！');
        }
        return true;
      }

      // 1. 近距離捕獲ネット（スロー＋捕獲拘束ゲージ上昇、隊員間の同時連打を防止）
      ent.netTimer = (ent.netTimer || 0) + dt;
      if (
        distXZ < HUMAN_SOCIETY_CONFIG.squad.netCaptureRange * reach &&
        Math.abs(dy) < 3.5 * reach &&
        ent.netTimer >= HUMAN_SOCIETY_CONFIG.squad.netCooldown &&
        this.squadSharedNetCooldown <= 0
      ) {
        ent.netTimer = 0;
        this.squadSharedNetCooldown = HUMAN_SOCIETY_CONFIG.squad.sharedNetCooldown || 1.5;
        if (player.applyMovementSlow) {
          player.applyMovementSlow(
            HUMAN_SOCIETY_CONFIG.squad.netSlowDuration,
            HUMAN_SOCIETY_CONFIG.squad.netSlowMult,
            '捕獲ネット'
          );
        }
        this.captureProgress = Math.min(100, this.captureProgress + HUMAN_SOCIETY_CONFIG.squad.captureNetBurst);
        this.lastCaptorEntity = ent;
        this.soundManager?.playTrapTrigger();
        this.juiceManager?.spawnPredationBurst(pPos, 1.1, 10, [0x38bdf8, 0xf8fafc]);
        const res = player.takeDamage(14, new THREE.Vector3(-dx, 0, -dz).normalize(), { onEventText });
        onEventText?.('🕸️【捕獲ネット展開！】駆除班の捕獲網で減速＆拘束上昇！[Shift]跳躍・[F]飛行・地下で抜け出せ！');
        if (res?.killed || this.captureProgress >= 100) {
          onPlayerDead?.(ent);
          return true;
        }
      }

      // 2. 中距離高圧殺虫剤噴霧
      ent.sprayTimer = (ent.sprayTimer || 0) + dt;
      if (distXZ < HUMAN_SOCIETY_CONFIG.squad.sprayRange * reach && Math.abs(dy) < 4.5 * reach && ent.sprayTimer >= HUMAN_SOCIETY_CONFIG.squad.sprayCooldown) {
        ent.sprayTimer = 0;
        this.juiceManager?.spawnPredationBurst(ent.position, 1.5, 12, [0xf8fafc, 0xfef08a, 0x0284c7]);
        this.soundManager?.playHitDamage();
        const res = player.takeDamage(15, new THREE.Vector3(-dx, 0, -dz).normalize(), { onEventText });
        onEventText?.('⚠️【化学殺虫噴霧！】駆除チームの高圧薬剤攻撃！遮蔽物・飛行・地下へ退避せよ！');
        if (res?.killed) {
          onPlayerDead?.(ent);
          return true;
        }
      }

      // 3. 連携包囲による捕獲拘束完了チェック
      if (this.captureProgress >= 100) {
        onEventText?.('🕸️【包囲捕獲！】駆除チームの連携包囲網に完全捕捉されてしまった！');
        onPlayerDead?.(this.lastCaptorEntity || ent);
        return true;
      }
    }

    return true;
  }

  /**
   * 餌・化学罠の展開と判定（飛行・地下・忍び歩きで対抗可能）
   */
  _updateBaitTraps(dt, player, activeExterminators, onEventText, safeStartProtected = false) {
    const cfg = HUMAN_SOCIETY_CONFIG.baitTrap;
    const pPos = player.position;

    if (!safeStartProtected && this.wantedLevel >= 3 && !player.isUnderground && activeExterminators.length > 0) {
      this.baitDeployTimer -= dt;
      if (this.baitDeployTimer <= 0) {
        const slot = this.baitPool.find((b) => !b.active);
        if (slot) {
          this.baitDeployTimer = cfg.deployCooldown;
          // プレイヤーの前方予測地点（8〜14m先）に設置
          const leadYaw = Math.hypot(player.velocity.x, player.velocity.z) > 1.0
            ? Math.atan2(player.velocity.x, player.velocity.z)
            : player.yaw;
          const dist = 10 + Math.random() * 4;
          const tx = pPos.x + Math.sin(leadYaw) * dist;
          const tz = pPos.z + Math.cos(leadYaw) * dist;
          const ty = this.worldManager?.getGroundHeightAt
            ? this.worldManager.getGroundHeightAt(tx, tz, 0, 0.5, false)
            : 0;

          this.deployBaitTrapAt(tx, ty, tz, onEventText);
        }
      }
    }

    const nowSec = performance.now() * 0.001;
    const activeList = [];
    for (const trap of this.baitPool) {
      if (!trap.active) continue;
      trap.remainingTime -= dt;
      if (trap.triggerCooldown > 0) trap.triggerCooldown = Math.max(0, trap.triggerCooldown - dt);

      if (trap.remainingTime <= 0) {
        trap.active = false;
        trap.mesh.visible = false;
        continue;
      }

      // 回転＆フェロモン脈動アニメ
      trap.core.rotation.y = nowSec * 2.4;
      trap.aura.scale.setScalar(0.92 + Math.sin(nowSec * 3.8) * 0.08);
      activeList.push(trap);

      const dx = trap.position.x - pPos.x;
      const dz = trap.position.z - pPos.z;
      const distXZ = Math.hypot(dx, dz);

      // 抜け道①：地下移動・飛行・パウンス跳躍なら地上罠を完全回避！
      const bypassedAirOrUg =
        safeStartProtected ||
        player.isUnderground ||
        (player.isFlying && player.isFlying()) ||
        player.isPouncing ||
        pPos.y - trap.position.y > 1.2;

      if (bypassedAirOrUg) {
        if (!safeStartProtected && distXZ < cfg.triggerRadius + 1.5 && !trap.evadedCounted) {
          trap.evadedCounted = true;
          this.stats.trapsEvadedByFlightOrUnderground++;
          onEventText?.(
            player.isUnderground
              ? '🕳️【罠回避】地下移動で地上のフェロモン化学罠を完全通過！'
              : '🦅【罠回避】飛行・跳躍で化学餌罠の上空を素通り！'
          );
        }
        continue;
      }

      // 誘引プル（忍び歩きモードなら誘引を振り切れる＝抜け道②！）
      if (distXZ < cfg.pullRadius && distXZ > 0.6 && player.activeMovementModeId !== 'sneak') {
        const pullStrength = (1 - distXZ / cfg.pullRadius) * 2.6;
        player.position.x += (dx / distXZ) * pullStrength * dt;
        player.position.z += (dz / distXZ) * pullStrength * dt;
      }

      // 粘着・化学罠発動
      if (distXZ < cfg.triggerRadius && trap.triggerCooldown <= 0) {
        trap.triggerCooldown = 3.2;
        this.stats.trapsTriggered++;
        if (player.applyMovementSlow) {
          player.applyMovementSlow(cfg.slowDuration, cfg.slowMult, 'フェロモン粘着罠');
        }
        this.soundManager?.playTrapTrigger();
        this.juiceManager?.spawnPredationBurst(trap.position, 1.2, 12, [0xe879f9, 0xfacc15]);
        player.takeDamage(cfg.damage, { x: -dx / Math.max(0.1, distXZ), z: -dz / Math.max(0.1, distXZ) }, { onEventText });
        this.lastKnownPlayerPos.set(pPos.x, pPos.y, pPos.z);
        this.hasLastKnownPos = true;
        this.timeSinceLastVisual = 0;
        this.adjustWanted(
          HUMAN_SOCIETY_CONFIG.gains.baitTriggered,
          '化学餌罠を踏み駆除班へ位置発信',
          onEventText
        );
        onEventText?.('🧪【フェロモン粘着罠！】足を取られて減速＆位置発信！[Shift]跳躍・飛行・[C]忍び歩きで回避せよ！');
      }
    }
    this.activeBaitTraps = activeList;
  }

  deployBaitTrapAt(x, y, z, onEventText = null) {
    const slot = this.baitPool.find((b) => !b.active) || this.baitPool[0];
    if (!slot) return null;
    slot.active = true;
    slot.position.set(x, y, z);
    slot.mesh.visible = true;
    slot.remainingTime = HUMAN_SOCIETY_CONFIG.baitTrap.lifetime;
    slot.triggerCooldown = 0;
    slot.evadedCounted = false;
    this.stats.trapsDeployed++;
    if (!this.activeBaitTraps.includes(slot)) this.activeBaitTraps.push(slot);
    onEventText?.('🧪【駆除罠設置】駆除チームが前方にフェロモン餌＆粘着罠を配置！飛行・地下・迂回で回避せよ！');
    return slot;
  }

  /**
   * 道路封鎖バリケードの展開＆物理ブロック（舗装道路のみ・森林0厳守、飛行/跳躍/地下/Stage7破壊で突破可能）
   */
  _updateRoadblocks(dt, player, onEventText) {
    const cfg = HUMAN_SOCIETY_CONFIG.roadblock;
    const pPos = player.position;

    if (this.wantedLevel >= 4 && !player.isUnderground) {
      this.roadblockDeployTimer -= dt;
      if (this.roadblockDeployTimer <= 0) {
        const slot = this.roadblockPool.find((r) => !r.active);
        if (slot) {
          this.roadblockDeployTimer = cfg.deployCooldown;
          const leadYaw = Math.hypot(player.velocity.x, player.velocity.z) > 1.0
            ? Math.atan2(player.velocity.x, player.velocity.z)
            : player.yaw;
          const dist = 16;
          const rx = pPos.x + Math.sin(leadYaw) * dist;
          const rz = pPos.z + Math.cos(leadYaw) * dist;

          // 森・自然公園ゾーンには絶対に置かない！（UPDATE_1122 森林ルール厳守）
          const inNature = this.worldManager?.isForestOrNatureZone
            ? this.worldManager.isForestOrNatureZone(rx, rz)
            : false;
          if (!inNature) {
            this.deployRoadblockAt(rx, rz, leadYaw, onEventText);
          }
        }
      }
    }

    const nowSec = performance.now() * 0.001;
    const flash = Math.floor(nowSec * 6) % 2 === 0;
    const activeList = [];

    for (const rb of this.roadblockPool) {
      if (!rb.active) continue;
      rb.remainingTime -= dt;
      if (rb.remainingTime <= 0) {
        rb.active = false;
        rb.mesh.visible = false;
        continue;
      }

      rb.beaconMatL.color.setHex(flash ? 0xef4444 : 0x7f1d1d);
      rb.beaconMatR.color.setHex(flash ? 0x1e3a8a : 0x38bdf8);
      activeList.push(rb);

      // バリケードのローカル座標系でプレイヤー位置を判定
      const relX = pPos.x - rb.position.x;
      const relZ = pPos.z - rb.position.z;
      const alongRight = relX * rb.rightX + relZ * rb.rightZ;
      const alongNormal = relX * rb.normalX + relZ * rb.normalZ;
      const pRad = Math.min(2.4, Math.max(0.45, player.worldScale * 0.42));

      const insideFootprint =
        Math.abs(alongRight) <= rb.halfWidth + pRad &&
        Math.abs(alongNormal) <= rb.halfThick + pRad;

      if (!insideFootprint) continue;

      // 抜け道①：地下移動でバリケード直下を潜り抜け！
      if (player.isUnderground) {
        if (!rb.bypassedUgCounted) {
          rb.bypassedUgCounted = true;
          this.stats.roadblocksBypassedByUnderground++;
          onEventText?.('🕳️【封鎖突破！】地下通路で地上の道路封鎖バリケードを完全にすり抜けた！');
        }
        continue;
      }

      // 抜け道②：飛行・パウンス跳躍・高所移動でバリケードの上を飛び越え！
      if ((player.isFlying && player.isFlying()) || player.isPouncing || pPos.y - rb.position.y >= cfg.clearHeight) {
        if (!rb.bypassedFlyCounted) {
          rb.bypassedFlyCounted = true;
          this.stats.roadblocksBypassedByFlight++;
          onEventText?.('🦅【封鎖突破！】飛行・跳躍で道路封鎖バリケードを飛び越えた！');
        }
        continue;
      }

      // 抜け道③：Stage 7 怪獣サイズならバリケードごと粉砕！
      if (player.stageObj.stage >= 7) {
        rb.active = false;
        rb.mesh.visible = false;
        this.stats.roadblocksSmashed++;
        this.soundManager?.playPropBreak('guardrail', player.speciesId, true);
        this.juiceManager?.spawnPredationBurst(rb.position, 2.2, 18, [0xf59e0b, 0xef4444, 0x1e293b]);
        onEventText?.('💥【バリケード粉砕！】怪獣サイズで道路封鎖を強行突破！');
        continue;
      }

      // 地上走行はバリケードで物理ブロック（押し戻し）
      const pushSign = alongNormal >= 0 ? 1 : -1;
      const targetNormal = pushSign * (rb.halfThick + pRad + 0.12);
      const corr = targetNormal - alongNormal;
      player.position.x += rb.normalX * corr;
      player.position.z += rb.normalZ * corr;
      // 法線方向の速度を打ち消し（側面へ回り込みやすくする）
      const vn = player.velocity.x * rb.normalX + player.velocity.z * rb.normalZ;
      if (vn * pushSign < 0) {
        player.velocity.x -= rb.normalX * vn;
        player.velocity.z -= rb.normalZ * vn;
      }
    }
    this.activeRoadblocks = activeList;
  }

  deployRoadblockAt(x, z, facingYaw, onEventText = null) {
    if (this.worldManager?.isForestOrNatureZone && this.worldManager.isForestOrNatureZone(x, z)) {
      return null; // 森林・自然ゾーンには絶対展開しない
    }
    const slot = this.roadblockPool.find((r) => !r.active) || this.roadblockPool[0];
    if (!slot) return null;
    const y = this.worldManager?.getGroundHeightAt
      ? this.worldManager.getGroundHeightAt(x, z, 0, 0.5, false)
      : 0;
    slot.active = true;
    slot.position.set(x, y, z);
    slot.yaw = facingYaw;
    slot.normalX = Math.sin(facingYaw);
    slot.normalZ = Math.cos(facingYaw);
    slot.rightX = Math.cos(facingYaw);
    slot.rightZ = -Math.sin(facingYaw);
    slot.mesh.rotation.set(0, facingYaw, 0);
    slot.mesh.visible = true;
    slot.remainingTime = HUMAN_SOCIETY_CONFIG.roadblock.lifetime;
    slot.bypassedFlyCounted = false;
    slot.bypassedUgCounted = false;
    this.stats.roadblocksDeployed++;
    if (!this.activeRoadblocks.includes(slot)) this.activeRoadblocks.push(slot);
    onEventText?.('🚧【道路封鎖展開！】前方の道路に封鎖バリケードが出現！飛行・[Shift]跳躍・地下・脇道で突破せよ！');
    return slot;
  }

  /**
   * 3D報道ヘリの旋回＆サーチライト追尾（動的ライト追加なし）
   */
  _updateMediaHelicopter(dt, player, stealth, onEventText, safeStartProtected = false) {
    const cfg = HUMAN_SOCIETY_CONFIG.helicopter;
    const shouldBeActive = this.wantedLevel >= cfg.minLevel;

    if (!shouldBeActive) {
      this.heliTracking = false;
      if (this.heliActive) {
        this.heliActive = false;
        this.heliGroup.visible = false;
        this.heliBeamMesh.visible = false;
        this.heliSpotDisc.visible = false;
      }
      return;
    }

    if (!this.heliActive) {
      this.heliActive = true;
      this.heliGroup.visible = true;
      this.heliBeamMesh.visible = true;
      this.heliSpotDisc.visible = true;
      this.heliOrbitAngle = 0;
      const center = this.hasLastKnownPos ? this.lastKnownPlayerPos : player.position;
      this.heliPos.set(center.x + cfg.orbitRadius, cfg.altitude, center.z);
    }

    const nowSec = performance.now() * 0.001;
    const pPos = player.position;
    const focusX = this.hasLastKnownPos ? this.lastKnownPlayerPos.x : pPos.x;
    const focusZ = this.hasLastKnownPos ? this.lastKnownPlayerPos.z : pPos.z;

    this.heliOrbitAngle += cfg.orbitSpeed * dt;
    const desiredX = focusX + Math.cos(this.heliOrbitAngle) * cfg.orbitRadius;
    const desiredZ = focusZ + Math.sin(this.heliOrbitAngle) * cfg.orbitRadius;
    const desiredY = cfg.altitude + Math.sin(nowSec * 1.4) * 1.5;

    this.heliPos.x = THREE.MathUtils.lerp(this.heliPos.x, desiredX, Math.min(1, 2.2 * dt));
    this.heliPos.y = THREE.MathUtils.lerp(this.heliPos.y, desiredY, Math.min(1, 2.2 * dt));
    this.heliPos.z = THREE.MathUtils.lerp(this.heliPos.z, desiredZ, Math.min(1, 2.2 * dt));

    this.heliGroup.position.copy(this.heliPos);
    const tangentYaw = Math.atan2(-Math.sin(this.heliOrbitAngle), Math.cos(this.heliOrbitAngle));
    this.heliGroup.rotation.set(0.08, tangentYaw, -0.14);

    // ローター回転＆ストロボ点滅
    this.heliMainRotor.rotation.y += dt * 24;
    this.heliTailRotor.rotation.x += dt * 32;
    this.heliStrobeMat.color.setHex(Math.floor(nowSec * 5) % 2 === 0 ? 0xef4444 : 0xffffff);

    // サーチライト追尾判定：地下・森・樹冠下・隠蔽中なら上空から遮蔽されて捕捉不可！
    const underCanopy = !!(
      this.worldManager?.isUnderTreeCanopy && this.worldManager.isUnderTreeCanopy(pPos.x, pPos.z, pPos.y)
    );
    const hiddenFromAir = Boolean(
      safeStartProtected || player.isUnderground || stealth.isStealthed || underCanopy
    );

    const beamGoalX = hiddenFromAir ? focusX + Math.sin(nowSec * 0.9) * 14 : pPos.x;
    const beamGoalZ = hiddenFromAir ? focusZ + Math.cos(nowSec * 0.7) * 14 : pPos.z;
    this.heliBeamTarget.x = THREE.MathUtils.lerp(this.heliBeamTarget.x, beamGoalX, Math.min(1, 2.6 * dt));
    this.heliBeamTarget.z = THREE.MathUtils.lerp(this.heliBeamTarget.z, beamGoalZ, Math.min(1, 2.6 * dt));
    this.heliBeamTarget.y = 0.08;

    // 光錐メッシュをヘリ→地面ターゲットへ配置
    this.heliBeamMesh.position.copy(this.heliPos);
    const dir = new THREE.Vector3().subVectors(this.heliBeamTarget, this.heliPos);
    const beamLen = Math.max(8, dir.length());
    this.heliBeamMesh.scale.set(1, beamLen / cfg.altitude, 1);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.normalize());
    this.heliBeamMesh.quaternion.copy(q);

    this.heliSpotDisc.position.set(this.heliBeamTarget.x, 0.12, this.heliBeamTarget.z);

    const distToSpot = Math.hypot(pPos.x - this.heliBeamTarget.x, pPos.z - this.heliBeamTarget.z);
    const wasTracking = this.heliTracking;
    this.heliTracking = !hiddenFromAir && distToSpot <= cfg.spotlightRadius;

    if (this.heliTracking) {
      this.heliBeamMat.color.setHex(0xf87171);
      this.heliSpotMat.color.setHex(0xef4444);
      this.lastKnownPlayerPos.set(pPos.x, pPos.y, pPos.z);
      this.hasLastKnownPos = true;
      if (!wasTracking) {
        this.stats.heliLocks++;
        onEventText?.('🚁【報道ヘリ捕捉！】上空サーチライトに照らされた！森・樹冠下・地下へ隠れて光から外れろ！');
      }
      if (this.heliGainCooldown <= 0 && this.wantedScore < 98) {
        this.heliGainCooldown = 8.0;
        this.adjustWanted(
          HUMAN_SOCIETY_CONFIG.gains.heliSpotlightLock,
          '報道ヘリが上空から生中継追尾',
          onEventText
        );
      }
    } else {
      this.heliBeamMat.color.setHex(0xfef08a);
      this.heliSpotMat.color.setHex(0xfacc15);
      if (wasTracking) {
        this.stats.heliLostLocks++;
        onEventText?.('📡【報道ヘリ視認ロスト！】遮蔽・地下・離脱により上空カメラから姿を消した！');
      }
    }
  }

  /**
   * 外部・HUD・QA用のスナップショットを返す
   */
  getHudSnapshot() {
    const activeMeasures = [];
    if (this.activeWitnessCalls.length > 0) activeMeasures.push(`📞通報中(${this.activeWitnessCalls.length})`);
    if (this.pendingReports.length > 0) activeMeasures.push(`📡送信中(${this.pendingReports.length})`);
    if (this.wantedLevel >= 3) activeMeasures.push('🎯連携包囲');
    if (this.activeBaitTraps.length > 0) activeMeasures.push(`🧪餌罠(${this.activeBaitTraps.length})`);
    if (this.activeRoadblocks.length > 0) activeMeasures.push(`🚧道路封鎖(${this.activeRoadblocks.length})`);
    if (this.heliActive) activeMeasures.push(this.heliTracking ? '🚁ヘリ照射中!' : '🚁ヘリ捜索中');

    return {
      wantedScore: Math.round(this.wantedScore),
      wantedLevel: this.wantedLevel,
      responsePhase: this.responsePhase,
      activeWitnessCalls: this.activeWitnessCalls.map((c) => ({
        name: c.entity?.displayName || '目撃者',
        progress: Number(Math.min(1, c.progress / c.duration).toFixed(2)),
        crimeType: c.crimeType
      })),
      pendingReportsCount: this.pendingReports.length,
      activeBaitTrapCount: this.activeBaitTraps.length,
      activeRoadblockCount: this.activeRoadblocks.length,
      captureProgress: Math.round(this.captureProgress),
      heliActive: this.heliActive,
      heliTracking: this.heliTracking,
      activeMeasures,
      lastReasonText: this.lastReasonText,
      recentReasons: this.reasonHistory.slice(0, 3),
      newsActive: this.newsActive,
      newsHeadline: this.newsHeadline,
      newsSubline: this.newsSubline,
      newsPriority: this.newsPriority,
      stats: { ...this.stats }
    };
  }

  reset() {
    this.wantedScore = 0;
    this.wantedLevel = 1;
    this.prevWantedLevel = 1;
    this.responsePhase = 'calm';
    while (this.activeWitnessCalls.length > 0) {
      this._releaseWitnessCall(0, false, null);
    }
    this.witnessCooldowns = new WeakMap();
    this.pendingReports = [];
    this.reasonHistory = [];
    this.lastReasonText = '平穏：目撃なしの行動は通報されません';
    this.newsActive = false;
    this.newsHeadline = '';
    this.newsSubline = '';
    this.hasLastKnownPos = false;
    this.timeSinceLastVisual = 99;
    this.visualLockCount = 0;
    this.heliTracking = false;
    this.captureProgress = 0;
    this.lastCaptorEntity = null;
    for (const b of this.baitPool) {
      b.active = false;
      b.mesh.visible = false;
    }
    this.activeBaitTraps = [];
    for (const r of this.roadblockPool) {
      r.active = false;
      r.mesh.visible = false;
    }
    this.activeRoadblocks = [];
    this.heliActive = false;
    this.heliTracking = false;
    this.heliGroup.visible = false;
    this.heliBeamMesh.visible = false;
    this.heliSpotDisc.visible = false;
  }

  dispose() {
    this.reset();
    if (this.rootGroup && this.rootGroup.parent) {
      this.rootGroup.parent.remove(this.rootGroup);
    }
  }
}
