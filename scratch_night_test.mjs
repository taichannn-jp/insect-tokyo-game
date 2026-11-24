import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const puppeteer = require('/home/hatch/workspace/rec-tools/node_modules/puppeteer');

const CHROME_PATH = '/home/hatch/workspace/rec-tools/chrome-linux64/chrome';

async function main() {
  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  });
  const page = await browser.newPage();
  await page.goto('http://localhost:3100/');
  await page.waitForSelector('.insect-card');
  await page.evaluate(() => {
    document.querySelectorAll('.insect-card')[1].click();
    document.getElementById('start-game-btn').click();
  });
  await page.waitForFunction(() => window.insectGame && window.insectGame.isPlaying);

  const res = await page.evaluate(async () => {
    const game = window.insectGame;
    // RAF を使って 30 フレーム進めて差分を計測
    const testAdvance = (hour) => new Promise((resolve) => {
      game.gameHour = hour;
      const startH = game.gameHour;
      let f = 0;
      function tick() {
        f++;
        if (f < 30) {
          requestAnimationFrame(tick);
        } else {
          resolve(game.gameHour - startH);
        }
      }
      requestAnimationFrame(tick);
    });

    const dayDiff = await testAdvance(12.0);
    const nightDiff = await testAdvance(22.0);
    return { dayDiff, nightDiff, ratio: nightDiff / dayDiff };
  });

  console.log('MEASURED RESULT:', res);
  await browser.close();
}

main().catch(console.error);
