// Reads Leek Duck's Current Raid Bosses and Team GO Rocket Lineups pages.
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

  const api = { raidBosses, rocket };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ExtractExtras = api;
})(typeof window !== "undefined" ? window : globalThis);
