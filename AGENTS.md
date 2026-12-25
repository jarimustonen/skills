# Maintaining these skills

This repository is the authoritative source for the skills under `skills/`.
Each directory contains its own `SKILL.md` with a matching frontmatter name and
a description that tells a harness when to load it. Keep each usable alone:
explain optional tools rather than assuming another private skill is installed.
The one exception is `prototype-video`, which is the composition of `prototype`
and `demo-video` and says so: it owns only what neither of them has, and its
scripts find `demo-video` beside it or at a path they are given.

Preserve the purpose of each workflow. Changes to routing, autonomy, attribution,
or source deletion affect every future agent that loads it, so explain those
changes and their reasons. Read the complete diff before publishing. Check that
relative links resolve and examples use available tools, not invented flags.

Only portable instructions belong here. No transcripts, private prompts,
credentials, internal scheduling metadata, machine inventories, or personal
operational context. Use fabricated examples without real participant details.

Use focused commits and review the complete staged file list before a push.
There is no build, package manager, or generated scaffold to maintain. The
scripts under `skills/demo-video` and `skills/prototype-video` run on Node with
Playwright and ffmpeg found on the machine, as `demo-video`'s
`scripts/_browser.mjs` describes; renders and stills never go into git.
`skills/prototype-video/example/` is the smallest round that exercises them end
to end, so run it after changing a script (the commands are in that skill).
Everything in `demo-video` is written here; nothing in it comes from another
video tool, and it stays that way. Pi loads
the repository as a package through its conventional `skills/` directory, so
do not add a manifest unless resources move elsewhere.

`skills/prototype` is adapted from Emil Kowalski's MIT-licensed collection. Keep
its own `LICENSE` and the Origin section in its `SKILL.md`; record substantive
new departures from the original there.
