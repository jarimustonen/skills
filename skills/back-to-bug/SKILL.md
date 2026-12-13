---
name: back-to-bug
description: Save and investigate a just-seen screen bug immediately, even without a replay request (“näkyi bugi selaimessa äsken”, “äsken välähti virhe”, “the UI just glitched”). Also investigate saved Back to Bug replays (“tein BB-raportin”, “katso BB”, “check my replay”) or help set up the recorder. Not for general bug reports or demos.
---

# Back to Bug

**Fresh visible glitch, not already saved? Save first, yourself.** The rolling buffer expires while you ask questions, search code or start a worker. For a report about the user's own screen just now, immediately run this with the path relative to this skill resolved to an absolute path:

```sh
python3 scripts/bb.py save
```

Append the configured host alias if the user identifies a different recording Mac. Never guess a host or save on multiple screens. Pass the returned `HOST:ID` and path to the investigator below. If the result is uncertain, check `list` for a matching export before considering another save. If capture failed, say why and continue from available evidence. Don't start or pause recording to recover the past.

**Skip capture** for an existing report or clip, a request not to record, an old or hypothetical symptom, setup help, or another person's screen. A BB report is a screen recording of the moments **before** the user saved it, not a ticket. If the user needs help installing the recorder, saving a replay or reaching the recording Mac, see [setup.md](setup.md). An existing MP4 needs no recorder.

If you are already the assigned investigator, follow [worker.md](worker.md) yourself. Do not start another worker.

Otherwise, delegate the investigation to one worker in the affected repository by default. This keeps desktop images out of the parent conversation. Use a vision-capable model allowed by the user and available on this host. With Taskfleet and the `worktree-spinoff` skill, use that workflow; otherwise use the host's normal subagent facility. If delegation is unavailable, the worker hits a quota or cannot access the recording, follow [worker.md](worker.md) directly with the same clip. Never repeat the save.

Give the worker the absolute path to [worker.md](worker.md), the user's description, any time or device clues, and the path to any supplied clip. A private temporary directory may not be visible to another process. Ask for findings and commands to reproduce the relevant crops, not repository edits or a ticket.

Collect the report and explain what the recording establishes and what remains uncertain. If the user needs an image, reproduce and inspect just that crop before sharing it.
