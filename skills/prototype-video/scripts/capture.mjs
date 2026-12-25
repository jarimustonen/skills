#!/usr/bin/env node
// Turns a story (example/story.mjs shows the format) into a scene directory:
//
//   node capture.mjs <story.mjs> <scene-dir> [--fresh] [--video-skill <dir>]
//
// For every moment and direction it opens the prototype at that address in a
// browser, does what each beat says a person does, and after each one takes
// the page as it stands: its DOM with form values and scroll positions, and
// every style rule in force. The scene shows those captures in frames of the
// prototype's own size, so the video's pictures are the prototype's markup
// and CSS, laid out again by the browser, and not drawings of it. What a
// capture cannot carry is said in ../making.md.
//
// <scene-dir> gets scene.html, scene.css, scene.js (from ../scene), the video
// skill's scene-kit.*, and shots.js with the story and the captures. Render,
// check and pack scene.html with the video skill's scripts. Run it again when
// the prototype or the story changes: shots.js and scene-kit.* are written
// every time, the scene's own three files only when they are missing.
//
// The video skill (demo-video) is looked for beside this skill, or at
// --video-skill or DEMO_VIDEO_SKILL. Its scripts/_browser.mjs says how
// Playwright and the browser are found.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const here = dirname(fileURLToPath(import.meta.url));
const { values: opt, positionals: [storyFile, outDir] } = parseArgs({ allowPositionals: true, options: { 'video-skill': { type: 'string' }, fresh: { type: 'boolean' } } });
if (!storyFile || !outDir) { console.error('usage: node capture.mjs <story.mjs> <scene-dir> [--fresh] [--video-skill <dir>]'); process.exit(2); }
const fail = (msg) => { console.error(`capture: ${msg}`); process.exit(1); };
const videoSkill = resolve(opt['video-skill'] || process.env.DEMO_VIDEO_SKILL || join(here, '../../demo-video'));
if (!existsSync(join(videoSkill, 'scripts/_browser.mjs'))) fail(`the video skill is not at ${videoSkill}; pass --video-skill <its directory>`);
const { launch } = await import(pathToFileURL(join(videoSkill, 'scripts/_browser.mjs')).href);

const story = (await import(`${pathToFileURL(resolve(storyFile)).href}?${Date.now()}`)).default;
const KINDS = ['ok', 'wait', 'stop', 'gone', 'moved', 'ask', 'none'];
const ACTS = ['click', 'type', 'press', 'hover', 'wait', 'call'];

// ---------- What the story must say before a browser is worth starting ----------
{
  const bad = [];
  for (const k of ['title', 'prototype', 'directions', 'moments']) if (!story?.[k]) bad.push(`the story has no ${k}`);
  if (bad.length) fail(bad.join('; '));
  const ids = story.directions.map((d) => d.id);
  for (const d of story.directions) if (!d.id || !d.name || d.open == null) bad.push(`a direction needs id, name and open (${JSON.stringify(d.id ?? d.name)})`);
  for (const m of story.moments) {
    if (!m.id || !m.name) bad.push('a moment needs id and name');
    const shown = [...ids, 'all'].filter((id) => m[id]);
    if (!shown.length) bad.push(`moment ${m.id} shows no direction`);
    for (const id of shown) {
      const beats = m[id].beats ?? [];
      if (!beats.length) bad.push(`${m.id}/${id} has no beats`);
      if (beats[0] && !beats[0].caption) bad.push(`${m.id}/${id}: the first beat needs a caption`);
      if (beats[0] && ACTS.some((a) => beats[0][a])) bad.push(`${m.id}/${id}: the first beat is the picture the address opens; put the action in the next beat`);
      beats.forEach((b, i) => {
        if (i && !ACTS.some((a) => b[a])) bad.push(`${m.id}/${id} beat ${i + 1}: say what the person does (${ACTS.join(', ')})`);
        for (const t of b.things ?? []) if (!KINDS.includes(t[2])) bad.push(`${m.id}/${id} beat ${i + 1}: kind "${t[2]}" is not one of ${KINDS.join(', ')}`);
      });
    }
  }
  if (story.choice?.recommend && !ids.includes(story.choice.recommend)) bad.push(`choice.recommend names no direction: ${story.choice.recommend}`);
  if (bad.length) fail(`the story needs fixing:\n  ${bad.join('\n  ')}`);
}

const base = /^[a-z]+:\/\//.test(story.prototype) ? story.prototype : pathToFileURL(resolve(dirname(resolve(storyFile)), story.prototype)).href;
const address = (open) => new URL(open ?? '', base).href;
const viewport = { width: 1100, height: 720, ...story.viewport };
// The round's own review chrome stays out of the pictures: the picker that
// `prototype` puts on every round, and whatever else the story lists in
// `hide`. It would cover the page and say again, in other words, what the
// video's frame says. The live prototype on the page keeps all of it.
const HIDE = ['.proto-picker', ...(story.hide ?? [])];

// ---------- In the page ----------
// Wait until the page has stopped changing: fonts in, every animation that
// ends has ended, and a moment more for what a script does next.
const settle = (page, ms = 250) => page.evaluate(async (ms) => {
  await new Promise((r) => setTimeout(r, 60));
  await document.fonts.ready;
  const ending = document.getAnimations().filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime));
  await Promise.race([Promise.allSettled(ending.map((a) => a.finished)), new Promise((r) => setTimeout(r, 3000))]);
  await new Promise((r) => setTimeout(r, ms));
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
}, ms);

// The page as it stands. Style rules are read from the CSSOM, so rules a
// library inserted without writing a <style> text are there too.
const take = (page) => page.evaluate(() => {
  const abs = (u, from) => { try { return new URL(u, from).href; } catch { return u; } };
  const unread = [];
  const sheet = (s) => {
    let rules;
    try { rules = [...s.cssRules]; } catch { unread.push(s.href); return ''; }
    const text = rules.map((r) => r.cssText).join('\n').replace(/url\((["']?)([^)"']+)\1\)/g, (m, q, u) => (/^(data:|#)/.test(u) ? m : `url("${abs(u, s.href || document.baseURI)}")`));
    return s.media?.mediaText ? `@media ${s.media.mediaText} {\n${text}\n}` : text;
  };
  const css = [...document.styleSheets, ...(document.adoptedStyleSheets ?? [])].filter((s) => !s.disabled).map(sheet);
  const root = document.documentElement, copy = root.cloneNode(true);
  const real = root.querySelectorAll('*'), twin = copy.querySelectorAll('*');
  real.forEach((el, i) => {
    const c = twin[i];
    if (el instanceof HTMLInputElement) { if (el.type === 'checkbox' || el.type === 'radio') c.toggleAttribute('checked', el.checked); else c.setAttribute('value', el.value); }
    else if (el instanceof HTMLTextAreaElement) c.textContent = el.value;
    else if (el instanceof HTMLOptionElement) c.toggleAttribute('selected', el.selected);
    else if (el instanceof HTMLImageElement) { c.setAttribute('src', el.currentSrc || el.src); c.removeAttribute('srcset'); c.removeAttribute('loading'); }
    else if (el instanceof HTMLCanvasElement) { try { const img = document.createElement('img'); img.src = el.toDataURL(); img.className = el.className; img.style.cssText = el.style.cssText; img.width = el.clientWidth; img.height = el.clientHeight; c.replaceWith(img); } catch { /* a tainted canvas stays empty */ } }
    else if (el instanceof HTMLIFrameElement) { c.removeAttribute('src'); c.removeAttribute('srcdoc'); }
    if (el.scrollTop || el.scrollLeft) c.setAttribute('data-shot-scroll', `${el.scrollLeft},${el.scrollTop}`);
  });
  copy.querySelectorAll('script, style, link, noscript, base, meta[http-equiv]').forEach((n) => n.remove());
  return { attrs: [...root.attributes].map((a) => [a.name, a.value]), body: copy.querySelector('body').outerHTML, css, scroll: [scrollX, scrollY],
    lost: [...unread.map((u) => `a stylesheet from another origin (${u})`), ...(real.length && [...real].some((el) => el.shadowRoot) ? ['content inside shadow roots'] : []), ...(root.querySelector('iframe') ? ['content inside frames'] : [])] };
});

// ---------- Files the captures point at ----------
const MIME = { '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif', '.svg': 'image/svg+xml' };
const outside = new Set(), lost = new Set();
const inlined = new Map();
function inline(url) {
  if (!url.startsWith('file:')) { if (/^https?:/.test(url)) outside.add(url); return url; }
  if (!inlined.has(url)) {
    const file = fileURLToPath(url.split(/[?#]/)[0]);
    inlined.set(url, existsSync(file) ? `data:${MIME[extname(file).toLowerCase()] || 'application/octet-stream'};base64,${readFileSync(file).toString('base64')}` : url);
  }
  return inlined.get(url);
}
const inlineCss = (css) => css.replace(/url\("((?:file|https?):[^"]+)"\)/g, (m, u) => `url("${inline(u)}")`);
const inlineBody = (html) => html.replace(/(<img\b[^>]*?\bsrc=")((?:file|https?):[^"]+)(")/g, (m, a, u, z) => a + inline(u) + z);

// ---------- Capture ----------
const browser = await launch();
const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
const styles = [], problems = [];
// A round with themes is captured once in each (`themes: { light: '&theme=light',
// dark: '&theme=dark' }`, a name and what it adds to every address), and the
// scene shows the set its page asks for.
const THEMES = Object.entries(story.themes ?? { default: '' }), runs = [];
// Style sheets are kept one by one and shared by every picture that has the
// same one, since a sheet with fonts in it is large and rarely changes.
const picture = async (page) => {
  const shot = await take(page);
  for (const l of shot.lost) lost.add(l);
  const style = shot.css.filter(Boolean).map((text) => { const css = inlineCss(text); const i = styles.indexOf(css); return i < 0 ? styles.push(css) - 1 : i; });
  return { attrs: shot.attrs, body: inlineBody(shot.body), style, scroll: shot.scroll };
};
const act = async (page, beat) => {
  const kind = ACTS.find((a) => beat[a]);
  if (kind === 'press') return { kind, rect: null, run: () => page.keyboard.press(beat.press) };
  if (kind === 'wait') return { kind, rect: null, run: () => page.waitForTimeout(beat.wait) };
  if (kind === 'call') return { kind, rect: null, run: () => page.evaluate(beat.call) };
  const [selector, text] = kind === 'type' ? beat.type : [beat[kind]];
  const target = page.locator(selector).first();
  if (!(await target.count())) throw new Error(`nothing matches ${selector}`);
  // A control out of sight is scrolled to first, as a person would, and that
  // picture is kept, so the pointer travels over the page as it then stands.
  const at = () => page.evaluate(() => [...document.querySelectorAll('*')].reduce((sum, e) => sum + e.scrollTop + e.scrollLeft, scrollX + scrollY));
  const was = await at();
  await target.scrollIntoViewIfNeeded();
  const scrolled = (await at()) !== was;
  const b = await target.boundingBox();
  if (!b) throw new Error(`${selector} is not visible`);
  const run = kind === 'click' ? () => target.click() : kind === 'hover' ? () => target.hover() : () => target.fill(text);
  return { kind, rect: { x: b.x, y: b.y, w: b.width, h: b.height }, text, run, scrolled };
};
try {
  for (const [theme, suffix] of THEMES) {
  const chapters = [];
  for (const [mi, moment] of story.moments.entries()) {
    // What is the same in every direction is told once, before the takes: `all`.
    for (const [di, direction] of [[-1, { id: 'all', open: story.directions[0].open }], ...story.directions.entries()]) {
      const part = moment[direction.id];
      if (!part) continue;
      const where = `${moment.id}/${direction.id}${theme === 'default' ? '' : ` (${theme})`}`;
      const page = await context.newPage();
      page.on('pageerror', (e) => problems.push(`${where}: ${e}`));
      const open = part.open ?? direction.open;
      await page.goto(address(open + suffix), { waitUntil: 'load' });
      await page.addStyleTag({ content: `${HIDE.join(', ')} { display: none !important; }` });
      await settle(page, part.settle);
      for (const step of part.prepare ?? []) { await (await act(page, step)).run(); await settle(page, part.settle); }
      const beats = [];
      for (const [bi, beat] of part.beats.entries()) {
        let did = null;
        try {
          if (bi) {
            const a = await act(page, beat);
            did = { kind: a.kind, rect: a.rect, text: a.text, before: a.scrolled ? await picture(page) : null };
            await a.run(); await settle(page, beat.settle ?? part.settle);
          }
        } catch (e) { throw new Error(`${where} beat ${bi + 1}: ${e.message.split('\n')[0]}`); }
        let look = null;
        if (beat.look) {
          // One element, or several whose boxes are taken together.
          const boxes = [];
          // What is looked at is brought into sight first: its top to the top
          // when it is taller than the page shows, otherwise just far enough.
          await page.locator([beat.look].flat()[0]).first().evaluate((el) => { const r = el.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight) el.scrollIntoView({ block: r.height > innerHeight - 24 ? 'start' : 'center' }); }).catch(() => {});
          await settle(page, 80);
          for (const sel of [beat.look].flat()) { const b = await page.locator(sel).first().boundingBox().catch(() => null); if (!b) throw new Error(`${where} beat ${bi + 1}: look ${sel} is not on the page`); boxes.push(b); }
          const x = Math.min(...boxes.map((b) => b.x)), y = Math.min(...boxes.map((b) => b.y));
          look = { x, y, w: Math.max(...boxes.map((b) => b.x + b.width)) - x, h: Math.max(...boxes.map((b) => b.y + b.height)) - y };
        }
        beats.push({ caption: beat.caption ?? null, things: beat.things ?? null, act: did, look, shot: await picture(page) });
      }
      chapters.push({ moment: mi, direction: di, beats });
      await page.close();
      console.log(`${where}: ${beats.length} picture${beats.length > 1 ? 's' : ''}`);
    }
  }
  runs.push(chapters);
  }
} catch (e) {
  await browser.close();
  fail(e.message);
}
await browser.close();
if (problems.length) fail(`the prototype threw while it was captured:\n  ${problems.join('\n  ')}`);

// One list of chapters, each beat with its picture in every theme. Where the
// pointer goes and what is looked at are taken from the first theme: a theme
// changes colours, not layout.
const names = THEMES.map(([name]) => name);
const chapters = runs[0].map((c, ci) => ({ moment: c.moment, direction: c.direction, beats: c.beats.map((b, bi) => ({
  caption: b.caption, things: b.things, look: b.look, act: b.act && { kind: b.act.kind, rect: b.act.rect, text: b.act.text },
  shots: Object.fromEntries(names.map((n, ti) => [n, runs[ti][ci].beats[bi].shot])),
  befores: b.act?.before ? Object.fromEntries(names.map((n, ti) => [n, runs[ti][ci].beats[bi].act.before])) : null,
})) }));

// ---------- The scene directory ----------
mkdirSync(outDir, { recursive: true });
// The scene's own three files are written once: after that they are this
// video's, and a hand edit survives the next capture. --fresh replaces them.
const kept = [];
for (const f of ['scene.html', 'scene.css', 'scene.js']) { if (existsSync(join(outDir, f)) && !opt.fresh) kept.push(f); else copyFileSync(join(here, '../scene', f), join(outDir, f)); }
if (kept.length) console.log(`kept ${kept.join(', ')} as they are (--fresh takes this skill's current ones)`);
for (const f of ['scene-kit.js', 'scene-kit.css']) copyFileSync(join(videoSkill, 'lib', f), join(outDir, f));
const data = {
  title: story.title, lang: story.lang ?? 'en', labels: story.labels ?? {}, viewport, prototype: story.prototype,
  directions: story.directions.map(({ id, name, axis, wins, costs, try: tryIt, today }) => ({ id, name, axis, wins, costs, try: tryIt, today: !!today })),
  moments: story.moments.map(({ id, name }) => ({ id, name })),
  choice: story.choice ?? null, themes: story.themes ? names : [], styles, chapters,
};
const js = `window.STORY = ${JSON.stringify(data)};\n`;
writeFileSync(join(outDir, 'shots.js'), js);
console.log(`${join(outDir, 'scene.html')}: ${chapters.length} chapters, ${chapters.reduce((n, c) => n + c.beats.reduce((k, b) => k + 1 + (b.befores ? 1 : 0), 0), 0) * names.length} pictures, ${styles.length} style sheets, shots.js ${(Buffer.byteLength(js) / 1e6).toFixed(1)} MB`);
if (lost.size) console.log(`note: the pictures lack ${[...lost].join('; ')}. Look at the stills beside the prototype.`);
if (outside.size) console.log(`note: ${outside.size} file(s) are fetched from the network when the scene runs, so a packed copy will not pass check-live:\n  ${[...outside].slice(0, 5).join('\n  ')}`);
