// tests/round_1124_r2_balance_harness.mjs
// 追補（ロールモデル学習 1124 / Kimi K3 箱庭ハーネス方式）:
// 駆除チームの連携包囲・餌罠・道路封鎖・報道ヘリに対する逃走成功率・捕獲率を
// 実ゲームエンジン上で複数戦略×複数回（計40試行）高速定量測定するハーネス。
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const puppeteer = require('/home/hatch/workspace/rec-tools/node_modules/puppeteer');
import fs from 'fs';
import path from 'path';

const CHROME_PATH = '/home/hatch/workspace/rec-tools/chrome-linux64/chrome';
const BASE_URL = process.env.TEST_URL || 'http://localhost:3100/';
const OUT_DIR = path.resolve('recordings/round_1124_r2');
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
    await sleep(400);
    // カブトムシ（翅あり・中速・突進あり）でバランス測定
    await page.evaluate(() => {
      const cards = [...document.querySelectorAll('.insect-card')];
      const beetle = cards.find((c) => c.textContent.includes('カブトムシ')) || cards[0];
      beetle?.click();
    });
    await sleep(200);
    await page.click('#start-game-btn');
    await page.waitForFunction(() => window.insectGame?.isPlaying, { polling: 250, timeout: 45000 });
    await sleep(700);

    const results = await page.evaluate(() => {
      const g = window.insectGame;
      const p = g.player;
      const pm = g.preyManager;
      const sm = g.societyManager;
      const wm = g.worldManager;

      // Stage 3（minGp: 1800, パウンス解禁済・人間より小さく包囲捕獲が成立する中盤フェーズ）
      // で包囲逃走シミュレーションを実施
      if (p.gp < 2200) p.addGp(2200 - p.gp);

      // 決定論的疑似乱数（再現性確保）
      let seed = 112402;
      const rand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };

      const runTrial = (archetype, trialIdx) => {
        // 既存駆除隊員をクリア
        for (let i = pm.entities.length - 1; i >= 0; i--) {
          if (pm.entities[i].subType === 'exterminator') {
            g.scene.remove(pm.entities[i].mesh);
            pm.entities.splice(i, 1);
          }
        }
        sm.reset();

        // 開始地点：芝公園〜丸の内間の完全露出舗装大通り（drainage_pipe 範囲外・森林範囲外・隠蔽なし！）
        // 北東に丸の内地下換気口 (11, 26)、北に上野公園森 (-20, -64) がある戦術地形
        const startX = -14 + (rand() - 0.5) * 10;
        const startZ = 52 + (rand() - 0.5) * 8;
        wm.primeChunksAt(startX, startZ, p.worldScale, p.stageObj.stage);

        p.position.set(startX, 0, startZ);
        p.velocity.set(0, 0, 0);
        p.yaw = Math.PI; // 北(-Z)向き
        p.isUnderground = false;
        p.isHighAltitudeCruising = false;
        p.isClimbingWall = false;
        p.isClimbingTree = false;
        p.isFeeding = false;
        p.feedingTarget = null;
        p.grapplingTarget = null;
        p.draggingEntity = null;
        p.hp = p.maxHp;
        p.energy = p.maxEnergy;
        p.invincibleTimer = 0;
        p.trapSlowTimer = 0;
        p.trapSlowMult = 1.0;
        p.abilityActiveTimer = 0;
        p.abilityCooldownTimer = 0;
        p.pounceCooldown = 0;
        p.isPouncing = false;
        p.injuries = { legs: false, wings: false, mandibles: false };
        p.setMovementMode('normal');
        const startStealth = p.getStealthState(wm);

        // Lv.4〜5 包囲状況を構築（4方向包囲隊員＋餌罠＋道路封鎖＋報道ヘリ）
        sm.adjustWanted(74 + (trialIdx % 2) * 12, 'ハーネス包囲テスト', null);
        sm.lastKnownPlayerPos.set(startX, 0, startZ);
        sm.hasLastKnownPos = true;
        sm.timeSinceLastVisual = 0;

        const roles = ['point_chaser', 'flanker_left', 'flanker_right', 'interceptor'];
        const ringAngs = [0, Math.PI * 0.5, Math.PI, -Math.PI * 0.5];
        const squadDist = 11.5 + rand() * 3.0; // 近距離包囲開始（11.5〜14.5m）
        roles.forEach((role, idx) => {
          const a = ringAngs[idx] + (rand() - 0.5) * 0.35;
          const ex = pm.spawnEntity({
            category: 'humans',
            subType: 'exterminator',
            displayName: `駆除班(${role})`,
            requiredStage: 4,
            bodyLength: 1.76,
            gpValue: 950,
            x: startX + Math.sin(a) * squadDist,
            z: startZ + Math.cos(a) * squadDist,
            activeSchedule: 'all',
            isAggressivePredator: true,
            squadRole: role
          });
          ex.sprayTimer = 1.2 + rand() * 0.8;
          ex.netTimer = 1.8 + rand() * 1.0;
        });

        // 前方に餌罠2個と道路封鎖1基を展開
        sm.deployBaitTrapAt(startX + (rand() - 0.5) * 3, 0, startZ - 7.5, null);
        sm.deployBaitTrapAt(startX + (rand() - 0.5) * 5, 0, startZ - 14.0, null);
        sm.deployRoadblockAt(startX, startZ - 11.0, Math.PI, null);

        let captured = false;
        let escaped = false;
        let elapsedSec = 0;
        let hitCount = 0;
        let trapHits = 0;
        const dt = 1 / 30; // 高速シミュレーション（30Hz・最大24秒=720ステップ）
        const maxSteps = 720;
        const startTrapsTriggered = sm.stats.trapsTriggered;

        const onDead = () => {
          captured = true;
        };

        // 戦略ごとの逃走目標点
        // 上野公園の樹冠・森 (-20, -64) / 丸の内地下鉄換気口 (11, 27.5 -> 11, 8.0)
        const forestTarget = { x: -18, z: -64 };
        const portalEntry = { x: 11, z: 27.5 };
        const portalDeep = { x: 11, z: 8.0 };
        let reachedPortalTop = false;
        let flightToggled = false;
        let maxCaptureReached = 0;

        for (let step = 0; step < maxSteps; step++) {
          elapsedSec = (step + 1) * dt;
          const prevHp = p.hp;
          const exts = pm.entities.filter((e) => e.alive && e.subType === 'exterminator');

          let desiredAngle = Math.PI; // -Z (北)
          const inp = { forward: true, backward: false, left: false, right: false, sprintHold: false, sneakHold: false, abilityHold: false };

          if (archetype === 'naive_ground_runner') {
            // 無策の地上直進（能力・跳躍・迂回・潜伏を使わない）
            desiredAngle = Math.PI;
            inp.sprintHold = false;
          } else if (archetype === 'evasive_ground_dodger') {
            // 地上回避プレイヤー：包囲の隙間を縫い、罠を避け、封鎖手前で跳躍し、公園の草むら/森を目指す
            let repX = 0;
            let repZ = 0;
            for (const ex of exts) {
              const dx = p.position.x - ex.position.x;
              const dz = p.position.z - ex.position.z;
              const d = Math.hypot(dx, dz) || 1;
              if (d < 15) {
                const w = (15 - d) / 15;
                repX += (dx / d) * w * 2.2;
                repZ += (dz / d) * w * 2.2;
              }
            }
            for (const tr of sm.activeBaitTraps) {
              const dx = p.position.x - tr.position.x;
              const dz = p.position.z - tr.position.z;
              const d = Math.hypot(dx, dz) || 1;
              if (d < 6.5) {
                repX += (dx / d) * 2.8;
                repZ += (dz / d) * 2.8;
              }
            }
            const toGoalX = forestTarget.x - p.position.x;
            const toGoalZ = forestTarget.z - p.position.z;
            const gd = Math.hypot(toGoalX, toGoalZ) || 1;
            const vx = (toGoalX / gd) * 1.45 + repX;
            const vz = (toGoalZ / gd) * 1.45 + repZ;
            desiredAngle = Math.atan2(vx, vz);
            inp.sprintHold = p.energy > 28;
            // バリケードまたは至近敵でパウンス跳躍
            const nearRb = sm.activeRoadblocks.some((rb) => Math.hypot(p.position.x - rb.position.x, p.position.z - rb.position.z) < 4.5);
            const nearExt = exts.some((ex) => Math.hypot(p.position.x - ex.position.x, p.position.z - ex.position.z) < 5.5);
            if ((nearRb || nearExt) && p.canPounce && p.canPounce()) {
              p.triggerPounce(null, null);
            }
            // 森に入ったら潜伏して息を潜める
            if (p.stealthState?.isStealthed && Math.hypot(p.position.x - startX, p.position.z - startZ) > 35) {
              inp.forward = false;
              inp.sprintHold = false;
              inp.sneakHold = true;
            }
          } else if (archetype === 'tactical_counterplay_flight') {
            // 対抗策①：飛行([F]高空巡航)で包囲＆封鎖を突破し、森へ着地してヘリ視認を切る
            const distToForest = Math.hypot(forestTarget.x - p.position.x, forestTarget.z - p.position.z);
            if (!flightToggled && step >= 8) {
              flightToggled = true;
              p.toggleHighAltitudeCruise(wm, null, null);
            }
            if (p.isHighAltitudeCruising && distToForest < 14) {
              p.toggleHighAltitudeCruise(wm, null, null); // 森へ着地して隠蔽
            }
            if (distToForest < 12 && !p.isHighAltitudeCruising) {
              inp.forward = false;
              inp.sneakHold = true;
            } else {
              desiredAngle = Math.atan2(forestTarget.x - p.position.x, forestTarget.z - p.position.z);
              inp.sprintHold = !p.isHighAltitudeCruising && p.energy > 30;
            }
          } else if (archetype === 'tactical_counterplay_underground') {
            // 対抗策②：包囲と罠をかわしつつ丸の内地下鉄換気口 (11, 27.5) へダッシュ→地下トンネル潜入で完全離脱
            if (p.isUnderground) {
              if (p.position.z > 8) {
                desiredAngle = Math.PI; // -Z（スロープを地下奥へ）
              } else {
                inp.forward = false;
              }
            } else if (!reachedPortalTop) {
              const dTop = Math.hypot(portalEntry.x - p.position.x, portalEntry.z - p.position.z);
              if (dTop < 3.2) {
                reachedPortalTop = true;
              } else {
                let repX = 0;
                let repZ = 0;
                for (const ex of exts) {
                  const dx = p.position.x - ex.position.x;
                  const dz = p.position.z - ex.position.z;
                  const d = Math.hypot(dx, dz) || 1;
                  if (d < 10) {
                    repX += (dx / d) * ((10 - d) / 10) * 1.4;
                    repZ += (dz / d) * ((10 - d) / 10) * 1.4;
                  }
                }
                for (const tr of sm.activeBaitTraps) {
                  const dx = p.position.x - tr.position.x;
                  const dz = p.position.z - tr.position.z;
                  const d = Math.hypot(dx, dz) || 1;
                  if (d < 6.0) {
                    repX += (dx / d) * 2.2;
                    repZ += (dz / d) * 2.2;
                  }
                }
                const gx = (portalEntry.x - p.position.x) / Math.max(0.1, dTop);
                const gz = (portalEntry.z - p.position.z) / Math.max(0.1, dTop);
                desiredAngle = Math.atan2(gx * 1.65 + repX, gz * 1.65 + repZ);
                inp.sprintHold = p.energy > 15;
                const nearDanger =
                  exts.some((ex) => Math.hypot(p.position.x - ex.position.x, p.position.z - ex.position.z) < 7.0) ||
                  sm.activeRoadblocks.some((rb) => Math.hypot(p.position.x - rb.position.x, p.position.z - rb.position.z) < 5.0);
                if (nearDanger && p.canPounce && p.canPounce()) p.triggerPounce(null, null);
              }
            } else {
              desiredAngle = Math.atan2(portalDeep.x - p.position.x, portalDeep.z - p.position.z);
              inp.sprintHold = p.energy > 15;
            }
          }

          // cameraYaw を目標進行方向に合わせて前進入力（プレイヤー操作と同じ経路）
          const camYaw = desiredAngle - Math.PI;
          p.update(dt, inp, camYaw, wm, null, null, null);
          pm.update(dt, p, null, onDead, 12.0, g.camera);
          sm.update(dt, p, pm, null);
          maxCaptureReached = Math.max(maxCaptureReached, sm.captureProgress);

          if (p.hp < prevHp) hitCount++;
          if (captured || p.hp <= 0 || sm.captureProgress >= 100) {
            captured = true;
            break;
          }

          // 逃走成功判定：地下潜入または隠蔽/飛行で追跡ロスト＆通報度が大幅低下（Lv.2以下 または 初期値より-28以上低下かつ視認0）
          const distFromStart = Math.hypot(p.position.x - startX, p.position.z - startZ);
          const minExtDist = exts.reduce((m, e) => Math.min(m, Math.hypot(p.position.x - e.position.x, p.position.z - e.position.z)), 999);
          if (
            sm.visualLockCount === 0 &&
            sm.timeSinceLastVisual >= 5.0 &&
            (p.isUnderground || sm.wantedLevel <= 2 || (sm.wantedScore <= 52 && (p.stealthState?.isStealthed || minExtDist > 34)))
          ) {
            escaped = true;
            break;
          }
          // 長距離完全離脱
          if (sm.visualLockCount === 0 && distFromStart > 75 && minExtDist > 42) {
            escaped = true;
            break;
          }
        }

        trapHits = sm.stats.trapsTriggered - startTrapsTriggered;
        // タイムアウト時に捕獲されず生還していれば「膠着（未離脱生存）」扱い
        const outcome = captured ? 'captured' : escaped ? 'escaped' : 'stalemate';
        return {
          archetype,
          trialIdx,
          outcome,
          elapsedSec: Number(elapsedSec.toFixed(2)),
          endHp: Math.round(p.hp),
          endWanted: Math.round(sm.wantedScore),
          endLevel: sm.wantedLevel,
          maxCaptureReached: Math.round(maxCaptureReached),
          startExposed: !!startStealth.isExposed,
          hitCount,
          trapHits,
          endedUnderground: p.isUnderground,
          endedStealthed: !!p.stealthState?.isStealthed
        };
      };

      const archetypes = [
        'naive_ground_runner',
        'evasive_ground_dodger',
        'tactical_counterplay_flight',
        'tactical_counterplay_underground'
      ];
      const trialsPerArchetype = 10;
      const allTrials = [];
      const summaryByArchetype = {};

      for (const arch of archetypes) {
        const list = [];
        for (let t = 0; t < trialsPerArchetype; t++) {
          const r = runTrial(arch, t);
          list.push(r);
          allTrials.push(r);
        }
        const escapedCount = list.filter((x) => x.outcome === 'escaped').length;
        const capturedCount = list.filter((x) => x.outcome === 'captured').length;
        const stalemateCount = list.filter((x) => x.outcome === 'stalemate').length;
        summaryByArchetype[arch] = {
          trials: trialsPerArchetype,
          escapedCount,
          capturedCount,
          stalemateCount,
          escapeRatePct: Number(((escapedCount / trialsPerArchetype) * 100).toFixed(1)),
          captureRatePct: Number(((capturedCount / trialsPerArchetype) * 100).toFixed(1)),
          avgSec: Number((list.reduce((s, x) => s + x.elapsedSec, 0) / trialsPerArchetype).toFixed(2)),
          avgEndHp: Number((list.reduce((s, x) => s + x.endHp, 0) / trialsPerArchetype).toFixed(1)),
          avgMaxCapture: Number((list.reduce((s, x) => s + x.maxCaptureReached, 0) / trialsPerArchetype).toFixed(1)),
          allStartExposed: list.every((x) => x.startExposed),
          avgTrapHits: Number((list.reduce((s, x) => s + x.trapHits, 0) / trialsPerArchetype).toFixed(2))
        };
      }

      const totalTrials = allTrials.length;
      const totalEscaped = allTrials.filter((x) => x.outcome === 'escaped').length;
      const totalCaptured = allTrials.filter((x) => x.outcome === 'captured').length;
      const overallEscapeRatePct = Number(((totalEscaped / totalTrials) * 100).toFixed(1));
      const overallCaptureRatePct = Number(((totalCaptured / totalTrials) * 100).toFixed(1));

      return {
        totalTrials,
        totalEscaped,
        totalCaptured,
        overallEscapeRatePct,
        overallCaptureRatePct,
        summaryByArchetype,
        balancedNotExtreme:
          overallEscapeRatePct >= 25 &&
          overallEscapeRatePct <= 85 &&
          overallCaptureRatePct >= 15 &&
          overallCaptureRatePct <= 75
      };
    });

    const report = {
      timestamp: new Date().toISOString(),
      ...results,
      consoleErrors: errors.length,
      errors
    };
    const outPath = path.join(OUT_DIR, 'balance_harness_report.json');
    fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await browser.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
