# Making a prototype video

The thinking is in `SKILL.md`; this is what is exact, by act. `example/` holds
a small round and its complete story; run it once to see the pieces.

## The pictures are the prototype

`scripts/capture.mjs` opens the round's page in a browser at each address,
does what a person would do, and at every step takes the page as it stands:
its DOM, form values, scroll positions and every style rule in force. The
scene lays those captures out again in frames of the prototype's own size.
Nothing is redrawn, and a changed prototype is captured again with one
command.

A capture is a still document with no script. What happens between two states
is therefore a cut, with the pointer and a ring to show the cause; hover and
focus styles are lost; and content in shadow roots, nested frames and
stylesheets from another origin is not carried, which `capture.mjs` reports
when it meets any. The picker that `prototype` puts on a round is left out of
the pictures, and the story lists anything else shown only for the reviewer,
since it would cover the page and repeat the video's own frame.

Capturing needs each direction to have an address, which the picker gives
(`?v=2`). A state is reached by clicking as a person would, opened directly
where `prototype` gave the moment an address, or reached by a call the round
offers. A round with themes chosen by address is captured in each of them
(`themes` in the story), and the scene then shows the one its page asks for,
with its own frame in a matching tone.

## The story

One file holds everything said and shown. The comments in
`example/story.mjs` are its format: the directions, the moments, for each
direction in a moment the beats (what a person does or waits for, the
caption, the state words, the part to look at closer), and the closing
choice. No times are written.

The scene that plays a story assumes a shape: moments in the story's order
and, inside each, the directions it names in theirs; one prototype window
with a side panel; captions timed to reading; an optional closing picture of
the directions side by side with up to three rows each. A moment may name one
direction, some, or tell something once for all, so most orders can be
written as a story, and state words, the closing picture, its rows and the
maker's view are each left out by not writing them. Anything else is done in the scene's own three
files, which are copied beside the captures once and are then that video's
to edit.

The prototype is opened at a size you choose and enlarged into a window of
about 1230 × 764, so the smallest size at which the difference still shows
gives the largest text. A real product page stays small even so; a beat's
`look` then brings one part closer, masked to that part so that no neighbour
is cut through a word.

## Commands

```sh
P=<this skill's directory>   V=<demo-video's directory>/scripts
node $P/scripts/capture.mjs story.mjs scene/          # the scene: scene/scene.html
node $V/render.mjs sheet scene/scene.html --every 4   # the whole video on one image
node $V/check-captions.mjs scene/scene.html
node $V/check-words.mjs --words <names that must not show> scene/scene.html
node $V/render.mjs video scene/scene.html out/round.mp4
node $P/scripts/view.mjs scene/ out/index.html        # the video as one page
```

The scripts find `demo-video` beside this skill or at `--video-skill <dir>`.
`shots.js` is written on every capture, so words are changed in the story.
The example content is the round's own: a name that should not be in a video
is changed in the prototype before capturing.

You cannot watch the result, so look at the sheet and at full stills of each
moment before anything goes out. What stills are for here is whether each
state word is true of the picture beside it, whether one thing has one name
throughout, and whether someone reading only the captions and the state words
would still get the difference.

## What goes out

`scripts/view.mjs` makes the video as one self-contained page: the frame
fills the page, with play, pause, seeking by chapter and full screen where
the host allows it, and under 760 px the captions in the page's own type.
There is a chapter for each direction in each moment, and a press on a
direction's name in the side column goes to it; on a narrow screen the names
are a line of words under the picture. The page follows its
reader's theme, named in its address by the host (`…#app-theme=dark`) or
else the system's, when the round was captured in several. The MP4 is for
where a page cannot go. The live picker is offered beside the video as its
own thing, at its own address, as `prototype` hands it over.

The scripts check what they can: reading times, forbidden words, and that
the packed file loads nothing a strict host would refuse. They cannot tell
how the result behaves where it lands, and a page that passed every check
has still come out wrong in a dark-themed, sandboxed view. So before it
goes out, open it the way the receiver will, in the same host and sandbox
and in each theme, and press every control it shows.

## Afterwards

The story and scene live with the round's sources; renders stay out of
version control. A next round usually keeps the situations and the things
whose states are named, since those are the round's real questions, so its
story starts from this one, and a direction that carries over keeps its name
and number. When a direction is chosen, its state words are a short
statement of the behaviour that was agreed and belong in the hand-off to
whoever builds it, before `prototype` clears the prototype surface and the
story with it.
