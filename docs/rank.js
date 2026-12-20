// Battle maths for the Rankings tab. Plain functions, no page code, so it can be tested in Node.
//
// Raids: the community "comprehensive DPS" formula (GamePress), then a rating that weighs
// damage per second and total damage output the way raid rankings usually do:
//   rating = (DPS³ × TDO)^¼
// Max Battles: damage of the Max Move (Dynamax: the fast move's type; Gigantamax: its
// G-Max Move), bulk for tanks and HP for healers.
(function (root) {
  "use strict";

  const TYPES = ["Normal", "Fire", "Water", "Grass", "Electric", "Ice", "Fighting", "Poison", "Ground", "Flying", "Psychic", "Bug", "Rock", "Ghost", "Dragon", "Dark", "Steel", "Fairy"];

  // Attacking type -> { defending type: multiplier }
  const SE = 1.6, NVE = 0.625, IMM = 0.390625;
  const CHART = {
    Normal: { Rock: NVE, Ghost: IMM, Steel: NVE },
    Fire: { Fire: NVE, Water: NVE, Grass: SE, Ice: SE, Bug: SE, Rock: NVE, Dragon: NVE, Steel: SE },
    Water: { Fire: SE, Water: NVE, Grass: NVE, Ground: SE, Rock: SE, Dragon: NVE },
    Grass: { Fire: NVE, Water: SE, Grass: NVE, Poison: NVE, Ground: SE, Flying: NVE, Bug: NVE, Rock: SE, Dragon: NVE, Steel: NVE },
    Electric: { Water: SE, Grass: NVE, Electric: NVE, Ground: IMM, Flying: SE, Dragon: NVE },
    Ice: { Fire: NVE, Water: NVE, Grass: SE, Ice: NVE, Ground: SE, Flying: SE, Dragon: SE, Steel: NVE },
    Fighting: { Normal: SE, Ice: SE, Poison: NVE, Flying: NVE, Psychic: NVE, Bug: NVE, Rock: SE, Ghost: IMM, Dark: SE, Steel: SE, Fairy: NVE },
    Poison: { Grass: SE, Poison: NVE, Ground: NVE, Rock: NVE, Ghost: NVE, Steel: IMM, Fairy: SE },
    Ground: { Fire: SE, Grass: NVE, Electric: SE, Poison: SE, Flying: IMM, Bug: NVE, Rock: SE, Steel: SE },
    Flying: { Grass: SE, Electric: NVE, Fighting: SE, Bug: SE, Rock: NVE, Steel: NVE },
    Psychic: { Fighting: SE, Poison: SE, Psychic: NVE, Dark: IMM, Steel: NVE },
    Bug: { Fire: NVE, Grass: SE, Fighting: NVE, Poison: NVE, Flying: NVE, Psychic: SE, Ghost: NVE, Dark: SE, Steel: NVE, Fairy: NVE },
    Rock: { Fire: SE, Ice: SE, Fighting: NVE, Ground: NVE, Flying: SE, Bug: SE, Steel: NVE },
    Ghost: { Normal: IMM, Psychic: SE, Ghost: SE, Dark: NVE },
    Dragon: { Dragon: SE, Steel: NVE, Fairy: IMM },
    Dark: { Fighting: NVE, Psychic: SE, Ghost: SE, Dark: NVE, Fairy: NVE },
    Steel: { Fire: NVE, Water: NVE, Electric: NVE, Ice: SE, Rock: SE, Steel: NVE, Fairy: SE },
    Fairy: { Fire: NVE, Fighting: SE, Poison: NVE, Dragon: SE, Dark: SE, Steel: NVE },
  };
  function effectiveness(attackType, defTypes) {
    return defTypes.reduce((m, t) => m * ((CHART[attackType] || {})[t] || 1), 1);
  }
  // How each attacking type hits a Pokémon: sorted weaknesses and resistances
  function matchups(defTypes) {
    const weak = [], resist = [];
    for (const t of TYPES) {
      const m = effectiveness(t, defTypes);
      if (m > 1.01) weak.push({ type: t, mult: m });
      else if (m < 0.99) resist.push({ type: t, mult: m });
    }
    weak.sort((a, b) => b.mult - a.mult);
    resist.sort((a, b) => a.mult - b.mult);
    return { weak, resist };
  }

  const CPM = { 40: 0.7903, 50: 0.84029999 };
  const BOSS_DEF = 180;          // typical raid boss Defense used for generic rankings
  const Y_NUM = 900;             // incoming boss DPS ≈ 900 / your Defense

  function stats(p, { level = 40, shadow = false } = {}) {
    const c = CPM[level];
    let atk = (p.atk + 15) * c, def = (p.def + 15) * c;
    const hp = Math.floor((p.sta + 15) * c);
    if (shadow) { atk *= 1.2; def *= 5 / 6; }
    return { atk, def, hp };
  }
  function maxCP(p, level = 40) {
    const c = CPM[level];
    return Math.max(10, Math.floor(((p.atk + 15) * Math.sqrt(p.def + 15) * Math.sqrt(p.sta + 15) * c * c) / 10));
  }

  function hit(power, atk, mult, def = BOSS_DEF) {
    return Math.floor(0.5 * power * (atk / def) * mult) + 1;
  }

  // One fast + charged move pair. Returns DPS, TDO and the combined rating.
  // ctx (optional) describes a specific boss: { def, types, y(defenderTypes) }
  function moveset(p, st, fm, cm, extra = 1, ctx = null) {
    let fStab = p.types.includes(fm.type) ? 1.2 : 1;
    let cStab = p.types.includes(cm.type) ? 1.2 : 1;
    let y = Y_NUM / st.def;
    const def = ctx ? ctx.def : BOSS_DEF;
    if (ctx) {
      fStab *= effectiveness(fm.type, ctx.types);
      cStab *= effectiveness(cm.type, ctx.types);
      y *= ctx.y(p.types);
    }
    const FD = fm.dur / 1000, CD = cm.dur / 1000, CDWS = (cm.dws || 0) / 1000;
    const FDmg = hit(fm.power, st.atk, fStab * extra, def), CDmg = hit(cm.power, st.atk, cStab * extra, def);
    const FE = fm.energy;
    let CE = cm.energy;
    const FDPS = FDmg / FD, FEPS = FE / FD, CDPS = CDmg / CD;
    if (CE >= 100) CE = CE + 0.5 * FE + 0.5 * y * CDWS;
    const CEPS = CE / CD;
    const x = 0.5 * cm.energy + 0.5 * FE;
    let dps = (FDPS * CEPS + CDPS * FEPS) / (CEPS + FEPS) + ((CDPS - FDPS) / (CEPS + FEPS)) * (0.5 - x / st.hp) * y;
    dps = Math.max(Math.min(FDPS, CDPS), Math.min(Math.max(FDPS, CDPS), dps));
    const tdo = (dps * st.hp) / y;
    return { dps, tdo, rating: Math.pow(dps * dps * dps * tdo, 0.25) };
  }

  // Charged moves that power the user up in raids for the rest of the fight (Game Master
  // "attackDefenseBonus" for COMBAT_TYPE_RAID): treated as on for the whole battle.
  const RAID_BONUS = { "Behemoth Blade": { atk: 1.1 }, "Behemoth Bash": { def: 1.1 } };

  // Best movesets for one Pokémon (optionally only moves of one type)
  function movesets(p, moves, { shadow = false, elite = true, type = null, level = 40, ctx = null } = {}) {
    const st = stats(p, { level, shadow });
    const extra = p.mega ? 1.1 : 1;
    const fms = p.fm.concat(elite ? p.efm || [] : []);
    const cms = p.cm.concat(elite ? p.ecm || [] : []);
    const out = [];
    for (const f of fms) {
      const fm = moves.fast[f];
      if (!fm || !fm.dur || (type && fm.type !== type)) continue;
      for (const c of cms) {
        const cm = moves.charged[c];
        if (!cm || !cm.dur || (type && cm.type !== type)) continue;
        const bonus = RAID_BONUS[c];
        const st2 = bonus ? { atk: st.atk * (bonus.atk || 1), def: st.def * (bonus.def || 1), hp: st.hp } : st;
        const r = moveset(p, st2, fm, cm, extra, ctx);
        if (!(r.rating > 0) || !isFinite(r.rating)) continue;
        out.push(Object.assign(r, { fm: f, cm: c, fmElite: !p.fm.includes(f), cmElite: !p.cm.includes(c), fmType: fm.type, cmType: cm.type }));
      }
    }
    return out.sort((a, b) => b.rating - a.rating);
  }

  // Raid ranking rows. opts: { type, shadow, mega, legendary, elite, unreleased, level }
  function raidRanking(list, moves, opts = {}) {
    const rows = [];
    for (const p of list) {
      if (p.unreleased && !opts.unreleased) continue;
      if (p.mega && !opts.mega) continue;
      if (p.cls && !opts.legendary) continue;
      const variants = [false];
      if (p.shadow && opts.shadow && !p.unreleased) variants.push(true);
      for (const sh of variants) {
        const best = movesets(p, moves, { shadow: sh, elite: opts.elite !== false, type: opts.type || null, level: opts.level || 40, ctx: opts.ctx || null })[0];
        if (best) rows.push({ p, shadow: sh, best });
      }
    }
    rows.sort((a, b) => b.best.rating - a.best.rating);
    const top = rows.length ? rows[0].best.rating : 1;
    rows.forEach((r, i) => { r.rank = i + 1; r.pct = (r.best.rating / top) * 100; });
    return rows;
  }

  // ---- Max Battles ----
  const MAX_POWER = [250, 300, 350];   // Max Attack, levels 1-3
  const GMAX_POWER = [350, 400, 450];  // G-Max Moves, levels 1-3

  // Attackers: damage of one Max Move against a typical boss, at Max Move level 3.
  function maxAttackers(list, moves, opts = {}) {
    const rows = [];
    for (const p of list) {
      const st = stats(p, { level: opts.level || 40 });
      const fms = p.fm.concat(p.efm || []);
      const forms = [];
      if (p.dmax) forms.push({ gmax: false });
      if (p.gmax && opts.gmax !== false) forms.push({ gmax: true });
      for (const f of forms) {
        let best = null;
        for (const name of fms) {
          const fm = moves.fast[name];
          if (!fm || !fm.dur) continue;
          const type = f.gmax ? p.gmax.type : fm.type;
          if (opts.type && type !== opts.type) continue;
          const stab = p.types.includes(type) ? 1.2 : 1;
          const power = (f.gmax ? GMAX_POWER : MAX_POWER)[2];
          const dmg = hit(power, st.atk, stab);
          // Fast move damage per second fills the Max Meter; used to break ties.
          const fdps = hit(fm.power, st.atk, (p.types.includes(fm.type) ? 1.2 : 1)) / (fm.dur / 1000);
          const cand = { dmg, type, fm: name, fmElite: !p.fm.includes(name), fdps, move: f.gmax ? p.gmax.move : `Max ${maxMoveName(type)}` };
          if (!best || cand.dmg > best.dmg || (cand.dmg === best.dmg && cand.fdps > best.fdps)) best = cand;
        }
        if (best) rows.push({ p, gmax: f.gmax, best, score: best.dmg });
      }
    }
    return finish(rows);
  }

  // Tanks: bulk (Defense × HP). Healers: HP. Both at level 40, perfect IVs.
  function maxDefenders(list, moves, opts = {}) {
    const rows = [];
    for (const p of list) {
      if (!p.dmax && !p.gmax) continue;
      if (opts.type && !p.types.includes(opts.type)) continue;
      const st = stats(p, { level: opts.level || 40 });
      const score = opts.role === "healer" ? st.hp : (st.def * st.hp) / 100;
      const fms = p.fm.concat(p.efm || []).filter((n) => moves.fast[n] && moves.fast[n].dur);
      // Tanks want a quick fast move to keep the Max Meter charging
      const quick = fms.slice().sort((a, b) => moves.fast[a].dur - moves.fast[b].dur)[0] || "";
      rows.push({ p, gmax: false, best: { fm: quick, def: st.def, hp: st.hp }, score });
    }
    return finish(rows);
  }

  function finish(rows) {
    rows.sort((a, b) => b.score - a.score || (b.best.fdps || 0) - (a.best.fdps || 0));
    const top = rows.length ? rows[0].score : 1;
    rows.forEach((r, i) => { r.rank = i + 1; r.pct = (r.score / top) * 100; });
    return rows;
  }

  // ---- A specific boss ----
  // Raid boss CP multipliers by tier; Max Battle bosses use the 5-star value.
  const BOSS_CPM = { 1: 0.5974, 3: 0.73, 5: 0.79, mega: 0.79, shadow: 0.79, max: 0.79 };
  const TYPICAL_BOSS_ATK = 210; // the attack the generic rankings assume
  // How hard a boss hits a defender of these types: its Attack, and the average type
  // multiplier of the moves it can know (fast and charged weighed equally).
  function bossContext(boss, moves, tier = 5) {
    const cpm = BOSS_CPM[String(tier).toLowerCase()] || 0.79;
    const atk = (boss.atk + 15) * cpm, def = (boss.def + 15) * cpm;
    const typesOf = (names, book) => names.map((n) => book[n] && book[n].type).filter(Boolean);
    const fT = typesOf(boss.fm.concat(boss.efm || []), moves.fast);
    const cT = typesOf(boss.cm.concat(boss.ecm || []), moves.charged);
    const avg = (ts, dt) => (ts.length ? ts.reduce((a, t) => a + effectiveness(t, dt) * (boss.types.includes(t) ? 1.2 : 1), 0) / ts.length : 1.1);
    const cache = new Map();
    const incoming = (dt) => {
      const k = dt.join("/");
      if (!cache.has(k)) cache.set(k, (avg(fT, dt) + avg(cT, dt)) / 2 / 1.1);
      return cache.get(k);
    };
    return { def, atk, types: boss.types, incoming, y: (dt) => (atk / TYPICAL_BOSS_ATK) * incoming(dt), moveTypes: [...new Set(fT.concat(cT))] };
  }

  // Best raid counters against one boss (all forms allowed by opts, like raidRanking)
  function raidCounters(list, moves, boss, opts = {}) {
    const ctx = bossContext(boss, moves, opts.tier || 5);
    return raidRanking(list, moves, Object.assign({ shadow: true, mega: true, legendary: true, elite: true }, opts, { ctx }));
  }

  // Max Battle counters against one boss: attackers by Max Move damage (type effectiveness
  // included), tanks by bulk against the boss's move types.
  function maxCounters(list, moves, boss, opts = {}) {
    const ctx = bossContext(boss, moves, "max");
    const rows = [];
    for (const p of list) {
      if (!p.dmax && !p.gmax) continue;
      const st = stats(p, { level: 40 });
      if (opts.role === "tanks") {
        const score = (st.def * st.hp) / 100 / ctx.incoming(p.types);
        const fms = p.fm.concat(p.efm || []).filter((n) => moves.fast[n] && moves.fast[n].dur);
        const quick = fms.slice().sort((a, b) => moves.fast[a].dur - moves.fast[b].dur)[0] || "";
        rows.push({ p, gmax: false, best: { fm: quick, def: st.def, hp: st.hp, takes: ctx.incoming(p.types) }, score });
        continue;
      }
      const forms = [];
      if (p.dmax) forms.push(false);
      if (p.gmax && opts.gmax !== false) forms.push(true);
      for (const g of forms) {
        let best = null;
        for (const name of p.fm.concat(p.efm || [])) {
          const fm = moves.fast[name];
          if (!fm || !fm.dur) continue;
          const type = g ? p.gmax.type : fm.type;
          const mult = (p.types.includes(type) ? 1.2 : 1) * effectiveness(type, ctx.types);
          const dmg = hit((g ? GMAX_POWER : MAX_POWER)[2], st.atk, mult, ctx.def);
          const fdps = hit(fm.power, st.atk, (p.types.includes(fm.type) ? 1.2 : 1) * effectiveness(fm.type, ctx.types), ctx.def) / (fm.dur / 1000);
          const cand = { dmg, type, fm: name, fmElite: !p.fm.includes(name), fdps, move: g ? p.gmax.move : `Max ${maxMoveName(type)}` };
          if (!best || cand.dmg > best.dmg || (cand.dmg === best.dmg && cand.fdps > best.fdps)) best = cand;
        }
        if (best) rows.push({ p, gmax: g, best, score: best.dmg });
      }
    }
    return finish(rows);
  }

  const MAX_NAMES = { Normal: "Strike", Fire: "Flare", Water: "Geyser", Grass: "Overgrowth", Electric: "Lightning", Ice: "Hailstorm", Fighting: "Knuckle", Poison: "Ooze", Ground: "Quake", Flying: "Airstream", Psychic: "Mindstorm", Bug: "Flutterby", Rock: "Rockfall", Ghost: "Phantasm", Dragon: "Wyrmwind", Dark: "Darkness", Steel: "Steelspike", Fairy: "Starfall" };
  function maxMoveName(type) { return MAX_NAMES[type] || "Strike"; }

  const api = { TYPES, effectiveness, matchups, stats, maxCP, movesets, raidRanking, maxAttackers, maxDefenders, maxMoveName, bossContext, raidCounters, maxCounters };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Rank = api;
})(typeof self !== "undefined" ? self : this);
