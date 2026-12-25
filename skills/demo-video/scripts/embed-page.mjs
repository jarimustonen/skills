#!/usr/bin/env node
// One self-contained HTML page with live demos in the demo frame
// (../templates/embed/): poster, glass play button with the length, then the
// sandboxed scene with pause/play and full screen. Everything is inline (CSS,
// script, poster as a data URI, the scene as srcdoc), so the page opens from
// disk and works where the CSP refuses framed addresses, such as an app's
// embedded view or a review page shared as one file.
//
//   node embed-page.mjs [--view] <out.html> <live.html>:<poster.webp|jpg>[:<caption>] ...
//
// --view makes the page the video and nothing else, for a place that shows one
// file as its whole content (an app's view, a shared link): one demo as wide
// as the page, the chapter bar under it, and under 760 px the captions in the
// page's own type, since a frame that narrow cannot be read. Names the scene
// marks in its picture (window.HOTSPOTS) can be pressed to go to their
// moment, and on a narrow screen are a line of words under the picture. Such a page
// follows its reader's theme: theme=dark or theme=light in its address (as
// ...#app-theme=dark), else the system's, is set as <html data-theme> and
// passed to the scene. A scene packed with --themes then takes a poster for
// each, in the same order, separated by commas.
//
// Each live.html is a pack-live.mjs file; its length is read from the scene
// itself in Chrome (window.DURATION), since a scene often derives it. The play triangle is centred on its centroid,
// which is what reads as centred.
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, openScene } from './_browser.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const view = process.argv.includes('--view');
const [out, ...specs] = process.argv.slice(2).filter((a) => a !== '--view');
if (!out || !specs.length) { console.error('usage: node embed-page.mjs [--view] <out.html> <live.html>:<poster>[,<poster for the next theme>][:<caption>] ...'); process.exit(2); }
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// The play triangle: equilateral with rounded corners (a stroke in the fill's
// colour), 40 % of the box tall with the stroke, its centroid on the box's
// centre, so it looks centred in the circle.
function tri(size) {
  const stroke = size * 0.06, a = size * 0.4 - stroke, w = (a * Math.sqrt(3)) / 2, c = size / 2, x0 = c - w / 3;
  const f = (n) => +n.toFixed(3);
  return `<path d="M${f(x0)} ${f(c - a / 2)}L${f(x0 + w)} ${f(c)}L${f(x0)} ${f(c + a / 2)}Z" fill="currentColor" stroke="currentColor" stroke-width="${f(stroke)}" stroke-linejoin="round"/>`;
}
const ICON = {
  big: `<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">${tri(100)}</svg>`,
  play: `<svg class="demo-i-play" viewBox="0 0 40 40" aria-hidden="true" focusable="false">${tri(40)}</svg>`,
  pause: '<svg class="demo-i-pause" viewBox="0 0 40 40" aria-hidden="true" focusable="false"><rect x="13.5" y="12" width="4.5" height="16" rx="1.5" fill="currentColor"/><rect x="22" y="12" width="4.5" height="16" rx="1.5" fill="currentColor"/></svg>',
  fs: '<svg class="demo-i-fs" viewBox="0 0 40 40" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 17v-4h4M27 17v-4h-4M13 23v4h4M27 23v4h-4"/></svg>',
  fsExit: '<svg class="demo-i-fs-exit" viewBox="0 0 40 40" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 13v4h-4M23 13v4h4M17 27v-4h-4M23 27v-4h4"/></svg>',
};
const clock = (s) => { const n = Math.max(0, Math.round(s)); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; };
const MIME = { '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png' };

const browser = await launch();
const demos = [];
let lang = '';
for (const [i, spec] of specs.entries()) demos.push(await (async () => {
  const [live, poster, ...cap] = spec.split(':');
  const scene = readFileSync(live, 'utf8');
  const p = await openScene(browser, live);
  const dur = await p.evaluate(() => window.DURATION);
  // The frame's own words (button names for a screen reader) are English
  // unless the scene gives them: window.FRAME_WORDS = { lang, play, pause,
  // full, exitFull, position, title }.
  const words = { play: 'Play the demo', pause: 'Pause the demo', full: 'Full screen', exitFull: 'Exit full screen', position: 'Demo position', ...(await p.evaluate(() => window.FRAME_WORDS ?? {})) };
  lang ||= words.lang;
  // The scene's chapters, written into the markup so the bar is the video's
  // contents before anyone presses play.
  const chapters = await p.evaluate(() => (typeof CHAPTERS !== 'undefined' && Array.isArray(CHAPTERS)
    ? CHAPTERS.filter((c) => c.start < window.DURATION).map((c) => ({ label: c.label, start: c.start, end: Math.min(c.end, window.DURATION) })) : null));
  const themes = await p.evaluate(() => (Array.isArray(window.THEMES) ? window.THEMES : []));
  // Places in the picture that lead to a time, if the scene names any:
  // window.HOTSPOTS = [{ label, t, x, y, w, h }] in the stage's pixels.
  const spots = await p.evaluate(() => window.HOTSPOTS ?? []);
  const captions = await p.evaluate(() => (window.CAPTIONS ?? []).map(([a, z, h]) => { const d = document.createElement('div'); d.innerHTML = h; return [a, z, d.textContent]; }));
  await p.close();
  const posters = poster.split(',').map((file, k) => ({ theme: themes[k], src: `data:${MIME[extname(file).toLowerCase()]};base64,${readFileSync(file).toString('base64')}` }));
  const id = `demo-scene-${i + 1}`, alt = cap.join(':') || words.title || `Demo: ${basename(live, '.html')}`;
  return {
    themes, captions, words, spots,
    data: `<script type="application/json" id="${id}">${JSON.stringify(scene).replace(/</g, '\\u003c')}</script>`,
    html: `<figure class="demo" data-demo-srcdoc="${id}" data-dur="${dur}" data-words="${esc(JSON.stringify(words))}"${chapters ? ` data-chapters="${esc(JSON.stringify(chapters))}"` : ''}>
  <div class="demo-box" data-state="idle">${posters.map((x) => `<img class="demo-poster"${posters.length > 1 ? ` data-for="${esc(x.theme)}"` : ''} src="${x.src}" width="1920" height="1080" decoding="async" alt="${esc(alt)}">`).join('')}<div class="demo-hit" aria-hidden="true"></div><button type="button" class="demo-big" hidden aria-label="${esc(words.play)}, ${clock(dur)}"><span class="demo-big-i">${ICON.big}</span><span class="demo-len" aria-hidden="true">${clock(dur)}</span></button><div class="demo-corner"><button type="button" class="demo-btn demo-toggle" aria-label="${esc(words.play)}">${ICON.play}${ICON.pause}</button><button type="button" class="demo-btn demo-fs" aria-label="${esc(words.full)}">${ICON.fs}${ICON.fsExit}</button></div></div>
  ${chapters ? '<div class="demo-chapters" hidden><div class="demo-track" role="slider" tabindex="0" aria-valuemin="0"><div class="demo-tip"></div></div><div class="demo-meta"><span class="demo-now"></span><span class="demo-dur"></span></div></div>' : ''}
  ${cap.length ? `<figcaption>${esc(cap.join(':'))}</figcaption>` : ''}
</figure>`,
  };
})());
await browser.close();
const css = readFileSync(join(here, '../templates/embed/demo-frame.css'), 'utf8');
const js = readFileSync(join(here, '../templates/embed/demo-frame.js'), 'utf8').replace(/<\/script/gi, '<\\/script');
const title = demos[0].words?.title || 'Demos';
// The page as the video alone. Its few colours follow the theme; the play
// button keeps its light glass in both.
const THEMED = [...new Set(demos.flatMap((d) => d.themes))];
const viewCss = `html { height: 100%; } body { margin: 0; min-height: 100%; background: var(--page); color: var(--demo-ink); font: 16px/1.5 system-ui, sans-serif; }
:root { --page: #f3f4f2; --demo-ink: #1b1f1d; --demo-ink-2: #5f6763; --demo-line: #d4d8d5; --demo-accent: #1b1f1d; }
html[data-theme=dark] { --page: #131615; --demo-ink: #eceeec; --demo-ink-2: #9aa29e; --demo-line: #323836; --demo-accent: #eceeec; }
main { width: min(100%, calc((100vh - 70px) * 16 / 9)); margin: 0 auto; }
.demo-box { border: 0; border-radius: 0; box-shadow: none; } .demo-big, .demo-btn, .demo-len { color: #17201a; }
.demo-chapters { padding: 0 12px 8px; }
html:not([data-theme]) .demo-poster[data-for] ~ .demo-poster[data-for] { display: none; }
${THEMED.map((n) => `html[data-theme="${n}"] .demo-poster[data-for]:not([data-for="${n}"]) { display: none; }`).join('\n')}
/* Names in the picture that can be pressed lie over it as clear buttons;
   on a narrow screen the same names are a line in the page's own type. */
.demo-spot { position: absolute; z-index: 2; padding: 0; border: 0; background: none; cursor: pointer; }
.demo-spot:focus-visible { outline: 2px solid var(--demo-ink); outline-offset: -2px; }
#spots, #said { display: none; margin: 0; }
#spots button { padding: 6px 2px; margin-right: 14px; border: 0; background: none; color: var(--demo-ink-2); font: inherit; font-size: 15px; cursor: pointer; }
#spots button[aria-current] { color: var(--demo-ink); font-size: 17px; font-weight: 700; }
@media (max-width: 760px) { main { width: 100%; } #spots { display: block; padding: 2px 12px 0; } #said { display: block; min-height: 4.3em; padding: 8px 14px 16px; font-size: 18px; line-height: 1.4; } }`;
const viewJs = `(() => {
  // The reader's theme: named in the address by the host, else the system's.
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const set = () => { document.documentElement.dataset.theme = (/theme=(dark|light)/.exec(location.hash + location.search) || [])[1] || (dark.matches ? 'dark' : 'light'); };
  set(); dark.addEventListener('change', set); addEventListener('hashchange', set);
  const CAPTIONS = ${JSON.stringify(demos[0].captions).replace(/</g, '\\u003c')}, said = document.getElementById('said');
  const say = (t) => { const c = CAPTIONS.find(([a, z]) => t >= a && t < z); const text = c ? c[2] : ''; if (said.textContent !== text) said.textContent = text; };
  const fig = document.querySelector('.demo'), SPOTS = ${JSON.stringify(demos[0].spots).replace(/</g, '\\u003c')}, line = document.getElementById('spots');
  const go = (t) => fig.dispatchEvent(new CustomEvent('demo:goto', { detail: { t } }));
  const names = SPOTS.map((s) => {
    const over = document.createElement('button'), word = document.createElement('button');
    over.type = word.type = 'button'; over.className = 'demo-spot'; over.setAttribute('aria-label', s.label); word.textContent = s.label;
    Object.assign(over.style, { left: s.x / 19.2 + '%', top: s.y / 10.8 + '%', width: s.w / 19.2 + '%', height: s.h / 10.8 + '%' });
    over.onclick = word.onclick = () => go(s.t);
    fig.querySelector('.demo-box').append(over); line.append(word);
    return word;
  });
  const mark = (t) => { const on = SPOTS.findLastIndex((s) => t >= s.t); names.forEach((w, i) => (i === on ? w.setAttribute('aria-current', 'true') : w.removeAttribute('aria-current'))); };
  fig.addEventListener('demo:time', (e) => { say(e.detail.t); mark(e.detail.t); });
  say(0); mark(0);
  // As one leaf of a larger page: the page that frames this one pauses it
  // with {view: 'pause'}, and is told the keys that are its own to act on.
  addEventListener('message', (e) => { if (e.source === parent && e.data && e.data.view === 'pause') fig.dispatchEvent(new CustomEvent('demo:pause')); });
  if (parent !== window) addEventListener('keydown', (e) => { if (!e.metaKey && !e.ctrlKey && !e.altKey && /^[0-9vV]$/.test(e.key)) parent.postMessage({ chip: 'key', key: e.key }, '*'); });
})();`;
const page = view
  ? `<!doctype html><html lang="${esc(lang || 'en')}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<style>${css}
${viewCss}</style></head><body><main>
${demos[0].html}
<p id="spots"></p>
<p id="said" aria-live="off"></p>
</main>
${demos[0].data}
<script>${viewJs}</script>
<script>${js}</script></body></html>`
  : `<!doctype html><html lang="${esc(lang || 'en')}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Demos</title>
<style>body { margin: 0; padding: 40px; font: 16px/1.5 system-ui, sans-serif; background: #f6f8f4; } main { display: grid; gap: 48px; max-width: 960px; margin: 0 auto; }
${css}</style></head><body><main>
${demos.map((d) => d.html).join('\n')}
</main>
${demos.map((d) => d.data).join('\n')}
<script>${js}</script></body></html>`;
writeFileSync(out, page);
console.log(`${out}: ${demos.length} demo(s), ${(Buffer.byteLength(page) / 1e6).toFixed(1)} MB`);
