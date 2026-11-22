// tests/fix_1121_qa.mjs
// FIX_1121 実プレイ検証QAスクリプト（A: 警告・イベントログ / B: ミニマップ / C: Stage 7 全ビル＋スカイツリー実操作破壊）
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const puppeteer = require('/home/hatch/workspace/rec-tools/node_modules/puppeteer');
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const CHROME_PATH = '/home/hatch/workspace/rec-tools/chrome-linux64/chrome';
const BASE_URL = process.env.TEST_URL || 'http://localhost:3100/';
const OUT_DIR = path.resolve('recordings/fix_1121');
const RECORDING_DIR = path.resolve('recordings');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function encodeMp4(frames, outMp4Path, frameDurationSec = 0.25) {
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
  console.log('[FIX_1121 QA] Starting Real-Play Verification Suite (A / B / C)');
  console.log('================================================================');

  fs.mkdirSync(OUT_DIR, { recursive: true });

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
  await page.waitForFunction(() => document.querySelectorAll('.insect-card').length >= 5, { polling: 400, timeout: 90000 });
  await sleep(1000);

  // 0. 選択画面チェック（旧「8つのゾーン」文言が消えていること）
  const selectionCheck = await page.evaluate(() => {
    const lead = document.querySelector('.selection-header .lead')?.textContent || '';
    const mapHeader = document.querySelector('.minimap-header')?.textContent || '';
    return {
      leadText: lead.trim(),
      mapHeaderText: mapHeader.trim(),
      hasOldEightZones: lead.includes('8つのゾーン') || mapHeader.includes('全8ゾーン')
    };
  });
  const selectionShot = path.join(OUT_DIR, '00_selection_screen.png');
  await page.screenshot({ path: selectionShot });
  console.log('[FIX_1121 QA] Selection check:', selectionCheck);

  // カブトムシを選択して出発
  await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.insect-card')];
    const beetle = cards.find((c) => c.textContent.includes('カブトムシ')) || cards[1];
    beetle?.click();
  });
  await sleep(500);
  await page.click('#start-game-btn');
  await page.waitForFunction(() => window.insectGame && window.insectGame.isPlaying, { polling: 300, timeout: 45000 });
  await sleep(1500);

  // =================================================================
  // (c) 警告・イベント表示の可読性検証（通常文＋警告文）
  // =================================================================
  console.log('[FIX_1121 QA] --- (c) Testing HUD Event Log & Warning Banner ---');
  await page.evaluate(() => {
    window.insectGame.showEventBanner('🐞 カブトムシ（12.0 mm）として上野公園にスポーン！周囲の獲物を捕食しよう！');
  });
  await sleep(250);
  const normalHudShot = path.join(OUT_DIR, '01_hud_normal_and_minimap.png');
  await page.screenshot({ path: normalHudShot });

  const normalLogMetrics = await page.evaluate(() => {
    const bar = document.querySelector('.hud-bottom-bar').getBoundingClientRect();
    const log = document.getElementById('hud-event-log').getBoundingClientRect();
    const hint = document.querySelector('.bottom-controls-hint').getBoundingClientRect();
    const rightPanel = document.querySelector('.hud-top-right').getBoundingClientRect();
    const overlapHint = !(log.right <= hint.left || hint.right <= log.left || log.bottom <= hint.top || hint.bottom <= log.top);
    const overlapRight = !(bar.right <= rightPanel.left || rightPanel.right <= bar.left || bar.bottom <= rightPanel.top || rightPanel.bottom <= bar.top);
    return {
      barW: Math.round(bar.width),
      barH: Math.round(bar.height),
      logW: Math.round(log.width),
      logH: Math.round(log.height),
      rightPanelBottom: Math.round(rightPanel.bottom),
      overlapWithHint: overlapHint,
      overlapWithRightPanel: overlapRight
    };
  });

  // 実プレイと同様に格上天敵（猫）をプレイヤー近くに接近させて警告を自然発火させる
  await page.evaluate(() => {
    const g = window.insectGame;
    const p = g.player;
    p.position.set(10, 0, 5);
    p.invincibleTimer = 0;
    const threat = g.preyManager.entities.find((e) => e.alive && !g.preyManager.canPlayerEat(p, e));
    if (threat) {
      threat.position.set(p.position.x + 2.5, 0, p.position.z + 2.5);
      g.preyManager._dangerCloseCooldown = 0;
      g.preyManager.update(0.05, p, (msg, su) => g.showEventBanner(msg, su), () => {}, g.gameHour, g.camera);
    } else {
      g.showEventBanner('⚠️ 警告！格上天敵「野良猫」が接近中！ [Shift] パウンス等で回避せよ！');
    }
  });
  await sleep(400);

  const warningHudShot = path.join(OUT_DIR, '02_hud_warning_banner.png');
  await page.screenshot({ path: warningHudShot });

  const warningLogMetrics = await page.evaluate(() => {
    const barEl = document.querySelector('.hud-bottom-bar');
    const logEl = document.getElementById('hud-event-log');
    const hintEl = document.querySelector('.bottom-controls-hint');
    const bar = barEl.getBoundingClientRect();
    const log = logEl.getBoundingClientRect();
    const hint = hintEl.getBoundingClientRect();
    const cs = window.getComputedStyle(logEl);
    const overlap = !(log.right <= hint.left || hint.right <= log.left || log.bottom <= hint.top || hint.bottom <= log.top);
    return {
      text: logEl.textContent,
      hasDangerClass: logEl.classList.contains('danger-highlight'),
      barHasDanger: barEl.classList.contains('has-danger'),
      barW: Math.round(bar.width),
      barH: Math.round(bar.height),
      logW: Math.round(log.width),
      logH: Math.round(log.height),
      writingMode: cs.writingMode,
      bgImage: cs.backgroundImage,
      overlapWithHint: overlap,
      readableHorizontal: log.width >= 400 && log.height <= 64 && bar.height <= 120 && !overlap
    };
  });
  console.log('[FIX_1121 QA] Normal log metrics:', normalLogMetrics);
  console.log('[FIX_1121 QA] Warning log metrics:', warningLogMetrics);

  // =================================================================
  // (d) ミニマップの可読性検証（3300×3085 全域投影・高解像度・ラベル）
  // =================================================================
  console.log('[FIX_1121 QA] --- (d) Testing Minimap Readability ---');
  const minimapMetrics = await page.evaluate(() => {
    const canvas = document.getElementById('minimap-canvas');
    const rect = canvas.getBoundingClientRect();
    const header = document.querySelector('.minimap-header')?.textContent?.trim() || '';
    const guide = document.querySelector('.zone-mini-guide')?.textContent?.trim() || '';
    return {
      internalW: canvas.width,
      internalH: canvas.height,
      cssW: Math.round(rect.width),
      cssH: Math.round(rect.height),
      header,
      guide,
      hasOldLabel: header.includes('全8ゾーン')
    };
  });
  const minimapEl = await page.$('.minimap-wrap');
  const minimapCropShot = path.join(OUT_DIR, '03_minimap_closeup.png');
  await minimapEl.screenshot({ path: minimapCropShot });
  console.log('[FIX_1121 QA] Minimap metrics:', minimapMetrics);

  // =================================================================
  // Stage 7 未満で破壊不可であることを確認
  // =================================================================
  console.log('[FIX_1121 QA] --- Verifying Stage < 7 Cannot Destroy Buildings ---');
  const preStage7Check = await page.evaluate(() => {
    const g = window.insectGame;
    const p = g.player;
    const wm = g.worldManager;
    // Stage 6 へ設定し、秋葉原ラジオ会館前で突進
    p.addGp(35000);
    p.position.set(35, 0, -16);
    p.yaw = Math.PI;
    wm.primeChunksAt(35, -36, p.worldScale, p.stageObj.stage);
    const target = wm.destructibleBuildings.find((b) => b.name.includes('ラジオ会館'));
    const hpBefore = target ? target.hp : null;
    p.isChargingHorn = true;
    p.abilityActiveTimer = 1.0;
    for (let i = 0; i < 10; i++) {
      p.update(0.05, { forward: true, abilityHold: true }, 0, wm, g.soundManager, g.juiceManager);
    }
    p.isChargingHorn = false;
    p.abilityActiveTimer = 0;
    return {
      stage: p.stageObj.stage,
      targetFound: !!target,
      hpBefore,
      hpAfter: target ? target.hp : null,
      intactBeforeStage7: target ? target.hp === hpBefore && target.state === 'pristine' : false
    };
  });
  console.log('[FIX_1121 QA] Stage 6 non-destructible check:', preStage7Check);

  // =================================================================
  // (a) 実プレイ操作：Stage 7 で一般街区ビル（旧代表棟ではない「秋葉原ラジオ会館ビル」）を
  //     キーボード操作（Space 長押し突進）で ひび → 崩壊させる録画
  // =================================================================
  console.log('[FIX_1121 QA] --- (a) Real-Play General Building Destruction (Akihabara Radio Kaikan) ---');
  await page.evaluate(() => {
    const g = window.insectGame;
    const p = g.player;
    const wm = g.worldManager;
    // Stage 7 へ進化（71,000 GP = 体長 ~22m の標準 Stage 7 怪獣サイズ）
    p.gp = 71000;
    p.updateGrowth();
    g.reachedTenMeters = true;
    // 進化モーダルを閉じる
    document.getElementById('evolution-modal')?.classList.add('hidden');
    // 秋葉原ラジオ会館ビル (x=35, z=-36, w=22, d=20, h=48, HP=220) の正面南側に配置
    p.position.set(35, 0, -4);
    p.velocity.set(0, 0, 0);
    p.yaw = Math.PI; // -Z 方向（ビル方向）を向く
    g.cameraYaw = 0.18; // カメラをプレイヤーの背後(+Z側)に配置してビル正面を見せる
    g.cameraPitch = 0.28;
    p.abilityCooldownTimer = 0;
    p.abilityActiveTimer = 0;
    p.isChargingHorn = false;
    wm.primeChunksAt(35, -36, p.worldScale, p.stageObj.stage);
  });
  await sleep(600);
  await page.evaluate(() => {
    document.getElementById('evolution-modal')?.classList.add('hidden');
    document.getElementById('stage-up-banner')?.classList.add('hidden');
  });

  const bldgFrames = [];
  const captureBldgFrame = async (label) => {
    const fp = path.join(OUT_DIR, `a_bldg_${String(bldgFrames.length).padStart(2, '0')}_${label}.png`);
    await page.screenshot({ path: fp });
    bldgFrames.push(fp);
    return fp;
  };

  await captureBldgFrame('before');

  // 1回目の実操作チャージ（Space キー長押し → 衝突でひび割れ）
  await page.keyboard.down('Space');
  for (let i = 0; i < 4; i++) {
    await sleep(160);
    await captureBldgFrame(`hit1_f${i}`);
  }
  await page.keyboard.up('Space');
  await sleep(350);
  await captureBldgFrame('after_hit1_cracked');

  const bldgAfterHit1 = await page.evaluate(() => {
    const b = window.insectGame.worldManager.destructibleBuildings.find((x) => x.name.includes('ラジオ会館'));
    return b ? { name: b.name, state: b.state, hp: Math.round(b.hp), maxHp: b.maxHp, hitCount: b.hitCount } : null;
  });
  console.log('[FIX_1121 QA] General building after 1st real charge:', bldgAfterHit1);

  // クールダウン待機しつつ少し後退（KeyS 実操作）して2回目のチャージへ
  await page.keyboard.down('KeyS');
  await sleep(500);
  await page.keyboard.up('KeyS');
  // クールダウン完了まで自然待機（Stage 7 は約 1.5s）
  await page.waitForFunction(() => window.insectGame.player.abilityCooldownTimer <= 0, { polling: 300, timeout: 120000 });

  // ビルの方を向いて2回目の実操作チャージ（Space 長押し → 完全崩壊）
  await page.evaluate(() => {
    const g = window.insectGame;
    const b = g.worldManager.destructibleBuildings.find((x) => x.name.includes('ラジオ会館'));
    if (b) {
      g.player.yaw = Math.atan2(b.x - g.player.position.x, b.z - g.player.position.z);
    }
  });
  await page.keyboard.down('Space');
  for (let i = 0; i < 5; i++) {
    await sleep(160);
    await captureBldgFrame(`hit2_f${i}`);
  }
  await page.keyboard.up('Space');
  await sleep(700);
  await captureBldgFrame('after_hit2_collapsed');

  const bldgAfterHit2 = await page.evaluate(() => {
    const wm = window.insectGame.worldManager;
    const p = window.insectGame.player;
    const b = wm.destructibleBuildings.find((x) => x.name.includes('ラジオ会館'));
    const climbableAfter = b ? wm.getClimbableAt(b.x, b.z, 1.0, p.worldScale) : null;
    const groundAtCenter = b ? wm.getGroundHeightAt(b.x, b.z, b.roofY, p.worldScale) : null;
    return {
      name: b?.name,
      state: b?.state,
      hp: b?.hp,
      maxHp: b?.maxHp,
      hitCount: b?.hitCount,
      scaleY: b ? Number(b.mesh.scale.y.toFixed(2)) : null,
      climbSkipped: !climbableAfter || climbableAfter.building?.id !== b?.id,
      roofSkipped: groundAtCenter < (b?.roofY || 10) - 5
    };
  });
  console.log('[FIX_1121 QA] General building after 2nd real charge:', bldgAfterHit2);

  const bldgVideoPath = path.join(RECORDING_DIR, 'fix_1121_general_building_collapse.mp4');
  await encodeMp4(bldgFrames, bldgVideoPath, 0.28);
  console.log('[FIX_1121 QA] Saved general building collapse video:', bldgVideoPath);

  // =================================================================
  // (b) 実プレイ操作：東京スカイツリーに繰り返しチャージ攻撃して崩壊する録画
  // =================================================================
  console.log('[FIX_1121 QA] --- (b) Real-Play Tokyo Skytree Collapse ---');
  await page.evaluate(() => {
    const g = window.insectGame;
    const p = g.player;
    const wm = g.worldManager;
    // Stage 7 標準体長 (~25m) へ整えてタワー全景を鮮明に撮影
    p.gp = 72000;
    p.updateGrowth();
    document.getElementById('evolution-modal')?.classList.add('hidden');
    // スカイツリー (x=142, z=-88, w=34, d=22, h=114, HP=900) の南側に配置
    p.position.set(142, 0, -48);
    p.velocity.set(0, 0, 0);
    p.yaw = Math.PI;
    g.cameraYaw = 0.28; // 斜め後方からスカイツリー全景＋怪獣を撮影
    g.cameraPitch = 0.20;
    p.abilityCooldownTimer = 0;
    p.abilityActiveTimer = 0;
    p.isChargingHorn = false;
    wm.primeChunksAt(142, -88, p.worldScale, p.stageObj.stage);
  });
  await sleep(700);

  const skyFrames = [];
  const captureSkyFrame = async (label) => {
    const fp = path.join(OUT_DIR, `b_skytree_${String(skyFrames.length).padStart(2, '0')}_${label}.png`);
    await page.screenshot({ path: fp });
    skyFrames.push(fp);
    return fp;
  };
  await captureSkyFrame('before_pristine');

  let skytreeChargeAttempts = 0;
  let skytreeState = null;

  for (let attempt = 1; attempt <= 12; attempt++) {
    skytreeChargeAttempts = attempt;
    // スカイツリー南側アプローチ位置へ向けて狙う（実プレイの旋回＋突進）
    await page.evaluate(() => {
      const g = window.insectGame;
      const p = g.player;
      const st = g.worldManager.destructibleBuildings.find((x) => x.name === '東京スカイツリー');
      if (st) {
        // 離れすぎていたら南側アプローチ距離まで戻す／近すぎたら少し下がって突進距離を確保
        const distZ = p.position.z - st.z;
        if (distZ < 24 || distZ > 48 || Math.abs(p.position.x - st.x) > 16) {
          p.position.set(st.x, 0, st.z + 34);
          p.velocity.set(0, 0, 0);
        }
        p.yaw = Math.atan2(st.x - p.position.x, st.z - p.position.z);
        g.cameraYaw = 0.22;
      }
    });

    // クールダウンが明けるまで自然待機（SwiftShader高負荷時でも確実に待つ）
    await page.waitForFunction(() => window.insectGame.player.abilityCooldownTimer <= 0, { polling: 300, timeout: 240000 });

    // 実キーボード操作: Space 長押し突進！
    await page.keyboard.down('Space');
    // 衝突ヒットが登録されるか最大1.4秒まで突進継続
    const prevHits = skytreeState?.hitCount || 0;
    for (let f = 0; f < 6; f++) {
      await sleep(220);
      if (f === 0 || f === 2) {
        await captureSkyFrame(`atk${attempt}_f${f}`);
      }
      const curHits = await page.evaluate(() => {
        const st = window.insectGame.worldManager.destructibleBuildings.find((x) => x.name === '東京スカイツリー');
        return st ? st.hitCount : 0;
      });
      if (curHits > prevHits) {
        await captureSkyFrame(`atk${attempt}_impact`);
        break;
      }
    }
    await page.keyboard.up('Space');
    await sleep(300);

    skytreeState = await page.evaluate(() => {
      const st = window.insectGame.worldManager.destructibleBuildings.find((x) => x.name === '東京スカイツリー');
      return st
        ? {
            name: st.name,
            state: st.state,
            hp: Math.round(st.hp),
            maxHp: st.maxHp,
            hitCount: st.hitCount,
            rotZ: Number(st.mesh.rotation.z.toFixed(2)),
            scaleY: Number(st.mesh.scale.y.toFixed(2))
          }
        : null;
    });
    console.log(`[FIX_1121 QA] Skytree charge #${attempt}:`, skytreeState);

    if (skytreeState?.state === 'collapsed') {
      // 崩壊アニメーションを連続キャプチャ
      for (let c = 0; c < 5; c++) {
        await sleep(180);
        await captureSkyFrame(`collapsing_${c}`);
      }
      break;
    }
  }

  const skytreeAfterShot = path.join(OUT_DIR, '04_skytree_collapsed.png');
  await page.screenshot({ path: skytreeAfterShot });
  const skyVideoPath = path.join(RECORDING_DIR, 'fix_1121_skytree_collapse.mp4');
  await encodeMp4(skyFrames, skyVideoPath, 0.22);
  console.log('[FIX_1121 QA] Saved Skytree collapse video:', skyVideoPath);

  // =================================================================
  // 破壊可能オブジェクト総数＆パフォーマンス計測（SwiftShader）
  // =================================================================
  const perfAndCounts = await page.evaluate(async () => {
    const g = window.insectGame;
    const wm = g.worldManager;
    const p = g.player;
    // パフォーマンス計測（現在の通常プレイ状態: Stage 7 スカイツリー付近）
    await new Promise((r) => setTimeout(r, 600));
    const statsAtSkytree = g.getStreamingStats();

    // 上野中央に戻して中央エリアの DrawCalls / FPS も計測
    p.position.set(0, 0, -60);
    wm.primeChunksAt(0, -60, p.worldScale, p.stageObj.stage);
    await new Promise((r) => setTimeout(r, 800));
    const statsAtCenter = g.getStreamingStats();

    // 全チャンクにレシピ登録されている総破壊可能数と、現時点で実体化済みの数、ランドマーク数を集計
    const loadedCount = wm.destructibleBuildings.length;
    const totalRecipes = wm.totalDestructibleRecipes;
    const loadedLandmarks = wm.destructibleBuildings.filter((b) => b.isLandmark).map((b) => b.name);

    return {
      loadedDestructibles: loadedCount,
      totalDestructibleRecipes: totalRecipes,
      loadedLandmarks,
      bucketCount: wm.destructibleBuckets.size,
      statsAtSkytree: {
        fps: statsAtSkytree.fps,
        drawCalls: statsAtSkytree.drawCalls,
        triangles: statsAtSkytree.triangles,
        nearChunks: statsAtSkytree.nearChunks,
        midChunks: statsAtSkytree.midChunks
      },
      statsAtCenter: {
        fps: statsAtCenter.fps,
        drawCalls: statsAtCenter.drawCalls,
        triangles: statsAtCenter.triangles,
        nearChunks: statsAtCenter.nearChunks,
        midChunks: statsAtCenter.midChunks
      }
    };
  });

  const summary = {
    timestamp: new Date().toISOString(),
    rendererBackend: 'SwiftShader (headless Chromium)',
    errors,
    selectionCheck,
    normalLogMetrics,
    warningLogMetrics,
    minimapMetrics,
    preStage7Check,
    generalBuildingTest: {
      afterHit1: bldgAfterHit1,
      afterHit2: bldgAfterHit2,
      videoPath: bldgVideoPath
    },
    skytreeTest: {
      chargeAttempts: skytreeChargeAttempts,
      finalState: skytreeState,
      videoPath: skyVideoPath,
      collapsedScreenshot: skytreeAfterShot
    },
    perfAndCounts,
    screenshots: {
      selection: selectionShot,
      normalHud: normalHudShot,
      warningHud: warningHudShot,
      minimapCloseup: minimapCropShot,
      skytreeCollapsed: skytreeAfterShot
    }
  };

  const reportPath = path.join(OUT_DIR, 'fix_1121_qa_report.json');
  fs.writeFileSync(reportPath, JSON.stringify(summary, null, 2));

  console.log('================================================================');
  console.log('[FIX_1121 QA] SUMMARY');
  console.log(`- Console Errors: ${errors.length}`);
  console.log(`- (A) Warning Banner Readable: ${warningLogMetrics.readableHorizontal} (log ${warningLogMetrics.logW}x${warningLogMetrics.logH}, barH=${warningLogMetrics.barH}, overlap=${warningLogMetrics.overlapWithHint})`);
  console.log(`- (B) Minimap High-Res & Updated Copy: ${!selectionCheck.hasOldEightZones && !minimapMetrics.hasOldLabel} (${minimapMetrics.internalW}x${minimapMetrics.internalH} -> CSS ${minimapMetrics.cssW}x${minimapMetrics.cssH})`);
  console.log(`- (C) Pre-Stage7 Intact: ${preStage7Check.intactBeforeStage7}`);
  console.log(`- (C-a) General Building (${bldgAfterHit2.name}): hit1=${bldgAfterHit1?.state}(hp ${bldgAfterHit1?.hp}) -> hit2=${bldgAfterHit2.state}(hits=${bldgAfterHit2.hitCount}), climbSkipped=${bldgAfterHit2.climbSkipped}, roofSkipped=${bldgAfterHit2.roofSkipped}`);
  console.log(`- (C-b) Skytree Collapse: state=${skytreeState?.state}, hits=${skytreeState?.hitCount} (attempts=${skytreeChargeAttempts})`);
  console.log(`- Destructibles: totalRecipes=${perfAndCounts.totalDestructibleRecipes}, loaded=${perfAndCounts.loadedDestructibles}, buckets=${perfAndCounts.bucketCount}`);
  console.log(`- Perf (SwiftShader): Center FPS=${perfAndCounts.statsAtCenter.fps} DC=${perfAndCounts.statsAtCenter.drawCalls} | Skytree FPS=${perfAndCounts.statsAtSkytree.fps} DC=${perfAndCounts.statsAtSkytree.drawCalls}`);
  console.log(`- Report JSON: ${reportPath}`);
  console.log('================================================================');

  const allPassed =
    errors.length === 0 &&
    !selectionCheck.hasOldEightZones &&
    !minimapMetrics.hasOldLabel &&
    warningLogMetrics.readableHorizontal &&
    preStage7Check.intactBeforeStage7 &&
    bldgAfterHit1?.state === 'cracked' &&
    bldgAfterHit2?.state === 'collapsed' &&
    bldgAfterHit2?.climbSkipped &&
    bldgAfterHit2?.roofSkipped &&
    skytreeState?.state === 'collapsed' &&
    skytreeState?.hitCount >= 5 &&
    skytreeState?.hitCount <= 10;

  if (!allPassed) {
    console.error('[FIX_1121 QA] ONE OR MORE CHECKS FAILED!');
    process.exitCode = 1;
    return;
  }
  console.log('[FIX_1121 QA] ALL CHECKS PASSED!');
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error('[FIX_1121 QA Fatal]', err);
  process.exit(1);
});
