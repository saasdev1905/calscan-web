// Submits the site's URLs to IndexNow (Bing, Yandex, Seznam, Naver share the feed).
// Reads the live sitemap, sends only URLs that are new or changed since the last run
// (state in data/indexnow.json), everything on the first run. Called by deploy.sh.
import fs from "node:fs";
import path from "node:path";

const SITE = process.env.SITE_URL || "https://calscanai.app";
const KEY = "d024d242cd5e4132a3de75eb105716f7";
const STATE = path.resolve(process.env.DATA_DIR || "data", "indexnow.json");
const all = process.argv.includes("--all");

async function urls() {
  const xml = await (await fetch(`${SITE}/sitemap.xml`)).text();
  const out = new Map();
  for (const m of xml.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
    const loc = /<loc>(.*?)<\/loc>/.exec(m[1])?.[1]; const mod = /<lastmod>(.*?)<\/lastmod>/.exec(m[1])?.[1] ?? "";
    if (loc) out.set(loc.replace(/&amp;/g, "&"), mod.slice(0, 10));
  }
  return out;
}

const now = await urls();
let prev = {};
try { prev = JSON.parse(fs.readFileSync(STATE, "utf8")); } catch {}
const changed = [...now].filter(([u, m]) => all || !(u in prev) || prev[u] !== m).map(([u]) => u);
if (changed.length === 0) { console.log("IndexNow: nothing new"); process.exit(0); }
for (let i = 0; i < changed.length; i += 10000) {
  const body = { host: new URL(SITE).host, key: KEY, keyLocation: `${SITE}/${KEY}.txt`, urlList: changed.slice(i, i + 10000) };
  const r = await fetch("https://api.indexnow.org/indexnow", { method: "POST", headers: { "content-type": "application/json; charset=utf-8" }, body: JSON.stringify(body) });
  console.log(`IndexNow: sent ${body.urlList.length} urls, status ${r.status}`);
  if (r.status >= 400) process.exit(1);
}
fs.mkdirSync(path.dirname(STATE), { recursive: true });
fs.writeFileSync(STATE, JSON.stringify(Object.fromEntries(now)));
