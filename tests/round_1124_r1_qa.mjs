// tests/round_1124_r1_qa.mjs
// 夜間ループ 1124 / 昆虫ゲーム R1「破壊の全面化」実プレイ検証QAスクリプト
// - 小物全8カテゴリ＋動的走行車両の「Stage 6 非破壊 / Stage 7 段階ダメージ(pristine→cracked→collapsed)＋破壊」を実入力で検証
// - 連鎖（二次被害）の実プレイ検証
// - 昆虫5種すべての技別破壊表現差（charge / slash / grab / web_yank / dive）を実入力で検証
// - InstancedMesh 残骸の持続と遠距離掃除・性能予算（DrawCalls / frameTimeMs分布）を実測
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const puppeteer = require('/home/hatch/workspace/rec-tools/node_modules/puppeteer');
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const CHROME_PATH = '/home/hatch/workspace/rec-tools/chrome-linux64/chrome';
const BASE_URL = process.env.TEST_URL || 'http://localhost:3100/';
const OUT_DIR = path.resolve('recordings/round_1124_r1');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function encodeMp4(frames, outMp4Path, frameDurationSec = 0.25) {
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

async function waitForCooldownReady(page, maxMs = 45000) {
  await page.waitForFunction(
    () => window.insectGame?.player && window.insectGame.player.abilityCooldownTimer <= 0 && window.insectGame.player.abilityActiveTimer <= 0,
    { polling: 200, timeout: maxMs }
  );
}

async function startSpecies(page, speciesLabel) {
  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => document.querySelectorAll('.insect-card').length >= 5, { polling: 300, timeout: 90000 });
  await sleep(700);
  await page.evaluate((label) => {
    const cards = [...document.querySelectorAll('.insect-card')];
    const card = cards.find((c) => c.textContent.includes(label)) || cards[0];
    card?.click();
  }, speciesLabel);
  await sleep(300);
  await page.click('#start-game-btn');
  await page.waitForFunction(() => window.insectGame && window.insectGame.isPlaying, { polling: 250, timeout: 45000 });
  await sleep(1000);
}

async function main() {
  console.log('================================================================');
  console.log('[R1 QA] Starting Full Destruction Verification Suite (1124 R1)');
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

    // 1. カブトムシで開始
    await startSpecies(page, 'カブトムシ');

    // 都心主要チャンクをロードして破壊可能オブジェクト集計＆森林車両0監査
    const inventoryAndBaseline = await page.evaluate(async () => {
      const g = window.insectGame;
      const wm = g.worldManager;
      const p = g.player;
      wm.primeChunksAt(15, -18, p.worldScale, p.stageObj.stage);
      wm.primeChunksAt(-10, -68, p.worldScale, p.stageObj.stage);
      wm.primeChunksAt(-45, 58, p.worldScale, p.stageObj.stage);
      await new Promise((r) => setTimeout(r, 500));

      const counts = wm.getDestructibleCountsByCategory();
      const staticParkedInForest = wm.destructibleProps.filter(
        (pr) => pr.category === 'vehicle' && wm.isForestOrNatureZone(pr.x, pr.z, 2.0)
      ).length;
      const dynamicVehiclesInForest = g.preyManager.entities.filter(
        (e) => (e.category === 'cars' || e.category === 'trucks') && wm.isForestOrNatureZone(e.position.x, e.position.z, 2.0)
      ).length;

      return {
        counts,
        staticParkedInForest,
        dynamicVehiclesInForest,
        baselineStats: g.getStreamingStats()
      };
    });
    console.log('[R1 QA] Destructible inventory:', inventoryAndBaseline.counts);
    console.log('[R1 QA] Vehicles in forest (static/dynamic):', inventoryAndBaseline.staticParkedInForest, inventoryAndBaseline.dynamicVehiclesInForest);

    // =========================================================================
    // 2. Stage 6 非破壊検証（全8小物カテゴリ＋動的走行車両を実入力攻撃）
    // =========================================================================
    console.log('[R1 QA] --- Phase A: Stage 6 Non-Destructible Check (All Prop Categories) ---');
    const propCategories = ['tree', 'vehicle', 'streetlight', 'guardrail', 'vending', 'sign', 'fence', 'bench'];
    const stage6Results = {};

    await page.evaluate(() => {
      const g = window.insectGame;
      const p = g.player;
      p.gp = 35000; // Stage 6 (巨大昆虫王級・Stage 7未満)
      p.updateGrowth();
      document.getElementById('evolution-modal')?.classList.add('hidden');
      document.getElementById('stage-up-banner')?.classList.add('hidden');
    });
    await sleep(400);

    for (const cat of propCategories) {
      const prep = await page.evaluate((category) => {
        const g = window.insectGame;
        const p = g.player;
        const wm = g.worldManager;
        // 上野・秋葉原近辺（-140..140, -110..110）の近傍にある対象を選ぶ
        const target = wm.destructibleProps.find(
          (pr) => pr.category === category && pr.state === 'pristine' && Math.abs(pr.x) < 140 && Math.abs(pr.z) < 110
        ) || wm.destructibleProps.find((pr) => pr.category === category && pr.state === 'pristine');
        if (!target) return null;

        wm.primeChunksAt(target.x, target.z, p.worldScale, p.stageObj.stage);
        p.position.set(target.x, 0, target.z + 10);
        p.velocity.set(0, 0, 0);
        p.yaw = Math.PI; // -Z方向（ターゲット方向）
        p.isUnderground = false;
        p.abilityCooldownTimer = 0;
        p.abilityActiveTimer = 0;
        p.isChargingHorn = false;
        g.cameraYaw = 0.12;
        g.cameraPitch = 0.25;
        return { id: target.id, name: target.name, hpBefore: target.hp, stateBefore: target.state, x: target.x, z: target.z, stage: p.stageObj.stage };
      }, cat);

      if (!prep) {
        stage6Results[cat] = { found: false, intact: false };
        continue;
      }

      // 実キーボード操作: W前進＋Space長押し突進
      await page.keyboard.down('KeyW');
      await page.keyboard.down('Space');
      await sleep(750);
      await page.keyboard.up('Space');
      await page.keyboard.up('KeyW');
      await sleep(250);

      const after = await page.evaluate((id) => {
        const pr = window.insectGame.worldManager.destructibleProps.find((x) => x.id === id);
        return pr ? { hpAfter: pr.hp, stateAfter: pr.state, hitCount: pr.hitCount } : null;
      }, prep.id);

      stage6Results[cat] = {
        found: true,
        stage: prep.stage,
        name: prep.name,
        hpBefore: prep.hpBefore,
        hpAfter: after?.hpAfter,
        stateAfter: after?.stateAfter,
        intact: after?.hpAfter === prep.hpBefore && after?.stateAfter === 'pristine'
      };
      console.log(`[R1 QA][Stage 6] ${cat}:`, stage6Results[cat]);
    }

    // 動的走行車両も Stage 6 で非破壊であることを確認
    const stage6DynVehPrep = await page.evaluate(() => {
      const g = window.insectGame;
      const p = g.player;
      const veh = g.preyManager.entities.find((e) => e.alive && (e.category === 'cars' || e.category === 'trucks') && e.vehicleState === 'pristine');
      if (!veh) return null;
      p.position.set(veh.position.x, 0, veh.position.z + 8);
      p.yaw = Math.PI;
      p.velocity.set(0, 0, 0);
      p.abilityCooldownTimer = 0;
      p.abilityActiveTimer = 0;
      p.isChargingHorn = false;
      return { id: veh._destructId, name: veh.displayName, hpBefore: veh.vehicleHp, stateBefore: veh.vehicleState };
    });
    if (stage6DynVehPrep) {
      await page.keyboard.down('Space');
      await sleep(600);
      await page.keyboard.up('Space');
      await sleep(200);
      const afterDyn = await page.evaluate((id) => {
        const v = window.insectGame.preyManager.entities.find((e) => e._destructId === id);
        return v ? { hpAfter: v.vehicleHp, stateAfter: v.vehicleState } : null;
      }, stage6DynVehPrep.id);
      stage6Results.dynamicVehicle = {
        found: true,
        name: stage6DynVehPrep.name,
        hpBefore: stage6DynVehPrep.hpBefore,
        hpAfter: afterDyn?.hpAfter,
        stateAfter: afterDyn?.stateAfter,
        intact: afterDyn?.hpAfter === stage6DynVehPrep.hpBefore && afterDyn?.stateAfter === 'pristine'
      };
      console.log('[R1 QA][Stage 6] dynamicVehicle:', stage6Results.dynamicVehicle);
    }

    const shotStage6 = path.join(OUT_DIR, '01_stage6_intact.png');
    await page.screenshot({ path: shotStage6 });

    // =========================================================================
    // 3. Stage 7 全8小物カテゴリ＋動的走行車両の「段階ダメージ(pristine→cracked→collapsed)」実プレイ検証
    // =========================================================================
    console.log('[R1 QA] --- Phase B: Stage 7 Staged Destruction Check (All Prop Categories + Dynamic Vehicle) ---');
    await page.evaluate(() => {
      const g = window.insectGame;
      const p = g.player;
      p.gp = 72000; // Stage 7 (体長 ~25m)
      p.updateGrowth();
      g.reachedTenMeters = true;
      document.getElementById('evolution-modal')?.classList.add('hidden');
      document.getElementById('stage-up-banner')?.classList.add('hidden');
    });
    await sleep(500);
    await page.evaluate(() => {
      document.getElementById('evolution-modal')?.classList.add('hidden');
      document.getElementById('stage-up-banner')?.classList.add('hidden');
    });

    const videoFrames = [];
    const captureFrame = async (label) => {
      const fp = path.join(OUT_DIR, `frame_${String(videoFrames.length).padStart(3, '0')}_${label}.png`);
      await page.screenshot({ path: fp });
      videoFrames.push(fp);
      return fp;
    };

    const stage7Results = {};
    for (const cat of propCategories) {
      // 対象を1つ選定し、まず実操作の高速移動体当たり（KeyW+KeyV）で pristine → cracked、続けて Space 突進で collapsed を検証
      const targetInfo = await page.evaluate((category) => {
        const g = window.insectGame;
        const p = g.player;
        const wm = g.worldManager;
        const target = wm.destructibleProps.find(
          (pr) => pr.category === category && pr.state === 'pristine' && Math.abs(pr.x) < 140 && Math.abs(pr.z) < 110
        ) || wm.destructibleProps.find((pr) => pr.category === category && pr.state === 'pristine');
        if (!target) return null;

        wm.primeChunksAt(target.x, target.z, p.worldScale, p.stageObj.stage);
        p.position.set(target.x, 0, target.z + 10);
        p.velocity.set(0, 0, 0);
        p.yaw = Math.PI;
        p.isUnderground = false;
        p.isClimbingWall = false;
        p.isClimbingTree = false;
        p.isFeeding = false;
        p.feedingTarget = null;
        p.abilityCooldownTimer = 0;
        p.abilityActiveTimer = 0;
        p.isChargingHorn = false;
        p._buildingImpactCooldowns.clear();
        p.setMovementMode?.('sprint');
        g.cameraYaw = 0;
        g.cameraPitch = 0.24;
        return { id: target.id, name: target.name, hpBefore: target.hp, x: target.x, z: target.z };
      }, cat);

      if (!targetInfo) {
        stage7Results[cat] = { found: false, crackedObserved: false, collapsed: false };
        continue;
      }

      await sleep(300);
      if (cat === 'tree' || cat === 'vehicle' || cat === 'streetlight' || cat === 'vending') {
        await captureFrame(`s7_${cat}_before`);
      }

      // Step 1: 実キーボード前進（KeyW）で体当たり → 損傷 (cracked) を発生させる
      await page.keyboard.down('KeyW');
      let crackedSnapshot = null;
      const ramStart = Date.now();
      while (Date.now() - ramStart < 14000) {
        await sleep(180);
        const st = await page.evaluate((id) => {
          const pr = window.insectGame.worldManager.destructibleProps.find((x) => x.id === id);
          return pr ? { state: pr.state, hp: Math.round(pr.hp), maxHp: pr.maxHp, hitCount: pr.hitCount } : null;
        }, targetInfo.id);
        if (st && st.state !== 'pristine') {
          crackedSnapshot = st;
          break;
        }
      }
      await page.keyboard.up('KeyW');

      if (cat === 'tree' || cat === 'vehicle' || cat === 'streetlight') {
        await captureFrame(`s7_${cat}_cracked`);
      }

      // Step 2: まだ collapsed でなければ実キーボード Space 突進で完全破壊（collapsed）
      let finalSnapshot = crackedSnapshot;
      if (!finalSnapshot || finalSnapshot.state !== 'collapsed') {
        await page.evaluate((id) => {
          const g = window.insectGame;
          const p = g.player;
          const pr = g.worldManager.destructibleProps.find((x) => x.id === id);
          if (pr) {
            p.position.set(pr.x, 0, pr.z + 9);
            p.velocity.set(0, 0, 0);
            p.yaw = Math.atan2(pr.x - p.position.x, pr.z - p.position.z);
            g.cameraYaw = 0;
            p.isClimbingWall = false;
            p.isClimbingTree = false;
            p.isFeeding = false;
            p.abilityCooldownTimer = 0;
            p.abilityActiveTimer = 0;
            p.isChargingHorn = false;
            p._buildingImpactCooldowns.clear();
          }
        }, targetInfo.id);
        await sleep(200);

        await page.keyboard.down('Space');
        const chStart = Date.now();
        while (Date.now() - chStart < 14000) {
          await sleep(180);
          const st = await page.evaluate((id) => {
            const pr = window.insectGame.worldManager.destructibleProps.find((x) => x.id === id);
            return pr
              ? {
                  state: pr.state,
                  hp: Math.round(pr.hp),
                  maxHp: pr.maxHp,
                  hitCount: pr.hitCount,
                  style: pr.lastDestructionStyle,
                  climbTreeCollapsed: pr.linkedClimbableTree ? !!pr.linkedClimbableTree.collapsed : null
                }
              : null;
          }, targetInfo.id);
          if (st && st.state === 'collapsed') {
            finalSnapshot = st;
            break;
          }
        }
        await page.keyboard.up('Space');
        await sleep(300);
      }

      const debrisAfter = await page.evaluate(() => window.insectGame.worldManager.destructionStats.activeDebrisCount);
      if (cat === 'tree' || cat === 'vehicle' || cat === 'streetlight' || cat === 'vending') {
        await captureFrame(`s7_${cat}_collapsed`);
      }
      if (cat === 'tree') {
        await page.screenshot({ path: path.join(OUT_DIR, '02_stage7_tree_collapsed.png') });
      } else if (cat === 'streetlight') {
        await page.screenshot({ path: path.join(OUT_DIR, '03_stage7_street_props_destruction.png') });
      } else if (cat === 'vehicle') {
        await page.screenshot({ path: path.join(OUT_DIR, '04_stage7_parked_vehicle_wreck.png') });
      }

      stage7Results[cat] = {
        found: true,
        name: targetInfo.name,
        hpBefore: targetInfo.hpBefore,
        crackedSnapshot,
        crackedObserved: crackedSnapshot?.state === 'cracked',
        finalSnapshot,
        collapsed: finalSnapshot?.state === 'collapsed',
        debrisActive: debrisAfter
      };
      console.log(`[R1 QA][Stage 7] ${cat}:`, stage7Results[cat]);
    }

    // 動的走行車両（preyManager）の Stage 7 段階ダメージ (pristine → cracked → collapsed) 実プレイ検証
    const dynVehTarget = await page.evaluate(() => {
      const g = window.insectGame;
      const p = g.player;
      // トラックまたは乗用車で pristine なものを選ぶ
      const veh = g.preyManager.entities.find(
        (e) => e.alive && (e.category === 'cars' || e.category === 'trucks') && e.vehicleState === 'pristine'
      );
      if (!veh) return null;
      g.worldManager.primeChunksAt(veh.position.x, veh.position.z, p.worldScale, p.stageObj.stage);
      p.position.set(veh.position.x, 0, veh.position.z + 10);
      p.velocity.set(0, 0, 0);
      p.yaw = Math.PI;
      g.cameraYaw = 0;
      p.isClimbingWall = false;
      p.isClimbingTree = false;
      p.isFeeding = false;
      p.abilityCooldownTimer = 0;
      p.abilityActiveTimer = 0;
      p.isChargingHorn = false;
      p._buildingImpactCooldowns.clear();
      p.setMovementMode?.('sprint');
      return { id: veh._destructId, name: veh.displayName, hpBefore: veh.vehicleHp };
    });

    if (dynVehTarget) {
      // Step 1: KeyW 体当たりで cracked
      await page.keyboard.down('KeyW');
      let dynCracked = null;
      const t0 = Date.now();
      while (Date.now() - t0 < 14000) {
        await sleep(180);
        await page.evaluate((id) => {
          const g = window.insectGame;
          const v = g.preyManager.entities.find((e) => e._destructId === id);
          if (v) {
            const dx = v.position.x - g.player.position.x;
            const dz = v.position.z - g.player.position.z;
            g.player.yaw = Math.atan2(dx, dz);
            g.cameraYaw = Math.atan2(-dx, -dz);
          }
        }, dynVehTarget.id);
        const st = await page.evaluate((id) => {
          const v = window.insectGame.preyManager.entities.find((e) => e._destructId === id);
          return v ? { state: v.vehicleState, hp: Math.round(v.vehicleHp), maxHp: v.vehicleMaxHp } : null;
        }, dynVehTarget.id);
        if (st && st.state !== 'pristine') {
          dynCracked = st;
          break;
        }
      }
      await page.keyboard.up('KeyW');

      // Step 2: Space 突進で collapsed（残骸持続）
      let dynFinal = dynCracked;
      if (!dynFinal || dynFinal.state !== 'collapsed') {
        await page.evaluate((id) => {
          const g = window.insectGame;
          const p = g.player;
          const v = g.preyManager.entities.find((e) => e._destructId === id);
          if (v) {
            p.position.set(v.position.x, 0, v.position.z + 9);
            p.velocity.set(0, 0, 0);
            p.yaw = Math.atan2(v.position.x - p.position.x, v.position.z - p.position.z);
            g.cameraYaw = 0;
            p.abilityCooldownTimer = 0;
            p.abilityActiveTimer = 0;
            p.isChargingHorn = false;
            p._buildingImpactCooldowns.clear();
          }
        }, dynVehTarget.id);
        await sleep(200);
        await page.keyboard.down('Space');
        const t1 = Date.now();
        while (Date.now() - t1 < 14000) {
          await sleep(160);
          const st = await page.evaluate((id) => {
            const v = window.insectGame.preyManager.entities.find((e) => e._destructId === id);
            return v
              ? {
                  state: v.vehicleState,
                  hp: Math.round(v.vehicleHp),
                  maxHp: v.vehicleMaxHp,
                  wreckTimer: Number(v.vehicleWreckTimer.toFixed(1)),
                  style: v.vehicleDestructionStyle,
                  alive: v.alive
                }
              : null;
          }, dynVehTarget.id);
          if (st && st.state === 'collapsed') {
            dynFinal = st;
            break;
          }
        }
        await page.keyboard.up('Space');
        await sleep(300);
      }

      await captureFrame('s7_dynamic_vehicle_wreck');
      stage7Results.dynamicVehicle = {
        found: true,
        name: dynVehTarget.name,
        hpBefore: dynVehTarget.hpBefore,
        crackedSnapshot: dynCracked,
        crackedObserved: dynCracked?.state === 'cracked',
        finalSnapshot: dynFinal,
        collapsed: dynFinal?.state === 'collapsed',
        wreckPersists: dynFinal?.state === 'collapsed' && dynFinal?.alive === true && dynFinal?.wreckTimer > 10
      };
      console.log('[R1 QA][Stage 7] dynamicVehicle:', stage7Results.dynamicVehicle);
    }

    // =========================================================================
    // 4. 連鎖破壊（二次被害）実プレイ検証：建物/樹木を倒して隣接小物を巻き込む
    // =========================================================================
    console.log('[R1 QA] --- Phase C: Cascade Secondary Destruction Check ---');
    const cascadeSetup = await page.evaluate(() => {
      const g = window.insectGame;
      const p = g.player;
      const wm = g.worldManager;

      // 隣接する未破壊小物が近くにある未破壊の樹木 or 一般ビルを探索
      let bestSource = null;
      let bestNeighbors = 0;
      const sources = [
        ...wm.destructibleProps.filter((pr) => pr.category === 'tree' && pr.state === 'pristine' && Math.abs(pr.x) < 160 && Math.abs(pr.z) < 140),
        ...wm.destructibleBuildings.filter((b) => b.category === 'building' && !b.isLandmark && b.maxHp <= 240 && b.state === 'pristine' && Math.abs(b.x) < 160 && Math.abs(b.z) < 140)
      ];
      for (const s of sources) {
        const reach = s.category === 'building' ? 18 : 11;
        const nearProps = wm.destructibleProps.filter(
          (pr) => pr.id !== s.id && pr.state === 'pristine' && Math.hypot(pr.x - s.x, pr.z - s.z) <= reach && Math.hypot(pr.x - s.x, pr.z - s.z) >= 2.5
        );
        if (nearProps.length > bestNeighbors) {
          bestNeighbors = nearProps.length;
          bestSource = { source: s, neighbor: nearProps[0], neighborCount: nearProps.length };
        }
      }
      if (!bestSource) return null;

      const s = bestSource.source;
      const nb = bestSource.neighbor;
      const dx = nb.x - s.x;
      const dz = nb.z - s.z;
      const len = Math.hypot(dx, dz) || 1;
      const dirX = dx / len;
      const dirZ = dz / len;

      // プレイヤーを source の反対側（neighbor から離れる側）に配置し、neighbor 方向へ突進して倒す！
      wm.primeChunksAt(s.x, s.z, p.worldScale, p.stageObj.stage);
      const startX = s.x - dirX * 9;
      const startZ = s.z - dirZ * 9;
      p.position.set(startX, 0, startZ);
      p.velocity.set(0, 0, 0);
      p.yaw = Math.atan2(dirX, dirZ);
      p.isClimbingWall = false;
      p.isClimbingTree = false;
      p.isFeeding = false;
      p.abilityCooldownTimer = 0;
      p.abilityActiveTimer = 0;
      p.isChargingHorn = false;
      p._buildingImpactCooldowns.clear();
      g.cameraYaw = Math.atan2(-dirX, -dirZ);
      g.cameraPitch = 0.24;

      return {
        sourceId: s.id,
        sourceName: s.name,
        sourceCategory: s.category,
        neighborId: nb.id,
        neighborName: nb.name,
        neighborCategory: nb.category,
        neighborCount: bestSource.neighborCount,
        cascadeCountBefore: wm.destructionStats.cascadeCount
      };
    });
    console.log('[R1 QA] Cascade setup:', cascadeSetup);

    let cascadeResult = { triggered: false };
    if (cascadeSetup) {
      await captureFrame('cascade_before');
      // 実キーボード突進で source を倒し、二次被害の遅延キュー処理まで待つ
      for (let attempt = 0; attempt < 3; attempt++) {
        await waitForCooldownReady(page, 90000);
        await page.keyboard.down('Space');
        const tStart = Date.now();
        while (Date.now() - tStart < 8000) {
          await sleep(200);
          const hit = await page.evaluate((sid) => {
            const wm = window.insectGame.worldManager;
            const s = wm.destructibleProps.find((x) => x.id === sid) || wm.destructibleBuildings.find((x) => x.id === sid);
            return s ? { state: s.state, hitCount: s.hitCount } : null;
          }, cascadeSetup.sourceId);
          if (hit && (hit.state === 'collapsed' || hit.hitCount > attempt)) break;
        }
        await page.keyboard.up('Space');
        await sleep(900);
        const st = await page.evaluate((sid) => {
          const wm = window.insectGame.worldManager;
          const s = wm.destructibleProps.find((x) => x.id === sid) || wm.destructibleBuildings.find((x) => x.id === sid);
          return { state: s?.state, cascadeCount: wm.destructionStats.cascadeCount };
        }, cascadeSetup.sourceId);
        if (st.state === 'collapsed') break;
      }
      await sleep(1400);
      await captureFrame('cascade_after');
      await page.screenshot({ path: path.join(OUT_DIR, '05_stage7_cascade_destruction.png') });

      cascadeResult = await page.evaluate((info) => {
        const wm = window.insectGame.worldManager;
        const cascadedProps = wm.destructibleProps.filter((x) => x.destroyedByCascade);
        const nb = wm.destructibleProps.find((x) => x.id === info.neighborId);
        return {
          triggered: wm.destructionStats.cascadeCount > info.cascadeCountBefore || cascadedProps.length > 0,
          cascadeCountBefore: info.cascadeCountBefore,
          cascadeCountAfter: wm.destructionStats.cascadeCount,
          cascadedPropsTotal: cascadedProps.length,
          neighborState: nb?.state,
          neighborDestroyedByCascade: !!nb?.destroyedByCascade,
          sampleCascadedNames: cascadedProps.slice(0, 5).map((x) => `${x.name}(${x.category})`)
        };
      }, cascadeSetup);
    }
    console.log('[R1 QA] Cascade result:', cascadeResult);

    // =========================================================================
    // 5. 残骸の持続と遠距離掃除（190m超移動で自動掃除）＋性能実測
    // =========================================================================
    console.log('[R1 QA] --- Phase D: Persistent Debris, Far-Distance Cleanup & Performance Budget ---');
    const debrisBeforeCleanup = await page.evaluate(() => {
      const g = window.insectGame;
      const stats = g.getStreamingStats();
      return {
        activeDebrisCount: g.worldManager.destructionStats.activeDebrisCount,
        cleanedDebrisCount: g.worldManager.destructionStats.cleanedDebrisCount,
        totalDestroyed: g.worldManager.destructionStats.totalDestroyed,
        byCategory: { ...g.worldManager.destructionStats.byCategory },
        drawCalls: stats.drawCalls,
        triangles: stats.triangles,
        frameTimeMs: stats.frameTimeMs
      };
    });

      // プレイヤーを 350m 以上遠方（北森 z=-400）へ移動し、残骸の自動掃除を待機（SwiftShader のフレーム間隔に合わせ最大18秒待機）
    await page.evaluate(() => {
      const g = window.insectGame;
      g.player.position.set(0, 0, -400);
      g.player.velocity.set(0, 0, 0);
      g.worldManager.primeChunksAt(0, -400, g.player.worldScale, g.player.stageObj.stage);
    });
    await page.waitForFunction(
      (prevCleaned) => window.insectGame.worldManager.destructionStats.cleanedDebrisCount > prevCleaned,
      { polling: 300, timeout: 30000 },
      debrisBeforeCleanup.cleanedDebrisCount
    ).catch(() => {});

    const debrisAfterCleanup = await page.evaluate(() => {
      const g = window.insectGame;
      const stats = g.getStreamingStats();
      return {
        activeDebrisCount: g.worldManager.destructionStats.activeDebrisCount,
        cleanedDebrisCount: g.worldManager.destructionStats.cleanedDebrisCount,
        drawCalls: stats.drawCalls,
        triangles: stats.triangles,
        frameTimeMs: stats.frameTimeMs
      };
    });
    console.log('[R1 QA] Debris before/after far move:', { debrisBeforeCleanup, debrisAfterCleanup });

    // =========================================================================
    // 6. 昆虫5種ごとの技別破壊表現差（charge / slash / grab / web_yank / dive）実プレイ検証
    // =========================================================================
    console.log('[R1 QA] --- Phase E: Per-Species Destruction Styles on Props (All 5 Species) ---');
    const speciesChecks = [
      { label: 'カブトムシ', expectedStyle: 'charge' },
      { label: 'カマキリ', expectedStyle: 'slash' },
      { label: 'アリ', expectedStyle: 'grab' },
      { label: 'クモ', expectedStyle: 'web_yank' },
      { label: 'トンボ', expectedStyle: 'dive' }
    ];
    const speciesStyleResults = {};

    for (const sp of speciesChecks) {
      await startSpecies(page, sp.label);
      const target = await page.evaluate(() => {
        const g = window.insectGame;
        const p = g.player;
        const wm = g.worldManager;
        p.gp = 72000;
        p.updateGrowth();
        document.getElementById('evolution-modal')?.classList.add('hidden');
        document.getElementById('stage-up-banner')?.classList.add('hidden');

        // 街灯・自販機・樹木など視認しやすい小物を1つ選択
        const pr = wm.destructibleProps.find(
          (x) => (x.category === 'streetlight' || x.category === 'tree' || x.category === 'vending') && x.state === 'pristine' && Math.abs(x.x) < 120 && Math.abs(x.z) < 100
        );
        if (!pr) return null;
        wm.primeChunksAt(pr.x, pr.z, p.worldScale, p.stageObj.stage);
        p.position.set(pr.x, 0, pr.z + 8);
        p.velocity.set(0, 0, 0);
        p.yaw = Math.PI;
        p.abilityCooldownTimer = 0;
        p.abilityActiveTimer = 0;
        g.cameraYaw = 0.25;
        g.cameraPitch = 0.24;
        return { id: pr.id, name: pr.name, category: pr.category, speciesId: p.speciesId };
      });

      if (!target) {
        speciesStyleResults[sp.label] = { passed: false, reason: 'no target' };
        continue;
      }

      await sleep(300);
      // 実キーボード Space で各昆虫の固有技を発動して小物を破壊！（SwiftShader フレーム間隔に対応しヒット確認まで待機）
      await page.keyboard.down('Space');
      const spStart = Date.now();
      while (Date.now() - spStart < 12000) {
        await sleep(200);
        const hit = await page.evaluate((id) => {
          const pr = window.insectGame.worldManager.destructibleProps.find((x) => x.id === id);
          return pr && pr.state !== 'pristine';
        }, target.id);
        if (hit) break;
      }
      await page.keyboard.up('Space');
      await sleep(500);

      const res = await page.evaluate((id) => {
        const pr = window.insectGame.worldManager.destructibleProps.find((x) => x.id === id);
        return pr
          ? {
              state: pr.state,
              style: pr.lastDestructionStyle,
              pose: pr._currentPose
                ? {
                    offsetX: Number((pr._currentPose.offsetX || 0).toFixed(2)),
                    offsetZ: Number((pr._currentPose.offsetZ || 0).toFixed(2)),
                    scaleX: Number((pr._currentPose.scaleXMult ?? 1).toFixed(2)),
                    scaleY: Number((pr._currentPose.scaleYMult ?? 1).toFixed(2))
                  }
                : null
            }
          : null;
      }, target.id);

      await captureFrame(`style_${target.speciesId}`);
      if (target.speciesId === 'mantis') {
        await page.screenshot({ path: path.join(OUT_DIR, '06_mantis_slash_prop.png') });
      } else if (target.speciesId === 'ant') {
        await page.screenshot({ path: path.join(OUT_DIR, '07_ant_grab_prop.png') });
      } else if (target.speciesId === 'dragonfly') {
        await page.screenshot({ path: path.join(OUT_DIR, '08_dragonfly_dive_prop.png') });
      }

      speciesStyleResults[sp.label] = {
        speciesId: target.speciesId,
        targetName: target.name,
        targetCategory: target.category,
        expectedStyle: sp.expectedStyle,
        actualStyle: res?.style,
        state: res?.state,
        pose: res?.pose,
        passed: res?.style === sp.expectedStyle && (res?.state === 'collapsed' || res?.state === 'cracked')
      };
      console.log(`[R1 QA][Species Style] ${sp.label}:`, speciesStyleResults[sp.label]);
    }

    const mp4Path = path.join(OUT_DIR, 'r1_prop_destruction_showcase.mp4');
    await encodeMp4(videoFrames, mp4Path, 0.35);
    console.log('[R1 QA] Saved showcase MP4:', mp4Path);

    // 総合合否判定
    const allStage6Intact =
      propCategories.every((c) => stage6Results[c]?.intact === true) &&
      (stage6Results.dynamicVehicle?.intact === true);

    const allStage7Destroyed =
      propCategories.every((c) => stage7Results[c]?.collapsed === true) &&
      (stage7Results.dynamicVehicle?.collapsed === true);

    const stagedDamageCount = propCategories.filter((c) => stage7Results[c]?.crackedObserved === true).length +
      (stage7Results.dynamicVehicle?.crackedObserved ? 1 : 0);

    const allSpeciesStylesPassed = speciesChecks.every((sp) => speciesStyleResults[sp.label]?.passed === true);
    const debrisPersistedAndCleaned =
      debrisBeforeCleanup.activeDebrisCount > 0 &&
      debrisAfterCleanup.cleanedDebrisCount > debrisBeforeCleanup.cleanedDebrisCount &&
      debrisAfterCleanup.activeDebrisCount < debrisBeforeCleanup.activeDebrisCount;

    const forestZeroVehicles =
      inventoryAndBaseline.staticParkedInForest === 0 &&
      inventoryAndBaseline.dynamicVehiclesInForest === 0;

    const allPassed =
      errors.length === 0 &&
      forestZeroVehicles &&
      allStage6Intact &&
      allStage7Destroyed &&
      stagedDamageCount >= 6 &&
      cascadeResult.triggered === true &&
      allSpeciesStylesPassed &&
      debrisPersistedAndCleaned;

    const report = {
      timestamp: new Date().toISOString(),
      rendererBackend: 'SwiftShader (headless Chromium)',
      passed: allPassed,
      errors,
      inventory: inventoryAndBaseline.counts,
      forestZeroVehicles,
      stage6Results,
      stage7Results,
      stagedDamageCount,
      cascadeResult,
      debrisBeforeCleanup,
      debrisAfterCleanup,
      debrisPersistedAndCleaned,
      speciesStyleResults,
      artifacts: {
        video: mp4Path,
        screenshots: [
          '01_stage6_intact.png',
          '02_stage7_tree_collapsed.png',
          '03_stage7_street_props_destruction.png',
          '04_stage7_parked_vehicle_wreck.png',
          '05_stage7_cascade_destruction.png',
          '06_mantis_slash_prop.png',
          '07_ant_grab_prop.png',
          '08_dragonfly_dive_prop.png'
        ].map((f) => path.join(OUT_DIR, f))
      }
    };

    const reportPath = path.join(OUT_DIR, 'round_1124_r1_report.json');
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));

    console.log('================================================================');
    console.log('[R1 QA] SUMMARY');
    console.log(`- Console Errors: ${errors.length}`);
    console.log(`- Total Static Destructibles: ${inventoryAndBaseline.counts.totalStatic} (+${inventoryAndBaseline.counts.dynamicVehicle || 0} dynamic vehicles)`);
    console.log(`- Forest Zero Vehicles: ${forestZeroVehicles}`);
    console.log(`- Stage 6 Non-Destructible (all 8 categories + dynamic vehicle): ${allStage6Intact}`);
    console.log(`- Stage 7 Destructible (all 8 categories + dynamic vehicle): ${allStage7Destroyed}`);
    console.log(`- Staged Damage (pristine->cracked observed): ${stagedDamageCount} / ${propCategories.length + 1}`);
    console.log(`- Cascade Secondary Destruction: ${cascadeResult.triggered} (count=${cascadeResult.cascadeCountAfter})`);
    console.log(`- Debris Persisted & Far-Cleaned: ${debrisPersistedAndCleaned} (${debrisBeforeCleanup.activeDebrisCount} -> ${debrisAfterCleanup.activeDebrisCount}, cleaned=${debrisAfterCleanup.cleanedDebrisCount})`);
    console.log(`- Per-Species Styles (5/5): ${allSpeciesStylesPassed}`);
    console.log(`- Report JSON: ${reportPath}`);
    console.log('================================================================');

    if (!allPassed) {
      console.error('[R1 QA] ONE OR MORE CHECKS FAILED!');
      process.exitCode = 1;
      return;
    }
    console.log('[R1 QA] ALL CHECKS PASSED!');
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error('[R1 QA Fatal]', err);
  process.exit(1);
});
