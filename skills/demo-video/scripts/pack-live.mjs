#!/usr/bin/env node
// Packs a scene into one self-contained HTML file for a web page to run live:
//
//   node pack-live.mjs <scene.html> <out.html> [--poster <t>] [--themes light,dark]
//
// Stylesheets, scripts, fonts and images are inlined, so the file opens from
// disk, works as an iframe's srcdoc and loads nothing from anywhere else. What
// it inlines: <link rel="stylesheet" href>, <script src>, url(...) inside
// those stylesheets, and image paths under assets/ written as plain strings.
// Anything else stays a reference; check-live.mjs then fails the file, because
// a strict host would refuse it.
//
// The scene keeps its contract (window.seek, DURATION, ready) and plays in a
// loop by itself until a host takes it over. The host protocol is written out
// in the script it appends below and in ../references/embed.md; check-live.mjs
// tests it. Reduced motion holds the poster frame. A scene that sets
// window.LOOP = false plays once and holds its last frame; play then starts over.
//
// --themes names the themes the scene draws in, for a product whose CSS
// switches on <html data-theme="…">. The first is the scene's own default; a
// host picks another with ?theme=<name> in the address or a message, and the
// scene redraws the same moment in it. A scene with another way to switch
// defines window.setTheme(name), which is called instead.
//
// The packed file sets window.LIVE_PAGE = true before any of the scene's own
// scripts run. A live file is always for a page, and a page gives the video's
// title itself, so a scene that ends on an end card for a video shared without
// a page leaves the card out (and shortens DURATION) when LIVE_PAGE is set.
// One scene source then serves both.
import { readFileSync, realpathSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const MIME = { woff2: 'font/woff2', woff: 'font/woff', ttf: 'font/ttf', otf: 'font/otf', png: 'image/png', webp: 'image/webp', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', avif: 'image/avif', svg: 'image/svg+xml' };

export function pack(scene, { posterAt = 0, themes = [] } = {}) {
const base = dirname(resolve(scene));
const read = (p) => readFileSync(p, 'utf8');
const dataUri = (file) => `data:${MIME[extname(file).slice(1).toLowerCase()] || 'application/octet-stream'};base64,${readFileSync(file).toString('base64')}`;
const urls = (css, dir) => css.replace(/url\(["']?([^)"']+)["']?\)/g, (m, u) => {
  if (/^(data:|#|https?:)/.test(u)) return m;
  const f = resolve(dir, u.split(/[?#]/)[0]);
  if (!existsSync(f)) throw new Error(`pack-live: ${u} in a stylesheet does not resolve`);
  return `url("${dataUri(f)}")`;
});
let html = read(scene);
// First thing in <head>, ahead of every stylesheet and script.
const flag = '<script>window.LIVE_PAGE = true;</script>';
if (!/<head(\s[^>]*)?>/i.test(html)) throw new Error('pack-live: the scene has no <head>');
html = html.replace(/<head(\s[^>]*)?>/i, (m) => `${m}${flag}`);
const local = (u) => !/^(https?:|data:|\/\/)/.test(u);
html = html.replace(/<link\b[^>]*\brel=["']stylesheet["'][^>]*>/gi, (tag) => { const href = /\bhref=["']([^"']+)["']/i.exec(tag)?.[1]; if (!href || !local(href)) return tag; const f = resolve(base, href); return `<style>${urls(read(f), dirname(f))}</style>`; });
html = html.replace(/<script\b([^>]*)\bsrc=["']([^"']+)["']([^>]*)><\/script>/gi, (tag, a, src, z) => (local(src) ? `<script${a}${z}>${read(resolve(base, src)).replaceAll('</script', '<\\/script')}</script>` : tag));
// Images named as plain strings (assets/...), as on disk next to the scene. A
// reference inside a JSON string closes with an escaped quote.
html = html.replace(/(["'(])(assets\/[\w./-]+\.(?:png|webp|jpg|svg))(?=\\?["')])/g, (m, q, p) => { const f = resolve(base, p); return existsSync(f) ? q + dataUri(f) : m; });
const play = `<style>html, body { width: 100%; height: 100%; } #stage { transform-origin: 0 0; }</style><script>
// The 1920x1080 stage scales to whatever box the file is shown in, so a page
// can size its iframe freely (16:9).
const fitStage = () => { const k = Math.min(innerWidth / 1920, innerHeight / 1080); document.getElementById('stage').style.transform = 'scale(' + k + ')'; };
addEventListener('resize', fitStage); fitStage();
// It plays by itself in a loop wherever it is shown, also inside an iframe
// such as an app's preview card, until a host takes it over: ?host=1 in the
// address, a postMessage {scene: 'host'}, or the host calling seek(t)
// itself. Under reduced motion it holds the poster frame and stays still.
//
// A host without same-origin access (sandbox="allow-scripts") controls the
// loop with postMessage:
//   {scene: 'pause'}  holds the current frame
//   {scene: 'play'}   continues from that frame (also after reduced
//                         motion's poster: the person asked for it)
//   {scene: 'state'}  asks for the state
//   {scene: 'seek', t: <seconds>}
//                         draws that moment; a playing scene plays on from it
//   {scene: 'follow'} the sender wants a state on every frame while the
//                         scene plays (a host with its own progress bar)
//   {scene: 'theme', theme: <name>}
//                         redraws the moment shown in that theme, playing or
//                         not, without reloading (a file packed with --themes)
// After each of these the scene answers the sender with
//   {scene: 'state', playing: <boolean>, t: <seconds>, duration: <seconds>,
//    chapters: [{label, start, end}], theme: <name>, themes: [<names>]}
// (chapters only when the scene sets window.CHAPTERS, theme and themes only in a
// file packed with --themes). A hosted scene
// (taken over as above) ignores pause and play and answers playing: false; it
// still changes theme. ?theme=<name> in the address picks the first theme.
(() => {
  const seekScene = window.seek;
  let shown = 0;
  const draw = (at) => { shown = at; seekScene(at); };
  let hosted = new URLSearchParams(location.search).get('host') === '1';
  // The scene's own first draw (seek(0) in ready) goes through the global
  // binding too, so only calls after ready count as a host's.
  let armed = false;
  window.seek = (at) => { if (armed) hosted = true; draw(at); };
  const THEMES = ${JSON.stringify(themes)};
  let theme = THEMES[0];
  const setTheme = (name) => {
    if (!THEMES.includes(name)) return false;
    theme = name;
    if (typeof window.setTheme === 'function') window.setTheme(name);
    else document.documentElement.setAttribute('data-theme', name);
    return true;
  };
  // Before the first frame, so a reader of the other theme sees no flash of this one.
  if (THEMES.length) setTheme(new URLSearchParams(location.search).get('theme') || window.START_THEME || THEMES[0]);
  let playing = false, t = 0, from = 0, frame = 0;
  // Chapters for a host's progress bar: the scene's CHAPTERS, if it has them.
  const CHAPTERS = Array.isArray(window.CHAPTERS)
    ? window.CHAPTERS.filter((c) => c.start < DURATION).map((c) => ({ label: c.label, start: c.start, end: Math.min(c.end, DURATION) })) : null;
  let follower = null;
  const tick = (now) => {
    if (!playing || hosted) { playing = false; return; }
    t = Math.max(0, (now - from) / 1000);
    // A scene that sets window.LOOP = false ends on its last frame and waits there.
    if (window.LOOP === false && t >= DURATION) { t = DURATION - 0.001; draw(t); playing = false; if (follower) tell(follower); return; }
    t %= DURATION;
    draw(t);
    if (follower) tell(follower);
    frame = requestAnimationFrame(tick);
  };
  const play = () => { if (playing || hosted) return; if (window.LOOP === false && t >= DURATION - 0.01) t = 0; playing = true; from = performance.now() - t * 1000; frame = requestAnimationFrame(tick); };
  const pause = () => { playing = false; cancelAnimationFrame(frame); };
  const tell = (to) => to && to.postMessage({scene: 'state', playing: playing && !hosted, t: Math.round((hosted ? shown : t) * 1000) / 1000, duration: DURATION, ...(CHAPTERS ? { chapters: CHAPTERS } : {}), ...(THEMES.length ? { theme, themes: THEMES } : {}) }, '*');
  const act = (m, data) => {
    if (m === 'pause') pause();
    if (m === 'play') play();
    if (m === 'seek' && Number.isFinite(+data.t)) {
      t = Math.min(Math.max(0, +data.t), DURATION - 0.001);
      from = performance.now() - t * 1000;
      draw(t);
    }
    // The moment on screen is drawn again in the new theme; a playing scene
    // draws its next frame in it anyway.
    if (m === 'theme' && setTheme(data.theme) && !playing) draw(shown);
  };
  const queue = [];
  addEventListener('message', (e) => {
    const m = e.data && e.data.scene;
    if (m === 'host') { hosted = true; pause(); return; }
    if (m === 'follow') follower = e.source;
    if (m !== 'pause' && m !== 'play' && m !== 'state' && m !== 'seek' && m !== 'follow' && !(m === 'theme' && THEMES.length)) return;
    if (!armed) { queue.push([m, e.data, e.source]); return; }
    act(m, e.data);
    tell(e.source);
  });
  Promise.resolve(window.ready).then(() => {
    armed = true;
    if (!hosted) {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) { t = ${posterAt}; draw(t); }
      else play();
    }
    // Messages that came before the scene was ready, in order.
    for (const [m, data, src] of queue) { act(m, data); tell(src); }
  });
})();
</script>`;
// The page's own </body> is the last one; an earlier one is text inside a script.
const end = html.lastIndexOf('</body>');
if (end < 0) throw new Error('pack-live: the scene has no </body>');
return `${html.slice(0, end)}${play}\n${html.slice(end)}`;
}

// Run as a command, also through the symlinks an installed skill may be made of.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const [scene, out] = args;
  const posterAt = args.includes('--poster') ? Number(args[args.indexOf('--poster') + 1]) : 0;
  const themes = args.includes('--themes') ? args[args.indexOf('--themes') + 1].split(',').map((s) => s.trim()).filter(Boolean) : [];
  if (!scene || !out) { console.error('usage: node pack-live.mjs <scene.html> <out.html> [--poster <t>] [--themes light,dark]'); process.exit(2); }
  if (themes.some((n) => !/^[a-z][a-z0-9-]*$/.test(n))) { console.error('pack-live: --themes takes names like light,dark'); process.exit(2); }
  try {
    const html = pack(scene, { posterAt, themes });
    writeFileSync(out, html);
    console.log(`${out}: ${(Buffer.byteLength(html) / 1e6).toFixed(1)} MB`);
  } catch (e) { console.error(e.message); process.exit(1); }
}
