import { chromium } from 'playwright';
import fs from 'node:fs';

const output = 'test-results';
fs.mkdirSync(output, { recursive: true });
const browserErrors = [];
const browser = await chromium.launch({
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-webgl', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--ignore-certificate-errors']
});
const context = await browser.newContext({
  viewport: { width: 1280, height: 720 },
  deviceScaleFactor: 1,
  recordVideo: { dir: output, size: { width: 1280, height: 720 } }
});
const page = await context.newPage();
const video = page.video();
page.on('pageerror', error => browserErrors.push(error.stack || error.message));
page.on('console', message => {
  if (message.type() === 'error') browserErrors.push(message.text());
});

let setup;
let finalState;
const history = [];
try {
  await page.goto('http://127.0.0.1:4173/?test=1', { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => !!window.__blockcraftTest?.prepareSepulcherFight, null, { timeout: 120000 });
  setup = await page.evaluate(() => {
    window.__blockcraftTest.pauseAnimation = false;
    const result = window.__blockcraftTest.prepareSepulcherFight();
    document.querySelector('#chat')?.classList.remove('hidden');
    return result;
  });
  await page.waitForTimeout(2600);
  await page.screenshot({ path: output + '/sepulcher-arena.png' });

  const deadline = Date.now() + 110000;
  while (Date.now() < deadline) {
    const state = await page.evaluate(() => {
      const shot = window.__blockcraftTest.fireSepulcherTestArrow();
      return { shot, state: window.__blockcraftTest.getSepulcherFightState() };
    });
    if (!history.length || history.length % 4 === 0 || state.state.defeated) {
      history.push({ elapsedMs: Date.now() - (deadline - 110000), ...state.state });
    }
    if (state.state.defeated) break;
    await page.waitForTimeout(320);
  }

  finalState = await page.evaluate(() => window.__blockcraftTest.getSepulcherFightState());
  await page.screenshot({ path: output + '/sepulcher-fight-result.png' });
  fs.writeFileSync(output + '/sepulcher-fight-report.json', JSON.stringify({
    setup,
    finalState,
    history,
    browserErrors
  }, null, 2));
  if (!finalState.defeated) throw new Error('O Vigia do Sepulcro não foi derrotado dentro do limite de 110 segundos.');
  if (browserErrors.length) throw new Error('Erros no navegador: ' + browserErrors.join(' | '));
} finally {
  await context.close();
  await browser.close();
  if (video) {
    const videoPath = await video.path();
    fs.copyFileSync(videoPath, output + '/sepulcher-warden-fight.webm');
  }
}
console.log(JSON.stringify({ setup, finalState, browserErrors, video: output + '/sepulcher-warden-fight.webm' }, null, 2));
