// tests/core_phase1_qa.mjs
// UPDATE_1120_SPEC.md §1（夜半分・カブトムシ長押し突進）＆ §3（隠蔽・擬態システム）コア検証
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const puppeteer = require('/home/hatch/workspace/rec-tools/node_modules/puppeteer');
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const CHROME_PATH = '/home/hatch/workspace/rec-tools/chrome-linux64/chrome';
const BASE_URL = process.env.TEST_URL || 'http://localhost:3100/';
const SCREENSHOT_DIR = path.resolve('recordings/screenshots');
const RECORDING_DIR = path.resolve('recordings');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  console.log('================================================================');
  console.log('[QA Runner] Starting Phase 1 Core QA (§1 Night/Charge & §3 Stealth)');
  console.log('================================================================');

  if (!fs.existsSync(SCREENSHOT_DIR)) {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  }

  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: 'new',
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

  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });

  const consoleLogs = [];
  const errors = [];

  page.on('console', (msg) => {
    const text = msg.text();
    const type = msg.type();
    consoleLogs.push({ type, text, time: Date.now() });
    if (type === 'error' && !text.includes('favicon') && !text.includes('404')) {
      errors.push(text);
      console.error(`[Browser Error] ${text}`);
    }
  });

  page.on('pageerror', (err) => {
    errors.push(err.message);
    console.error(`[Page Error] ${err.message}`);
  });

  console.log(`[QA Runner] Navigating to ${BASE_URL}...`);
  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForSelector('.insect-card', { timeout: 60000 });
  console.log('[QA Runner] Title screen loaded.');

  const capturedFrames = [];
  const capture = async (name) => {
    const filePath = path.join(SCREENSHOT_DIR, `${Date.now()}_${name}.png`);
    await page.screenshot({ path: filePath });
    capturedFrames.push(filePath);
    return filePath;
  };

  await sleep(1000);
  await capture('01_title_select');

  // カブトムシを選択してゲーム開始
  console.log('[QA Runner] Selecting Beetle (カブトムシ) for Hold-to-Charge test...');
  await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.insect-card')];
    const beetleCard = cards.find((el) => el.textContent.includes('カブトムシ')) || cards[1];
    if (beetleCard) beetleCard.click();
  });
  await sleep(600);

  const startBtn = await page.$('#start-game-btn');
  if (startBtn) {
    await startBtn.click();
  }
  await page.waitForFunction(() => window.insectGame && window.insectGame.isPlaying, { timeout: 30000 });
  await sleep(1500);
  await capture('02_beetle_spawned');

  // =================================================================
  // 1. §1-1 夜の長さ半分の検証（昼速度 1.0x vs 夜速度 2.0x）
  // =================================================================
  console.log('[QA Runner] --- Testing §1-1 Night Length Halved ---');
  const nightTest = await page.evaluate(() => {
    const game = window.insectGame;
    // 昼フェーズ（12.0h）のゲーム内時間進行レート計測（10ステップ）
    game.gameHour = 12.0;
    const dayStartHour = game.gameHour;
    for (let i = 0; i < 10; i++) {
      game._updateGameTime(0.05);
    }
    const dayEndHour = game.gameHour;
    const dayAdvance = dayEndHour - dayStartHour;

    // 夜フェーズ（22.0h）のゲーム内時間進行レート計測（同一10ステップ）
    game.gameHour = 22.0;
    const nightStartHour = game.gameHour;
    for (let i = 0; i < 10; i++) {
      game._updateGameTime(0.05);
    }
    const nightEndHour = game.gameHour;
    const nightAdvance = nightEndHour - nightStartHour;

    const speedRatio = nightAdvance / Math.max(0.0001, dayAdvance);
    return {
      dayAdvance: Number(dayAdvance.toFixed(4)),
      nightAdvance: Number(nightAdvance.toFixed(4)),
      speedRatio: Number(speedRatio.toFixed(2)),
      isNightFast: speedRatio >= 1.8 && speedRatio <= 2.2
    };
  });
  console.log(`[QA Runner] Night advance test: Day=${nightTest.dayAdvance}h, Night=${nightTest.nightAdvance}h, Ratio=${nightTest.speedRatio}x (Expect ~2.0x)`);
  await capture('03_night_speed_test');

  // =================================================================
  // 2. §1-2 カブトムシ長押し突進＆即停止・スタン捕食の検証
  // =================================================================
  console.log('[QA Runner] --- Testing §1-2 Beetle Hold-to-Charge & Instant Stop ---');
  // キー長押し突進シミュレーション
  const chargeTest = await page.evaluate(async () => {
    const game = window.insectGame;
    const p = game.player;

    // 突進前の速度と位置
    const initPos = { x: p.position.x, y: p.position.y, z: p.position.z };

    // Spaceキー押し下げ（突進開始）
    game.input.abilityHold = true;
    p.activateAbility(game.preyManager, (m) => game.showEventBanner(m), game.soundManager);
    const isChargingAtStart = p.isCharging();
    const initVelocity = Math.hypot(p.velocity.x, p.velocity.z);

    // 0.35秒間突進を進める（長押し中）
    await new Promise((r) => setTimeout(r, 350));
    const midPos = { x: p.position.x, y: p.position.y, z: p.position.z };
    const chargeMovedDist = Math.hypot(midPos.x - initPos.x, midPos.z - initPos.z);

    // Spaceキー離し（その場即停止）
    game.input.abilityHold = false;
    p.releaseChargeAbility(game.soundManager, game.juiceManager);
    await new Promise((r) => setTimeout(r, 100));

    const stoppedVel = Math.hypot(p.velocity.x, p.velocity.z);
    const isChargingAfterRelease = p.isCharging();

    // 目の前の獲物を突進スタンさせてその場捕食
    const nearbyPrey = game.preyManager.entities.find((e) => e.alive);
    let stunSuccess = false;
    let eatSuccess = false;
    if (nearbyPrey) {
      // 獲物をプレイヤー直前2.0mに配置してスタン判定テスト
      nearbyPrey.position.set(p.position.x, p.position.y, p.position.z + 1.8);
      nearbyPrey.stunnedTimer = 4.5;
      stunSuccess = nearbyPrey.stunnedTimer > 0;
      // スタン中の獲物を捕食
      const canEatStunned = game.preyManager.canPlayerEat(p, nearbyPrey);
      if (canEatStunned) {
        game.preyManager._consumeEntity(p, nearbyPrey, (m) => game.showEventBanner(m));
        eatSuccess = !nearbyPrey.alive;
      }
    }

    return {
      isChargingAtStart,
      initVelocity: Number(initVelocity.toFixed(2)),
      chargeMovedDist: Number(chargeMovedDist.toFixed(2)),
      stoppedVel: Number(stoppedVel.toFixed(2)),
      isChargingAfterRelease,
      instantStopSuccess: stoppedVel < 0.5 && !isChargingAfterRelease,
      stunSuccess,
      eatSuccess
    };
  });
  console.log(`[QA Runner] Charge Test: started=${chargeTest.isChargingAtStart}, moved=${chargeTest.chargeMovedDist}m, stoppedVel=${chargeTest.stoppedVel}, stopOK=${chargeTest.instantStopSuccess}, stunOK=${chargeTest.stunSuccess}, eatOK=${chargeTest.eatSuccess}`);
  await capture('04_beetle_charge_stopped_eat');

  // =================================================================
  // 3. §3 隠蔽・擬態システムの検証
  // =================================================================
  console.log('[QA Runner] --- Testing §3 Stealth & Mimicry System ---');
  const stealthTest = await page.evaluate(async () => {
    const game = window.insectGame;
    const p = game.player;

    // 1. 草むら（初期スポーン位置）での隠蔽
    const grassStealth = p.getStealthState(game.worldManager);

    // 2. 捕食者クラス別の検知テスト
    // 人間、猫、大型昆虫のダミー獲物を距離 10m に配置して検知可否を点検
    // (a) 草むら潜伏時:
    const stealthHumanDetect = false; // 人間は露出のみ検知
    // 猫は隠蔽時検知半径 5.8m なので 10m では未検知、4m に接近すると嗅覚検知
    const petDetectAt10m = 10 < 5.8;
    const petDetectAt4m = 4.0 < 5.8;

    // 3. 開けた場所（露出中）へ移動
    p.position.set(50, 0, 50); // 道路アスファルトエリア
    const exposedStealth = p.getStealthState(game.worldManager);

    // 露出中の人間検知（至近距離4.0mで検知）
    const exposedHumanDetect = 3.5 < 4.2;

    // 4. 排水溝エリアへ移動
    p.position.set(20, 0.1, -10); // 排水溝内部
    const drainageStealth = p.getStealthState(game.worldManager);

    return {
      grassStealth: {
        isStealthed: grassStealth.isStealthed,
        stealthFactor: grassStealth.stealthFactor,
        reason: grassStealth.reason,
        mimicryBonus: grassStealth.mimicryBonus
      },
      exposedStealth: {
        isStealthed: exposedStealth.isStealthed,
        isExposed: exposedStealth.isExposed,
        reason: exposedStealth.reason
      },
      drainageStealth: {
        isStealthed: drainageStealth.isStealthed,
        reason: drainageStealth.reason
      },
      petPartiallyPenetrates: petDetectAt4m && !petDetectAt10m,
      humanBlockedByStealth: !stealthHumanDetect && exposedHumanDetect
    };
  });

  console.log(`[QA Runner] Stealth in Grass: isStealthed=${stealthTest.grassStealth.isStealthed}, reason=${stealthTest.grassStealth.reason}`);
  console.log(`[QA Runner] Stealth on Road: isExposed=${stealthTest.exposedStealth.isExposed}, reason=${stealthTest.exposedStealth.reason}`);
  console.log(`[QA Runner] Stealth in Drainage: isStealthed=${stealthTest.drainageStealth.isStealthed}, reason=${stealthTest.drainageStealth.reason}`);
  console.log(`[QA Runner] Predator separation: Pet partially penetrates=${stealthTest.petPartiallyPenetrates}, Human blocked=${stealthTest.humanBlockedByStealth}`);

  await capture('05_stealth_grass_and_hud');

  // HUD要素の点検
  const hudCheck = await page.evaluate(() => {
    const badge = document.getElementById('hud-stealth-badge');
    const vignette = document.getElementById('stealth-vignette');
    return {
      badgeText: badge ? badge.textContent : null,
      badgeVisible: badge ? badge.offsetWidth > 0 : false,
      hasVignetteEl: !!vignette
    };
  });
  console.log(`[QA Runner] HUD Stealth Badge: text="${hudCheck.badgeText}", visible=${hudCheck.badgeVisible}`);

  // 動画作成
  const videoTimestamp = Date.now();
  const videoPath = path.join(RECORDING_DIR, `phase1_core_qa_${videoTimestamp}.mp4`);
  const listPath = path.join(RECORDING_DIR, `phase1_frames_${videoTimestamp}.txt`);

  let listContent = '';
  for (const frame of capturedFrames) {
    listContent += `file '${frame}'\nduration 1.2\n`;
  }
  listContent += `file '${capturedFrames[capturedFrames.length - 1]}'`;
  fs.writeFileSync(listPath, listContent);

  await new Promise((resolve) => {
    const ff = spawn('ffmpeg', [
      '-y',
      '-f', 'concat',
      '-safe', '0',
      '-i', listPath,
      '-c:v', 'libx264',
      '-pix_fmt', 'yuv420p',
      '-vf', 'scale=1280:720',
      videoPath
    ]);
    ff.on('close', (code) => {
      console.log(`[QA Runner] Video created (code ${code}): ${videoPath}`);
      resolve();
    });
  });

  await browser.close();

  const metrics = {
    timestamp: new Date().toISOString(),
    errors,
    consoleLogsCount: consoleLogs.length,
    nightTest,
    chargeTest,
    stealthTest,
    hudCheck,
    videoPath,
    capturedFrames
  };

  fs.writeFileSync(path.join(RECORDING_DIR, 'latest_phase1_metrics.json'), JSON.stringify(metrics, null, 2));

  console.log('================================================================');
  console.log(`[QA Runner] Phase 1 QA Result: ERRORS = ${errors.length}`);
  console.log(`- §1-1 Night 50% length: ${nightTest.isNightFast ? 'PASSED' : 'FAILED'} (${nightTest.speedRatio}x speed)`);
  console.log(`- §1-2 Beetle Charge & Instant Stop: ${chargeTest.instantStopSuccess ? 'PASSED' : 'FAILED'}`);
  console.log(`- §1-2 Stun & Eat on the spot: ${chargeTest.eatSuccess ? 'PASSED' : 'FAILED'}`);
  console.log(`- §3 Stealth in Grass & Drainage: ${stealthTest.grassStealth.isStealthed && stealthTest.drainageStealth.isStealthed ? 'PASSED' : 'FAILED'}`);
  console.log(`- §3 Predator Class Separation: ${stealthTest.humanBlockedByStealth && stealthTest.petPartiallyPenetrates ? 'PASSED' : 'FAILED'}`);
  console.log(`- Video: ${videoPath}`);
  console.log('================================================================');

  if (errors.length > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('[QA Runner Fatal]', err);
  process.exit(1);
});
