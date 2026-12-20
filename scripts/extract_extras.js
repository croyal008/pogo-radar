// Reads Leek Duck's Current Raid Bosses, Team GO Rocket Lineups, Eggs and Research pages.
// Plain DOM calls only, so it runs in Node (linkedom) and in a browser.
"use strict";
(function (root) {
  const txt = (el) => (el ? el.textContent.replace(/\s+/g, " ").trim() : "");
  const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1).toLowerCase() : s);

  function raidBosses(doc) {
    const out = [];
    for (const box of doc.querySelectorAll(".raid-bosses")) {
      const kind = box.getAttribute("data-raid-type") || "regular";
      for (const t of box.querySelectorAll(".tier")) {
        const h = t.querySelector("h2");
        const tier = (h && h.getAttribute("data-tier")) || "";
        const label = txt(t.querySelector(".tier-label")) || txt(h);
        const bosses = [];
        for (const c of t.querySelectorAll(".card")) {
          const name = txt(c.querySelector(".name"));
          if (!name) continue;
          const img = c.querySelector(".boss-img img");
          bosses.push({
            name,
            types: [...c.querySelectorAll(".boss-type .type-label")].map(txt).filter(Boolean),
            shiny: !!c.querySelector(".shiny-icon"),
            img: img ? img.getAttribute("src") : "",
          });
        }
        if (bosses.length) out.push({ kind, tier, label, bosses });
      }
    }
    return out;
  }

  function rocket(doc) {
    const out = [];
    for (const p of doc.querySelectorAll(".rocket-profile")) {
      const name = txt(p.querySelector(".employee-info .name"));
      if (!name) continue;
      const title = txt(p.querySelector(".employee-info .title"));
      const role = /boss/i.test(title) ? "boss" : /leader/i.test(title) ? "leader" : "grunt";
      const tm = name.match(/^(\w+)-type/);
      const slots = [...p.querySelectorAll(".lineup-info .slot")].map((s) => ({
        encounter: /\bencounter\b/.test(s.getAttribute("class") || ""),
        pokemon: [...s.querySelectorAll(".shadow-pokemon")].map((m) => {
          const t2 = m.getAttribute("data-type2");
          return {
            name: m.getAttribute("data-pokemon") || txt(m),
            types: [cap(m.getAttribute("data-type1")), t2 && t2 !== "None" ? cap(t2) : null].filter(Boolean),
            shiny: !!m.querySelector(".shiny-icon"),
          };
        }),
      })).filter((s) => s.pokemon.length);
      out.push({ name, title, role, type: tm ? tm[1] : null, quote: txt(p.querySelector(".quote-text")), slots });
    }
    return out;
  }

  // Egg hatches: one group per "N km Eggs" heading, with the egg-grid that follows it.
  function eggs(doc) {
    const out = [];
    for (const h of doc.querySelectorAll("h2")) {
      const label = txt(h);
      const km = label.match(/^(\d+)\s*km/i);
      if (!km) continue;
      let el = h.nextElementSibling, grid = null, incomplete = false;
      while (el && el.tagName !== "H2") {
        if (/egg-grid/.test(el.getAttribute("class") || "")) { grid = el; break; }
        if (/incomplete/i.test(txt(el))) incomplete = true;
        el = el.nextElementSibling;
      }
      if (!grid) continue;
      const note = (label.match(/\(([^)]+)\)/) || [])[1] || "";
      const mons = [...grid.querySelectorAll("li")].map((li) => {
        const img = li.querySelector(".icon img");
        const cp = txt(li.querySelector(".cp-range")).replace(/^CP\s*/i, "");
        return {
          name: txt(li.querySelector(".name")) || (img && img.getAttribute("alt")) || "",
          shiny: !!li.querySelector(".shiny-icon"),
          cp,
          rarity: li.querySelectorAll(".rarity .mini-egg").length,
          img: img ? img.getAttribute("src") : "",
        };
      }).filter((m) => m.name);
      if (mons.length) out.push({ km: +km[1], label: `${km[1]} km`, note, incomplete, mons });
    }
    return out;
  }

  // Field research: one group per task category, each task with its possible rewards.
  function research(doc) {
    const out = [];
    for (const c of doc.querySelectorAll(".task-category")) {
      const title = txt(c.querySelector("h2")).replace(/\s*Tasks$/i, "");
      const event = /event-field-research/.test(c.getAttribute("class") || "");
      const tasks = [...c.querySelectorAll(".task-item")].map((t) => ({
        text: txt(t.querySelector(".task-text")),
        rewards: [...t.querySelectorAll(".reward")].map((r) => {
          const type = r.getAttribute("data-reward-type") || "item";
          const label = r.querySelector(".reward-label");
          const qty = txt(r.querySelector(".quantity")).replace(/[^\d]/g, "");
          let name = label ? txt(label.querySelector("span")) : "";
          if (type !== "encounter" && label) name = txt(label).replace(/\s*×\s*[\d,]+\s*$/, "");
          const img = r.querySelector(".reward-image");
          const max = txt(r.querySelector(".max-cp")).replace(/[^\d]/g, "");
          return {
            type: type === "encounter" ? "encounter" : "item",
            name,
            qty: type === "encounter" ? 0 : +(qty || 1),
            shiny: !!r.querySelector(".shiny-icon"),
            maxcp: max ? +max : 0,
            img: img ? img.getAttribute("src") : "",
          };
        }).filter((r) => r.name),
      })).filter((t) => t.text && t.rewards.length);
      if (tasks.length) out.push({ title, event, end: c.getAttribute("data-event-end") || "", tasks });
    }
    return out;
  }

  const api = { raidBosses, rocket, eggs, research };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ExtractExtras = api;
})(typeof window !== "undefined" ? window : globalThis);
