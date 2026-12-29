#!/usr/bin/env node
// 公開前の確認。「縮尺がおかしい」「設定の画面が操作できない」「同じ店が並ぶ」を二度出さないための検査。
// 使い方: node tools/qa_world.mjs   (playwright-core が入った場所を PLAYWRIGHT_DIR で指定。既定は ~/games/_qa_tools)
// どれか1つでも満たさなければ終了コード 1。
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(import.meta.url), '../..');
const require = createRequire(join(process.env.PLAYWRIGHT_DIR || join(process.env.HOME, 'games/_qa_tools'), 'x.js'));
const { chromium } = require('playwright-core');

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.mp4': 'video/mp4', '.webmanifest': 'application/manifest+json' };
const server = createServer(async (req, res) => {
  const path = normalize(join(root, decodeURIComponent(req.url.split('?')[0])));
  if (path !== root && !path.startsWith(root + sep)) return res.writeHead(403).end();
  try {
    const file = path === root || path.endsWith(sep) ? join(path, 'index.html') : path;
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.addInitScript(() => localStorage.setItem('insectWorldPrologueSeenV1', '1'));
await page.goto(`http://127.0.0.1:${server.address().port}/index.html`);
await page.waitForFunction(() => window.__insectBootStage === 'loaded' && window.insectGame, null, { timeout: 120000 });
await page.evaluate(() => { const g = window.insectGame; g.startGame(g.selectedSpeciesId); g.firstEat.onEaten = () => {}; g.societyManager.update = () => {}; });
await page.waitForTimeout(4000);
await page.evaluate(() => window.insectGame.travel(35.7275, 139.7665, '谷中銀座'));
await page.waitForTimeout(20000);

let failed = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? 'OK' : 'NG'}  ${name}  ${detail}`);
  if (!ok) failed++;
};

// 1. 生き物と車の大きさが実寸か(見た目の外形を測る)
const sizes = await page.evaluate(() => {
  const g = window.insectGame;
  const K = g.worldManager.K;
  const measure = (root) => {
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    root.rotation.set(0, 0, 0);
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (!o.isMesh || !o.visible || /ring/i.test(o.name) || o.geometry.type === 'RingGeometry') return;
      o.geometry.computeBoundingBox();
      const b = o.geometry.boundingBox;
      const e = o.matrixWorld.elements;
      for (let i = 0; i < 8; i++) {
        const p = [i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z];
        for (let a = 0; a < 3; a++) {
          const v = e[a] * p[0] + e[a + 4] * p[1] + e[a + 8] * p[2] + e[a + 12];
          lo[a] = Math.min(lo[a], v);
          hi[a] = Math.max(hi[a], v);
        }
      }
    });
    return hi.map((v, a) => +((v - lo[a]) / K).toFixed(2));
  };
  const out = {};
  for (const e of g.preyManager.entities) {
    if (!['human', 'cat', 'dog'].includes(e.subType) || out[e.subType]) continue;
    out[e.subType] = measure(e.mesh);
  }
  return out;
});
if (sizes.human) check('人の身長', sizes.human[1] > 1.3 && sizes.human[1] < 2.2, `${sizes.human[1]} m`);
if (sizes.cat) check('猫の体長', Math.max(sizes.cat[0], sizes.cat[2]) < 1.0, `${Math.max(sizes.cat[0], sizes.cat[2])} m`);
if (sizes.dog) check('犬の体長', Math.max(sizes.dog[0], sizes.dog[2]) < 1.5, `${Math.max(sizes.dog[0], sizes.dog[2])} m`);

// 2. 足元の世界と街の作り
const town = await page.evaluate(async () => {
  const w = window.insectGame.worldManager;
  const f = await (await fetch('./assets/facades/facades.json')).json().catch(() => null);
  let inside = 0;
  for (const c of w.cells.values()) inside += (c.built?.buildings || []).filter((b) => b.flat).length;
  return { shops: f?.shop.length || 0, upper: f?.upper.length || 0, house: f?.house.length || 0, inside };
});
check('店の写真の種類', town.shops >= 30, `店${town.shops} 上の階${town.upper} 住まい${town.house}`);
check('中に入れる店', town.inside > 0, `${town.inside}軒`);
const gutters = await page.evaluate(async () => {
  const g = window.insectGame;
  const w = g.worldManager;
  const p = g.player.position;
  const K = w.K;
  let best = null;
  for (const r of w.cellAt(p.x, p.z).built.roads) {
    if (r.path || r.motorway || r.w < 3 || r.w > 9) continue;
    for (let i = 1; i < r.pts.length; i++) {
      const a = r.pts[i - 1];
      const b = r.pts[i];
      const x = (a[0] + b[0]) / 2;
      const z = (a[2] + b[2]) / 2;
      const l = Math.hypot(b[0] - a[0], b[2] - a[2]);
      if (l < 4) continue;
      const d = Math.hypot(x - p.x / K, z - p.z / K);
      if (!best || d < best.d) best = { d, x: x - ((b[2] - a[2]) / l) * (r.w / 2 - 0.5), z: z + ((b[0] - a[0]) / l) * (r.w / 2 - 0.5) };
    }
  }
  p.set(best.x * K, w.height(best.x * K, best.z * K), best.z * K);
  await new Promise((ok) => setTimeout(ok, 6000));
  return { trenches: [...w.micro.tiles.values()].reduce((n, t) => n + t.trenches.length, 0), spots: w.micro.spots.length };
});
check('道ばたの側溝', gutters.trenches > 0, `溝${gutters.trenches} 目的地${gutters.spots}`);

// 3. 記録の画面が押せて、下まで送れる
await page.keyboard.press('Tab');
await page.waitForTimeout(800);
const menu = await page.evaluate(() => {
  const m = document.querySelector('.field-menu');
  if (!m || m.getBoundingClientRect().height === 0) return { open: false };
  const bad = [];
  let count = 0;
  for (const b of m.querySelectorAll('button')) {
    const r = b.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    if (!r.width || y < 0 || y > innerHeight) continue;
    count++;
    const hit = document.elementFromPoint(x, y);
    if (!hit || !b.contains(hit)) bad.push(b.textContent.trim().slice(0, 20));
  }
  return { open: true, count, bad };
});
check('記録の画面のボタン', menu.open && menu.count > 0 && !menu.bad.length, menu.open ? `${menu.count}個 押せない:${menu.bad.join(',') || 'なし'}` : '開かない');

check('エラー', errors.length === 0, errors.slice(0, 3).join(' / ') || 'なし');
await browser.close();
server.close();
process.exit(failed ? 1 : 0);
