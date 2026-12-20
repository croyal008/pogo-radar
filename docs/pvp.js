// Battle League tab: PvPoke rankings per league, and an IV checker you type into.
"use strict";
{
  const P = window.PvP;
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const store = {
    get(k, d) { try { const v = localStorage.getItem("pogo.pvp." + k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } },
    set(k, v) { try { localStorage.setItem("pogo.pvp." + k, JSON.stringify(v)); } catch (_) {} },
  };
  const TYPES = ["Normal", "Fire", "Water", "Grass", "Electric", "Ice", "Fighting", "Poison", "Ground", "Flying", "Psychic", "Bug", "Rock", "Ghost", "Dragon", "Dark", "Steel", "Fairy"];
  const TYPE_COLOR = {
    Normal: "#9fa19f", Fire: "#f08030", Water: "#4f8fdc", Grass: "#4cae4c", Electric: "#e8c120", Ice: "#4fc1c9",
    Fighting: "#d3425f", Poison: "#a855c7", Ground: "#d27d46", Flying: "#7f9fe0", Psychic: "#f2637a", Bug: "#8ab01f",
    Rock: "#b8a46a", Ghost: "#5c6bc0", Dragon: "#0c69c8", Dark: "#5a5566", Steel: "#4f8f9f", Fairy: "#e27fd8",
  };
  const ICON_BASE = "https://raw.githubusercontent.com/PokeMiners/pogo_assets/master/Images/Pokemon/Addressable%20Assets/";
  const FLOORS = [[0, "Any"], [1, "Good friend"], [4, "Weather boost"], [5, "Best friend"], [10, "Raid · Egg · Research"], [12, "Lucky"]];
  const LG = ["great", "ultra", "master"];
  const PAGE = 50;
  const SHORT = { great: "Great", ultra: "Ultra", master: "Master" };
  const badge = (lg) => `<img class="emb" src="icons/leagues/${lg}.png" alt="">`;

  const state = {
    d: null, byId: null, rank: {},
    league: store.get("league", "great"),
    type: "",
    q: "",
    shown: PAGE,
    mon: store.get("mon", null),          // speciesId being checked, or null for the list
    iv: store.get("iv", [15, 15, 15]),
    buddy: store.get("buddy", false),
    floor: 0,
  };

  // ---------- data ----------
  let loading = null;
  function ensure() {
    if (state.d || loading) return loading;
    loading = fetch("data/pvp.json", { cache: "no-cache" })
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then((d) => {
        state.d = d;
        state.byId = new Map(d.pokemon.map((p) => [p.id, p]));
        for (const lg of LG) {
          const m = new Map();
          d.rankings[lg].forEach(([id, score, moves], i) => m.set(id, { rank: i + 1, score, moves }));
          state.rank[lg] = m;
        }
        if (state.mon && !state.byId.has(state.mon)) state.mon = null;
        renderControls(); render();
      })
      .catch(() => { $("#pvp-main").innerHTML = `<p class="empty">Couldn’t load Battle League data. Check your connection and reopen the tab.</p>`; loading = null; });
    return loading;
  }

  // ---------- helpers ----------
  function sprite(p, size = 44) {
    const base = ICON_BASE + "pm" + p.dex + ".icon.png";
    const src = p.ic ? `${ICON_BASE}pm${p.dex}.f${p.ic}.icon.png` : base;
    const fb = esc(p.n.slice(0, 2));
    return `<img class="rk-img" src="${esc(src)}" alt="" width="${size}" height="${size}" loading="lazy" referrerpolicy="no-referrer" data-base="${esc(base)}" data-fb="${fb}">`;
  }
  const typePill = (t) => `<span class="tp" style="--tc:${TYPE_COLOR[t] || "#888"}">${esc(t)}</span>`;
  const plainName = (p) => p.n.replace(/ \(Shadow\)$/, "");
  const shadowBadge = (p) => (p.sh ? ` <span class="bd bd-shadow">Shadow</span>` : "");
  function movesHTML(p, moves) {
    if (!moves || !moves.length) return "";
    const el = new Set(p.el || []);
    const m = (n) => `${esc(n)}${el.has(n) ? `<sup class="el" title="Elite TM move">★</sup>` : ""}`;
    return `${m(moves[0])} · ${moves.slice(1).map(m).join(", ")}`;
  }
  const fmt = (n) => Math.round(n).toLocaleString("en-US");
  function grade(rank, total) {
    if (rank == null) return { cls: "g-na", label: "Below IV floor" };
    const f = rank / total;
    if (rank === 1) return { cls: "g-top", label: "Rank 1" };
    if (f <= 0.01) return { cls: "g-top", label: "Top 1%" };
    if (f <= 0.05) return { cls: "g-great", label: "Top 5%" };
    if (f <= 0.15) return { cls: "g-good", label: "Good" };
    if (f <= 0.5) return { cls: "g-ok", label: "Average" };
    return { cls: "g-low", label: "Below average" };
  }

  // ---------- controls ----------
  function renderControls() {
    for (const b of document.querySelectorAll("#view-pvp .league button")) b.setAttribute("aria-selected", String(b.dataset.league === state.league));
    $("#pvp-types").hidden = !!state.mon;
    $("#pvp-types").innerHTML = [`<button class="chip" data-type="" aria-pressed="${!state.type}">All types</button>`]
      .concat(TYPES.map((t) => `<button class="chip tchip" data-type="${t}" style="--tc:${TYPE_COLOR[t]}" aria-pressed="${state.type === t}"><img class="ticon" src="icons/types/${t.toLowerCase()}.png" alt="" width="22" height="22">${t}</button>`))
      .join("");
    $("#pvp-sub").textContent = state.mon
      ? "IV checker · all three leagues"
      : `${P.LEAGUES[state.league].name} · PvPoke rankings`;
  }

  // ---------- rankings list ----------
  function listRows() {
    const d = state.d, q = state.q.trim().toLowerCase(), rk = state.rank[state.league];
    let rows;
    if (q) {
      // Search every released Pokémon, ranked ones first
      rows = d.pokemon.filter((p) => p.n.toLowerCase().includes(q) || (p.sh && ("shadow " + plainName(p)).toLowerCase().includes(q)))
        .map((p) => ({ p, r: rk.get(p.id) }))
        .sort((a, b) => (a.r ? a.r.rank : 1e6) - (b.r ? b.r.rank : 1e6) || a.p.n.localeCompare(b.p.n));
    } else {
      rows = d.rankings[state.league].map(([id]) => ({ p: state.byId.get(id), r: rk.get(id) })).filter((x) => x.p);
    }
    if (state.type) rows = rows.filter((x) => x.p.t.includes(state.type));
    return rows;
  }
  // PvPoke's rank in each league, as small text (search rows use spans: they sit inside a button)
  function pvRanks(p, tag) {
    return `<${tag} class="pvr" aria-label="PvPoke ranks"><${tag} class="pvr-h">PvPoke</${tag}>${LG.map((lg) => {
      const r = state.rank[lg].get(p.id);
      return `<${tag} class="pvr-${lg}"><span>${badge(lg)}${SHORT[lg]}</span><b>${r ? "#" + r.rank : "–"}</b></${tag}>`;
    }).join("")}</${tag}>`;
  }
  function rowHTML({ p, r }) {
    return `<button class="rk" data-id="${esc(p.id)}">
      <span class="rk-n">${r ? r.rank : "–"}</span>
      ${sprite(p)}
      <span class="rk-main">
        <span class="rk-name">${esc(plainName(p))}${shadowBadge(p)}</span>
        <span>${p.t.map(typePill).join(" ")}</span>
        ${r ? `<span class="rk-moves">${movesHTML(p, r.moves)}</span>` : `<span class="rk-moves">Not ranked in ${P.LEAGUES[state.league].name}</span>`}
      </span>
      ${state.q.trim() ? pvRanks(p, "span") : `<span class="rk-val">${r ? `<b>${r.score.toFixed(1)}</b><small>score</small>` : ""}</span>`}
    </button>`;
  }
  function renderList() {
    const rows = listRows();
    const box = $("#pvp-main");
    if (!rows.length) { box.innerHTML = `<p class="empty">${state.q ? "No Pokémon match that search." : "Nothing ranked for this type."}</p>`; return; }
    const n = state.q ? Math.min(rows.length, 100) : Math.min(state.shown, rows.length);
    box.innerHTML = rows.slice(0, n).map(rowHTML).join("") +
      (n < rows.length && !state.q ? `<button class="more-btn" id="pvp-more">Show more (${rows.length - n} left)</button>` : "");
  }

  // ---------- IV checker ----------
  function evolutions(p) {
    const out = [], seen = new Set();
    const walk = (id) => {
      const q = state.byId.get(id);
      if (!q) return;
      for (const e of q.ev || []) if (!seen.has(e) && state.byId.has(e)) { seen.add(e); out.push(state.byId.get(e)); walk(e); }
    };
    walk(p.id);
    return out;
  }
  function leagueCard(p, lg) {
    const r = P.check(p.id, p.s, state.iv, lg, state.d.cpm, { buddy: state.buddy, floor: state.floor });
    const pv = state.rank[lg].get(p.id);
    const name = P.LEAGUES[lg].name;
    const pvHTML = pv
      ? `<div class="lg-pv"><span class="pv-tag">PvPoke moveset</span><div class="rk-moves">${movesHTML(p, pv.moves)}</div></div>`
      : "";
    if (r.tooHigh) {
      return `<section class="lg lg-${lg}" id="lg-${lg}"><h3>${badge(lg)}${name}</h3><p class="lg-note">Too strong: over ${fmt(P.LEAGUES[lg].cap)} CP even at level 1.</p>${pvHTML}</section>`;
    }
    const g = grade(r.rank, r.total);
    const t = r.top;
    return `<section class="lg lg-${lg}" id="lg-${lg}">
      <div class="lg-head">
        <h3>${badge(lg)}${name}</h3>
        <span class="grade ${g.cls}">${g.label}</span>
      </div>
      <div class="lg-rank">
        <div><b>${r.rank == null ? "–" : "#" + fmt(r.rank)}</b><small>of ${fmt(r.total)}</small></div>
        <div class="lg-pct"><b>${r.pct.toFixed(1)}%</b><small>of rank 1</small><span class="pbar"><i style="width:${Math.min(100, r.pct).toFixed(1)}%"></i></span></div>
      </div>
      <dl class="lg-grid">
        <div><dt>CP</dt><dd>${fmt(r.me.cp)}</dd></div>
        <div><dt>Level</dt><dd>${r.me.level}</dd></div>
        <div><dt>Stat product</dt><dd>${fmt(r.me.sp / 1000)}k</dd></div>
      </dl>
      ${r.underCap ? `<p class="lg-note">Even a perfect one stays under ${fmt(P.LEAGUES[lg].cap)} CP, so higher IVs are better here.</p>` : ""}
      <p class="lg-top">Rank 1: <b>${t.iv.join("/")}</b> · level ${t.level} · ${fmt(t.cp)} CP</p>
      ${pvHTML}
    </section>`;
  }
  function recapHTML(p) {
    return LG.map((lg) => {
      const r = P.check(p.id, p.s, state.iv, lg, state.d.cpm, { buddy: state.buddy, floor: state.floor });
      if (r.tooHigh) return `<a class="rc rc-${lg}" href="#lg-${lg}"><span>${badge(lg)}${SHORT[lg]}</span><b>–</b><small>Too strong</small></a>`;
      const g = grade(r.rank, r.total);
      return `<a class="rc rc-${lg} ${g.cls}" href="#lg-${lg}"><span>${badge(lg)}${SHORT[lg]}</span><b>${r.rank == null ? "–" : "#" + fmt(r.rank)}</b><small>${r.pct.toFixed(1)}% of #1</small><small>${fmt(r.me.cp)} CP</small></a>`;
    }).join("");
  }
  // Same IVs after evolving: IV rank per league, with PvPoke's rank where it's ranked
  function evoHTML(p) {
    const evs = evolutions(p);
    if (!evs.length) return "";
    const cell = (e, lg) => {
      const r = P.check(e.id, e.s, state.iv, lg, state.d.cpm, { buddy: state.buddy, floor: state.floor });
      const pv = state.rank[lg].get(e.id);
      const g = r.tooHigh ? null : grade(r.rank, r.total);
      return `<span class="ev-c ${g ? g.cls : ""}"><b>${r.tooHigh || r.rank == null ? "–" : "#" + fmt(r.rank)}</b><small>${pv ? "PvPoke #" + pv.rank : "&nbsp;"}</small></span>`;
    };
    return `<div class="evo"><div class="evo-h"><span>If evolved</span>${LG.map((l) => `<span>${SHORT[l]}</span>`).join("")}</div>
      ${evs.map((e) => `<button class="evo-r" data-evo="${esc(e.id)}"><span class="evo-n">${esc(plainName(e))}</span>${LG.map((l) => cell(e, l)).join("")}</button>`).join("")}</div>`;
  }
  function renderChecker() {
    const p = state.byId.get(state.mon);
    const lgs = [state.league].concat(LG.filter((l) => l !== state.league));
    const evs = evolutions(p);
    const ivInput = (i, label) => `<label class="iv"><span>${label}</span>
      <span class="iv-ctl">
        <button type="button" class="iv-step" data-i="${i}" data-d="-1" aria-label="${label} down">−</button>
        <input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="2" data-i="${i}" value="${state.iv[i]}" aria-label="${label} IV">
        <button type="button" class="iv-step" data-i="${i}" data-d="1" aria-label="${label} up">+</button>
      </span>
      <span class="ivbar"><i style="width:${(state.iv[i] / 15) * 100}%"></i></span></label>`;
    $("#pvp-main").innerHTML = `
      <button class="back-btn" id="pvp-back">‹ ${P.LEAGUES[state.league].name} rankings</button>
      <section class="ivc">
        <div class="ivc-head">
          ${sprite(p, 56)}
          <div>
            <div class="rk-name ivc-name">${esc(plainName(p))}${shadowBadge(p)}</div>
            <div>${p.t.map(typePill).join(" ")}</div>
            <div class="rk-moves" title="Base Attack / Defense / HP">Base ${p.s[0]} / ${p.s[1]} / ${p.s[2]}</div>
          </div>
          ${pvRanks(p, "div")}
        </div>
        <div class="ivs">${ivInput(0, "Attack")}${ivInput(1, "Defense")}${ivInput(2, "HP")}</div>
        <div class="recap" id="pvp-recap">${recapHTML(p)}</div>
        <div class="ivc-opts">
          <label class="opt"><input type="checkbox" id="pvp-buddy" ${state.buddy ? "checked" : ""}> Best Buddy (level 51)</label>
        </div>
        <div id="pvp-evo">${evoHTML(p)}</div>
      </section>
      <div id="pvp-leagues">${lgs.map((l) => leagueCard(p, l)).join("")}</div>`;
  }
  function refreshLeagues() {
    const p = state.byId.get(state.mon);
    const lgs = [state.league].concat(LG.filter((l) => l !== state.league));
    $("#pvp-leagues").innerHTML = lgs.map((l) => leagueCard(p, l)).join("");
    $("#pvp-recap").innerHTML = recapHTML(p);
    $("#pvp-evo").innerHTML = evoHTML(p);
    document.querySelectorAll(".iv .ivbar i").forEach((el, i) => (el.style.width = (state.iv[i] / 15) * 100 + "%"));
  }

  function render() {
    if (!state.d) return;
    if (state.mon) renderChecker(); else renderList();
  }

  function openMon(id) {
    state.mon = id; store.set("mon", id);
    state.q = ""; $("#pvp-search").value = "";
    renderControls(); render(); window.scrollTo(0, 0);
  }
  function closeMon() {
    state.mon = null; store.set("mon", null);
    renderControls(); render(); window.scrollTo(0, 0);
  }
  function setIV(i, v) {
    v = Math.max(0, Math.min(15, v | 0));
    state.iv[i] = v; store.set("iv", state.iv);
    refreshLeagues();
  }

  // ---------- events ----------
  $("#view-pvp .league").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-league]");
    if (!b || b.dataset.league === state.league) return;
    state.league = b.dataset.league; store.set("league", state.league); state.shown = PAGE;
    renderControls(); render();
  });
  $("#pvp-types").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-type]");
    if (!b) return;
    state.type = b.dataset.type === state.type ? "" : b.dataset.type; state.shown = PAGE;
    renderControls(); render();
  });
  let qTimer;
  $("#pvp-search").addEventListener("input", (e) => {
    clearTimeout(qTimer);
    qTimer = setTimeout(() => {
      state.q = e.target.value;
      if (state.q && state.mon) { state.mon = null; store.set("mon", null); renderControls(); }
      render();
    }, 120);
  });
  const main = $("#pvp-main");
  main.addEventListener("click", (e) => {
    const t = e.target;
    if (t.closest("#pvp-more")) { state.shown += PAGE; render(); return; }
    if (t.closest("#pvp-back")) { closeMon(); return; }
    const rc = t.closest("a.rc");
    if (rc) { e.preventDefault(); const el = document.getElementById(rc.getAttribute("href").slice(1)); if (el) el.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
    const step = t.closest(".iv-step");
    if (step) { const i = +step.dataset.i; setIV(i, state.iv[i] + +step.dataset.d); $(`.iv input[data-i="${i}"]`).value = state.iv[i]; return; }
    const evo = t.closest("button[data-evo]");
    if (evo) { openMon(evo.dataset.evo); return; }
    const row = t.closest("button.rk[data-id]");
    if (row) openMon(row.dataset.id);
  });
  main.addEventListener("focusin", (e) => { if (e.target.matches(".iv input")) e.target.select(); });
  main.addEventListener("input", (e) => {
    const el = e.target;
    if (!el.matches(".iv input")) return;
    el.value = el.value.replace(/\D/g, "").slice(0, 2);
    if (el.value === "") return;
    let v = +el.value;
    if (v > 15) { v = +el.value.slice(-1); el.value = String(v); }
    setIV(+el.dataset.i, v);
    // Move to the next box once the number can't grow (2–9, or two digits)
    if (el.value.length === 2 || v >= 2) {
      const next = $(`.iv input[data-i="${+el.dataset.i + 1}"]`);
      if (next) next.focus(); else el.blur();
    }
  });
  main.addEventListener("focusout", (e) => {
    if (e.target.matches(".iv input") && e.target.value === "") e.target.value = state.iv[+e.target.dataset.i];
  });
  main.addEventListener("change", (e) => {
    if (e.target.id === "pvp-buddy") { state.buddy = e.target.checked; store.set("buddy", state.buddy); refreshLeagues(); }
  });

  // PvPoke ranks for a Pokémon (by our raid-data name) and everything it evolves into
  function idFor(name, shadow) {
    const m = name.match(/^(Alolan|Galarian|Hisuian|Paldean) (.+)$/);
    const n = m ? `${m[2]} (${m[1]})` : name;
    const ok = (p) => !!p.sh === !!shadow;
    const hit = state.d.pokemon.find((p) => ok(p) && plainName(p) === n) || state.d.pokemon.find((p) => ok(p) && plainName(p).startsWith(n + " ("));
    return hit ? hit.id : null;
  }
  function familyRanks(name, shadow) {
    const id = idFor(name, shadow) || (shadow ? idFor(name, false) : null);
    const p = id && state.byId.get(id);
    if (!p) return [];
    return [p].concat(evolutions(p)).map((q) => ({
      id: q.id,
      name: plainName(q),
      shadow: !!q.sh,
      evolved: q !== p,
      ranks: Object.fromEntries(LG.map((lg) => [lg, state.rank[lg].get(q.id) || null])),
    }));
  }

  window.PvPTab = {
    familyRanks: (name, shadow) => Promise.resolve(ensure()).then(() => familyRanks(name, shadow)),
    show: ensure,
    ensure: () => Promise.resolve(ensure()).then(() => state),
    openMon(id) {
      if (window.RankTab) window.RankTab.showTab("pvp");
      Promise.resolve(ensure()).then(() => { if (state.byId.has(id)) openMon(id); });
    },
  };
  if (!$("#view-pvp").hidden) ensure();
}
