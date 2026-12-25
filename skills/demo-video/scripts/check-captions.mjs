#!/usr/bin/env node
// Holds every caption to its reading time: visible for at least
// 1.5 s + 1 s per 15 characters, and never under 3 s. The fades (CAPTION_FADE,
// 0.2 s each way by default) do not count as visible. A viewer reads the
// caption and also watches what it explains, so a caption timed to the action
// alone is gone before it is read.
//
// Loads each scene in Chrome, reads window.CAPTIONS ([[start, end, html]]) and
// window.CAPTION_FADE, prints a Markdown table and exits 1 if a caption is
// short, 2 if a scene has no captions to read.
//   node check-captions.mjs <scene.html>...
import { launch, openScene } from './_browser.mjs';

const files = process.argv.slice(2);
if (!files.length) { console.error('usage: node check-captions.mjs <scene.html>...'); process.exit(2); }
const need = (chars) => Math.max(3, 1.5 + chars / 15);
const b = await launch();
let bad = 0, missing = 0;
for (const f of files) {
  const p = await openScene(b, f);
  // A top-level `const CAPTIONS` is reachable by name even when the scene did
  // not copy it to window.
  const { caps, fade } = await p.evaluate(() => ({
    caps: window.CAPTIONS ?? (typeof CAPTIONS !== 'undefined' ? CAPTIONS : null), // eslint-disable-line no-undef
    fade: window.CAPTION_FADE ?? .2,
  }));
  if (!Array.isArray(caps)) { console.error(`${f}: no CAPTIONS`); missing++; await p.close(); continue; }
  console.log(`\n${f}\n| # | start–end (s) | visible (s) | chars | needs (s) | ok | text |\n| - | - | - | - | - | - | - |`);
  caps.forEach(([a, z, h], i) => {
    const text = h.replace(/<[^>]+>/g, '').replace(/&[a-z]+;/g, 'x');
    const vis = z - a - 2 * fade, n = need(text.length), ok = vis + 1e-6 >= n;
    if (!ok) bad++;
    console.log(`| ${i + 1} | ${a.toFixed(1)}–${z.toFixed(1)} | ${vis.toFixed(2)} | ${text.length} | ${n.toFixed(2)} | ${ok ? 'yes' : 'NO'} | ${text} |`);
  });
  // Two captions on screen at once means one of them is cut short.
  caps.slice(1).forEach(([a], i) => { if (a < caps[i][1]) { bad++; console.log(`caption ${i + 2} starts before caption ${i + 1} ends`); } });
  await p.close();
}
await b.close();
process.exit(missing ? 2 : bad ? 1 : 0);
