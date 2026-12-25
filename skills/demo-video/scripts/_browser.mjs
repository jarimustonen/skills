// Shared by the scripts here: a Chromium through Playwright, and a scene page
// opened at its own size.
//
// Playwright is found, in this order, at PLAYWRIGHT (the directory of an
// installed `playwright` or `playwright-core` package), then as either package
// resolved from the working directory. The browser is CHROME (an executable),
// then an installed Chrome, then whatever browser that Playwright downloaded
// (`npx playwright install chromium`).
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

export const STAGE = { width: 1920, height: 1080 };

async function playwright() {
  const require = createRequire(join(process.cwd(), 'noop.js'));
  const tried = [];
  for (const name of [process.env.PLAYWRIGHT && resolve(process.env.PLAYWRIGHT), 'playwright-core', 'playwright'].filter(Boolean)) {
    try { return require(name); } catch { tried.push(name); }
  }
  console.error(`Playwright not found (tried ${tried.join(', ')}).\nInstall it where you run this (npm i playwright-core) or set PLAYWRIGHT to an installed package directory.`);
  process.exit(2);
}

export async function launch() {
  const { chromium } = await playwright();
  const installed = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];
  const exe = process.env.CHROME || installed.find(existsSync);
  // A scene opened from disk reads its neighbours (frames, fonts) from disk too.
  return chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--allow-file-access-from-files', '--hide-scrollbars'] });
}

// The scene, loaded and ready: its fonts, whatever window.ready waits for, and
// a first frame. scale is the device pixel ratio (2 renders 3840 x 2160).
export async function openScene(browser, file, { scale = 1 } = {}) {
  const page = await browser.newPage({ viewport: STAGE, deviceScaleFactor: scale });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(/^[a-z]+:\/\//.test(file) ? file : pathToFileURL(resolve(file)).href, { waitUntil: 'load' });
  await page.evaluate(async () => { await document.fonts.ready; await window.ready; });
  const missing = await page.evaluate(() => ['seek', 'DURATION'].filter((k) => window[k] == null));
  if (missing.length) errors.push(`the page does not define window.${missing.join(' or window.')}`);
  if (errors.length) throw new Error(`${file}: ${errors.join('; ')}`);
  return page;
}
