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
  };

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
      .then((d) => { state.data = d; renderControls(); render(); })
      .catch(() => { $("#rank-list").innerHTML = `<p class="empty">Couldn’t load Pokémon data. Check your connection and reopen the tab.</p>`; loading = null; });
    return loading;
  }

  function rows() {
    const d = state.data;
    const key = JSON.stringify([state.mode, state.role, state.type, state.f]);
    if (state.cache.has(key)) return state.cache.get(key);
    let out;
    if (state.mode === "raid") {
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
    if (state.mode === "raid") {
      filters = [["shadow", "Shadow"], ["mega", "Mega"], ["legendary", "Legendary"], ["elite", "Elite TM moves"], ["unreleased", "Unreleased"]]
        .map(([k, l]) => `<button class="chip fchip" data-f="${k}" aria-pressed="${!!state.f[k]}">${state.f[k] ? "✓ " : ""}${l}</button>`).join("");
    } else {
      filters = [["attackers", "Attackers"], ["tanks", "Tanks"], ["healers", "Healers"]]
        .map(([k, l]) => `<button class="chip" data-role="${k}" aria-pressed="${state.role === k}">${l}</button>`).join("");
      if (state.role === "attackers") filters += `<button class="chip fchip" data-f="gmax" aria-pressed="${state.f.gmax}">${state.f.gmax ? "✓ " : ""}Gigantamax</button>`;
    }
    $("#rank-filters").innerHTML = filters;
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
    if (state.mode === "raid") {
      moves = `${esc(r.best.fm)}${star(r.best.fmElite)} · ${esc(r.best.cm)}${star(r.best.cmElite)}`;
      value = r.pct.toFixed(0) + "%"; unit = `${r.best.dps.toFixed(1)} DPS`;
    } else if (state.role === "attackers") {
      moves = `${typePill(r.best.type)} ${esc(r.best.move)} <span class="via">via ${esc(r.best.fm)}${star(r.best.fmElite)}</span>`;
      value = r.best.dmg; unit = "damage";
    } else if (state.role === "tanks") {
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
    const all = rows();
    const q = state.q.trim().toLowerCase();
    const list = q ? all.filter((r) => (`${r.shadow ? "shadow " : ""}${r.gmax ? "gigantamax " : ""}${r.p.name}`).toLowerCase().includes(q)) : all;
    const box = $("#rank-list");
    if (!list.length) { box.innerHTML = `<p class="empty">${q ? "No Pokémon match that search here." : "Nothing to rank with these filters."}</p>`; return; }
    const n = q ? list.length : Math.min(state.shown, list.length);
    box.innerHTML = list.slice(0, n).map(rowHTML).join("") +
      (n < list.length ? `<button class="more-btn" id="rk-more">Show more (${list.length - n} left)</button>` : "");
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
    state.shown = PAGE; renderControls(); render();
  });
  $("#rank-search").addEventListener("input", (e) => { state.q = e.target.value; render(); });
  $("#rank-list").addEventListener("click", (e) => {
    if (e.target.closest("#rk-more")) { state.shown += PAGE * 2; render(); return; }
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

  showTab(location.hash === "#rankings" ? "rank" : location.hash === "#battle" ? "pvp" : store.get("tab", "events"), false);
}
