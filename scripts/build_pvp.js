// Builds docs/data/pvp.json for the Battle League tab:
//   - every released Pokémon (and Shadow version) with base stats, types and evolutions,
//   - PvPoke's published overall rankings for Great, Ultra and Master League,
//   - the CP multiplier table (levels 1 to 51, half levels included).
// Sources: PvPoke (github.com/pvpoke/pvpoke, MIT licence) and the Pokémon GO Game Master
// as extracted by PokeMiners. Sprites reuse the icons worked out for docs/data/pokemon.json.
// Run: node scripts/build_pvp.js
"use strict";

const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const OUT = path.join(ROOT, "docs", "data", "pvp.json");
const PVPOKE = "https://raw.githubusercontent.com/pvpoke/pvpoke/master/src/data/";
const GAME_MASTER = "https://raw.githubusercontent.com/PokeMiners/game_masters/master/latest/latest.json";
const LEAGUES = { great: 1500, ultra: 2500, master: 10000 };

async function getJSON(url) {
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (e) {
      if (i === 2) throw new Error(`${url}: ${e.message}`);
      await new Promise((r) => setTimeout(r, 2000 * (i + 1)));
    }
  }
}

function cpmTable(gm) {
  const t = gm.find((x) => x.templateId === "PLAYER_LEVEL_SETTINGS");
  const whole = t.data.playerLevel.cpMultiplier; // index 0 = level 1
  const out = []; // index i = level 1 + i/2
  for (let i = 0; i < whole.length; i++) {
    out.push(+whole[i].toFixed(8));
    if (i + 1 < whole.length) out.push(+Math.sqrt((whole[i] ** 2 + whole[i + 1] ** 2) / 2).toFixed(8));
  }
  return out.slice(0, 101); // levels 1 .. 51
}

// "Sandshrew (Alolan)" -> "Alolan Sandshrew", to find the right sprite in pokemon.json
const REGION = { Alolan: "Alolan", Galarian: "Galarian", Hisuian: "Hisuian", Paldean: "Paldean" };
function ourName(n) {
  const m = n.match(/^(.*?) \((Alolan|Galarian|Hisuian|Paldean)\)$/);
  return m ? `${REGION[m[2]]} ${m[1]}` : n;
}

async function main() {
  const [gmp, gm, ...ranks] = await Promise.all([
    getJSON(PVPOKE + "gamemaster.min.json"),
    getJSON(GAME_MASTER),
    ...Object.values(LEAGUES).map((cp) => getJSON(`${PVPOKE}rankings/all/overall/rankings-${cp}.json`)),
  ]);

  let icons = new Map();
  try {
    const ours = JSON.parse(fs.readFileSync(path.join(ROOT, "docs", "data", "pokemon.json"), "utf8"));
    for (const p of ours.pokemon) if (p.icon) icons.set(p.name, p.icon);
  } catch (_) {}

  const moveName = Object.fromEntries(gmp.moves.map((m) => [m.moveId, m.name]));
  const released = gmp.pokemon.filter((p) => p.released && !/_mega|_primal/.test(p.speciesId) && !(p.tags || []).includes("duplicate"));
  const ids = new Set(released.map((p) => p.speciesId));
  const evol = {};
  for (const p of released) evol[p.speciesId] = ((p.family && p.family.evolutions) || []).filter((e) => ids.has(e));

  const mons = released.map((p) => {
    const shadow = p.speciesId.endsWith("_shadow");
    const plain = p.speciesName.replace(/ \(Shadow\)$/, "");
    const o = {
      id: p.speciesId,
      n: p.speciesName,
      dex: p.dex,
      t: p.types.filter((x) => x && x !== "none").map((x) => x[0].toUpperCase() + x.slice(1)),
      s: [p.baseStats.atk, p.baseStats.def, p.baseStats.hp],
    };
    const ic = icons.get(ourName(plain));
    if (ic) o.ic = ic;
    if (shadow) o.sh = 1;
    const base = shadow ? p.speciesId.replace(/_shadow$/, "") : p.speciesId;
    let ev = (evol[base] || []).map((e) => (shadow && ids.has(e + "_shadow") ? e + "_shadow" : e));
    if (ev.length) o.ev = ev;
    if (p.eliteMoves && p.eliteMoves.length) o.el = p.eliteMoves.map((m) => moveName[m] || m);
    return o;
  });

  const rankings = {};
  Object.keys(LEAGUES).forEach((lg, i) => {
    rankings[lg] = ranks[i]
      .filter((r) => ids.has(r.speciesId))
      .map((r) => [r.speciesId, r.score, (r.moveset || []).map((m) => moveName[m] || m)]);
  });

  const out = {
    updated: new Date().toISOString(),
    source: "PvPoke (pvpoke.com) rankings; Pokémon GO Game Master via PokeMiners",
    cpm: cpmTable(gm),
    pokemon: mons,
    rankings,
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(out));
  console.log(`pvp.json: ${mons.length} Pokémon, ${Object.entries(rankings).map(([k, v]) => k + " " + v.length).join(", ")}, ${(fs.statSync(OUT).size / 1024).toFixed(0)} KB`);
}

main().catch((e) => { console.error(e); process.exit(1); });
