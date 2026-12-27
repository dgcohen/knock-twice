// Opens the FINISHED site (the dist folder) in a real browser, the way a
// visitor gets it, and makes sure that it starts without errors.
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const server = await preview({ preview: { port: 4173, strictPort: false }, logLevel: 'warn' });
const url = server.resolvedUrls.local[0];

// Uses a Chrome, Edge or Chromium that is already installed; downloads nothing.
let browser;
for (const how of [{ channel: 'chrome' }, { channel: 'msedge' }, { channel: 'chromium' }]) {
  browser ??= await chromium.launch(how).catch(() => undefined);
}

let failed = false;
if (!browser) {
  // Better to say so than to pretend. The page is still checked for being there.
  const ok = (await fetch(url)).ok;
  console.log(`No Chrome or Edge found, so the page was only fetched (${ok ? 'ok' : 'FAILED'}). Open it yourself: npm run preview`);
  failed = !ok;
} else {
  await mkdir('screenshots', { recursive: true });
  for (const [name, viewport] of [['desktop', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }]]) {
    const page = await browser.newPage({ viewport });
    const problems = [];
    page.on('pageerror', (e) => problems.push(e.message));
    page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
    await page.goto(url);
    await page.click('#t-play');
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(600);
    await page.keyboard.up('ArrowRight');
    const moved = await page.evaluate(() => {
      const { game } = window.knockTwice;
      return Math.abs(game.ball.x - game.center(game.start)[0]);
    });
    if (moved < 5) problems.push('the marble did not move');
    await page.screenshot({ path: `screenshots/${name}.png` });
    console.log(`${name}: ${problems.length ? problems.join('; ') : 'ok'}`);
    failed ||= problems.length > 0;
    await page.close();
  }
  await browser.close();
}
await server.close();
process.exit(failed ? 1 : 0);
