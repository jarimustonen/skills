#!/usr/bin/env node
// Tests a packed live scene (pack-live.mjs) the way a strict host page embeds
// it: as the srcdoc of an iframe sandboxed to allow-scripts (its own opaque
// origin), inside a page whose CSP allows no frame address and no fetch at
// all (default-src 'none'; frame-src 'none'). Some app hosts serve pages
// under exactly this policy, and srcdoc is not a fetch, so it is the embed
// that works there. The frame inherits the host's CSP, so a
// scene that loads anything from outside fails here as it would there.
//
// Checks, each printed as ok or FAIL:
//   the host cannot reach into the frame (no same origin)
//   it plays by itself; pause holds the frame; play continues from it
//   {scene: 'host'} takes the clock for good (play then does nothing)
//   under reduced motion it starts still on the poster frame, and play plays
//   nothing was refused by the CSP and the console is clean
// and for the chapter bar under the video (a scene with CHAPTERS):
//   the state carries chapters that run from 0 to the end without gaps or
//   overlaps, each named and at least 1.5 s long (shorter is hard to pick)
//   {scene: 'seek'} draws that moment paused, and play goes on from it
//   {scene: 'follow'} brings a state on every frame while playing, none
//   while paused
// A scene without CHAPTERS gets a note, not a failure: its bar is missing.
// and with --themes (the names the file was packed with, default first):
//   it starts in the default theme and says so
//   {scene: 'theme'} changes theme while it plays, without restarting,
//   and the picture changes (mean brightness of the frame, by screenshot)
//   while paused it redraws the same moment; an unknown name is ignored
//   ?theme=<name> in the address starts it in that theme
//
//   node check-live.mjs <live.html> [--poster <t>] [--themes light,dark]
// Exits 1 on a failed check.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { launch } from './_browser.mjs';

const { values, positionals } = parseArgs({ allowPositionals: true, options: { poster: { type: 'string' }, themes: { type: 'string' } } });
const [file] = positionals;
if (!file) { console.error('usage: node check-live.mjs <live.html> [--poster <t>] [--themes light,dark]'); process.exit(2); }
const themes = (values.themes || '').split(',').map((x) => x.trim()).filter(Boolean);
const scene = readFileSync(file, 'utf8');
const CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; media-src data:; frame-src 'none'";
const HOST = `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="${CSP}"></head>
<body style="margin:0"><iframe id="f" sandbox="allow-scripts" style="width:960px;height:540px;border:0"></iframe>
<script>
window.log = []; window.refused = [];
addEventListener('securitypolicyviolation', (e) => refused.push(e.effectiveDirective + ' ' + e.blockedURI));
addEventListener('message', (e) => { if (e.source === document.getElementById('f').contentWindow && e.data && e.data.scene === 'state') log.push(e.data); });
window.send = (m, extra) => document.getElementById('f').contentWindow.postMessage(Object.assign({scene: m }, extra), '*');
// The last state the scene sends after this call.
window.ask = (m, extra) => new Promise((ok, no) => { const n = log.length; send(m, extra); const t0 = Date.now(); (function wait() { if (log.length > n) ok(log[log.length - 1]); else if (Date.now() - t0 > 5000) no(new Error('no answer to ' + m)); else setTimeout(wait, 20); })(); });
// Mean brightness (0-255) of a PNG given as base64, drawn on a canvas.
window.brightness = (b64) => new Promise((ok) => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = 96; c.height = 54; const g = c.getContext('2d'); g.drawImage(i, 0, 0, 96, 54); const d = g.getImageData(0, 0, 96, 54).data; let s = 0; for (let k = 0; k < d.length; k += 4) s += 0.2126 * d[k] + 0.7152 * d[k + 1] + 0.0722 * d[k + 2]; ok(Math.round(s / (d.length / 4))); }; i.src = 'data:image/png;base64,' + b64; });
</script></body></html>`;

// The host is a file, not page.setContent(): Chrome aborts on a sandboxed
// srcdoc frame inside about:blank.
const dir = mkdtempSync(join(tmpdir(), 'check-live-'));
const hostFile = join(dir, 'host.html');
writeFileSync(hostFile, HOST);
const b = await launch();
let failed = 0;
const check = (ok, what, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'}  ${what}${detail ? `  (${detail})` : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function host(reducedMotion) {
  const ctx = await b.newContext({ reducedMotion, viewport: { width: 1000, height: 600 } });
  const p = await ctx.newPage();
  const console_ = [];
  p.on('console', (m) => { if (m.type() === 'error') console_.push(m.text()); });
  p.on('pageerror', (e) => console_.push(String(e)));
  await p.goto(pathToFileURL(hostFile).href);
  // A message sent before the srcdoc document has loaded goes to the frame's
  // initial blank document and is lost, so the host waits for load (as the
  // page's own demo frame does).
  await p.evaluate((html) => new Promise((ok) => { const f = document.getElementById('f'); f.addEventListener('load', ok, { once: true }); f.srcdoc = html; }), scene);
  // Wait for the scene to answer at all (it queues messages until ready).
  await p.evaluate(() => ask('state'));
  return { p, ctx, console_ };
}

{
  const { p, ctx, console_ } = await host('no-preference');
  check(await p.evaluate(() => { try { return !document.getElementById('f').contentWindow.document; } catch { return true; } }), 'the host cannot reach into the frame');
  const a = await p.evaluate(() => ask('state'));
  await sleep(700);
  const z = await p.evaluate(() => ask('state'));
  check(a.playing && z.playing && z.t !== a.t, 'it plays by itself', `t ${a.t} → ${z.t} of ${z.duration}`);
  const paused = await p.evaluate(() => ask('pause'));
  await sleep(700);
  const still = await p.evaluate(() => ask('state'));
  check(!paused.playing && still.t === paused.t, 'pause holds the frame', `t ${paused.t} → ${still.t}`);
  const resumed = await p.evaluate(() => ask('play'));
  check(resumed.playing && Math.abs(resumed.t - paused.t) < 0.25, 'play continues from the paused frame', `t ${resumed.t}`);
  // Every part of the video is drawn once, so that a file first asked for in
  // the middle of it is asked for here.
  for (let t = 0; t < paused.duration; t += 0.5) await p.evaluate((at) => ask('seek', { t: at }), t);
  await p.evaluate(() => send('host'));
  const hosted = await p.evaluate(() => ask('play'));
  check(!hosted.playing, "{scene: 'host'} takes the clock; play does nothing after it");
  // A refusal inside the frame reaches the console, not the host's listener.
  const problems = [...(await p.evaluate(() => refused)), ...console_];
  check(!problems.length, 'nothing refused by the CSP, and the console is clean', problems.slice(0, 3).join('; '));
  await ctx.close();
}
{
  const { p, ctx } = await host('no-preference');
  const st = await p.evaluate(() => ask('pause'));
  const ch = st.chapters;
  if (!Array.isArray(ch) || !ch.length) console.log('note  no chapters: the scene has no CHAPTERS, so the page shows no chapter bar');
  else {
    const gaps = ch.map((c, i) => (i ? Math.abs(c.start - ch[i - 1].end) : Math.abs(c.start))).concat(Math.abs(ch.at(-1).end - st.duration));
    check(gaps.every((g) => g < 0.01), 'chapters run from 0 to the end without gaps', ch.map((c) => `${c.label} ${c.start}–${c.end}`).join(', '));
    const bad = ch.filter((c) => !String(c.label || '').trim() || c.end - c.start < 1.5);
    check(!bad.length, 'every chapter is named and at least 1.5 s long', bad.map((c) => `${c.label || '(no name)'} ${(c.end - c.start).toFixed(2)} s`).join(', '));
    const at = ch[Math.min(2, ch.length - 1)].start + 0.5;
    const sk = await p.evaluate((t) => ask('seek', { t }), at);
    check(!sk.playing && Math.abs(sk.t - at) < 1e-3, "{scene: 'seek'} draws that moment and stays paused", `t ${sk.t}`);
    const go = await p.evaluate(() => ask('play'));
    check(go.playing && go.t >= at - 1e-3 && go.t - at < 0.25, 'play goes on from the sought moment', `t ${go.t}`);
    const n = await p.evaluate(() => new Promise((ok) => { const a = log.length; send('follow'); setTimeout(() => ok(log.length - a), 500); }));
    await p.evaluate(() => ask('pause'));
    const m = await p.evaluate(() => new Promise((ok) => { const a = log.length; setTimeout(() => ok(log.length - a), 400); }));
    check(n >= 10 && m === 0, "{scene: 'follow'} reports every frame while playing, nothing while paused", `${n} states in 0.5 s playing, ${m} paused`);
  }
  await ctx.close();
}
{
  const { p, ctx } = await host('reduce');
  const a = await p.evaluate(() => ask('state'));
  await sleep(500);
  const z = await p.evaluate(() => ask('state'));
  const posterOk = values.poster == null || Math.abs(a.t - Number(values.poster)) < 1e-3;
  check(!a.playing && z.t === a.t && posterOk, 'reduced motion starts still on the poster frame', `t ${a.t}`);
  const go = await p.evaluate(() => ask('play'));
  await sleep(500);
  const later = await p.evaluate(() => ask('state'));
  check(go.playing && later.t > go.t, 'under reduced motion, play plays', `t ${go.t} → ${later.t}`);
  await ctx.close();
}
if (themes.length > 1) {
  const [first, other] = themes;
  const { p, ctx, console_ } = await host('no-preference');
  const shot = async () => p.evaluate((b64) => brightness(b64), (await p.locator('#f').screenshot()).toString('base64'));
  const a = await p.evaluate(() => ask('state'));
  check(a.theme === first && JSON.stringify(a.themes) === JSON.stringify(themes), 'it starts in its default theme and says so', `theme ${a.theme}, themes ${JSON.stringify(a.themes)}`);
  await sleep(300);
  const lumA = await shot();
  const before = await p.evaluate(() => ask('state'));
  const sw = await p.evaluate((n) => ask('theme', { theme: n }), other);
  await sleep(400);
  const after = await p.evaluate(() => ask('state'));
  const lumB = await shot();
  check(sw.theme === other && sw.playing && after.playing && sw.t >= before.t && sw.t - before.t < 0.5 && after.t > sw.t,
    `{scene: 'theme', theme:'${other}'} switches while it plays, without restarting`, `t ${before.t} → ${sw.t} → ${after.t}`);
  check(Math.abs(lumA - lumB) >= 12, 'the picture changes with the theme', `mean brightness ${lumA} → ${lumB}`);
  const paused = await p.evaluate(() => ask('pause'));
  const back = await p.evaluate((n) => ask('theme', { theme: n }), first);
  await sleep(200);
  const lumC = await shot();
  check(back.theme === first && !back.playing && back.t === paused.t && Math.abs(lumC - lumA) < Math.abs(lumC - lumB),
    'paused, it redraws the same moment in the theme', `t ${paused.t} → ${back.t}, brightness ${lumC}`);
  const bad = await p.evaluate(() => ask('theme', { theme: 'no-such-theme' }));
  check(bad.theme === first, 'an unknown theme is ignored', `theme ${bad.theme}`);
  check(!console_.length, 'the console stays clean through theme changes', console_.slice(0, 3).join('; '));
  await ctx.close();
  // ?theme= in the address: the file opened directly, as a framed src would load it.
  const ctx2 = await b.newContext({ viewport: { width: 960, height: 540 } });
  const q = await ctx2.newPage();
  await q.goto(`${pathToFileURL(file).href}?theme=${encodeURIComponent(other)}`);
  const st = await q.evaluate(() => new Promise((ok) => { addEventListener('message', (e) => { if (e.data && e.data.scene === 'state' && 'duration' in e.data) ok({ ...e.data, attr: document.documentElement.getAttribute('data-theme') }); }); postMessage({scene: 'state' }, '*'); }));
  check(st.theme === other, `?theme=${other} in the address starts it in that theme`, `theme ${st.theme}, data-theme ${st.attr}`);
  await ctx2.close();
}
await b.close();
rmSync(dir, { recursive: true, force: true });
console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
process.exit(failed ? 1 : 0);
