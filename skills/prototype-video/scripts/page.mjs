#!/usr/bin/env node
// One page for the person who chooses: the video on top, the live picker
// under it, and between them a button for each direction that opens the
// picker in the situation the video is showing. The video tells which
// direction is worth trying; the buttons make trying it one press.
//
//   node page.mjs <scene-dir> <prototype> <out-dir> [--video-skill <dir>]
//
// <scene-dir> is what capture.mjs wrote. <prototype> is the round's page: one
// self-contained HTML file, which is copied beside the page, or an address
// the chooser can reach, which is framed where it is. <out-dir> gets
// index.html with the video inline; with a copied prototype the directory is
// delivered whole. The packed video is run through the video skill's
// check-live.mjs first, since a page that a host refuses is found out there.
// The heading is the story's title, the poster the scene's window.POSTER and
// the addresses its window.TRY.
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const here = dirname(fileURLToPath(import.meta.url));
const { values: opt, positionals: [sceneDir, proto, outDir] } = parseArgs({ allowPositionals: true, options: { 'video-skill': { type: 'string' } } });
if (!sceneDir || !proto || !outDir) { console.error('usage: node page.mjs <scene-dir> <prototype.html | address> <out-dir> [--video-skill <dir>]'); process.exit(2); }
const video = resolve(opt['video-skill'] || process.env.DEMO_VIDEO_SKILL || join(here, '../../demo-video'));
if (!existsSync(join(video, 'scripts/pack-live.mjs'))) { console.error(`page: the video skill is not at ${video}; pass --video-skill <its directory>`); process.exit(1); }
const remote = /^https?:\/\//.test(proto);
if (!remote && !existsSync(proto)) { console.error(`page: ${proto} is not a file; give the round's built HTML file or its address`); process.exit(1); }
const { pack } = await import(pathToFileURL(join(video, 'scripts/pack-live.mjs')).href);
const { launch, openScene } = await import(pathToFileURL(join(video, 'scripts/_browser.mjs')).href);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const run = (script, args) => spawnSync(process.execPath, [join(video, 'scripts', script), ...args], { encoding: 'utf8' });

const scene = join(sceneDir, 'scene.html');
const work = mkdtempSync(join(tmpdir(), 'page-'));
const browser = await launch();
const page = await openScene(browser, scene);
const info = await page.evaluate(() => ({ title: document.title, lang: document.documentElement.lang, poster: window.POSTER ?? 0, tries: window.TRY ?? { names: [], spans: [] } }));
await page.evaluate((t) => window.seek(t), info.poster);
await page.screenshot({ path: join(work, 'poster.jpg'), type: 'jpeg', quality: 85 });
await browser.close();
writeFileSync(join(work, 'live.html'), pack(scene, { posterAt: info.poster }));
const checked = run('check-live.mjs', [join(work, 'live.html'), '--poster', String(info.poster)]);
if (checked.status !== 0) { console.error(`${checked.stdout}${checked.stderr}\npage: the packed video did not pass check-live.mjs; nothing was written`); rmSync(work, { recursive: true, force: true }); process.exit(1); }
const built = run('embed-page.mjs', [join(work, 'page.html'), `${join(work, 'live.html')}:${join(work, 'poster.jpg')}`]);
if (built.status !== 0) { console.error(built.stderr); process.exit(1); }
let html = readFileSync(join(work, 'page.html'), 'utf8');
rmSync(work, { recursive: true, force: true });

const base = remote ? proto.split(/[?#]/)[0] : 'prototype.html';
const { names, spans } = info.tries;
// Directions that have a take somewhere, in their order.
const shown = [...new Set(spans.map((s) => s.direction))].sort((a, b) => a - b);
const tryIt = `<section class="try">
<p><span>Try it yourself, where the video is:</span>${shown.map((d) => `<button type="button" data-try="${d}">${esc(names[d])}</button>`).join('')}</p>
<iframe id="try-frame" title="The prototype, live" src="${esc(base + (spans[0]?.address ?? ''))}"></iframe>
</section>
<style>
h1 { margin: 0; font-size: 26px; line-height: 1.2; }
.try p { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 0 0 12px; color: #4a5565; font-size: 14px; }
.try button { padding: 8px 15px; border: 1px solid #b9c2ce; border-radius: 999px; background: #fff; color: #17202a; font: inherit; font-size: 15px; cursor: pointer; }
.try button[data-now] { border-color: #17202a; background: #17202a; color: #fff; }
.try iframe { display: block; width: 100%; height: min(78vh, 760px); border: 1px solid #d5dbe3; border-radius: 14px; background: #fff; }
</style>
<script>
(() => {
  const SPANS = ${JSON.stringify(spans).replace(/</g, '\\u003c')}, BASE = ${JSON.stringify(base).replace(/</g, '\\u003c')};
  const fig = document.querySelector('.demo'), frame = document.getElementById('try-frame'), buttons = [...document.querySelectorAll('[data-try]')];
  let now = SPANS[0];
  const mark = () => buttons.forEach((b) => b.toggleAttribute('data-now', now && +b.dataset.try === now.direction));
  // Through the closing choice the last situation shown stays the one on offer.
  fig.addEventListener('demo:time', (e) => { const hit = SPANS.findLast((s) => e.detail.t >= s.start); if (hit && hit !== now) { now = hit; mark(); } });
  for (const b of buttons) b.addEventListener('click', () => {
    if (fig.querySelector('.demo-box').dataset.state === 'playing') fig.querySelector('.demo-toggle').click();
    // That direction in the situation on screen, or where it was last shown.
    const d = +b.dataset.try, to = SPANS.find((s) => s.direction === d && now && s.moment === now.moment) || SPANS.findLast((s) => s.direction === d);
    frame.addEventListener('load', () => frame.focus(), { once: true }); // so the picker's keys work at once
    frame.src = BASE + to.address;
    frame.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
  mark();
})();
</script>`;
html = html.replace('<main>', () => `<main><h1>${esc(info.title)}</h1>`).replace('</main>', () => `${tryIt}</main>`)
  .replace('<html lang="en">', () => `<html lang="${esc(info.lang || 'en')}">`).replace('<title>Demos</title>', () => `<title>${esc(info.title)}</title>`);
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'index.html'), html);
if (!remote) copyFileSync(proto, join(outDir, 'prototype.html'));
console.log(`${join(outDir, 'index.html')}: ${(Buffer.byteLength(html) / 1e6).toFixed(1)} MB, ${remote ? `framing ${base}` : 'with prototype.html beside it (deliver the directory whole)'}; poster from ${info.poster} s; check-live passed`);
