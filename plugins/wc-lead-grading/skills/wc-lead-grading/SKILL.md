---
name: wc-lead-grading
description: WhatConverts lead audit and Quotable grading for a CI Web Group client, built by Camille Porco. Reads every call transcript and form for the period, grades each lead Quotable Yes, No or left Not Set from the evidence, writes the grades into WhatConverts with a backup first, creates the client's "Qualified Lead Report" in WhatConverts, schedules its monthly email to the right people, and sets up the recurring monthly grading routine. Use for "grade the leads", "mark leads quotable", "WC lead audit", "lead grading for client name", "set up the qualified lead report", "set up the report automation", "monthly lead grading", or "update WhatConverts with the grades".
---

# /wc-lead-grading - grade WhatConverts leads, report them, keep it running monthly

Built by Camille Porco, CI Web Group. Questions or improvements: tell Camille. The grading rules come from
Marina Brenko's lead-grading kit and Camille's rulings (2026-09-30 and 2026-10-01).

First set up 2026-09-30 for five home services clients. Grading the calls is not the
end goal: the client booking more jobs is, so every run also says which real customers nobody called back.

The skill has five jobs. Run the ones the user asks for, in this order:

| Job | What it does | Changes live data? |
|---|---|---|
| A. Audit | Grade every lead in the period from its transcript or form, in a review sheet | No |
| B. Write | Set Quotable Yes / No in WhatConverts | Yes, on the user's yes |
| C. Report | Create the client's "Qualified Lead Report" in WhatConverts | Yes, on the user's yes |
| D. Email | Schedule that report to email monthly to the named people | Yes, on the user's yes |
| E. Routine | A scheduled task that grades and writes every month on the 1st | Creates a routine, on the user's yes |

Never send anything to the client. Drafts go in chat for the user to send.

## 0. Client facts first (collect, don't ask for what you can find)

1. Read your own notes on the client (and the client's MemPalace wing if you use it). Background only, not rulings.
2. `mcp__ciwg-reporting__find_client` for the WhatConverts `profile_id`. Don't use the WhatConverts connector's
   `list_profiles` / `list_accounts`: they are broken.
3. Services the client takes and the service area: the newest HBIS in the Hydra OS knowledge base
   (`07-Services`, `21-Brand-Directives`), then the live site. Grading depends on this, so never guess.
4. The client's time zone, and the period (default: the previous calendar month).
5. **Who already grades here?** Count leads with Quotable already Yes or No. If people (client office, AM, Marina)
   set them, never overwrite a lead that already has a value; list disagreements instead.
6. **Can a grade change money?** Is the client pay-per-lead, does Google Ads import conversions from WhatConverts,
   is Harness scoring their PPC leads? Check notes, MemPalace and the client's Slack. If Quotable or Spam could
   change an invoice or ad bidding, stop and ask the account manager before writing anything.
7. **Who runs their paid ads?** If another vendor does, paid-ad leads are skipped (rule below).
8. Known test senders for this client (the client's own staff testing forms, CIWG staff, OnePath's
   engineering test address).

## A. Audit: grade every lead from evidence

**Pull the leads (Metabase, `mcp__ciwg-reporting__mb_run_sql`, database id 2, "Marketing Data")**
- Table `marketing.whatconverts_leads`, `profile_id = '<id>'` (a string). Run `mb_describe_database` if a
  column name is uncertain.
- Each lead has several snapshots: dedupe with `argMax(col, snapshot_at)` grouped by `lead_id`.
- `date_created` is UTC: convert to the client's time zone before filtering to the period.
- Include **both Unique and Repeat** leads (the write covers every lead; a repeat call can be the one that books).
- Also pick up leads from earlier months still Not Set that an earlier review sheet doesn't list as Pending.
- Cheap grading input: `JSONExtractString(lead_analysis,'Lead Summary')` + `'Why No Appointment'` (about 700
  characters against about 2,200 for a transcript). Read the transcript (head ~700 + tail ~300) only when the
  summary is empty.
- Forms: strip the SMS-consent key first (`replaceRegexpAll(message,'"By checking[^"]*": "on",?','')`); it sits at
  the front, so a plain `left(message,500)` cuts off what the customer wrote.
- Results over ~25k tokens are saved to a file: compress to one line per lead with a script, then read.
- Never use `wc_leads` for counts (it counts snapshots). Use it only as the live-total check.

**Skip paid-ad leads when another vendor runs the ads** (Camille, 2026-10-01: "we don't need to grade the ppc or
paid ads ones since those are for another vendor"). Leave every lead with lead_medium cpc, ppc or paid (Google,
Bing, Yelp, Facebook, Instagram ads) or another paid-advertising medium such as "Premion" (streaming TV) Not Set,
whatever the source, and report them only as a "skipped: paid ads" count. Organic, referral and (none) leads are
graded even if they carry a gclid. A medium you can't place: leave it and list it. For a client whose ads CIWG
runs, ask before grading paid leads.

**The grades** (one test for residential and commercial: intent and service area, never whether they booked)

| Grade | WhatConverts | When |
|---|---|---|
| Bookable | Quotable **Yes** | Wants a service the client offers, inside the service area. |
| Not bookable | Quotable **No** | Wrong service, genuinely out of area, existing-customer scheduling / billing / support with no new work, job seeker, vendor or sales call, test form. |
| Pending | leave **Not Set** | Misdial, wrong number or wrong company, empty voicemail, very short or garbled call, empty form, a real request with no location, an unresolved callback, a service the client hasn't confirmed. |

Camille's rulings (CIWG internal, 2026-09-30):
- A caller who wants an offered service in the area but **declines** (price, distance, shopping around, no slot
  tonight) is **Yes**. Grade the lead, not the outcome.
- **Commercial is Yes when the rep takes it forward** (a supervisor, project manager or comfort-advisor callback
  counts, not only a booking on the call).
- **Free and prepaid visits booked as a new visit are Yes** ("No-charge visit." in the review note). Plain
  rescheduling, cancelling or support with no new visit is No.
- **Repeat leads are graded on their own content** ("even though it's a repeat, the call you graded may have been
  non quotable but the next call could have been"): Yes when that call asks for or books work; No when it only
  handles an existing appointment, an invoice, a contact update, a vendor or a test; Pending as usual. Note
  "Same job as an earlier Yes" in the review sheet.
- WhatConverts caller cities come from the phone exchange: check the transcript and repeat calls from the same
  number before grading anyone out of area.

**Review sheet** (always, before any write): `<slug>-lead-grading-YYYY-MM.csv` in your outputs folder for the
client, one row per lead: lead id, date, type, Unique/Repeat, grade, one-line reason, note ("Same job as an earlier
Yes", "Check first"). Keep the bookkeeping and every total in a script, not mental arithmetic.

**Then look for booking gaps.** List Pending leads that look like real customers nobody called back, calls that
never reached a person (phone tree, hold, hang-up after the greeting), same-day requests turned away, quotes left
as "someone will call you". Each with lead id, date and a one-line quote. These are the findings the client can act
on, framed as ways to win more of the calls already coming in, never as blame.

## B. Write the grades into WhatConverts (only on the user's explicit yes)

This changes live client data. It needs the user's yes **for that client in that session** (or the standing
permission of a routine set up in job E). Earlier approvals and other clients don't count. Default field is
**Quotable only**: Yes, No, or leave Not Set. Write Spam, notes, lead score or the "Pending" Quotable value only if
the user says so for this client; notes can show in client-facing reports, so keep them client-safe.

1. **Rollback file first:** `wc-rollback-YYYY-MM-DD-HHMM.csv` next to the review sheet, with lead id and the
   current quotable, spam, lead_score and notes for every lead you'll touch.
2. **One test lead** with `mcp__whatconverts-mcp__whatconverts_update_lead` (lead_id plus only the changed field),
   then re-read it with `whatconverts_get_lead` (outputs are huge: grep the saved file for quotable and
   last_updated). Pass quotable lowercase: `yes`, `no`, `pending` or `not_set` (WhatConverts API docs). If it errors
   (400 on every write from 2026-09-30 through 2026-11-23: the connector sent the edit in the wrong format, and a
   fix was in progress), use the web UI below. **Spam can never be written through the API**
   (WhatConverts' Edit Lead has no spam field), so Spam always goes through the web UI, even after the fix.
3. Show the user the test lead and the change count (Yes, No, left Not Set, skipped already graded, skipped paid
   ads), then write the rest. Skip every lead that already has any value.
4. **Verify:** note the Lead Manager "Leads by Status" counts before and after (they must move by exactly the
   planned Yes/No), re-read every lead in the period (graded ones match; no ungraded lead gained a value) and ~5 via
   `get_lead`. Append every change to `wc-changelog-YYYY-MM.csv`. To undo, write the rollback values back.

**Web UI method (the user's Chrome, logged in to app.whatconverts.com, not leads.ciwebgroup.com).** If Chrome isn't
open or isn't logged in, never type a password: prepare the sheet only and say so.
1. Switch profile by opening `https://app.whatconverts.com/profile/<profile_id>/leads` directly (fastest; ids from
   `find_client`), or via the top-left search (pick the *Profile* row). The date range carries across profiles. Open
   Leads, Choose Columns, turn on **Quotable** and
   **Lead ID**. Don't click "Update View" (leave the saved view alone). Set the date range and rows per page 100.
2. Each row's Quotable cell is a `wc-dropdown` (the one whose items include `value="Pending"`); its items carry
   `value="Yes"` / `value="No"`. Do the first lead by hand and re-read it with `get_lead`.
3. Then an in-page script loop that **re-queries the rows every time** (the table redraws after each save), picks
   the next graded lead still showing "Not Set", clicks the trigger and the item, and polls until that row shows the
   new value; stop on any unconfirmed save. Start it without `await` and poll a result variable (a long `await`
   times out the JavaScript tool at 45 s). About 1.5 s per lead.
4. **Hidden-tab trap:** a background tab throttles `setTimeout` to about one tick a minute. Wait with a MessageChannel:
   `sleep=ms=>new Promise(r=>{const e=Date.now()+ms,c=new MessageChannel();c.port1.onmessage=()=>Date.now()>=e?r():c.port2.postMessage(0);c.port2.postMessage(0)})`.
   Never `await requestAnimationFrame` in a hidden tab (it never fires). To stop a loop, empty the plan object.
5. Paging links are `<a>` elements ("2", "›"). Earlier months: date button, then "Last Month". Afterwards put the
   date range and rows per page back.
6. Never replay the page's save request with fetch (it carries the user's session). Click the page's controls only.

## C. Create the client's "Qualified Lead Report" (on the user's yes)

The standard report: **Source + Medium by Quotable**, excluding Medium `cpc`, Medium `paid` and Source `(direct)`,
opening with **First Click** attribution. The master is "Camille's Qualified Lead Report" (ask Camille which client account holds it).

1. In WhatConverts, open the **Report Library** (not a `/reports/report-builder/<id>` URL: that loads the blank
   template, not the saved report), find the master report, and use **Copy Report** into the client's account.
2. Name it the same ("Camille's Qualified Lead Report") so every client's report reads the same, unless the user
   names it differently.
3. Open the copy and check the dimensions, the three exclusions and First Click before scheduling it.

## D. Schedule the monthly email (on the user's yes)

Standard schedule: **monthly, Previous Month, on the 3rd at 8:00 AM**, default subject, header and body. Grading on
the 1st feeds this email on the 3rd.

- **"Add Scheduled Report" pre-selects every user on the account** (often ~39 addresses, including strangers).
  Always click **Remove All** first, then add only the named people: the user and the client contacts they choose.
  Confirm the list with the user before saving.
- Recipients must already be WhatConverts users on that account. Creating a login: Users (app.whatconverts.com
  /users-account), copy an existing client user's setup: access **Default** (never Full), that account only, role
  **Standard**. Picking Standard auto-ticks every notification box: click each column's "None".
- **A new user is auto-added to every existing scheduled report on the account**, including the big "Monthly
  Summary". Check those lists after adding anyone and tell the user.
- A new user shows "Awaiting Activation" until they accept; the email may not reach them until then. Say so.
- "Switch off <emails>" can mean remove those recipients, not disable the report. Ask which before acting.

## E. Set up the recurring monthly grading (on the user's yes)

One scheduled task per client (the Claude desktop app's scheduled tasks), plus one roll-up.

1. **Get the standing permission in the user's words**, as choices: client, cadence ("Monthly, on the 1st"), and
   "Write automatically, report after" versus "Prepare only, I approve". Quote the answer, dated, in the routine.
   It covers Quotable only, for that client only.
2. Name it `<slug>-monthly-wc-lead-grading`, title "Lead grading: <Client> (1st, <time>)" so the routines sit
   together. Stagger clients an hour apart on the 1st (9:00, 10:00, ...) so Chrome isn't shared.
3. The routine's prompt must stand alone. Include: the standing permission quote and its limits; "load
   wc-lead-grading and follow jobs A and B"; the client's profile id, time zone, services and area facts, test
   senders, paid-ads rule, open Pending questions to re-check in the client's Slack channel; where the review sheet,
   rollback and changelog go; "if Chrome isn't open or logged in, prepare only, never enter credentials"; and the
   report back: a table of Yes / No / left Not Set / skipped already graded / skipped paid ads / failed, split first
   calls vs repeats, the hard-to-call leads with ids, and the real customers nobody called back, plus a draft Slack
   note for the client channel for the user to approve. Grades are AI-made; say the user can flip any in the sheet.
4. Add one read-only roll-up routine on the 1st after the last client ("Lead grading: All clients: Roll-up (1st,
   <time>)") that summarises every run and lists what to fix before the 3rd's email.
5. Run the first routine once by hand (or check its first run) and confirm the review sheet and writes look right.

## Report back (every job)

Plain language, no em dashes, recommendation first. Say what changed in WhatConverts and what didn't, with counts,
and where the files are. Save the client's grading facts (profile id, report id, recipients, routine name and time,
open Pending questions) where you keep notes, and in the client's MemPalace wing if you use it.

## Rules it never breaks

- Never sends anything to a client; drafts only.
- Never overwrites a grade someone else set.
- Writes Quotable only unless the user names another field for that client.
- Never grades paid-ad leads run by another vendor.
- Never types a password or replays a WhatConverts save request; never clicks Save on a report or schedule until
  the user has confirmed the recipients.
- Always a rollback file before the first write, and a full re-read after.
