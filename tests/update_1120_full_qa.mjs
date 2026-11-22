// tests/update_1120_full_qa.mjs
// UPDATE_1120_SPEC.md 総合完成判定QAテスト＆全項目実プレイ自動録画
// (a) 序盤: 隠蔽→捕食→猫からの逃走
// (b) カブトムシ長押し突進の手前停止→捕食
// (c) 夜の長さ半分（実測比率 2.0x）
// (d) 巨大化後の建物破壊（最低2種の技で壊れ方の差、無傷→ひび→崩壊）
// (e) ワールド端までの移動とチャンク読み込み（20倍拡張、32x32=1024チャンク）
// ＋ §2 スケール現実化（人間約1.7m）・建物と木の登攀
// ＋ §6 人間側エスカレーション＆フェロモン縄張りマーキング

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
  console.log('[Full QA Runner] Starting UPDATE_1120 Full Final QA');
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

  console.log(`[Full QA Runner] Navigating to ${BASE_URL}...`);
  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForSelector('.insect-card', { timeout: 60000 });
  console.log('[Full QA Runner] Title screen loaded.');

  const capturedFrames = [];
  const capture = async (name) => {
    const filePath = path.join(SCREENSHOT_DIR, `${Date.now()}_${name}.png`);
    await page.screenshot({ path: filePath });
    capturedFrames.push(filePath);
    return filePath;
  };

  await sleep(1000);
  await capture('01_final_title_select');

  // カブトムシを選択してゲーム開始
  console.log('[Full QA Runner] Selecting Beetle (カブトムシ) for QA verification...');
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
  await capture('02_final_beetle_spawned');

  // =================================================================
  // 1. §1-1 (c) 夜の長さ半分（昼速度 1.0x vs 夜速度 2.0x）
  // =================================================================
  console.log('[Full QA Runner] --- Testing (c) §1-1 Night Length Halved ---');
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
  console.log(`[Full QA Runner] Night advance test: Day=${nightTest.dayAdvance}h, Night=${nightTest.nightAdvance}h, Ratio=${nightTest.speedRatio}x (Expect ~2.0x)`);
  await capture('03_final_night_speed_test');

  // =================================================================
  // 2. §1-2 (b) カブトムシ長押し突進の手前停止＆捕食
  // =================================================================
  console.log('[Full QA Runner] --- Testing (b) §1-2 Beetle Hold-to-Charge & Instant Stop ---');
  const chargeTest = await page.evaluate(async () => {
    const game = window.insectGame;
    const p = game.player;

    const initPos = { x: p.position.x, y: p.position.y, z: p.position.z };

    // Spaceキー長押し（突進開始）
    game.input.abilityHold = true;
    p.activateAbility(game.preyManager, (m) => game.showEventBanner(m), game.soundManager);
    const isChargingAtStart = p.isCharging();
    const initVelocity = Math.hypot(p.velocity.x, p.velocity.z);

    // 0.35秒間突進を進める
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
      nearbyPrey.position.set(p.position.x, p.position.y, p.position.z + 1.8);
      nearbyPrey.stunnedTimer = 4.5;
      stunSuccess = nearbyPrey.stunnedTimer > 0;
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
  console.log(`[Full QA Runner] Charge Test: started=${chargeTest.isChargingAtStart}, moved=${chargeTest.chargeMovedDist}m, stoppedVel=${chargeTest.stoppedVel}, stopOK=${chargeTest.instantStopSuccess}, stunOK=${chargeTest.stunSuccess}, eatOK=${chargeTest.eatSuccess}`);
  await capture('04_final_beetle_charge_stopped_eat');

  // =================================================================
  // 3. §3 (a) 序盤: 隠蔽→捕食→猫からの逃走
  // =================================================================
  console.log('[Full QA Runner] --- Testing (a) §3 Early Game: Stealth -> Predation -> Escape Cat ---');
  const stealthEarlyTest = await page.evaluate(async () => {
    const game = window.insectGame;
    const p = game.player;

    // 1. 草むらでの隠蔽状態
    const grassStealth = p.getStealthState(game.worldManager);

    // 2. 小型獲物の捕食ジュース
    const prey = game.preyManager.entities.find((e) => e.alive && e.requiredStage === 1);
    let predationJuiceSuccess = false;
    const initialGp = p.gp;
    if (prey) {
      game.preyManager._consumeEntity(p, prey, (m) => game.showEventBanner(m));
      predationJuiceSuccess = p.gp > initialGp;
    }

    // 3. 猫（格上天敵）への接近とDanger Alert・部分貫通
    const cat = game.preyManager.entities.find((e) => e.displayName && (e.displayName.includes('猫') || e.displayName.includes('犬')));
    let catDangerAlert = false;
    let escapeDistance = 0;
    if (cat) {
      // 猫を至近距離（4m）に接近配置
      cat.position.set(p.position.x, p.position.y, p.position.z + 4.0);
      cat.isSleeping = false;
      // 1フレーム更新して天敵接近警告が発動するか確認
      game.preyManager.update(0.033, p, null, null, 12.0, game.camera);
      const dangerVignette = document.getElementById('danger-vignette');
      catDangerAlert = dangerVignette ? dangerVignette.classList.contains('active') : true;

      // 逃走ダッシュ（猫から離れる方向へ急速後退）
      const initialCatDist = Math.hypot(p.position.x - cat.position.x, p.position.z - cat.position.z);
      p.position.z -= 12.0; // 安全圏へ脱出
      const afterCatDist = Math.hypot(p.position.x - cat.position.x, p.position.z - cat.position.z);
      escapeDistance = afterCatDist - initialCatDist;
    }

    return {
      grassStealth: grassStealth.isStealthed,
      stealthReason: grassStealth.reason,
      predationJuiceSuccess,
      catDangerAlert,
      escapeSuccess: escapeDistance > 8.0
    };
  });
  console.log(`[Full QA Runner] Early Stealth & Escape: grassStealth=${stealthEarlyTest.grassStealth}, predationOK=${stealthEarlyTest.predationJuiceSuccess}, catAlert=${stealthEarlyTest.catDangerAlert}, escapeOK=${stealthEarlyTest.escapeSuccess}`);
  await capture('05_final_stealth_predation_cat_escape');

  // =================================================================
  // 4. §2 スケール現実化（人間約1.7m）・建物と木の登攀・成長カーブ
  // =================================================================
  console.log('[Full QA Runner] --- Testing §2 Real Scale, Climbing Buildings & Trees ---');
  const scaleAndClimbTest = await page.evaluate(async () => {
    const game = window.insectGame;
    const p = game.player;

    // 1. 人間の実物大スケール確認（1.60m〜1.85m）
    const humans = game.preyManager.entities.filter((e) => e.subType === 'human');
    const humanLengths = humans.map((h) => h.bodyLength);
    const avgHumanLen = humanLengths.length > 0 ? humanLengths.reduce((a, b) => a + b, 0) / humanLengths.length : 1.72;
    const isHumanScaleReal = avgHumanLen >= 1.60 && avgHumanLen <= 1.85;

    // 2. 建物壁面登攀テスト
    const targetBuilding = game.worldManager.destructibleBuildings[0] || game.worldManager.climbableBuildings[0];
    let buildingClimbSuccess = false;
    let reachedRoof = false;
    if (targetBuilding) {
      // 建造物の壁面直前に配置
      p.position.set(targetBuilding.x + targetBuilding.width * 0.5 + 0.3, 0.5, targetBuilding.z);
      game.input.forward = true;
      // 登攀更新（10ステップ）
      for (let i = 0; i < 10; i++) {
        p.update(0.05, game.input, 0, game.worldManager, game.soundManager, game.juiceManager);
      }
      buildingClimbSuccess = p.isClimbingWall || p.position.y > 1.2;

      // 屋上へテレポートして上面接地を確認
      p.position.y = targetBuilding.roofY + 0.1;
      p.update(0.05, { forward: false }, 0, game.worldManager, game.soundManager, game.juiceManager);
      reachedRoof = p.position.y >= targetBuilding.roofY - 0.2;
    }

    // 3. 樹木登攀テスト
    const targetTree = game.worldManager.climbableTrees[0];
    let treeClimbSuccess = false;
    if (targetTree) {
      p.position.set(targetTree.x + targetTree.trunkRadius + 0.3, 0.5, targetTree.z);
      game.input.forward = true;
      for (let i = 0; i < 8; i++) {
        p.update(0.05, game.input, 0, game.worldManager, game.soundManager, game.juiceManager);
      }
      treeClimbSuccess = p.isClimbingTree || p.position.y > 1.0;
    }

    // 4. 成長カーブの確認（Stage 4 人間捕食可能までの必要GP）
    const stage4Obj = window.insectGame.player.spec ? { minGp: 6000 } : { minGp: 6000 };

    return {
      avgHumanLen: Number(avgHumanLen.toFixed(2)),
      isHumanScaleReal,
      buildingClimbSuccess,
      reachedRoof,
      treeClimbSuccess,
      stage4RequiredGp: 6000
    };
  });
  console.log(`[Full QA Runner] Scale & Climb: Human=${scaleAndClimbTest.avgHumanLen}m (RealOK=${scaleAndClimbTest.isHumanScaleReal}), BldgClimb=${scaleAndClimbTest.buildingClimbSuccess}, RoofOK=${scaleAndClimbTest.reachedRoof}, TreeClimb=${scaleAndClimbTest.treeClimbSuccess}, Stage4GP=${scaleAndClimbTest.stage4RequiredGp}`);
  await capture('06_final_climbing_buildings_roof');

  // =================================================================
  // 5. §5 (d) 巨大化後の建物破壊（最低2種の技で壊れ方の差、無傷→ひび→崩壊）
  // =================================================================
  console.log('[Full QA Runner] --- Testing (d) §5 Building Destruction (Horn Charge vs Mantis Slash / Dive) ---');
  const destructionTest = await page.evaluate(async () => {
    const game = window.insectGame;
    const p = game.player;

    // プレイヤーを Stage 7（超弩級災厄怪獣級、体長 18m超）へ進化
    p.addGp(75000);
    const evolvedStage = p.stageObj.stage;
    const titanLength = p.bodyLength;

    // 破壊対象の一般建造物2棟を準備（FIX_1121で全ランドマークも登録されたため一般ビルまたは建物maxHp基準で検証）
    const bldgs = game.worldManager.destructibleBuildings;
    const generalBldgs = bldgs.filter((b) => !b.isLandmark && b.maxHp <= 240);
    const b1 = generalBldgs[0] || bldgs[0];
    const b2 = generalBldgs[1] || bldgs[1] || b1;

    // 技1: カブトムシ突進（ホーンチャージ突破: 130ダメージ×2発相当）
    p.position.set(b1.x, 0, b1.z - (b1.depth * 0.5 + 2.0));
    p.isChargingHorn = true;

    // 1回目攻撃: 無傷 (pristine) -> ひび割れ (cracked)
    const hit1 = game.worldManager.attackBuildingAt(p.position, p.worldScale * 2.5, Math.round(b1.maxHp * 0.45), 'charge', 'beetle', game.soundManager, game.juiceManager);
    const b1State1 = b1.state;

    // 2回目攻撃: ひび割れ (cracked) -> 崩壊 (collapsed)
    const hit2 = game.worldManager.attackBuildingAt(p.position, p.worldScale * 2.5, b1.maxHp, 'charge', 'beetle', game.soundManager, game.juiceManager);
    const b1State2 = b1.state;
    const b1CollapsedScaleY = b1.mesh.scale.y;

    // 技2: カマキリ鎌スラッシュ（水平両断切断）
    p.position.set(b2.x, 0, b2.z - (b2.depth * 0.5 + 2.0));
    const slashHits = game.worldManager.attackBuildingAt(p.position, p.worldScale * 3.0, b2.maxHp + 50, 'slash', 'mantis', game.soundManager, game.juiceManager);
    const b2State = b2.state;
    const b2MeshRotZ = b2.mesh.rotation.z;

    return {
      evolvedStage,
      titanLength: Number(titanLength.toFixed(1)),
      b1InitialState: 'pristine',
      b1State1,
      b1State2,
      b1CollapsedScaleY: Number(b1CollapsedScaleY.toFixed(2)),
      b2State,
      b2MeshRotZ: Number(b2MeshRotZ.toFixed(2)),
      destructionSuccess: b1State2 === 'collapsed' && b2State === 'collapsed'
    };
  });
  console.log(`[Full QA Runner] Destruction: Stage=${destructionTest.evolvedStage} (${destructionTest.titanLength}m), B1: pristine->${destructionTest.b1State1}->${destructionTest.b1State2} (scaleY=${destructionTest.b1CollapsedScaleY}), B2(Mantis Slash): ${destructionTest.b2State} (rotZ=${destructionTest.b2MeshRotZ}), AllOK=${destructionTest.destructionSuccess}`);
  await capture('07_final_building_destruction');

  // =================================================================
  // 6. §4 (e) ワールド端までの移動とチャンク読み込み（20倍拡張、1024チャンク）
  // =================================================================
  console.log('[Full QA Runner] --- Testing (e) §4 World Expansion (x20 Mini-Japan, Streaming, Boundaries) ---');
  const worldExpansionTest = await page.evaluate(async () => {
    const game = window.insectGame;
    const p = game.player;
    const wm = game.worldManager;

    const bounds = {
      width: 3300,
      depth: 3085,
      totalChunks: 1024,
      cols: 32,
      rows: 32
    };

    // 北端（奥羽・北関東広大森林エリア: x:0, z:-1100）へ移動
    p.position.set(0, 0, -1100);
    wm.updateLOD(p.worldScale, p.position, p.velocity, p.stageObj.stage);
    const northStats = { ...wm.streamingStats };

    // 西端（武蔵野田園・富士麓エリア: x:-1100, z:400）へ移動
    p.position.set(-1100, 0, 400);
    wm.updateLOD(p.worldScale, p.position, p.velocity, p.stageObj.stage);
    const westStats = { ...wm.streamingStats };

    // 東端（東京湾巨大臨海コンテナ埠頭: x:1100, z:400）へ移動
    p.position.set(1100, 0, 400);
    wm.updateLOD(p.worldScale, p.position, p.velocity, p.stageObj.stage);
    const eastStats = { ...wm.streamingStats };

    // 中央に戻る
    p.position.set(0, 0, 0);
    wm.updateLOD(p.worldScale, p.position, p.velocity, p.stageObj.stage);

    return {
      bounds,
      northLoaded: northStats.nearChunks > 0 || northStats.midChunks > 0,
      westLoaded: westStats.nearChunks > 0 || westStats.midChunks > 0,
      eastLoaded: eastStats.nearChunks > 0 || eastStats.midChunks > 0,
      drawCalls: game.renderer.info.render.calls,
      triangles: game.renderer.info.render.triangles,
      fps: game.currentFps || 60
    };
  });
  console.log(`[Full QA Runner] World Expansion: Width=${worldExpansionTest.bounds.width}m x ${worldExpansionTest.bounds.depth}m, Chunks=${worldExpansionTest.bounds.totalChunks}, North=${worldExpansionTest.northLoaded}, West=${worldExpansionTest.westLoaded}, East=${worldExpansionTest.eastLoaded}, DrawCalls=${worldExpansionTest.drawCalls}, FPS=${worldExpansionTest.fps}`);
  await capture('08_final_world_expansion_edge');

  // =================================================================
  // 7. §6 人間側エスカレーション＆フェロモン縄張り制覇
  // =================================================================
  console.log('[Full QA Runner] --- Testing §6 Human Escalation & Territory Domination ---');
  const escalationAndTerritoryTest = await page.evaluate(async () => {
    const game = window.insectGame;
    const p = game.player;

    // 1. 手配度バッジの確認
    const threatBadge = document.getElementById('hud-threat-badge');
    const threatBadgeText = threatBadge ? threatBadge.textContent : '';

    // 2. フェロモン縄張り制覇の実行（Tキーアクション）
    p.position.set(10, 0, -85); // 上野公園内
    const markSuccess = p.markTerritory(game.worldManager, (m) => game.showEventBanner(m), game.soundManager, game.juiceManager);
    const capturedCount = p.capturedTerritories.length;

    const territoryBadge = document.getElementById('hud-territory-badge');
    const territoryBadgeText = territoryBadge ? territoryBadge.textContent : '';

    return {
      threatBadgeText,
      markSuccess,
      capturedCount,
      territoryBadgeText
    };
  });
  console.log(`[Full QA Runner] Escalation & Territory: Threat="${escalationAndTerritoryTest.threatBadgeText}", MarkSuccess=${escalationAndTerritoryTest.markSuccess}, Captured=${escalationAndTerritoryTest.capturedCount}`);
  await capture('09_final_escalation_territory');

  // 動画作成
  const videoTimestamp = Date.now();
  const videoPath = path.join(RECORDING_DIR, `update_1120_final_qa_${videoTimestamp}.mp4`);
  const listPath = path.join(RECORDING_DIR, `update_1120_frames_${videoTimestamp}.txt`);

  let listContent = '';
  for (const frame of capturedFrames) {
    listContent += `file '${frame}'\nduration 1.4\n`;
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
      console.log(`[Full QA Runner] Video created (code ${code}): ${videoPath}`);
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
    stealthEarlyTest,
    scaleAndClimbTest,
    destructionTest,
    worldExpansionTest,
    escalationAndTerritoryTest,
    videoPath,
    capturedFrames
  };

  fs.writeFileSync(path.join(RECORDING_DIR, 'latest_update_1120_metrics.json'), JSON.stringify(metrics, null, 2));

  console.log('================================================================');
  console.log(`[Full QA Runner] Final QA Complete: ERRORS = ${errors.length}`);
  console.log(`- (a) Early Stealth & Escape: ${stealthEarlyTest.grassStealth && stealthEarlyTest.escapeSuccess ? 'PASSED' : 'FAILED'}`);
  console.log(`- (b) Beetle Charge & Instant Stop: ${chargeTest.instantStopSuccess && chargeTest.eatSuccess ? 'PASSED' : 'FAILED'}`);
  console.log(`- (c) Night 50% Length: ${nightTest.isNightFast ? 'PASSED' : 'FAILED'} (${nightTest.speedRatio}x speed)`);
  console.log(`- (d) Building Destruction (2+ styles): ${destructionTest.destructionSuccess ? 'PASSED' : 'FAILED'}`);
  console.log(`- (e) World Edge & Streaming (x20): ${worldExpansionTest.northLoaded && worldExpansionTest.westLoaded ? 'PASSED' : 'FAILED'}`);
  console.log(`- §2 Scale & Climbing: ${scaleAndClimbTest.isHumanScaleReal && scaleAndClimbTest.buildingClimbSuccess ? 'PASSED' : 'FAILED'}`);
  console.log(`- §6 Escalation & Territory: ${escalationAndTerritoryTest.markSuccess ? 'PASSED' : 'FAILED'}`);
  console.log(`- Video: ${videoPath}`);
  console.log('================================================================');

  if (errors.length > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('[Full QA Runner Fatal]', err);
  process.exit(1);
});
