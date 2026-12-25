#!/usr/bin/env node
// Finds the camera faults that stills between beats miss, because they live
// between two frames:
//
//   overlap   a move starts before the previous one ends; its start is taken
//             from the previous target, so the camera jumps.
//   jump      one frame moves the picture far more than the frames around it:
//             usually a shot measured from an element that appears, goes or
//             changes size at that moment (display: none is a zero box at the
//             world's origin, so the camera heads for the top-left corner).
//   fast      one frame moves the picture more than MAX_PX screen pixels.
//
//   target    a move's target is far from where it was when the move began
//             (more than TARGET_FAULT_PX on screen): typically measured before
//             it was laid out. A smaller shift (something growing under the
//             shot) is printed as a note; look at stills of that move.
//
// Reads what scene-kit.js publishes: window.CAMERA = {shots, moves} from
// Kit.camera, and window.__view = {x, y, w, h, shot} after every seek. A scene
// that moves its picture another way gets only the frame-to-frame checks
// (jump and fast) if it sets window.__view itself, and none if it does not;
// the output says which ran. Prints every move and each fault with its time;
// exits 1 on a fault.
//   node check-camera.mjs <scene.html>...
import { launch, openScene } from './_browser.mjs';

const files = process.argv.slice(2);
if (!files.length) { console.error('usage: node check-camera.mjs <scene.html>...'); process.exit(2); }
// A soft 0.7 s move across the whole frame peaks near 60 px a frame at 60 fps;
// twice that reads as a cut.
const MAX_PX = 120, JUMP_RATIO = 3, JUMP_MIN_PX = 16, TARGET_PX = 40, TARGET_FAULT_PX = 400;

const b = await launch();
let faults = 0;
for (const f of files) {
  const p = await openScene(b, f);
  const r = await p.evaluate(({ TARGET_PX }) => {
    const fps = window.FPS || 60, dur = window.DURATION, W = 1920, H = 1080;
    // How far the picture moves on screen from view a to view c: the largest
    // displacement of the frame's corners and centre.
    const moved = (a, c) => Math.max(...[[0, 0], [1, 0], [0, 1], [1, 1], [.5, .5]].map(([u, v]) => {
      const wx = a.x + u * a.w, wy = a.y + v * a.h;
      return Math.hypot((wx - c.x) / c.w * W - u * W, (wy - c.y) / c.h * H - v * H);
    }));
    window.seek(0);
    const out = { moves: [], overlap: [], target: [], d: [], frames: [], views: !!window.__view };
    if (!out.views) return out;
    const frames = [];
    for (let i = 0; i <= Math.round(dur * fps); i++) { window.seek(i / fps); frames.push({ t: i / fps, ...window.__view }); }
    out.d = frames.map((c, i) => (i ? moved(frames[i - 1], c) : 0));
    out.frames = frames.map((c) => [c.t, c.shot ?? '']);
    const cam = window.CAMERA;
    if (cam && Array.isArray(cam.moves)) {
      cam.moves.forEach(({ at, over = 0, shot }, i) => {
        out.moves.push([at, over, shot]);
        const next = cam.moves[i + 1];
        if (i && next && at + over > next.at + 1e-6) out.overlap.push([at, over, shot, next.at, next.shot]);
        if (i && over > 0 && cam.shots?.[shot]) {
          window.seek(at); const a = cam.shots[shot]();
          window.seek(Math.min(at + over, dur) - 1e-3); const z = cam.shots[shot]();
          const m = moved(a, z);
          if (m > TARGET_PX) out.target.push([at, shot, Math.round(m)]);
        }
      });
    }
    return out;
  }, { TARGET_PX });
  console.log(`\n${f}`);
  if (!r.views) console.log('  (the scene sets no window.__view: nothing could be checked)');
  else if (!r.moves.length) console.log('  (no window.CAMERA: only the frame-to-frame checks ran)');
  for (const [s, l, shot] of r.moves) console.log(`  move ${s.toFixed(2)}–${(s + l).toFixed(2)} s → ${shot}`);
  const say = (kind, msg) => { faults++; console.log(`  ${kind.padEnd(7)} ${msg}`); };
  for (const [s, l, shot, n, nshot] of r.overlap) say('overlap', `${s.toFixed(2)} s → ${shot} runs to ${(s + l).toFixed(2)} s, but → ${nshot} starts at ${n.toFixed(2)} s`);
  for (const [s, shot, m] of r.target) {
    if (m > TARGET_FAULT_PX) say('target', `${s.toFixed(2)} s → ${shot}: the target moves ${m} px during the move (measured before it was laid out?)`);
    else console.log(`  note    ${s.toFixed(2)} s → ${shot}: the target moves ${m} px during the move`);
  }
  // Consecutive fast frames are one fault, reported as a range with its peak.
  const d = r.d;
  let run = null;
  const flush = () => { if (run) say('fast', `${run.a}–${run.z} s (${run.shot}): up to ${Math.round(run.peak)} px in one frame`); run = null; };
  for (let i = 1; i < d.length; i++) {
    const near = Math.max(d[i - 2] ?? 0, d[i - 1], d[i + 1] ?? 0, d[i + 2] ?? 0);
    const t = r.frames[i][0].toFixed(2), shot = r.frames[i][1];
    if (d[i] > MAX_PX) { if (run) { run.z = t; run.peak = Math.max(run.peak, d[i]); } else run = { a: t, z: t, shot, peak: d[i] }; continue; }
    flush();
    if (d[i] > JUMP_MIN_PX && d[i] > JUMP_RATIO * near) say('jump', `${t} s (${shot}): ${Math.round(d[i])} px in one frame, ${Math.round(near)} px around it`);
  }
  flush();
  await p.close();
}
await b.close();
console.log(faults ? `\n${faults} camera fault(s)` : '\nno camera faults in what could be checked');
process.exit(faults ? 1 : 0);
