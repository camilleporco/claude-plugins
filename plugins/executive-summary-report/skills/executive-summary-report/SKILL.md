---
name: executive-summary-report
description: Client performance and lead-quality report for a CI Web Group client, built by Marina Brenko with Camille Porco. Reads every call transcript and form for the period, classifies each lead as bookable, not bookable, pending or spam, finds what is stopping the client from booking more jobs, and pairs that with Google search and Business Profile results before and after the Hydra launch, published as a private page for internal review first. Can also write the grades into WhatConverts, with a backup and an approval first. Use for "/executive-summary-report client name", "executive summary for client name", "lead quality report", "before and after report", "MTD report", "monthly lead report", or "do the before and after report for client name". For grading leads on their own, or setting up the monthly grading and report emails, use wc-lead-grading.
---

# Executive Summary Report

Built by Marina Brenko with Camille Porco, CI Web Group. Questions: Marina owns the report layout, Camille the
grading rules.

A detailed report that tracks lead quality: every lead's call transcript or form is read and
audited, then classified, so the client sees how many real, bookable jobs came in and from where, next to
their search and Google profile results since Hydra.

A single hosted page for one client, in two parts, ending in recommendations:

- **Part 1, Hydra before & after:** search and Google Business Profile results before Hydra, around launch, and now.
- **Part 2, Executive summary:** every lead for the period, classified, with source, market and lead-level detail.
- **End:** strategic recommendations (owner, priority), then "Notes on the data".

The first worked example was a heating and cooling client, September 2026 month to date. It holds client data, so
it is not in this shared copy: ask Marina or Camille for it if you want to see a finished page before writing copy.

The audience is the client, but **nothing goes to the client from this skill**. The person running it reviews first,
and the lead classifications are AI-made and need a human review.

## Step 1: Client facts (collect, don't ask for what you can find)

1. Read your own notes on the client (and the client's MemPalace wing if you use it). Background only, not rulings.
2. `mcp__ciwg-reporting__find_client` (name or domain) for the connector name, GSC property, GBP location(s)
   and WhatConverts `profile_id`. Do not use `whatconverts_list_profiles` / `list_accounts` (broken).
3. Services offered and service area: the client's HBIS in the Hydra OS knowledge base (newest-dated brief;
   `07-Services`, `21-Brand-Directives`), then the live site. Needed to classify leads, so don't guess.
4. Hydra launch date: your notes, the Asana Hydra launch board, or the client
   Slack channel. Quote the source.
5. Time zone, and the period: **MTD** (1st to yesterday) or **full month**.

Ask the user only for what is still missing after that, in one message. If the client has no Hydra launch yet
(pre-launch), say so: Part 1 doesn't apply, and ask whether they want Part 2 only.

## Step 2: Windows (recompute from the launch date)

- **Pre-Hydra:** the four full weeks ending the day before launch week starts.
- **Spanning launch:** the four weeks containing launch.
- **Now (search):** the latest four complete Mon–Sun weeks allowed by the ~3 day GSC lag.
- **Now (profile):** the latest four complete weeks allowed by the ~4 day GBP lag (often a week earlier).
- **Year over year:** the same four-week calendar window one year earlier.
- **Same dates last year** column in the launch table uses the profile "Now" window a year back.
- Example: launch Jul 22, 2026; pre-Hydra Jun 23–Jul 20; spanning Jul 21–Aug 17; now Aug 24–Sep 20
  (search) and Aug 18–Sep 14 (profile); YoY Aug 18–Sep 14, 2025 vs 2026.

If the launch is under eight weeks ago, the "spanning" and "now" windows overlap. Say so in the notes, and
don't claim a trend from overlapping windows.

## Step 3: Pull the data

**Search: `mcp__ciwg-reporting__gsc_search_analytics`**
- Dimension `date` for every window and the weekly chart: sum clicks and impressions, weight position by
  impressions, CTR = clicks / impressions. Weeks run Monday to Sunday. Chart from ~4 weeks before launch
  to the latest complete week.
- Dimension `query` for the top-20 industry terms, pulled separately for the pre-Hydra and Now windows.
  Industry terms only (drop brand, employee and junk queries). Rank by Now impressions.
- The tool caps at 1,000 rows sorted by clicks, so low-click terms can be missing. If a term had to be
  carried from a previous report, label it.

**Profile: `mcp__ciwg-reporting__gbp_performance`**
- One pull per window, per location. Impressions, website clicks, calls, direction requests.
- Recent windows backfill, so numbers can rise after publishing. Every place a GBP number appears (tiles,
  prose, tables, donut) must quote the same live pull.

**Leads: Metabase `mcp__ciwg-reporting__mb_run_sql`, database "Marketing Data" (ClickHouse)**
- Table `marketing.whatconverts_leads`, filtered to the client's `profile_id`. Run `mb_describe_database`
  first if a column name is uncertain.
- Each lead appears in several snapshots. Dedupe with `argMax(col, snapshot_at)` grouped by `lead_id`.
- `date_created` is UTC: convert to the client's time zone before filtering to the period.
- Count only `lead_status = 'Unique'` (`Repeat` = repeat caller or repeat form).
- Columns to read: `call_transcription`, `message`, `additional_fields`, `lead_analysis`, `lead_source`,
  `lead_medium`, `lead_type`, `phone_number`, `email_address`, `city`, `state`.
- **Cheap grading input:** `lead_analysis` holds WhatConverts' own AI call summary (JSON: `Lead Summary`,
  `Why No Appointment`, `Customer Type`, `Intent Detection`), about 700 characters against about 2,200 for a transcript.
  Grade from `JSONExtractString(lead_analysis,'Lead Summary')` + `'Why No Appointment'`, and pull the transcript
  (head ~700 + tail ~300 chars) only where the summary is empty. On the first run, about 1 lead in 6 needed it.
- **Forms:** strip the SMS-consent key first (`replaceRegexpAll(msg,'"By checking[^"]*": "on",?','')`). It sits at the
  front of the JSON, so a plain `left(message,500)` cuts off what the customer actually wrote.
- Results over ~25k tokens are saved to a file by the tool: compress to one line per lead with a script, then read.
- Do **not** use `wc_leads` for counts (it counts snapshots and overstates). Use it only as the "live total"
  for the reconciliation line.
- Record the reconciliation: tool total → deduped warehouse total → Unique count used. Example:
  193 → 182 → 134.

**Scheduler bookings (OnePath, if the client uses it)**
- Not in the warehouse. Get them from the user (export or screenshots) or list them as missing. Check each
  booking's phone number against the WhatConverts leads, and count a customer once. If the WhatConverts
  call is the same person checking on the booking, keep the booking and say so in its note.
- Attribute by OnePath's own source field (Website Organic, Reserve with Google, ChatGPT, Google Ads).
  A booking with no source goes in "Other: pending attribution", never guessed.

## Step 4: Classify every lead from evidence

Read the transcript and form fields for each lead. Never classify from source, name or duration alone.

- **Bookable:** wants a service the client offers and is inside the service area. Commercial counts when
  the rep books or schedules it on the call. An existing customer booking **new** work counts.
- **Not bookable:** wrong service, out of area, existing-customer scheduling/support/billing with no new
  work, job seeker, vendor solicitation, wrong company.
- **Pending:** misdial, no-content voicemail, very short call, garbled transcript, empty form, or a real
  request that can't be verified (no location, unresolved callback).
- **Spam:** test forms and junk.

**One consistent test (Marina's kit, v3 2026-09-30):** Bookable is judged by intent and service area, never by
whether the caller booked, and the same test applies to residential and commercial. Before a client's first report,
confirm which services they actually take; an unconfirmed service follows the team's decision (ask the account manager). Spam includes robocalls. Not
bookable "out of area" means genuinely out of area.

**Camille's rulings, 2026-09-30 (CIWG internal, not client instructions):**
- A caller who wants an offered service in the service area but **declines** (price, distance, shopping around, no
  slot tonight) is **Bookable**. Grade the lead, not the outcome. (An early report graded a furnace caller who declined Not bookable; that was
  inconsistent.)
- **Commercial jobs are Bookable when the rep takes it forward**: a supervisor, project manager or comfort-advisor
  callback counts, not only a booking on the call.
- **Free and prepaid visits are Bookable, tagged "No-charge visit."** in the lead-detail note. This covers a
  complimentary checkup under install coverage and a visit already included in a maintenance plan, when booked as a
  new visit. (Camille, 2026-09-30, agreeing with Marina's kit v2; Camille had first ruled Not bookable.) Plain
  rescheduling, cancelling or support with no new visit stays Not bookable.
- **A service the team counts as offered while the client confirms it is Bookable**, tagged "Service being confirmed
  with the client." in the lead-detail note (Camille, 2026-09-30; Marina's kit v3 matches). If the client says they
  don't take it, re-grade those leads and review the pages that sell it.
- **Wrong numbers / wrong company = Pending**, per the kit (Marina confirmed 2026-09-30).

Tag each lead while classifying, so the prose counts come from tags, not memory: `existing_customer`,
`wrong_service`, `out_of_area`, `test_form`, `vendor`, `job_seeker`, `maintenance`, `commercial`.

Market: from the location the customer states (or the form zip). Use the client's markets from the HBIS or
the previous report; "Not stated" and "Other / Unverified" are their own rows.

Use a script (scratchpad) for classification bookkeeping and all totals, not mental arithmetic.

## Step 4b: Find how the business can book more jobs and make more money (always do this)

Camille, 2026-09-30: grading the calls is not the end goal. The end goal is the client booking more jobs and making
more money. Load the **`lead-leak-audit`** skill (CI Web Group skill library) and run it for the same client and period. It holds the eight leak
patterns, the counting rules (keyword counts such as "press 1" overcount: the greeting menu plays on every call, so
confirm by reading the calls), and the ranked output with a count, 1-3 dated examples, a fix and an owner.

Take its two outputs into this report:
- The full, honest version goes to the user in chat.
- The client-safe version goes into **Strategic recommendations (section 13)**, framed as ways to win more of the
  calls we already send, never as blame (see the client-comms positive-framing rule). Don't add a new numbered
  section without Marina, since she owns the report layout. Also note when dead-air calls inflate the lead count.

Worked example, a heating and cooling client, Aug 31 to Sep 29, 2026 (about 15 calls ended at a recording or greeting, mostly paid; two
same-night AC calls turned away despite 24/7; replacement-quote callbacks chased by customers; inconsistent $119
answers; a caller lost over which town the office is in).

## Step 5: Build the page

Load the `artifact-design` skill first (and `dataviz` for the charts).

**Template:** if a previous report for this client exists (`Artifact` list, or the URL in memory), read it and
reuse its HTML, CSS, logo and charts, changing only data and copy. For an MTD refresh, update the **same URL**.
A full-month report gets a **new** artifact titled "<Client> <Month> <Year> Report". Design spec (build to it when there is no previous report; ask Marina for the finished first page as a
starting point, it is not in this shared copy because it holds client data):
navy palette, Archivo (headings) + Source Sans 3 (body), sticky section nav, inline SVG charts with tooltips
and a Hydra launch marker, light and dark themes, client logo in the header (ask for the logo if not found).

**Header:** client name, "Hydra before & after and month-to-date executive summary", lead period, launch date,
"Prepared by CI Web Group", and one line of data-through dates (search, profile, leads).

**Sections, in this order**
1. The short version: 5 KPI tiles, summary paragraph, "What this means" callout.
2. What changed at launch: table (same dates last year, pre-Hydra, spanning launch, now) for avg. position,
   impressions, clicks, CTR.
3. Where things stand now: weekly avg. position line (axis inverted so improving reads upward) and weekly
   impressions columns, each with a "Show the numbers" table.
4. Year-over-year comparison, same four-week window.
5. Top 20 industry search terms, before vs after (position, movement, impressions).
6. Google Business Profile: three windows, YoY table, actions donut (calls, website clicks, directions).
7. Performance overview: total, bookable, not bookable, pending, spam; bookable rate; the four definitions.
8. Leads by source, channel and lead type, with Organic & Direct, Paid and Other subtotals and a total.
9. Leads by market, with bookable rate.
10. Bookable lead highlights (about 8, strongest and most varied).
11. Spam and not-bookable patterns.
12. Lead detail in expandable groups: bookable, not bookable, pending, spam.
13. Strategic recommendations (owner, priority), always last. Then "Notes on the data": search, profile,
    leads (including "each lead counts once"), and what is not included.

**Copy rules (Camille)**
- No em dashes anywhere. Plain language. Tables over decorative charts; one fact in one place.
- Positive, honest framing: lead with what Hydra improved, give context for soft numbers (re-indexing after
  migration, seasonal demand). Never hide a real number, never promise results or set targets.
- No drafting meta-noise ("corrected from an earlier version"). No internal jargon or contract/pricing data.
- "Direct" is grouped with organic; say why (AI summaries often arrive with no referrer).
- Customer names in lead notes: follow the previous report for this client; if none, ask the user once.

## Step 6: Checks before publishing (all must pass)

1. Detail rows per group equal the KPI counts.
2. Source table, market table and KPI row all sum to the same total and the same bookable count.
3. Bookable rate = bookable / total, recomputed.
4. **Every count quoted in prose or recommendations is recounted from the tags** (existing customers, wrong
   service, out of area, test forms, maintenance bookings, paid share). An early report shipped saying
   9 existing-customer calls when the detail table held about 12.
5. **"Today" / "now" wording quotes the Now-window figure.** An early report said "on Hydra today, 16.7" when 16.7
   was the YoY window and Now was 15.9. If two windows are quoted, name each by its dates.
6. **Out-of-area and spam counts agree across prose and the market table** (an early report's prose said 1 out-of-area
   inquiry while the table showed 2, one of them a spam test form).
7. Tiles, launch table and prose quote identical search and GBP numbers; donut segments sum to total actions
   and percentages to 100.
8. Data-through dates in the header match the pulls.
9. Live WhatConverts total vs classified total: gap explained in the notes.
10. Grep the HTML for `-` (em dash) and fix any hit.
11. Screenshot at desktop and phone width in the browser pane, and look at them.

## Step 7: Deliver

Publish as a **private** Artifact. Then tell the user, in plain language:
- the link;
- what was refreshed live, and what was carried over or missing (e.g. OnePath bookings, low-click terms);
- the reconciliation line (tool → deduped → Unique);
- any leads that were hard to call, so she can check them first;
- the Step 4b findings on how the client can book more jobs (full internal version), ranked, with examples;
- that classifications are AI-made and need a human review before the client sees it.

Warn once: an MTD refresh overwrites the same page, so share a PDF or a snapshot with the client, not the live
link. Never contact the client.

Afterwards, save the artifact URL and the client's report facts (launch date, windows, profile id, markets,
template URL) to your notes on the client (and the client's MemPalace wing if you use it).

## Step 8 (only when the user asks): write the grades into WhatConverts

This changes live client data. It comes after the report, and only on the user's explicit yes for **that client in
that session**. Earlier approvals and other clients don't count.

**Before writing, answer these for the client and show the answers to the user:**
1. **Who already grades leads here?** Count leads where `quotable` is already Yes/No in the warehouse. If humans
   (client office, AM, Marina) set them, **never overwrite a lead that already has a value**. Show where you
   disagree instead.
2. **Is the client pay-per-lead, and does Google Ads import from WhatConverts?** Check your notes, MemPalace and the
   client's Slack. If Quotable or Spam could change an invoice or ad bidding, stop and ask Camille before writing.
   Also check whether Harness is grading this client's leads (lead scoring for PPC, Fathom
   2026-09-25).
   If Quotable is planned to feed billing later,
   say which grades would then bill a lead that brings no new money: "No-charge visit." leads, and services the
   client hasn't confirmed. Camille should re-decide those before billing is connected.
3. **Which fields?** Default is **Quotable only**: Bookable → `Yes`, Not bookable → `No`, Pending → leave `Not Set` (WhatConverts also accepts a `Pending` Quotable value: some clients' leads carry it, so someone uses it. Ask Camille before writing it).
   Set `spam: true` and write `notes` only if the user says so for this client. Notes can show in client-facing
   WhatConverts reports, so keep them client-safe (for example "No-charge visit.").
4. **Grade Repeat leads too** (Camille, 2026-09-30: "even though it's a repeat, the call you graded may have been
   non quotable but the next call could have been"). The report still counts Unique only; the WhatConverts write
   covers every lead in the window. Judge each repeat call on its own content: **Yes** when that call asks for or
   books work (including a returning customer's new job, or the call where the booking actually happens);
   **No** when it only handles an existing appointment (status, reschedule, cancel, invoice, contact update), a
   vendor, or a test form (the client's own staff testing forms counts as a test); **Pending** as usual. Note
   "Same job as an earlier Yes" in the review sheet so the reviewer can see them. Example: 35 repeats in a month, 11 Yes,
   21 No, 3 Pending.

5. **Skip paid-ad leads when another vendor runs the client's ads** (Camille, 2026-10-01: "we don't need to grade
   the ppc or paid ads ones since those are for another vendor"; applies to the clients first set up for grading). Leave every lead with lead_medium cpc, ppc or paid (Google, Bing, Yelp, Facebook,
   Instagram ads), or another paid-advertising medium such as "Premion" (streaming TV), ungraded and Not Set,
   and report them only as a "skipped: paid ads" count. This matches "Camille's Qualified Lead Report", which
   excludes Medium cpc and paid. For any other client, ask before grading paid leads.

**How to write it:**
1. Save a rollback file first: `wc-rollback-<YYYY-MM-DD-HHMM>.csv` in your outputs folder for the client with
   lead_id and the current quotable, spam, lead_score and notes for every lead you'll touch.
2. Write **one** lead with `mcp__whatconverts-mcp__whatconverts_update_lead` (pass `lead_id` plus only the fields
   being changed; quotable in lowercase, `yes` / `no`, as the WhatConverts API requires).
   Re-read it with `whatconverts_get_lead` and confirm that exactly those fields changed and nothing
   else did. This connector's list tools are buggy (list_profiles and list_accounts fail), so if the update errors or changes other fields,
   stop and report it.
3. Show the user the test lead and the full change count (how many Yes, No and skipped), then write the rest.
   Skip every lead that already has a value.
4. Verify: re-read about 10 changed leads, plus a fresh warehouse pull once it syncs (snapshots arrive with a lag).
   Report how many were written, how many were skipped and why, and any failures, with lead ids.
5. Save the change log next to the rollback file. To undo a run, write the rollback file's values back.

**Spam cannot be set through the API at all** (WhatConverts' Edit Lead has no spam field); mark spam in the web UI.
**If `update_lead` returns 400 (every write did from 2026-09-30 through 2026-11-23; a fix to the
connector's request format was in progress), use the WhatConverts web UI in
the user's Chrome (they must be logged in to app.whatconverts.com, not leads.ciwebgroup.com):**
1. Switch profile (top-left search, pick the *Profile* row), open Leads, Choose Columns → turn on **Quotable** and
   **Lead ID** (don't click "Update View"; leave the saved view alone), set the date range, rows per page **100**.
2. Each row's Quotable cell is a `wc-dropdown` (the one whose items include `value="Pending"`); its items carry
   `value="Yes"` / `value="No"`. Do the first lead by hand and re-read it with `get_lead`.
3. Then run an in-page script that, in a loop, **re-queries the rows every time** (the table redraws after each
   save, so stored row references go stale), picks the next graded lead still showing "Not Set", clicks the
   trigger and the item, and polls until that row's label shows the new value before moving on; stop on any
   unconfirmed save. Start it without `await` and poll a result variable, because a long `await` times out the
   JavaScript tool at 45 s. About 1.5 s per lead (91 leads took two pages plus the previous month).
   **Background-tab trap (2026-09-30):** if the Chrome tab isn't in front (`document.visibilityState` is
   "hidden"), Chrome throttles `setTimeout` to about one tick a minute and the loop crawls (40 leads, then 1 per 30 s).
   Wait with a MessageChannel instead, which isn't throttled:
   `sleep=ms=>new Promise(r=>{const e=Date.now()+ms,c=new MessageChannel();c.port1.onmessage=()=>Date.now()>=e?r():c.port2.postMessage(0);c.port2.postMessage(0)})`.
   To stop a running loop cleanly, empty the plan object it reads; it finishes its current lead and exits.
   Never `await requestAnimationFrame` in a hidden tab: it never fires and the JavaScript tool hangs until timeout.
   In a hidden tab the date menu's "Last Month" `<li>` can be clicked from script even though it isn't visible.
   Paging: the page links are `<a>` elements ("2", "›"), not buttons. Leads from before the 1st: date button →
   "Last Month". Afterwards put the date range and rows per page back the way you found them.
4. Never replay the page's own save request with fetch: it carries the user's session. Clicking the page's controls only.
5. After each page, count: graded leads matching, still "Not Set", wrong, and ungraded leads with any value (must be 0).

