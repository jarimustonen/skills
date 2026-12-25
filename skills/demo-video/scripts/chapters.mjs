#!/usr/bin/env node
// The live file's length and chapters as JSON, for a site that draws the demo
// frame's markup in its own build (data-chapters and the length on the play
// button) instead of using embed-page.mjs:
//
//   node chapters.mjs <live.html> > <site>/…/demo-<name>.json
//
// Read from the packed file in Chrome (DURATION and CHAPTERS as the page copy
// computes them, with LIVE_PAGE set), so run it again whenever the scene's
// times change. Prints {"duration": s, "chapters": [{label, start, end}]}.
import { launch, openScene } from './_browser.mjs';
const [file] = process.argv.slice(2);
if (!file) { console.error('usage: node chapters.mjs <live.html>'); process.exit(2); }
const b = await launch();
const p = await openScene(b, file);
const r = await p.evaluate(() => ({
  duration: +window.DURATION.toFixed(2),
  chapters: typeof CHAPTERS !== 'undefined' && Array.isArray(CHAPTERS)
    ? CHAPTERS.filter((c) => c.start < window.DURATION).map((c) => ({ label: c.label, start: +c.start.toFixed(2), end: +Math.min(c.end, window.DURATION).toFixed(2) }))
    : [],
}));
await b.close();
if (!r.chapters.length) console.error('chapters.mjs: the scene has no CHAPTERS; the page will show no chapter bar');
console.log(JSON.stringify(r, null, 1));
