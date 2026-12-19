// Builds docs/data/events.json from Leek Duck.
//   1. Reads the list of current and upcoming events from leekduck.com/events/
//      (falls back to the ScrapedDuck mirror of that list if the page can't be read).
//   2. Reads each event's own page for times, bonuses, Pokémon, raids and Shiny info.
//   3. Keeps the last good copy of any event whose page fails this time.
// Run: node scripts/build_events.js
"use strict";

const fs = require("fs");
const path = require("path");
const { parseHTML } = require("linkedom");
const { extractEvent, listEvents } = require("./extract.js");
const { buildCard } = require("./highlights.js");

const ROOT = path.join(__dirname, "..");
const OUT = path.join(ROOT, "docs", "data", "events.json");
const BASE = "https://leekduck.com";
const UA = "Mozilla/5.0 (compatible; pogo-radar/1.0; personal event viewer)";
const KEEP_ENDED_HOURS = 12;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url, tries = 3) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "text/html,application/json" } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } catch (e) {
      last = e;
      await sleep(1500 * (i + 1));
    }
  }
  throw new Error(`${url}: ${last && last.message}`);
}

function doc(html) {
  return parseHTML(html).document;
}

// Latest possible moment an event can still be running anywhere (local-time events end
// last in UTC-12), so "ended" is never decided too early.
function endsAt(card) {
  const s = card.end || card.start;
  if (!s) return Infinity;
  const hasZone = /([zZ]|[+-]\d\d:?\d\d)$/.test(s);
  const t = Date.parse(hasZone ? s : s + "Z");
  return hasZone ? t : t + 12 * 3600e3;
}

async function getList() {
  try {
    const list = listEvents(doc(await get(`${BASE}/events/`)), BASE);
    if (list.length) return list;
    throw new Error("no events found on the page");
  } catch (e) {
    console.warn("Event list page failed, using the ScrapedDuck mirror:", e.message);
    const raw = JSON.parse(await get("https://raw.githubusercontent.com/bigfoott/ScrapedDuck/data/events.json"));
    return raw.map((r) => ({
      id: r.eventID, link: r.link, type: r.eventType, heading: r.heading, name: r.name, image: r.image,
      start: r.start, end: r.end,
    }));
  }
}

async function main() {
  let previous = {};
  try {
    for (const c of JSON.parse(fs.readFileSync(OUT, "utf8")).events || []) previous[c.id] = c;
  } catch (_) { /* first run */ }

  const list = await getList();
  console.log(`Found ${list.length} events`);
  const cards = [];
  let failed = 0;
  for (const ev of list) {
    try {
      const x = extractEvent(doc(await get(ev.link)));
      cards.push(buildCard(ev, x));
    } catch (e) {
      failed++;
      console.warn("Could not read", ev.link, e.message);
      if (previous[ev.id]) cards.push(previous[ev.id]);
    }
    await sleep(400); // be polite to Leek Duck
  }
  if (!cards.length) throw new Error("No events could be read; keeping the old file.");
  if (failed > list.length / 2 && Object.keys(previous).length) {
    throw new Error(`${failed} of ${list.length} pages failed; keeping the old file.`);
  }

  const now = Date.now();
  const kept = cards
    .filter((c) => endsAt(c) > now - KEEP_ENDED_HOURS * 3600e3)
    .sort((a, b) => String(a.start).localeCompare(String(b.start)));

  const out = { updated: new Date().toISOString(), source: "Leek Duck (leekduck.com)", events: kept };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(out) + "\n");
  console.log(`Wrote ${kept.length} events (${failed} pages failed)`);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
