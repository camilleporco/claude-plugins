# `executive-summary-report`

A client performance and lead-quality report for a CI Web Group client: every lead for the period is classified
from its transcript or form (bookable, not bookable, pending, spam), with what is stopping the client from booking
more jobs, next to Google search and Business Profile results before and after the Hydra launch. It is published
as a private page for internal review; nothing goes to the client from this skill.

Built by Marina Brenko (report layout) with Camille Porco (grading rules). This is the shared copy: no client
names, figures or lead details. The finished first report and its HTML template hold client data, so they are not
included; ask Marina or Camille for them. Without them, the report is built to the design spec in the skill.

Claude Code only. Needs the **CI Web Reporting** connector (Search Console, Business Profile, Metabase), the
Artifact tool, and for the optional grade write-back, the **WhatConverts** connector. Step 4b uses the
`lead-leak-audit` skill from the CI Web Group skill library when you have it.

## Install (once)

```
/plugin marketplace add ciwebgroup/claude-plugins
/plugin install executive-summary-report@ciwg
```

Then `/plugin` → **Marketplaces** → `ciwg` → **Enable auto-update**, and start a new session. If you also have
`executive-summary-report` from the claude.ai skill library or in `~/.claude/skills/`, turn one off so only one
loads.

## Use

"Executive summary for client name", "before and after report for client name", "MTD report", or
`/executive-summary-report:executive-summary-report`. For grading leads on their own, use `wc-lead-grading`.
