#!/usr/bin/env node
// One page for the person who chooses: the video on top, the live picker
// under it, and between them a button for each direction that opens the
// picker in the situation the video is showing. The video tells which
// direction is worth trying; the buttons make trying it one press.
//
//   node page.mjs <scene-dir> <prototype> <out-dir> [--inline] [--video-skill <dir>]
//
// <scene-dir> is what capture.mjs wrote. <prototype> is the round's page: one
// self-contained HTML file, which is copied beside the page, or an address
// the chooser can reach, which is framed where it is. <out-dir> gets
// index.html with the video inline; with a copied prototype the directory is
// delivered whole. --inline puts the prototype inside index.html instead, for
// a host that shows one file and frames no address; the story then needs a
// `call` for every take. The choice's cards are on the page in its own type
// from the start, and under 760 px so are the captions and state words,
// following the video. The packed video is run through the video skill's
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
const { values: opt, positionals: [sceneDir, proto, outDir] } = parseArgs({ allowPositionals: true, options: { 'video-skill': { type: 'string' }, inline: { type: 'boolean' } } });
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
const info = await page.evaluate(() => ({ title: document.title, lang: document.documentElement.lang, poster: window.POSTER ?? 0, tries: window.TRY ?? { names: [], spans: [] }, words: window.WORDS }));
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
const { names, spans } = info.tries, words = info.words;
const json = (v) => JSON.stringify(v).replace(/</g, '\\u003c');
// Directions that have a take somewhere, in their order.
const shown = [...new Set(spans.map((s) => s.direction))].filter((d) => d >= 0).sort((a, b) => a - b);
// --inline: the prototype rides in the page and is made into a frame on the
// first press. Such a frame has no address to put a query on, so it is taken
// to a moment by the story's `call`s, run inside it one screen update apart.
let holder = `<iframe id="try-frame" title="${esc(words.title)}" src="${esc(base + (spans[0]?.address ?? ''))}"></iframe>`;
if (opt.inline) {
  if (remote) { console.error('page: --inline needs the prototype as a file'); process.exit(1); }
  const missing = spans.filter((s) => !s.calls.length).length;
  if (missing) { console.error(`page: --inline needs a call for every take (${missing} have none); see call: in the example story`); process.exit(1); }
  const listener = `<script>addEventListener('message', (e) => { const calls = e.data && e.data.prototypeCalls; if (!Array.isArray(calls)) return; (function next(i) { if (i >= calls.length) return; try { (0, eval)(calls[i]); } catch (err) { console.error(err); } requestAnimationFrame(() => requestAnimationFrame(() => next(i + 1))); })(0); });</` + 'script>';
  const source = readFileSync(proto, 'utf8'), end = source.lastIndexOf('</body>');
  holder = `<div id="try-frame-slot"></div><script type="application/json" id="try-source">${json(end < 0 ? source + listener : source.slice(0, end) + listener + source.slice(end))}</` + 'script>';
}
const tryIt = `<section class="now" aria-live="off"><p class="now-where"><b id="now-direction"></b><span id="now-moment"></span></p><p id="now-caption"></p><ul id="now-things"></ul></section>
${words.choice ? `<section class="choice"><h2>${esc(words.choice.question)}</h2><div class="cards">${words.choice.cards.map((c) => `<article style="--hue: ${esc(c.hue)}"><h3>${esc(c.name)}</h3><p>${esc(c.axis)}</p><dl>${[[words.choice.wins, c.wins], [words.choice.costs, c.costs], [words.choice.tryIt, c.try]].map(([label, text]) => (text ? `<dt>${esc(label)}</dt><dd>${esc(text)}</dd>` : '')).join('')}</dl></article>`).join('')}</div>${words.choice.says ? `<details><summary>${esc(words.choice.view)}</summary><p>${esc(words.choice.says)}</p></details>` : ''}</section>` : ''}
<section class="try">
<p><span>${esc(words.tryHere)}</span>${shown.map((d) => `<button type="button" data-try="${d}">${esc(names[d])}</button>`).join('')}</p>
${holder}
</section>
<style>
h1 { margin: 0; font-size: 26px; line-height: 1.2; }
.try p { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 0 0 12px; color: #4a5565; font-size: 14px; }
.try button { padding: 8px 15px; border: 1px solid #b9c2ce; border-radius: 999px; background: #fff; color: #17202a; font: inherit; font-size: 15px; cursor: pointer; }
.try button[data-now] { border-color: #17202a; background: #17202a; color: #fff; }
/* The choice in the page's own type, there from the start: the video's last
   picture says the same, but a small screen cannot read it there. The maker's
   view stays folded, as the video keeps it to the end. */
.choice h2 { margin: 0 0 14px; font-size: 20px; line-height: 1.25; }
.choice .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px; }
.choice article { padding: 14px 16px 16px; border: 1px solid #d5dbe3; border-top: 6px solid var(--hue); border-radius: 12px; background: #fff; }
.choice h3 { margin: 0; font-size: 18px; } .choice article > p { margin: 4px 0 0; color: #4a5565; font-size: 14.5px; }
.choice dl { margin: 0; } .choice dt { margin-top: 12px; color: #5b6677; font-size: 12px; font-weight: 650; letter-spacing: .07em; text-transform: uppercase; }
.choice dd { margin: 2px 0 0; font-size: 15.5px; line-height: 1.4; }
.choice details { margin-top: 12px; padding: 10px 14px; border: 1px dashed #6f9df2; border-radius: 12px; background: #eaf1fe; color: #1d3f8f; font-size: 15px; }
.choice summary { cursor: pointer; font-weight: 600; } .choice details p { margin: 8px 0 0; }
.try iframe { display: block; width: 100%; height: min(78vh, 760px); border: 1px solid #d5dbe3; border-radius: 14px; background: #fff; }
/* The video's words in the page's own type, for a screen on which the frame
   is too small to read them: the same captions and state words, following
   the video. */
.now { display: none; }
@media (max-width: 760px) {
  body { padding: 16px !important; } main { gap: 20px !important; }
  .now { display: block; margin-top: -8px; }
  .now p { margin: 0; } .now-where { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; font-size: 14px; color: #4a5565; }
  .now-where b { padding: 3px 11px; border-radius: 999px; background: var(--hue, #334155); color: #fff; font-size: 14px; }
  #now-caption { min-height: 4.2em; margin: 10px 0 !important; font-size: 18px; line-height: 1.4; color: #17202a; }
  #now-things { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; font-size: 15px; }
  #now-things li { display: grid; gap: 2px; padding: 8px 12px; border-radius: 10px; background: #fff; }
  #now-things span { color: #4a5565; font-size: 13px; } #now-things b { font-weight: 600; }
  #now-things b[data-kind=gone] { color: #a51d1d; } #now-things b[data-kind=ok] { color: #14622b; } #now-things b[data-kind=wait], #now-things b[data-kind=stop] { color: #8a4b05; } #now-things b[data-kind=ask] { color: #1d4ed8; } #now-things b[data-kind=moved] { color: #0c5f58; }
  .try iframe { height: 80vh; }
}
</style>
<script>
(() => {
  const SPANS = ${json(spans)}, BASE = ${json(opt.inline ? '' : base)}, W = ${json(words)};
  const $ = (id) => document.getElementById(id), fig = document.querySelector('.demo'), buttons = [...document.querySelectorAll('[data-try]')];
  let now = SPANS[0], said = '';
  const mark = () => buttons.forEach((b) => b.toggleAttribute('data-now', now && +b.dataset.try === now.direction));
  // The words under the video, as the scene has them at t.
  const words = (t) => {
    const inChoice = W.choice && t >= W.choice.at, beat = W.beats.findLast((b) => t >= b.at) || W.beats[0], cap = W.captions.find(([a, z]) => t >= a && t < z);
    const key = inChoice ? 'choice' : W.beats.indexOf(beat) + '|' + (cap ? cap[0] : '');
    if (key === said) return;
    said = key;
    const who = inChoice ? { name: W.choice.label, hue: '#334155' } : W.directions[beat.direction] || W.all;
    $('now-direction').textContent = who.name; $('now-direction').style.setProperty('--hue', who.hue);
    $('now-moment').textContent = inChoice ? '' : W.moments[beat.moment];
    $('now-caption').textContent = inChoice ? W.choice.question : cap ? cap[2] : '';
    $('now-things').replaceChildren(...(inChoice ? [] : beat.things).map(([name, word, kind]) => { const li = document.createElement('li'), s = document.createElement('span'), b = document.createElement('b'); s.textContent = name; b.textContent = word; b.dataset.kind = kind; li.append(s, b); return li; }));
  };
  // Through the closing choice the last situation shown stays the one on offer.
  fig.addEventListener('demo:time', (e) => { words(e.detail.t); const hit = SPANS.findLast((s) => e.detail.t >= s.start); if (hit && hit !== now) { now = hit; mark(); } });
  let frame = $('try-frame');
  const go = (to) => {
    if (BASE && frame) { frame.addEventListener('load', () => frame.focus(), { once: true }); frame.src = BASE + to.address; return; }
    const send = () => { frame.contentWindow.postMessage({ prototypeCalls: to.calls }, '*'); frame.focus(); };
    if (frame) return send();
    frame = document.createElement('iframe');
    frame.id = 'try-frame'; frame.title = W.title; frame.setAttribute('sandbox', 'allow-scripts');
    // The prototype needs a moment after load before it takes calls.
    frame.addEventListener('load', () => setTimeout(send, 300), { once: true });
    frame.srcdoc = JSON.parse($('try-source').textContent);
    $('try-frame-slot').replaceWith(frame);
  };
  for (const b of buttons) b.addEventListener('click', () => {
    if (fig.querySelector('.demo-box').dataset.state === 'playing') fig.querySelector('.demo-toggle').click();
    // That direction in the situation on screen, or where it was last shown.
    const d = +b.dataset.try;
    go(SPANS.find((s) => s.direction === d && now && s.moment === now.moment) || SPANS.findLast((s) => s.direction === d));
    (frame || $('try-frame-slot')).scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  mark(); words(0);
})();
</script>`;
html = html.replace('<main>', () => `<main><h1>${esc(info.title)}</h1>`).replace('</main>', () => `${tryIt}</main>`)
  .replace(/<html lang="[^"]*">/, () => `<html lang="${esc(info.lang || 'en')}">`).replace('<title>Demos</title>', () => `<title>${esc(info.title)}</title>`);
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'index.html'), html);
if (!remote && !opt.inline) copyFileSync(proto, join(outDir, 'prototype.html'));
console.log(`${join(outDir, 'index.html')}: ${(Buffer.byteLength(html) / 1e6).toFixed(1)} MB, ${opt.inline ? 'with the prototype inside it' : remote ? `framing ${base}` : 'with prototype.html beside it (deliver the directory whole)'}; poster from ${info.poster} s; check-live passed`);
