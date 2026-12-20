// Search everything: one Pokémon's upcoming events, raid and Max Battle ranks, and PvPoke ranks.
"use strict";
{
  const R = window.Rank;
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ICON_BASE = "https://raw.githubusercontent.com/PokeMiners/pogo_assets/master/Images/Pokemon/Addressable%20Assets/";
  const TYPE_COLOR = {
    Normal: "#9fa19f", Fire: "#f08030", Water: "#4f8fdc", Grass: "#4cae4c", Electric: "#e8c120", Ice: "#4fc1c9",
    Fighting: "#d3425f", Poison: "#a855c7", Ground: "#d27d46", Flying: "#7f9fe0", Psychic: "#f2637a", Bug: "#8ab01f",
    Rock: "#b8a46a", Ghost: "#5c6bc0", Dragon: "#0c69c8", Dark: "#5a5566", Steel: "#4f8f9f", Fairy: "#e27fd8",
  };
  const typePill = (t) => `<span class="tp" style="--tc:${TYPE_COLOR[t] || "#888"}">${esc(t)}</span>`;
  const LG = [["great", "Great"], ["ultra", "Ultra"], ["master", "Master"]];

  const dlg = $("#find"), input = $("#find-q"), res = $("#find-res");
  let rk = null, pv = null, events = [], ranks = null;

  async function ready() {
    if (rk && pv) return;
    const [a, b] = await Promise.all([window.RankTab.ensure(), window.PvPTab.ensure()]);
    rk = a; pv = b; events = a.events || [];
    if (!ranks) {
      // Same list the Pokémon card ranks against (everything counted), so the numbers match
      const raid = R.raidRanking(rk.data.pokemon, rk.data.moves, { shadow: true, mega: true, legendary: true, elite: true, unreleased: true });
      const max = R.maxAttackers(rk.data.pokemon, rk.data.moves, { gmax: true });
      const byMon = new Map();
      for (const r of raid) if (!r.shadow && !byMon.has(r.p)) byMon.set(r.p, r);
      ranks = { raid: byMon, raidN: raid.length, max };
    }
  }

  // "Alolan Sandshrew" <-> PvPoke's "Sandshrew (Alolan)"
  function pvpId(name) {
    const m = name.match(/^(Alolan|Galarian|Hisuian|Paldean) (.+)$/);
    const n = m ? `${m[2]} (${m[1]})` : name;
    const hit = pv.d.pokemon.find((p) => !p.sh && p.n === n) || pv.d.pokemon.find((p) => !p.sh && p.n.startsWith(n + " ("));
    return hit ? hit.id : null;
  }

  // Events (live or upcoming) that list this Pokémon anywhere
  function eventsFor(name) {
    const now = Date.now();
    const re = new RegExp(`(^|[^a-z])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^a-z])`, "i");
    const hits = [];
    for (const ev of events) {
      const end = new Date(ev.end || ev.start).getTime();
      if (!(end > now)) continue;
      const mons = [].concat(ev.featured || [], ...(ev.raids || []).map((g) => g.pokemon), ...(ev.eggs || []).map((g) => g.pokemon), ...(ev.spawnGroups || []).map((g) => g.pokemon));
      if (re.test(ev.name) || mons.some((p) => re.test(p.name))) hits.push(ev);
    }
    return hits.sort((a, b) => new Date(a.start) - new Date(b.start)).slice(0, 3);
  }
  const when = (ev) => {
    const s = new Date(ev.start), now = new Date();
    if (s <= now) return "Live now";
    return s.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  };

  function card(p) {
    const r = ranks.raid.get(p);
    const mx = ranks.max.filter((x) => x.p === p).sort((a, b) => a.rank - b.rank)[0];
    const id = pvpId(p.name);
    const evs = eventsFor(p.name.replace(/ \(.+\)$/, ""));
    const sprite = `<img class="rk-img" src="${esc(ICON_BASE + "pm" + p.id + (p.icon ? ".f" + p.icon : "") + ".icon.png")}" alt="" width="48" height="48" loading="lazy" referrerpolicy="no-referrer" data-base="${esc(ICON_BASE + "pm" + p.id + ".icon.png")}" data-fb="${esc(p.name.slice(0, 2))}">`;
    const pvp = id ? LG.map(([k, l]) => { const x = pv.rank[k].get(id); return `<span><small>${l}</small><b>${x ? "#" + x.rank : "–"}</b></span>`; }).join("") : "";
    return `<section class="fcard">
      <div class="fhead">${sprite}<div><div class="rk-name">${esc(p.name)}</div><div>${p.types.map(typePill).join(" ")}</div></div></div>
      ${evs.length ? `<div class="frow"><span class="fk">Events</span><div class="fv">${evs.map((ev) => `<button class="fev" data-ev="${esc(ev.id)}"><b>${esc(ev.name)}</b> <span>${esc(when(ev))}</span></button>`).join("")}</div></div>` : ""}
      <div class="frow"><span class="fk">Raids</span><div class="fv">${r ? `#${r.rank} attacker of ${ranks.raidN} · ${esc(r.best.fm)} / ${esc(r.best.cm)}` : "Not a raid attacker"}${mx ? `<br>Max Battles: #${mx.rank} ${mx.gmax ? "Gigantamax" : "Dynamax"} attacker` : ""}</div></div>
      ${id ? `<div class="frow"><span class="fk">PvPoke</span><div class="fv fpv">${pvp}</div></div>` : ""}
      <div class="fbtns"><button class="chip" data-detail="${esc(p.name)}">Details</button>${id ? `<button class="chip" data-iv="${esc(id)}">Check IVs</button>` : ""}</div>
    </section>`;
  }

  function search() {
    const q = input.value.trim().toLowerCase();
    if (q.length < 2) { res.innerHTML = `<p class="find-hint">Type a Pokémon’s name to see its upcoming events, raid and Max Battle ranks and PvPoke ranks in one place.</p>`; return; }
    if (!rk) { res.innerHTML = `<p class="find-hint">Loading…</p>`; ready().then(search); return; }
    const list = rk.data.pokemon.filter((p) => !p.unreleased && !p.mega && p.name.toLowerCase().includes(q))
      .sort((a, b) => (a.name.toLowerCase().startsWith(q) ? 0 : 1) - (b.name.toLowerCase().startsWith(q) ? 0 : 1) || a.name.length - b.name.length)
      .slice(0, 6);
    res.innerHTML = list.length ? list.map(card).join("") : `<p class="find-hint">No Pokémon match “${esc(input.value)}”.</p>`;
  }

  document.querySelector(".tabbar").addEventListener("click", (e) => {
    if (!e.target.closest("button[data-find]")) return;
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
    ready().catch(() => {});
    setTimeout(() => input.focus(), 50);
  });
  let t;
  input.addEventListener("input", () => { clearTimeout(t); t = setTimeout(search, 150); });
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") e.preventDefault(); });
  dlg.addEventListener("click", (e) => {
    if (e.target === dlg) { dlg.close(); return; }
    const d = e.target.closest("[data-detail]"), iv = e.target.closest("[data-iv]"), ev = e.target.closest("[data-ev]");
    if (d) { e.preventDefault(); dlg.close(); window.RankTab.openMon(d.dataset.detail); }
    else if (iv) { e.preventDefault(); dlg.close(); window.PvPTab.openMon(iv.dataset.iv); }
    else if (ev) {
      e.preventDefault(); dlg.close();
      window.RankTab.showTab("events");
      setTimeout(() => {
        const c = document.querySelector(`.card[data-id="${CSS.escape(ev.dataset.ev)}"]`);
        if (c) { c.scrollIntoView({ behavior: "smooth", block: "start" }); if (!c.classList.contains("open")) c.querySelector(".card-main").click(); }
      }, 60);
    }
  });
}
