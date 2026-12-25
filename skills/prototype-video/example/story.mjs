// The story of a video that presents a prototype round: what is shown, in what
// order, and what is said about it. capture.mjs reads it, opens the prototype
// at each address, takes the page as it stands at every beat, and writes a
// scene from it. Times are not written here: each beat lasts as long as its
// caption takes to read.
export default {
  // The decision, as the viewer would put it. It heads the page the video is on.
  title: 'What should deleting a note do?',
  lang: 'en',
  // The round's own page, as a path beside this file or an address.
  prototype: 'prototype.html',
  // The size the prototype is opened at. The picture is enlarged to fill its
  // part of the frame, so a narrow size is what makes its words readable.
  viewport: { width: 700, height: 440 },

  // The scene's own words ("Prototype · not in the product", "What it costs",
  // …) and the page's (the play button's name, "Try it yourself") are
  // English; a story in another language gives its own in `labels: { … }`,
  // with the keys at the top of scene/scene.js.
  //
  // The picker that `prototype` puts on a round is left out of the pictures.
  // `hide: ['selector']` leaves out anything else the round shows only for
  // its reviewer, such as a bar that names the direction.

  // In picker order, with the picker's names. `open` is the direction's
  // address; wins, costs and try are the last picture's lines, each left out
  // by not writing it. A
  // direction with `today: true` is how it works now: it gets no number and no
  // card in the choice, so list it first and keep it out of the picker's
  // numbered variants, or the numbers on screen stop being the keys to press.
  // `hue: '#0f766e'` fixes a direction's colour, for one that keeps it from an
  // earlier round.
  directions: [
    { id: 'ask', name: 'Ask first', axis: 'A question before anything is deleted', open: '?v=1',
      wins: 'Deleting is rare and a note is hard to write again', costs: 'One more press on every delete, read or not',
      try: 'How the question feels the fifth time in a row' },
    { id: 'undo', name: 'Undo after', axis: 'Deleted at once, taken back if wrong', open: '?v=2',
      wins: 'People clear many notes in one sitting', costs: 'After six seconds a mistake stays a mistake',
      try: 'Whether six seconds is long enough to notice' },
  ],

  // One situation per moment, shown in every direction from the same start.
  // A moment names each direction by id. The first beat is the picture the
  // address opens; each later beat is one thing a person does (click, type,
  // press) and the picture after it. `things` are what the side panel lists:
  // [what, what became of it as a word, kind], where kind colours the word
  // (ok, stop, gone, moved, wait, ask, none). A beat without a caption keeps
  // the one before it; a beat without things keeps those, and a story may
  // name none. A moment need not show every direction.
  //
  // What a beat can do: click: 'selector', type: ['selector', 'text'],
  // hover: 'selector', press: 'Escape', wait: 3000 for something that comes by
  // itself, or call: 'js' for a state the page offers only by a call. The last
  // three show no pointer. A control out of sight is scrolled to first, and the
  // video shows that. look: 'selector' brings that part of the page closer
  // once the action is done; on a real product page most beats want one. The
  // picture is then masked to that part, so name the whole of what should be
  // seen: a list of selectors is taken as one box round them all.
  //
  // A direction's part of a moment may carry open: (its own address),
  // prepare: [beats done unseen before the first picture], settle: (ms to wait
  // after each action, 250 unless said) and call: 'js' or a list of them,
  // which reaches the same picture as `open` in a page that is already
  // loaded. page.mjs --inline needs it, because a prototype held inside
  // another page has no address; a direction and a moment may each carry a
  // call instead, run in that order.
  //
  // What is the same in every direction is told once: a moment's `all: { … }`
  // is a take like the others, shown before them and marked as common.
  moments: [
    { id: 'delete', name: 'You delete a note',
      ask: { call: 'proto.open(1)', beats: [
        { caption: 'You press Delete on a note.', things: [['The note', 'in the list', 'ok'], ['You', 'not asked yet', 'none']] },
        { click: '[data-del="gift"]', caption: 'You are asked first. Nothing is deleted yet.', things: [['The note', 'still in the list', 'ok'], ['You', 'asked once', 'ask']] },
        { click: '[data-confirm]', caption: 'After your answer the note is gone for good.', things: [['The note', 'deleted', 'gone'], ['You', 'answered', 'ok']] },
      ] },
      undo: { call: 'proto.open(2)', beats: [
        { caption: 'You press Delete on the same note.', things: [['The note', 'in the list', 'ok'], ['You', 'not asked', 'none']] },
        { click: '[data-del="gift"]', caption: 'It is deleted at once. You can take it back for six seconds.', things: [['The note', 'deleted, can come back', 'wait'], ['You', 'not asked', 'none']] },
      ] } },
    { id: 'mistake', name: 'It was the wrong note',
      ask: { open: '?v=1&at=deleted', call: 'proto.open(1, "deleted")', beats: [
        { caption: 'If it was the wrong note, there is no way back.', things: [['The note', 'gone for good', 'gone'], ['A way back', 'none', 'none']] },
      ] },
      undo: { open: '?v=2&at=deleted', call: 'proto.open(2, "deleted")', beats: [
        { caption: 'If it was the wrong note, you press Undo.', things: [['The note', 'deleted, can come back', 'wait'], ['A way back', 'Undo, for six seconds', 'ask']] },
        { click: '[data-undo]', caption: 'The note is back where it was.', things: [['The note', 'back in the list', 'ok'], ['A way back', 'used', 'ok']] },
      ] } },
  ],

  // The last picture, if the video ends on a choice; a story without `choice`
  // ends on its last take. `recommend` and `because` are the maker's view and
  // are marked as such; leave them out when there is none.
  choice: {
    question: 'One thing is yours to choose: ask before deleting, or let people undo?',
    recommend: 'undo',
    because: 'Notes are cleared often and written quickly.',
  },
};
