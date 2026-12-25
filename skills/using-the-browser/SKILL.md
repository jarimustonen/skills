---
name: using-the-browser
description: Help the user operate websites through a browser, with or without sign-in. Use for interactive pages, forms, downloads, authorized transactions, and turning recurring browser work into reusable scripts. Prefer a site-specific skill when one exists. Not for tasks a direct fetch or suitable API can handle.
---

# Using the browser

Use a browser when the task needs the website's interface, whether that's a
public interactive page or an account page. If a direct fetch or a suitable API
can do the job, use that instead. If a public page refuses that fetch (a 403 or
a bot check), open it in the browser before asking the user to look it up. A
captcha that still appears there is the user's to solve. When the task needs the user's login or
participation, use the browser session they can see and take over.

Follow the available browser tool's documentation for navigation, uploads,
downloads and handoff. For example, in Open Habitat the server browser is in
the Browser panel; `open-habitat skill print browser` explains how to operate
it. This skill does not provide a browser or access to an existing login.

## Reuse what works

Prefer a site-specific skill when one exists. If the user's environment has
local notes or helper scripts for the site, use those before rediscovering the
workflow. Keep reliable navigation, quirks and scripts with the corresponding
skill or notes. Record what survives a page reload, not generated IDs, session
URLs or private data.

Explore an unfamiliar workflow in the browser. Prefer the browser's usual
read, click and type commands; use JavaScript when those commands cannot
inspect or operate the page reliably. Once a sequence works and is likely to
recur, turn it into a script or fix the existing helper in the same session.
Use the supported browser interface so the user can still take over. A reusable
script should recognize the expected page and stop rather than guess if the
site has changed or the operation's outcome is unclear.

## The user's part

The user enters passwords, verification codes and other sign-in secrets in the
browser, not in chat or through a script. Identity screens can also display
sensitive identifiers; when the next action is known, take it without dumping
or screenshotting the page.

Reading and preparing a form are different from sending or committing it. A
submission, payment, booking, cancellation or account change takes effect in
the user's name. A clear request to carry out that specific action is enough;
otherwise stop at the review screen and show the user what would happen,
including any material assumptions they have not approved. Automation does
not change that boundary. If the result of a committed action is unclear,
check the site's own confirmation or history before retrying.
