// Builds docs/data/pokemon.json: every Pokémon form in Pokémon GO with its stats,
// types and moves, plus which ones can Dynamax or Gigantamax.
//   Game data: Niantic's Game Master as extracted by PokeMiners, in the tidy form
//   published at github.com/mgrann03/pokemon-resources (the data DialgaDex uses).
//   Dynamax list: scripts/dynamax.json, plus any Dynamax Pokémon Leek Duck has
//   announced in Max Battle events that have already started.
// Run: node scripts/build_pokemon.js
"use strict";

const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const OUT = path.join(ROOT, "docs", "data", "pokemon.json");
const SRC = "https://raw.githubusercontent.com/mgrann03/pokemon-resources/main/";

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

// Names people use: "Alolan Sandshrew", "Mega Charizard Y", "Kyurem (Black)"
const PREFIX = { Alola: "Alolan", Galarian: "Galarian", Galarian_standard: "Galarian", Hisuian: "Hisuian", Paldea: "Paldean", Paldea_combat: "Paldean", Paldea_blaze: "Paldean", Paldea_aqua: "Paldean", A: "Armored" };
function displayName(p) {
  if (/^Mega|^Primal/.test(p.name) || p.form === "Normal") return p.name;
  if (PREFIX[p.form]) {
    const extra = /^Paldea_(\w+)/.exec(p.form);
    return `${PREFIX[p.form]} ${p.name}${extra ? ` (${cap(extra[1])} Breed)` : ""}`;
  }
  return `${p.name} (${p.form.split("_").map(cap).join(" ")})`;
}
function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase(); }

// PokeMiners icon file for a form: pm6.icon.png, pm6.fMEGA_Y.icon.png, pm105.fALOLA.icon.png
function iconKey(p) {
  if (p.form === "Normal") return "";
  let f = p.form.toUpperCase();
  if (f === "MEGA" && / X$/.test(p.name)) f = "MEGA_X";
  if (f === "MEGAY") f = "MEGA_Y";
  if (f === "GALARIAN_STANDARD") f = "GALARIAN";
  return f;
}

function signature(p) {
  return JSON.stringify([p.types, p.stats, (p.fm || []).slice().sort(), (p.cm || []).slice().sort(), (p.elite_fm || []).slice().sort(), (p.elite_cm || []).slice().sort()]);
}

function normName(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

async function main() {
  const [pkm, fm, cm] = await Promise.all([
    getJSON(SRC + "pogo_pkm.min.json"),
    getJSON(SRC + "pogo_fm.json"),
    getJSON(SRC + "pogo_cm.json"),
  ]);

  // Dynamax list: our list plus newly announced ones from Leek Duck Max Battle events
  const dyn = JSON.parse(fs.readFileSync(path.join(__dirname, "dynamax.json"), "utf8"));
  const dmaxNames = new Set(dyn.dynamax.map(normName));
  try {
    const events = JSON.parse(fs.readFileSync(path.join(ROOT, "docs", "data", "events.json"), "utf8")).events || [];
    for (const ev of events) {
      if (!/max/.test(ev.type || "") || Date.parse(ev.start) > Date.now()) continue;
      const m = /^Dynamax (.+?) (during|in|Max Battle)/i.exec(ev.name || "");
      if (m) dmaxNames.add(normName(m[1]));
    }
  } catch (_) { /* no events yet */ }
  const gmax = new Map(dyn.gigantamax.map((g) => [normName(g.name), g]));

  // One entry per real form: drop costumes that are identical to another form
  const seen = new Map();
  const out = [];
  const order = pkm.slice().sort((a, b) => a.id - b.id || (a.form === "Normal" ? -1 : b.form === "Normal" ? 1 : 0));
  // Some Pokémon have a placeholder "Normal" form next to their real forms (Toxtricity,
  // Urshifu, Darmanitan, Giratina...). Skip the placeholder and keep each real form.
  const ALT_BASE = /^(Amped|Low_key|Standard|Rapid_strike|Single_strike|Altered|Incarnate|Aria|Ordinary|Hero|Average|Overcast|Plant|West_sea|Red_striped|Midday|Solo|Baile|Full_belly|Land)$/;
  const hasAlt = new Set(order.filter((p) => ALT_BASE.test(p.form)).map((p) => p.id));
  for (const p of order) {
    if (p.form === "Normal" && hasAlt.has(p.id)) continue;
    const sig = p.id + signature(p) + (ALT_BASE.test(p.form) ? p.form : "");
    if (seen.has(sig)) continue;
    seen.set(sig, true);
    const name = displayName(p);
    const e = {
      id: p.id,
      name,
      types: p.types,
      atk: p.stats.baseAttack,
      def: p.stats.baseDefense,
      sta: p.stats.baseStamina,
      fm: p.fm || [],
      cm: p.cm || [],
    };
    if (p.elite_fm && p.elite_fm.length) e.efm = p.elite_fm;
    if (p.elite_cm && p.elite_cm.length) e.ecm = p.elite_cm;
    if (p.shadow) e.shadow = 1;
    if (!p.released) e.unreleased = 1;
    if (/^Mega|^Primal/.test(p.name)) e.mega = 1;
    const cls = { POKEMON_CLASS_LEGENDARY: "legendary", POKEMON_CLASS_MYTHIC: "mythical", POKEMON_CLASS_ULTRA_BEAST: "ultra" }[p.class];
    if (cls) e.cls = cls;
    const ik = iconKey(p);
    if (ik) e.icon = ik;
    if (!e.mega && dmaxNames.has(normName(name))) e.dmax = 1;
    const g = !e.mega && gmax.get(normName(name));
    if (g) e.gmax = { move: g.move, type: g.type };
    out.push(e);
  }

  const moves = { fast: {}, charged: {} };
  for (const m of fm) moves.fast[m.name] = { type: m.type, power: m.power || 0, dur: m.duration, energy: m.energy_delta || 0 };
  for (const m of cm) moves.charged[m.name] = { type: m.type, power: m.power || 0, dur: m.duration, energy: -(m.energy_delta || 0), dws: m.damage_window_start || 0 };

  const data = { updated: new Date().toISOString(), source: "Pokémon GO Game Master (PokeMiners, via mgrann03/pokemon-resources)", pokemon: out, moves };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(data) + "\n");
  console.log(`Wrote ${out.length} Pokémon (${out.filter((e) => e.dmax).length} Dynamax, ${out.filter((e) => e.gmax).length} Gigantamax)`);
  const missing = [...dmaxNames].filter((n) => !out.some((e) => normName(e.name) === n));
  if (missing.length) console.warn("Dynamax names not matched:", missing.join(", "));
}

main().catch((e) => { console.error(e.message); process.exit(1); });
