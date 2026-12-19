// Reads one Leek Duck event page and pulls out the parts that matter:
// times, a one-line summary, bonuses, featured Pokémon (with Shiny flags),
// raids, eggs and research. Uses only standard DOM calls, so the same code
// runs in Node (with linkedom) and in a browser.
(function (root) {
  "use strict";

  const SKIP_SECTIONS = new Set(["graphic", "sales"]);

  function txt(el) {
    return (el && el.textContent ? el.textContent : "").replace(/\s+/g, " ").trim();
  }

  function fileName(src) {
    if (!src) return "";
    const m = src.split("?")[0].match(/([^/]+)\.(png|jpg|jpeg|webp|gif)$/i);
    return m ? m[1].toLowerCase() : "";
  }

  function pokemonFrom(el) {
    const name = txt(el.querySelector(".pkmn-name, .reward-label span, .reward-label")) ||
      (el.querySelector("img") && el.querySelector("img").getAttribute("alt")) || "";
    const img = el.querySelector(".pkmn-list-img img, .reward-image, img");
    return {
      name: name.replace(/\s*×\s*\d+$/, ""),
      shiny: !!el.querySelector(".shiny-icon, .pokemon-cutout-shiny"),
      img: img ? img.getAttribute("src") || "" : "",
    };
  }

  function firstSentences(s, max) {
    s = (s || "").replace(/\s+/g, " ").trim();
    if (s.length <= max) return s;
    const parts = s.match(/[^.!?]+[.!?]+(\s|$)/g) || [s];
    let out = "";
    for (const p of parts) {
      if ((out + p).length > max) break;
      out += p;
    }
    return (out || s.slice(0, max - 1) + "…").trim();
  }

  function extractEvent(doc) {
    const pc = doc.querySelector(".page-content") || doc.body;
    const out = {
      title: txt(doc.querySelector(".page-title")),
      schedule: null,
      summary: "",
      description: [],
      ticket: false,
      sections: {},
    };

    // Times
    const sched = doc.querySelector(".event-schedule");
    if (sched) {
      out.schedule = {
        mode: sched.getAttribute("data-mode") || "",
        localTime: sched.getAttribute("data-local-time") !== "false",
        rows: Array.from(sched.querySelectorAll(".schedule-row")).map((r) => ({
          label: txt(r.querySelector(".label")),
          kind: r.getAttribute("data-kind") || "",
          start: r.getAttribute("data-start") || "",
          end: r.getAttribute("data-end") || "",
        })),
      };
    }

    // Summary: the opening paragraphs of the write-up
    const desc = doc.querySelector(".event-description");
    if (desc) {
      const ps = Array.from(desc.querySelectorAll("p")).map(txt).filter(Boolean);
      out.description = ps.length ? ps.slice(0, 6) : [txt(desc)];
      out.summary = firstSentences(out.description[0] || "", 220);
    }

    // Walk the page in order, filing things under the current section and sub-heading.
    let cur = null;
    let group = null;
    let sub = "";
    const sel = "h2, h3, .bonus-item, li, p, .special-research-header";
    for (const el of Array.from(pc.querySelectorAll(sel))) {
      if (el.closest(".author-box, .event-toc, .event-related, .header-page, .event-schedule")) continue;
      const tag = el.tagName.toLowerCase();
      const cls = (el.getAttribute("class") || "").split(/\s+/);

      if (tag === "h2" && cls.includes("event-section-header")) {
        const key = cls.filter((c) => c && c !== "event-section-header")[0] || txt(el).toLowerCase();
        cur = SKIP_SECTIONS.has(key) ? null : key;
        sub = "";
        group = null;
        continue;
      }
      if (tag === "h2" && txt(el) === "Leek Duck") { cur = null; continue; }
      if (tag === "h2" || tag === "h3") {
        sub = txt(el);
        group = null;
        if (cur && /ticket/i.test(sub)) out.ticket = true;
        continue;
      }
      if (!cur) continue;
      if (!group) {
        group = { title: sub, bonuses: [], pokemon: [], notes: [], tasks: [], items: [], deluxe: false };
        (out.sections[cur] = out.sections[cur] || []).push(group);
      }
      if (cls.includes("bonus-item")) {
        const t = txt(el.querySelector(".bonus-text")) || txt(el);
        const icon = fileName((el.querySelector("img") || { getAttribute: () => "" }).getAttribute("src"));
        if (t) group.bonuses.push({ text: t, icon });
      } else if (cls.includes("pkmn-list-item")) {
        const p = pokemonFrom(el);
        if (p.name && !group.pokemon.some((q) => q.name === p.name)) group.pokemon.push(p);
      } else if (tag === "li" && el.parentElement && /event-field-research-list/.test(el.parentElement.getAttribute("class") || "")) {
        const task = txt(el.querySelector(".task"));
        const rewards = Array.from(el.querySelectorAll(".reward")).map((r) => {
          const isPkmn = !r.querySelector(".resource-reward");
          return isPkmn ? Object.assign(pokemonFrom(r), { kind: "pokemon" }) : { kind: "item", name: txt(r.querySelector(".reward-label")) };
        });
        if (task) group.tasks.push({ task, rewards });
      } else if (tag === "li") {
        // A plain list item, like the featured rewards of a GO Pass
        if (el.closest(".pkmn-list-item, .event-field-research-list, .reward-list")) continue;
        const t = txt(el);
        if (/\d\s*PTS$/i.test(t)) continue; // GO Pass task list ("Win a raid 100 PTS")
        if (t && t.length < 160) group.items.push({ text: t, deluxe: group.deluxe });
      } else if (tag === "p") {
        if (el.closest(".pkmn-list-item, .bonus-item, .reward, li")) continue;
        const t = txt(el);
        if (/deluxe/i.test(t) && !/free (go )?pass|go pass includes/i.test(t)) group.deluxe = true;
        if (/^the free go pass includes/i.test(t)) group.deluxe = false;
        if (t && group.notes.length < 3) group.notes.push(t);
      }
    }
    if (/ticket (holders|purchase|bonus)/i.test(out.description.join(" "))) out.ticket = true;
    return out;
  }

  // The leekduck.com/events/ list: every current and upcoming event.
  function listEvents(doc, base) {
    const seen = new Set();
    const out = [];
    for (const a of Array.from(doc.querySelectorAll("a.event-item-link"))) {
      const href = a.getAttribute("href") || "";
      const link = href.startsWith("http") ? href : (base || "https://leekduck.com") + href;
      if (seen.has(link)) continue;
      seen.add(link);
      const wrap = a.querySelector(".event-item-wrapper");
      const type = wrap ? (wrap.getAttribute("class") || "").split(/\s+/).find((c) => c && c !== "event-item-wrapper" && c !== "skeleton-loading") : "";
      const img = a.querySelector(".event-img-wrapper img");
      let image = img ? img.getAttribute("src") || "" : "";
      image = image.replace(/\/cdn-cgi\/image\/[^/]+\//, "/");
      const id = link.replace(/\/+$/, "").split("/").pop();
      out.push({
        id,
        link,
        type: (type || "event").normalize("NFD").replace(/[\u0300-\u036f]/g, ""),
        heading: txt(a.querySelector(".event-tag-badge")) || txt(wrap && wrap.querySelector(":scope > p")),
        name: txt(a.querySelector(".event-text h2")),
        image,
      });
    }
    return out;
  }

  const api = { extractEvent, listEvents, firstSentences };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.LeekExtract = api;
})(typeof self !== "undefined" ? self : this);
