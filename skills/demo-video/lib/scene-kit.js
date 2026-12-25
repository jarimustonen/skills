// scene-kit.js: what a scene that shows a product's own UI keeps needing.
// Every function draws from t alone, so a frame comes out the same whatever
// was drawn before it; that is what lets a renderer take frames in any order.
//
// Load it before the scene's own script. The scene's picture is #stage
// (1920 x 1080); what the camera moves is #world inside it; the caption band
// and anything else that stays put sit in #stage beside #world.
window.Kit = (() => {
  const FRAME = { w: 1920, h: 1080 };
  const unit = (x) => Math.min(1, Math.max(0, x));
  const mix = (a, b, p) => a + (b - a) * p;
  // How far t is through [from, to], as 0..1.
  const span = (t, from, to) => unit((t - from) / (to - from));
  // 1 while t is in [from, to], rising and falling over `fade` seconds inside it.
  const pulse = (t, from, to, fade = 0.2) => unit(Math.min((t - from) / fade, (to - t) / fade));
  const ease = {
    out: (p) => 1 - (1 - unit(p)) ** 3,
    inOut: (p) => { p = unit(p); return p < 0.5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2; },
    // A cosine: half the top speed of inOut. A camera on inOut reads as a jump.
    soft: (p) => (1 - Math.cos(Math.PI * unit(p))) / 2,
  };
  const typed = (text, t, from, to) => text.slice(0, Math.round(text.length * span(t, from, to)));
  const world = () => document.getElementById('world');
  const stage = () => document.getElementById('stage');

  // An element's box in #world's own pixels, at any zoom. An element that is
  // not laid out (display: none) measures as an empty box at the origin, and a
  // camera aimed at that swings to the top-left corner; pass `or`, an element
  // that is there, for anything that appears later.
  function box(el, or) {
    const w = world(), k = new DOMMatrix(getComputedStyle(w).transform).a || 1;
    const o = w.getBoundingClientRect(), r = el.getBoundingClientRect();
    if (!r.width && !r.height && or) return box(or);
    return { x: (r.left - o.left) / k, y: (r.top - o.top) / k, w: r.width / k, h: r.height / k };
  }
  const grown = (r, by, byY = by) => ({ x: r.x - by, y: r.y - byY, w: r.w + 2 * by, h: r.h + 2 * byY });
  const point = (el, fx = 0.5, fy = 0.5) => () => { const r = box(typeof el === 'function' ? el() : el); return [r.x + r.w * fx, r.y + r.h * fy]; };

  // ---------- Views: what the camera shows ----------
  // A view is the part of #world that fills the frame: {x, y, w, h} with the
  // frame's shape. `band` is the height in frame pixels kept clear at the
  // bottom for the caption, so the subject sits in what is left above it.
  const view = {
    // The whole of r, as large as it fits above the band.
    whole(r, { band = 0, pad = 0 } = {}) {
      r = grown(r, pad);
      const k = Math.min(FRAME.w / r.w, (FRAME.h - band) / r.h), w = FRAME.w / k, h = FRAME.h / k;
      return { x: r.x + r.w / 2 - w / 2, y: r.y + r.h / 2 - (FRAME.h - band) / k / 2, w, h };
    },
    // `width` world pixels across, centred on r and kept inside `within`, so a
    // move never shows empty stage and a shot of a window with side columns can
    // take the window's whole width instead of cutting through a word.
    // `rest` 'bottom' puts r's lower edge just above the band, for content that
    // grows downward (a terminal, a chat), where centring would hide the newest
    // line under the caption.
    around(r, { width, within, band = 0, rest = 'centre', gap = 16 } = {}) {
      const k = FRAME.w / width, h = FRAME.h / k, clear = (FRAME.h - band) / k;
      let x = r.x + r.w / 2 - width / 2, y = rest === 'bottom' ? r.y + r.h + gap - clear : r.y + r.h / 2 - clear / 2;
      if (within) {
        const fitIn = (p, size, lo, len) => (size >= len ? lo + len / 2 - size / 2 : Math.min(Math.max(p, lo), lo + len - size));
        x = fitIn(x, width, within.x, within.w);
        y = fitIn(y, clear, within.y, within.h);
      }
      return { x, y, w: width, h };
    },
  };

  // ---------- The camera: one move at a time ----------
  // camera({ shots: { name: () => view }, moves: [{ at, over, shot }] }) gives
  // a function of t. Shots are measured when drawn, so they follow the layout.
  // One move at a time: a move that starts before the one before it has ended
  // begins from a place the picture never was, and the picture jumps.
  // check-camera.mjs reads window.CAMERA and window.__view, both set here.
  function camera({ shots, moves, easing = ease.soft }) {
    window.CAMERA = { shots, moves };
    return (t) => {
      let i = 0;
      moves.forEach((m, k) => { if (t >= m.at) i = k; });
      const m = moves[i], to = shots[m.shot]();
      let v = to, label = m.shot;
      if (i > 0 && m.over && t < m.at + m.over) {
        const from = shots[moves[i - 1].shot](), p = easing((t - m.at) / m.over);
        // Width changes by ratio, so a zoom looks even from start to end.
        const w = from.w * (to.w / from.w) ** p, h = w * FRAME.h / FRAME.w;
        v = { x: mix(from.x + from.w / 2, to.x + to.w / 2, p) - w / 2, y: mix(from.y + from.h / 2, to.y + to.h / 2, p) - h / 2, w, h };
        label = `${moves[i - 1].shot} → ${m.shot}`;
      }
      const k = FRAME.w / v.w;
      world().style.transformOrigin = '0 0';
      world().style.transform = `translate(${-v.x * k}px, ${-v.y * k}px) scale(${k})`;
      window.__view = { ...v, zoom: k, shot: label };
      return window.__view;
    };
  }

  // ---------- The product's own CSS animations ----------
  // They would run by the wall clock; held at t they belong to the frame.
  // (Transitions are switched off in scene-kit.css for the same reason.) This
  // suits what loops, a spinner or a pulse. An animation that plays once when
  // something appears would be measured from the video's start, not from the
  // appearance, so draw an entrance from t yourself, as arrive() does.
  function holdAnimations(t, root = document) {
    for (const a of root.getAnimations()) { a.pause(); a.currentTime = t * 1000; }
  }

  // ---------- Things that arrive ----------
  // el takes no room before `at`, opens to its own height over `over`, and
  // from `until` closes over `out`. Returns how far in it is, 0..1.
  function arrive(el, t, at, { over = 0.45, until = Infinity, out = 0.3 } = {}) {
    const p = t < at ? 0 : t >= until ? 1 - ease.inOut(span(t, until, until + out)) : ease.out(span(t, at, at + over));
    el.style.display = p > 0 ? '' : 'none';
    const partly = p > 0 && p < 1;
    el.style.overflow = partly ? 'hidden' : '';
    el.style.height = '';
    if (partly) el.style.height = `${el.scrollHeight * p}px`;
    el.style.opacity = partly ? String(unit(p * 1.4)) : '';
    return p;
  }
  // Keeps the end of `list` in sight inside `frame`, as a chat does.
  function pinToEnd(frame, list) {
    list.style.transform = '';
    const over = list.offsetHeight - frame.clientHeight;
    list.style.transform = over > 0 ? `translateY(${-over}px)` : '';
  }

  // ---------- The pointer ----------
  // pointer(t, [{ at, to, click }], shown): `to` is [x, y] in world pixels or
  // a function giving them (point(el) follows an element as the layout moves).
  // It glides from stop to stop, arriving at each stop's time, and rings where
  // `click` is set. `shown` is [from, to] or a list of such spans.
  const ARROW = '<svg viewBox="0 0 24 24"><path d="M5 3 19 11 12.6 12.7 10 19Z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  function pointer(t, stops, shown = [0, Infinity]) {
    let el = document.getElementById('pointer');
    if (!el) { el = document.createElement('div'); el.id = 'pointer'; el.innerHTML = `<i></i>${ARROW}`; world().append(el); }
    const where = (s) => (typeof s.to === 'function' ? s.to() : s.to);
    let i = 0;
    stops.forEach((s, k) => { if (t >= s.at) i = k; });
    let [x, y] = where(stops[i]);
    const next = stops[i + 1];
    if (next) { const p = ease.inOut(span(t, stops[i].at, next.at)), [nx, ny] = where(next); x = mix(x, nx, p); y = mix(y, ny, p); }
    // One size on screen whatever the zoom.
    el.style.transform = `translate(${x}px, ${y}px) scale(${1.25 / (window.__view?.zoom ?? 1)})`;
    const spans = Array.isArray(shown[0]) ? shown : [shown];
    el.style.opacity = String(Math.max(...spans.map(([a, b]) => pulse(t, a, b, 0.25))));
    const last = stops.filter((s) => s.click && s.at <= t).pop(), ring = el.firstChild, p = last ? span(t, last.at, last.at + 0.45) : 1;
    ring.style.opacity = String((1 - p) * 0.9);
    ring.style.transform = `scale(${0.6 + p * 0.9})`;
  }

  // ---------- The caption band ----------
  // list: [[start, end, html]], one at a time. Keep the list on
  // window.CAPTIONS, where check-captions.mjs reads it.
  const CAPTION_FADE = 0.2;
  window.CAPTION_FADE = CAPTION_FADE;
  function captions(t, list) {
    let el = document.getElementById('caption');
    if (!el) { el = document.createElement('div'); el.id = 'caption'; stage().append(el); }
    const now = list.find(([a, b]) => t >= a && t < b);
    if (now && el.dataset.at !== String(now[0])) { el.innerHTML = now[2]; el.dataset.at = String(now[0]); }
    el.style.opacity = String(now ? pulse(t, now[0], now[1], CAPTION_FADE) : 0);
  }

  return { FRAME, unit, mix, span, pulse, ease, typed, box, grown, point, view, camera, holdAnimations, arrive, pinToEnd, pointer, captions };
})();
