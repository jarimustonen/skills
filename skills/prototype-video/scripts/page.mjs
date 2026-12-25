#!/usr/bin/env node
// One page for the person who chooses: the video on top, the live picker
// under it, and between them a button that opens the picker at whatever the
// video is showing. The video tells which direction is worth trying; the
// button makes trying it one press.
//
//   node page.mjs <scene-dir> <prototype.html> <out-dir> [--video-skill <dir>]
//
// <scene-dir> is what capture.mjs wrote. <out-dir> gets index.html (the video
// inline, so it runs where framed addresses are refused) and prototype.html
// beside it, which the page frames by address; deliver the directory whole.
// The page takes its heading from the story's title, the poster from the
// scene's window.POSTER and the addresses from window.TRY.
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const here = dirname(fileURLToPath(import.meta.url));
const { values: opt, positionals: [sceneDir, proto, outDir] } = parseArgs({ allowPositionals: true, options: { 'video-skill': { type: 'string' } } });
if (!sceneDir || !proto || !outDir) { console.error('usage: node page.mjs <scene-dir> <prototype.html> <out-dir> [--video-skill <dir>]'); process.exit(2); }
const video = resolve(opt['video-skill'] || process.env.DEMO_VIDEO_SKILL || join(here, '../../demo-video'));
if (!existsSync(join(video, 'scripts/pack-live.mjs'))) { console.error(`page: the video skill is not at ${video}; pass --video-skill <its directory>`); process.exit(1); }
const { pack } = await import(pathToFileURL(join(video, 'scripts/pack-live.mjs')).href);
const { launch, openScene } = await import(pathToFileURL(join(video, 'scripts/_browser.mjs')).href);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const scene = join(sceneDir, 'scene.html');
const work = mkdtempSync(join(tmpdir(), 'page-'));
const browser = await launch();
const page = await openScene(browser, scene);
const info = await page.evaluate(() => ({ title: document.title, lang: document.documentElement.lang, poster: window.POSTER ?? 0, tries: window.TRY ?? [] }));
await page.evaluate((t) => window.seek(t), info.poster);
await page.screenshot({ path: join(work, 'poster.jpg'), type: 'jpeg', quality: 85 });
await browser.close();
writeFileSync(join(work, 'live.html'), pack(scene, { posterAt: info.poster }));
const r = spawnSync(process.execPath, [join(video, 'scripts/embed-page.mjs'), join(work, 'page.html'), `${join(work, 'live.html')}:${join(work, 'poster.jpg')}`], { stdio: ['ignore', 'ignore', 'inherit'] });
if (r.status !== 0) process.exit(1);
let html = readFileSync(join(work, 'page.html'), 'utf8');
rmSync(work, { recursive: true, force: true });

const first = info.tries[0] ?? { address: '', direction: '' };
const tryIt = `<section class="try">
<p><button type="button" id="try-open">Try <b id="try-name">${esc(first.direction)}</b> here</button> <span>The video pauses, and the prototype below opens where the video is.</span></p>
<iframe id="try-frame" title="The prototype, live" src="prototype.html${esc(first.address)}"></iframe>
</section>
<style>
h1 { margin: 0; font-size: 26px; line-height: 1.2; }
.try p { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin: 0 0 12px; color: #4a5565; font-size: 14px; }
.try button { padding: 9px 16px; border: 0; border-radius: 999px; background: #17202a; color: #fff; font: inherit; font-size: 15px; cursor: pointer; }
.try iframe { display: block; width: 100%; height: min(78vh, 760px); border: 1px solid #d5dbe3; border-radius: 14px; background: #fff; }
</style>
<script>
(() => {
  const TRY = ${JSON.stringify(info.tries).replace(/</g, '\\u003c')};
  const fig = document.querySelector('.demo'), frame = document.getElementById('try-frame'), name = document.getElementById('try-name');
  let now = TRY[0];
  // The last direction shown stays the offer through the closing choice.
  fig.addEventListener('demo:time', (e) => { const hit = TRY.findLast((s) => e.detail.t >= s.start); if (hit && hit !== now) { now = hit; name.textContent = hit.direction; } });
  document.getElementById('try-open').addEventListener('click', () => {
    if (fig.querySelector('.demo-box').dataset.state === 'playing') fig.querySelector('.demo-toggle').click();
    if (now) frame.src = 'prototype.html' + now.address;
    frame.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
})();
</script>`;
html = html.replace('<main>', () => `<main><h1>${esc(info.title)}</h1>`).replace('</main>', () => `${tryIt}</main>`)
  .replace('<html lang="en">', () => `<html lang="${esc(info.lang || 'en')}">`).replace('<title>Demos</title>', () => `<title>${esc(info.title)}</title>`);
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'index.html'), html);
copyFileSync(proto, join(outDir, 'prototype.html'));
console.log(`${join(outDir, 'index.html')}: ${(Buffer.byteLength(html) / 1e6).toFixed(1)} MB, with prototype.html beside it; poster from ${info.poster} s`);
