// tests/playtest_qa.mjs
// 昆虫ワールド「密度と快適さ（GTA式）」QA・自動プレイ・実プレイ録画スクリプト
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
  const args = process.argv.slice(2);
  const testMode = args[0] || 'full'; // 'quick' | 'patrol' | 'full'
  console.log(`[QA Runner] Starting in mode: ${testMode}`);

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
  console.log('[QA Runner] Waiting for insect cards...');
  await page.waitForSelector('.insect-card', { timeout: 60000 });
  console.log('[QA Runner] Game initialized.');

  await sleep(1500);

  // カマキリを選択してゲーム開始
  await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.insect-card')];
    const mantisCard = cards.find((el) => el.textContent.includes('カマキリ')) || cards[2];
    if (mantisCard) mantisCard.click();
  });
  await sleep(800);
  await page.click('#start-game-btn');
  console.log('[QA Runner] Clicked start button, waiting for isPlaying...');
  await page.waitForFunction(() => window.insectGame && window.insectGame.isPlaying, { timeout: 30000 });
  console.log('[QA Runner] Game isPlaying is true!');
  await sleep(1500);

  const capturedFrames = [];
  let frameIndex = 0;

  async function captureFrame(label) {
    const filename = `frame_${String(frameIndex++).padStart(4, '0')}_${label}.png`;
    const filepath = path.join(SCREENSHOT_DIR, filename);
    await page.screenshot({ path: filepath });
    capturedFrames.push(filepath);

    const metrics = await page.evaluate(() => {
      const g = window.insectGame;
      const renderer = g.renderer;
      const rInfo = renderer.info.render;
      const wm = g.worldManager;
      const stats = wm ? wm.streamingStats : {};
      const pos = g.player ? g.player.position : { x: 0, y: 0, z: 0 };
      const currentZone = g.currentZoneId;
      const preyCount = g.preyManager ? g.preyManager.entities.length : 0;
      const hour = g.gameHour !== undefined ? g.gameHour.toFixed(1) : '--';
      const fov = g.camera ? g.camera.fov.toFixed(1) : '--';

      return {
        fps: g.currentFps,
        drawCalls: rInfo.calls,
        triangles: rInfo.triangles,
        nearChunks: stats.nearChunks,
        midChunks: stats.midChunks,
        farChunks: stats.farChunks,
        totalChunks: stats.totalChunks,
        visibleMeshes: stats.visibleMeshes,
        pos: { x: Number(pos.x.toFixed(1)), y: Number(pos.y.toFixed(1)), z: Number(pos.z.toFixed(1)) },
        zone: currentZone,
        preyCount,
        gameHour: hour,
        cameraFov: fov
      };
    });

    console.log(
      `[Frame ${frameIndex - 1}] ${label} | Zone:${metrics.zone} | Hour:${metrics.gameHour}h | FOV:${metrics.cameraFov} | Prey:${metrics.preyCount} | DC:${metrics.drawCalls} | Tris:${metrics.triangles} | FPS:${metrics.fps}`
    );
    return metrics;
  }

  const metricsList = [];

  // 1. 初期スポーン地点（上野公園）のキャプチャ
  metricsList.push(await captureFrame('01_ueno_spawn_day'));

  // 2. 移動の快適さテスト: 前進＆旋回、オートセンターとダイナミックFOVの点検
  console.log('[QA Runner] Testing movement and dynamic camera FOV...');
  for (let i = 0; i < 4; i++) {
    await page.keyboard.down('KeyW');
    await sleep(350);
    await page.keyboard.up('KeyW');
    await sleep(150);
  }
  metricsList.push(await captureFrame('02_after_movement_fov'));

  // 3. 捕食フィードバックのジュース点検（獲物の捕食シミュレーション）
  console.log('[QA Runner] Testing predation juice feedback (hitstop, particles, sound)...');
  const predationTestResult = await page.evaluate(() => {
    const g = window.insectGame;
    const p = g.player;
    const pm = g.preyManager;
    if (!p || !pm) return { success: false, reason: 'No player or preyManager' };

    // プレイヤーの直近にいる捕食可能な小型獲物を探す
    const edible = pm.entities.find((e) => e.alive && pm.canPlayerEat(p, e));
    if (!edible) return { success: false, reason: 'No edible prey found' };

    // 獲物の位置にプレイヤーを移動させて捕食を発動
    p.position.set(edible.position.x, edible.position.y, edible.position.z);
    pm.update(0.016, p, () => {}, () => {}, g.gameHour, g.camera);

    return {
      success: true,
      eatenPrey: edible.displayName,
      hitStopRemaining: g.juiceManager ? g.juiceManager.hitStopRemaining : 0,
      shakeRemaining: g.juiceManager ? g.juiceManager.shakeRemaining : 0,
      activeParticles: g.juiceManager ? g.juiceManager.particles.filter((pt) => pt.active).length : 0,
      gp: p.gp
    };
  });
  console.log('[QA Runner] Predation test result:', predationTestResult);
  await sleep(200);
  metricsList.push(await captureFrame('03_predation_juice_burst'));

  // 4. 時間帯生活パターン点検（昼 → 夕暮れ → 夜 の生態系・ライティング変化）
  console.log('[QA Runner] Testing time-of-day phases (Day -> Twilight -> Night)...');

  // 夕暮れ (17:30) に設定
  await page.evaluate(() => {
    window.insectGame.gameHour = 17.5;
    window.insectGame.worldManager.setTimeOfDay(17.5);
  });
  await sleep(400);
  metricsList.push(await captureFrame('04_time_twilight_17h'));

  // 夜 (22:00) に設定
  await page.evaluate(() => {
    window.insectGame.gameHour = 22.0;
    window.insectGame.worldManager.setTimeOfDay(22.0);
  });
  await sleep(400);
  metricsList.push(await captureFrame('05_time_night_22h'));

  // 5. 全地区巡回テスト（patrol / full モード）
  if (testMode === 'patrol' || testMode === 'full') {
    const targets = [
      // 既存ゾーン
      { id: 'ueno', name: '上野公園(不忍池)', x: 0, z: -82 },
      { id: 'skytree', name: '東京スカイツリー', x: 142, z: -88 },
      { id: 'sumida', name: '隅田川(吾妻橋)', x: 74, z: -55 },
      { id: 'shinjuku', name: '新宿都庁', x: -124, z: -82 },
      { id: 'shibuya', name: '渋谷交差点', x: -112, z: 78 },
      { id: 'tokyo_tower', name: '東京タワー', x: 10, z: 50 },
      { id: 'inside_car', name: '車の中(芝公園)', x: -27, z: 24 },
      { id: 'odaiba', name: 'お台場(球体ビル)', x: 138, z: 144 },
      // 新規拡張地区
      { id: 'akihabara', name: '秋葉原(電気街)', x: 35, z: -42 },
      { id: 'marunouchi', name: '東京駅丸の内', x: 10, z: 0 },
      { id: 'asakusa', name: '浅草両国', x: 82, z: -92 },
      { id: 'roppongi', name: '六本木(森タワー)', x: -42, z: 62 },
      { id: 'toyosu', name: '豊洲市場', x: 255, z: 160 },
      { id: 'shinagawa', name: '品川(車両基地)', x: 8, z: 155 },
      { id: 'ikebukuro', name: '池袋(サンシャイン)', x: -125, z: -205 },
      { id: 'inokashira', name: '井の頭公園', x: -275, z: 10 },
      { id: 'tamagawa', name: '多摩川河川敷', x: -95, z: 290 }
    ];

    console.log(`[QA Runner] Patrolling ${targets.length} districts for density and comfort...`);

    for (const t of targets) {
      await page.evaluate((target) => {
        const p = window.insectGame.player;
        if (p) {
          p.position.set(target.x, 0, target.z);
          p.velocity.set(0, 0, 0);
          const groundY = window.insectGame.worldManager.getGroundHeightAt(target.x, target.z, 0, p.worldScale);
          p.position.y = groundY;
        }
      }, t);

      await sleep(1000);
      const met = await captureFrame(`district_${t.id}`);
      metricsList.push({ target: t.name, ...met });
    }
  }

  // 動画作成（ffmpeg を使用）
  const videoPath = path.join(RECORDING_DIR, `density_comfort_${testMode}_${Date.now()}.mp4`);
  console.log(`[QA Runner] Encoding video to ${videoPath}...`);

  const listPath = path.join(RECORDING_DIR, 'frames.txt');
  const listContent =
    capturedFrames.map((f) => `file '${f}'\nduration 1.2`).join('\n') +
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

  console.log('================ QA REPORT ================');
  console.log(`Total Errors: ${errors.length}`);
  if (errors.length > 0) {
    console.error('Errors encountered:');
    errors.forEach((e) => console.error(' - ', e));
  }
  console.log(`Screenshots Captured: ${capturedFrames.length}`);
  console.log(`Predation Juice Test: ${predationTestResult.success ? 'PASSED' : 'FAILED'}`);
  console.log(`Video File: ${videoPath}`);
  console.log('===========================================');

  // JSON レポート保存
  fs.writeFileSync(
    path.join(RECORDING_DIR, 'latest_metrics.json'),
    JSON.stringify(
      {
        timestamp: new Date().toISOString(),
        errors,
        predationTestResult,
        metricsList,
        videoPath
      },
      null,
      2
    )
  );

  return { errors, metricsList, videoPath, predationTestResult };
}

main().catch((err) => {
  console.error('[QA Runner Fatal]', err);
  process.exit(1);
});
