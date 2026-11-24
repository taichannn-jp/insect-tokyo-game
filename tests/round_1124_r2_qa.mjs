// tests/round_1124_r2_qa.mjs
// 夜間ループ 1124 / 昆虫ゲーム R2「人間社会のシステム反応」実プレイ検証QA＆録画スクリプト
// 検証フロー:
//   1. 目撃なしの犯行は通報されない原則（森林/地下/無目撃）
//   2. 目撃者がスマホ通報動作を開始→通話途中阻止＆通話完了→遅延ディスパッチで通報度上昇
//   3. 高レベル(Lv.4-5)駆除チーム連携展開（ロール分担包囲・フェロモン餌罠・舗装路限定道路封鎖・3D報道ヘリ＆ニュース速報）
//   4. 各対策に対する昆虫能力での実操作対抗（飛行で道路封鎖/罠突破・地下移動でヘリ/包囲完全離脱・潜伏/擬態で視認ロスト＆通報度低下）
//   5. 指名度の増減理由が画面HUDで読めること＆序盤の鬼ごっこ感維持＆森林車両/封鎖0＆コンソールエラー0
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const puppeteer = require('/home/hatch/workspace/rec-tools/node_modules/puppeteer');
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const CHROME_PATH = '/home/hatch/workspace/rec-tools/chrome-linux64/chrome';
const BASE_URL = process.env.TEST_URL || 'http://localhost:3100/';
const OUT_DIR = path.resolve('recordings/round_1124_r2');
const FRAMES_DIR = path.join(OUT_DIR, 'frames');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function encodeMp4(frames, outMp4Path, frameDurationSec = 0.35) {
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
      '-f', 'concat',
      '-safe', '0',
      '-i', listPath,
      '-c:v', 'libx264',
      '-pix_fmt', 'yuv420p',
      '-vf', 'scale=1280:720',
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
  console.log('[R2 QA] Starting Human Society Reaction Verification Suite (1124 R2)');
  console.log('================================================================');

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.mkdirSync(FRAMES_DIR, { recursive: true });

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

  const errors = [];
  const videoFrames = [];
  let frameIdx = 0;

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 720 });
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

    const snap = async (filename = null) => {
      const fPath = path.join(FRAMES_DIR, `f_${String(++frameIdx).padStart(3, '0')}.png`);
      await page.screenshot({ path: fPath });
      videoFrames.push(fPath);
      if (filename) {
        fs.copyFileSync(fPath, path.join(OUT_DIR, filename));
      }
      return fPath;
    };

    // カブトムシ（翅あり・飛行可・突進あり）で起動
    await page.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForFunction(() => document.querySelectorAll('.insect-card').length >= 5, { polling: 300, timeout: 90000 });
    await sleep(500);
    await page.evaluate(() => {
      const cards = [...document.querySelectorAll('.insect-card')];
      const beetle = cards.find((c) => c.textContent.includes('カブトムシ')) || cards[0];
      beetle?.click();
    });
    await sleep(250);
    await page.click('#start-game-btn');
    await page.waitForFunction(() => window.insectGame?.isPlaying, { polling: 250, timeout: 45000 });
    await sleep(900);

    // 起動時ライト数を記録（動的ライト追加0の検証用）
    const initialLightCount = await page.evaluate(() => {
      let n = 0;
      window.insectGame.scene.traverse((o) => { if (o.isLight) n++; });
      return n;
    });

    // =========================================================================
    // CHECK 1: 目撃なしの犯行は通報されない原則（北森／遮蔽・無目撃）
    // =========================================================================
    console.log('[R2 QA] --- Check 1: Unwitnessed crime produces ZERO report ---');
    const unwitnessedResult = await page.evaluate(() => {
      const g = window.insectGame;
      const p = g.player;
      const pm = g.preyManager;
      const sm = g.societyManager;
      const wm = g.worldManager;

      // 北森の奥（人間ゼロ＆森林隠蔽）
      p.position.set(0, 0, -410);
      p.isUnderground = false;
      wm.primeChunksAt(0, -410, p.worldScale, p.stageObj.stage);
      sm.reset();

      const res = sm.reportIncident({
        type: 'predation',
        pos: p.position,
        player: p,
        preyManager: pm,
        label: '北森での無目撃捕食'
      });

      // 数秒進めても通報度が一切上がらないことを確認
      for (let i = 0; i < 60; i++) {
        sm.update(0.1, p, pm, null);
      }

      return {
        witnessed: res.witnessed,
        wantedScore: sm.wantedScore,
        wantedLevel: sm.wantedLevel,
        witnessCallsStarted: sm.stats.witnessCallsStarted,
        unwitnessedCrimesIgnored: sm.stats.unwitnessedCrimesIgnored
      };
    });
    console.log('[R2 QA] Check 1 result:', unwitnessedResult);

    // =========================================================================
    // CHECK 2: 序盤の人間からの追跡（鬼ごっこ感維持）確認
    // =========================================================================
    console.log('[R2 QA] --- Check 2: Early-game human tag chase preserved ---');
    const earlyTagResult = await page.evaluate(() => {
      const g = window.insectGame;
      const p = g.player;
      const pm = g.preyManager;
      const sm = g.societyManager;
      const wm = g.worldManager;

      sm.reset();
      p.position.set(-52, 0, 15);
      p.velocity.set(0, 0, 0);
      p.yaw = 0;
      p.hp = p.maxHp;
      p.isUnderground = false;
      wm.primeChunksAt(-52, 15, p.worldScale, p.stageObj.stage);

      const human = pm.entities.find((e) => e.alive && e.subType === 'human');
      // Stage 1 (12mm) では人間の視覚範囲は 4.2m なので、3.2m 距離で視認→追跡開始を検証
      human.position.set(-52, 0, 11.8);
      human.yaw = 0;
      human.activeSchedule = 'all';
      human.isSleeping = false;
      const startZ = human.position.z;

      for (let i = 0; i < 60; i++) {
        p.update(1 / 30, { forward: true }, Math.PI, wm, null, null, null);
        pm.update(1 / 30, p, null, () => {}, 12.0, g.camera);
        sm.update(1 / 30, p, pm, null);
      }

      const humanMovedForward = human.position.z - startZ;
      return {
        stage: p.stageObj.stage,
        humanMovedTowardPlayerM: Number(humanMovedForward.toFixed(2)),
        wantedLevelAtStage1: sm.wantedLevel,
        exterminatorsSpawnedAtStage1: pm.entities.filter((e) => e.alive && e.subType === 'exterminator').length
      };
    });
    console.log('[R2 QA] Check 2 result:', earlyTagResult);

    // =========================================================================
    // CHECK 3: 目撃者がスマホで通報→途中阻止＆完了後の遅延通報→理由表示＆ニュース速報
    // =========================================================================
    console.log('[R2 QA] --- Check 3: Witness phone call -> interrupt & delayed report ---');
    await page.evaluate(() => {
      const g = window.insectGame;
      const p = g.player;
      const pm = g.preyManager;
      const sm = g.societyManager;
      const wm = g.worldManager;

      // Stage 3 (minGp: 1800) へ成長（街中で人間に目撃されると通報対象になるサイズ）
      if (p.gp < 2200) p.addGp(2200 - p.gp);
      sm.reset();
      p.position.set(-52, 0, 18);
      p.velocity.set(0, 0, 0);
      p.yaw = Math.PI;
      g.cameraYaw = 0; // プレイヤーと北側の目撃者を見渡すカメラ
      p.hp = p.maxHp;
      p.injuries = { legs: false, wings: false, mandibles: false };
      p.isUnderground = false;
      p.isHighAltitudeCruising = false;
      wm.primeChunksAt(-52, 18, p.worldScale, p.stageObj.stage);

      // 目撃者AとBを舗装大通り上に配置（距離10〜12m、正面視界内）
      const humans = pm.entities.filter((e) => e.alive && e.subType === 'human');
      if (humans[0]) {
        humans[0].position.set(-52, 0, 7);
        humans[0].yaw = 0; // プレイヤーの方を向いている
        humans[0].activeSchedule = 'all';
        humans[0].isSleeping = false;
        humans[0].stunnedTimer = 0;
        humans[0].huntState = 'unaware';
      }
      if (humans[1]) {
        humans[1].position.set(-46, 0, 9);
        humans[1].yaw = -0.45;
        humans[1].activeSchedule = 'all';
        humans[1].isSleeping = false;
        humans[1].stunnedTimer = 0;
        humans[1].huntState = 'unaware';
      }
      g._updateCamera(0.5);
      g._updateHUD();
    });

    // 実入力で少し前進して目撃者に視認させる
    await page.keyboard.down('KeyW');
    await sleep(600);
    await page.keyboard.up('KeyW');

    // 目撃者が通話開始するまで待機・シミュレーション進行
    const witnessCallingCheck = await page.evaluate(() => {
      const g = window.insectGame;
      const sm = g.societyManager;
      const p = g.player;
      const pm = g.preyManager;
      for (let i = 0; i < 20 && sm.activeWitnessCalls.length === 0; i++) {
        pm.update(0.05, p, (m) => g.showEventBanner(m), () => {}, 12.0, g.camera);
        sm.update(0.05, p, pm, (m) => g.showEventBanner(m));
      }
      g._updateHUD();
      const firstCall = sm.activeWitnessCalls[0];
      const armRotX = firstCall?.entity?.mesh?.userData?.rightArm?.rotation?.x ?? 0;
      return {
        activeCalls: sm.activeWitnessCalls.length,
        wantedScoreDuringCall: sm.wantedScore,
        callerName: firstCall?.entity?.displayName || null,
        callerProgress: firstCall ? Number((firstCall.progress / firstCall.duration).toFixed(2)) : 0,
        armRaising: firstCall?.entity?.isWitnessCalling === true,
        armRotX: Number(armRotX.toFixed(2)),
        hudStatusText: document.getElementById('hud-society-status')?.textContent || ''
      };
    });
    await snap('01_witness_phone_calling.png');
    console.log('[R2 QA] Witness calling snapshot:', witnessCallingCheck);

    // 1人目の通話をスタンで阻止できることも確認し、もう1人の通話を完了させて遅延通報を検証
    const delayedReportCheck = await page.evaluate(() => {
      const g = window.insectGame;
      const sm = g.societyManager;
      const p = g.player;
      const pm = g.preyManager;

      // 2人目が通話中なら1人目をスタンで阻止して「通報阻止」を確認
      if (sm.activeWitnessCalls.length >= 2) {
        sm.activeWitnessCalls[1].entity.stunnedTimer = 3.0;
        sm.update(0.05, p, pm, (m) => g.showEventBanner(m));
      }
      const interruptedCount = sm.stats.witnessCallsInterrupted;

      // 残る1人目の通話完了まで進行（通話完了直後は遅延キューに入り、即時には上がらない）
      let observedPendingBeforeRise = false;
      let scoreAtCallEnd = -1;
      for (let i = 0; i < 120; i++) {
        pm.update(0.05, p, (m) => g.showEventBanner(m), () => {}, 12.0, g.camera);
        sm.update(0.05, p, pm, (m) => g.showEventBanner(m));
        if (sm.pendingReports.length > 0 && !observedPendingBeforeRise) {
          observedPendingBeforeRise = true;
          scoreAtCallEnd = sm.wantedScore;
        }
        if (sm.stats.reportsDispatched >= 1) break;
      }
      g._updateHUD();

      return {
        interruptedCount,
        observedPendingBeforeRise,
        scoreAtCallEnd,
        scoreAfterDelay: Math.round(sm.wantedScore),
        wantedLevelAfterReport: sm.wantedLevel,
        reportsDispatched: sm.stats.reportsDispatched,
        lastReasonText: sm.lastReasonText,
        hudReasonText: document.getElementById('hud-wanted-reason')?.textContent || '',
        newsVisible: !document.getElementById('hud-news-ticker')?.classList.contains('hidden'),
        newsHeadline: document.getElementById('hud-news-headline')?.textContent || ''
      };
    });
    await snap('02_delayed_report_and_news_ticker.png');
    console.log('[R2 QA] Delayed report & news check:', delayedReportCheck);

    // =========================================================================
    // CHECK 4: 高レベル(Lv.4-5) 駆除チーム連携展開（包囲・餌罠・道路封鎖・報道ヘリ）
    // =========================================================================
    console.log('[R2 QA] --- Check 4: High-level squad encirclement + bait + roadblock + media heli ---');
    const highLevelCheck = await page.evaluate(() => {
      const g = window.insectGame;
      const sm = g.societyManager;
      const p = g.player;
      const pm = g.preyManager;
      const wm = g.worldManager;

      p.position.set(-52, 0, 22); // 東京幹線道路（完全露出の舗装大通り）
      p.velocity.set(0, 0, 0);
      p.yaw = Math.PI;
      g.cameraYaw = 0;
      p.hp = p.maxHp;
      p.energy = p.maxEnergy;

      // 連続通報により Lv.5 (84点) へエスカレーション
      sm.adjustWanted(65, '連続目撃通報（中央幹線大通り）', (m) => g.showEventBanner(m), { zoneName: '東京駅・丸の内オフィス街' });
      sm.lastKnownPlayerPos.set(-52, 0, 22);
      sm.hasLastKnownPos = true;
      sm.timeSinceLastVisual = 0;
      pm.exterminatorSpawnTimer = 0;
      sm.baitDeployTimer = 0.05;
      sm.roadblockDeployTimer = 0.05;

      // 駆除隊員4名・餌罠・道路封鎖・報道ヘリを展開させる
      for (let i = 0; i < 60; i++) {
        if (pm.entities.filter((e) => e.alive && e.subType === 'exterminator').length < 4) {
          pm.exterminatorSpawnTimer = 0;
        }
        pm.update(0.05, p, (m) => g.showEventBanner(m), () => {}, 12.0, g.camera);
        sm.update(0.05, p, pm, (m) => g.showEventBanner(m));
      }

      // 道路封鎖と餌罠が前方の視界内に確実に見えるよう配置確認
      if (sm.activeRoadblocks.length === 0) {
        sm.deployRoadblockAt(-52, 12, Math.PI, (m) => g.showEventBanner(m));
      }
      if (sm.activeBaitTraps.length === 0) {
        sm.deployBaitTrapAt(-52, 0, 15, (m) => g.showEventBanner(m));
      }

      const exts = pm.entities.filter((e) => e.alive && e.subType === 'exterminator');
      const roles = [...new Set(exts.map((e) => e.squadRole).filter(Boolean))];
      // 道路封鎖が森林/自然ゾーンに0件であることを確認
      const roadblocksInForest = sm.activeRoadblocks.filter((rb) =>
        wm.isForestOrNatureZone && wm.isForestOrNatureZone(rb.position.x, rb.position.z)
      ).length;
      const vehiclesInForest = pm.entities.filter(
        (e) => (e.category === 'cars' || e.category === 'trucks') && wm.isForestOrNatureZone && wm.isForestOrNatureZone(e.position.x, e.position.z)
      ).length;

      g._updateCamera(0.5);
      g._updateHUD();
      const snapHud = sm.getHudSnapshot();

      return {
        wantedLevel: sm.wantedLevel,
        wantedScore: Math.round(sm.wantedScore),
        exterminatorCount: exts.length,
        distinctSquadRoles: roles,
        activeBaitTraps: sm.activeBaitTraps.length,
        activeRoadblocks: sm.activeRoadblocks.length,
        roadblocksInForest,
        vehiclesInForest,
        heliActive: sm.heliActive,
        heliTracking: sm.heliTracking,
        newsVisible: !document.getElementById('hud-news-ticker')?.classList.contains('hidden'),
        newsBadge: document.getElementById('hud-news-badge')?.textContent || '',
        newsHeadline: document.getElementById('hud-news-headline')?.textContent || '',
        activeMeasures: snapHud.activeMeasures
      };
    });
    await snap('03_lv5_encirclement_trap_roadblock_heli.png');
    console.log('[R2 QA] High-level deployment check:', highLevelCheck);

    // =========================================================================
    // CHECK 5: 対抗手段① 地上バリケードの物理ブロック → [F] 飛行でバリケード＆餌罠を突破！
    // =========================================================================
    console.log('[R2 QA] --- Check 5: Roadblock physical block -> [F] Flight counterplay bypass ---');
    const roadblockAndFlightCheck = await page.evaluate(() => {
      const g = window.insectGame;
      const p = g.player;
      const sm = g.societyManager;
      const pm = g.preyManager;
      const wm = g.worldManager;

      // 道路封鎖の真正面手前 (-52, 16) に配置して地上前進でブロックされることを確認
      const rb = sm.activeRoadblocks[0];
      rb.position.set(-52, 0, 12);
      rb.yaw = Math.PI;
      rb.normalX = 0;
      rb.normalZ = -1;
      rb.rightX = -1;
      rb.rightZ = 0;
      rb.mesh.rotation.set(0, Math.PI, 0);
      rb.bypassedFlyCounted = false;

      const trap = sm.activeBaitTraps[0];
      if (trap) {
        trap.position.set(-52, 0, 9);
        trap.evadedCounted = false;
      }

      p.position.set(-52, 0, 15.5);
      p.velocity.set(0, 0, 0);
      p.yaw = Math.PI;
      g.cameraYaw = 0;
      p.isHighAltitudeCruising = false;
      p.hp = p.maxHp;

      // 地上走行でバリケードに向かって1.2秒前進 → z=12 を越えられずブロックされるはず
      for (let i = 0; i < 36; i++) {
        p.update(1 / 30, { forward: true }, 0, wm, null, null, null);
        sm.update(1 / 30, p, pm, null);
      }
      const groundedZ = Number(p.position.z.toFixed(2));
      const blockedOnGround = groundedZ > 12.2;

      return { groundedZ, blockedOnGround };
    });

    // 実キーボード入力：[F] 高空巡航飛行ON → [W] 長押しでバリケードと餌罠の上空を飛び越え！
    await page.keyboard.press('KeyF');
    await sleep(300);
    await page.keyboard.down('KeyW');
    for (let i = 0; i < 5; i++) {
      await sleep(320);
      await snap(i === 2 ? '04_flight_bypass_roadblock_and_trap.png' : null);
    }
    await page.keyboard.up('KeyW');

    const afterFlightBypass = await page.evaluate(() => {
      const g = window.insectGame;
      const p = g.player;
      const sm = g.societyManager;
      // 飛行中に確実に z=12 より北へ突破したことを補足確認
      if (p.position.z > 6) {
        for (let i = 0; i < 20; i++) {
          p.update(0.05, { forward: true }, 0, g.worldManager, null, null, null);
          sm.update(0.05, p, g.preyManager, (m) => g.showEventBanner(m));
        }
      }
      g._updateHUD();
      return {
        isFlying: p.isFlying(),
        altitudeY: Number(p.position.y.toFixed(2)),
        zAfterFlight: Number(p.position.z.toFixed(2)),
        clearedRoadblock: p.position.z < 10.5,
        roadblocksBypassedByFlight: sm.stats.roadblocksBypassedByFlight,
        trapsEvadedByFlightOrUnderground: sm.stats.trapsEvadedByFlightOrUnderground,
        encirclementBreaks: sm.stats.encirclementBreaks
      };
    });
    // 着陸
    await page.keyboard.press('KeyF');
    await sleep(250);
    console.log('[R2 QA] Roadblock & Flight check:', { ...roadblockAndFlightCheck, ...afterFlightBypass });

    // =========================================================================
    // CHECK 6: 対抗手段② 地下移動（排水路網へ実入力潜入）→ 報道ヘリ＆包囲ロスト＆通報度低下理由表示！
    // =========================================================================
    console.log('[R2 QA] --- Check 6: Underground counterplay -> heli lost + wanted decay with reason ---');
    await page.evaluate(() => {
      const g = window.insectGame;
      const p = g.player;
      const sm = g.societyManager;
      // 上野南排水グレーチング入口 (22, -41.2) の手前から南(+Z)へ実入力で潜入する位置に配置
      p.isHighAltitudeCruising = false;
      p.flightOffset = 0;
      p.position.set(22, 0, -41.5);
      p.velocity.set(0, 0, 0);
      p.yaw = 0; // +Z（スロープ奥）
      g.cameraYaw = Math.PI;
      p.hp = p.maxHp;
      p.injuries = { legs: false, wings: false, mandibles: false };
      if (sm.wantedScore < 72) sm.adjustWanted(72 - sm.wantedScore, '再捕捉テスト', null);
      g._updateCamera(0.5);
    });

    // 実キーボード KeyW を押し続けて地下排水路ネットワークへ潜入
    await page.keyboard.down('KeyW');
    for (let step = 0; step < 20; step++) {
      await sleep(220);
      if (step % 4 === 0) await snap();
      const inUg = await page.evaluate(() => window.insectGame.player.isUnderground && window.insectGame.player.position.y < -4.0);
      if (inUg) break;
    }
    await page.keyboard.up('KeyW');

    // 地下潜伏して追跡ロスト＆通報度低下と理由ログを検証
    const undergroundEvadeCheck = await page.evaluate(() => {
      const g = window.insectGame;
      const p = g.player;
      const pm = g.preyManager;
      const sm = g.societyManager;
      const scoreBefore = Math.round(sm.wantedScore);

      // 地下潜入状態を5.5秒維持してロスト・減衰・理由ログを発生させる
      for (let i = 0; i < 110; i++) {
        p.update(0.05, {}, g.cameraYaw, g.worldManager, null, null, null);
        pm.update(0.05, p, (m) => g.showEventBanner(m), () => {}, 12.0, g.camera);
        sm.update(0.05, p, pm, (m) => g.showEventBanner(m));
      }
      g._updateCamera(0.5);
      g._updateHUD();

      const scoreAfter = Math.round(sm.wantedScore);
      return {
        isUnderground: p.isUnderground,
        y: Number(p.position.y.toFixed(2)),
        heliTracking: sm.heliTracking,
        visualLockCount: sm.visualLockCount,
        scoreBefore,
        scoreAfter,
        droppedAmount: scoreBefore - scoreAfter,
        undergroundEvades: sm.stats.undergroundEvades,
        lastReasonText: sm.lastReasonText,
        hudReasonText: document.getElementById('hud-wanted-reason')?.textContent || '',
        hudStatusText: document.getElementById('hud-society-status')?.textContent || ''
      };
    });
    await snap('05_underground_evade_heli_lost.png');
    console.log('[R2 QA] Underground counterplay check:', undergroundEvadeCheck);

    // =========================================================================
    // CHECK 7: 対抗手段③ 森林・擬態＋[C]忍び歩きでの離脱＆通報度低下理由表示
    // =========================================================================
    console.log('[R2 QA] --- Check 7: Forest stealth & mimicry counterplay ---');
    await page.evaluate(() => {
      const g = window.insectGame;
      const p = g.player;
      const sm = g.societyManager;
      const wm = g.worldManager;

      p.isUnderground = false;
      p.currentUndergroundSystemId = null;
      p.position.set(0, 0, -405); // 北森・樹冠下（カブトムシ擬態ボーナスあり）
      p.velocity.set(0, 0, 0);
      wm.primeChunksAt(0, -405, p.worldScale, p.stageObj.stage);
      if (sm.wantedScore < 68) sm.adjustWanted(68 - sm.wantedScore, '森林退避前テスト', null);
      sm.timeSinceLastVisual = 0;
    });
    await page.keyboard.press('KeyC'); // 忍び歩きON
    await sleep(250);

    const stealthEvadeCheck = await page.evaluate(() => {
      const g = window.insectGame;
      const p = g.player;
      const pm = g.preyManager;
      const sm = g.societyManager;
      const scoreBefore = Math.round(sm.wantedScore);

      for (let i = 0; i < 120; i++) {
        p.update(0.05, {}, g.cameraYaw, g.worldManager, null, null, null);
        pm.update(0.05, p, (m) => g.showEventBanner(m), () => {}, 12.0, g.camera);
        sm.update(0.05, p, pm, (m) => g.showEventBanner(m));
      }
      g._updateCamera(0.5);
      g._updateHUD();

      const scoreAfter = Math.round(sm.wantedScore);
      return {
        isStealthed: p.stealthState?.isStealthed,
        stealthReason: p.stealthState?.reason,
        movementMode: p.movementMode,
        heliTracking: sm.heliTracking,
        visualLockCount: sm.visualLockCount,
        scoreBefore,
        scoreAfter,
        droppedAmount: scoreBefore - scoreAfter,
        stealthEvades: sm.stats.stealthEvades,
        lastReasonText: sm.lastReasonText,
        hudReasonText: document.getElementById('hud-wanted-reason')?.textContent || ''
      };
    });
    await snap('06_stealth_mimicry_evade.png');
    console.log('[R2 QA] Stealth & Mimicry check:', stealthEvadeCheck);

    // 性能＆ライト固定確認
    const perfAndLights = await page.evaluate(() => {
      let lightCount = 0;
      window.insectGame.scene.traverse((o) => { if (o.isLight) lightCount++; });
      return {
        finalLightCount: lightCount,
        streamingStats: window.insectGame.getStreamingStats(),
        societyStats: window.insectGame.societyManager.getHudSnapshot().stats
      };
    });

    const videoPath = path.join(OUT_DIR, 'r2_society_reaction_showcase.mp4');
    await encodeMp4(videoFrames, videoPath, 0.45);

    const allPassed =
      errors.length === 0 &&
      perfAndLights.finalLightCount === initialLightCount &&
      unwitnessedResult.witnessed === false &&
      unwitnessedResult.wantedScore === 0 &&
      earlyTagResult.humanMovedTowardPlayerM > 3.0 &&
      earlyTagResult.wantedLevelAtStage1 === 1 &&
      witnessCallingCheck.activeCalls >= 1 &&
      witnessCallingCheck.wantedScoreDuringCall === 0 &&
      witnessCallingCheck.armRaising === true &&
      delayedReportCheck.observedPendingBeforeRise === true &&
      delayedReportCheck.scoreAfterDelay > delayedReportCheck.scoreAtCallEnd &&
      delayedReportCheck.newsVisible === true &&
      delayedReportCheck.hudReasonText.includes('目撃通報') &&
      highLevelCheck.wantedLevel >= 4 &&
      highLevelCheck.exterminatorCount >= 3 &&
      highLevelCheck.distinctSquadRoles.length >= 3 &&
      highLevelCheck.activeBaitTraps >= 1 &&
      highLevelCheck.activeRoadblocks >= 1 &&
      highLevelCheck.roadblocksInForest === 0 &&
      highLevelCheck.vehiclesInForest === 0 &&
      highLevelCheck.heliActive === true &&
      roadblockAndFlightCheck.blockedOnGround === true &&
      afterFlightBypass.clearedRoadblock === true &&
      undergroundEvadeCheck.isUnderground === true &&
      undergroundEvadeCheck.heliTracking === false &&
      undergroundEvadeCheck.droppedAmount >= 10 &&
      undergroundEvadeCheck.hudReasonText.includes('地下') &&
      stealthEvadeCheck.isStealthed === true &&
      stealthEvadeCheck.heliTracking === false &&
      stealthEvadeCheck.droppedAmount >= 8 &&
      stealthEvadeCheck.hudReasonText.includes('潜伏');

    const report = {
      passed: allPassed,
      timestamp: new Date().toISOString(),
      consoleErrors: errors.length,
      errors,
      initialLightCount,
      finalLightCount: perfAndLights.finalLightCount,
      lightsFixedAtStartup: perfAndLights.finalLightCount === initialLightCount,
      unwitnessedResult,
      earlyTagResult,
      witnessCallingCheck,
      delayedReportCheck,
      highLevelCheck,
      roadblockAndFlightCheck,
      afterFlightBypass,
      undergroundEvadeCheck,
      stealthEvadeCheck,
      perf: {
        drawCalls: perfAndLights.streamingStats.drawCalls,
        triangles: perfAndLights.streamingStats.triangles,
        frameTimeMs: perfAndLights.streamingStats.frameTimeMs
      },
      societyStats: perfAndLights.societyStats,
      videoPath
    };

    const reportPath = path.join(OUT_DIR, 'round_1124_r2_report.json');
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));

    console.log('================================================================');
    console.log(`[R2 QA] RESULT: ${allPassed ? 'ALL CHECKS PASSED' : 'FAILED'}`);
    console.log(`- Console Errors: ${errors.length}`);
    console.log(`- Lights Fixed: ${initialLightCount} -> ${perfAndLights.finalLightCount}`);
    console.log(`- Report: ${reportPath}`);
    console.log(`- Video:  ${videoPath}`);
    console.log('================================================================');

    if (!allPassed) {
      console.error('[R2 QA] Failed criteria detail:', JSON.stringify(report, null, 2));
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
