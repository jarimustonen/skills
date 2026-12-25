#!/usr/bin/env node
// Joins a round and its video into the one thing the chooser opens: a page
// with the picker's chip at the bottom, the video as its first leaf and each
// direction, live, as the others.
//
//   node join.mjs <scene-dir> <round.html> <out-dir> [--names "A,B,C"] [--video-skill <dir>] [--prototype-skill <dir>]
//
// <scene-dir> is what capture.mjs wrote; <round.html> is the round's built
// page, one self-contained file with `prototype`'s picker in it. <out-dir>
// gets index.html (the chip and the frames), video.html (view.mjs's page) and
// round.html, and is opened or delivered as a directory: index.html frames
// the other two by relative address, which a sandboxed host allows for files
// of the same directory.
//
// Nothing is asked of the round. Its copy here has its own chip hidden and
// hands the chip's keys to the page around it, and each direction is that
// copy opened at ?v=N in a frame of its own, made on first use and kept, so
// a direction stays as it was left and the video stays where it was. The
// address's fragment and theme are passed on to every leaf.
//
// The chip's look is `prototype`'s, read from its PICKER.md, so there is one
// specification of it. The directions' names are read from the round's own
// picker; --names gives them when the round has none to read.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const here = dirname(fileURLToPath(import.meta.url));
const { values: opt, positionals: [sceneDir, round, outDir] } = parseArgs({ allowPositionals: true, options: { names: { type: 'string' }, 'video-skill': { type: 'string' }, 'prototype-skill': { type: 'string' } } });
const fail = (msg) => { console.error(`join: ${msg}`); process.exit(1); };
if (!sceneDir || !round || !outDir) { console.error('usage: node join.mjs <scene-dir> <round.html> <out-dir> [--names "A,B,C"] [--video-skill <dir>] [--prototype-skill <dir>]'); process.exit(2); }
const video = resolve(opt['video-skill'] || process.env.DEMO_VIDEO_SKILL || join(here, '../../demo-video'));
const proto = resolve(opt['prototype-skill'] || process.env.PROTOTYPE_SKILL || join(here, '../../prototype'));
if (!existsSync(join(proto, 'PICKER.md'))) fail(`the prototype skill is not at ${proto}; pass --prototype-skill <its directory>`);
if (!existsSync(round)) fail(`${round} is not a file`);
const chipCss = /```css\n([\s\S]*?)```/.exec(readFileSync(join(proto, 'PICKER.md'), 'utf8'))?.[1];
if (!chipCss) fail('PICKER.md has no css block to take the chip from');
mkdirSync(outDir, { recursive: true });

// The video, as its own page.
const built = spawnSync(process.execPath, [join(here, 'view.mjs'), sceneDir, join(outDir, 'video.html'), '--video-skill', video], { encoding: 'utf8' });
if (built.status !== 0) fail(`the video could not be built:\n${built.stdout}${built.stderr}`);

// The directions' names, from the round's own picker.
let names = opt.names?.split(',').map((s) => s.trim()).filter(Boolean);
if (!names) {
  const { launch } = await import(pathToFileURL(join(video, 'scripts/_browser.mjs')).href);
  const browser = await launch(), page = await browser.newPage();
  await page.goto(pathToFileURL(resolve(round)).href, { waitUntil: 'load' });
  await page.waitForSelector('.proto-picker-item', { timeout: 15000 }).catch(() => {});
  names = await page.evaluate(() => [...document.querySelectorAll('.proto-picker-item:not(.proto-picker-replay)')].map((b) => b.textContent.trim()));
  await browser.close();
  if (!names.length) fail('the round shows no picker to read the directions from; give them with --names "A,B,C"');
}

// The round's copy: its own chip out of sight, the chip's keys handed up.
const inside = `<style>.proto-picker { display: none !important; }</style><script>addEventListener('keydown', (e) => {
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable || e.metaKey || e.ctrlKey || e.altKey) return;
  if (/^[0-9vV]$/.test(e.key) || e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.stopImmediatePropagation(); e.preventDefault(); parent.postMessage({ chip: 'key', key: e.key }, '*'); }
}, true);</` + 'script>';
const source = readFileSync(round, 'utf8');
if (!/<head(\s[^>]*)?>/i.test(source)) fail('the round has no <head> to put the chip\'s wiring in');
writeFileSync(join(outDir, 'round.html'), source.replace(/<head(\s[^>]*)?>/i, (m) => m + inside));

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const lang = /<html[^>]*\blang="([^"]+)"/i.exec(readFileSync(join(outDir, 'video.html'), 'utf8'))?.[1] ?? 'en';
const title = /<title>([^<]*)<\/title>/i.exec(readFileSync(join(outDir, 'video.html'), 'utf8'))?.[1] ?? 'Prototype';
// A round that numbers its own names is not numbered twice.
names = names.map((n) => n.replace(/^\d+\s*[·.:)]?\s*/, '') || n);
const leaves = ['Video', ...names.map((n, i) => `${i + 1} ${n}`)];
const html = `<!doctype html>
<html lang="${esc(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title>
<style>
html, body { height: 100%; margin: 0; background: #f3f4f2; } html[data-theme=dark], html[data-theme=dark] body { background: #131615; }
#leaves iframe { position: fixed; left: 0; top: 0; width: 100%; height: 100%; border: 0; visibility: hidden; }
#leaves iframe[data-on] { visibility: visible; }
/* The video leaves the chip's strip free, so the chip covers nothing of it. */
#leaves iframe[data-leaf="0"] { height: calc(100% - 68px); }
/* The chip: ${'`prototype`'}'s PICKER.md, verbatim. */
${chipCss}
/* More leaves than a round has variants: a name stays on one line, and on a
   phone the chip tightens to fit the width. */
.proto-picker-item { white-space: nowrap; }
@media (max-width: 480px) { .proto-picker { max-width: calc(100vw - 12px); } .proto-picker-item { padding: 0 8px; font-size: 12px; } }
</style>
</head>
<body>
<div id="leaves"></div>
<nav class="proto-picker" aria-label="${esc(title)}">
  <span class="proto-picker-highlight" aria-hidden="true"></span>
  ${leaves.map((l, i) => `<button class="proto-picker-item"${i ? '' : ' data-active aria-current="true"'}>${esc(l)}</button>`).join('\n  ')}
</nav>
<script>
// The picker's wiring from PICKER.md, with leaves that are kept instead of
// re-mounted: the first is the video, the others the round at ?v=1..N.
const dark = matchMedia('(prefers-color-scheme: dark)');
const theme = () => (/theme=(dark|light)/.exec(location.hash + location.search) || [])[1] || (dark.matches ? 'dark' : 'light');
const paint = () => { document.documentElement.dataset.theme = theme(); };
paint(); dark.addEventListener('change', paint);
const stage = document.getElementById('leaves');
const picker = document.querySelector('.proto-picker');
const highlight = picker.querySelector('.proto-picker-highlight');
const items = [...picker.querySelectorAll('.proto-picker-item')];
// Not named frames: that would hide window.frames from a host's own script in this page.
const opened = [];
let current = 0, started = false;
// What a leaf is opened with: its own address, the theme where it is named, and this page's fragment.
const address = (i) => (i ? 'round.html?v=' + i + (/theme=/.test(location.hash + location.search) ? '&theme=' + theme() : '') : 'video.html') + location.hash;
function moveHighlight() { const el = items[current]; highlight.style.width = el.offsetWidth + 'px'; highlight.style.transform = 'translateX(' + el.offsetLeft + 'px)'; }
function show(i) {
  if (!opened[i]) { const f = opened[i] = document.createElement('iframe'); f.dataset.leaf = i; f.title = items[i].textContent; f.allow = 'fullscreen'; f.src = address(i); stage.append(f); }
  opened.forEach((f, j) => f && f.toggleAttribute('data-on', j === i));
  // The video stops when it is left, and is found where it was.
  if (i && opened[0]) opened[0].contentWindow.postMessage({ view: 'pause' }, '*');
  if (started) opened[i].focus(); // after a press, so the leaf's own keys work; a page may not take focus unasked
}
function setActive(i) {
  if (i < 0 || i >= items.length) return;
  current = i;
  items.forEach((el, j) => { el.toggleAttribute('data-active', j === i); if (j === i) el.setAttribute('aria-current', 'true'); else el.removeAttribute('aria-current'); });
  moveHighlight();
  try { const url = new URL(location); if (i) url.searchParams.set('v', i); else url.searchParams.delete('v'); history.replaceState(null, '', url); } catch { /* a host that keeps the address to itself */ }
  show(i);
}
// 1 to N are the directions, as in the round; 0 or V is the video; the arrows go through them all.
function key(k) {
  if (/^[0-9]$/.test(k)) setActive(+k);
  else if (k === 'v' || k === 'V') setActive(0);
  else if (k === 'ArrowRight') setActive((current + 1) % items.length);
  else if (k === 'ArrowLeft') setActive((current - 1 + items.length) % items.length);
}
items.forEach((el, i) => el.addEventListener('click', () => setActive(i)));
addEventListener('resize', moveHighlight);
document.addEventListener('keydown', (e) => { if (!e.metaKey && !e.ctrlKey && !e.altKey) key(e.key); });
addEventListener('message', (e) => { if (opened.some((f) => f && e.source === f.contentWindow) && e.data && e.data.chip === 'key') key(e.data.key); });
setActive(Math.min(parseInt(new URLSearchParams(location.search).get('v'), 10) || 0, items.length - 1));
started = true;
requestAnimationFrame(() => requestAnimationFrame(() => picker.setAttribute('data-ready', '')));
</script>
</body>
</html>
`;
writeFileSync(join(outDir, 'index.html'), html);
console.log(`${join(outDir, 'index.html')}: Video and ${names.length} directions (${names.join(', ')}), with video.html and round.html beside it; open or deliver the directory`);
