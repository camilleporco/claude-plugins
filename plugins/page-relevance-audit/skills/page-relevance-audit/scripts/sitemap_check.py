#!/usr/bin/env python3
"""Sitemap accuracy check for a Hydra client, built by Camille Porco with Claude Code (first run: November 2026).

  python3 -I sitemap_check.py https://www.example.com/sitemap.xml OUT_DIR [--dist apps/site/dist] [--client clients/slug.json]

Checks every sitemap address (follows a sitemap index): it must answer 200 without a redirect, must not be noindex,
must not be a redirect stub, must name itself as canonical, and titles must be unique. With --dist it also lists
indexable, self-canonical pages in a local build that the sitemap leaves out, and with --client it says which of
those the client config excludes on purpose (seo.sitemapExcludePaths). Read-only.
"""
import collections, concurrent.futures as cf, json, os, re, sys, urllib.request

args = sys.argv[1:]
def opt(name):
    if name in args:
        i = args.index(name); v = args[i + 1]; del args[i:i + 2]; return v
    return None
dist, client = opt("--dist"), opt("--client")
sitemap_url, out = args[0], args[1]
os.makedirs(out, exist_ok=True)
UA = {"User-Agent": "Mozilla/5.0 (sitemap-check)"}
origin = re.match(r"https?://[^/]+", sitemap_url).group(0)

def fetch(u):
    return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=30).read().decode("utf8", "replace")

def locs_of(u, seen=None):
    seen = seen or set()
    if u in seen: return []
    seen.add(u); x = fetch(u)
    if "<sitemapindex" in x:
        return [l for s in re.findall(r"<loc>([^<]+)</loc>", x) for l in locs_of(s.strip(), seen)]
    return [l.strip() for l in re.findall(r"<loc>([^<]+)</loc>", x)]

root = fetch(sitemap_url)
locs = locs_of(sitemap_url)
print(f"addresses: {len(locs)}  unique: {len(set(locs))}  lastmod tags: {root.count('<lastmod>')}")

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k): return None
opener = urllib.request.build_opener(NoRedirect)

def check(u):
    d = {}
    try:
        r = opener.open(urllib.request.Request(u, headers=UA), timeout=30)
        h = r.read().decode("utf8", "replace"); d["code"] = r.status
    except urllib.error.HTTPError as e:
        d["code"] = e.code; d["location"] = e.headers.get("Location"); h = ""
    except Exception as e:
        return u, {"code": f"ERR {str(e)[:50]}"}
    if h:
        m = re.search(r'<meta[^>]+name="robots"[^>]+content="([^"]+)"', h); d["robots"] = m.group(1) if m else ""
        m = re.search(r'<link[^>]+rel="canonical"[^>]+href="([^"]+)"', h); d["canonical"] = m.group(1) if m else ""
        m = re.search(r"<title>([^<]*)</title>", h); d["title"] = m.group(1).strip() if m else ""
        d["refresh"] = 'http-equiv="refresh"' in h
    return u, d

res = {}
with cf.ThreadPoolExecutor(16) as ex:
    for u, d in ex.map(check, locs): res[u] = d
json.dump(res, open(os.path.join(out, "sitemap-results.json"), "w"), indent=1)

norm = lambda x: x.rstrip("/").replace(".html", "")
def show(label, items):
    print(f"\n{label}: {len(items)}")
    for x in items[:15]: print("  ", x)
print("status:", dict(collections.Counter(str(d["code"]) for d in res.values())))
show("not 200 (redirect, missing or error)", [f"{u} -> {d['code']} {d.get('location') or ''}" for u, d in res.items() if d["code"] != 200])
show("noindex but listed", [u for u, d in res.items() if "noindex" in d.get("robots", "")])
show("redirect stub (meta refresh)", [u for u, d in res.items() if d.get("refresh")])
show("canonical points elsewhere", [f"{u} -> {d['canonical']}" for u, d in res.items() if d.get("canonical") and norm(d["canonical"]) != norm(u)])
show("no canonical", [u for u, d in res.items() if d["code"] == 200 and not d.get("canonical")])
titles = collections.defaultdict(list)
for u, d in res.items():
    if d.get("title"): titles[d["title"]].append(u)
show("duplicate titles", [f"{t[:70]} x{len(v)}: {v[:2]}" for t, v in titles.items() if len(v) > 1])

if dist:
    listed = {norm(u.replace(origin, "")) or "/" for u in res}
    excluded = set()
    if client:
        excluded = set(json.load(open(client)).get("seo", {}).get("sitemapExcludePaths", []))
    missing, on_purpose = [], []
    for r, _, fs in os.walk(dist):
        for f in fs:
            if not f.endswith(".html"): continue
            p = os.path.join(r, f); rel = "/" + os.path.relpath(p, dist)[:-5]
            rel = "/" if rel == "/index" else re.sub(r"/index$", "", rel)
            if rel in ("/404",) or rel in listed: continue
            h = open(p, errors="replace").read()
            if 'http-equiv="refresh"' in h: continue
            m = re.search(r'<meta[^>]+name="robots"[^>]+content="([^"]+)"', h)
            if m and "noindex" in m.group(1): continue
            c = re.search(r'<link[^>]+rel="canonical"[^>]+href="([^"]+)"', h)
            if c and norm(c.group(1).replace(origin, "")) not in (rel, ""): continue
            (on_purpose if rel in excluded else missing).append(rel)
    show("indexable pages in the build but not in the sitemap", sorted(missing))
    show("left out on purpose (seo.sitemapExcludePaths)", sorted(on_purpose))
