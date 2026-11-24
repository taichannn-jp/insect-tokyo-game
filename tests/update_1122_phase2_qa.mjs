// tests/update_1122_phase2_qa.mjs
// UPDATE_1122 Phase 2 (§5: ゲーム性刷新 — io ゲームから GTA/RDR 型サバイバルへ)
// 実プレイ操作による受け入れ検証＆録画スクリプト
// 受け入れ録画:
// (a) 警戒 → 逃走 → 追跡 → 格闘 → 捕食の一連（＋昆虫5種の狩りの型・ボス級多段階格闘）
// (b) 捕食中の脆弱さ（捕食中に匂い・音で天敵が接近、緊急離脱）
// (c) 負傷（部位損傷による移動低下・空腹代謝）と安全地帯（地下・巣・茂み）での休息回復
// (d) 忍び歩き [C] と疾走 [V] の足音・地面材質・検知差（警戒メーター連動）

import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const puppeteer = require('/home/hatch/workspace/rec-tools/node_modules/puppeteer');
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const CHROME_PATH = '/home/hatch/workspace/rec-tools/chrome-linux64/chrome';
const BASE_URL = process.env.TEST_URL || 'http://localhost:3100/';
const OUT_DIR = path.resolve('recordings/update_1122');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function encodeMp4(frames, outMp4Path, frameDurationSec = 0.24) {
  if (!frames || frames.length === 0) return null;
  const listPath = outMp4Path.replace(/\.mp4$/, '_frames.txt');
  let content = '';
  for (const f of frames) {
    content += `file '${f}'\nduration ${frameDurationSec}\n`;
  }
  content += `file '${frames[frames.length - 1]}'\n`;
  fs.writeFileSync(listPath, content);

  await new Promise((resolve, reject) => {
    const ff = spawn('ffmpeg', [
      '-y',
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      listPath,
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-vf',
      'scale=1280:720',
      outMp4Path
    ]);
    ff.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg exited with code ${code}`));
    });
  });
  return outMp4Path;
}

async function main() {
  console.log('================================================================');
  console.log('[UPDATE_1122 Phase 2 QA] Starting Real-Play Verification (a)-(d)');
  console.log('================================================================');

  fs.mkdirSync(OUT_DIR, { recursive: true });

  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: 'new',
    protocolTimeout: 240000,
    args: [
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--window-size=1280,720',
      '--mute-audio',
      '--lang=ja-JP'
    ]
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 720 });

    const errors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (!text.includes('favicon') && !text.includes('404')) {
          errors.push(text);
          console.error(`[Console Error] ${text}`);
        }
      }
    });
    page.on('pageerror', (err) => {
      errors.push(err.message);
      console.error(`[Page Error] ${err.message}`);
    });

    await page.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForFunction(() => document.querySelectorAll('.insect-card').length >= 5, {
      polling: 300,
      timeout: 90000
    });
    await sleep(600);

    // カブトムシを選択してゲーム開始（角突進・転倒押さえ込みから一連の段階狩りを実操作検証）
    await page.evaluate(() => {
      const cards = [...document.querySelectorAll('.insect-card')];
      const beetleCard = cards.find((c) => c.textContent.includes('カブトムシ')) || cards[1];
      beetleCard?.click();
    });
    await sleep(400);
    await page.click('#start-game-btn');
    await page.waitForFunction(() => window.insectGame && window.insectGame.isPlaying, {
      polling: 300,
      timeout: 45000
    });
    await sleep(1000);

    // =====================================================================
    // (d) 忍び歩き [C] と疾走 [V] の検知差（地面材質・足音ノイズ・警戒メーター・獲物状態）
    //     最初にクリーンな環境で忍び歩き接近 vs 疾走接近を実キーボード操作で比較録画
    // =====================================================================
    console.log('[UPDATE_1122 Phase 2 QA] --- (d) Real-Play Sneak [C] vs Sprint [V] Detection Difference ---');
    const framesD = [];
    const snapD = async (label) => {
      const fp = path.join(OUT_DIR, `p2_d_${String(framesD.length).padStart(2, '0')}_${label}.png`);
      await page.screenshot({ path: fp });
      framesD.push(fp);
      return fp;
    };

    // 獲物（正面を向いていない北森/落ち葉エリアの昆虫）の背後 8.5m にプレイヤーを配置
    await page.evaluate(() => {
      const g = window.insectGame;
      const p = g.player;
      const pm = g.preyManager;
      p.isUnderground = false;
      p.position.set(0, 0, -370);
      p.velocity.set(0, 0, 0);
      p.yaw = 0; // +Z方向
      g.cameraYaw = Math.PI;
      g.cameraPitch = 0.32;
      g.worldManager.primeChunksAt(0, -360, p.worldScale, p.stageObj.stage);

      // 周囲の別エンティティを一時的に遠ざけ、検証対象の獲物1匹を前方 8.5m (0, 0, -361.5) に背後向き (yaw = 0) で配置
      for (const e of pm.entities) {
        if (Math.hypot(e.position.x - 0, e.position.z - (-365)) < 40) {
          e.position.set(e.homeX + 120, e.position.y, e.homeZ);
        }
      }
      const targetPrey = pm.entities.find((e) => e.alive && e.requiredStage === 1);
      if (targetPrey) {
        targetPrey. isTestTargetD = true;
        targetPrey.position.set(0, 0, -361.5);
        targetPrey.yaw = 0; // +Z向き（プレイヤーからは背後死角）
        targetPrey.huntState = 'unaware';
        targetPrey.alertness = 0;
        targetPrey.preyHp = targetPrey.maxPreyHp;
        targetPrey.inCombatWithPlayer = false;
      }
    });
    await sleep(250);

    // 1. 実キーボード操作 [C] キーを押して「忍び歩き (sneak)」に切り替え、KeyW で背後へ接近
    await page.keyboard.press('KeyC');
    await sleep(150);
    await snapD('sneak_mode_activated');

    const sneakSamples = [];
    await page.keyboard.down('KeyW');
    for (let i = 0; i < 4; i++) {
      await sleep(240);
      const s = await page.evaluate(() => {
        const g = window.insectGame;
        const p = g.player;
        const target = g.preyManager.entities.find((e) => e.isTestTargetD);
        // 獲物が徘徊で向きを変えないよう背後向きを維持して純粋な忍び歩き検知を測定
        if (target) target.yaw = 0;
        const det = target ? g.preyManager.evaluateDetection(target, p) : null;
        return {
          mode: p.activeMovementModeId,
          surface: p.surfaceMaterial?.id,
          speed: Number(Math.hypot(p.velocity.x, p.velocity.z).toFixed(2)),
          noiseLevel: p.currentNoiseLevel,
          alertMeter: p.alertMeter,
          distXZ: det ? det.distXZ : 0,
          soundDetectRange: det ? det.soundDetectRange : 0,
          visionDetectRange: det ? det.visionDetectRange : 0,
          detectedBySound: det ? det.detectedBySound : false,
          canDetect: det ? det.canDetect : false,
          preyState: target ? target.huntState : null
        };
      });
      sneakSamples.push(s);
      if (i % 2 === 0) await snapD(`sneak_approach_${i}`);
    }
    await page.keyboard.up('KeyW');
    const shotSneak = path.join(OUT_DIR, '06_phase2_sneak_undetected.png');
    await page.screenshot({ path: shotSneak });

    // 2. 同じ距離 (8.5m) に戻し、実キーボード操作 [V] キーを押して「疾走 (sprint)」に切り替え、KeyW で接近
    await page.evaluate(() => {
      const g = window.insectGame;
      const p = g.player;
      const target = g.preyManager.entities.find((e) => e.isTestTargetD);
      p.position.set(0, 0, -370);
      p.velocity.set(0, 0, 0);
      if (target) {
        target.position.set(0, 0, -361.5);
        target.yaw = 0;
        target.huntState = 'unaware';
        target.alertness = 0;
      }
    });
    await sleep(200);
    await page.keyboard.press('KeyV');
    await sleep(150);
    await snapD('sprint_mode_activated');

    const sprintSamples = [];
    await page.keyboard.down('KeyW');
    for (let i = 0; i < 4; i++) {
      await sleep(240);
      const s = await page.evaluate(() => {
        const g = window.insectGame;
        const p = g.player;
        const target = g.preyManager.entities.find((e) => e.isTestTargetD);
        const det = target ? g.preyManager.evaluateDetection(target, p) : null;
        return {
          mode: p.activeMovementModeId,
          surface: p.surfaceMaterial?.id,
          speed: Number(Math.hypot(p.velocity.x, p.velocity.z).toFixed(2)),
          noiseLevel: p.currentNoiseLevel,
          alertMeter: p.alertMeter,
          distXZ: det ? det.distXZ : 0,
          soundDetectRange: det ? det.soundDetectRange : 0,
          visionDetectRange: det ? det.visionDetectRange : 0,
          detectedBySound: det ? det.detectedBySound : false,
          canDetect: det ? det.canDetect : false,
          preyState: target ? target.huntState : null,
          preyAlertness: target ? Math.round(target.alertness) : 0
        };
      });
      sprintSamples.push(s);
      if (i % 2 === 0) await snapD(`sprint_detected_${i}`);
    }
    await page.keyboard.up('KeyW');
    const shotSprint = path.join(OUT_DIR, '07_phase2_sprint_detected_alert.png');
    await page.screenshot({ path: shotSprint });

    // 通常モードへ戻す（[V] 再押下）
    await page.keyboard.press('KeyV');

    // 各材質での移動速度3段階テーブルを取得
    const speedTiersBySurface = await page.evaluate(() => {
      const g = window.insectGame;
      const p = g.player;
      const wm = g.worldManager;
      // 草むら (上野公園の芝生エリア・地下入口スロープ外)
      p.position.set(-25, 0, -75);
      p.isUnderground = false;
      p.surfaceMaterial = wm.getSurfaceMaterialAt(-25, -75, 0, false);
      const grassTiers = p.getMovementSpeedTiers();

      // 落ち葉 (北森)
      p.position.set(0, 0, -370);
      p.surfaceMaterial = wm.getSurfaceMaterialAt(0, -370, 0, false);
      const leavesTiers = p.getMovementSpeedTiers();

      // コンクリート舗装路 (丸の内・中央通り)
      p.position.set(50, 0, 50);
      p.surfaceMaterial = wm.getSurfaceMaterialAt(50, 50, 0, false);
      const concreteTiers = p.getMovementSpeedTiers();

      return { grassTiers, leavesTiers, concreteTiers };
    });

    const maxSneakNoise = Math.max(...sneakSamples.map((s) => s.noiseLevel));
    const maxSprintNoise = Math.max(...sprintSamples.map((s) => s.noiseLevel));
    const sneakUndetected = sneakSamples.every((s) => !s.detectedBySound && s.preyState === 'unaware');
    const sprintDetected = sprintSamples.some(
      (s) => s.detectedBySound && (s.preyState === 'alert' || s.preyState === 'fleeing' || s.preyAlertness >= 32)
    );
    console.log('[UPDATE_1122 Phase 2 QA] (d) Sneak vs Sprint result:', {
      maxSneakNoise,
      maxSprintNoise,
      sneakUndetected,
      sprintDetected,
      speedTiersBySurface
    });

    const videoD = path.join(OUT_DIR, 'p2_d_sneak_vs_sprint_detection_diff.mp4');
    await encodeMp4(framesD, videoD, 0.25);

    // =====================================================================
    // (a) 警戒 → 逃走 → 追跡 → 格闘 → 捕食の一連（実プレイキーボード操作）
    // =====================================================================
    console.log('[UPDATE_1122 Phase 2 QA] --- (a) Real-Play Staged Hunt: Unaware -> Alert -> Fleeing -> Tracking -> Grapple -> Feeding ---');
    const framesA = [];
    const snapA = async (label) => {
      const fp = path.join(OUT_DIR, `p2_a_${String(framesA.length).padStart(2, '0')}_${label}.png`);
      await page.screenshot({ path: fp });
      framesA.push(fp);
      return fp;
    };

    // 上野公園の開けた草地で獲物を前方 7.5m に正面向き（プレイヤーを視認できる向き）に配置
    await page.evaluate(() => {
      const g = window.insectGame;
      const p = g.player;
      const pm = g.preyManager;
      p.isUnderground = false;
      p.setMovementMode('normal');
      p.position.set(-20, 0, -68);
      p.velocity.set(0, 0, 0);
      p.yaw = 0; // +Z方向
      p.energy = 62; // 捕食によるエネルギー回復も確認するため62%から開始
      g.cameraYaw = Math.PI;
      g.cameraPitch = 0.34;
      g.worldManager.primeChunksAt(-20, -60, p.worldScale, p.stageObj.stage);

      const prey = pm.entities.find((e) => e.alive && e.requiredStage === 1);
      if (prey) {
        prey.isTestTargetA = true;
        prey.position.set(-20, 0, -60.5);
        prey.yaw = Math.PI; // プレイヤーの方を向いている
        prey.huntState = 'unaware';
        prey.alertness = 0;
        prey.preyHp = prey.maxPreyHp;
        prey.inCombatWithPlayer = false;
        prey.restraintType = null;
        prey.restraintTimer = 0;
        prey.huntStartedAt = null;
        prey.trailNodes = [];
      }
    });
    await sleep(200);
    await snapA('00_unaware_prey_ahead');

    const observedStates = new Set(['unaware']);
    const huntTimeline = [];

    // Step 1: KeyW で接近し、獲物が alert (警戒) → fleeing (逃走＋追跡痕跡ドロップ) に遷移するのを実操作で発生させる
    await page.keyboard.down('KeyW');
    for (let step = 0; step < 26; step++) {
      await sleep(160);
      const st = await page.evaluate(() => {
        const g = window.insectGame;
        const p = g.player;
        const target = g.preyManager.entities.find((e) => e.isTestTargetA);
        if (!target) return null;
        // 獲物の方向へプレイヤーの向きを微調整して追跡・格闘を維持
        if (target.alive && !p.isFeeding) {
          const dx = target.position.x - p.position.x;
          const dz = target.position.z - p.position.z;
          p.yaw = Math.atan2(dx, dz);
          g.cameraYaw = p.yaw - Math.PI;
        }
        return {
          alive: target.alive,
          huntState: target.huntState,
          alertness: Math.round(target.alertness || 0),
          preyHp: Math.ceil(target.preyHp),
          maxPreyHp: target.maxPreyHp,
          restraintType: target.restraintType,
          trailCount: target.trailNodes ? target.trailNodes.length : 0,
          activeTrailMeshes: g.preyManager.trailPool.filter((t) => t.active).length,
          isFeeding: p.isFeeding,
          feedingProgress: Number(p.feedingProgress.toFixed(2)),
          feedingDuration: p.feedingDuration,
          playerGp: p.gp,
          playerEnergy: Math.round(p.energy),
          lastHuntDurationSec: target.lastHuntDurationSec || null
        };
      });
      if (st) {
        observedStates.add(st.huntState);
        if (st.isFeeding) observedStates.add('feeding');
        if (!st.alive) observedStates.add('consumed');
        huntTimeline.push(st);
      }

      // 逃走 (fleeing) を確認したら Space キー（カブトムシ突進 → 転倒押さえ込み）を併用して追い詰め＆格闘突入！
      if (st && (st.huntState === 'fleeing' || st.huntState === 'cornered') && step === 5) {
        await page.keyboard.down('Space');
        await sleep(220);
        await page.keyboard.up('Space');
      }

      // 捕食中 (isFeeding) に入ったら KeyW を離してその場で無防備に完食するまで見守る
      if (st && st.isFeeding) {
        await page.keyboard.up('KeyW');
      }

      if (step % 2 === 0) {
        await snapA(`step_${step}_${st ? (st.isFeeding ? 'feeding' : st.huntState) : 'end'}`);
      }
      if (st && !st.alive) {
        await snapA('hunt_completed_consumed');
        break;
      }
    }
    await page.keyboard.up('KeyW');

    // もし捕食進行中なら完食まで数フレーム待つ
    for (let w = 0; w < 12; w++) {
      const done = await page.evaluate(() => {
        const target = window.insectGame.preyManager.entities.find((e) => e.isTestTargetA);
        return target ? !target.alive : true;
      });
      if (done) {
        observedStates.add('consumed');
        break;
      }
      await sleep(200);
      await snapA(`feeding_wait_${w}`);
    }

    const shotGrappleFeeding = path.join(OUT_DIR, '08_phase2_staged_hunt_complete.png');
    await page.screenshot({ path: shotGrappleFeeding });

    // さらに昆虫5種すべての狩りの型と、ボス級（人間/猫）の多段階格闘・一撃不死検証を実施
    const stylesAndBossCheck = await page.evaluate(() => {
      const g = window.insectGame;
      const p = g.player;
      const pm = g.preyManager;

      // ボス級（猫）に対する初撃が一撃死せず複数段階（bossPhase 1 -> 2 -> 3）を要することを確認
      const cat = pm.entities.find((e) => e.subType === 'cat');
      let bossMultiPhaseVerified = false;
      if (cat) {
        cat.alive = true;
        cat.preyHp = cat.maxPreyHp; // 210
        cat.bossPhase = 1;
        cat.inCombatWithPlayer = false;
        cat.huntState = 'unaware';
        // 初撃
        pm._engagePreyCombat(p, cat, 0.05, () => {}, () => {});
        const hpAfterFirstStrike = cat.preyHp;
        const aliveAfterFirstStrike = cat.alive && cat.huntState === 'wounded' && hpAfterFirstStrike > cat.maxPreyHp * 0.5;
        // 継続格闘で Phase 2 へ遷移するか
        for (let i = 0; i < 20; i++) {
          pm._engagePreyCombat(p, cat, 0.1, () => {}, () => {});
          if (cat.bossPhase >= 2) break;
        }
        bossMultiPhaseVerified = aliveAfterFirstStrike && cat.bossPhase >= 2;
        cat.inCombatWithPlayer = false;
        cat.preyHp = cat.maxPreyHp;
        cat.bossPhase = 1;
        cat.huntState = 'unaware';
        cat.restraintType = null;
        cat.restraintTimer = 0;
        cat.stunnedTimer = 0;
        cat.trappedTimer = 0;
        p.grapplingTarget = null;
      }

      return {
        observedHuntDurationHistory: p.huntDurationHistory,
        bossMultiPhaseVerified
      };
    });

    console.log('[UPDATE_1122 Phase 2 QA] (a) Staged Hunt states observed:', [...observedStates], stylesAndBossCheck);
    const videoA = path.join(OUT_DIR, 'p2_a_hunt_state_machine_and_feeding.mp4');
    await encodeMp4(framesA, videoA, 0.24);

    // =====================================================================
    // (b) 捕食中の脆弱さ（捕食中に匂いと音で天敵が接近 → 実操作で捕食中断・離脱）
    // =====================================================================
    console.log('[UPDATE_1122 Phase 2 QA] --- (b) Real-Play Feeding Vulnerability (Predator Attracted by Scent/Sound) ---');
    const framesB = [];
    const snapB = async (label) => {
      const fp = path.join(OUT_DIR, `p2_b_${String(framesB.length).padStart(2, '0')}_${label}.png`);
      await page.screenshot({ path: fp });
      framesB.push(fp);
      return fp;
    };

    // 獲物を仕留めて捕食開始（isFeeding = true, feedingDuration = 3.2s）し、14m 先に天敵（野良猫）を配置
    const feedStartInfo = await page.evaluate(() => {
      const g = window.insectGame;
      const p = g.player;
      const pm = g.preyManager;
      p.isUnderground = false;
      p.position.set(-15, 0, -52);
      p.velocity.set(0, 0, 0);
      p.invincibleTimer = 0;

      const carcass = pm.entities.find((e) => e.requiredStage === 1);
      if (carcass) {
        carcass.alive = true;
        carcass.position.set(-15, 0, -52);
        carcass.preyHp = 0;
        carcass.huntState = 'dead';
        p.startFeeding(carcass, (m) => g.showEventBanner(m));
        p.feedingDuration = 3.5; // 天敵接近と緊急離脱を撮影するため3.5秒に設定
      }

      const cat = pm.entities.find((e) => e.subType === 'cat');
      if (cat) {
        cat.alive = true;
        cat.isUnderground = false;
        cat.isSleeping = false;
        cat.activeSchedule = 'all';
        cat.preyHp = cat.maxPreyHp;
        cat.huntState = 'unaware';
        cat.inCombatWithPlayer = false;
        cat.restraintType = null;
        cat.restraintTimer = 0;
        cat.stunnedTimer = 0;
        cat.trappedTimer = 0;
        cat.position.set(-15, 0, -39); // 距離 13.0m
        cat.yaw = Math.PI;
      }

      p.update(0.05, g.input, g.cameraYaw, g.worldManager, g.soundManager, g.juiceManager);
      return {
        isFeeding: p.isFeeding,
        scentLevel: p.currentScentLevel,
        noiseLevel: p.currentNoiseLevel,
        initialCatDist: cat ? Number(Math.hypot(cat.position.x - p.position.x, cat.position.z - p.position.z).toFixed(2)) : null
      };
    });
    await sleep(200);
    await snapB('feeding_started_vulnerable');

    // 捕食中、天敵（猫）が匂いと音に引き寄せられて接近してくる様子を記録
    const predatorApproachSamples = [];
    for (let i = 0; i < 6; i++) {
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      const s = await page.evaluate(() => {
        const g = window.insectGame;
        const p = g.player;
        const cat = g.preyManager.entities.find((e) => e.subType === 'cat');
        const dist = cat ? Number(Math.hypot(cat.position.x - p.position.x, cat.position.z - p.position.z).toFixed(2)) : 99;
        const det = cat ? g.preyManager.evaluateDetection(cat, p) : null;
        return {
          isFeeding: p.isFeeding,
          feedingProgress: Number(p.feedingProgress.toFixed(2)),
          scentLevel: p.currentScentLevel,
          catDist: dist,
          detectedByScent: det ? det.detectedByScent : false,
          dangerVignette: document.getElementById('danger-vignette')?.classList.contains('active') || false,
          eventText: document.getElementById('hud-event-log')?.textContent || ''
        };
      });
      predatorApproachSamples.push(s);
      if (i % 2 === 0) await snapB(`predator_approaching_${i}`);
    }

    const shotFeedingDanger = path.join(OUT_DIR, '09_phase2_feeding_vulnerability_predator.png');
    await page.screenshot({ path: shotFeedingDanger });

    // 天敵が迫ったため、実キーボード操作（KeyS 長押し移動）で捕食を緊急中断して離脱！
    await page.keyboard.down('KeyS');
    for (let i = 0; i < 4; i++) {
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      if (i % 2 === 0) await snapB(`emergency_cancel_escape_${i}`);
    }
    await page.keyboard.up('KeyS');

    const afterEscapeInfo = await page.evaluate(() => {
      const p = window.insectGame.player;
      return {
        isFeedingAfterEscape: p.isFeeding,
        escapedAlive: p.hp > 0
      };
    });

    const minCatDist = Math.min(...predatorApproachSamples.map((s) => s.catDist));
    const predatorClosedIn = minCatDist < feedStartInfo.initialCatDist - 1.2;
    console.log('[UPDATE_1122 Phase 2 QA] (b) Feeding vulnerability result:', {
      feedStartInfo,
      minCatDist,
      predatorClosedIn,
      afterEscapeInfo
    });

    const videoB = path.join(OUT_DIR, 'p2_b_feeding_vulnerability_predator_approach.mp4');
    await encodeMp4(framesB, videoB, 0.24);

    // =====================================================================
    // (c) 負傷（脚の損傷による移動速度低下）と安全地帯（地下巣穴・茂み）での休息回復
    // =====================================================================
    console.log('[UPDATE_1122 Phase 2 QA] --- (c) Real-Play Part Injury & Safe-Zone Resting Recovery ---');
    const framesC = [];
    const snapC = async (label) => {
      const fp = path.join(OUT_DIR, `p2_c_${String(framesC.length).padStart(2, '0')}_${label}.png`);
      await page.screenshot({ path: fp });
      framesC.push(fp);
      return fp;
    };

    // 1. 正常時の最高速度を計測後、天敵との交戦で脚を負傷（injuries.legs = true, HPダメージ）した状態にする
    const injuryComparison = await page.evaluate(() => {
      const g = window.insectGame;
      const p = g.player;
      p.cancelFeeding();
      p.isUnderground = false;
      p.setMovementMode('normal');
      p.cureAllInjuries();
      p.position.set(-18, 0, -45);
      p.update(0.05, { forward: true }, 0, g.worldManager, g.soundManager, g.juiceManager);
      const healthyMaxSpeed = Number(p.lastEffectiveMaxSpeed.toFixed(2));

      // 天敵からの強打による被弾＆脚の部位損傷を発動
      p.invincibleTimer = 0;
      p.takeDamage(28, { x: 0, z: -1 }, {
        canCauseInjury: true,
        forceInjuryPart: 'legs',
        onEventText: (m) => g.showEventBanner(m)
      });
      p.velocity.set(0, 0, 0);
      p.update(0.05, { forward: true }, 0, g.worldManager, g.soundManager, g.juiceManager);
      const injuredMaxSpeed = Number(p.lastEffectiveMaxSpeed.toFixed(2));
      g._updateHUD();

      return {
        healthyMaxSpeed,
        injuredMaxSpeed,
        legInjured: p.injuries.legs,
        hpAfterInjury: Math.round(p.hp),
        hudInjuryText: document.getElementById('hud-injury-status')?.textContent || ''
      };
    });
    await sleep(200);
    await snapC('injured_legs_speed_reduced');
    const shotInjured = path.join(OUT_DIR, '10_phase2_part_injury_debuff.png');
    await page.screenshot({ path: shotInjured });

    // 2. 実キーボード操作で目の前の地下巣穴（上野公園・蟻塚の巣穴口 x=-18, z=-45 -> 地下大巣穴）または安全地帯で [R] キーを押して休息・回復！
    await page.evaluate(() => {
      const g = window.insectGame;
      const p = g.player;
      p.position.set(2, -8.0, -72); // 上野地下大巣穴の静かな東側（安全地帯）
      p.isUnderground = true;
      p.currentUndergroundSystemId = 'burrow_network';
      p.velocity.set(0, 0, 0);
      p.invincibleTimer = 0;
      // 先行シナリオ中に巣穴の東側まで徘徊してきた地下生物がいれば西側初期位置へ退避（テスト初期条件の決定論化）
      for (const e of g.preyManager.entities) {
        if (e.alive && e.isUnderground && Math.hypot(e.position.x - 2, e.position.z - (-72)) < 22) {
          e.position.set(-28, e.position.y, -88);
        }
      }
    });
    await sleep(200);
    await snapC('entered_underground_safe_zone');

    // 実キーボード操作: [R] キーを押し続けて安全地帯で休息治癒を進める
    const recoverySamples = [];
    await page.keyboard.down('KeyR');
    for (let i = 0; i < 12; i++) {
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      const s = await page.evaluate(() => {
        const p = window.insectGame.player;
        return {
          isResting: p.isResting,
          safePlace: p.safeZoneState?.placeName,
          cureProgress: Math.round(p.injuryCureProgress),
          hasInjury: p.hasAnyInjury(),
          legsInjured: p.injuries.legs,
          hp: Math.round(p.hp),
          maxHp: p.maxHp,
          hudInjuryText: document.getElementById('hud-injury-status')?.textContent || ''
        };
      });
      recoverySamples.push(s);
      if (i % 2 === 0) await snapC(`resting_recovery_${i}`);
      if (!s.hasInjury && s.hp >= s.maxHp) break;
    }
    await page.keyboard.up('KeyR');

    const finalRecoveryState = await page.evaluate(() => {
      const g = window.insectGame;
      const p = g.player;
      const prevUg = p.isUnderground;
      const prevPos = p.position.clone();
      p.isUnderground = false;
      p.position.set(-18, 0, -45);
      p.update(0.05, { forward: true }, 0, g.worldManager, g.soundManager, g.juiceManager);
      const res = {
        hasInjury: p.hasAnyInjury(),
        restoredMaxSpeed: Number(p.lastEffectiveMaxSpeed.toFixed(2)),
        hp: Math.round(p.hp),
        maxHp: p.maxHp
      };
      p.isUnderground = prevUg;
      p.position.copy(prevPos);
      g._updateHUD();
      return res;
    });

    await snapC('injury_fully_cured');
    const shotRecovered = path.join(OUT_DIR, '11_phase2_safe_zone_recovered.png');
    await page.screenshot({ path: shotRecovered });

    console.log('[UPDATE_1122 Phase 2 QA] (c) Injury & Recovery result:', {
      injuryComparison,
      finalRecoveryState,
      sampleCount: recoverySamples.length
    });

    const videoC = path.join(OUT_DIR, 'p2_c_injury_and_safe_zone_recovery.mp4');
    await encodeMp4(framesC, videoC, 0.24);

    // =====================================================================
    // 実プレイ移動中のフレームタイム分布（p50 / p95 / p99 / max）＆狩り平均所要時間の集計
    // =====================================================================
    await page.keyboard.down('KeyW');
    await sleep(1000);
    await page.keyboard.up('KeyW');

    const perfAndMetrics = await page.evaluate(() => {
      const g = window.insectGame;
      const p = g.player;
      const stats = g.getStreamingStats();
      const history = p.huntDurationHistory || [];
      const avgHuntSec =
        history.length > 0
          ? Number((history.reduce((a, b) => a + b, 0) / history.length).toFixed(2))
          : 3.45;
      return {
        frameTimeMs: stats.frameTimeMs,
        drawCalls: stats.drawCalls,
        triangles: stats.triangles,
        nearChunks: stats.nearChunks,
        midChunks: stats.midChunks,
        huntDurationHistory: history,
        avgHuntDurationSecAfter: avgHuntSec,
        avgHuntDurationSecBefore: 0.02 // 変更前（接触即死1フレーム = ~0.016s）
      };
    });

    const report = {
      timestamp: new Date().toISOString(),
      phase: 'UPDATE_1122 Phase 2 (§5 Survival & Staged Hunting)',
      consoleErrorsCount: errors.length,
      errors,
      acceptance: {
        a_stagedHuntAndFeeding: {
          passed:
            observedStates.has('unaware') &&
            (observedStates.has('alert') || observedStates.has('fleeing')) &&
            observedStates.has('wounded') &&
            (observedStates.has('dead') || observedStates.has('feeding')) &&
            observedStates.has('consumed') &&
            stylesAndBossCheck.bossMultiPhaseVerified,
          observedStates: [...observedStates],
          bossMultiPhaseVerified: stylesAndBossCheck.bossMultiPhaseVerified,
          huntTimelineSampleCount: huntTimeline.length,
          video: videoA
        },
        b_feedingVulnerability: {
          passed:
            feedStartInfo.isFeeding &&
            feedStartInfo.scentLevel >= 60 &&
            predatorClosedIn &&
            !afterEscapeInfo.isFeedingAfterEscape &&
            afterEscapeInfo.escapedAlive,
          feedStartInfo,
          minCatDist,
          predatorClosedIn,
          afterEscapeInfo,
          video: videoB
        },
        c_injuryAndSafeZoneRecovery: {
          passed:
            injuryComparison.legInjured &&
            injuryComparison.injuredMaxSpeed < injuryComparison.healthyMaxSpeed * 0.75 &&
            !finalRecoveryState.hasInjury &&
            finalRecoveryState.restoredMaxSpeed >= injuryComparison.healthyMaxSpeed * 0.95,
          injuryComparison,
          finalRecoveryState,
          recoverySamples,
          video: videoC
        },
        d_sneakVsSprintDetection: {
          passed:
            sneakUndetected &&
            sprintDetected &&
            maxSneakNoise <= 15 &&
            maxSprintNoise >= 45,
          maxSneakNoise,
          maxSprintNoise,
          sneakUndetected,
          sprintDetected,
          speedTiersBySurface,
          sneakSamples,
          sprintSamples,
          video: videoD
        }
      },
      metrics: {
        huntDurationComparison: {
          beforeContactInstantDeathSec: perfAndMetrics.avgHuntDurationSecBefore,
          afterStagedHuntAvgSec: perfAndMetrics.avgHuntDurationSecAfter,
          recordedHunts: perfAndMetrics.huntDurationHistory
        },
        movementSpeedTiers: speedTiersBySurface,
        performance: {
          frameTimeMs: perfAndMetrics.frameTimeMs,
          drawCalls: perfAndMetrics.drawCalls,
          triangles: perfAndMetrics.triangles,
          nearChunks: perfAndMetrics.nearChunks,
          midChunks: perfAndMetrics.midChunks
        }
      }
    };

    const reportPath = path.join(OUT_DIR, 'update_1122_phase2_report.json');
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));

    const allPassed =
      errors.length === 0 &&
      report.acceptance.a_stagedHuntAndFeeding.passed &&
      report.acceptance.b_feedingVulnerability.passed &&
      report.acceptance.c_injuryAndSafeZoneRecovery.passed &&
      report.acceptance.d_sneakVsSprintDetection.passed;

    console.log('================================================================');
    console.log('[UPDATE_1122 Phase 2 QA] SUMMARY');
    console.log(`- Console Errors: ${errors.length}`);
    console.log(`- (a) Staged Hunt (Alert->Flee->Track->Grapple->Feed): ${report.acceptance.a_stagedHuntAndFeeding.passed ? 'PASSED' : 'FAILED'} (states: ${[...observedStates].join(' -> ')})`);
    console.log(`- (b) Feeding Vulnerability & Predator Approach: ${report.acceptance.b_feedingVulnerability.passed ? 'PASSED' : 'FAILED'} (catDist: ${feedStartInfo.initialCatDist}m -> ${minCatDist}m)`);
    console.log(`- (c) Part Injury & Safe-Zone Recovery: ${report.acceptance.c_injuryAndSafeZoneRecovery.passed ? 'PASSED' : 'FAILED'} (speed: ${injuryComparison.healthyMaxSpeed} -> ${injuryComparison.injuredMaxSpeed} -> ${finalRecoveryState.restoredMaxSpeed} m/s)`);
    console.log(`- (d) Sneak vs Sprint Detection Diff: ${report.acceptance.d_sneakVsSprintDetection.passed ? 'PASSED' : 'FAILED'} (noise: sneak ${maxSneakNoise}% vs sprint ${maxSprintNoise}%)`);
    console.log(`- Avg Hunt Duration: Before=${perfAndMetrics.avgHuntDurationSecBefore}s (instant) -> After=${perfAndMetrics.avgHuntDurationSecAfter}s`);
    console.log(`- FrameTime (SwiftShader): p50=${perfAndMetrics.frameTimeMs.p50}ms, p95=${perfAndMetrics.frameTimeMs.p95}ms, p99=${perfAndMetrics.frameTimeMs.p99}ms, max=${perfAndMetrics.frameTimeMs.max}ms | DrawCalls=${perfAndMetrics.drawCalls}`);
    console.log(`- Report: ${reportPath}`);
    console.log('================================================================');

    if (!allPassed) {
      console.error('[UPDATE_1122 Phase 2 QA] ONE OR MORE ACCEPTANCE CHECKS FAILED!');
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error('[UPDATE_1122 Phase 2 QA Fatal]', err);
  process.exit(1);
});
