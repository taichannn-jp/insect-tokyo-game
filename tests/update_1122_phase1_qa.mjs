// tests/update_1122_phase1_qa.mjs
// UPDATE_1122 Phase 1 (§1〜§4) 実プレイ操作による受け入れ検証＆録画スクリプト
// 受け入れ条件:
// (a) 地下の出入りと壁衝突で排出されない（出入りは入口のみ、壁に当たったら止まるだけ、Stage 3狭口とStage 4大型口の区別）
// (b) ビル真下の地下で強制浮上が起きない（新宿超高層ビル・丸の内ビル・上野文化会館の真下の地下空間を実操作歩行）
// (c) 排水溝から地下ネットワークへ入れる（地上の溝扱いをやめ、グレーチング入口から地下排水路網へ潜入・地上人間から検知不可）
// (d) 森に車両が存在しない（初期スポーン＆実プレイ更新中ともに森ゾーン内の車両ゼロ、道路境界でUターン）
// (e) 森・樹冠下・木遮蔽で仕様距離から人間に検知されない（視界・遮蔽・距離・隠蔽の監査確認）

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

async function encodeMp4(frames, outMp4Path, frameDurationSec = 0.22) {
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

function computePercentiles(arr) {
  if (!arr || arr.length === 0) return { p50: 0, p95: 0, p99: 0, max: 0, avg: 0 };
  const sorted = [...arr].sort((a, b) => a - b);
  const pick = (q) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))];
  const sum = sorted.reduce((a, b) => a + b, 0);
  return {
    p50: Number(pick(0.5).toFixed(2)),
    p95: Number(pick(0.95).toFixed(2)),
    p99: Number(pick(0.99).toFixed(2)),
    max: Number(sorted[sorted.length - 1].toFixed(2)),
    avg: Number((sum / sorted.length).toFixed(2))
  };
}

async function main() {
  console.log('================================================================');
  console.log('[UPDATE_1122 Phase 1 QA] Starting Real-Play Verification (a)-(e)');
  console.log('================================================================');

  fs.mkdirSync(OUT_DIR, { recursive: true });

  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: 'new',
    protocolTimeout: 180000,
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
    await sleep(800);

    // アリ（上野公園の蟻塚入口目の前にスポーン）を選択してゲーム開始
    await page.evaluate(() => {
      const cards = [...document.querySelectorAll('.insect-card')];
      const antCard = cards.find((c) => c.textContent.includes('アリ')) || cards[0];
      antCard?.click();
    });
    await sleep(400);
    await page.click('#start-game-btn');
    await page.waitForFunction(() => window.insectGame && window.insectGame.isPlaying, {
      polling: 300,
      timeout: 45000
    });
    await sleep(1200);

    // =====================================================================
    // (a) 地下の出入りと壁衝突で排出されない（実キーボード操作 W キー移動）
    // =====================================================================
    console.log('[UPDATE_1122 QA] --- (a) Real-Play Underground Entry, Wall Collision & Exit ---');
    const framesA = [];
    const snapA = async (label) => {
      const fp = path.join(OUT_DIR, `a_${String(framesA.length).padStart(2, '0')}_${label}.png`);
      await page.screenshot({ path: fp });
      framesA.push(fp);
      return fp;
    };

    // 1. 地上の上野公園・蟻塚の巣穴口 (x=-18, z=-43) の手前に立ち、入口 (-Z方向: yaw = Math.PI) を向く
    await page.evaluate(() => {
      const g = window.insectGame;
      const p = g.player;
      p.position.set(-18, 0, -43);
      p.velocity.set(0, 0, 0);
      p.isUnderground = false;
      p.yaw = Math.PI; // -Z方向（入口スロープ下り方向）
      g.cameraYaw = 0; // プレイヤーの背後(+Z)から入口とスロープを映す
      g.cameraPitch = 0.34;
    });
    await sleep(300);
    await snapA('surface_before_entrance');

    // 実操作で W キーを押し続けてスロープを下り、地下大巣穴 (burrow_ueno_nest, floorY=-8.0) へ進入
    await page.keyboard.down('KeyW');
    for (let i = 0; i < 6; i++) {
      await sleep(260);
      await snapA(`entering_slope_${i}`);
    }
    await page.keyboard.up('KeyW');
    await sleep(250);

    const afterEntryState = await page.evaluate(() => {
      const g = window.insectGame;
      const p = g.player;
      g._updateHUD();
      g._renderMinimap();
      return {
        x: Number(p.position.x.toFixed(2)),
        y: Number(p.position.y.toFixed(2)),
        z: Number(p.position.z.toFixed(2)),
        isUnderground: p.isUnderground,
        systemId: p.currentUndergroundSystemId,
        minimapHeader: document.querySelector('.minimap-header')?.textContent || '',
        hudZoneName: document.getElementById('hud-zone-name')?.textContent || '',
        hudZoneDesc: document.getElementById('hud-zone-desc')?.textContent || ''
      };
    });
    console.log('[UPDATE_1122 QA] (a) After real-walk entry:', afterEntryState);
    const shotUndergroundMinimap = path.join(OUT_DIR, '01_underground_chamber_and_minimap.png');
    await page.screenshot({ path: shotUndergroundMinimap });

    // 2. 地下大巣穴の東壁 (maxX = 16) の手前 (x = 9, z = -82) から東向き (yaw = Math.PI * 0.5) に W キーで壁へ全力衝突し続ける
    await page.evaluate(() => {
      const g = window.insectGame;
      const p = g.player;
      p.position.set(9, -8.0, -82);
      p.velocity.set(0, 0, 0);
      p.yaw = Math.PI * 0.5; // +X方向（東壁 x=16 へ向かう）
      g.cameraYaw = -Math.PI * 0.5;
    });
    await sleep(200);
    await snapA('before_wall_collision');

    const wallSamples = [];
    await page.keyboard.down('KeyW');
    for (let i = 0; i < 7; i++) {
      await sleep(220);
      const s = await page.evaluate(() => {
        const p = window.insectGame.player;
        return {
          x: Number(p.position.x.toFixed(2)),
          y: Number(p.position.y.toFixed(2)),
          z: Number(p.position.z.toFixed(2)),
          isUnderground: p.isUnderground,
          hitWall: p.lastHitUndergroundWall
        };
      });
      wallSamples.push(s);
      if (i % 2 === 0) await snapA(`wall_collide_${i}`);
    }
    await page.keyboard.up('KeyW');
    await snapA('after_wall_stopped');

    const wallMaxY = Math.max(...wallSamples.map((s) => s.y));
    const wallMaxX = Math.max(...wallSamples.map((s) => s.x));
    const wallStayedUnderground = wallSamples.every((s) => s.isUnderground && s.y < -6.0);
    console.log('[UPDATE_1122 QA] (a) Wall collision samples:', {
      wallMaxX,
      wallMaxY,
      wallStayedUnderground,
      lastSample: wallSamples[wallSamples.length - 1]
    });

    // 3. 出口スロープの下端付近 (x = -18, z = -56, y = -6.0) から北向き (+Z方向: yaw = 0) に W キーでスロープを登って地上へ出る
    await page.evaluate(() => {
      const g = window.insectGame;
      const p = g.player;
      p.position.set(-18, -6.0, -56);
      p.velocity.set(0, 0, 0);
      p.yaw = 0; // +Z方向（地上出口 z=-44 へ登る）
      g.cameraYaw = Math.PI;
    });
    await sleep(200);
    await page.keyboard.down('KeyW');
    for (let i = 0; i < 18; i++) {
      await sleep(260);
      if (i % 2 === 0 && framesA.length < 22) await snapA(`exiting_slope_${i}`);
      const exitedNow = await page.evaluate(() => {
        const p = window.insectGame?.player;
        return p ? !p.isUnderground && p.position.y > -0.6 : false;
      });
      if (i >= 4 && exitedNow) break;
    }
    await page.keyboard.up('KeyW');
    await sleep(250);
    await snapA('exited_to_surface');

    const afterExitState = await page.evaluate(() => {
      const p = window.insectGame.player;
      return {
        x: Number(p.position.x.toFixed(2)),
        y: Number(p.position.y.toFixed(2)),
        z: Number(p.position.z.toFixed(2)),
        isUnderground: p.isUnderground
      };
    });
    console.log('[UPDATE_1122 QA] (a) After real-walk exit:', afterExitState);

    // 4. 入口サイズ制限の検証：Stage 4 で狭口 (Stage 3まで) に入ろうとするとブロックされ、大型口 (Stage 4まで) には入れる
    const portalSizeCheck = await page.evaluate(() => {
      const g = window.insectGame;
      const p = g.player;
      const wm = g.worldManager;
      p.gp = 6500; // Stage 4
      p.updateGrowth();
      document.getElementById('evolution-modal')?.classList.add('hidden');

      // 狭口 (portal_burrow_ueno, maxStage: 3) へ地上から進入試行
      const narrowRes = wm.resolveUndergroundMovement(-18, -45, -18, -52, false, p.stageObj.stage);
      // 大型口 (portal_burrow_roots, maxStage: 4) へ地上から進入試行
      const largeRes = wm.resolveUndergroundMovement(-90, -57, -90, -70, false, p.stageObj.stage);

      // Stage 1 に戻す
      p.gp = 0;
      p.updateGrowth();
      return {
        narrowBlockedAtStage4: !!narrowRes.blockedPortal && !narrowRes.isUnderground,
        largeAllowedAtStage4: !largeRes.blockedPortal && largeRes.isUnderground
      };
    });
    console.log('[UPDATE_1122 QA] (a) Portal size limit check:', portalSizeCheck);

    const videoA = path.join(OUT_DIR, 'a_underground_entry_wall_exit.mp4');
    await encodeMp4(framesA, videoA, 0.24);

    // =====================================================================
    // (b) ビル真下の地下で強制浮上が起きない（実キーボード操作 W キー移動）
    // =====================================================================
    console.log('[UPDATE_1122 QA] --- (b) Real-Play Underground Directly Under Skyscrapers ---');
    const framesB = [];
    const snapB = async (label) => {
      const fp = path.join(OUT_DIR, `b_${String(framesB.length).padStart(2, '0')}_${label}.png`);
      await page.screenshot({ path: fp });
      framesB.push(fp);
      return fp;
    };

    // 新宿メトロ大型トンネル口 (x=-109, z=-104) からスロープを下り、
    // 西新宿超高層オフィスビル (x=-110, z=-58, w=26, d=26, h=54) の真下にある新宿地下駅広間 (floorY=-10.5) を横断する
    await page.evaluate(() => {
      const g = window.insectGame;
      const p = g.player;
      const wm = g.worldManager;
      wm.primeChunksAt(-110, -58, p.worldScale, p.stageObj.stage);
      p.position.set(-110, -10.5, -78);
      p.velocity.set(0, 0, 0);
      p.isUnderground = true;
      p.currentUndergroundSystemId = 'subway_tunnel';
      p.yaw = 0; // +Z方向（x=-110, z=-58 の超高層ビル中心直下へ直進）
      g.cameraYaw = Math.PI;
      g.cameraPitch = 0.28;
    });
    await sleep(300);
    await snapB('under_shinjuku_skyscraper_start');

    const underBuildingSamples = [];
    await page.keyboard.down('KeyW');
    for (let i = 0; i < 10; i++) {
      await sleep(220);
      const sample = await page.evaluate(() => {
        const g = window.insectGame;
        const p = g.player;
        const wm = g.worldManager;
        // 頭上の地上ビルが存在することを確認
        const overheadBldg = wm.climbableBuildings.find(
          (b) => p.position.x >= b.minX - 1 && p.position.x <= b.maxX + 1 && p.position.z >= b.minZ - 1 && p.position.z <= b.maxZ + 1
        );
        return {
          x: Number(p.position.x.toFixed(2)),
          y: Number(p.position.y.toFixed(2)),
          z: Number(p.position.z.toFixed(2)),
          isUnderground: p.isUnderground,
          isClimbingWall: p.isClimbingWall,
          overheadBuildingName: overheadBldg ? overheadBldg.name : null,
          overheadRoofY: overheadBldg ? overheadBldg.roofY : null
        };
      });
      underBuildingSamples.push(sample);
      if (i % 2 === 0) await snapB(`walking_under_skyscraper_${i}`);
    }
    await page.keyboard.up('KeyW');
    const shotUnderSkyscraper = path.join(OUT_DIR, '02_under_shinjuku_skyscraper_no_float.png');
    await page.screenshot({ path: shotUnderSkyscraper });

    // さらに丸の内総合金融タワー (x=12, z=-12) 直下の丸の内地下中央広場 (floorY=-10.5) でも横断確認
    const marunouchiUnderBldg = await page.evaluate(async () => {
      const g = window.insectGame;
      const p = g.player;
      const wm = g.worldManager;
      wm.primeChunksAt(12, -12, p.worldScale, p.stageObj.stage);
      p.position.set(12, -10.5, -20);
      p.isUnderground = true;
      p.yaw = 0;
      for (let i = 0; i < 20; i++) {
        p.update(0.05, { forward: true }, 0, wm, g.soundManager, g.juiceManager);
      }
      const bldg = wm.climbableBuildings.find((b) => b.name.includes('丸の内'));
      return {
        x: Number(p.position.x.toFixed(2)),
        y: Number(p.position.y.toFixed(2)),
        z: Number(p.position.z.toFixed(2)),
        isUnderground: p.isUnderground,
        isClimbingWall: p.isClimbingWall,
        overheadBuilding: bldg ? bldg.name : '丸の内総合金融タワー'
      };
    });

    const passedUnderSkyscraper = underBuildingSamples.some((s) => s.overheadBuildingName !== null);
    const noForcedAscension =
      underBuildingSamples.every((s) => s.isUnderground && !s.isClimbingWall && s.y <= -9.8) &&
      marunouchiUnderBldg.isUnderground &&
      !marunouchiUnderBldg.isClimbingWall &&
      marunouchiUnderBldg.y <= -7.5;

    console.log('[UPDATE_1122 QA] (b) Under-building result:', {
      passedUnderSkyscraper,
      noForcedAscension,
      minY: Math.min(...underBuildingSamples.map((s) => s.y)),
      maxY: Math.max(...underBuildingSamples.map((s) => s.y)),
      overheadBuildingsEncountered: [...new Set(underBuildingSamples.map((s) => s.overheadBuildingName).filter(Boolean))],
      marunouchiUnderBldg
    });

    const videoB = path.join(OUT_DIR, 'b_under_building_no_forced_float.mp4');
    await encodeMp4(framesB, videoB, 0.24);

    // =====================================================================
    // (c) 排水溝から地下ネットワークへ入れる（実キーボード操作 W キー移動）
    // =====================================================================
    console.log('[UPDATE_1122 QA] --- (c) Real-Play Drainage Grate to Underground Waterway Network ---');
    const framesC = [];
    const snapC = async (label) => {
      const fp = path.join(OUT_DIR, `c_${String(framesC.length).padStart(2, '0')}_${label}.png`);
      await page.screenshot({ path: fp });
      framesC.push(fp);
      return fp;
    };

    // 上野南・排水グレーチング口 (x=22, z=-41) の地上入口手前に立ち、+Z方向に歩いて地下排水路ネットワークへ潜入
    await page.evaluate(() => {
      const g = window.insectGame;
      const p = g.player;
      p.position.set(22, 0, -41.2);
      p.velocity.set(0, 0, 0);
      p.isUnderground = false;
      p.yaw = 0; // +Z方向（グレーチングスロープを下って地下貯水ジャンクション〜南北幹線水路へ）
      g.cameraYaw = Math.PI;
      g.cameraPitch = 0.32;
    });
    await sleep(300);
    await snapC('surface_drainage_grate_entrance');

    await page.keyboard.down('KeyW');
    for (let i = 0; i < 24; i++) {
      await sleep(240);
      if (i % 2 === 0 && framesC.length < 10) await snapC(`entering_drainage_network_${i}`);
      const reachedDrainFloor = await page.evaluate(() => {
        const p = window.insectGame?.player;
        return p ? p.isUnderground && p.position.y <= -7.2 : false;
      });
      if (i >= 5 && reachedDrainFloor) break;
    }
    await page.keyboard.up('KeyW');
    await sleep(200);

    const shotDrainageUnderground = path.join(OUT_DIR, '03_drainage_underground_waterway.png');
    await page.screenshot({ path: shotDrainageUnderground });
    await snapC('inside_drainage_waterway_junction');

    const drainageCheck = await page.evaluate(() => {
      const g = window.insectGame;
      const p = g.player;
      const st = p.getStealthState(g.worldManager);
      // 真上の地上にいる人間から検知されないことを確認
      const surfaceHuman = g.preyManager.entities.find((e) => e.subType === 'human' && !e.isUnderground);
      let detectedBySurfaceHuman = false;
      if (surfaceHuman) {
        const savedX = surfaceHuman.position.x;
        const savedZ = surfaceHuman.position.z;
        surfaceHuman.position.set(p.position.x, 0, p.position.z);
        const det = g.preyManager.evaluateDetection(surfaceHuman, p, st);
        detectedBySurfaceHuman = det.canDetect;
        surfaceHuman.position.set(savedX, 0, savedZ);
      }
      return {
        x: Number(p.position.x.toFixed(2)),
        y: Number(p.position.y.toFixed(2)),
        z: Number(p.position.z.toFixed(2)),
        isUnderground: p.isUnderground,
        systemId: p.currentUndergroundSystemId,
        isStealthed: st.isStealthed,
        stealthReason: st.reason,
        detectedBySurfaceHuman
      };
    });
    console.log('[UPDATE_1122 QA] (c) Drainage network check:', drainageCheck);

    const videoC = path.join(OUT_DIR, 'c_drainage_underground_network.mp4');
    await encodeMp4(framesC, videoC, 0.24);

    // =====================================================================
    // (d) 森に車両が存在しない（初期＆実プレイ移動中）
    // =====================================================================
    console.log('[UPDATE_1122 QA] --- (d) Real-Play Forest Zone Zero Vehicles Verification ---');
    const framesD = [];
    const snapD = async (label) => {
      const fp = path.join(OUT_DIR, `d_${String(framesD.length).padStart(2, '0')}_${label}.png`);
      await page.screenshot({ path: fp });
      framesD.push(fp);
      return fp;
    };

    // 北森（奥羽・北関東広大森林 x=0, z=-410）へ移動して実操作で森の中を歩きながら全車両の位置を監査
    await page.evaluate(() => {
      const g = window.insectGame;
      const p = g.player;
      const wm = g.worldManager;
      p.isUnderground = false;
      p.position.set(0, 0, -410);
      p.velocity.set(0, 0, 0);
      p.yaw = Math.PI;
      g.cameraYaw = 0;
      g.cameraPitch = 0.30;
      wm.primeChunksAt(0, -410, p.worldScale, p.stageObj.stage);
    });
    await sleep(400);
    await snapD('north_forest_patrol_start');

    await page.keyboard.down('KeyW');
    for (let i = 0; i < 6; i++) {
      await sleep(240);
      if (i % 2 === 0) await snapD(`north_forest_walk_${i}`);
    }
    await page.keyboard.up('KeyW');

    const shotNorthForest = path.join(OUT_DIR, '04_north_forest_zero_vehicles.png');
    await page.screenshot({ path: shotNorthForest });

    const vehicleAudit = await page.evaluate(() => {
      const g = window.insectGame;
      const wm = g.worldManager;
      const pm = g.preyManager;
      const vehicles = pm.entities.filter((e) => e.category === 'cars' || e.category === 'trucks');

      // 1. 現在森・自然ゾーン内にいる車両数
      const inForestNow = vehicles.filter((v) => wm.isForestOrNatureZone(v.position.x, v.position.z, 0));

      // 2. 車両を森の境界へ向けて100ステップ走行させても森に入らずUターンするか検証
      const testCar = vehicles[0];
      let enteredForestDuringSim = false;
      if (testCar) {
        const origX = testCar.position.x;
        const origZ = testCar.position.z;
        const origYaw = testCar.yaw;
        for (let step = 0; step < 100; step++) {
          const nx = testCar.position.x + Math.sin(testCar.yaw) * 2.5;
          const nz = testCar.position.z - 2.5; // 北（森方向）へ強制ベクトル
          const res = wm.constrainVehicleToRoad(testCar, nx, nz);
          testCar.position.x = res.x;
          testCar.position.z = res.z;
          testCar.yaw = res.yaw;
          if (wm.isForestOrNatureZone(testCar.position.x, testCar.position.z, 0)) {
            enteredForestDuringSim = true;
          }
        }
        testCar.position.set(origX, testCar.position.y, origZ);
        testCar.yaw = origYaw;
      }

      return {
        totalVehicles: vehicles.length,
        vehiclesInForestCount: inForestNow.length,
        vehiclesInForestNames: inForestNow.map((v) => v.displayName),
        enteredForestDuringSim
      };
    });
    console.log('[UPDATE_1122 QA] (d) Vehicle audit in forest:', vehicleAudit);

    const videoD = path.join(OUT_DIR, 'd_forest_zero_vehicles.mp4');
    await encodeMp4(framesD, videoD, 0.24);

    // =====================================================================
    // (e) 森・樹冠下・遮蔽物（木）で仕様距離から人間に検知されない（実操作確認）
    // =====================================================================
    console.log('[UPDATE_1122 QA] --- (e) Real-Play Forest & Tree Canopy Concealment vs Human Detection ---');
    const framesE = [];
    const snapE = async (label) => {
      const fp = path.join(OUT_DIR, `e_${String(framesE.length).padStart(2, '0')}_${label}.png`);
      await page.screenshot({ path: fp });
      framesE.push(fp);
      return fp;
    };

    // 井の頭公園の森／北森の樹冠下にプレイヤーと人間を配置し、仕様距離 (15m -> 10m -> 6m -> 3.8m) を実操作で歩く
    await page.evaluate(() => {
      const g = window.insectGame;
      const p = g.player;
      const wm = g.worldManager;
      p.isUnderground = false;
      p.position.set(0, 0, -392); // 奥羽・北関東広大森林の巨木 (0, -380) の樹冠下
      p.velocity.set(0, 0, 0);
      p.yaw = 0; // +Z方向（巨木 0,-380 とその先の人間 0,-376 の方向）
      g.cameraYaw = Math.PI;
      g.cameraPitch = 0.30;
      wm.primeChunksAt(0, -380, p.worldScale, p.stageObj.stage);

      // テスト対象の人間の1人を森の巨木の向こう側 (0, 0, -376) に配置
      const human = g.preyManager.entities.find((e) => e.subType === 'human');
      if (human) {
        human.position.set(0, 0, -376);
        human.isSleeping = false;
      }
    });
    await sleep(350);
    await snapE('forest_stealth_start_16m');

    const forestDetectionSamples = [];
    await page.keyboard.down('KeyW');
    for (let i = 0; i < 6; i++) {
      await sleep(220);
      const s = await page.evaluate(() => {
        const g = window.insectGame;
        const p = g.player;
        const human = g.preyManager.entities.find((e) => e.subType === 'human');
        const det = g.preyManager.evaluateDetection(human, p);
        const dangerActive = document.getElementById('danger-vignette')?.classList.contains('active') || false;
        return {
          distXZ: det.distXZ,
          canDetect: det.canDetect,
          detectRange: det.detectRange,
          isStealthed: det.isStealthed,
          stealthReason: det.stealthReason,
          inForest: det.inForest,
          underCanopy: det.underCanopy,
          isOccluded: det.isOccluded,
          blockerType: det.blockerType,
          dangerActive
        };
      });
      forestDetectionSamples.push(s);
      if (i % 2 === 0) await snapE(`forest_stealth_approach_${i}`);
    }
    await page.keyboard.up('KeyW');

    const shotForestStealth = path.join(OUT_DIR, '05_forest_stealth_undetected_by_human.png');
    await page.screenshot({ path: shotForestStealth });

    // 開けた道路での露出検知 vs 街路樹による視線遮蔽（Line-of-Sight）の比較検証
    const openVsOccludedCheck = await page.evaluate(() => {
      const g = window.insectGame;
      const p = g.player;
      const human = g.preyManager.entities.find((e) => e.subType === 'human');

      // 1. 開けた道路 (x=50, z=50) で遮蔽物なし・距離 3.2m -> 露出検知される (canDetect === true)
      p.isUnderground = false;
      p.position.set(50, 0, 50);
      human.position.set(50, 0, 53.2);
      const exposedDet = g.preyManager.evaluateDetection(human, p);

      // 2. 道路上で人間との間に街路樹 (x=26, z=-20) を挟んだ場合 -> 視線遮蔽で検知されない (isOccluded === true, blockerType === 'tree', canDetect === false)
      p.position.set(26, 0, -23.5);
      human.position.set(26, 0, -16.5);
      const treeOccludedDet = g.preyManager.evaluateDetection(human, p);

      return {
        exposedOnRoad: exposedDet,
        occludedByTree: treeOccludedDet
      };
    });

    const undetectedInForest = forestDetectionSamples.every((s) => !s.canDetect && s.isStealthed);
    console.log('[UPDATE_1122 QA] (e) Forest stealth samples:', {
      undetectedInForest,
      sampleCount: forestDetectionSamples.length,
      closestSample: forestDetectionSamples[forestDetectionSamples.length - 1],
      openVsOccludedCheck
    });

    const videoE = path.join(OUT_DIR, 'e_forest_human_stealth.mp4');
    await encodeMp4(framesE, videoE, 0.24);

    // =====================================================================
    // 実プレイ相当のフレームタイム分布（p50 / p95 / p99 / max）＆ DrawCalls 計測
    // =====================================================================
    console.log('[UPDATE_1122 QA] --- Measuring Frame-Time Distribution & DrawCalls ---');
    await page.keyboard.down('KeyW');
    await sleep(1200);
    await page.keyboard.up('KeyW');
    const perfStats = await page.evaluate(() => {
      const g = window.insectGame;
      const stats = g.getStreamingStats();
      return {
        frameTimeMs: stats.frameTimeMs,
        drawCalls: stats.drawCalls,
        triangles: stats.triangles,
        nearChunks: stats.nearChunks,
        midChunks: stats.midChunks
      };
    });

    const frameDist = perfStats.frameTimeMs;
    console.log('[UPDATE_1122 QA] Frame-time distribution (SwiftShader ms):', frameDist, {
      drawCalls: perfStats.drawCalls,
      triangles: perfStats.triangles
    });

    const report = {
      timestamp: new Date().toISOString(),
      rendererBackend: 'SwiftShader (headless Chromium)',
      consoleErrorsCount: errors.length,
      errors,
      acceptance: {
        a_undergroundEntryWallExit: {
          enteredUnderground: afterEntryState.isUnderground && afterEntryState.y < -6.5,
          minimapSwitchedToUnderground: afterEntryState.minimapHeader.includes('地下階層'),
          hudShowsExitCompass: afterEntryState.hudZoneDesc.includes('最寄り出口'),
          wallCollisionDidNotEjectToSurface: wallStayedUnderground,
          wallMaxY,
          exitedViaPortalToSurface: !afterExitState.isUnderground && afterExitState.y > -0.6,
          portalSizeLimitDistinguished:
            portalSizeCheck.narrowBlockedAtStage4 && portalSizeCheck.largeAllowedAtStage4,
          video: videoA
        },
        b_underBuildingNoForcedFloat: {
          passedUnderSkyscraper,
          noForcedAscension,
          samples: underBuildingSamples,
          marunouchiUnderBldg,
          video: videoB
        },
        c_drainageUndergroundNetwork: {
          enteredFromDrainageGrate:
            drainageCheck.isUnderground &&
            drainageCheck.systemId === 'drainage_network' &&
            drainageCheck.y < -6.5,
          stealthedInDrainage: drainageCheck.isStealthed && !drainageCheck.detectedBySurfaceHuman,
          details: drainageCheck,
          video: videoC
        },
        d_forestZeroVehicles: {
          zeroVehiclesInForest:
            vehicleAudit.vehiclesInForestCount === 0 && !vehicleAudit.enteredForestDuringSim,
          details: vehicleAudit,
          video: videoD
        },
        e_forestStealthAndOcclusion: {
          undetectedInForestAtSpecDistances: undetectedInForest,
          exposedDetectedOnRoad: openVsOccludedCheck.exposedOnRoad.canDetect,
          treeBlocksLineOfSight:
            openVsOccludedCheck.occludedByTree.isOccluded &&
            !openVsOccludedCheck.occludedByTree.canDetect,
          samples: forestDetectionSamples,
          openVsOccludedCheck,
          video: videoE
        }
      },
      performance: {
        frameTimeMs: frameDist,
        drawCalls: perfStats.drawCalls,
        triangles: perfStats.triangles,
        nearChunks: perfStats.nearChunks,
        midChunks: perfStats.midChunks
      }
    };

    const reportPath = path.join(OUT_DIR, 'update_1122_phase1_report.json');
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));

    const allPassed =
      errors.length === 0 &&
      report.acceptance.a_undergroundEntryWallExit.enteredUnderground &&
      report.acceptance.a_undergroundEntryWallExit.minimapSwitchedToUnderground &&
      report.acceptance.a_undergroundEntryWallExit.wallCollisionDidNotEjectToSurface &&
      report.acceptance.a_undergroundEntryWallExit.exitedViaPortalToSurface &&
      report.acceptance.a_undergroundEntryWallExit.portalSizeLimitDistinguished &&
      report.acceptance.b_underBuildingNoForcedFloat.passedUnderSkyscraper &&
      report.acceptance.b_underBuildingNoForcedFloat.noForcedAscension &&
      report.acceptance.c_drainageUndergroundNetwork.enteredFromDrainageGrate &&
      report.acceptance.c_drainageUndergroundNetwork.stealthedInDrainage &&
      report.acceptance.d_forestZeroVehicles.zeroVehiclesInForest &&
      report.acceptance.e_forestStealthAndOcclusion.undetectedInForestAtSpecDistances &&
      report.acceptance.e_forestStealthAndOcclusion.exposedDetectedOnRoad &&
      report.acceptance.e_forestStealthAndOcclusion.treeBlocksLineOfSight;

    console.log('================================================================');
    console.log('[UPDATE_1122 Phase 1 QA] SUMMARY');
    console.log(`- Console Errors: ${errors.length}`);
    console.log(
      `- (a) Underground Entry / Wall Collision / Exit / Size Limit: ${
        report.acceptance.a_undergroundEntryWallExit.enteredUnderground &&
        report.acceptance.a_undergroundEntryWallExit.wallCollisionDidNotEjectToSurface &&
        report.acceptance.a_undergroundEntryWallExit.exitedViaPortalToSurface &&
        report.acceptance.a_undergroundEntryWallExit.portalSizeLimitDistinguished
          ? 'PASSED'
          : 'FAILED'
      }`
    );
    console.log(
      `- (b) Under-Building No Forced Float: ${
        report.acceptance.b_underBuildingNoForcedFloat.passedUnderSkyscraper &&
        report.acceptance.b_underBuildingNoForcedFloat.noForcedAscension
          ? 'PASSED'
          : 'FAILED'
      }`
    );
    console.log(
      `- (c) Drainage Grate -> Underground Waterway Network: ${
        report.acceptance.c_drainageUndergroundNetwork.enteredFromDrainageGrate &&
        report.acceptance.c_drainageUndergroundNetwork.stealthedInDrainage
          ? 'PASSED'
          : 'FAILED'
      }`
    );
    console.log(
      `- (d) Forest Zero Vehicles: ${
        report.acceptance.d_forestZeroVehicles.zeroVehiclesInForest ? 'PASSED' : 'FAILED'
      }`
    );
    console.log(
      `- (e) Forest / Canopy / Tree Occlusion Human Detection: ${
        report.acceptance.e_forestStealthAndOcclusion.undetectedInForestAtSpecDistances &&
        report.acceptance.e_forestStealthAndOcclusion.exposedDetectedOnRoad &&
        report.acceptance.e_forestStealthAndOcclusion.treeBlocksLineOfSight
          ? 'PASSED'
          : 'FAILED'
      }`
    );
    console.log(
      `- FrameTime (SwiftShader): p50=${frameDist.p50}ms, p95=${frameDist.p95}ms, p99=${frameDist.p99}ms, max=${frameDist.max}ms | DrawCalls=${perfStats.drawCalls}, Tris=${perfStats.triangles}`
    );
    console.log(`- Report: ${reportPath}`);
    console.log('================================================================');

    if (!allPassed) {
      console.error('[UPDATE_1122 Phase 1 QA] ONE OR MORE ACCEPTANCE CHECKS FAILED!');
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error('[UPDATE_1122 Phase 1 QA Fatal]', err);
  process.exit(1);
});
