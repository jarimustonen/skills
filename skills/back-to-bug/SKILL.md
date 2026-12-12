---
name: back-to-bug
description: Investigate a Back to Bug screen replay (“I saved a BB report”, “check my replay”, “tein BB-raportin”, “katso BB”) or help set up Back to Bug. Find the clip, recover short-lived UI messages and trace the symptom to code. Not for making demo videos.
---

# Back to Bug

A BB report is a screen recording of the moments **before** the user saved it, not a ticket. If the user needs help installing the recorder, saving a replay or reaching the recording Mac, see [setup.md](setup.md). An existing MP4 needs no recorder.

If you are already the assigned investigator, follow [worker.md](worker.md) yourself. Do not start another worker.

Otherwise, delegate the investigation to one worker in the affected repository by default. This keeps desktop images out of the parent conversation. Use a vision-capable model at the Terra or Sonnet level. With Taskfleet and the `worktree-spinoff` skill, use that workflow and the `sonnet` profile if configured. Otherwise use the host's normal subagent facility. If delegation is unavailable or the worker cannot access the recording, follow [worker.md](worker.md) directly.

Give the worker the absolute path to [worker.md](worker.md), the user's description, any time or device clues, and the path to any supplied clip. A private temporary directory may not be visible to another process. Ask for findings and commands to reproduce the relevant crops, not repository edits or a ticket.

Collect the report and explain what the recording establishes and what remains uncertain. If the user needs an image, reproduce and inspect just that crop before sharing it.
