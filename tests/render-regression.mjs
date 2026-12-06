import { chromium } from 'playwright';
import fs from 'node:fs';

const failures = [];
const pageErrors = [];
fs.mkdirSync('test-results', { recursive: true });

const browser = await chromium.launch({
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-webgl', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--ignore-certificate-errors']
});

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  page.on('pageerror', error => pageErrors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') pageErrors.push(message.text());
  });

  await page.goto('http://127.0.0.1:4173/?test=1', { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => !!window.__blockcraftTest, null, { timeout: 120000 });

  const villages = await page.evaluate(() => window.__blockcraftTest.findVillages(24));
  const selectedVillages = [];
  for (const village of villages) {
    if (selectedVillages.every(other => Math.hypot(village.x - other.x, village.z - other.z) > 120)) {
      selectedVillages.push(village);
    }
    if (selectedVillages.length === 2) break;
  }
  if (selectedVillages.length < 2) {
    throw new Error('A geração de teste não encontrou duas vilas distintas para inspeção.');
  }

  const audits = [];
  for (let i = 0; i < selectedVillages.length; i++) {
    const village = selectedVillages[i];
    const audit = await page.evaluate(({ x, z }) => window.__blockcraftTest.loadAndAudit(x, z, 3), village);
    audits.push({ area: 'village-' + (i + 1), village: { x: village.x, z: village.z, biome: village.biome }, ...audit });
    await page.screenshot({ path: `test-results/village-${i + 1}.png` });
  }

  for (const [biome, radius] of [['desert', 1], ['snowy', 1]]) {
    const location = await page.evaluate(b => window.__blockcraftTest.findBiome(b, 1536, 16), biome);
    if (!location) throw new Error('Não foi possível localizar uma região do bioma ' + biome + ' para auditoria.');
    const audit = await page.evaluate(({ x, z, radius }) => window.__blockcraftTest.loadAndAudit(x, z, radius), { ...location, radius });
    audits.push({ area: biome, ...audit });
    await page.screenshot({ path: `test-results/${biome}.png` });
  }

  const river = await page.evaluate(() => window.__blockcraftTest.findRiver(1536, 4));
  if (!river) throw new Error('Não foi possível localizar um trecho de rio para auditoria.');
  const riverAudit = await page.evaluate(({ x, z }) => window.__blockcraftTest.loadAndAudit(x, z, 1), river);
  audits.push({ area: 'river', ...riverAudit });
  await page.screenshot({ path: 'test-results/river.png' });

  for (const audit of audits) {
    if (audit.contextLost) failures.push(audit.area + ': contexto WebGL perdido');
    if (audit.renderError) failures.push(audit.area + ': erro de renderização ' + JSON.stringify(audit.renderError));
    if (audit.invalidTransforms?.length) failures.push(audit.area + ': objetos sem matrizes ' + JSON.stringify(audit.invalidTransforms.slice(0, 10)));
    if (!audit.drawCalls || audit.drawCalls <= 0) failures.push(audit.area + ': nenhum draw call foi enviado');
    if (!audit.chunkCount) failures.push(audit.area + ': nenhum chunk foi carregado');
    if (audit.issues.length) failures.push(audit.area + ': ' + JSON.stringify(audit.issues.slice(0, 20)));
  }
  if (!audits.some(a => (a.totals.water || 0) > 0)) failures.push('Nenhum bloco de água foi auditado.');
  if (!audits.some(a => (a.totals.gravel || 0) > 0)) failures.push('Nenhum bloco de cascalho foi auditado.');
  if (!audits.some(a => (a.totals.sand || 0) > 0)) failures.push('Nenhum bloco de areia foi auditado.');
  if (!audits.some(a => (a.totals.snow || 0) + (a.totals.snow_layer_1 || 0) + (a.totals.snow_layer_2 || 0) + (a.totals.snow_layer_3 || 0) + (a.totals.snow_layer_4 || 0) + (a.totals.snow_layer_5 || 0) > 0)) failures.push('Nenhum bloco de neve foi auditado.');

  fs.writeFileSync('test-results/render-audit.json', JSON.stringify({ audits, pageErrors }, null, 2));
  console.log(JSON.stringify({ audits: audits.map(a => ({ area: a.area, totals: a.totals, issues: a.issues.length, chunks: a.chunkCount, drawCalls: a.drawCalls })), pageErrors }, null, 2));

  if (pageErrors.length) failures.push('Erros no navegador: ' + pageErrors.join(' | '));
  if (failures.length) throw new Error('Falha na auditoria visual: ' + failures.join('\n'));
} finally {
  await browser.close();
}
