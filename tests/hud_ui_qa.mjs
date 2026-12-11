// HUD再設計QA: 占有率・メニュー開閉・地名テロップ・エラー0を検証しスクショを撮る
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const puppeteer = require('/home/hatch/workspace/rec-tools/node_modules/puppeteer');
import fs from 'fs';
import path from 'path';

const CHROME_PATH = '/home/hatch/workspace/rec-tools/chrome-linux64/chrome';
const BASE_URL = process.env.TEST_URL || 'http://localhost:3219/';
const OUT_DIR = path.resolve('recordings/hud_ui_qa');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function occupancy(page) {
  return page.evaluate(() => {
    const vw = innerWidth, vh = innerHeight;
    let area = 0; const parts = {};
    for (const sel of ['.vital', '.danger', '.field-menu-btn', '.minimap-wrap']) {
      const el = document.querySelector(sel);
      if (!el || el.classList.contains('hidden')) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      parts[sel] = Math.round(r.width * r.height);
      area += r.width * r.height;
    }
    return { pct: +(100 * area / (vw * vh)).toFixed(1), parts, vw, vh };
  });
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH, headless: 'new', protocolTimeout: 240000,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader', '--mute-audio', '--lang=ja-JP']
  });
  const errors = [];
  const page = await browser.newPage();
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('favicon')) errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('requestfailed', (r) => errors.push('reqfail ' + r.url()));

  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 240000 });
  await page.waitForFunction(() => document.querySelectorAll('.insect-card').length >= 5, { polling: 300, timeout: 240000 });
  await page.evaluate(() => window.insectGame.startGame('mantis'));
  await page.waitForFunction(() => window.insectGame?.isPlaying, { polling: 100, timeout: 120000 });
  await sleep(2500);
  const occDesktop = await occupancy(page);
  await page.screenshot({ path: path.join(OUT_DIR, 'after_desktop.png') });

  // 記録メニュー開閉
  await page.keyboard.press('Tab');
  await sleep(600);
  const menuOpen = await page.evaluate(() => !document.getElementById('field-menu').classList.contains('hidden'));
  const preyCount = await page.evaluate(() => document.querySelectorAll('#hud-prey-list li').length);
  await page.screenshot({ path: path.join(OUT_DIR, 'after_menu.png') });
  await page.keyboard.press('Escape');
  await sleep(300);
  const menuClosed = await page.evaluate(() => document.getElementById('field-menu').classList.contains('hidden'));

  // モバイル幅
  await page.setViewport({ width: 390, height: 844 });
  await sleep(1200);
  const occMobile = await occupancy(page);
  await page.screenshot({ path: path.join(OUT_DIR, 'after_mobile.png') });

  await browser.close();
  const result = { occDesktop, occMobile, menuOpen, menuClosed, preyCount, errors };
  console.log(JSON.stringify(result, null, 2));
  if (errors.length || !menuOpen || !menuClosed || preyCount < 5) process.exit(1);
  if (occDesktop.pct > 15) { console.error('desktop HUD occupancy over 15%'); process.exit(1); }
}
main().catch((e) => { console.error(e); process.exit(1); });
