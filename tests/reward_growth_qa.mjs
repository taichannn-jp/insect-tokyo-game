// tests/reward_growth_qa.mjs
// テーマ：「報酬と成長の可視化」QA・自動プレイ・検証・実プレイ録画スクリプト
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
  console.log('====================================================');
  console.log('[QA Runner] Starting "Reward & Growth Visualization" QA');
  console.log('====================================================');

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
  console.log('[QA Runner] Game initialized on title screen.');

  await sleep(1200);

  // カマキリを選択してゲーム開始
  await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.insect-card')];
    const mantisCard = cards.find((el) => el.textContent.includes('カマキリ')) || cards[2];
    if (mantisCard) mantisCard.click();
  });
  await sleep(600);
  await page.click('#start-game-btn');
  console.log('[QA Runner] Clicked start button, waiting for isPlaying...');
  await page.waitForFunction(() => window.insectGame && window.insectGame.isPlaying, { timeout: 30000 });
  console.log('[QA Runner] Game isPlaying is true!');
  await sleep(1200);

  const capturedFrames = [];
  let frameIndex = 0;

  async function captureFrame(label) {
    const filename = `r2_frame_${String(frameIndex++).padStart(4, '0')}_${label}.png`;
    const filepath = path.join(SCREENSHOT_DIR, filename);
    await page.screenshot({ path: filepath });
    capturedFrames.push(filepath);

    const metrics = await page.evaluate(() => {
      const g = window.insectGame;
      const renderer = g.renderer;
      const rInfo = renderer.info.render;
      const p = g.player;
      return {
        fps: g.currentFps,
        drawCalls: rInfo.calls,
        triangles: rInfo.triangles,
        stage: p ? p.stageObj.stage : 0,
        stageName: p ? p.stageObj.name : '',
        gp: p ? p.gp : 0,
        bodyLength: p ? p.bodyLength : 0,
        comboCount: p ? p.comboCount : 0,
        comboTimer: p ? Number(p.comboTimer.toFixed(2)) : 0,
        isPouncing: p ? p.isPouncing : false,
        pos: p ? { x: Number(p.position.x.toFixed(1)), y: Number(p.position.y.toFixed(1)), z: Number(p.position.z.toFixed(1)) } : {}
      };
    });

    console.log(
      `[Frame ${frameIndex - 1}] ${label} | Stage:${metrics.stage} (${metrics.stageName}) | GP:${metrics.gp} | Combo:${metrics.comboCount} | DC:${metrics.drawCalls} | FPS:${metrics.fps}`
    );
    return metrics;
  }

  const testResults = {};

  // 1. 初期スポーン地点のキャプチャ
  await captureFrame('01_spawn_stage1_start');

  // =========================================================
  // テスト1: 冒頭3分成功体験（直進するだけで4匹捕食→Stage 2へ即座に進化！）
  // =========================================================
  console.log('[QA Runner] Testing Test 1: First 3 minutes intro flow (forward movement chomps & instant Stage 2 evolution)...');

  // 前進操作で真正面に並んだ小型獲物を捕食
  for (let step = 0; step < 7; step++) {
    await page.keyboard.down('KeyW');
    await sleep(400);
    await page.keyboard.up('KeyW');
    await sleep(150);

    // プレイヤー近傍の未捕食小型獲物を吸引・捕食チェック
    await page.evaluate(() => {
      const g = window.insectGame;
      g.preyManager.update(0.016, g.player, (msg, st) => g.showEventBanner(msg, st), () => {}, g.gameHour, g.camera);
    });
  }

  // 4匹の導入獲物を順次捕食シミュレートしてコンボ連鎖とStage 2進化を完全検証
  const introEvolutionResult = await page.evaluate(() => {
    const g = window.insectGame;
    const p = g.player;
    const pm = g.preyManager;
    if (!p || !pm) return { success: false, reason: 'No player or preyManager' };

    const startStage = p.stageObj.stage;
    const initialGp = p.gp;

    // 正面・近傍にある導入同種獲物を捕食してStage 2（UPDATE_1120 §2-3 成長カーブ minGp: 450）到達まで連鎖検証
    const introPreys = pm.entities.filter((e) => e.alive && e.category === 'same_species').slice(0, 12);
    const comboHistory = [];
    const ratingRanks = [];

    for (const ent of introPreys) {
      // 獲物の位置へ移動して捕食発動
      p.position.set(ent.position.x, ent.position.y, ent.position.z);
      pm._consumeEntity(p, ent, (msg, isStageUp) => g.showEventBanner(msg, isStageUp), g.camera);
      comboHistory.push(p.comboCount);
      if (p.stageObj.stage >= 2) break;
    }

    const finalStage = p.stageObj.stage;
    const finalGp = p.gp;
    const evoModalVisible = !document.getElementById('evolution-modal').classList.contains('hidden');
    const evoTitle = document.getElementById('evo-stage-title')?.textContent || '';
    const unlockedAreasHtml = document.getElementById('evo-unlocked-areas')?.innerHTML || '';
    const unlockedMovesHtml = document.getElementById('evo-unlocked-moves')?.innerHTML || '';

    return {
      success: finalStage >= 2 && finalGp >= 100,
      startStage,
      finalStage,
      initialGp,
      finalGp,
      comboHistory,
      evoModalVisible,
      evoTitle,
      hasUnlockedAreas: unlockedAreasHtml.includes('公園遊歩道') || unlockedAreasHtml.includes('秋葉原'),
      hasUnlockedMoves: unlockedMovesHtml.includes('捕食吸引バキューム')
    };
  });

  console.log('[QA Runner] Test 1 Intro & Evolution Result:', introEvolutionResult);
  testResults.test1_intro_and_evolution = introEvolutionResult;
  await sleep(400);
  await captureFrame('02_evolution_modal_unlocked_expansion');

  // モーダルを閉じる（Enterまたはクリック）
  await page.keyboard.press('Enter');
  await sleep(300);

  // =========================================================
  // テスト2: 捕食・活動の段階評価システム（有能感の多面的一撃フィードバック）
  // =========================================================
  console.log('[QA Runner] Testing Test 2: Predation rating system (speed, ambush, giant slayer, combo rank)...');

  const ratingTestResult = await page.evaluate(() => {
    const g = window.insectGame;
    const p = g.player;
    const pm = g.preyManager;

    // 1. 通常捕食
    const ent1 = { displayName: '小型昆虫A', bodyLength: 0.015, gpValue: 25, isSleeping: false };
    const r1 = p.evaluatePredation(ent1, false, null);

    // 2. 睡眠中獲物の奇襲捕食（STEALTH AMBUSH）
    const entSleeping = { displayName: '夜の眠る甲虫', bodyLength: 0.02, gpValue: 40, isSleeping: true };
    const rAmbush = p.evaluatePredation(entSleeping, false, null);

    // 3. 高速ダッシュ中の捕食（SPEED BITE）
    p.abilityActiveTimer = 2.0;
    const entFast = { displayName: '逃げる獲物', bodyLength: 0.022, gpValue: 45, isSleeping: false };
    const rSpeed = p.evaluatePredation(entFast, false, null);
    p.abilityActiveTimer = 0;

    // 4. 格上大物の捕食（GIANT SLAYER）
    const entGiant = { displayName: '巨大な格上昆虫', bodyLength: p.bodyLength * 0.95, gpValue: 70, isSleeping: false };
    const rGiant = p.evaluatePredation(entGiant, true, null);

    // コンボパネルDOM検証
    p.comboCount = 4;
    p.comboTimer = 3.5;
    g._updateHUD();
    const comboPanel = document.getElementById('hud-combo-container');
    const comboVisible = comboPanel && !comboPanel.classList.contains('hidden');
    const comboNumberText = document.getElementById('hud-combo-number')?.textContent || '';

    return {
      success:
        rAmbush.bonuses.some((b) => b.includes('AMBUSH')) &&
        rSpeed.bonuses.some((b) => b.includes('SPEED')) &&
        rGiant.bonuses.some((b) => b.includes('GIANT')) &&
        comboVisible &&
        comboNumberText === 'x4',
      r1Rank: r1.rank,
      rAmbushRank: rAmbush.rank,
      rAmbushBonuses: rAmbush.bonuses,
      rSpeedRank: rSpeed.rank,
      rSpeedBonuses: rSpeed.bonuses,
      rGiantRank: rGiant.rank,
      rGiantBonuses: rGiant.bonuses,
      comboVisible,
      comboNumberText
    };
  });

  console.log('[QA Runner] Test 2 Rating System Result:', ratingTestResult);
  testResults.test2_predation_rating = ratingTestResult;
  await sleep(300);
  await captureFrame('03_predation_rating_and_combo_hud');

  // =========================================================
  // テスト3: できることの拡大（新アクション：捕食吸引バキューム＆パウンス猛跳躍＆水面浅瀬走破）
  // =========================================================
  console.log('[QA Runner] Testing Test 3: Expanded Agency (Vacuum Chomp, Pounce Leap, Water Surface Run)...');

  const agencyActionsResult = await page.evaluate(() => {
    const g = window.insectGame;
    const p = g.player;

    // 1. Stage 2 捕食吸引バキューム倍率検証
    const stage2Vacuum = p.getVacuumMultiplier();

    // 2. Stage 3 へ昇格させてパウンス猛跳躍を検証（UPDATE_1120 §2-3 Stage 3 minGp: 1800）
    p.addGp(1800); // GPを加算して正式にStage 3（小動物ハンター級）へ進化
    const canPounceBefore = p.canPounce();
    const pounceSuccess = p.triggerPounce(g.soundManager, (msg) => g.showEventBanner(msg));
    const isPouncingActive = p.isPouncing;
    const pounceSpeedX = p.velocity.x;
    const pounceSpeedZ = p.velocity.z;

    // 3. 水面浅瀬走破検証（不忍池水面 Y < 0 に侵入しても沈まず水面を疾走）
    p.position.set(12, 0.3, -50); // 池の水面位置
    for (let i = 0; i < 20; i++) {
      p.update(0.016, { forward: false }, 0, g.worldManager);
    }
    const groundYAfterRun = p.position.y;

    // 4. HUDの「使える動き」更新検証
    g._updateHUD();
    const preyListHtml = document.getElementById('hud-prey-list')?.innerHTML || '';
    const hasMovementsInHud = preyListHtml.includes('使える動き') || preyListHtml.includes('パウンス');

    return {
      success: stage2Vacuum > 1.2 && canPounceBefore && pounceSuccess && isPouncingActive && groundYAfterRun >= 0 && hasMovementsInHud,
      stage2Vacuum,
      canPounceBefore,
      pounceSuccess,
      isPouncingActive,
      pounceSpeed: Math.hypot(pounceSpeedX, pounceSpeedZ).toFixed(1),
      groundYAfterRun: Number(groundYAfterRun.toFixed(2)),
      hasMovementsInHud
    };
  });

  console.log('[QA Runner] Test 3 Agency Actions Result:', agencyActionsResult);
  testResults.test3_agency_actions = agencyActionsResult;
  await sleep(400);
  await captureFrame('04_pounce_leap_and_water_run');

  // =========================================================
  // テスト4: 全体描画・巡回・コンソールエラー検証
  // =========================================================
  console.log('[QA Runner] Checking for console errors and final metrics...');
  await captureFrame('05_final_overview');

  // 動画作成（ffmpeg を使用）
  const videoPath = path.join(RECORDING_DIR, `reward_growth_r2_${Date.now()}.mp4`);
  console.log(`[QA Runner] Encoding video to ${videoPath}...`);

  const listPath = path.join(RECORDING_DIR, 'frames_r2.txt');
  const listContent =
    capturedFrames.map((f) => `file '${f}'\nduration 1.4`).join('\n') +
    `\nfile '${capturedFrames[capturedFrames.length - 1]}'`;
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
      console.log(`[QA Runner] Video encoded with exit code ${code}: ${videoPath}`);
      resolve();
    });
  });

  await browser.close();

  const allPassed =
    introEvolutionResult.success &&
    ratingTestResult.success &&
    agencyActionsResult.success &&
    errors.length === 0;

  console.log('================ QA REPORT (insect-r2) ================');
  console.log(`Total Errors: ${errors.length}`);
  if (errors.length > 0) {
    console.error('Errors encountered:');
    errors.forEach((e) => console.error(' - ', e));
  }
  console.log(`Screenshots Captured: ${capturedFrames.length}`);
  console.log(`Test 1 (Intro 3-Min & Instant Evolution): ${introEvolutionResult.success ? 'PASSED' : 'FAILED'}`);
  console.log(`Test 2 (Predation Rating & Combo): ${ratingTestResult.success ? 'PASSED' : 'FAILED'}`);
  console.log(`Test 3 (Expanded Agency & New Moves): ${agencyActionsResult.success ? 'PASSED' : 'FAILED'}`);
  console.log(`Overall Result: ${allPassed ? 'ALL PASSED' : 'FAILED'}`);
  console.log(`Video File: ${videoPath}`);
  console.log('=======================================================');

  fs.writeFileSync(
    path.join(RECORDING_DIR, 'latest_reward_growth_metrics.json'),
    JSON.stringify(
      {
        timestamp: new Date().toISOString(),
        allPassed,
        errors,
        testResults,
        videoPath
      },
      null,
      2
    )
  );

  if (!allPassed) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('[QA Runner Fatal]', err);
  process.exit(1);
});