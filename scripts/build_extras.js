// Builds docs/data/extras.json: Leek Duck's current raid bosses, Team GO Rocket lineups, eggs and research.
// Keeps the previous data for any page that fails to load or reads as empty.
// Run: node scripts/build_extras.js
"use strict";

const fs = require("fs");
const path = require("path");
const { parseHTML } = require("linkedom");
const X = require("./extract_extras.js");

const OUT = path.join(__dirname, "..", "docs", "data", "extras.json");
const UA = "Mozilla/5.0 (compatible; pogo-radar/1.0; personal event viewer)";

async function page(url) {
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": UA } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return parseHTML(await res.text()).document;
    } catch (e) {
      if (i === 2) throw e;
      await new Promise((r) => setTimeout(r, 2000 * (i + 1)));
    }
  }
}

async function main() {
  let prev = {};
  try { prev = JSON.parse(fs.readFileSync(OUT, "utf8")); } catch (_) {}
  const out = { updated: new Date().toISOString(), source: "Leek Duck", raids: prev.raids || [], rocket: prev.rocket || [], eggs: prev.eggs || [], research: prev.research || [] };
  try {
    const r = X.raidBosses(await page("https://leekduck.com/raid-bosses/"));
    if (r.length) out.raids = r; else console.warn("raid-bosses: nothing found, keeping previous");
  } catch (e) { console.warn("raid-bosses:", e.message); }
  try {
    const r = X.rocket(await page("https://leekduck.com/rocket-lineups/"));
    if (r.length) out.rocket = r; else console.warn("rocket-lineups: nothing found, keeping previous");
  } catch (e) { console.warn("rocket-lineups:", e.message); }
  try {
    const r = X.eggs(await page("https://leekduck.com/eggs/"));
    if (r.length) out.eggs = r; else console.warn("eggs: nothing found, keeping previous");
  } catch (e) { console.warn("eggs:", e.message); }
  try {
    const r = X.research(await page("https://leekduck.com/research/"));
    if (r.length) out.research = r; else console.warn("research: nothing found, keeping previous");
  } catch (e) { console.warn("research:", e.message); }
  fs.writeFileSync(OUT, JSON.stringify(out));
  console.log(`extras.json: ${out.raids.reduce((n, t) => n + t.bosses.length, 0)} raid bosses, ${out.rocket.length} Rocket lineups, ${out.eggs.length} egg groups, ${out.research.reduce((n, c) => n + c.tasks.length, 0)} research tasks`);
}
main().catch((e) => { console.error(e); process.exit(1); });
