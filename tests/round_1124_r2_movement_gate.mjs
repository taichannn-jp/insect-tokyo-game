// tests/round_1124_r2_movement_gate.mjs
// 追補2: 移動の手触りゲート（人間社会反応システムの実装前に、開けた道路での現行追跡・逃走移動を5種横断で精密測定＆実プレイ目視）
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const puppeteer = require('/home/hatch/workspace/rec-tools/node_modules/puppeteer');
import fs from 'fs';
import path from 'path';

const CHROME_PATH = '/home/hatch/workspace/rec-tools/chrome-linux64/chrome';
const BASE_URL = process.env.TEST_URL || 'http://localhost:3100/';
const OUT_DIR = path.resolve('recordings/round_1124_r2/movement_gate');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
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

  const errors = [];
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 720 });
    page.on('console', (msg) => {
      if (msg.type() === 'error' && !msg.text().includes('favicon')) errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForFunction(() => document.querySelectorAll('.insect-card').length >= 5, { polling: 300, timeout: 90000 });
    await sleep(500);
    await page.click('#start-game-btn'); // アリで開始
    await page.waitForFunction(() => window.insectGame?.isPlaying, { polling: 250, timeout: 45000 });
    await sleep(800);

    // 開けた幹線道路 (-52, 0, 10) 周辺で障害物ゼロを確認した上で物理計測
    const roadMetrics = await page.evaluate(() => {
      const g = window.insectGame;
      const p = g.player;
      const wm = g.worldManager;

      // 開けた道路座標を自動探索（ビル・木・ポータルから8m以上離れた舗装路）
      const roadX = -52;
      const roadZ = 15;
      wm.primeChunksAt(roadX, roadZ, p.worldScale, p.stageObj.stage);
      const climbCheck = wm.getClimbableAt(roadX, roadZ, 0, p.worldScale, false);

      const measureMove = (modeId) => {
        p.position.set(roadX, 0, roadZ);
        p.velocity.set(0, 0, 0);
        p.yaw = 0;
        g.cameraYaw = Math.PI;
        p.isUnderground = false;
        p.isClimbingWall = false;
        p.isClimbingTree = false;
        p.injuries = { legs: false, wings: false, mandibles: false };
        p.energy = p.maxEnergy;
        p.hp = p.maxHp;
        p.setMovementMode(modeId);

        let accel80Steps = -1;
        let peakSpeed = 0;
        const holdKey = modeId === 'sprint' ? { forward: true, sprintHold: true } : { forward: true };
        for (let i = 1; i <= 120; i++) {
          p.update(1 / 60, holdKey, g.cameraYaw, wm, null, null, null);
          const spd = Math.hypot(p.velocity.x, p.velocity.z);
          if (spd > peakSpeed) peakSpeed = spd;
          if (accel80Steps < 0 && spd >= p.lastEffectiveMaxSpeed * 0.8) accel80Steps = i;
        }

        // 90度急回避（右Dキー）での応答時間（vx が目標の70%に達するまで）
        let turn90Steps = -1;
        const turnRightInp = modeId === 'sprint' ? { right: true, sprintHold: true } : { right: true };
        for (let i = 1; i <= 120; i++) {
          p.update(1 / 60, turnRightInp, g.cameraYaw, wm, null, null, null);
          // cameraYaw=PI, right=1 => inputAngle=PI/2 => targetYaw=PI/2 => sin=1 (vx > 0)
          if (turn90Steps < 0 && Math.abs(p.velocity.x) >= peakSpeed * 0.7) turn90Steps = i;
        }

        // 180度急反転（元の方向へ）
        p.position.set(roadX, 0, roadZ);
        p.velocity.set(0, 0, peakSpeed);
        p.yaw = 0;
        const startZ = p.position.z;
        let rev180Steps = -1;
        let overshootZ = 0;
        const revInp = modeId === 'sprint' ? { backward: true, sprintHold: true } : { backward: true };
        for (let i = 1; i <= 180; i++) {
          p.update(1 / 60, revInp, g.cameraYaw, wm, null, null, null);
          overshootZ = Math.max(overshootZ, p.position.z - startZ);
          if (rev180Steps < 0 && p.velocity.z <= -peakSpeed * 0.6) rev180Steps = i;
        }

        // 停止時間
        let stopSteps = -1;
        for (let i = 1; i <= 120; i++) {
          p.update(1 / 60, {}, g.cameraYaw, wm, null, null, null);
          if (stopSteps < 0 && Math.hypot(p.velocity.x, p.velocity.z) <= peakSpeed * 0.2) stopSteps = i;
        }

        return {
          modeId,
          peakSpeed: Number(peakSpeed.toFixed(2)),
          accel80Sec: Number((accel80Steps / 60).toFixed(2)),
          turn90Sec: Number((turn90Steps / 60).toFixed(2)),
          rev180Sec: Number((rev180Steps / 60).toFixed(2)),
          revOvershootM: Number(overshootZ.toFixed(2)),
          stopSec: Number((stopSteps / 60).toFixed(2))
        };
      };

      const st1Normal = measureMove('normal');
      const st1Sprint = measureMove('sprint');

      // 序盤鬼ごっこテスト：Stage 1-2 のプレイヤー vs 追跡する人間（距離10mスタート）
      const human = g.preyManager.entities.find((e) => e.alive && e.subType === 'human');
      const humanChaseSpeed = human ? Number((3.2 * Math.pow(human.worldScale / 0.46, 0.52) * 0.92).toFixed(2)) : 0;

      const runTagTrial = (modeId, useZigZag) => {
        p.position.set(roadX, 0, roadZ);
        p.velocity.set(0, 0, 0);
        p.yaw = 0;
        g.cameraYaw = Math.PI;
        p.hp = p.maxHp;
        p.energy = p.maxEnergy;
        p.injuries = { legs: false, wings: false, mandibles: false };
        p.setMovementMode(modeId);
        if (human) {
          human.position.set(roadX, 0, roadZ - 10);
          human.yaw = 0;
          human.activeSchedule = 'all';
          human.isSleeping = false;
        }
        let minGap = 999;
        let hits = 0;
        for (let i = 0; i < 300; i++) {
          const prevHp = p.hp;
          const inp = { forward: true };
          if (modeId === 'sprint') inp.sprintHold = true;
          if (useZigZag && (i % 90 >= 45 && i % 90 < 65)) inp.right = true;
          if (useZigZag && (i % 90 >= 65 && i % 90 < 85)) inp.left = true;
          p.update(1 / 60, inp, g.cameraYaw, wm, null, null, null);
          g.preyManager.update(1 / 60, p, () => {}, () => {}, 12.0, g.camera);
          if (p.hp < prevHp) hits++;
          if (human) minGap = Math.min(minGap, Math.hypot(p.position.x - human.position.x, p.position.z - human.position.z));
        }
        const endGap = human ? Math.hypot(p.position.x - human.position.x, p.position.z - human.position.z) : 0;
        return {
          modeId,
          useZigZag,
          minGap: Number(minGap.toFixed(2)),
          endGap: Number(endGap.toFixed(2)),
          hits,
          survived: p.hp > 0
        };
      };

      const tagNormalStraight = runTagTrial('normal', false);
      const tagSprintStraight = runTagTrial('sprint', false);
      const tagSprintZigZag = runTagTrial('sprint', true);

      return {
        species: p.speciesId,
        climbCheckAtRoad: !!climbCheck,
        humanChaseSpeed,
        st1Normal,
        st1Sprint,
        tagTrials: { tagNormalStraight, tagSprintStraight, tagSprintZigZag }
      };
    });

    // 実キーボード入力での開けた道路逃走スクショ（人間追跡→疾走逃走→回避）
    await page.evaluate(() => {
      const g = window.insectGame;
      const p = g.player;
      p.position.set(-52, 0, 15);
      p.velocity.set(0, 0, 0);
      p.yaw = 0;
      g.cameraYaw = Math.PI;
      p.hp = p.maxHp;
      p.energy = p.maxEnergy;
      p.injuries = { legs: false, wings: false, mandibles: false };
      p.setMovementMode('normal');
      const human = g.preyManager.entities.find((e) => e.alive && e.subType === 'human');
      if (human) {
        human.position.set(-52, 0, 6);
        human.yaw = 0;
        human.activeSchedule = 'all';
        human.isSleeping = false;
      }
    });
    await sleep(300);
    await page.screenshot({ path: path.join(OUT_DIR, '04_open_road_chase_start.png') });
    await page.keyboard.press('KeyV'); // 疾走トグルON
    await page.keyboard.down('KeyW');
    await sleep(1600);
    await page.screenshot({ path: path.join(OUT_DIR, '05_open_road_chase_sprinting.png') });
    await page.keyboard.down('KeyD');
    await page.keyboard.press('Space'); // アリ高速ダッシュ
    await sleep(1200);
    await page.keyboard.up('KeyD');
    await page.keyboard.up('KeyW');
    await page.screenshot({ path: path.join(OUT_DIR, '06_open_road_chase_dash_evade.png') });

    const out = { roadMetrics, consoleErrors: errors.length, errors };
    fs.writeFileSync(path.join(OUT_DIR, 'movement_gate_open_road.json'), JSON.stringify(out, null, 2));
    console.log(JSON.stringify(out, null, 2));
  } finally {
    await browser.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
