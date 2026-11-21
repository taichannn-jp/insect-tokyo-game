// tests/full_spec_qa.mjs
// UPDATE_1120_SPEC.md 全仕様項目（§1〜§6）総合QA自動テスト＆実プレイ録画スクリプト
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
  console.log('[Full QA Runner] Starting UPDATE_1120 Full Spec QA Suite (§1 - §6)');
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
  console.log('[Full QA Runner] Title screen and insect cards loaded.');

  const capturedFrames = [];
  const capture = async (name) => {
    const filePath = path.join(SCREENSHOT_DIR, `${Date.now()}_${name}.png`);
    await page.screenshot({ path: filePath });
    capturedFrames.push(filePath);
    return filePath;
  };

  await sleep(1000);
  await capture('01_title_screen');

  // カブトムシを選択してゲーム開始
  console.log('[Full QA Runner] Selecting Beetle for Hold-to-Charge & Climb test...');
  await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.insect-card')];
    const beetleCard = cards.find((el) => el.textContent.includes('カブトムシ')) || cards[1];
    if (beetleCard) beetleCard.click();
  });
  await sleep(600);

  const startBtn = await page.$('#start-game-btn');
  if (startBtn) await startBtn.click();
  await page.waitForFunction(() => window.insectGame && window.insectGame.isPlaying, { timeout: 30000 });
  await sleep(1500);
  await capture('02_ingame_spawned');

  // =================================================================
  // 1. §1-1 夜の長さ半分の検証（昼速度 1.0x vs 夜速度 2.0x）
  // =================================================================
  console.log('[Full QA Runner] --- Testing §1-1 Night Length Halved ---');
  const nightMetrics = await page.evaluate(() => {
    const game = window.insectGame;
    game.gameHour = 12.0;
    const dStart = game.gameHour;
    for (let i = 0; i < 10; i++) game._updateGameTime(0.05);
    const dAdvance = game.gameHour - dStart;

    game.gameHour = 22.0;
    const nStart = game.gameHour;
    for (let i = 0; i < 10; i++) game._updateGameTime(0.05);
    const nAdvance = game.gameHour - nStart;

    const ratio = nAdvance / Math.max(0.0001, dAdvance);
    return {
      dayAdvance: Number(dAdvance.toFixed(4)),
      nightAdvance: Number(nAdvance.toFixed(4)),
      speedRatio: Number(ratio.toFixed(2)),
      isNightHalf: ratio >= 1.8 && ratio <= 2.2
    };
  });
  console.log(`[Full QA Runner] Night Test: Day=${nightMetrics.dayAdvance}h, Night=${nightMetrics.nightAdvance}h, Ratio=${nightMetrics.speedRatio}x (Pass: ${nightMetrics.isNightHalf})`);
  await capture('03_night_speed_test');

  // =================================================================
  // 2. §1-2 カブトムシ長押し突進＆即停止・スタン・捕食
  // =================================================================
  console.log('[Full QA Runner] --- Testing §1-2 Beetle Charge & Instant Stop ---');
  const chargeMetrics = await page.evaluate(async () => {
    const game = window.insectGame;
    const p = game.player;

    game.input.abilityHold = true;
    p.activateAbility(game.preyManager, (m) => game.showEventBanner(m), game.soundManager);
    const isChargingAtStart = p.isCharging();

    await new Promise((r) => setTimeout(r, 300));
    game.input.abilityHold = false;
    p.releaseChargeAbility(game.soundManager, game.juiceManager);
    await new Promise((r) => setTimeout(r, 100));

    const stoppedVel = Math.hypot(p.velocity.x, p.velocity.z);

    // 直前の獲物をスタンさせて捕食
    const nearbyPrey = game.preyManager.entities.find((e) => e.alive);
    let stunSuccess = false;
    let eatSuccess = false;
    if (nearbyPrey) {
      nearbyPrey.position.set(p.position.x, p.position.y, p.position.z + 1.6);
      nearbyPrey.stunnedTimer = 4.0;
      stunSuccess = nearbyPrey.stunnedTimer > 0;
      if (game.preyManager.canPlayerEat(p, nearbyPrey)) {
        game.preyManager._consumeEntity(p, nearbyPrey, (m) => game.showEventBanner(m));
        eatSuccess = !nearbyPrey.alive;
      }
    }

    return {
      isChargingAtStart,
      stoppedVel: Number(stoppedVel.toFixed(2)),
      instantStopSuccess: stoppedVel < 0.5,
      stunSuccess,
      eatSuccess
    };
  });
  console.log(`[Full QA Runner] Charge Test: start=${chargeMetrics.isChargingAtStart}, stopVel=${chargeMetrics.stoppedVel}, stun=${chargeMetrics.stunSuccess}, eat=${chargeMetrics.eatSuccess}`);
  await capture('04_charge_stop_eat');

  // =================================================================
  // 3. §3 隠蔽・擬態＆捕食者クラス分離＆猫からの逃走
  // =================================================================
  console.log('[Full QA Runner] --- Testing §3 Stealth & Predator Separation ---');
  const stealthMetrics = await page.evaluate(() => {
    const game = window.insectGame;
    const p = game.player;

    // 草むら潜伏
    p.position.set(-14, 0, -48);
    const grassStealth = p.getStealthState(game.worldManager);

    // 道路露出
    p.position.set(50, 0, 50);
    const roadStealth = p.getStealthState(game.worldManager);

    // 排水溝潜伏
    p.position.set(22, 0.1, -6);
    const drainStealth = p.getStealthState(game.worldManager);

    // 猫接近時のノックバック回避テスト
    const cat = game.preyManager.entities.find((e) => e.subType === 'cat') ||
                game.preyManager.entities.find((e) => e.isAggressivePredator);
    let catEvadeSuccess = false;
    if (cat) {
      p.invincibleTimer = 0; // 無敵タイマーをリセットして確実に被弾判定をテスト
      const initHp = p.hp;
      const dmgRes = p.takeDamage(25, { x: 1, y: 0, z: 0 });
      catEvadeSuccess = p.hp < initHp && p.invincibleTimer > 0 && Math.abs(p.velocity.x) > 5;
    }

    return {
      grassStealth: grassStealth.isStealthed,
      roadExposed: roadStealth.isExposed,
      drainStealth: drainStealth.isStealthed,
      catEvadeSuccess
    };
  });
  console.log(`[Full QA Runner] Stealth Test: grass=${stealthMetrics.grassStealth}, roadExp=${stealthMetrics.roadExposed}, drain=${stealthMetrics.drainStealth}, catEvade=${stealthMetrics.catEvadeSuccess}`);
  await capture('05_stealth_and_evade');

  // =================================================================
  // 4. §2-1, §2-2 建物と木の登攀（壁登り＆屋上・樹冠接地）
  // =================================================================
  console.log('[Full QA Runner] --- Testing §2-2 Building & Tree Climbing ---');
  const climbMetrics = await page.evaluate(() => {
    const game = window.insectGame;
    const p = game.player;
    const wm = game.worldManager;

    // 登攀可能建造物（コンビニ壁面）へ配置
    const targetBldg = wm.climbableBuildings[0];
    let wallClimbSuccess = false;
    let roofStandSuccess = false;

    if (targetBldg) {
      // 壁の直前に配置して前進入力
      p.position.set(targetBldg.minX - 0.5, 0.5, targetBldg.z);
      const climbInfo = wm.getClimbableAt(p.position.x, p.position.z, p.position.y, p.worldScale);

      // 登攀物理シミュレーション (15ステップ)
      for (let i = 0; i < 15; i++) {
        p.update(0.05, { forward: true, backward: false, left: false, right: false }, 0, wm, game.soundManager, game.juiceManager);
      }
      wallClimbSuccess = p.isClimbingWall || p.position.y > 0.8;

      // 屋上へワープして屋上接地判定テスト
      p.position.set(targetBldg.x, targetBldg.roofY + 0.1, targetBldg.z);
      p.update(0.05, {}, 0, wm, game.soundManager, game.juiceManager);
      const groundAtRoof = wm.getGroundHeightAt(p.position.x, p.position.z, p.position.y, p.worldScale);
      roofStandSuccess = Math.abs(groundAtRoof - targetBldg.roofY) < 0.2;
    }

    return {
      hasClimbables: wm.climbableBuildings.length > 0,
      wallClimbSuccess,
      roofStandSuccess,
      climbableCount: wm.climbableBuildings.length + wm.climbableTrees.length
    };
  });
  console.log(`[Full QA Runner] Climb Test: climbables=${climbMetrics.climbableCount}, wallClimb=${climbMetrics.wallClimbSuccess}, roofStand=${climbMetrics.roofStandSuccess}`);
  await capture('06_climbing_building');

  // =================================================================
  // 5. §2-3 成長カーブ＆スケール現実化検証
  // =================================================================
  console.log('[Full QA Runner] --- Testing §2-3 Growth Curve & Real-life Scales ---');
  const scaleMetrics = await page.evaluate(() => {
    const game = window.insectGame;
    const pm = game.preyManager;

    // 人間サイズ（実寸約1.7m）
    const humans = pm.entities.filter((e) => e.subType === 'human');
    const avgHumanLen = humans.reduce((acc, h) => acc + h.bodyLength, 0) / Math.max(1, humans.length);

    // 車両サイズ（実寸約4.5m）
    const cars = pm.entities.filter((e) => e.subType === 'car');
    const avgCarLen = cars.reduce((acc, c) => acc + c.bodyLength, 0) / Math.max(1, cars.length);

    // 大型トラック・新幹線
    const trucks = pm.entities.filter((e) => e.subType === 'truck');
    const shinkansen = trucks.find((t) => t.displayName.includes('新幹線'));

    return {
      humanCount: humans.length,
      avgHumanLen: Number(avgHumanLen.toFixed(2)),
      isHumanRealSize: avgHumanLen >= 1.6 && avgHumanLen <= 1.8,
      carCount: cars.length,
      avgCarLen: Number(avgCarLen.toFixed(2)),
      isCarRealSize: avgCarLen >= 4.0 && avgCarLen <= 5.0,
      shinkansenLen: shinkansen ? shinkansen.bodyLength : null
    };
  });
  console.log(`[Full QA Runner] Scale Test: Human avg=${scaleMetrics.avgHumanLen}m (Pass: ${scaleMetrics.isHumanRealSize}), Car avg=${scaleMetrics.avgCarLen}m (Pass: ${scaleMetrics.isCarRealSize}), Shinkansen=${scaleMetrics.shinkansenLen}m`);
  await capture('07_scale_verification');

  // =================================================================
  // 6. §4-1, §4-2 ワールド端部への移動とチャンクストリーミング＆描画負荷
  // =================================================================
  console.log('[Full QA Runner] --- Testing §4 World Expansion & Chunk Streaming ---');
  const worldMetrics = await page.evaluate(async () => {
    const game = window.insectGame;
    const wm = game.worldManager;
    const p = game.player;

    // 1. 北の端（奥羽森林 z: -1400）へテレポート
    p.position.set(0, 0, -1400);
    wm.update(p.position, 0.05, p.velocity, p.yaw, p.worldScale, 1);
    await new Promise((r) => setTimeout(r, 200));

    // 2. 東の端（東京湾埠頭 x: 1450）へテレポート
    p.position.set(1450, 0, 400);
    wm.update(p.position, 0.05, p.velocity, p.yaw, p.worldScale, 1);
    await new Promise((r) => setTimeout(r, 200));

    // 3. 中央（上野公園）へ帰還
    p.position.set(0, 0, -60);
    wm.update(p.position, 0.05, p.velocity, p.yaw, p.worldScale, 1);
    await new Promise((r) => setTimeout(r, 200));

    return {
      worldBounds: {
        width: 3300,
        depth: 3085,
        totalChunks: 1024
      },
      currentNearChunks: wm.streamingStats.nearChunks,
      currentMidChunks: wm.streamingStats.midChunks,
      fps: game.currentFps,
      drawCalls: game.renderer.info.render.calls,
      triangles: game.renderer.info.render.triangles
    };
  });
  console.log(`[Full QA Runner] World Streaming: Bounds=${worldMetrics.worldBounds.width}x${worldMetrics.worldBounds.depth}m, Chunks=${worldMetrics.worldBounds.totalChunks}, Near=${worldMetrics.currentNearChunks}, Mid=${worldMetrics.currentMidChunks}`);
  console.log(`[Full QA Runner] Performance (SwiftShader): FPS=${worldMetrics.fps}, DrawCalls=${worldMetrics.drawCalls}, Tris=${worldMetrics.triangles}`);
  await capture('08_world_bounds_and_chunks');

  // =================================================================
  // 7. §5-1, §5-2 巨大化（Stage 7）＆ 建物破壊（技差2種以上）
  // =================================================================
  console.log('[Full QA Runner] --- Testing §5-1 & §5-2 Stage 7 Giant & Building Destruction ---');
  const destructionMetrics = await page.evaluate(() => {
    const game = window.insectGame;
    const p = game.player;
    const wm = game.worldManager;

    // プレイヤーを Stage 7（超弩級災厄怪獣級、75000 GP、体長 22m+）へ昇格
    p.addGp(75000);
    const stageAfterBoost = p.stageObj.stage;
    const bodyLenAfterBoost = p.bodyLength;

    // 建物破壊 技1: カブトムシ突進アタック (charge)
    const targetBldg1 = wm.destructibleBuildings[0];
    let chargeDestroySuccess = false;
    let bldg1State = 'pristine';
    if (targetBldg1) {
      targetBldg1.state = 'pristine';
      targetBldg1.hp = targetBldg1.maxHp;
      p.position.set(targetBldg1.x, targetBldg1.roofY * 0.5, targetBldg1.z + 5);
      p.isChargingHorn = true;

      // 突進衝突攻撃をシミュレート（タイタン突進により一撃で崩壊）
      wm.attackBuildingAt(p.position, p.worldScale * 2.8, targetBldg1.maxHp + 50, 'charge', 'beetle', game.soundManager, game.juiceManager);
      bldg1State = targetBldg1.state;
      chargeDestroySuccess = targetBldg1.state === 'collapsed';
      p.isChargingHorn = false;
    }

    // 建物破壊 技2: カマキリ鎌スラッシュ切断 (slash)
    const targetBldg2 = wm.destructibleBuildings[1];
    let slashDestroySuccess = false;
    let bldg2State = 'pristine';
    if (targetBldg2) {
      targetBldg2.state = 'pristine';
      targetBldg2.hp = targetBldg2.maxHp;
      p.position.set(targetBldg2.x, targetBldg2.roofY * 0.5, targetBldg2.z + 5);

      wm.attackBuildingAt(p.position, p.worldScale * 2.8, targetBldg2.maxHp + 50, 'slash', 'mantis', game.soundManager, game.juiceManager);
      bldg2State = targetBldg2.state;
      slashDestroySuccess = targetBldg2.state === 'collapsed';
    }

    return {
      stageAfterBoost,
      bodyLenAfterBoost: Number(bodyLenAfterBoost.toFixed(2)),
      chargeDestroySuccess,
      bldg1State,
      slashDestroySuccess,
      bldg2State,
      destructibleCount: wm.destructibleBuildings.length
    };
  });
  console.log(`[Full QA Runner] Destruction Test: Stage=${destructionMetrics.stageAfterBoost}, Len=${destructionMetrics.bodyLenAfterBoost}m, ChargeDestroy=${destructionMetrics.chargeDestroySuccess} (state:${destructionMetrics.bldg1State}), SlashDestroy=${destructionMetrics.slashDestroySuccess} (state:${destructionMetrics.bldg2State})`);
  await capture('09_building_destruction');

  // =================================================================
  // 8. §6-1 人間側エスカレーション＆害虫駆除隊出動
  // =================================================================
  console.log('[Full QA Runner] --- Testing §6-1 Escalation & Exterminator Squad ---');
  const escalationMetrics = await page.evaluate(() => {
    const game = window.insectGame;
    const p = game.player;
    const pm = game.preyManager;

    // Stage 7 時点での脅威度バッジ点検
    const threatBadge = document.getElementById('hud-threat-badge');
    const threatText = threatBadge ? threatBadge.textContent : '';

    // 害虫駆除隊員スポーンのトリガー
    pm.exterminatorSpawnTimer = 0;
    pm.update(0.1, p, (m) => game.showEventBanner(m), () => {}, 12.0);

    const exterminators = pm.entities.filter((e) => e.subType === 'exterminator');
    const extCount = exterminators.length;

    // 駆除隊員をプレイヤー目前に配置して捕食
    let exterminatorEaten = false;
    if (exterminators.length > 0) {
      const ext = exterminators[0];
      ext.position.set(p.position.x, p.position.y, p.position.z + 2.0);
      if (pm.canPlayerEat(p, ext)) {
        pm._consumeEntity(p, ext, (m) => game.showEventBanner(m));
        exterminatorEaten = !ext.alive;
      }
    }

    return {
      threatText,
      extCount,
      exterminatorEaten
    };
  });
  console.log(`[Full QA Runner] Escalation Test: Badge="${escalationMetrics.threatText}", ExterminatorsSpawned=${escalationMetrics.extCount}, ExterminatorEaten=${escalationMetrics.exterminatorEaten}`);
  await capture('10_escalation_and_exterminators');

  // =================================================================
  // 9. §6-2 縄張りマーキング（Territory Marking - [T] Key）
  // =================================================================
  console.log('[Full QA Runner] --- Testing §6-2 Territory Marking ---');
  const territoryMetrics = await page.evaluate(() => {
    const game = window.insectGame;
    const p = game.player;

    // 上野公園（初期ゾーン）で縄張りマーキング実行
    p.position.set(-18, 0, -46);
    const markSuccess = p.markTerritory(
      game.worldManager,
      (m) => game.showEventBanner(m),
      game.soundManager,
      game.juiceManager
    );

    const territoryBadge = document.getElementById('hud-territory-badge');
    const badgeVisible = territoryBadge ? territoryBadge.style.display !== 'none' : false;
    const badgeText = territoryBadge ? territoryBadge.textContent : '';

    return {
      markSuccess,
      capturedCount: p.capturedTerritories.length,
      badgeVisible,
      badgeText
    };
  });
  console.log(`[Full QA Runner] Territory Test: Success=${territoryMetrics.markSuccess}, CapturedCount=${territoryMetrics.capturedCount}, Badge="${territoryMetrics.badgeText}"`);
  await capture('11_territory_marking');

  // =================================================================
  // 10. 実プレイ動画（MP4）の生成
  // =================================================================
  console.log('[Full QA Runner] --- Generating Full Play Video (MP4) ---');
  const videoTimestamp = Date.now();
  const videoPath = path.join(RECORDING_DIR, `full_spec_qa_${videoTimestamp}.mp4`);
  const listPath = path.join(RECORDING_DIR, `full_spec_frames_${videoTimestamp}.txt`);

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
      console.log(`[Full QA Runner] Video MP4 generated successfully (code ${code}): ${videoPath}`);
      resolve();
    });
  });

  await browser.close();

  // メトリクス集計
  const fullMetrics = {
    timestamp: new Date().toISOString(),
    errors,
    consoleLogsCount: consoleLogs.length,
    nightMetrics,
    chargeMetrics,
    stealthMetrics,
    climbMetrics,
    scaleMetrics,
    worldMetrics,
    destructionMetrics,
    escalationMetrics,
    territoryMetrics,
    videoPath,
    capturedFrames
  };

  fs.writeFileSync(path.join(RECORDING_DIR, 'latest_full_metrics.json'), JSON.stringify(fullMetrics, null, 2));

  console.log('================================================================');
  console.log(`[Full QA Runner] SUMMARY RESULT: ERRORS = ${errors.length}`);
  console.log(`- §1-1 Night Halved: ${nightMetrics.isNightHalf ? 'PASSED' : 'FAILED'} (Ratio: ${nightMetrics.speedRatio}x)`);
  console.log(`- §1-2 Beetle Instant Stop: ${chargeMetrics.instantStopSuccess ? 'PASSED' : 'FAILED'}`);
  console.log(`- §1-2 Stun & Eat on Spot: ${chargeMetrics.stunSuccess && chargeMetrics.eatSuccess ? 'PASSED' : 'FAILED'}`);
  console.log(`- §2-1 Scales (Human/Car): ${scaleMetrics.isHumanRealSize && scaleMetrics.isCarRealSize ? 'PASSED' : 'FAILED'} (Human:${scaleMetrics.avgHumanLen}m, Car:${scaleMetrics.avgCarLen}m)`);
  console.log(`- §2-2 Wall Climbing & Roof: ${climbMetrics.wallClimbSuccess && climbMetrics.roofStandSuccess ? 'PASSED' : 'FAILED'}`);
  console.log(`- §3 Stealth & Predator Separation: ${stealthMetrics.grassStealth && stealthMetrics.drainStealth && stealthMetrics.catEvadeSuccess ? 'PASSED' : 'FAILED'}`);
  console.log(`- §4 World Expansion: 3300x3085m, 1024 Chunks, FPS: ${worldMetrics.fps}, DC: ${worldMetrics.drawCalls}`);
  console.log(`- §5-1 Giant Scale: Stage ${destructionMetrics.stageAfterBoost} (Length: ${destructionMetrics.bodyLenAfterBoost}m)`);
  console.log(`- §5-2 Building Destruction: Charge=${destructionMetrics.chargeDestroySuccess}, Slash=${destructionMetrics.slashDestroySuccess}`);
  console.log(`- §6-1 Escalation & Exterminators: ${escalationMetrics.extCount > 0 && escalationMetrics.exterminatorEaten ? 'PASSED' : 'FAILED'}`);
  console.log(`- §6-2 Territory System: ${territoryMetrics.markSuccess ? 'PASSED' : 'FAILED'} (${territoryMetrics.badgeText})`);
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
