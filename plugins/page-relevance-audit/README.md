# `page-relevance-audit`

Checks that every page of a Hydra client site is about its own service, trade, market and city, and is written
for homeowners. It reads the **built** pages (template text included), so a mistake in a shared template shows up
on every page it touches. It also checks the sitemap is accurate. It reports first and changes nothing without
the user's yes.

Built by Camille Porco with Claude Code. This is the shared copy: no client names, rulings or IDs, so it is safe
in this public repository. The example rules file describes a made-up two-region client.

Claude Code only. Run it from a `hydra-sites` checkout. Needs Node 18+ and Python 3.

## Install (once)

In Claude Code:

```
/plugin marketplace add ciwebgroup/claude-plugins
/plugin install page-relevance-audit@ciwg
```

Then turn on updates: `/plugin` → **Marketplaces** → `ciwg` → **Enable auto-update**. Start a new session. If
you already have a copy in `~/.claude/skills/page-relevance-audit`, delete it so only one loads.

## Use

Ask in plain words ("run a relevance audit on client-slug", "is this page on topic for its city?", "is this the
best sitemap?") or run `/page-relevance-audit:page-relevance-audit`.

What it does, in order: build the site, write the client's rules file once, run the audit, tune out false alarms,
prove it catches a planted mistake, sort each flag into real or fine (and whether it is live), have a fresh
reviewer read new pages, check the sitemap, then report with a recommendation.

## Files

- `skills/page-relevance-audit/SKILL.md`: the method.
- `skills/page-relevance-audit/scripts/relevance_audit.mjs`: the page audit (no dependencies).
- `skills/page-relevance-audit/scripts/sitemap_check.py`: the sitemap check (standard library only).
- `skills/page-relevance-audit/examples/example.rules.json`: example rules for a made-up client.
