# Skills for clearer agent work

[Agent Skills](https://agentskills.io/) by Jari Mustonen for improving agent
instructions, clarifying documents, turning meeting transcripts into
readable accounts, investigating screen recordings, using the browser, and
making demo videos from a product's own UI.
The UI prototyping skill is adapted from Emil Kowalski's collection.

## Install

```bash
npx skills@latest add jarimustonen/skills
```

In [pi](https://pi.dev), the repository also works as a package:
`pi install git:github.com/jarimustonen/skills`.

## Skills

- [back-to-bug](skills/back-to-bug/SKILL.md) — investigate a screen replay, recover fleeting UI messages and trace them to code. [Recorder setup and troubleshooting](skills/back-to-bug/setup.md).
- [rethink-instructions](skills/rethink-instructions/SKILL.md) — replace procedural control with purpose, context, and reasons.
- [rethink-document](skills/rethink-document/SKILL.md) — separate actual decisions from detail an agent invented, then rewrite with the user.
- [fact-check-instructions](skills/fact-check-instructions/SKILL.md) — check tool, path, and workflow claims against current evidence.
- [llm-skill-review](skills/llm-skill-review/SKILL.md) — review agent-directed prose through focused lenses and triage concrete findings.
- [meeting-transcript](skills/meeting-transcript/SKILL.md) — preserve the raw transcript and write a readable, speaker-attributed account.
- [using-the-browser](skills/using-the-browser/SKILL.md) — operate websites with or without sign-in, and turn recurring browser work into scripts. Install just this skill with `npx skills@latest add jarimustonen/skills --skill using-the-browser`.
- [prototype](skills/prototype/SKILL.md) — build several genuinely different versions of a UI piece behind a live picker. Adapted from [emilkowalski/skills](https://github.com/emilkowalski/skills); its own [MIT license](skills/prototype/LICENSE) keeps the original copyright.
- [demo-video](skills/demo-video/SKILL.md) — show what a product does as an HTML scene built from its own UI: stills, MP4, a reviewer's player and a live copy for a web page, with checks for captions, camera and claims. Needs Node, Playwright with a Chromium browser, and ffmpeg for MP4.
- [prototype-video](skills/prototype-video/SKILL.md) — present a prototype round as a video that walks the chooser through its directions, from the prototype's own markup, joined with the live directions under the picker's chip. Builds on `prototype` and `demo-video`; install the three together.

[MIT License](LICENSE), except `skills/prototype`, which carries its own MIT
license and copyright. The example in `skills/prototype-video/example/` includes
that skill's picker and says so.
