#!/usr/bin/env node
// Renders a scene: an HTML page that draws any moment of a video when asked.
//
//   window.DURATION   length in seconds
//   window.seek(t)    draws moment t, from t alone (the same picture whatever
//                     was drawn before), before it returns
//   window.ready      optional promise: resolved once seek may be called
//   window.FPS        optional frame rate of the video, 60 when unset
//   #stage            the 1920 x 1080 picture
//
//   node render.mjs stills <scene.html> <t>... [--every <s>] [--scale 1] [--out <dir>]
//       still-<t>.png for each time; --every adds one every <s> seconds
//   node render.mjs sheet <scene.html> [<t>...] [--every 5] [--cols 4] [--scale 0.25] [--out <file.png>]
//       one image of small stills in time order, to look over a whole video
//   node render.mjs video <scene.html> [<out.mp4>] [--fps <n>] [--scale 1] [--jobs <n>] [--from <s>] [--to <s>]
//       every frame, encoded by ffmpeg as H.264 that browsers and phones play
//   (stills, sheet and video take --theme <name> for a scene that has themes)
//   node render.mjs player <scene.html> [<out.html>]
//       one file for a reviewer: the scene with a timeline, chapters, frame
//       steps and the timecode to quote in feedback
//
// Stills and video are screenshots of the page after seek(t), so a frame is
// what the browser lays out, not a recording of it playing: no dropped frames
// and the same file every time. video needs ffmpeg on PATH (or FFMPEG).
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { launch, openScene } from './_browser.mjs';
import { pack } from './pack-live.mjs';

const { values: o, positionals: [cmd, scene, ...rest] } = parseArgs({ allowPositionals: true, options: {
  out: { type: 'string' }, every: { type: 'string' }, cols: { type: 'string', default: '4' }, fps: { type: 'string' },
  scale: { type: 'string' }, theme: { type: 'string' }, jobs: { type: 'string' }, from: { type: 'string' }, to: { type: 'string' },
} });
if (!['stills', 'sheet', 'video', 'player'].includes(cmd) || !scene) {
  console.error('usage: node render.mjs stills|sheet|video|player <scene.html> ...   (the header of this file has the options)');
  process.exit(2);
}
const FFMPEG = process.env.FFMPEG || 'ffmpeg';
const name = basename(scene).replace(/\.html?$/, '');
// A scene with themes (window.setTheme) is drawn in the one --theme names.
const open = async (opts) => { const page = await openScene(browser, scene, opts); if (o.theme) await page.evaluate((n) => window.setTheme?.(n), o.theme); return page; };
const draw = (page, t) => page.evaluate((at) => { window.seek(at); return new Promise((done) => requestAnimationFrame(() => done())); }, t);
const stamp = (t) => t.toFixed(2).padStart(6, '0');

async function times(page) {
  const dur = await page.evaluate(() => window.DURATION);
  const list = rest.map(Number);
  if (list.some(Number.isNaN)) throw new Error('times are seconds, such as 3 or 12.5');
  if (o.every) for (let t = 0; t < dur; t += Number(o.every)) list.push(+t.toFixed(3));
  if (!list.length) throw new Error('give times, or --every <seconds>');
  return [...new Set(list)].sort((a, b) => a - b).map((t) => Math.min(t, dur - 1e-3));
}

if (cmd === 'player') {
  const out = rest[0] || join(dirname(resolve(scene)), `${name}-player.html`);
  writeFileSync(out, player(pack(scene), name));
  console.log(out);
  process.exit(0);
}

const browser = await launch();
try {
  if (cmd === 'stills') {
    const page = await open({ scale: Number(o.scale || 1) });
    const dir = o.out || join(dirname(resolve(scene)), 'out');
    mkdirSync(dir, { recursive: true });
    for (const t of await times(page)) {
      await draw(page, t);
      const file = join(dir, `still-${stamp(t)}.png`);
      await page.screenshot({ path: file });
      console.log(file);
    }
  }

  if (cmd === 'sheet') {
    o.every ||= rest.length ? '' : '5';
    const page = await open({ scale: Number(o.scale || 0.25) });
    const list = await times(page), cols = Number(o.cols);
    const dir = mkdtempSync(join(tmpdir(), 'sheet-'));
    for (const [i, t] of list.entries()) { await draw(page, t); await page.screenshot({ path: join(dir, `${String(i).padStart(4, '0')}.png`) }); }
    const out = o.out || join(dirname(resolve(scene)), 'out', `${name}-sheet.png`);
    mkdirSync(dirname(out), { recursive: true });
    const r = spawnSync(FFMPEG, ['-loglevel', 'error', '-y', '-framerate', '1', '-i', join(dir, '%04d.png'), '-vf', `tile=${cols}x${Math.ceil(list.length / cols)}:padding=6:margin=6:color=white`, '-frames:v', '1', out], { stdio: 'inherit' });
    rmSync(dir, { recursive: true, force: true });
    if (r.status !== 0) throw new Error('ffmpeg could not tile the stills');
    console.log(`${out}: ${list.length} stills, row by row, at ${list.map((t) => `${t}`).join(' ')} s`);
  }

  if (cmd === 'video') {
    const first = await open({ scale: Number(o.scale || 1) });
    const info = await first.evaluate(() => ({ dur: window.DURATION, fps: window.FPS }));
    const fps = Number(o.fps || info.fps || 60), from = Number(o.from || 0), to = Math.min(Number(o.to || info.dur), info.dur);
    const frames = Math.round((to - from) * fps);
    const out = rest[0] || join(dirname(resolve(scene)), 'out', `${name}.mp4`);
    mkdirSync(dirname(resolve(out)), { recursive: true });
    // Several pages draw frames at once; ffmpeg gets them in order.
    const jobs = Math.max(1, Math.min(Number(o.jobs || 4), availableParallelism(), frames));
    const pages = [first];
    while (pages.length < jobs) pages.push(await open({ scale: Number(o.scale || 1) }));
    // yuv420p and an even size are what phones and browsers decode; faststart
    // puts the index first so playback starts before the file has loaded.
    const ff = spawn(FFMPEG, ['-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'png', '-i', '-',
      '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
    const closed = new Promise((ok, no) => { ff.on('error', no); ff.on('close', (code) => (code === 0 ? ok() : no(new Error(`ffmpeg exited ${code}`)))); });
    ff.stdin.on('error', () => {}); // ffmpeg's own exit says what went wrong
    const shot = async (page, i) => { await draw(page, from + i / fps); return page.screenshot({ type: 'png' }); };
    const started = Date.now();
    for (let i = 0; i < frames; i += jobs) {
      const batch = await Promise.all(pages.slice(0, Math.min(jobs, frames - i)).map((page, k) => shot(page, i + k)));
      for (const png of batch) if (!ff.stdin.write(png)) await new Promise((ok) => ff.stdin.once('drain', ok));
      if (process.stderr.isTTY) process.stderr.write(`\r${i + batch.length}/${frames} frames`);
    }
    ff.stdin.end();
    await closed;
    console.log(`${out}: ${(to - from).toFixed(1)} s at ${fps} fps, ${frames} frames in ${((Date.now() - started) / 1000).toFixed(0)} s`);
  }
} catch (e) {
  console.error(`render: ${e.message}`);
  process.exitCode = 1;
} finally {
  await browser.close();
}

// The reviewer's page. The scene runs in a frame and is driven by the same
// messages a web page uses (references/embed.md), so what the reviewer sees is
// what the page will run.
function player(sceneHtml, title) {
  const data = JSON.stringify(sceneHtml).replace(/</g, '\\u003c');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>
body { margin: 0; background: #16181a; color: #e8eaed; font: 14px/1.4 system-ui, sans-serif; display: grid; grid-template-rows: 1fr auto; height: 100vh; }
#box { position: relative; min-height: 0; display: grid; place-items: center; padding: 12px; }
iframe { border: 0; aspect-ratio: 16 / 9; max-width: 100%; max-height: 100%; width: 100%; background: #000; pointer-events: none; }
#bar { padding: 8px 14px 14px; display: grid; gap: 8px; }
#track { position: relative; display: flex; gap: 3px; height: 26px; align-items: center; cursor: pointer; touch-action: none; }
#track div { position: relative; height: 8px; border-radius: 3px; background: #3a3f44; overflow: hidden; }
#track div i { position: absolute; inset: 0; background: #8ab4f8; transform-origin: 0 50%; transform: scaleX(var(--f, 0)); }
#row { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
button { font: inherit; color: inherit; background: #2a2e32; border: 1px solid #4a5056; border-radius: 6px; padding: 5px 10px; cursor: pointer; }
#code { font: 600 15px ui-monospace, monospace; min-width: 9ch; } #chapter { opacity: .8; flex: 1; } small { opacity: .6; }
</style></head><body>
<div id="box"><iframe id="f" sandbox="allow-scripts" title="${title}"></iframe></div>
<div id="bar"><div id="track"></div><div id="row"><button id="play">Play</button><button id="back" title="one frame back (,)">◀ frame</button><button id="fwd" title="one frame on (.)">frame ▶</button>
<span id="code">0:00.0</span><span id="chapter"></span><button id="copy">Copy timecode</button><small>Space plays · ← → 1 s · , . one frame</small></div></div>
<script type="application/json" id="scene">${data}</script>
<script>
const f = document.getElementById('f'), track = document.getElementById('track'), $ = (id) => document.getElementById(id);
let st = { t: 0, duration: 0, playing: false, chapters: [] }, segs = [];
const send = (m, extra) => f.contentWindow.postMessage({ scene: m, ...extra }, '*');
const code = (t) => Math.floor(t / 60) + ':' + (t % 60).toFixed(1).padStart(4, '0');
const chapters = () => (st.chapters && st.chapters.length ? st.chapters : [{ label: '', start: 0, end: st.duration }]);
const quote = () => '${title} @ ' + code(st.t);
function show() {
  if (!segs.length && st.duration) segs = chapters().map((c) => { const d = document.createElement('div'); d.style.flex = c.end - c.start; d.append(document.createElement('i')); d.title = c.label; track.append(d); return d; });
  chapters().forEach((c, i) => segs[i].firstChild.style.setProperty('--f', Math.min(1, Math.max(0, (st.t - c.start) / (c.end - c.start)))));
  $('code').textContent = code(st.t); $('play').textContent = st.playing ? 'Pause' : 'Play';
  $('chapter').textContent = (chapters().findLast((c) => st.t >= c.start) || {}).label || '';
}
addEventListener('message', (e) => { if (e.source === f.contentWindow && e.data && e.data.scene === 'state') { st = { ...st, ...e.data }; show(); } });
f.addEventListener('load', () => { send('follow'); send('pause'); send('seek', { t: 0 }); }, { once: true });
f.srcdoc = JSON.parse($('scene').textContent);
const seek = (t) => { send('pause'); send('seek', { t: Math.min(Math.max(0, t), st.duration - 0.001) }); };
const at = (e) => { const r = track.getBoundingClientRect(); return (e.clientX - r.left) / r.width * st.duration; };
let drag = false;
track.addEventListener('pointerdown', (e) => { drag = true; track.setPointerCapture(e.pointerId); seek(at(e)); });
track.addEventListener('pointermove', (e) => drag && seek(at(e)));
track.addEventListener('pointerup', () => { drag = false; });
$('play').onclick = () => send(st.playing ? 'pause' : 'play');
$('back').onclick = () => seek(st.t - 1 / 60); $('fwd').onclick = () => seek(st.t + 1 / 60);
$('copy').onclick = () => navigator.clipboard?.writeText(quote()).then(() => { $('copy').textContent = quote(); });
addEventListener('keydown', (e) => {
  if (e.key === ' ') { e.preventDefault(); $('play').click(); }
  else if (e.key === 'ArrowLeft') seek(st.t - 1); else if (e.key === 'ArrowRight') seek(st.t + 1);
  else if (e.key === ',') seek(st.t - 1 / 60); else if (e.key === '.') seek(st.t + 1 / 60);
});
</script></body></html>`;
}
