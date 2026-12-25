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
(`?v=2`); a theme chosen by address is captured the same way. A state is
reached by clicking as a person would, or opened directly where `prototype`
gave the moment an address. A moment opened that way has to be as live as one
reached by hand, because the page sends the viewer there to try it.

## The story

One file holds everything said and shown. The comments in
`example/story.mjs` are its format: the directions, the moments, for each
direction in a moment the beats (what a person does or waits for, the
caption, the state words, the part to look at closer), and the closing
choice. No times are written.

The scene that plays a story assumes a shape: moments in the story's order
and, inside each, the directions it names in theirs; one prototype window
with a side panel; captions timed to reading; an optional closing picture of
one card per direction with up to three rows. A moment may name one
direction, some, or tell something once for all, so most orders can be
written as a story, and state words, card rows and the maker's view are each
left out by not writing them. Anything else is done in the scene's own three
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
node $P/scripts/page.mjs scene/ <prototype.html or its address> out/page/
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

## The page

`scripts/page.mjs` makes what the chooser gets: the video with a chapter for
each direction in each moment, the closing cards and, under 760 px, the
captions and state words in the page's own type, and the live prototype with
a button for each direction that opens it where the video is. It takes the
round as one self-contained HTML file, copied beside the page so that the two
travel as a directory, or as an address the chooser can reach. Where the page
has to be a single file that frames no address, as in an app's sandboxed
view, `--inline` carries the prototype inside it; a prototype held that way
has no address, so each take then names the `call` that reaches it. The MP4
is for where a page cannot go, and the picker's address goes with it.

## Afterwards

The story and scene live with the round's sources; renders stay out of
version control. A next round usually keeps the situations and the things
whose states are named, since those are the round's real questions, so its
story starts from this one, and a direction that carries over keeps its name
and colour (`hue`). When a direction is chosen, its state words are a short
statement of the behaviour that was agreed and belong in the hand-off to
whoever builds it, before `prototype` clears the prototype surface and the
story with it.
