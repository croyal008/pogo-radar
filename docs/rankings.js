// Rankings tab: raid attackers and Max Battle rankings, with filters and Pokémon cards.
"use strict";
{
  const R = window.Rank;
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const store = {
    get(k, d) { try { const v = localStorage.getItem("pogo." + k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } },
    set(k, v) { try { localStorage.setItem("pogo." + k, JSON.stringify(v)); } catch (_) {} },
  };

  const TYPE_COLOR = {
    Normal: "#9fa19f", Fire: "#f08030", Water: "#4f8fdc", Grass: "#4cae4c", Electric: "#e8c120", Ice: "#4fc1c9",
    Fighting: "#d3425f", Poison: "#a855c7", Ground: "#d27d46", Flying: "#7f9fe0", Psychic: "#f2637a", Bug: "#8ab01f",
    Rock: "#b8a46a", Ghost: "#5c6bc0", Dragon: "#0c69c8", Dark: "#5a5566", Steel: "#4f8f9f", Fairy: "#e27fd8",
  };
  const ICON_BASE = "https://raw.githubusercontent.com/PokeMiners/pogo_assets/master/Images/Pokemon/Addressable%20Assets/";
  const PAGE = 50;

  const state = {
    data: null,
    mode: store.get("rk.mode", "raid"),          // raid | max
    role: store.get("rk.role", "attackers"),     // attackers | tanks | healers
    type: store.get("rk.type", ""),
    f: Object.assign({ shadow: true, mega: true, legendary: true, elite: true, unreleased: false, gmax: true }, store.get("rk.f", {})),
    q: "",
    shown: PAGE,
    cache: new Map(),
    boss: null,                                  // { name, kind: raid|max, tier, label }
    bossRole: "attackers",
    rocketFilter: store.get("rk.rocket", "all"), // all | leaders | grunts
    extras: null, events: null,
  };
  if (!["raid", "max", "boss", "rocket"].includes(state.mode)) state.mode = "raid";

  // ---------- tabs ----------
  const tabs = { events: $("#view-events"), rank: $("#view-rank"), pvp: $("#view-pvp") };
  const scrollPos = {};
  let current = "events";
  function showTab(name, save = true) {
    if (!tabs[name]) name = "events";
    if (name === current && !tabs[name].hidden) return;
    scrollPos[current] = window.scrollY;
    for (const [k, el] of Object.entries(tabs)) el.hidden = k !== name;
    for (const b of document.querySelectorAll(".tabbar button")) b.toggleAttribute("aria-current", b.dataset.tab === name);
    current = name;
    if (save) store.set("tab", name);
    window.scrollTo(0, scrollPos[name] || 0);
    if (name === "rank") ensureData();
    if (name === "pvp" && window.PvPTab) window.PvPTab.show();
  }
  document.querySelector(".tabbar").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-tab]");
    if (!b) return;
    if (b.dataset.tab === current) { window.scrollTo({ top: 0, behavior: "smooth" }); return; }
    showTab(b.dataset.tab);
  });

  // ---------- helpers ----------
  function iconUrl(p) { return `${ICON_BASE}pm${p.id}${p.icon ? ".f" + p.icon : ""}.icon.png`; }
  function sprite(p, size = 44) {
    const fb = esc(p.name.replace(/^(Mega|Primal|Alolan|Galarian|Hisuian|Paldean|Armored)\s+/, "").slice(0, 2));
    return `<img class="rk-img" src="${esc(iconUrl(p))}" alt="" width="${size}" height="${size}" loading="lazy" referrerpolicy="no-referrer" data-base="${esc(ICON_BASE + "pm" + p.id + ".icon.png")}" data-fb="${fb}">`;
  }
  function typePill(t) { return `<span class="tp" style="--tc:${TYPE_COLOR[t] || "#888"}">${esc(t)}</span>`; }
  function badges(p, shadow, gmax) {
    let b = "";
    if (shadow) b += `<span class="bd bd-shadow">Shadow</span>`;
    if (p.cls) b += `<span class="bd">${p.cls === "ultra" ? "Ultra Beast" : p.cls === "mythical" ? "Mythical" : "Legendary"}</span>`;
    if (p.unreleased && state.mode === "raid") b += `<span class="bd bd-un">Unreleased</span>`;
    return b;
  }
  const star = (elite) => (elite ? `<sup class="el" title="Elite TM move">★</sup>` : "");

  // ---------- data ----------
  let loading = null;
  function ensureData() {
    if (state.data || loading) return loading;
    loading = fetch("data/pokemon.json", { cache: "no-cache" })
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then((d) => { state.data = d; state.byName = new Map(d.pokemon.map((p) => [p.name, p])); renderControls(); render(); return loadExtras(); })
      .catch(() => { $("#rank-list").innerHTML = `<p class="empty">Couldn’t load Pokémon data. Check your connection and reopen the tab.</p>`; loading = null; });
    return loading;
  }

  let extrasLoading = null;
  function loadExtras() {
    if (state.extras || extrasLoading) return extrasLoading;
    const get = (u) => fetch(u, { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    extrasLoading = Promise.all([get("data/extras.json"), get("data/events.json")]).then(([x, ev]) => {
      state.extras = x || { raids: [], rocket: [] };
      state.events = (ev && ev.events) || [];
      if (state.mode === "boss" || state.mode === "rocket") render();
      return state.extras;
    });
    return extrasLoading;
  }

  // Our Pokémon entry for a name Leek Duck uses ("Mega Froslass" falls back to Froslass)
  function findMon(name) {
    if (!state.byName || !name) return null;
    const n = name.replace(/\s+/g, " ").trim();
    return state.byName.get(n) || state.byName.get(n.replace(/^(Mega|Shadow|Dynamax|Gigantamax) /, "")) ||
      state.data.pokemon.find((p) => p.name.startsWith(n + " (")) || null;
  }

  // Bosses to show: Leek Duck's current raid bosses, Shadow raids running now, and Max Battle
  // bosses live now or within the next week.
  function bossList() {
    const groups = [];
    const now = Date.now(), week = now + 7 * 864e5;
    const toMs = (s) => (s ? new Date(s).getTime() : NaN);
    const raidTier = (t) => (/mega/i.test(t) ? "mega" : /5/.test(t) ? 5 : /3/.test(t) ? 3 : /1/.test(t) ? 1 : 5);
    for (const t of (state.extras && state.extras.raids) || []) {
      groups.push({ title: t.label, items: t.bosses.map((b) => ({ name: b.name, kind: "raid", tier: raidTier(t.tier + " " + t.label), shiny: b.shiny })) });
    }
    const shadow = [], max = [];
    for (const e of state.events || []) {
      const s = toMs(e.start), en = toMs(e.end);
      if (e.category === "raids" && s <= now && en > now) {
        for (const g of e.raids || []) if (/shadow/i.test(g.tier)) for (const p of g.pokemon) shadow.push({ name: p.name, kind: "raid", tier: "shadow", shadow: true, shiny: p.shiny });
      }
      if (e.category === "max" && en > now && s < week) {
        const names = (e.featured || []).map((p) => p.name).filter((n) => /Dynamax|Gigantamax/.test(n));
        const m = e.name.match(/(Dynamax|Gigantamax)\s+(.+?)(?:\s+during\b|\s+Max Battle|$)/);
        if (!names.length && m) names.push(m[1] + " " + m[2]);
        const when = s <= now ? "Now" : new Date(s).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
        for (const n of names) max.push({ name: n.replace(/^(Dynamax|Gigantamax)\s+/, ""), gmax: /^Gigantamax/.test(n), kind: "max", tier: "max", when });
      }
    }
    if (shadow.length) groups.push({ title: "Shadow Raids", items: shadow });
    if (max.length) groups.push({ title: "Max Battles this week", items: max });
    return groups;
  }

  function rows() {
    const d = state.data;
    const key = JSON.stringify([state.mode, state.role, state.type, state.f]);
    if (state.cache.has(key)) return state.cache.get(key);
    let out;
    if (state.mode === "boss") {
      const b = state.boss, p = findMon(b.name);
      const k2 = JSON.stringify([b, state.bossRole, state.f]);
      if (state.cache.has(k2)) return state.cache.get(k2);
      out = !p ? [] : b.kind === "max"
        ? R.maxCounters(d.pokemon, d.moves, p, { role: state.bossRole, gmax: state.f.gmax })
        : R.raidCounters(d.pokemon, d.moves, p, Object.assign({}, state.f, { tier: b.tier, unreleased: false }));
      state.cache.set(k2, out);
      return out;
    } else if (state.mode === "raid") {
      out = R.raidRanking(d.pokemon, d.moves, Object.assign({ type: state.type || null }, state.f));
    } else if (state.role === "attackers") {
      out = R.maxAttackers(d.pokemon, d.moves, { type: state.type || null, gmax: state.f.gmax });
    } else {
      out = R.maxDefenders(d.pokemon, d.moves, { type: state.type || null, role: state.role === "healers" ? "healer" : "tank" });
    }
    state.cache.set(key, out);
    return out;
  }

  // ---------- controls ----------
  function renderControls() {
    for (const b of document.querySelectorAll("#view-rank .mode button")) b.setAttribute("aria-selected", String(b.dataset.mode === state.mode));
    $("#type-chips").innerHTML = [`<button class="chip" data-type="" aria-pressed="${!state.type}">All types</button>`]
      .concat(R.TYPES.map((t) => `<button class="chip tchip" data-type="${t}" style="--tc:${TYPE_COLOR[t]}" aria-pressed="${state.type === t}"><img class="ticon" src="icons/types/${t.toLowerCase()}.png" alt="" width="22" height="22">${t}</button>`))
      .join("");
    let filters;
    const special = state.mode === "boss" || state.mode === "rocket";
    $("#type-chips").hidden = special;
    $("#rank-searchrow").hidden = special;
    if (state.mode === "rocket") {
      filters = [["all", "All"], ["leaders", "Giovanni & Leaders"], ["grunts", "Grunts"]]
        .map(([k, l]) => `<button class="chip" data-rocket="${k}" aria-pressed="${state.rocketFilter === k}">${l}</button>`).join("");
    } else if (state.mode === "boss") {
      if (!state.boss) filters = "";
      else if (state.boss.kind === "max") {
        filters = [["attackers", "Attackers"], ["tanks", "Tanks"]]
          .map(([k, l]) => `<button class="chip" data-brole="${k}" aria-pressed="${state.bossRole === k}">${l}</button>`).join("");
        if (state.bossRole === "attackers") filters += `<button class="chip fchip" data-f="gmax" aria-pressed="${state.f.gmax}">${state.f.gmax ? "✓ " : ""}Gigantamax</button>`;
      } else {
        filters = [["shadow", "Shadow"], ["mega", "Mega"], ["legendary", "Legendary"], ["elite", "Elite TM moves"]]
          .map(([k, l]) => `<button class="chip fchip" data-f="${k}" aria-pressed="${!!state.f[k]}">${state.f[k] ? "✓ " : ""}${l}</button>`).join("");
      }
    } else if (state.mode === "raid") {
      filters = [["shadow", "Shadow"], ["mega", "Mega"], ["legendary", "Legendary"], ["elite", "Elite TM moves"], ["unreleased", "Unreleased"]]
        .map(([k, l]) => `<button class="chip fchip" data-f="${k}" aria-pressed="${!!state.f[k]}">${state.f[k] ? "✓ " : ""}${l}</button>`).join("");
    } else {
      filters = [["attackers", "Attackers"], ["tanks", "Tanks"], ["healers", "Healers"]]
        .map(([k, l]) => `<button class="chip" data-role="${k}" aria-pressed="${state.role === k}">${l}</button>`).join("");
      if (state.role === "attackers") filters += `<button class="chip fchip" data-f="gmax" aria-pressed="${state.f.gmax}">${state.f.gmax ? "✓ " : ""}Gigantamax</button>`;
    }
    $("#rank-filters").innerHTML = filters;
    $("#rank-filters").hidden = !filters;
    if (special) {
      $("#rank-sub").textContent = state.mode === "rocket" ? "Team GO Rocket lineups and counters"
        : state.boss ? `Counters for ${state.boss.kind === "max" ? (state.boss.gmax ? "Gigantamax " : "Dynamax ") : state.boss.tier === "shadow" ? "Shadow " : ""}${state.boss.name}` : "Current bosses · tap one for counters";
      $("#rank-foot").textContent = state.mode === "rocket"
        ? "Lineups from Leek Duck. Counters are strong attackers of the types that hit most of the lineup super effectively (Mega Evolution can't be used against Team GO Rocket)."
        : state.boss && state.boss.kind === "max"
          ? "Attackers: damage of one level-3 Max Move against this boss, type effectiveness included. Tanks: bulk divided by how hard the boss's moves hit them. Level 40, perfect IVs. An estimate, not a simulation."
          : "Ranked against this boss: its typing and Defense, and how hard its possible moves hit each attacker. Level 40, perfect IVs. An estimate, like DialgaDex's; real fights vary with the boss's moves. Bosses from Leek Duck.";
      return;
    }
    const sub = state.mode === "raid"
      ? `Best ${state.type ? state.type + "-type " : ""}raid attackers`
      : `Best ${state.type ? state.type + " " : ""}Max Battle ${state.role}`;
    $("#rank-sub").textContent = sub;
    $("#rank-foot").textContent = state.mode === "raid"
      ? "% = rating compared with #1, weighing damage per second and how long it survives (the community raid formula, as on DialgaDex). Level 40, perfect IVs, typical raid boss. ★ = Elite TM move. Game data from the Pokémon GO Game Master via PokeMiners."
      : state.role === "attackers"
        ? "Damage of one level-3 Max Move against a typical boss (Dynamax: the fast move's type; Gigantamax: its G-Max Move). Level 40, perfect IVs. Ties go to the faster fast move, which fills the Max Meter sooner."
        : state.role === "tanks"
          ? "Bulk = Defense × HP at level 40, perfect IVs. The fast move shown is its quickest, to keep the Max Meter charging. Pick a type to see tanks of that type."
          : "Max Spirit heals based on HP, so healers are ranked by HP at level 40, perfect IVs.";
  }

  function rowHTML(r) {
    const p = r.p;
    let moves, value, unit;
    const maxMode = state.mode === "max" || (state.mode === "boss" && state.boss && state.boss.kind === "max");
    const role = state.mode === "boss" ? state.bossRole : state.role;
    if (!maxMode) {
      moves = `${esc(r.best.fm)}${star(r.best.fmElite)} · ${esc(r.best.cm)}${star(r.best.cmElite)}`;
      value = r.pct.toFixed(0) + "%"; unit = `${r.best.dps.toFixed(1)} DPS`;
    } else if (role === "attackers") {
      moves = `${typePill(r.best.type)} ${esc(r.best.move)} <span class="via">via ${esc(r.best.fm)}${star(r.best.fmElite)}</span>`;
      value = r.best.dmg; unit = "damage";
    } else if (role === "tanks") {
      moves = `${p.types.map(typePill).join(" ")} <span class="via">${esc(r.best.fm)}</span>`;
      value = Math.round(r.score); unit = "bulk";
    } else {
      moves = `${p.types.map(typePill).join(" ")}`;
      value = r.best.hp; unit = "HP";
    }
    const key = `${p.name}|${r.shadow ? 1 : 0}|${r.gmax ? 1 : 0}`;
    return `<button class="rk" data-key="${esc(key)}">
      <span class="rk-n">${r.rank}</span>
      ${sprite(p)}
      <span class="rk-main">
        <span class="rk-name">${r.shadow ? "Shadow " : ""}${r.gmax ? "Gigantamax " : ""}${esc(p.name)} ${badges(p, r.shadow, r.gmax)}</span>
        <span class="rk-moves">${moves}</span>
      </span>
      <span class="rk-val"><b>${value}</b><span class="pbar"><i style="width:${r.pct.toFixed(1)}%"></i></span><small>${unit}</small></span>
    </button>`;
  }

  function render() {
    if (!state.data) return;
    if (state.mode === "rocket") return renderRocket();
    if (state.mode === "boss" && !state.boss) return renderBosses();
    if (state.mode === "boss") return renderCounters();
    const all = rows();
    const q = state.q.trim().toLowerCase();
    const list = q ? all.filter((r) => (`${r.shadow ? "shadow " : ""}${r.gmax ? "gigantamax " : ""}${r.p.name}`).toLowerCase().includes(q)) : all;
    const box = $("#rank-list");
    if (!list.length) { box.innerHTML = `<p class="empty">${q ? "No Pokémon match that search here." : "Nothing to rank with these filters."}</p>`; return; }
    const n = q ? list.length : Math.min(state.shown, list.length);
    box.innerHTML = list.slice(0, n).map(rowHTML).join("") +
      (n < list.length ? `<button class="more-btn" id="rk-more">Show more (${list.length - n} left)</button>` : "");
  }

  // ---------- Bosses ----------
  function monSprite(name, size = 44) {
    const p = findMon(name);
    return p ? sprite(p, size) : `<span class="rk-fb">${esc(name.slice(0, 2))}</span>`;
  }
  const tierLabel = (b) => (b.kind === "max" ? (b.gmax ? "Gigantamax" : "Dynamax") + (b.when ? ` · ${b.when}` : "") : b.tier === "shadow" ? "Shadow raid" : b.tier === "mega" ? "Mega raid" : `${b.tier}-star raid`);
  function renderBosses() {
    const box = $("#rank-list");
    if (!state.extras) { box.innerHTML = `<p class="empty">Loading bosses…</p>`; loadExtras(); return; }
    const groups = bossList();
    if (!groups.length) { box.innerHTML = `<p class="empty">No boss list right now. Check back after the next update.</p>`; return; }
    box.innerHTML = groups.map((g) => `<h3 class="group-h">${esc(g.title)}</h3>` + g.items.map((b) => {
      const p = findMon(b.name);
      const key = JSON.stringify({ name: b.name, kind: b.kind, tier: b.tier, gmax: !!b.gmax });
      return `<button class="rk boss" data-boss="${esc(key)}">
        <span class="rk-n">${b.shiny ? `<span class="shiny-dot" title="Can be Shiny">✦</span>` : ""}</span>
        ${monSprite(b.name)}
        <span class="rk-main">
          <span class="rk-name">${b.tier === "shadow" ? "Shadow " : ""}${b.gmax ? "Gigantamax " : ""}${esc(b.name)}</span>
          <span>${p ? p.types.map(typePill).join(" ") : ""}</span>
          <span class="rk-moves">${esc(tierLabel(b))}</span>
        </span>
        <span class="rk-val"><small>Counters</small><b class="chev-r">›</b></span>
      </button>`;
    }).join("")).join("");
  }
  function renderCounters() {
    const b = state.boss, p = findMon(b.name), box = $("#rank-list");
    if (!p) { box.innerHTML = `<button class="back-btn" id="boss-back">‹ All bosses</button><p class="empty">No game data for ${esc(b.name)} yet.</p>`; return; }
    const mu = R.matchups(p.types);
    const list = rows();
    const n = Math.min(state.shown, list.length);
    box.innerHTML = `<button class="back-btn" id="boss-back">‹ All bosses</button>
      <section class="boss-card">
        ${sprite(p, 56)}
        <div>
          <div class="rk-name">${b.tier === "shadow" ? "Shadow " : ""}${b.gmax ? "Gigantamax " : ""}${esc(p.name)}</div>
          <div>${p.types.map(typePill).join(" ")} <span class="rk-moves">${esc(tierLabel(b))}</span></div>
          <div class="boss-weak"><span>Weak to</span> ${mu.weak.map((x) => typePill(x.type) + (x.mult > 2 ? "<b>×2</b>" : "")).join(" ") || "nothing"}</div>
        </div>
      </section>` +
      list.slice(0, n).map(rowHTML).join("") +
      (n < list.length ? `<button class="more-btn" id="rk-more">Show more (${list.length - n} left)</button>` : "");
  }
  function openBoss(b) {
    state.mode = "boss"; store.set("rk.mode", "boss");
    state.boss = b; state.bossRole = "attackers"; state.shown = 20;
    renderControls(); render(); window.scrollTo(0, 0);
  }

  // ---------- Team GO Rocket ----------
  // Best attacking type for one slot: the highest average multiplier over the Pokémon it may be
  function slotType(slot) {
    // Most Pokémon hit super effectively first, then the higher average multiplier
    let best = null, bestN = 0, bestV = 0;
    for (const t of R.TYPES) {
      const es = slot.pokemon.map((m) => R.effectiveness(t, m.types));
      const n = es.filter((e) => e > 1.01).length - es.filter((e) => e < 0.99).length * 0.5;
      const v = es.reduce((a, e) => a + e, 0) / es.length;
      if (n > bestN + 1e-9 || (Math.abs(n - bestN) < 1e-9 && v > bestV)) { best = t; bestN = n; bestV = v; }
    }
    return bestN > 0 ? best : null;
  }
  // Counters: top attackers of the slot types (last slots first: they're the toughest)
  function rocketPlan(prof) {
    const slotTypes = prof.slots.map(slotType);
    const types = [...new Set(slotTypes.slice().reverse().filter(Boolean))].slice(0, 3);
    const picks = [];
    for (const t of types) {
      const key = "rocket|" + t;
      if (!state.cache.has(key)) state.cache.set(key, R.raidRanking(state.data.pokemon, state.data.moves, { type: t, shadow: true, mega: false, legendary: true, elite: false }));
      let n = 0;
      for (const r of state.cache.get(key)) {
        if (picks.length >= 4 || n >= 2) break;
        if (!picks.some((x) => x.p === r.p)) { picks.push(r); n++; }
      }
    }
    return { slotTypes, types, picks };
  }
  function renderRocket() {
    const box = $("#rank-list");
    if (!state.extras) { box.innerHTML = `<p class="empty">Loading lineups…</p>`; loadExtras(); return; }
    let list = state.extras.rocket || [];
    if (state.rocketFilter === "leaders") list = list.filter((x) => x.role !== "grunt");
    if (state.rocketFilter === "grunts") list = list.filter((x) => x.role === "grunt");
    if (!list.length) { box.innerHTML = `<p class="empty">No lineups right now.</p>`; return; }
    box.innerHTML = list.map((prof) => {
      const plan = rocketPlan(prof);
      const typeIcon = prof.type ? `<img class="ticon" src="icons/types/${esc(prof.type.toLowerCase())}.png" alt="" width="22" height="22">` : "";
      return `<section class="rocket rocket-${esc(prof.role)}">
        <div class="rocket-head">${typeIcon}<div><div class="rk-name">${esc(prof.name)}</div>${prof.quote ? `<div class="quote">“${esc(prof.quote)}”</div>` : ""}</div></div>
        ${prof.slots.map((s, i) => `<div class="rslot"><span class="rslot-n">${i + 1}</span><div class="rmons">${s.pokemon.map((m) => `<button class="rmon" data-mon="${esc(m.name)}">${monSprite(m.name, 36)}<span>${esc(m.name)}${m.shiny ? `<span class="shiny-dot" title="Can be Shiny">✦</span>` : ""}</span></button>`).join("")}${s.encounter ? `<span class="catch" title="You can catch one of these after winning">Catch</span>` : ""}</div><span class="rslot-t">${plan.slotTypes[i] ? typePill(plan.slotTypes[i]) : ""}</span></div>`).join("")}
        ${plan.picks.length ? `<div class="rplan"><span>Try</span> ${plan.picks.map((r) => (r.shadow ? "Shadow " : "") + esc(r.p.name)).join(", ")}</div>` : ""}
      </section>`;
    }).join("");
  }

  // ---------- Pokémon card ----------
  // Ranks on the card count everything (Shadow, Mega, Legendary, unreleased) so they don't
  // change with the list filters.
  const raidCache = new Map();
  function raidCached(type) {
    if (!raidCache.has(type)) {
      raidCache.set(type, R.raidRanking(state.data.pokemon, state.data.moves, { type: type || null, shadow: true, mega: true, legendary: true, elite: true, unreleased: true }));
    }
    return raidCache.get(type);
  }
  function openMon(name, shadow, gmax) {
    const d = state.data;
    const p = d.pokemon.find((x) => x.name === name);
    if (!p) return;
    $("#mon-name").textContent = `${shadow ? "Shadow " : ""}${p.name}`;
    const st = R.stats(p, { shadow });
    const maxStat = 420;
    const bar = (label, v, shown) => `<div class="st"><span>${label}</span><span class="stbar"><i style="width:${Math.min(100, (v / maxStat) * 100).toFixed(1)}%"></i></span><b>${shown}</b></div>`;

    // Raid ranks (overall and in each of its types), honouring Shadow / Mega / Legendary being on
    const opts = { shadow: true, mega: true, legendary: true, elite: true, unreleased: true };
    const find = (rowsArr) => rowsArr.find((r) => r.p === p && !!r.shadow === !!shadow);
    const allRaid = raidCached("");
    const overall = find(allRaid);
    const typeRanks = R.TYPES.filter((t) => (p.fm.concat(p.efm || [])).some((n) => d.moves.fast[n] && d.moves.fast[n].type === t))
      .map((t) => ({ t, r: find(raidCached(t)) }))
      .filter((x) => x.r && x.r.rank <= 60).sort((a, b) => a.r.rank - b.r.rank).slice(0, 4);
    const sets = R.movesets(p, d.moves, { shadow, elite: true }).slice(0, 6);
    const best = sets[0] ? sets[0].rating : 1;

    // Max Battles
    let maxHTML = "";
    if (p.dmax || p.gmax) {
      const atk = R.maxAttackers(d.pokemon, d.moves, { gmax: true });
      const mine = atk.filter((r) => r.p === p);
      const tank = R.maxDefenders(d.pokemon, d.moves, { role: "tank" }).find((r) => r.p === p);
      const heal = R.maxDefenders(d.pokemon, d.moves, { role: "healer" }).find((r) => r.p === p);
      maxHTML = `<section class="ms"><h4>Max Battles</h4>
        <div class="kv">${mine.map((r) => `<div><span>${r.gmax ? "Gigantamax attacker" : "Dynamax attacker"}</span><b>#${r.rank}</b><em>${typePill(r.best.type)} ${esc(r.best.move)} · ${r.best.dmg} dmg</em></div>`).join("")}
        ${tank ? `<div><span>Tank</span><b>#${tank.rank}</b><em>bulk ${Math.round(tank.score)}</em></div>` : ""}
        ${heal ? `<div><span>Healer</span><b>#${heal.rank}</b><em>${heal.best.hp} HP</em></div>` : ""}</div></section>`;
    }

    const mu = R.matchups(p.types);
    const multTxt = (m) => (m >= 2.5 ? "2.56×" : m >= 1.5 ? "1.6×" : m <= 0.4 ? "0.39×" : m <= 0.62 && m > 0.6 ? "0.63×" : m < 0.3 ? "0.24×" : m.toFixed(2) + "×");
    const moveList = (names, elite, kind) => names.map((n) => {
      const m = d.moves[kind][n];
      return `<span class="mv">${m ? typePill(m.type) : ""}${esc(n)}${elite ? star(true) : ""}</span>`;
    }).join("");

    $("#mon-body").innerHTML = `
      <div class="mon-top">
        <img class="mon-big" src="${esc(iconUrl(p))}" alt="" referrerpolicy="no-referrer" data-base="${esc(ICON_BASE + "pm" + p.id + ".icon.png")}" data-fb="${esc(p.name.slice(0, 2))}">
        <div>
          <div class="mon-types">${p.types.map(typePill).join(" ")} ${badges(p, shadow, false)}${p.dmax ? `<span class="bd bd-dmax">Dynamax</span>` : ""}${p.gmax ? `<span class="bd bd-gmax">Gigantamax</span>` : ""}</div>
          <div class="cp">Max CP <b>${R.maxCP(p, 40)}</b> at level 40 · <b>${R.maxCP(p, 50)}</b> at 50</div>
        </div>
      </div>
      <section class="ms stats">
        ${bar("Attack", p.atk, p.atk + (shadow ? ` <small>(${Math.round(st.atk)} lv40)</small>` : ""))}
        ${bar("Defense", p.def, p.def)}
        ${bar("Stamina", p.sta, p.sta)}
      </section>
      <section class="ms"><h4>Raids</h4>
        <div class="kv">
          ${overall ? `<div><span>Overall attacker</span><b>#${overall.rank}</b><em>of ${allRaid.length}</em></div>` : ""}
          ${typeRanks.map((x) => `<div><span>${typePill(x.t)} attacker</span><b>#${x.r.rank}</b><em>${x.r.best.dps.toFixed(1)} DPS</em></div>`).join("")}
        </div>
        ${sets.length ? `<table class="sets"><thead><tr><th>Moveset</th><th>DPS</th><th>%</th></tr></thead><tbody>${sets.map((s) => `<tr><td>${esc(s.fm)}${star(s.fmElite)} · ${esc(s.cm)}${star(s.cmElite)}</td><td>${s.dps.toFixed(1)}</td><td>${((s.rating / best) * 100).toFixed(0)}%</td></tr>`).join("")}</tbody></table>` : ""}
      </section>
      ${maxHTML}
      <section class="ms"><h4>Weak to</h4><div class="mus">${mu.weak.map((x) => `<span class="mu">${typePill(x.type)}<b>${multTxt(x.mult)}</b></span>`).join("") || "Nothing"}</div>
        <h4>Resists</h4><div class="mus">${mu.resist.map((x) => `<span class="mu">${typePill(x.type)}<b>${multTxt(x.mult)}</b></span>`).join("") || "Nothing"}</div></section>
      <section class="ms"><h4>Fast moves</h4><div class="mvs">${moveList(p.fm, false, "fast")}${moveList(p.efm || [], true, "fast")}</div>
        <h4>Charged moves</h4><div class="mvs">${moveList(p.cm, false, "charged")}${moveList(p.ecm || [], true, "charged")}</div></section>`;
    const dlg = $("#mon");
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
    $("#mon-body").scrollTop = 0;
  }

  // ---------- events ----------
  document.querySelector(".mode").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-mode]");
    if (!b || b.dataset.mode === state.mode) return;
    state.mode = b.dataset.mode; store.set("rk.mode", state.mode);
    if (state.mode === "boss") state.boss = null;
    state.shown = PAGE; renderControls(); render(); window.scrollTo(0, 0);
  });
  $("#type-chips").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-type]");
    if (!b) return;
    state.type = b.dataset.type; store.set("rk.type", state.type);
    state.shown = PAGE; renderControls(); render(); window.scrollTo(0, 0);
  });
  $("#rank-filters").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.f) { state.f[b.dataset.f] = !state.f[b.dataset.f]; store.set("rk.f", state.f); }
    if (b.dataset.role) { state.role = b.dataset.role; store.set("rk.role", state.role); }
    if (b.dataset.brole) state.bossRole = b.dataset.brole;
    if (b.dataset.rocket) { state.rocketFilter = b.dataset.rocket; store.set("rk.rocket", state.rocketFilter); }
    state.shown = PAGE; renderControls(); render();
  });
  $("#rank-search").addEventListener("input", (e) => { state.q = e.target.value; render(); });
  $("#rank-list").addEventListener("click", (e) => {
    if (e.target.closest("#rk-more")) { state.shown += state.mode === "boss" ? 30 : PAGE * 2; render(); return; }
    if (e.target.closest("#boss-back")) { state.boss = null; renderControls(); render(); window.scrollTo(0, 0); return; }
    const bb = e.target.closest("button[data-boss]");
    if (bb) { openBoss(JSON.parse(bb.dataset.boss)); return; }
    const rm = e.target.closest("button[data-mon]");
    if (rm) { const p = findMon(rm.dataset.mon); if (p) openMon(p.name, false, false); return; }
    const b = e.target.closest(".rk");
    if (!b) return;
    const [name, sh, gm] = b.dataset.key.split("|");
    openMon(name, sh === "1", gm === "1");
  });
  $("#mon").addEventListener("click", (e) => { if (e.target.id === "mon") e.target.close(); });

  // Sprite missing: try the base form's picture, then initials
  document.addEventListener("error", (e) => {
    const img = e.target;
    if (!(img instanceof HTMLImageElement) || !img.dataset.base) return;
    if (img.src !== img.dataset.base) { img.src = img.dataset.base; return; }
    const s = document.createElement("span");
    s.className = "rk-fb";
    s.textContent = img.dataset.fb || "?";
    img.replaceWith(s);
  }, true);

  window.RankTab = {
    openBoss(b) { showTab("rank"); Promise.resolve(ensureData()).then(() => loadExtras()).then(() => openBoss(b)); },
    openMon(name, shadow) { showTab("rank"); Promise.resolve(ensureData()).then(() => { const p = findMon(name); if (p) openMon(p.name, !!shadow, false); }); },
    showTab,
    ensure: () => Promise.resolve(ensureData()).then(() => loadExtras()).then(() => state),
    findMon: (n) => findMon(n),
  };

  showTab(location.hash === "#rankings" ? "rank" : location.hash === "#battle" ? "pvp" : store.get("tab", "events"), false);
}
