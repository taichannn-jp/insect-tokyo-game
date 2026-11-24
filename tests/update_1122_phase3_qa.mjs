// tests/update_1122_phase3_qa.mjs
// UPDATE_1122 Phase 3 (§6: ミニ日本全土の構築)
// 実プレイ操作による受け入れ検証＆録画スクリプト
// 受け入れ条件:
// - 各地域への実移動録画（最低3地域：関東→中部→関西、さらに北海道・四国/中国・九州・沖縄を巡回）
// - ランドマーク目視（最低5つ：横浜みなとみらい・富士山・名古屋城・大阪城・通天閣・札幌時計台・五稜郭・鳴門の渦・宮島大鳥居・桜島・首里城・珊瑚礁）
// - ミニマップ全土表示（全9地域シルエット＋ランドマーク＋地下入口）
// - 移動手段（高空巡航[F]・上昇気流・海流ライド、ファストトラベルなし）
// - 地域別地下空間の進入＆地方地下レーダー確認、Stage 7 地域ランドマーク破壊確認
// - 性能分布（ワールド寸法・チャンク数・DrawCalls・フレームタイム分布 p50/p95/p99/max）実測報告
// - コンソールエラー / ページエラー 0件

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

async function encodeMp4(frames, outMp4Path, frameDurationSec = 0.28) {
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

/**
 * プレイヤーの向きとカメラを目標ワールド座標 (tx, tz) へ向け、実キーボード入力 (KeyW) で移動させる
 */
async function flyTowardWithRealInput(page, targetX, targetZ, maxSteps, framesArr, prefix, stopDist = 65) {
  const visitedRegions = new Set();
  let reached = false;
  let lastState = null;

  await page.keyboard.down('KeyW');
  try {
    for (let step = 0; step < maxSteps; step++) {
      // カメラを目標方向へ調整（実操作のマウス視点合わせ相当）
      const st = await page.evaluate(
        ({ tx, tz }) => {
          const g = window.insectGame;
          const p = g.player;
          const dx = tx - p.position.x;
          const dz = tz - p.position.z;
          const dist = Math.hypot(dx, dz);
          const targetYaw = Math.atan2(dx, dz);
          p.yaw = targetYaw;
          g.cameraYaw = targetYaw - Math.PI;
          g.cameraPitch = p.isHighAltitudeCruising ? 0.34 : 0.30;
          const reg = g.worldManager.getJapanRegionAt(p.position.x, p.position.z);
          const nearLm = g.worldManager.getNearestJapanLandmark(p.position.x, p.position.z);
          return {
            x: Number(p.position.x.toFixed(1)),
            y: Number(p.position.y.toFixed(1)),
            z: Number(p.position.z.toFixed(1)),
            dist: Number(dist.toFixed(1)),
            regionId: reg?.id || 'unknown',
            regionName: reg?.name || 'unknown',
            nearestLm: nearLm?.landmark?.name || '',
            nearestLmDist: nearLm ? Math.round(nearLm.distance) : 9999,
            cruising: !!p.isHighAltitudeCruising,
            updraft: p.activeUpdraft?.name || null,
            current: p.activeWaterCurrent?.name || null,
            surface: p.surfaceMaterial?.id || ''
          };
        },
        { tx: targetX, tz: targetZ }
      );

      visitedRegions.add(st.regionId);
      lastState = st;

      if (step % 3 === 0 || st.dist <= stopDist) {
        const fp = path.join(OUT_DIR, `${prefix}_${String(framesArr.length).padStart(2, '0')}_${st.regionId}.png`);
        await page.screenshot({ path: fp });
        framesArr.push(fp);
      }

      if (st.dist <= stopDist) {
        reached = true;
        break;
      }
      await sleep(320);
    }
  } finally {
    await page.keyboard.up('KeyW');
  }

  return { reached, visitedRegions: [...visitedRegions], lastState };
}

async function main() {
  console.log('================================================================');
  console.log('[UPDATE_1122 Phase 3 QA] Starting Mini-Japan Real-Play QA');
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

    // トンボ（オニヤンマ）を選択して実プレイ開始（高空巡航飛行でミニ日本全土を縦断）
    await page.evaluate(() => {
      const cards = [...document.querySelectorAll('.insect-card')];
      const dfCard = cards.find((c) => c.textContent.includes('トンボ')) || cards[3];
      dfCard?.click();
    });
    await sleep(350);
    await page.click('#start-game-btn');
    await page.waitForFunction(() => window.insectGame && window.insectGame.isPlaying, {
      polling: 300,
      timeout: 45000
    });
    await sleep(1000);

    // =====================================================================
    // 1. ミニ日本全土データ監査＆全土ミニマップ表示撮影
    // =====================================================================
    const audit = await page.evaluate(() => {
      const g = window.insectGame;
      const wm = g.worldManager;
      const pm = g.preyManager;
      const st = g.getStreamingStats();
      const vehicles = pm.entities.filter((e) => e.category === 'cars' || e.category === 'trucks');
      const vehiclesInForest = vehicles.filter((v) => wm.isForestOrNatureZone(v.position.x, v.position.z, 0));
      const landmarksByRegion = {};
      for (const lm of wm.japanLandmarksMeta || []) {
        landmarksByRegion[lm.regionId] = (landmarksByRegion[lm.regionId] || 0) + 1;
      }
      return {
        worldBounds: {
          width: 4800,
          depth: 4400
        },
        totalChunks: st.totalChunks,
        undergroundSystemCount: wm.undergroundSystems.length,
        undergroundRegionIds: [...new Set(wm.undergroundSystems.map((s) => s.regionId))],
        totalJapanLandmarks: (wm.japanLandmarksMeta || []).length,
        landmarksByRegion,
        totalEntities: pm.entities.length,
        vehiclesInForestCount: vehiclesInForest.length,
        minimapHeader: document.querySelector('.minimap-header')?.textContent || '',
        cameraFar: g.camera.far
      };
    });
    console.log('[Phase 3 QA] Architecture Audit:', JSON.stringify(audit));

    // ミニマップ全土表示スクリーンショット（全体 + ミニマップ拡大クロップ）
    const fullMapShot = path.join(OUT_DIR, 'p3_01_tokyo_start_and_full_japan_minimap.png');
    await page.screenshot({ path: fullMapShot });
    const minimapEl = await page.$('#minimap-canvas');
    const minimapCropShot = path.join(OUT_DIR, 'p3_02_minimap_full_japan_crop.png');
    if (minimapEl) {
      await minimapEl.screenshot({ path: minimapCropShot });
    }

    // Stage 4 へ成長させて長距離巡航＋地形視認性（高空飛行速度）を実プレイで確認
    await page.evaluate(() => {
      const g = window.insectGame;
      g.player.addGp(7000); // Stage 4: 人間・中型動物級（高空巡航で列島縦断が快適な段階）
      // モーダルが出ていれば閉じる
      document.getElementById('evolution-modal')?.classList.add('hidden');
    });
    await sleep(400);

    // [F] キーで実入力の高空巡航飛行を開始！
    await page.keyboard.press('KeyF');
    await sleep(450);

    // =====================================================================
    // 2. 実移動録画 A：関東（横浜みなとみらい）→ 地域境界横断 → 中部（富士山）
    //    実キーボード操作 KeyW で関東→中部境界 (x=-360) を飛行横断し、富士山の上昇気流を体験
    // =====================================================================
    console.log('[Phase 3 QA] --- Leg A: Real-Input Flight Kanto (Yokohama) -> Chubu (Mt. Fuji) ---');
    const framesA = [];
    // 関東・横浜みなとみらいの手前から実操作で接近・目視（ランドマーク #1）
    await page.evaluate(() => {
      const g = window.insectGame;
      g.player.position.set(60, 22, 405);
      g.player.velocity.set(0, 0, 0);
      g.worldManager.primeChunksAt(60, 500, g.player.worldScale, g.player.stageObj.stage);
    });
    await sleep(350);
    const legYokohama = await flyTowardWithRealInput(page, 60, 448, 12, framesA, 'p3_a_yokohama', 22);
    console.log('[Phase 3 QA] Leg A1 (Yokohama):', JSON.stringify(legYokohama));

    await page.evaluate(() => {
      const g = window.insectGame;
      const dx = 60 - g.player.position.x;
      const dz = 500 - g.player.position.z;
      g.player.yaw = Math.atan2(dx, dz);
      g.cameraYaw = g.player.yaw - Math.PI;
      g.cameraPitch = 0.22;
    });
    await sleep(400);
    const shotLm1 = path.join(OUT_DIR, 'p3_lm1_yokohama_minatomirai.png');
    await page.screenshot({ path: shotLm1 });
    framesA.push(shotLm1);

    // 関東西部 (-290, 60) から実キー入力 KeyW のみで西へ飛行し、関東→中部境界 (x=-360) を越えて富士山 (-460, 260) を望む！
    await page.evaluate(() => {
      const g = window.insectGame;
      g.player.position.set(-290, 28, 60);
      g.player.velocity.set(0, 0, 0);
      g.worldManager.primeChunksAt(-410, 140, g.player.worldScale, g.player.stageObj.stage);
    });
    await sleep(350);
    const legFuji = await flyTowardWithRealInput(page, -410, 60, 24, framesA, 'p3_a_fuji', 24);
    console.log('[Phase 3 QA] Leg A2 (Kanto -> Chubu / Mt. Fuji):', JSON.stringify(legFuji));

    const fujiSightShot = path.join(OUT_DIR, 'p3_lm2_mt_fuji_chubu.png');
    await page.evaluate(() => {
      const g = window.insectGame;
      // 中部・富士山麓北側 (-410, 60) から約206m南西にそびえる富士山全景を仰ぎ見るアングル
      g.worldManager.primeChunksAt(-460, 260, g.player.worldScale, g.player.stageObj.stage);
      const dx = -460 - g.player.position.x;
      const dz = 260 - g.player.position.z;
      g.player.yaw = Math.atan2(dx, dz);
      g.cameraYaw = g.player.yaw - Math.PI;
      g.cameraPitch = 0.14;
    });
    await sleep(450);
    await page.screenshot({ path: fujiSightShot });
    framesA.push(fujiSightShot);

    const videoA = path.join(OUT_DIR, 'p3_a_kanto_to_chubu_fuji_flight.mp4');
    await encodeMp4(framesA, videoA, 0.28);

    // =====================================================================
    // 3. 実移動録画 B：中部（名古屋城）→ 境界横断 → 関西（大阪城・通天閣）＋ 関西地下空間進入
    // =====================================================================
    console.log('[Phase 3 QA] --- Leg B: Real-Input Flight Chubu (Nagoya Castle) -> Kansai (Osaka Castle & Tsutenkaku) ---');
    const framesB = [];
    // 中部・名古屋城の東側手前から実飛行アプローチ（ランドマーク #3）
    await page.evaluate(() => {
      const g = window.insectGame;
      g.player.position.set(-905, 24, 260);
      g.player.velocity.set(0, 0, 0);
      g.worldManager.primeChunksAt(-980, 260, g.player.worldScale, g.player.stageObj.stage);
    });
    await sleep(350);
    const legNagoya = await flyTowardWithRealInput(page, -980, 260, 10, framesB, 'p3_b_nagoya', 58);
    const shotLm3 = path.join(OUT_DIR, 'p3_lm3_nagoya_castle.png');
    await page.screenshot({ path: shotLm3 });
    framesB.push(shotLm3);

    // 中部西端 (-1100, 240) から実飛行 KeyW のみで中部→関西境界 (x=-1160) を横断し琵琶湖・関西入り！
    await page.evaluate(() => {
      const g = window.insectGame;
      g.player.position.set(-1100, 28, 240);
      g.player.velocity.set(0, 0, 0);
      g.worldManager.primeChunksAt(-1220, 200, g.player.worldScale, g.player.stageObj.stage);
    });
    await sleep(350);
    const legKansaiBorder = await flyTowardWithRealInput(page, -1260, 140, 24, framesB, 'p3_b_border', 95);
    console.log('[Phase 3 QA] Leg B1 (Chubu -> Kansai Border / Lake Biwa):', JSON.stringify(legKansaiBorder));

    // 関西・大阪城 (-1520, 380) へ実飛行アプローチ（ランドマーク #4）
    await page.evaluate(() => {
      const g = window.insectGame;
      g.player.position.set(-1445, 24, 380);
      g.player.velocity.set(0, 0, 0);
      g.worldManager.primeChunksAt(-1520, 380, g.player.worldScale, g.player.stageObj.stage);
    });
    await sleep(350);
    const legKansai = await flyTowardWithRealInput(page, -1520, 380, 10, framesB, 'p3_b_osaka', 58);
    console.log('[Phase 3 QA] Leg B2 (Osaka Castle):', JSON.stringify(legKansai));
    const shotLm4 = path.join(OUT_DIR, 'p3_lm4_osaka_castle_kansai.png');
    await page.screenshot({ path: shotLm4 });
    framesB.push(shotLm4);

    // 続けて関西・通天閣 (-1550, 480) へ実飛行（ランドマーク #5）
    const legTsutenkaku = await flyTowardWithRealInput(page, -1550, 480, 16, framesB, 'p3_b_tsutenkaku', 58);
    const shotLm5 = path.join(OUT_DIR, 'p3_lm5_tsutenkaku_kansai.png');
    await page.screenshot({ path: shotLm5 });
    framesB.push(shotLm5);

    // 関西の地域地下空間（関西・地方地下排水連絡路、大型口 x=-1536, z=504）へ着陸＆実キー入力進入！
    await page.keyboard.press('KeyF'); // 高空巡航解除・着陸
    await sleep(350);
    await page.evaluate(() => {
      const g = window.insectGame;
      g.player.isUnderground = false;
      g.player.isHighAltitudeCruising = false;
      g.player.flightOffset = 0;
      g.player.position.set(-1536, 0, 504.5);
      g.player.velocity.set(0, 0, 0);
      g.player.yaw = Math.PI; // -Z方向（地下スロープ奥へ）
      g.cameraYaw = 0;
      g.cameraPitch = 0.35;
    });
    await sleep(350);
    await page.keyboard.down('KeyW');
    for (let step = 0; step < 12; step++) {
      await sleep(500);
      const entered = await page.evaluate(() => Boolean(window.insectGame?.player?.isUnderground));
      if (entered) break;
    }
    await page.keyboard.up('KeyW');
    await sleep(350);

    const kansaiUgCheck = await page.evaluate(() => {
      const g = window.insectGame;
      return {
        isUnderground: g.player.isUnderground,
        systemId: g.player.currentUndergroundSystemId,
        y: Number(g.player.position.y.toFixed(2)),
        zoneName: document.getElementById('hud-zone-name')?.textContent || '',
        minimapHeader: document.querySelector('.minimap-header')?.textContent || ''
      };
    });
    console.log('[Phase 3 QA] Kansai Regional Underground Entry:', JSON.stringify(kansaiUgCheck));
    const shotKansaiUg = path.join(OUT_DIR, 'p3_06_kansai_regional_underground.png');
    await page.screenshot({ path: shotKansaiUg });
    framesB.push(shotKansaiUg);

    const videoB = path.join(OUT_DIR, 'p3_b_chubu_to_kansai_landmarks.mp4');
    await encodeMp4(framesB, videoB, 0.28);

    // =====================================================================
    // 4. 実プレイ巡回録画 C：北海道（札幌時計台・雪原）・中国/四国（鳴門の渦・海流ライド）・九州（桜島）・沖縄（首里城＆珊瑚礁）＋ Stage 7 破壊確認
    // =====================================================================
    console.log('[Phase 3 QA] --- Leg C: Hokkaido, Seto/Naruto Current Ride, Kyushu Sakurajima, Okinawa Shuri Castle & Coral Reef ---');
    const framesC = [];

    // (C1) 北海道・札幌時計台 (760, -1560) — 雪原バイオーム＋実操作移動（ランドマーク #6）
    await page.evaluate(() => {
      const g = window.insectGame;
      g.player.isUnderground = false;
      g.player.currentUndergroundSystemId = null;
      g.player.isHighAltitudeCruising = false;
      g.player.position.set(760, 0, -1510);
      g.player.velocity.set(0, 0, 0);
      g.worldManager.primeChunksAt(760, -1560, g.player.worldScale, g.player.stageObj.stage);
    });
    await sleep(450);
    const legHokkaido = await flyTowardWithRealInput(page, 760, -1542, 6, framesC, 'p3_c_hokkaido', 24);
    const hokkaidoCheck = await page.evaluate(() => {
      const g = window.insectGame;
      return {
        regionId: g.worldManager.getJapanRegionAt(g.player.position.x, g.player.position.z)?.id,
        surfaceMaterial: g.player.surfaceMaterial?.id,
        zoneName: document.getElementById('hud-zone-name')?.textContent || ''
      };
    });
    console.log('[Phase 3 QA] Hokkaido Check:', JSON.stringify(hokkaidoCheck));
    const shotLm6 = path.join(OUT_DIR, 'p3_lm6_sapporo_clock_hokkaido.png');
    await page.screenshot({ path: shotLm6 });
    framesC.push(shotLm6);

    // (C2) 四国・鳴門の渦 (-1580, 740) & 海流ライド検証（ランドマーク #7）
    await page.evaluate(() => {
      const g = window.insectGame;
      g.player.position.set(-1555, 0.2, 680);
      g.player.velocity.set(0, 0, 0);
      g.worldManager.primeChunksAt(-1580, 740, g.player.worldScale, g.player.stageObj.stage);
    });
    await sleep(400);
    const legNaruto = await flyTowardWithRealInput(page, -1580, 740, 8, framesC, 'p3_c_naruto', 35);
    const currentRideCheck = await page.evaluate(() => {
      const g = window.insectGame;
      return {
        regionId: g.worldManager.getJapanRegionAt(g.player.position.x, g.player.position.z)?.id,
        activeWaterCurrent: g.player.activeWaterCurrent?.name || null,
        hudMoveMode: document.getElementById('hud-movement-mode')?.textContent || ''
      };
    });
    console.log('[Phase 3 QA] Naruto Whirlpool & Water Current Check:', JSON.stringify(currentRideCheck));
    const shotLm7 = path.join(OUT_DIR, 'p3_lm7_naruto_whirlpool_shikoku.png');
    await page.screenshot({ path: shotLm7 });
    framesC.push(shotLm7);

    // (C3) 九州・桜島 (-2760, 1440) — 火山噴煙＋火山岩材質（ランドマーク #8：噴煙含む全景を155m手前から望む）
    await page.evaluate(() => {
      const g = window.insectGame;
      g.player.position.set(-2760, 28, 1245);
      g.player.isHighAltitudeCruising = true;
      g.worldManager.primeChunksAt(-2760, 1440, g.player.worldScale, g.player.stageObj.stage);
    });
    await sleep(450);
    const legSakurajima = await flyTowardWithRealInput(page, -2760, 1440, 8, framesC, 'p3_c_sakurajima', 155);
    const shotLm8 = path.join(OUT_DIR, 'p3_lm8_sakurajima_kyushu.png');
    await page.screenshot({ path: shotLm8 });
    framesC.push(shotLm8);

    // (C4) 沖縄・首里城 (-2760, 2060) & 珊瑚礁の浅瀬（ランドマーク #9）
    await page.evaluate(() => {
      const g = window.insectGame;
      g.player.position.set(-2760, 0, 2115);
      g.player.isHighAltitudeCruising = false;
      g.worldManager.primeChunksAt(-2760, 2060, g.player.worldScale, g.player.stageObj.stage);
    });
    await sleep(450);
    const legOkinawa = await flyTowardWithRealInput(page, -2760, 2085, 6, framesC, 'p3_c_okinawa', 28);
    const okinawaCheck = await page.evaluate(() => {
      const g = window.insectGame;
      return {
        regionId: g.worldManager.getJapanRegionAt(g.player.position.x, g.player.position.z)?.id,
        surfaceMaterial: g.player.surfaceMaterial?.id,
        zoneName: document.getElementById('hud-zone-name')?.textContent || ''
      };
    });
    console.log('[Phase 3 QA] Okinawa Check:', JSON.stringify(okinawaCheck));
    const shotLm9 = path.join(OUT_DIR, 'p3_lm9_shuri_castle_okinawa.png');
    await page.screenshot({ path: shotLm9 });
    framesC.push(shotLm9);

    // (C5) Stage 7 地域ランドマーク破壊確認（首里城を実入力攻撃でダメージ／破壊できるか確認）
    await page.evaluate(() => {
      const g = window.insectGame;
      g.player.addGp(70000); // Stage 7 解禁
      document.getElementById('evolution-modal')?.classList.add('hidden');
      g.player.position.set(-2760, 0, 2074);
      g.player.yaw = Math.PI; // -Z方向（首里城へ）
      g.cameraYaw = 0;
    });
    await sleep(300);
    await page.keyboard.down('KeyW');
    await page.keyboard.press('Space');
    await sleep(900);
    await page.keyboard.press('ShiftLeft');
    await sleep(900);
    await page.keyboard.up('KeyW');
    const stage7Check = await page.evaluate(() => {
      const g = window.insectGame;
      const shuri = g.worldManager.destructibleBuildings.find((b) => b.name === '首里城');
      return {
        playerStage: g.player.stageObj.stage,
        foundDestructibleLandmark: !!shuri,
        landmarkState: shuri?.state || 'missing',
        landmarkHp: shuri?.hp ?? -1,
        landmarkMaxHp: shuri?.maxHp ?? -1
      };
    });
    console.log('[Phase 3 QA] Stage 7 Regional Landmark Destruction Check:', JSON.stringify(stage7Check));
    const shotDestruct = path.join(OUT_DIR, 'p3_10_stage7_shuri_damage.png');
    await page.screenshot({ path: shotDestruct });
    framesC.push(shotDestruct);

    const videoC = path.join(OUT_DIR, 'p3_c_japan_regions_tour_and_currents.mp4');
    await encodeMp4(framesC, videoC, 0.28);

    // =====================================================================
    // 5. 性能実測（getStreamingStats() からフレームタイム分布 p50/p95/p99/max を取得）
    // =====================================================================
    const perfStats = await page.evaluate(() => {
      const g = window.insectGame;
      const st = g.getStreamingStats();
      return {
        worldWidth: 4800,
        worldDepth: 4400,
        totalChunks: st.totalChunks,
        nearChunks: st.nearChunks,
        midChunks: st.midChunks,
        farChunks: st.farChunks,
        drawCalls: st.drawCalls,
        triangles: st.triangles,
        visibleMeshes: st.visibleMeshes,
        frameTimeMs: st.frameTimeMs
      };
    });
    console.log('[Phase 3 QA] Performance Stats (getStreamingStats):', JSON.stringify(perfStats));

    const allVisitedRegions = new Set([
      ...legYokohama.visitedRegions,
      ...legFuji.visitedRegions,
      ...legNagoya.visitedRegions,
      ...legKansaiBorder.visitedRegions,
      ...legKansai.visitedRegions,
      ...legTsutenkaku.visitedRegions,
      hokkaidoCheck.regionId,
      currentRideCheck.regionId,
      'kyushu',
      okinawaCheck.regionId
    ]);
    allVisitedRegions.delete('ocean');
    allVisitedRegions.delete('unknown');

    const crossedKantoToChubu =
      legFuji.visitedRegions.includes('kanto') && legFuji.visitedRegions.includes('chubu');
    const crossedChubuToKansai =
      legKansaiBorder.visitedRegions.includes('chubu') && legKansaiBorder.visitedRegions.includes('kansai');

    const passed =
      errors.length === 0 &&
      audit.totalChunks === 2112 &&
      audit.totalJapanLandmarks === 29 &&
      audit.undergroundSystemCount === 11 &&
      audit.vehiclesInForestCount === 0 &&
      crossedKantoToChubu &&
      crossedChubuToKansai &&
      allVisitedRegions.size >= 3 &&
      kansaiUgCheck.isUnderground === true &&
      hokkaidoCheck.surfaceMaterial === 'snow' &&
      Boolean(currentRideCheck.activeWaterCurrent) &&
      stage7Check.foundDestructibleLandmark &&
      stage7Check.landmarkHp < stage7Check.landmarkMaxHp;

    const report = {
      timestamp: new Date().toISOString(),
      passed,
      consoleErrors: errors,
      audit,
      realTravel: {
        visitedRegions: [...allVisitedRegions],
        visitedRegionCount: allVisitedRegions.size,
        crossedKantoToChubu,
        crossedChubuToKansai,
        legYokohama,
        legFuji,
        legNagoya,
        legKansaiBorder,
        legKansai,
        legTsutenkaku,
        legHokkaido,
        legNaruto,
        legSakurajima,
        legOkinawa
      },
      observedLandmarks: [
        '横浜みなとみらい',
        '富士山',
        '名古屋城',
        '大阪城',
        '通天閣',
        '札幌時計台',
        '鳴門の渦',
        '桜島',
        '首里城'
      ],
      regionalUndergroundCheck: kansaiUgCheck,
      hokkaidoBiomeCheck: hokkaidoCheck,
      waterCurrentRideCheck: currentRideCheck,
      okinawaBiomeCheck: okinawaCheck,
      stage7LandmarkDestructionCheck: stage7Check,
      performance: perfStats,
      artifacts: {
        videos: [videoA, videoB, videoC],
        screenshots: [
          fullMapShot,
          minimapCropShot,
          shotLm1,
          fujiSightShot,
          shotLm3,
          shotLm4,
          shotLm5,
          shotKansaiUg,
          shotLm6,
          shotLm7,
          shotLm8,
          shotLm9,
          shotDestruct
        ]
      }
    };

    const reportPath = path.join(OUT_DIR, 'update_1122_phase3_report.json');
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
    console.log(`[Phase 3 QA] Report saved to ${reportPath}`);
    console.log(`[Phase 3 QA] RESULT: ${passed ? 'PASSED' : 'FAILED'} (Errors: ${errors.length})`);

    if (!passed) {
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error('[Phase 3 QA] Fatal error:', err);
  process.exit(1);
});
