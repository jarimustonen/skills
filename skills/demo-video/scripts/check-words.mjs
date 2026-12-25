#!/usr/bin/env node
// Reads every word the frame shows, every half second, and lists the ones the
// video must not show: people's names and he/she pronouns by default. Captions
// speak to the viewer ("you can …"), and a name or a third person in the frame
// turns the viewer into a spectator of someone else's day.
//
//   node check-words.mjs [--words Alice,Bob,…] <scene.html>...
//
// --words adds the story's own names (the example company's people). Exits 1
// when a listed word shows, with the first time it shows.
import { launch, openScene } from './_browser.mjs';
import { parseArgs } from 'node:util';

const { values, positionals } = parseArgs({ allowPositionals: true, options: { words: { type: 'string', default: '' }, step: { type: 'string', default: '0.5' } } });
if (!positionals.length) { console.error('usage: node check-words.mjs [--words A,B] [--step 0.5] <scene.html>...'); process.exit(2); }
const words = ['he', 'she', 'him', 'her', 'his', 'hers', ...values.words.split(',').map((w) => w.trim()).filter(Boolean)];
const b = await launch();
let bad = 0;
for (const f of positionals) {
  const p = await openScene(b, f);
  const hits = await p.evaluate(({ words, step }) => {
    const re = new RegExp(`\\b(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`, 'gi');
    const first = {};
    for (let t = 0; t < window.DURATION; t += step) {
      window.seek(t);
      const txt = document.getElementById('stage').innerText;
      for (const m of txt.matchAll(re)) first[m[0]] ??= +t.toFixed(2);
    }
    return first;
  }, { words, step: Number(values.step) });
  const list = Object.entries(hits);
  if (list.length) bad++;
  console.log(`${f}: ${list.length ? list.map(([w, t]) => `${w} @ ${t} s`).join(', ') : 'none'}`);
  await p.close();
}
await b.close();
process.exit(bad ? 1 : 0);
