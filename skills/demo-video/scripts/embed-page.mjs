#!/usr/bin/env node
// One self-contained HTML page with live demos in the demo frame
// (../templates/embed/): poster, glass play button with the length, then the
// sandboxed scene with pause/play and full screen. Everything is inline (CSS,
// script, poster as a data URI, the scene as srcdoc), so the page opens from
// disk and works where the CSP refuses framed addresses, such as an app's
// embedded view or a review page shared as one file.
//
//   node embed-page.mjs <out.html> <live.html>:<poster.webp|jpg>[:<caption>] ...
//
// Each live.html is a pack-live.mjs file; its length is read from the scene
// itself in Chrome (window.DURATION), since a scene often derives it. The play triangle is centred on its centroid,
// which is what reads as centred.
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, openScene } from './_browser.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const [out, ...specs] = process.argv.slice(2);
if (!out || !specs.length) { console.error('usage: node embed-page.mjs <out.html> <live.html>:<poster>[:<caption>] ...'); process.exit(2); }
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
  await p.close();
  const src = `data:${MIME[extname(poster).toLowerCase()]};base64,${readFileSync(poster).toString('base64')}`;
  const id = `demo-scene-${i + 1}`, alt = cap.join(':') || words.title || `Demo: ${basename(live, '.html')}`;
  return {
    data: `<script type="application/json" id="${id}">${JSON.stringify(scene).replace(/</g, '\\u003c')}</script>`,
    html: `<figure class="demo" data-demo-srcdoc="${id}" data-dur="${dur}" data-words="${esc(JSON.stringify(words))}"${chapters ? ` data-chapters="${esc(JSON.stringify(chapters))}"` : ''}>
  <div class="demo-box" data-state="idle"><img class="demo-poster" src="${src}" width="1920" height="1080" decoding="async" alt="${esc(alt)}"><div class="demo-hit" aria-hidden="true"></div><button type="button" class="demo-big" hidden aria-label="${esc(words.play)}, ${clock(dur)}"><span class="demo-big-i">${ICON.big}</span><span class="demo-len" aria-hidden="true">${clock(dur)}</span></button><div class="demo-corner"><button type="button" class="demo-btn demo-toggle" aria-label="${esc(words.play)}">${ICON.play}${ICON.pause}</button><button type="button" class="demo-btn demo-fs" aria-label="${esc(words.full)}">${ICON.fs}${ICON.fsExit}</button></div></div>
  ${chapters ? '<div class="demo-chapters" hidden><div class="demo-track" role="slider" tabindex="0" aria-valuemin="0"><div class="demo-tip"></div></div><div class="demo-meta"><span class="demo-now"></span><span class="demo-dur"></span></div></div>' : ''}
  ${cap.length ? `<figcaption>${esc(cap.join(':'))}</figcaption>` : ''}
</figure>`,
  };
})());
await browser.close();
const css = readFileSync(join(here, '../templates/embed/demo-frame.css'), 'utf8');
const js = readFileSync(join(here, '../templates/embed/demo-frame.js'), 'utf8').replace(/<\/script/gi, '<\\/script');
const page = `<!doctype html><html lang="${esc(lang || 'en')}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Demos</title>
<style>body { margin: 0; padding: 40px; font: 16px/1.5 system-ui, sans-serif; background: #f6f8f4; } main { display: grid; gap: 48px; max-width: 960px; margin: 0 auto; }
${css}</style></head><body><main>
${demos.map((d) => d.html).join('\n')}
</main>
${demos.map((d) => d.data).join('\n')}
<script>${js}</script></body></html>`;
writeFileSync(out, page);
console.log(`${out}: ${demos.length} demo(s), ${(Buffer.byteLength(page) / 1e6).toFixed(1)} MB`);
