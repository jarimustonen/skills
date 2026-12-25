// Lays out and times the story in shots.js (window.STORY, written by
// capture.mjs). The order is the story's: each moment in turn, and inside it
// the directions it names; then the end picture, if there is one. Nothing is timed by hand:
// a beat lasts as long as its caption takes to read, so retiming is editing
// the story's words. Everything drawn is a function of t.
(() => {
  const S = window.STORY, { span, pulse, ease, mix } = Kit;
  // The scene's own words. A story in another language replaces them in `labels`.
  const L = { play: 'Play the video', pause: 'Pause the video', full: 'Full screen', exitFull: 'Exit full screen', position: 'Position in the video', all: 'The same in every direction', prototype: 'Prototype, not in the product', today: 'How it works today', choice: 'Your choice', wins: 'Right when', costs: 'What it costs', tryIt: 'Try by hand', view: 'The maker’s view', recommended: 'recommended', ...S.labels };
  document.documentElement.lang = S.lang;
  document.title = S.title;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // A direction keeps one number and one name through the video. The number
  // is its place in the picker, so it is also the key to press there.
  let n = 0;
  S.directions.forEach((d) => { d.number = d.today ? null : ++n; d.title = d.number ? `${d.number} · ${d.name}` : d.name; });
  // A round captured in several themes shows the one its page asks for.
  const THEMES = S.themes.length ? S.themes : ['default'];
  let theme = THEMES.includes(window.START_THEME) ? window.START_THEME : THEMES[0];
  if (S.themes.length) document.documentElement.dataset.theme = theme;

  // ---------- Time ----------
  // A caption is read while its picture is watched, so it stays 1.5 s plus a
  // second for every 15 characters, and never under 3 s (the video skill's
  // check-captions.mjs holds the same rule). A beat in which a person does
  // something starts with LEAD seconds of the pointer going there.
  const plain = (h) => String(h).replace(/<[^>]+>/g, '').replace(/&\w+;/g, 'x');
  const need = (h) => Math.max(3, 1.5 + plain(h).length / 15);
  const LEAD = 1.4, ENTER = 0.5, AFTER = 2.2;
  const CAPTIONS = [], CHAPTERS = [], beats = [];
  let t = 0;
  // A take told once for every direction has no direction of its own.
  const ALL = { name: L.all, title: L.all, axis: '', number: null, all: true };
  const dirOf = (c) => S.directions[c.direction] ?? ALL;
  S.chapters.forEach((c, ci) => {
    const d = dirOf(c), m = S.moments[c.moment];
    c.start = t;
    c.firstOfMoment = ci === 0 || S.chapters[ci - 1].moment !== c.moment;
    let caption = null;
    c.beats.forEach((b, i) => {
      // The pointer needs time to get there; what comes by itself or by a call does not.
      const lead = !i ? 0 : b.act?.rect ? LEAD : 0.3, before = i ? lead : ENTER, last = beats.at(-1);
      b.chapter = c; b.start = t; b.swap = t + lead;
      b.things ??= i ? c.beats[i - 1].things : [];
      // A word that an action changed is marked for a moment. A take's first
      // picture marks nothing: it is the shared start, not a change.
      const was = new Map((i ? last.things : []).map(([name, word]) => [name, word]));
      b.changed = b.things.map(([name, word]) => was.has(name) && was.get(name) !== word);
      if (b.caption) { if (caption) caption[1] = t; caption = [t, t, b.caption]; CAPTIONS.push(caption); }
      t += b.caption ? Math.max(need(b.caption) + 0.7, before + AFTER) : before + AFTER;
      beats.push(b);
    });
    caption[1] = t;
    c.end = t;
    t = +t.toFixed(2);
    c.end = t; caption[1] = t;
    CHAPTERS.push({ label: S.moments.length > 1 ? `${m.name}: ${d.title}` : d.title, start: c.start, end: t });
  });
  // An end picture: every direction says the same things in the same order, a
  // row at a time across them all, so the eye compares along the row.
  const STEP = 1.5, proposals = S.directions.filter((d) => !d.today);
  const choice = S.choice && { start: t, rows: 4 + (S.choice.recommend || S.choice.because ? 1 : 0) };
  if (choice) {
    const words = [S.choice.question, S.choice.because, ...proposals.flatMap((d) => [d.name, d.axis, d.wins, d.costs, d.try])].join(' ');
    // Read to decide, and the viewer can pause on it: quicker than a caption's pace.
    t += Math.min(24, Math.max(0.7 + choice.rows * STEP + 4, 1.5 + words.length / 22));
    t = +t.toFixed(2);
    // The poster is the directions complete, before the maker's view joins them.
    choice.shown = choice.start + 0.7 + 3 * STEP + 0.6;
    CHAPTERS.push({ label: L.choice, start: choice.start, end: t });
  }
  const DURATION = t;
  // When each direction is first on, and when it has been seen for the last time.
  const firstStart = S.directions.map((x, i) => S.chapters.find((c) => c.direction === i)?.start ?? null);
  const lastEnd = S.directions.map((x, i) => S.chapters.findLast((c) => c.direction === i)?.end ?? Infinity);

  // ---------- The prototype's pictures ----------
  // Each capture is a document of its own in a frame of the prototype's size,
  // so its CSS, media queries and fixed positions behave as they did.
  const { width: VW, height: VH } = S.viewport;
  const AREA = { x: 44, y: 96, w: 1230, h: 764 }, K0 = Math.min(AREA.w / VW, AREA.h / VH);
  const WIN = { w: VW * K0, h: VH * K0, x: AREA.x + (AREA.w - VW * K0) / 2, y: AREA.y };
  const win = $('window'), frames = $('frames'), who = $('who'), press = $('press');
  Object.assign(frames.style, { width: `${VW}px`, height: `${VH}px` });
  Object.assign(win.style, { left: `${WIN.x - 1}px`, top: `${WIN.y - 1}px`, width: `${WIN.w}px`, height: `${WIN.h}px` });
  Object.assign(who.style, { left: `${WIN.x}px`, top: `${WIN.y - 56}px` });
  const restore = 'for (const e of document.querySelectorAll("[data-shot-scroll]")) { const [x, y] = e.dataset.shotScroll.split(","); e.scrollLeft = +x; e.scrollTop = +y; }';
  const frame = (s) => {
    const f = document.createElement('iframe');
    f.width = VW; f.height = VH; f.tabIndex = -1; f.setAttribute('aria-hidden', 'true');
    f.srcdoc = `<!doctype html><html ${s.attrs.map(([k, v]) => `${k}="${esc(v)}"`).join(' ')}><head><meta charset="utf-8">${s.style.map((i) => `<style>${S.styles[i].replace(/<\/style/gi, '<\\/style')}</style>`).join('')}`
      + `<style>html { overflow: hidden !important; } *, *::before, *::after { transition: none !important; caret-color: transparent !important; }</style></head>${s.body}`
      + `<script>${restore} scrollTo(${s.scroll[0]}, ${s.scroll[1]});</` + 'script></html>';
    frames.append(f);
    pictures.push(f);
    loads.push(new Promise((done) => { f.addEventListener('load', done, { once: true }); setTimeout(done, 20000); }));
    return f;
  };
  const pictures = [], loads = [];
  // A beat's picture, and before it the same page scrolled to what is pressed
  // next, when that was out of sight.
  // Only the theme on show is built at the start, since every picture is a
  // document to load; another is built when it is first asked for.
  beats.forEach((b) => { b.frames = {}; b.befores ??= null; b.beforeFrames = {}; });
  const build = (name) => { if (beats[0].frames[name]) return; for (const b of beats) { if (b.befores) b.beforeFrames[name] = frame(b.befores[name]); b.frames[name] = frame(b.shots[name]); } };
  build(theme);

  // What part of the prototype fills the window: all of it, or the part a
  // beat's `look` names, in the window's own shape and at most 2.5 times closer.
  const whole = { x: 0, y: 0, w: VW, h: VH };
  const lookAt = (r) => {
    if (!r) return whole;
    const w = Math.min(VW, Math.max(VW / 2.5, r.w + 24, (r.h + 24) * VW / VH)), h = w * VH / VW;
    // Centred on the part, even where that reaches past the page: what is
    // outside the part is masked below, so nothing stray comes into view.
    return w >= VW ? whole : { x: r.x + r.w / 2 - w / 2, y: r.y + r.h / 2 - h / 2, w, h };
  };
  // A close-up shows the part it names and nothing beside it. The window's
  // shape rarely matches the part's, and what would fill the rest is a
  // neighbour cut through a word, so the picture is masked to the part's own
  // edge and the rest of the window stays empty.
  const maskOf = (r, v) => {
    if (!r) return whole;
    const x = Math.max(0, v.x, r.x - 8), y = Math.max(0, v.y, r.y - 8);
    return { x, y, w: Math.min(VW, v.x + v.w, r.x + r.w + 8) - x, h: Math.min(VH, v.y + v.h, r.y + r.h + 8) - y };
  };
  beats.forEach((b) => { b.view = lookAt(b.look); b.mask = maskOf(b.look, b.view); });
  const beatAt = (at) => beats.findLast((b) => at >= b.start) ?? beats[0];
  // The picture on screen: the beat's own once its action has happened.
  const shown = (b, at) => (at >= b.swap ? b : beats[beats.indexOf(b) - 1]);
  const pictureAt = (b, at) => (at >= b.swap ? b.frames[theme] : b.befores && at >= b.start + 0.05 ? b.beforeFrames[theme] : beats[beats.indexOf(b) - 1].frames[theme]);
  // Before a press the view must hold the control, so it pulls back to the
  // whole page when the closer view of the beat before would leave it out.
  const holds = (v, r) => r.x >= v.x && r.y >= v.y && r.x + r.w <= v.x + v.w && r.y + r.h <= v.y + v.h;
  const between = (from, to, p) => {
    const w = from.w * (to.w / from.w) ** p;
    return { x: mix(from.x + from.w / 2, to.x + to.w / 2, p) - w / 2, y: mix(from.y + from.h / 2, to.y + to.h / 2, p) - w * VH / VW / 2, w, h: w * VH / VW };
  };
  function viewAt(at) {
    const b = beatAt(at), i = b.chapter.beats.indexOf(b);
    if (!i) return b.view;
    const from = b.chapter.beats[i - 1].view, pre = b.act?.rect && !holds(from, b.act.rect) ? whole : from;
    // A change nobody pressed for is a cut to another picture; the view cuts with it.
    if (!b.act?.rect) return at < b.swap ? from : b.view;
    return at < b.swap ? between(from, pre, ease.soft(span(at, b.start, b.start + 0.6))) : between(pre, b.view, ease.soft(span(at, b.swap + 0.15, b.swap + 0.95)));
  }
  const blend = (a, z, p) => ({ x: mix(a.x, z.x, p), y: mix(a.y, z.y, p), w: mix(a.w, z.w, p), h: mix(a.h, z.h, p) });
  function maskAt(at) {
    const b = beatAt(at), i = b.chapter.beats.indexOf(b);
    if (!i) return b.mask;
    const prev = b.chapter.beats[i - 1], pre = b.act?.rect && !holds(prev.view, b.act.rect) ? whole : prev.mask;
    if (!b.act?.rect) return at < b.swap ? prev.mask : b.mask;
    return at < b.swap ? blend(prev.mask, pre, ease.soft(span(at, b.start, b.start + 0.6))) : blend(pre, b.mask, ease.soft(span(at, b.swap + 0.15, b.swap + 0.95)));
  }
  // A point of the prototype's page, in the stage's pixels, at moment `at`.
  const onStage = (x, y, at) => { const v = viewAt(at), k = WIN.w / v.w; return [WIN.x + (x - v.x) * k, WIN.y + (y - v.y) * k]; };

  // ---------- The pointer ----------
  // It is there for everything a person does, so no change happens by itself:
  // it arrives, the control is ringed, and only then does the picture change.
  let now = 0;
  const acts = beats.filter((b) => b.act?.rect);
  const centre = (b) => () => onStage(b.act.rect.x + b.act.rect.w / 2, b.act.rect.y + b.act.rect.h / 2, now);
  const stops = acts.flatMap((b) => [
    { at: b.start + 0.1, to: () => { const [x, y] = centre(b)(); return [x + 150, y + 110]; } },
    { at: b.swap, to: centre(b), click: true },
    { at: b.swap + 0.9, to: centre(b) },
  ]);
  const pointing = acts.map((b) => [b.start + 0.1, b.swap + 1]);

  // ---------- The side panel ----------
  let drawn = {};
  const once = (key, value, draw) => { if (drawn[key] !== value) { drawn[key] = value; draw(); } };
  function panel(at, c, b) {
    const d = dirOf(c), m = S.moments[c.moment];
    once('direction', c.direction, () => {
      who.textContent = d.title;
      $('label').textContent = d.today ? L.today : L.prototype;
      $('axis').textContent = d.axis ?? '';
    });
    // Which directions have had their turn: the one on show, the ones seen, the ones to come.
    const seen = S.directions.map((x, i) => at >= lastEnd[i]);
    once('strip', `${c.direction}|${seen}`, () => {
      $('strip').innerHTML = S.directions.map((x, i) => `<li${i === c.direction || d.all ? ' data-on' : seen[i] ? ' data-seen' : ''}>${esc(x.title)}</li>`).join('');
    });
    // One moment needs no name of its own; the chapters are then the directions.
    once('moment', c.moment, () => { $('moment').textContent = S.moments.length > 1 ? m.name : ''; });
    once('things', beats.indexOf(b), () => {
      $('things').style.visibility = b.things.length ? '' : 'hidden'; // a story may name no things
      $('things').innerHTML = b.things.map(([name, word, kind]) => `<li><span>${esc(name)}</span><b data-kind="${kind}">${esc(word)}</b></li>`).join('');
    });
    // A word an action changed is tinted for a moment, so the eye finds it.
    const k = pulse(at, b.swap, b.swap + 1.6, 0.3);
    [...$('things').children].forEach((li, i) => { li.style.background = b.changed[i] && k ? `color-mix(in srgb, var(--ink) ${Math.round(9 * k)}%, transparent)` : ''; });
  }

  // ---------- The choice ----------
  if (choice) {
    const view = S.choice.recommend || S.choice.because;
    const pick = S.directions.find((d) => d.id === S.choice.recommend);
    $('choice').innerHTML = `<p class="lead" data-row="0">${esc(S.choice.question)}</p><div class="cards">${proposals.map((d) => `<div>
      <h3 data-row="0">${esc(d.title)}</h3><p class="axis" data-row="0">${esc(d.axis)}</p>
      <dl>${[[L.wins, d.wins], [L.costs, d.costs], [L.tryIt, d.try]].map(([label, text], i) => (text ? `<div data-row="${i + 1}"><dt>${esc(label)}</dt><dd>${esc(text)}</dd></div>` : '')).join('')}</dl></div>`).join('')}</div>
      ${view ? `<p class="view" data-row="4"><b>${esc(L.view)}</b>${pick ? `${esc(pick.title)} (${esc(L.recommended)}). ` : ''}${esc(S.choice.because)}</p>` : ''}`;
  }
  const rows = [...document.querySelectorAll('#choice [data-row]')];

  // ---------- A frame ----------
  window.seek = (at) => {
    now = at;
    const inChoice = choice && at >= choice.start;
    const b = beatAt(inChoice ? choice.start - 1e-3 : at), c = b.chapter, on = shown(b, at);
    const pic = pictureAt(b, at);
    for (const f of pictures) f.style.visibility = f === pic && !inChoice ? 'visible' : 'hidden';
    const v = viewAt(at), k = WIN.w / v.w;
    frames.style.transform = `translate(${-v.x * k}px, ${-v.y * k}px) scale(${k})`;
    const m = maskAt(at);
    frames.style.clipPath = `inset(${m.y}px ${VW - m.x - m.w}px ${VH - m.y - m.h}px ${m.x}px round 6px)`;
    // Where the frame's document can be reached (a render from disk), its
    // animations are held to t; on a page they run by the clock.
    try { for (const a of pic.contentDocument.getAnimations()) { const end = a.effect.getComputedTiming().endTime; a.pause(); a.currentTime = Number.isFinite(end) ? end : at * 1000; } } catch { /* another origin */ }
    panel(at, c, on);
    // A new direction comes in from blank, so it reads as another take of the same situation.
    const enter = c.start ? span(at, c.start, c.start + 0.35) : 1, leave = inChoice ? 1 - span(at, choice.start, choice.start + 0.4) : 1;
    win.style.opacity = who.style.opacity = String(Math.min(enter, leave));
    $('panel').style.opacity = String(Math.min(c.firstOfMoment ? enter : 1, leave));
    const act = b.act?.rect && at >= b.swap - 0.35 && at < b.swap ? b.act.rect : null;
    if (act) { const [x, y] = onStage(act.x, act.y, at); Object.assign(press.style, { left: `${x - WIN.x - 5}px`, top: `${y - WIN.y - 5}px`, width: `${act.w * k + 4}px`, height: `${act.h * k + 4}px` }); }
    press.style.opacity = act ? '1' : '0';
    if (stops.length) Kit.pointer(at, stops, inChoice ? [0, 0] : pointing);
    if (choice) {
      const fade = span(at, choice.start + 0.3, choice.start + 0.8);
      $('choice').style.opacity = String(inChoice ? fade : 0);
      $('choice').style.visibility = inChoice ? '' : 'hidden';
      for (const r of rows) { const from = choice.start + 0.7 + r.dataset.row * STEP, p = ease.out(span(at, from, from + 0.5)); r.style.opacity = String(p); r.style.transform = `translateY(${(1 - p) * 14}px)`; }
    }
    Kit.captions(at, CAPTIONS);
  };

  window.DURATION = DURATION;
  window.FPS = 60;
  window.CHAPTERS = CHAPTERS;
  window.CAPTIONS = CAPTIONS;
  // The words of the frame a page puts round the video, in the story's language.
  window.FRAME_WORDS = { lang: S.lang, play: L.play, pause: L.pause, full: L.full, exitFull: L.exitFull, position: L.position, title: S.title };
  // Themes, for the packer and a page that follows its reader's.
  window.THEMES = S.themes;
  window.setTheme = (name) => { if (THEMES.includes(name)) { theme = name; build(name); document.documentElement.dataset.theme = name; } };
  // The video ends where its story ends, so a page holds that instead of starting over.
  window.LOOP = false;
  // The frame that stands for the video before it plays: an end picture when
  // there is one, otherwise the first take with its caption up.
  window.POSTER = choice ? +choice.shown.toFixed(2) : +(S.chapters[0].start + 1.5).toFixed(2);
  // The names in the side column, as places in the picture that lead to a
  // time, for a page that lets them be pressed; and as words for a page that
  // sets them in its own type.
  const spots = () => [...$('strip').children].map((li, i) => { const r = li.getBoundingClientRect(), s = $('stage').getBoundingClientRect(), k = 1920 / s.width; return { label: S.directions[i].title, t: firstStart[i], x: (r.left - s.left) * k, y: (r.top - s.top) * k, w: 560, h: r.height * k }; }).filter((h) => h.t != null);
  window.ready = Promise.all([document.fonts.ready, ...loads]).then(() => { window.seek(0); window.HOTSPOTS = spots(); });
})();
