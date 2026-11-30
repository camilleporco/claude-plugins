#!/usr/bin/env node
// Page relevance audit for a Hydra client site, built by Camille Porco with Claude Code (first run: November 2026).
// Reads every page of a local build as a homeowner sees it and flags anything that does not fit the page's
// service, trade, market or city. See ../SKILL.md for how to run it, tune it and report it.
//
//   node relevance_audit.mjs --repo <hydra-sites root> --client <slug> [--dist <dir>] [--rules <rules.json>]
//                            [--json <out.json>] [--md <out.md>]
//
// --dist defaults to <repo>/apps/site/dist (build it first: cd apps/site && CLIENT=<slug> pnpm exec astro build).
// --rules is optional: client-specific rulings (market bans, naming rules, off-trade blocks, aliases). Without it the
// audit derives markets, phones and cities from clients/<slug>.json. See ../examples/example.rules.json.
// It reports; it never fails a build. Every hit is a lead to check by eye, not a verdict.
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";

// ---- Arguments -------------------------------------------------------------------------------------------------
const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const repo = resolve(opt("--repo", "."));
const slug = opt("--client");
if (!slug) {
  console.error("Missing --client <slug>.");
  process.exit(1);
}
const dist = resolve(opt("--dist", join(repo, "apps/site/dist")));
const clientFile = join(repo, "clients", `${slug}.json`);
if (!existsSync(clientFile)) {
  console.error(`No client config at ${clientFile}.`);
  process.exit(1);
}
if (!existsSync(join(dist, "index.html"))) {
  console.error(`No build at ${dist} (index.html missing). Build the site for ${slug} first.`);
  process.exit(1);
}
const rulesPath = opt("--rules");
const rules = rulesPath ? JSON.parse(readFileSync(resolve(rulesPath), "utf8")) : {};
const client = JSON.parse(readFileSync(clientFile, "utf8"));
const re = (s, flags = "i") => (s ? new RegExp(s, flags) : null);

// ---- Markets ---------------------------------------------------------------------------------------------------
// A market is a region with its own pages (/<prefix>/...), phone numbers and cities. Hydra clients with
// siteExtras.regions get one market per region; everyone else is one market.
const digits = (s) =>
  String(s ?? "")
    .replace(/\D/g, "")
    .replace(/^1(?=\d{10}$)/, "");
const STATE_NAMES = { CO: "Colorado", TX: "Texas", CA: "California", WA: "Washington", AZ: "Arizona", FL: "Florida",
  UT: "Utah", NV: "Nevada", OR: "Oregon", GA: "Georgia", NC: "North Carolina", MD: "Maryland", VA: "Virginia" };
const regions = client.siteExtras?.regions ?? [];
const markets = {};
for (const r of regions) {
  markets[r.slug] = {
    name: r.name ?? r.slug,
    state: r.state ?? null,
    prefix: `/${r.slug}`,
    phones: [r.phone, r.bookingPhone].filter(Boolean).map(digits),
    cities: (r.serviceAreas ?? []).map((c) => c.toLowerCase()),
  };
}
if (!regions.length) {
  markets.main = {
    name: client.clientName ?? slug,
    state: client.business?.state ?? null,
    prefix: null,
    phones: [client.business?.phone].filter(Boolean).map(digits),
    cities: (client.business?.serviceAreas ?? []).map((c) => String(c).toLowerCase()),
  };
}
for (const [m, extra] of Object.entries(rules.markets ?? {})) markets[m] = { ...(markets[m] ?? {}), ...extra };
const ALL_PHONES = new Set(Object.values(markets).flatMap((m) => m.phones ?? []));
const multiMarket = Object.keys(markets).length > 1;

// Words a market's pages must not use: other markets' names, plus another state's name, plus the rules file's own.
for (const [m, mk] of Object.entries(markets)) {
  if (mk.banned) continue;
  const others = Object.entries(markets).filter(([o]) => o !== m);
  const words = new Set();
  for (const [, o] of others) {
    if (o.name && !mk.name?.includes(o.name)) words.add(o.name);
    if (o.state && o.state !== mk.state && STATE_NAMES[o.state]) words.add(STATE_NAMES[o.state]);
  }
  mk.banned = words.size ? `\\b(${[...words].map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})\\b` : null;
}

// City pages: <cityDir>/<city>-<st>.html. Their names let "ac-repair-castle-rock-co" split into service and city.
const cityDir = rules.cityDir ?? "service-areas";
const CITY_PAGES = existsSync(join(dist, cityDir))
  ? new Set(readdirSync(join(dist, cityDir)).filter((f) => /-[a-z]{2}\.html$/.test(f)).map((f) => f.slice(0, -5)))
  : new Set();
// rules.cityStateMarket pins a state's city pages to one market ({"co": "state-co"}) when a city's region is not
// settled by the lists (e.g. one state's city pages shared by two regions).
const marketOfCity = (city, st) => {
  if (rules.cityStateMarket?.[st]) return rules.cityStateMarket[st];
  const inState = Object.entries(markets).filter(([, mk]) => !mk.state || mk.state.toLowerCase() === st);
  const hit = inState.find(([, mk]) => mk.cities?.includes(city));
  return hit ? hit[0] : inState.length === 1 ? inState[0][0] : `state-${st}`;
};
const BLOG_SCOPE = rules.blogScopeFile && existsSync(join(repo, rules.blogScopeFile))
  ? JSON.parse(readFileSync(join(repo, rules.blogScopeFile), "utf8"))
  : {};

// ---- Trades ----------------------------------------------------------------------------------------------------
const FOLDER_TRADE = rules.tradeFolders ?? {
  heating: "hvac", cooling: "hvac", "heat-pump": "hvac", "mini-split": "hvac", hvac: "hvac", "air-conditioning": "hvac",
  plumbing: "plumbing", electrical: "electrical",
};
const OFFERING_TRADE = Object.fromEntries(
  Object.entries(rules.offeringTrade ?? {
    plumbing: "drain|water-heater|tankless|leak|plumb|sewer|water-filtration|softener|pipe|gas-line",
    electrical: "electric|panel|generator|ev-charger|wiring|lighting|surge",
    hvac: "furnace|heating|boiler|^ac-|^ac$|cooling|heat-pump|mini-split|hvac|duct|air",
  }).map(([t, s]) => [t, re(s)]),
);
const tradeOfOffering = (o) => {
  for (const [t, r] of Object.entries(OFFERING_TRADE)) if (r.test(o) && !(t === "plumbing" && /heat-pump-(installation|repair)/.test(o))) return t;
  return null;
};
const TRADE_WORDS = Object.fromEntries(
  Object.entries(rules.tradeWords ?? {
    hvac: "\\b(heating|cooling|furnace|air[- ]condition\\w*|AC|HVAC|heat pumps?(?! water heater)|mini[- ]splits?|ductless|boilers?)\\b",
    plumbing: "\\b(plumb\\w*|drains?|water heaters?|sewer|pipes?|leaks?|faucets?|toilets?|tankless)\\b",
    electrical: "\\b(electric\\w*|panels?|breakers?|wiring|outlets?|generators?|EV charg\\w*)\\b",
  }).map(([t, s]) => [t, re(s)]),
);
// A heading may name several trades on purpose, or a utility ("Which electric company serves your town?").
const MULTI_TRADE = re(rules.multiTradeHeadings ??
  "heating,? cooling,? plumbing|three trades|all three|every trade|plumbing (&|and) electric|hvac, plumbing|also do|other trades");
const UTILITY = re(rules.utilityWords ??
  "electric (company|utility|cooperative|co-op|provider|account|one)|electric bills?|electricity|gas (and|or) electric\\w*|Xcel|Oncor|CORE Electric|United Power|PG&E|SCE|Duke Energy", "gi");
const OFF_TRADE_BLOCKS = (rules.offTradeBlocks ?? []).map((b) => ({ ...b, re: re(b.pattern) }));

// ---- Other rules -----------------------------------------------------------------------------------------------
const GENERIC = new Set(rules.genericServiceWords ?? ["repair", "installation", "replacement", "install", "services", "service", "the"]);
const SERVICE_ALIAS = rules.serviceAliases ?? {};
const NAMING = (rules.naming ?? []).map((n) => ({ ...n, re: re(n.pattern, "") }));
const EXEMPT = re(rules.exemptPaths ?? "/(privacy|terms|accessibility|guarantee|warranty|sitemap|press|careers|thank-you|404)$");
const SKIP = re(rules.skipPaths ?? "^/(404|thank-you)$");
const FLAT_SERVICE_MARKET = rules.flatServiceMarket ?? (multiMarket ? null : "main");
const B2B = re(rules.b2bWords ?? "\\b(commercial (clients|customers|properties|buildings)|property managers?|facility managers?|B2B|for businesses|business owners|our dealers?)\\b");
const INTERNAL = re(rules.internalWords ?? "\\b(lorem ipsum|TODO|TBD|FIXME|undefined|NaN|HBIS|writer pack|placeholder|operator to fill)\\b|\\[Missing|\\{\\{|\\}\\}|\\[Company Name\\]");

// ---- Reading pages ---------------------------------------------------------------------------------------------
function* htmlFiles(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (!["_astro", "chunks", "drive-assets", "photos", "icons", "images", "fonts"].includes(name)) yield* htmlFiles(p);
    } else if (name.endsWith(".html")) yield p;
  }
}
const decode = (s) =>
  s.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&#x27;|&rsquo;|&lsquo;/g, "'")
    .replace(/&quot;|&ldquo;|&rdquo;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
const strip = (html) =>
  decode(html.replace(/<!--[\s\S]*?-->/g, " ").replace(/<(script|style|svg|template|noscript)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
const between = (html, open, close) => {
  const a = html.search(open);
  if (a < 0) return "";
  const rest = html.slice(a);
  const b = rest.search(close);
  return b < 0 ? rest : rest.slice(0, b);
};
const snippet = (text, r, width = 70) => {
  const m = text.match(r);
  if (!m) return "";
  const i = m.index ?? 0;
  return `...${text.slice(Math.max(0, i - width), i + m[0].length + width).trim()}...`;
};

// ---- What a URL says the page is -------------------------------------------------------------------------------
function classify(path) {
  const parts = path.split("/").filter(Boolean);
  const page = { path, market: multiMarket ? "company" : "main", trade: null, service: null, city: null, kind: "other" };
  const leaf = parts.at(-1) ?? "";
  const prefixed = Object.entries(markets).find(([, mk]) => mk.prefix && (path === mk.prefix || path.startsWith(mk.prefix + "/")));

  if (parts[0] === "blog" && parts[1]) {
    page.kind = "blog";
    page.market = BLOG_SCOPE[parts[1]] ?? page.market;
    return page;
  }
  if (parts[0] === cityDir && parts[1]) {
    page.kind = "city";
    const m = parts[1].match(/^(.+)-([a-z]{2})$/);
    if (m) {
      page.city = m[1].replace(/-/g, " ");
      page.market = marketOfCity(page.city, m[2]);
    }
    return page;
  }
  if (prefixed) {
    page.market = prefixed[0];
    page.kind = parts.length === 1 ? "region-home" : "region";
    if (parts.length >= 2) {
      page.trade = FOLDER_TRADE[leaf] ?? tradeOfOffering(leaf);
      if (FOLDER_TRADE[leaf]) page.kind = "region-hub";
      else if (page.trade) page.service = leaf;
    }
    return page;
  }
  if (FOLDER_TRADE[parts[0]]) {
    page.trade = FOLDER_TRADE[parts[0]];
    if (parts.length === 1) {
      page.kind = "trade-hub";
      return page;
    }
    const st = leaf.match(/-([a-z]{2})$/)?.[1];
    if (st) {
      const words = leaf.slice(0, -3).split("-");
      for (let k = 1; k < words.length; k++) {
        if (CITY_PAGES.has(`${words.slice(k).join("-")}-${st}`)) {
          page.service = words.slice(0, k).join("-");
          page.city = words.slice(k).join(" ");
          page.kind = "service-city";
          page.market = marketOfCity(page.city, st);
          return page;
        }
      }
    }
    page.kind = "service";
    page.service = leaf;
    if (FLAT_SERVICE_MARKET) page.market = FLAT_SERVICE_MARKET;
    return page;
  }
  return page;
}

// ---- Checks ----------------------------------------------------------------------------------------------------
const issues = [];
const add = (page, check, detail) => issues.push({ path: page.path, kind: page.kind, market: page.market, check, detail });
let audited = 0;

for (const file of htmlFiles(dist)) {
  const rel = "/" + relative(dist, file).replace(/\\/g, "/").replace(/(\/index)?\.html$/, "");
  const path = rel === "/index" ? "/" : rel;
  const html = readFileSync(file, "utf8");
  if (/http-equiv="refresh"/i.test(html) || SKIP.test(path)) continue;
  audited++;
  const page = classify(path);
  const exempt = EXEMPT.test(path);
  const mk = markets[page.market];
  const title = strip((html.match(/<title>([\s\S]*?)<\/title>/) ?? [])[1] ?? "");
  // Blocks that link other markets on purpose (e.g. region callouts on company service pages) are
  // left out: rules.ignoreBlockAttrs lists their marker attributes.
  let mainHtml = between(html, /<main\b/, /<\/main>/) || between(html, /<body\b/, /<\/body>/);
  for (const attr of rules.ignoreBlockAttrs ?? ["data-branch-callout"])
    mainHtml = mainHtml.replace(new RegExp(`<(aside|div|section|p)\\b[^>]*${attr}[^>]*>[\\s\\S]*?<\\/\\1>`, "g"), " ");
  const h1 = strip((mainHtml.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/) ?? [])[1] ?? "");
  const text = strip(mainHtml);
  const words = text.split(" ").length;
  const bodyText = strip(between(html, /<body\b/, /<\/body>/));
  const headings = [...mainHtml.matchAll(/<h([1-4])\b[^>]*>([\s\S]*?)<\/h\1>/g)].map((m) => strip(m[2]));

  // market: another market's names in the body; naming rules anywhere on the page
  const ban = mk?.banned && re(mk.banned, "");
  if (ban && !exempt && ban.test(text)) add(page, "market", `${text.match(ban)[0]}: ${snippet(text, ban)}`);
  for (const n of NAMING) if (n.re.test(bodyText)) add(page, "market", `${n.label}: ${snippet(bodyText, n.re)}`);

  // phone: a tel: link to another market's number (call tracking swaps numbers later; this reads the static page)
  if (mk?.phones?.length && !exempt) {
    for (const t of new Set([...html.matchAll(/href="tel:([^"]+)"/g)].map((m) => digits(m[1]))))
      if (!mk.phones.includes(t) && ALL_PHONES.has(t)) add(page, "phone", `links ${t}, expected ${mk.phones.join(" or ")}`);
  }

  // trade: headings or blocks that belong to another trade
  if (page.trade && TRADE_WORDS[page.trade]) {
    for (const h of headings) {
      if (MULTI_TRADE.test(h)) continue;
      const hh = h.replace(UTILITY, "");
      for (const [other, r] of Object.entries(TRADE_WORDS)) {
        if (other !== page.trade && r.test(hh) && !TRADE_WORDS[page.trade].test(hh)) {
          add(page, "trade", `heading "${h}" reads as ${other}`);
          break;
        }
      }
    }
    for (const b of OFF_TRADE_BLOCKS)
      if (!b.trades.includes(page.trade) && b.re.test(text)) add(page, "trade", `${b.label} on a ${page.trade} page`);
  }

  // service: named in the title, the H1 and the opening
  if (page.service) {
    const core = page.service.split("-").filter((w) => !GENERIC.has(w))
      .map((w) => (w.length > 4 ? w.slice(0, Math.max(4, w.length - 3)) : w) + "\\w*").join("[- ]?");
    const r = re(SERVICE_ALIAS[page.service] ?? (core || page.service.replace(/-/g, "[- ]?")));
    const opening = text.split(" ").slice(0, 200).join(" ");
    if (!r.test(title)) add(page, "service", `title "${title}" does not name ${page.service}`);
    if (!r.test(h1)) add(page, "service", `H1 "${h1}" does not name ${page.service}`);
    if (!r.test(opening)) add(page, "service", `first 200 words do not name ${page.service}`);
  }

  // city: named in the title, the H1 and at least 3 times in the body
  if (page.city) {
    const r = re(page.city.replace(/ /g, "[- ]"));
    if (!r.test(title)) add(page, "city", `title "${title}" does not name ${page.city}`);
    if (!r.test(h1)) add(page, "city", `H1 "${h1}" does not name ${page.city}`);
    const n = (text.match(new RegExp(r.source, "gi")) ?? []).length;
    if (n < 3) add(page, "city", `${page.city} named only ${n} time(s) in the body`);
  }

  // links: body links into another market's pages
  if (multiMarket && mk && !exempt) {
    // A market without its own folder (a state's shared city pages) may link any region in its state.
    const otherPrefixes = Object.entries(markets)
      .filter(([o, x]) => o !== page.market && x.prefix && (mk.prefix || x.state !== mk.state))
      .map(([, x]) => x.prefix);
    const otherStates = Object.values(markets).map((x) => x.state?.toLowerCase()).filter((s) => s && s !== mk.state?.toLowerCase());
    const bad = [...new Set([...mainHtml.matchAll(/<a\b[^>]*href="(\/[^"#?]*)/g)].map((m) => m[1]).filter((h) =>
      otherPrefixes.some((p) => h === p || h.startsWith(p + "/")) || otherStates.some((s) => new RegExp(`-${s}(\\.html)?$`).test(h))))];
    if (bad.length) add(page, "links", `links to another market: ${bad.slice(0, 4).join(", ")}${bad.length > 4 ? ` (+${bad.length - 4})` : ""}`);
  }

  // homeowner: speaks to "you", no commercial or trade-to-trade wording
  if (words > 300 && page.kind !== "other" && !exempt) {
    const you = (text.match(/\b(you|your|yours|you're|you'll)\b/gi) ?? []).length;
    if ((you / words) * 1000 < 5) add(page, "homeowner", `"you/your" only ${you} times in ${words} words`);
  }
  if (B2B.test(text)) add(page, "homeowner", `commercial or trade wording: ${snippet(text, B2B)}`);

  // internal: placeholder or internal text anywhere
  if (INTERNAL.test(bodyText)) add(page, "internal", snippet(bodyText, INTERNAL));
}

// ---- Report ----------------------------------------------------------------------------------------------------
const byCheck = {};
for (const i of issues) (byCheck[i.check] ??= []).push(i);
const order = ["internal", "market", "phone", "trade", "links", "service", "city", "homeowner"];
const lines = [
  `# Relevance audit, ${slug}`,
  "",
  `${audited} pages read, ${new Set(issues.map((i) => i.path)).size} with at least one flag, ${issues.length} flags.`,
  `Markets: ${Object.entries(markets).map(([m, x]) => `${m} (${x.name}${x.phones?.length ? ", " + x.phones.join("/") : ""})`).join("; ")}.`,
  "",
];
for (const c of order) {
  const list = byCheck[c] ?? [];
  lines.push(`## ${c}: ${list.length} flag(s) on ${new Set(list.map((i) => i.path)).size} page(s)`);
  for (const i of list.slice(0, 40)) lines.push(`- ${i.path} (${i.kind}, ${i.market}): ${i.detail}`);
  if (list.length > 40) lines.push(`- ... ${list.length - 40} more in the JSON`);
  lines.push("");
}
const md = lines.join("\n");
console.log(md);
if (opt("--md")) writeFileSync(opt("--md"), md);
if (opt("--json")) writeFileSync(opt("--json"), JSON.stringify(issues, null, 2));
