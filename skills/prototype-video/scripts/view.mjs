#!/usr/bin/env node
// Makes what the chooser gets: the video as one self-contained page.
//
//   node view.mjs <scene-dir> <out.html> [--video-skill <dir>]
//
// <scene-dir> is what capture.mjs wrote. The page is the video and nothing
// else (the video skill's embed-page.mjs --view): it fills the page, follows
// the reader's theme when the round was captured in several, and has the
// chapter bar under it. The packed video is first run through the video
// skill's check-live.mjs, since a file that a strict host would refuse is
// found out there. What no script can tell is how the page behaves where it
// will be opened; open it there.
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const here = dirname(fileURLToPath(import.meta.url));
const { values: opt, positionals: [sceneDir, out] } = parseArgs({ allowPositionals: true, options: { 'video-skill': { type: 'string' } } });
if (!sceneDir || !out) { console.error('usage: node view.mjs <scene-dir> <out.html> [--video-skill <dir>]'); process.exit(2); }
const video = resolve(opt['video-skill'] || process.env.DEMO_VIDEO_SKILL || join(here, '../../demo-video'));
if (!existsSync(join(video, 'scripts/pack-live.mjs'))) { console.error(`view: the video skill is not at ${video}; pass --video-skill <its directory>`); process.exit(1); }
const { pack } = await import(pathToFileURL(join(video, 'scripts/pack-live.mjs')).href);
const { launch, openScene } = await import(pathToFileURL(join(video, 'scripts/_browser.mjs')).href);
const run = (script, args) => spawnSync(process.execPath, [join(video, 'scripts', script), ...args], { encoding: 'utf8' });

const scene = join(sceneDir, 'scene.html'), work = mkdtempSync(join(tmpdir(), 'view-'));
const browser = await launch();
const page = await openScene(browser, scene);
const { poster, themes } = await page.evaluate(() => ({ poster: window.POSTER ?? 0, themes: window.THEMES ?? [] }));
// A poster in each theme, so the page shows the right one before it plays.
const posters = [];
for (const name of themes.length ? themes : [null]) {
  if (name) await page.evaluate((n) => window.setTheme(n), name);
  await page.evaluate((t) => window.seek(t), poster);
  posters.push(join(work, `poster-${name ?? 'one'}.jpg`));
  await page.screenshot({ path: posters.at(-1), type: 'jpeg', quality: 85 });
}
await browser.close();
const themed = themes.length > 1 ? ['--themes', themes.join(',')] : [];
writeFileSync(join(work, 'live.html'), pack(scene, { posterAt: poster, themes: themes.length > 1 ? themes : [] }));
const checked = run('check-live.mjs', [join(work, 'live.html'), '--poster', String(poster), ...themed]);
if (checked.status !== 0) { console.error(`${checked.stdout}${checked.stderr}\nview: the packed video did not pass check-live.mjs; nothing was written`); rmSync(work, { recursive: true, force: true }); process.exit(1); }
mkdirSync(dirname(resolve(out)), { recursive: true });
const built = run('embed-page.mjs', ['--view', out, `${join(work, 'live.html')}:${posters.join(',')}`]);
rmSync(work, { recursive: true, force: true });
if (built.status !== 0) { console.error(built.stdout + built.stderr); process.exit(1); }
console.log(`${built.stdout.trim()}; ${themes.length > 1 ? `themes ${themes.join(', ')}; ` : ''}poster from ${poster} s; check-live passed`);
