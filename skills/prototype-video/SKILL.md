---
name: prototype-video
description: Present a finished prototype round as a short video that shows the same situations in every direction, from the working prototype's own markup, and ends on the choice; delivered on one page with the live picker, so the viewer can go from any chapter to trying that direction. Use when a prototype round should be presented or explained as a video, or a brief asks for a prototype round with a video. Builds on prototype (the round) and demo-video (the scene, renderer and page). Not for making the round itself, and not for a demo of a shipped feature (demo-video).
---

# A prototype round as a video

A prototype round ends in a picker and a choice that belongs to someone else.
That person often opens it later, between other things, perhaps on a phone,
where flipping between three live pages and clicking the way to the
interesting state of each is slow, and where it is easy to judge the first
screen of each direction and never reach the moment where they differ. The
video does that walking for them. Watched once, it leaves the viewer either
able to choose, or knowing which direction to try with their own hands and
what to look for there.

The round is made as `prototype` says and the video as `demo-video` says;
read both. This skill has what a video that presents alternatives needs on
top of them, and it departs from `demo-video` where a comparison differs from
a demo: what is shown is true of the prototype as it runs, not of a shipped
product; captions say what happens ("You press Delete") where a demo offers a
possibility; it runs to minutes; and it ends on a picture that is a chapter,
holds, and does not loop. Its scripts use `demo-video`'s renderer and kit and
find them beside this skill, or at `--video-skill <dir>`.

The video comes after the round is verified and before `prototype`'s
hand-off, and goes out with it.

## When a video earns its place

A video is good at behaviour: what happens to something, in what order, in
situations a person would have to set up to see. It is poor at feel. Motion,
weight, density at a glance and how a control answers the hand are judged in
the picker and nowhere else. So make the video when the directions part in
what they do over a few steps or in the awkward cases, and when the person
choosing will come to it later. Leave it out, and say why in the hand-off,
when the directions differ in look or motion alone (the picker shows that in
seconds and a video would only describe it), when one still of each tells the
difference, or when the chooser is at the keyboard now and will riff at once.
A brief that asks for the video outright gets one; if it looks like one of
these cases, say so in the hand-off beside it.

## What the viewer needs

**The same situations in every direction.** Each direction shown at its best
is three advertisements, and the viewer has to work out what was left out of
each. Choose the two or three situations in which the directions really
differ, including the one each handles worst, and show every direction from
the same starting state in each. The order is situation by situation, the
directions one after another inside it, because a difference is seen when one
thing changes and the rest stays. Going direction by direction suits only
directions that share no moments, and then the video says so. A situation
that looks the same in all directions is not repeated: cut it, or, when the
viewer needs it to understand what is being chosen, tell it once as a take
marked as the same in every direction, before the takes that differ. When the round replaces
something that exists and the prototype can show it, how it works today is
the first take of a situation, marked as today.

**Telling the directions apart.** A viewer keeps three unfamiliar things
apart only if each has one name, one number and one colour that never
change, shown beside the picture all the time, in one order. Use the
picker's names and order, so the number on screen is the key to press later.

**The difference as a word.** The picture shows what a person would see; it
does not say what became of the things that matter (the message, the job,
the money), and that is usually where directions differ. Beside the
prototype, the scene lists those things, the same ones in every direction,
each with its state as a short word: "asked once", "deleted, can come back",
"runs on the fallback". A word that an action changes is marked for a moment,
and because the rows stay in place from one direction to the next, the words
that differ are read off the same lines. Captions then only say what is
happening, in the second person, and never grade it.

**Honest about what it is.** The frame says throughout that this is a
prototype and not the product. A caption or state word claims only what the
prototype does on screen or what the round's notes decided; what would be
true only once built (speed, what the server does) is said as an assumption
in the choice, or left out. The example content is the round's own, so names
of people that should not be in a video are changed in the prototype before
capturing, where `prototype`'s wish for plausible content and `demo-video`'s
for no named people meet.

**The choice as the last picture.** The video ends on the directions side by
side, each saying the same three things in the same order: when it is the
right one, what it costs, and what to try by hand because a video cannot show
it. The same form and the same time for each is what keeps it from selling.
Your own view, if you have one grounded in how the product is used, comes
after them, marked as the maker's and with its reason; `prototype` keeps the
favourite out of its table for the same reason it is kept out of the chapters
here. If what would decide it is a fact nobody has yet, say that instead.

**Length.** Count about five seconds for each step a direction takes in a
situation, because a caption is read while its picture is watched. Three
directions in two situations of a few steps, with one thing told once and the
choice, come to a little over two minutes, and that is the most a single
viewing carries. When it is longer, cut a situation; shortening
the reading time gives a video that has to be watched twice.

**Reading it.** The prototype is opened at a size you choose and enlarged to
fill its part of the frame, which is about 1230 × 764. The smallest width and
height at which the difference still shows are what make its own words
readable. A real product page still has small text at that size, so a take
opens on the whole page, for the viewer to see where they are, and then a
beat's `look` brings the part that matters closer. What decides the matter is
in the caption and the state words, never only in the prototype's text.

On a phone held upright the frame is a few centimetres wide and nothing in it
can be read. The page therefore sets the same captions and state words in its
own type under the video, following it, so that the picture shows where
things happen and the words below say what. The choice's cards are on the
page in its own type at every width and from the start, the maker's view
folded shut, because they are what the viewer came for and the video's last
picture is the least readable one on a small screen. All of it comes from the
story with nothing more to maintain. A picture that is itself readable upright would
need a scene in portrait, laid out and checked separately; make one only when
the chooser will look nowhere else.

## From a round to a video

The pictures are the prototype itself. `scripts/capture.mjs` opens the
round's page in a browser at each address, does what a person would do, and
at each step takes the page as it stands: its DOM, form values, scroll
positions and every style rule in force. The scene lays those captures out
again in frames of the prototype's own size. Nothing is redrawn, so the
pictures follow the prototype, and a changed prototype is captured again with
one command.

The round's own review chrome is not part of what is being chosen, and in a
picture it covers the page and says again what the video's frame says, so the
picker is left out of the captures and the story lists anything else of that
kind. A close-up is masked to the part it names, because the window's shape
rarely matches the part's and the rest would be a neighbour cut through a
word.

A capture is a still document. It carries no script, so what happens between
two states (a transition, a streaming answer) is a cut with the pointer and a
ring to show the cause, and hover and focus styles are lost. That fits the
division above: what moves is tried by hand, and the last picture says so.
Content in shadow roots, nested frames and stylesheets from another origin is
not carried either; `capture.mjs` says when it met any, and then the stills
are compared with the prototype before anything else.

The story is one file. `example/story.mjs` is a complete one for the small
round in `example/prototype.html`, and its comments are the format: the
directions, the situations, for each the beats (what a person does or waits
for, the caption, the state words), and the choice. No times are written; a
beat lasts as long as its caption takes to read.

```sh
P=<this skill's directory>   V=<demo-video's directory>/scripts
node $P/scripts/capture.mjs story.mjs scene/          # the scene: scene/scene.html
node $V/render.mjs sheet scene/scene.html --every 4   # look at it
node $V/check-captions.mjs scene/scene.html
node $V/check-words.mjs --words <names that must not show> scene/scene.html
node $V/render.mjs video scene/scene.html out/round.mp4
node $P/scripts/page.mjs scene/ <prototype.html or its address> out/page/
```

`scene/` is one video's scene. `scene.html`, `scene.css` and `scene.js` are
written once and are then yours to edit; `shots.js` is written on every
capture, so words are changed in the story. The camera check has nothing to
read here, since the scene has no camera. Look at the
sheet and at full stills of each situation before sending anything: you are
checking that the state words are true of the picture beside them, that the
same thing has the same name in every direction, and that a viewer who reads
only the side panel and the captions would still get the difference.

## What the round has to offer

Capturing needs each direction to have an address, which the picker gives
(`?v=2`), and it reaches a state by clicking as a person would. A theme chosen
by address (`&theme=dark`) is captured the same way; the frame around the
picture keeps its own plain look. A situation
several steps deep is better opened directly, which is why `prototype` asks
for the moments worth judging to have addresses too. A moment opened that way
has to be as live as one reached by hand, with its timers running, because the
page sends the viewer there to try it.

## One page

`scripts/page.mjs` puts the video and the live picker on one page: the video
on top with its chapter bar, one chapter for each direction in each
situation, and under it the prototype itself. A button for each direction
opens the prototype in the situation the video is showing and pauses the
video. It takes the round as one self-contained HTML file, which it copies
beside the page so that the two are delivered as one directory, or as an
address the chooser can reach, for a round that lives on a dev server. Where
the page has to be a single file that frames no address, as inside an app's
sandboxed view, `--inline` carries the prototype in the page; a page held
that way has no address of its own, so each take then names the `call` that
reaches it. That page is what the chooser gets. The MP4 is for where a page cannot go, such as
a message, and then the picker's address goes with it.

## The next round

The story and the scene directory live with the round's sources, and renders
stay out of version control as `demo-video` says. A following round changes
the directions and keeps most of the rest: the situations and the things
whose states are named are the round's real questions and usually survive, so
the next story starts from this one, and a direction that carries over keeps
its name and colour (`hue` in the story) so that the two videos can be
compared. When a direction is chosen, the story's state words for it are a
short statement of the behaviour that was agreed. They go into the hand-off to
whoever builds it before `prototype` deletes the prototype surface, and the
story, scene and delivered page go with that surface.
