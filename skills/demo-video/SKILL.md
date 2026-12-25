---
name: demo-video
description: Make a short video that shows what a product does, from the product's own UI, as an HTML scene that can draw any moment; render it to stills and MP4, revise it over feedback rounds, and put it on a web page as a live scene behind a poster with play, chapters and full screen. Carries the renderer, what a demo may claim, the caption, camera and word checks, and the embed frame. Use for "make a demo video", feedback on one given as timecodes, or embedding a demo on a page. Not for screen recordings, a slide deck, or a video that compares prototype directions (prototype-video).
---

# Demo videos

A demo video shows one thing a product does, so that someone who has never
seen the product understands what they could do with it. It is watched on a
web page, beside the heading and text that introduce the feature, by a reader
who chose to press play and will leave when it stops telling them something.
It goes out under the product's name, so everything in it is true of the
product as it ships. What to show and how long to take are yours to settle
from what the feature needs; what it may claim is not.

The video is a scene: one HTML page that draws any moment when asked. The
whole contract is `window.DURATION` in seconds and `window.seek(t)`, which
draws moment `t` from `t` alone on a 1920 × 1080 `#stage`; optional
`window.ready`, `FPS`, `CHAPTERS` and `CAPTIONS` are described where they are
used. Because a frame depends on nothing but `t`, the same page gives stills
to look at, an MP4, a reviewer's player and a live copy for a web page.
`scripts/render.mjs` makes the first three; its header has the commands.

## What it may claim

A demo is a claim about the product, and viewers take every screen state and
caption as one. So the scene uses the product's own markup and CSS, linked or
vendored, and shows only features that exist. Each caption and screen state
is traced to the code that makes it true, and the storyboard names that code,
so whoever changes the caption later knows what it rested on. The storyboard
is `storyboard.md` beside the scene, committed with it: the video's audience
and rules, each caption with its time, what the viewer sees, and what each
claim rests on.

A claim that is not quite true is narrowed until it is. "Your paste is typed
as keystrokes and never passes through the server's clipboard" can be read
off the code. "The AI never sees your password" cannot, if any other command
can read the field. Claims about security and privacy deserve the most
suspicion, because viewers act on them.

Simplifying is fine (a detail left closed, a wait shortened), and the
storyboard says where the video does it. When the product itself looks wrong
in the video, such as a spacing bug, that is a product fix to propose
separately; the video keeps showing the product that exists. Where the scene
lays pieces out itself, as with cards arriving in a feed, the gaps come from
the product's CSS, measured in a browser, because eyeballed spacing is a
quiet way of drawing a different product.

A command-line product has no markup to reuse, so the same idea lands on its
output: every line shown is copied from a real run of the commands shown.
The terminal's look comes from the product's website CSS, or a plain terminal
theme when it has none.

## How it reads

**Captions** speak to the viewer in the second person, as possibilities: "You
can take control and sign in." A named person, a he or she, an avatar or a
named colleague in the frame turns the viewer into a spectator of someone
else's day, so the example content's names are neutralised where they show:
the product is run with neutral example data, so that what it prints stays its
own, and an account shown by the UI is a role ("Your account").

The viewer reads a caption while also watching what it describes, so a
caption needs longer than reading alone would; `check-captions.mjs` holds the
formula. It follows that the action is timed to the caption and not the
other way round, that a caption stays the same through the whole of what it
explains, and that a video's length is the sum of what it says: one small
feature has come to about half a minute and five captions, and something that
needs explaining takes what it takes. Past the point where a reader would
stop, say less. A video that
sits on a page under its own heading has no title or end card, because the
page gives the title. A video shared without a page may end on one. The
packer sets `window.LIVE_PAGE`, so one scene source serves both; the starter
shows how.

**The pointer** is on screen whenever a person would be using it. Without it,
presses look like things happening by themselves. It eases between points and
rings where it clicks, and the pressed control lights up just before the
state changes, so the viewer sees the cause before the effect. In a terminal
it appears only for what a person does with a pointer, such as dragging a
file in; commands are typed out from `t` at a speed that can be read.

**A command-line demo** puts the terminal at the centre, and the terminal
tells the whole story by itself, because a viewer cannot follow two places at
once. Each step is one command, shown as a single dim line, and its output
appears about a second after it. The output is the product's, word for word
from a real run; where it is shortened, the cut is marked in the frame and
named in the storyboard. A tool's own chatter in another language than the
audience reads is left out and the storyboard says so. A side panel that
shows what a command changed changes with the terminal line it belongs to,
with no highlights or holds of its own, so that it never asks to be watched
separately.

Every input a command line shows is something the viewer has seen come
about: `claim compute < trip.json` leaves them asking what the file is, so
say first what is being done and from what.

**The camera** follows the subject, one move at a time, and each shot is
measured live from the element it is about. Most camera faults come from that
measurement: an element that is not laid out yet measures as an empty box at
the origin, and a move that starts before the previous one has ended starts
from the wrong place. The kit's comments say how its shots avoid both, and
`check-camera.mjs` finds what slips through. Something that grows or goes
away under a held shot nudges the picture.

Beyond that, a shot's edges fall on the window's edge or on a gap, not
through a word, which in a window with side columns usually means the
window's whole width. Apart from a shot of the whole window to open or close
on, the frame stays inside the product window, so no empty stage shows, and
clear of the caption band. No check sees an edge through a word; stills do. When a wider view is coming, the
camera pulls back before the new content arrives. Content that grows
downward, a terminal or a chat, is framed from its lower edge, or the newest
line ends up under the caption.

On a page the scene plays in a loop unless it sets `window.LOOP = false`, so
its last frame leads back into its first.

**Chapters.** Under the video on the page runs a bar split into the scene's
chapters, each segment as wide as its chapter is long, with the chapter's
name and the time below. Before play it is the video's contents: a reader
sees what the video covers and picks the part they came for. So the chapters
are designed with the storyboard, not left over from it: one per step a
viewer would want to jump to, named in the viewer's words ("Missing receipt",
not `missing`), short enough to read under a segment, and from 0 to the end
without gaps. A chapter too short to pick is of no use on the bar;
`check-live.mjs` says where that is. An end card is not a chapter. They are
the scene's `window.CHAPTERS`, `[{label, start, end}]`.

## The kit and the checks

`lib/scene-kit.js` and `lib/scene-kit.css` carry the above as code: views
that stay inside the window and clear of the caption, the camera, the
pointer, the caption band, the product's looping CSS animations held to `t`,
and items arriving in a feed. Their comments say how each is used.
`templates/scene.html` is a starter on the kit. To start a video, copy it and
`lib/scene-kit.*` into the video's directory in the project the video is for,
and replace the stand-in window with the product's markup. A scene needs
neither: the contract above is all the scripts ask for, though the camera
check reads what the kit publishes.

You cannot watch the video. Stills show the holds
(`render.mjs stills` for a moment, `render.mjs sheet` for the whole video on
one image), and the faults that reviewers notice live between frames. The
checks are how you see those:

```sh
S=<this skill's directory>/scripts
node $S/check-captions.mjs <scene.html>
node $S/check-camera.mjs <scene.html>
node $S/check-words.mjs --words <names in the example content> <scene.html>
```

Each script's header says what it reads and which findings are notes rather
than faults. A check gives a time, and a still at that time shows what is
wrong there; the cause is often earlier, since a jump at one frame is usually
a shot measured too soon.

## Rounds

The reviewer usually watches files, later, on another machine, and answers
with timecodes ("01 @ 0:13.5: …"). So a round is delivered as files in one
directory, named for the video and written there with explicit output paths:
the MP4 (`render.mjs video`), the player (`render.mjs player`, which shows the
timecode to quote and, being the page's copy, has no end card), and, once the
video is headed for a page, the `embed-page.mjs` page described below, which
shows the video as the page will, chapter bar included. How the directory
reaches the reviewer is the project's to say; ask once if it does not.

Each round costs the reviewer a full viewing, and their attention is the
scarce thing in this work, so the checks run before every round, and where
any reasonable choice would do you make it and say what you chose.

The report says what changed in answer to each note. It includes the caption
table from `check-captions.mjs`, so timing can be judged without a stopwatch,
and the product facts that were checked, with file paths, so a claim can be
verified without repeating the search. Decisions go into the storyboard as
the video's rules as they now stand. The next round starts from the
storyboard, and a log of rounds would leave its reader to work out which
lines are still true.

## To a page

On a page the video runs as the live scene, not as the MP4, so it stays sharp
at any size. The page shows a poster with a play button and the length, and
makes the scene only when the reader presses play. Nothing plays by itself: a
demo is something a reader chooses to watch, not ambient motion, and a reader
who never plays loads nothing. The chapter bar sits under the video from the
first view.

```sh
node $S/render.mjs video <scene.html> out/<name>.mp4
node $S/render.mjs stills <scene.html> <t> --out out                     # out/still-<t>.png, t as 012.50
node $S/pack-live.mjs <scene.html> out/<name>-live.html --poster <t> [--themes light,dark]
node $S/check-live.mjs out/<name>-live.html --poster <t> [--themes light,dark]
$S/web-encode.sh out/<name>.mp4 out/still-<t>.png out <name>           # web MP4 + poster jpg/webp
node $S/embed-page.mjs out/demo.html out/<name>-live.html:out/<name>-poster.webp:<caption>
node $S/chapters.mjs out/<name>-live.html > <site>/demo-<name>.json    # a site with its own frame
```

`<t>` is one moment used three times: the poster image, the frame the scene
holds under reduced motion, and what `check-live.mjs` expects there. Pick a
frame that explains the video by itself, caption included.

`pack-live.mjs` writes the scene as one file that loads nothing from outside.
Its header says what it inlines; anything else stays a reference, and the
file then works from disk beside its sources and fails on the page.
`check-live.mjs` is how you find out: it runs the file the way a strict host
does, draws every part of it once, and fails on anything that host refused;
it also tests the chapters and the seeking the bar relies on. Images decide
the file's size, which the packer prints.

The web MP4 is for places that cannot run a scene, such as mail or chat.
`embed-page.mjs` builds a self-contained page with the frame and its chapter
bar, for review or for a host that refuses framed addresses; with `--view`
the page is the video alone, in its reader's theme. A site that
draws the frame itself has its own copy of `templates/embed/` and gets the
chapters and length from `chapters.mjs` into its build, run again whenever
the scene's times change, since a stale list puts the segments in the wrong
places. Its markup is what `embed-page.mjs` writes; the live file framed bare
would play by itself. A product with a dark theme gets one live file for both themes with
`--themes`, and a poster per theme.

The messages between page and scene, how the frame behaves and why, themes,
and hosts with a strict CSP are in `references/embed.md`.

The checks cover what a script can know. How the page behaves where it lands
is found only there, so before a page goes out, open it the way its reader
will, in the same host, sandbox and themes, and press every control.

## What the scripts need

Node 18 or later, Playwright with a Chromium-family browser, and `ffmpeg` on
PATH for the MP4, the sheet and the web copies. `scripts/_browser.mjs` says
how Playwright and the browser are found. If Playwright is not installed
where you work, install it in a scratch directory and point `PLAYWRIGHT` at
it, since one installed in the skill's directory would travel with the skill.

Scene sources belong in the project the video is for; renders and stills go
to scratch or an ignored directory, since version control would carry them
for good.
