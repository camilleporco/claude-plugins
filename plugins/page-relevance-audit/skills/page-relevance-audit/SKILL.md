---
name: page-relevance-audit
description: Page relevance audit for a Hydra client website, built by Camille Porco with Claude Code. Reads every page of the built site as a homeowner sees it, template text included, and flags anything that does not fit the page's service, trade, market or city - another region's name, phone number or links, a heating heading on an electrical page, a rebate card on a drain cleaning page, a service or city the page never names, copy aimed at businesses instead of homeowners, and placeholder or internal text. Adds a careful read of new pages by a fresh reviewer and a sitemap accuracy check. Tunes out false alarms, proves the audit catches a known defect, sorts findings into real and fine, says which are live, and fixes only with the user's yes. Use for "audit this page", "is this page on topic", "relevance audit", "check the pages are relevant to the service and city", "is this written for homeowners", "wrong wording on the page", "is this the best sitemap", or before pushing new pages.
---

# /page-relevance-audit - is every page about its service, its market and the homeowner?

Built by Camille Porco, CI Web Group, with Claude Code. First run: November 2026, on a multi-region home services
client. Questions or improvements: tell Camille.

**Why it exists.** An electrician page showed the heading "Other heating and cooling services". Every content test
had passed, because the tests read the text written for each page, never the finished page. The line came from a
shared template, so it was on every plumbing and electrical region page, including ones already live. This audit
reads the built page, so a template mistake shows up on every page it touches at once.

Scripts (in this skill's own folder, next to this file): `scripts/relevance_audit.mjs` (the audit),
`scripts/sitemap_check.py` (sitemap accuracy). Below, `SKILL_DIR` means that folder.
Example rules for a made-up two-region client: `examples/example.rules.json`.

## 0. Before you start

- Read the client's source of truth first (the client-source-of-truth SOP): the newest HBIS in Hydra OS, the
  client's Slack channel, and the writer packs in `overrides/<slug>/docs/content-loop/` when they exist. Banned
  words, approved wording, the market names and the phone numbers per market come from there, not from the live
  site.
- Work in the client's own lane worktree, never on stage or main.

## 1. Build the site

```bash
cd apps/site && set -a && . ../../.env.local && set +a && CLIENT=<slug> pnpm exec astro build
```

The audit reads `apps/site/dist`. Always audit a fresh build of the branch you are about to ship.

## 2. Write the client's rules file (once per client)

Without a rules file the script works from `clients/<slug>.json`:
- one market per `siteExtras.regions` entry, each with its folder (`/<region-slug>`), phones and cities;
- one market for single-location clients;
- each market's banned words default to the other markets' names and other states' names.

Add a rules file (copy the example) for what the config cannot know:
- `markets.<m>.banned`: the writer pack's region wall, e.g. a second-state branch's pages never name the home
  market's city, state, utility or climate.
- `naming`: naming rulings, e.g. the client always wants the full region name, never an abbreviation.
- `offTradeBlocks`: template blocks that only belong on some trades, e.g. a heat pump rebate card on heating and
  cooling pages only.
- `flatServiceMarket`: which market the company-wide flat service pages belong to (usually the home market).
- `cityStateMarket`: which market a state's shared city pages belong to.
- `blogScopeFile`: the blog post to market map, when the client has one.
- `serviceAliases`: how a service is named on the page ("electric-panel-upgrade" is "panel").
- `ignoreBlockAttrs`: marker attributes of blocks that link other markets on purpose (default
  `data-branch-callout`).
- Also: `tradeFolders`, `offeringTrade`, `tradeWords` for non-HVAC trades (roofing, garage doors), and
  `exemptPaths`.

Keep the rules file in the client's folder (`overrides/<slug>/scripts/relevance-rules.json`) so the next run reuses it.

## 3. Run it

```bash
node SKILL_DIR/scripts/relevance_audit.mjs --repo . --client <slug> \
  --rules overrides/<slug>/scripts/relevance-rules.json --json /tmp/rel.json --md /tmp/rel.md
```

What it checks on every page:

| Check | Flags |
|---|---|
| market | another market's names in the page body; naming rules anywhere on the page |
| phone | a tel: link to another market's number (static page; call tracking swaps numbers later, ignore those) |
| trade | a heading, or an `offTradeBlocks` block, that belongs to another trade |
| service | the service missing from the title, the H1 or the first 200 words |
| city | a city page that does not name its city in the title, the H1 and 3+ times in the body |
| links | body links into another market's pages |
| homeowner | "you/your" under 5 per 1,000 words; commercial or business wording |
| internal | TODO, [Missing], undefined, HBIS, writer pack, {{ }}, [Company Name] |

## 4. Tune before you trust it

The first run gave 809 flags; after tuning, 23. Almost all were false alarms of these kinds:
- **Service-in-city slugs split wrong** ("ac-repair-castle-rock-co"). The script now splits using the real city
  pages in `service-areas/`. If a client keeps city pages elsewhere, set `cityDir`.
- **Legal and utility pages** (privacy, terms, accessibility, guarantee, warranty, press, sitemap) name every
  market and the company's legal entities on purpose. They are exempt.
- **Utility names read as a trade**: "Which electric company serves my town?", "gas and electricity". Covered by
  `utilityWords`.
- **Deliberate cross-sell**: "Do you also do heating and cooling?", "Can my panel handle a heat pump?",
  "Should I replace my water heater at the same time?" are on topic. Leave them.
- **Service names**: "Electrical Panel Upgrade", "Plumber" for plumbing-repair. Add an alias.

Change the rules, not the pages, until what is left is worth a human look.

## 5. Prove it catches a real defect

Copy one built page into a small test folder with `index.html`, put a known mistake back in (the old heading, the
other market's phone), and run the script on that folder. It must flag it. A check that never fires checked nothing.

## 6. Sort every flag: real or fine

Read each flag in context (open the built page, not just the snippet). For each real one:
- **Where it comes from**: template (one fix covers many pages), the page's data file, or PMS copy.
- **Is it live**: `curl -s https://www.<domain>/<path> | grep -c "<text>"`. Template mistakes are usually already
  live on older pages too; say so.
- **What decides it**: quote the HBIS, writer pack or Slack line. Example: the brief lists no rebate for plumbing
  (other than heat pump water heaters) or electrical work, so the rebate card does not belong there.

From the first run, real and fixed: the template heading above; a heat pump rebate card on plumbing and electrical
pages; a second region's financing page naming both regions; a blog line pitching business software to homeowners.
Judged fine: utility and cross-sell questions, a company-wide page pointing to each region's page, a blog that
mentions an event in a nearby town.

## 7. Careful read of new or changed pages

A script cannot judge whether a page answers the homeowner's question. For each new page (not the whole site),
start a fresh reviewer with no stake in the page. Give it the built page text and the client's rules, not your
conclusion, and have it score five questions, quoting any line that fails:
1. Does it answer the main homeowner question in the first 2 to 3 sentences?
2. Is every section about this service, in this market?
3. Does it sell (clear next step, the market's phone, real offers only)?
4. Does every fact fit this market (no other region's programs, rebates, utilities, climate or licences)?
5. Is it written for a homeowner (plain words, "you", no trade or business talk, no filler like "peace of mind")?

## 8. Sitemap accuracy (when asked, or before a launch)

```bash
python3 -I SKILL_DIR/scripts/sitemap_check.py https://www.<domain>/sitemap.xml /tmp/sm \
  --dist apps/site/dist --client clients/<slug>.json
```

It checks every address answers 200 with no redirect, is not noindex, is not a redirect stub, names itself as
canonical, and has a unique title; then lists indexable pages the sitemap leaves out and which of those
`seo.sitemapExcludePaths` leaves out on purpose. Also check robots.txt names the sitemap, and that hidden (gated)
pages stay out. On the first run: about 900 addresses, all clean; region copies of legal, about and financing pages
left out on purpose (they point Google to the company page); no lastmod dates (a platform-wide gap, flag it to the
platform team, not a client fix).

## 9. Report, then fix only with a yes

Report in plain language: how many pages were read, the real problems (what, where, live or not, source), what was
judged fine and why, and a recommendation. Ask before fixing.

When fixing:
- **Smallest change at the source.** One template fix beats editing 30 pages.
- **Check the fix does not create a new mismatch.** Hiding the rebate card left the heading "Financing, offers and
  our guarantee" on pages that show no guarantee card; the heading had to follow the cards.
- **PMS blog posts**: snapshot the raw body first from the public feed
  (`api.ciwebgroup.com/proxy/v1/<slug>/wp-json/pms/v2/posts?status=publish&slug=...`, the `content` field is the
  stored body; `wp_post get` only returns rendered HTML). Change only the sentences at fault, write it back with
  `wp_post update`, then fetch the feed again and confirm the stored body equals your edit exactly and has no stray
  `<br`. Never rewrite titles, URLs or SEO fields without listing them for approval one by one.
- **Region-aware text**: a region page names only its own region; the company page may name all.
- No em dashes in anything you write.

## 10. Verify, ship, log

- Rebuild, run the tests, rerun the audit: the real flags must be gone and nothing new may appear. Screenshot the
  changed block on the built page.
- Ship dev, then stage, then production, with the user's yes for each push. Each environment is a separate claim:
  check the served page on each before saying it is there.
- Log it like any client-site work, in the places your team keeps client history (project notes, the client's
  Slack thread or ticket).

## Lessons from the sessions this skill came from

- Tests on page data miss template text. Audit the finished page.
- A template mistake is rarely only on the new pages; check the live site for the same text.
- Every flag is a lead, not a verdict. Read it in context before calling it real.
- Market names must be consistent everywhere, exactly as the client rules; URLs and code slugs can stay as they
  are.
- Call tracking swaps phone numbers in the browser, so a screenshot can show a different number than the page
  source. Judge phones from the static tel: links.
- Facts come from the HBIS, writer packs and the client's own words, never invented. If a claim on a page has no
  source for that market (an emergency line, a water test, a rebate), flag it as a question for the client.
