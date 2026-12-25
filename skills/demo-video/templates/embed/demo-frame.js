// The demo frame's script. A figure carries its scene by address (data-demo)
// or inline (data-demo-srcdoc="<id of a <script type="application/json">
// holding the scene's HTML as a JSON string>"), for hosts whose CSP refuses
// framed addresses: srcdoc is not a fetch, so frame-src does not refuse it.
// The frame inherits the host's CSP, so the scene must be self-contained
// (pack-live.mjs).
//
// Markup per demo: what ../../scripts/embed-page.mjs writes (a figure.demo
// holding .demo-box with .demo-poster, .demo-hit, .demo-big with .demo-len,
// and .demo-corner with .demo-toggle and .demo-fs). The scene speaks the
// pack-live.mjs protocol, {scene: 'pause'|'play'|'state'|…} in and
// {scene: 'state', playing, t, duration} back. After every answer the figure
// fires a `demo:time` event with {t, playing, duration}.

// ---------- The live demos ----------
// Every demo starts on its poster with a play button. Play makes the scene's
// iframe (sandboxed to allow-scripts, no same origin, no pointer events, so
// the wheel over it scrolls the page) under the poster and sends it
// {scene: 'play'}. The poster stays on top until the scene's first answer:
// before that the iframe paints a blank page, then the stage at full size
// before it scales, then the scene's state before its first frame, which
// shows as a flash. The scene answers only once it is ready and has drawn its
// first frame; two frames later, so that frame is on the screen, the poster
// fades out (CSS; cut under reduced motion). A scene that never answers is
// shown 4 s after its load. The
// corner button sends 'pause' and 'play', and the frame shows the state the
// scene answers with ({scene: 'state', playing, t, duration}, accepted only
// from that iframe's own window), so play continues from the paused frame.
// Only one demo plays: playing one pauses the one that played, and a demo that
// leaves the screen pauses. Full screen is the frame's own requestFullscreen()
// (Esc is the browser's way out), offered only where the page may go full
// screen. While focus is in a frame, Space or K plays and pauses and F toggles
// full screen.
const canFs = () => !!(document.fullscreenEnabled ?? document.webkitFullscreenEnabled) && !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);
const fsElement = () => document.fullscreenElement || document.webkitFullscreenElement || null;
const demos = [...document.querySelectorAll('[data-demo], [data-demo-srcdoc]')].map((fig) => {
  const box = fig.querySelector('.demo-box'), big = box.querySelector('.demo-big'), toggle = box.querySelector('.demo-toggle'), fsBtn = box.querySelector('.demo-fs');
  const d = { fig, box, frame: null, playing: false, want: false, t: 0, duration: +fig.dataset.dur || 0, chapters: [], segs: [] };
  // The frame's words, from the markup (embed-page.mjs takes them from the scene).
  const words = { play: 'Play the demo', pause: 'Pause the demo', full: 'Full screen', exitFull: 'Exit full screen', position: 'Demo position', ...JSON.parse(fig.dataset.words || '{}') };
  d.words = words;
  const send = (m, extra) => d.frame?.contentWindow?.postMessage({scene: m, ...extra }, '*');
  d.show = () => {
    box.dataset.state = d.playing ? 'playing' : d.frame ? 'paused' : 'idle';
    toggle.setAttribute('aria-label', d.playing ? words.pause : words.play);
  };
  // at: start from that moment (a chapter picked before or during play).
  d.play = (at) => {
    for (const o of demos) if (o !== d && o.want) o.pause();
    d.want = true;
    if (d.frame) { if (at != null) send('seek', { t: at }); return send('play'); }
    const f = (d.frame = document.createElement('iframe'));
    f.className = 'demo-frame'; const theme = document.documentElement.dataset.theme;
    // An inline scene is told the page's theme before it draws anything, so it
    // starts in it (and may prepare only that one); one framed by address gets ?theme=.
    if (fig.dataset.demoSrcdoc) f.srcdoc = JSON.parse(document.getElementById(fig.dataset.demoSrcdoc).textContent).replace(/<head(\s[^>]*)?>/i, (m) => (theme ? `${m}<script>window.START_THEME = ${JSON.stringify(theme)};</` + 'script>' : m)); else f.src = fig.dataset.demo; f.title = box.querySelector('.demo-poster').alt; f.setAttribute('sandbox', 'allow-scripts'); f.tabIndex = -1;
    f.addEventListener('load', () => {
      // A page with a theme says so on <html data-theme>; the scene is told
      // before it plays, and again whenever the page changes it.
      if (document.documentElement.dataset.theme) send('theme', { theme: document.documentElement.dataset.theme });
      if (d.bar) send('follow');
      if (at != null) send('seek', { t: at });
      send(d.want ? 'play' : 'pause');
      setTimeout(d.reveal, 4000); // a scene that never answers still shows
    }, { once: true });
    box.dataset.loading = '';
    // Started from a chapter, the poster is of another moment: it dims until the scene is there.
    box.toggleAttribute('data-sought', at != null);
    box.querySelector('.demo-poster').before(f);
    d.playing = true; // shown as playing until the scene answers
    d.show();
  };
  d.reveal = () => {
    if (!('loading' in box.dataset) || d.revealing) return;
    d.revealing = true;
    requestAnimationFrame(() => requestAnimationFrame(() => delete box.dataset.loading));
  };
  d.pause = () => { d.want = false; if (d.frame) send('pause'); };
  d.toggle = () => (d.want ? d.pause() : d.play());
  d.fs = () => {
    if (!canFs()) return;
    const r = fsElement() === box ? (document.exitFullscreen || document.webkitExitFullscreen).call(document) : (box.requestFullscreen || box.webkitRequestFullscreen).call(box);
    r?.catch?.(() => {}); // refused: the frame stays in the page
  };
  d.answer = (data) => {
    d.playing = !!data.playing; d.t = +data.t || 0; box.dataset.t = String(d.t);
    if (data.duration) { d.duration = +data.duration; box.dataset.duration = String(d.duration); }
    if (d.bar && Array.isArray(data.chapters) && !d.chapters.length) d.build(data.chapters);
    d.show(); d.reveal(); d.progress();
    // For a page that follows the video with something of its own.
    fig.dispatchEvent(new CustomEvent('demo:time', { bubbles: true, detail: { t: d.t, playing: d.playing, duration: d.duration } }));
  };

  // ---------- The chapter bar under the box ----------
  // One segment per chapter, as wide as the chapter is long; the label and
  // time under it. It shows before play too, as the video's contents: picking
  // a chapter starts the demo there. Chapters come from data-chapters (so the
  // bar is there before the scene loads) or from the scene's first state.
  d.bar = fig.querySelector('.demo-chapters');
  const track = d.bar?.querySelector('.demo-track'), tip = d.bar?.querySelector('.demo-tip');
  const clock = (s) => { const n = Math.max(0, Math.floor(s)); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; };
  const chapterAt = (t) => d.chapters.findLast((c) => t >= c.start) || d.chapters[0];
  let shown = '';
  d.build = (list) => {
    d.chapters = list.filter((c) => c.end > c.start);
    if (!d.chapters.length) return;
    d.duration ||= d.chapters.at(-1).end;
    d.segs = d.chapters.map((c) => {
      const el = document.createElement('div');
      el.className = 'demo-seg'; el.style.flex = String(c.end - c.start);
      el.append(document.createElement('i'));
      track.insertBefore(el, tip);
      return el;
    });
    track.setAttribute('aria-valuemax', String(Math.round(d.duration)));
    d.bar.hidden = false;
    d.progress();
  };
  d.progress = () => {
    if (!d.segs.length) return;
    d.segs.forEach((el, i) => {
      const c = d.chapters[i], f = Math.min(1, Math.max(0, (d.t - c.start) / (c.end - c.start))).toFixed(4);
      if (el.firstChild.dataset.f !== f) { el.firstChild.dataset.f = f; el.firstChild.style.setProperty('--f', f); }
    });
    const c = chapterAt(d.t), now = clock(d.t), key = c.label + now;
    if (key === shown) return;
    shown = key;
    d.bar.querySelector('.demo-now').innerHTML = `<b></b> · <span>${now}</span>`;
    d.bar.querySelector('.demo-now b').textContent = c.label;
    d.bar.querySelector('.demo-dur').textContent = clock(d.duration);
    track.setAttribute('aria-valuenow', String(Math.round(d.t)));
    track.setAttribute('aria-valuetext', `${c.label}, ${now}`);
  };
  d.seek = (t) => {
    t = Math.min(Math.max(0, t), Math.max(0, d.duration - 0.05));
    d.t = t; d.progress();
    if (d.frame) send('seek', { t });
  };
  // The segments sit apart, so x picks a segment, then a time within it.
  const trackTime = (e) => {
    let i = d.segs.findIndex((el) => e.clientX <= el.getBoundingClientRect().right);
    if (i < 0) i = d.segs.length - 1;
    const r = d.segs[i].getBoundingClientRect(), c = d.chapters[i];
    return c.start + Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * (c.end - c.start);
  };
  const hover = (e) => {
    d.segs.forEach((el) => el.classList.remove('hover'));
    if (!e || !d.segs.length || e.pointerType === 'touch') { tip.classList.remove('on'); return; }
    const t = trackTime(e), c = chapterAt(t);
    d.segs[d.chapters.indexOf(c)].classList.add('hover');
    tip.innerHTML = '<b></b><span></span>';
    tip.firstChild.textContent = c.label; tip.lastChild.textContent = clock(t);
    // Kept inside the track, so a name near either end is not cut by the page's edge.
    const box = track.getBoundingClientRect(), half = tip.offsetWidth / 2;
    tip.style.left = `${Math.min(Math.max(e.clientX - box.left, half), Math.max(half, box.width - half))}px`;
    tip.classList.add('on');
  };
  if (d.bar) {
    let scrub = null;
    track.setAttribute('aria-label', words.position);
    track.addEventListener('pointermove', (e) => { hover(e); if (scrub) d.seek(trackTime(e)); });
    track.addEventListener('pointerleave', () => hover(null));
    track.addEventListener('pointerdown', (e) => {
      if (!d.segs.length) return;
      e.preventDefault();
      hover(null); // the name is written under the bar once a chapter is picked
      const t = trackTime(e);
      // Before the scene exists a pick starts it there.
      if (!d.frame) { big.hidden = true; d.t = t; d.play(t); toggle.focus({ preventScroll: true }); return; }
      scrub = { resume: d.want };
      track.setPointerCapture(e.pointerId);
      track.classList.add('drag');
      send('pause');
      d.seek(t);
    });
    const end = () => {
      if (!scrub) return;
      track.classList.remove('drag');
      if (scrub.resume) d.play(); else send('state');
      scrub = null;
    };
    track.addEventListener('pointerup', end);
    track.addEventListener('pointercancel', end);
    track.addEventListener('keydown', (e) => {
      const dt = e.key === 'ArrowLeft' ? -5 : e.key === 'ArrowRight' ? 5 : 0;
      if (!dt || !d.segs.length) return;
      e.preventDefault();
      if (!d.frame) { big.hidden = true; d.play(Math.max(0, d.t + dt)); return; }
      d.seek(d.t + dt);
    });
    try { if (fig.dataset.chapters) d.build(JSON.parse(fig.dataset.chapters)); } catch { /* the scene's state brings them */ }
  }
  // A page may send the demo to a moment: fig.dispatchEvent(new CustomEvent('demo:goto', { detail: { t } })).
  fig.addEventListener('demo:goto', (e) => { big.hidden = true; d.t = e.detail.t; d.play(e.detail.t); });
  fig.addEventListener('demo:pause', () => d.pause());
  if (!canFs()) fsBtn.hidden = true;
  big.hidden = false;
  big.addEventListener('click', () => {
    d.play();
    // The big button goes; keep keyboard focus in the frame.
    toggle.focus({ preventScroll: true });
  });
  toggle.addEventListener('click', d.toggle);
  box.querySelector('.demo-hit').addEventListener('click', d.toggle);
  fsBtn.addEventListener('click', d.fs);
  box.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target.closest('button') && (e.key === ' ' || e.key === 'Enter')) return;
    if (e.key === 'k' || e.key === 'K' || e.key === ' ') { e.preventDefault(); d.toggle(); }
    else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && d.frame) { e.preventDefault(); d.seek(d.t + (e.key === 'ArrowLeft' ? -5 : 5)); }
    else if ((e.key === 'f' || e.key === 'F') && canFs()) { e.preventDefault(); d.fs(); }
  });
  d.show();
  return d;
});
if (demos.length) {
  new MutationObserver(() => { for (const d of demos) d.frame?.contentWindow?.postMessage({ scene: 'theme', theme: document.documentElement.dataset.theme }, '*'); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  addEventListener('message', (e) => {
    const d = demos.find((x) => x.frame && e.source === x.frame.contentWindow);
    if (d && e.data && e.data.scene === 'state') d.answer(e.data);
  });
  const onFs = () => {
    const fe = fsElement();
    for (const d of demos) {
      const on = fe === d.box;
      if (on === d.box.hasAttribute('data-fs')) continue;
      d.box.toggleAttribute('data-fs', on);
      d.box.querySelector('.demo-fs').setAttribute('aria-label', on ? d.words.exitFull : d.words.full);
      if (on) d.box.querySelector('.demo-big:not([hidden]), .demo-toggle')?.focus({ preventScroll: true });
    }
    // A demo in full screen is the one that plays; the rest pause.
    const cur = demos.find((d) => d.box === fe);
    if (cur) for (const d of demos) if (d !== cur && d.want) d.pause();
  };
  document.addEventListener('fullscreenchange', onFs);
  document.addEventListener('webkitfullscreenchange', onFs);
  // A playing demo that leaves the screen pauses (not while it fills the screen).
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      const d = demos.find((x) => x.box === e.target);
      if (d.want && e.intersectionRatio < 0.2 && !fsElement()) d.pause();
    }
  }, { threshold: [0, 0.2] });
  for (const d of demos) io.observe(d.box);
}
