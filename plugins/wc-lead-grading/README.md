# `wc-lead-grading`

Grades a CI Web Group client's WhatConverts leads from the evidence (every call transcript and form), writes the
Quotable grades with a rollback file first, sets up the client's "Qualified Lead Report" and its monthly email, and
sets up the monthly grading routine. Every run also lists the real customers nobody called back, because the goal
is the client booking more jobs, not the grades themselves.

Built by Camille Porco, with grading rules from Marina Brenko's lead-grading kit. This is the shared copy: no client
names, IDs or contact details, so it is safe in this public repository.

Claude Code only. Needs the **CI Web Reporting** connector (Metabase and `find_client`), the **WhatConverts**
connector, and Chrome signed in to WhatConverts for the web-UI fallback. It writes to live client data only with
the user's yes, and never contacts a client.

## Install (once)

```
/plugin marketplace add ciwebgroup/claude-plugins
/plugin install wc-lead-grading@ciwg
```

Then `/plugin` → **Marketplaces** → `ciwg` → **Enable auto-update**, and start a new session. If you also have
`wc-lead-grading` from the claude.ai skill library or in `~/.claude/skills/`, turn one off so only one loads.

## Use

"Grade the leads for client name", "set up the qualified lead report", "monthly lead grading for client name", or
`/wc-lead-grading:wc-lead-grading`. For the full before-and-after client report, use `executive-summary-report`.
