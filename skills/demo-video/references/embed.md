# Embedding a live demo in a page

The page runs the scene itself, not a video file, so the demo stays sharp at
any size and pressing play costs only the scene: its markup and fonts, plus every
image it shows, inlined in full. The frame's CSS and script
are in `../templates/embed/` (`demo-frame.css`, `demo-frame.js`), and its
markup is written by `../scripts/embed-page.mjs`. A host that draws the
markup itself, as a site with its own build does, has its own copy of the
frame, and a change to how the frame behaves is owed to every copy.

## The live file's protocol (pack-live.mjs)

The host sends with `iframe.contentWindow.postMessage(msg, '*')`:

| Message | Effect |
| --- | --- |
| `{scene: 'pause'}` | holds the current frame |
| `{scene: 'play'}` | continues from that frame (also from reduced motion's poster frame: the reader asked) |
| `{scene: 'state'}` | asks for the state |
| `{scene: 'seek', t: 12.5}` | draws that moment; a playing scene plays on from it |
| `{scene: 'follow'}` | the sender gets a state on every frame while the scene plays, for a host that draws its own progress bar |
| `{scene: 'host'}` | the host takes the clock for good; pause and play stop working |
| `{scene: 'theme', theme: 'dark'}` | redraws the moment on screen in that theme, playing or paused, without reloading; only in a file packed with `--themes` |

After each pause, play, state, seek, follow or theme, the scene answers the
sender with `{scene: 'state', playing, t, duration}`, plus `chapters`
(`[{label, start, end}]` from the scene's `CHAPTERS`) when it has them, and
`theme` (the current one) and `themes` (the names it knows) in a file packed
with `--themes`. It sends unasked only to a host that sent `follow`, and only
while it plays. An unknown theme name changes nothing, and the answer says
which theme is still on. Messages
sent before the scene is ready are queued in order, so the first answer also
tells the host that the scene has drawn its first frame. A message sent
before the iframe's document has loaded reaches the initial blank document
and is lost, so the host waits for the iframe's `load`. `?host=1` in the
address also takes the clock, and so does the host calling `seek(t)` itself,
which needs same-origin access to the frame.

## Themes

A product with a light and a dark theme draws its scene in either, since the
scene is the product's own CSS. `pack-live.mjs --themes light,dark` makes one
file for both: the first name is the scene's own default, `?theme=dark` in the
address starts it in another before its first frame, and the theme message
switches it at any moment, keeping `t`. The default switch is
`<html data-theme="…">`, which is how the product's tokens switch; a scene
that switches another way defines `window.setTheme(name)`. A page with a
theme choice sends the message to a playing scene when the reader changes
theme, and keeps a poster per theme, because the poster is what most readers
see. The frame does the sending: a page that sets `<html data-theme>` has it
passed to the scene before play and whenever it changes, and `embed-page.mjs
--view` sets it from the page's address or the system. The things a theme should not reach stay in their own colours: a
made-up third-party web page does not follow the reader's theme. The renderer and the checks open a file without a query, so a render or a
check in another theme runs on a copy of the scene with the attribute set.

The host accepts a state only from that iframe's own window
(`e.source === frame.contentWindow`), since any frame can post a message.

## The frame's behaviour, and why

- **Poster first, scene on play.** The iframe is made on the first play, so a
  reader who never plays loads nothing, and the page never starts moving by
  itself.
- **The poster stays until the scene's first answer.** The iframe goes under
  the poster. Before the scene is ready it paints a blank page, then the
  stage at full size, then the markup before its first frame, which shows as
  a flash. After the first answer the poster fades out. Under reduced motion
  it is cut. A scene that never answers is shown after 4 s.
- **Sandboxed to `allow-scripts` only, no same origin.** The scene cannot
  touch the page. Everything goes through the protocol.
- **`pointer-events: none` on the iframe.** The wheel over a demo scrolls the
  page. A transparent hit layer toggles play and pause.
- **One demo plays at a time.** Playing one pauses the one that played, and a
  demo that leaves the viewport (under 20 % visible) pauses, unless it fills
  the screen. Several scenes running at once would animate the whole page for
  every reader.
- **Full screen is the box's own `requestFullscreen()`.** Esc is the browser's
  way out, and `fullscreenchange` updates the button. The button is hidden
  where `document.fullscreenEnabled` is false, such as an iframe with
  `allow=""`, which is how some app hosts embed a shared page.
- **The chapter bar under the box.** A scene with `CHAPTERS` gets a bar of
  one segment per chapter, each as wide as its chapter is long, with the
  chapter's name and the time under it, as in a player with chapters. Before
  play it is the video's contents: hovering names a chapter and picking one
  starts the demo there, so a reader can go straight to the part they care
  about. During play it fills as the scene reports its time (`follow`), and
  dragging or the arrow keys seek. `embed-page.mjs` writes the chapters into
  the markup (`data-chapters`) so the bar is there before the scene loads; a
  figure without them gets the bar from the scene's first state. A site that
  draws the markup itself writes them from `chapters.mjs`. Chapter
  names are what a reader picks from, so they name the step in the reader's
  words, not the scene's internal ids.
- **Keyboard:** with focus in a frame, Space or K toggles, F toggles full
  screen and ← → move 5 s. After the big play button goes, focus moves to the corner toggle.
- **Reduced motion:** the frame's own transitions are off. The scene starts
  still on its poster frame, and play still plays.
- **The icons** come from `embed-page.mjs`. Its play triangle is centred on
  its centroid, because one centred by its bounding box looks off centre.

## Hosts with a strict CSP

A page whose CSP refuses framed addresses (`frame-src 'none'`, or only its own
origin) cannot load the live file by `src`. `srcdoc` is not a fetch, so
frame-src does not refuse it. Carry the scene in the page as a JSON string
and set it as the iframe's `srcdoc` (`data-demo-srcdoc` in
`demo-frame.js`). The srcdoc frame inherits the host's CSP, so the scene has
to be fully inlined (pack-live does that) and the host has to allow inline
scripts and styles and `data:` fonts and images. `check-live.mjs` runs the
live file under exactly that strict host.

## Checking a page that embeds demos

`check-live.mjs` tests the live file, and with `--themes` also the theme
message during play and while paused, and `?theme=`. The page's own frame needs a browser
test of the behaviour above: idle with the length shown and nothing loaded,
play makes the frame and plays with no blank frame or jump in what is painted
as play is pressed, pause holds `t`, play resumes from it, another demo
pauses the first, leaving the screen pauses, full screen fills the screen,
and the wheel scrolls the page. Headless Chromium does not turn a synthetic
Esc into leaving full screen, so the exit is tested with the button and with
`document.exitFullscreen()`.
