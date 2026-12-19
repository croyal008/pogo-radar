// Turns one extracted Leek Duck page into the short "what you need to know"
// card the app shows. Shared by the Node build script and browser testing.
(function (root) {
  "use strict";

  // Community estimates (Silph Road style sampling), not official numbers.
  const ODDS = {
    standard: "≈1 in 500",
    boosted: "≈1 in 64",
    communityDay: "≈1 in 25",
    legendaryRaid: "≈1 in 20",
    raidDay: "≈1 in 10",
  };

  const CATEGORY = {
    "community-day": "cd",
    "pokemon-spotlight-hour": "spotlight",
    "raid-battles": "raids",
    "raid-hour": "raids",
    "raid-day": "raids",
    "elite-raids": "raids",
    "max-battles": "max",
    "max-mondays": "max",
    "go-battle-league": "battle",
    "research": "research",
    "timed-research": "research",
    "special-research": "research",
    "research-breakthrough": "research",
    "choose-your-path": "research",
    "go-pass": "pass",
    "season": "season",
    "pokemon-go-tour": "event",
    "pokemon-go-fest": "event",
    "event": "event",
    "live-event": "event",
    "city-safari": "event",
    "wild-area": "event",
  };

  function flat(groups, key) {
    const out = [];
    for (const g of groups || []) for (const x of g[key] || []) out.push(x);
    return out;
  }

  function dedupe(list) {
    const seen = new Set();
    return list.filter((p) => (seen.has(p.name) ? false : (seen.add(p.name), true)));
  }

  function isLegendaryRaidName(s) {
    return /5-star|five-star|legendary|shadow raids?|elite/i.test(s || "");
  }

  function oddsFor(ev, x) {
    const t = ev.type;
    const text = [x.summary].concat(x.description || []).join(" ") + " " +
      flat(x.sections.bonuses, "bonuses").map((b) => b.text).join(" ");
    const increased = /increased (chance|odds)[^.]{0,40}shiny|shiny[^.]{0,30}(increased|boosted) (chance|odds)|better chance[^.]{0,30}shiny/i.test(text);
    if (t === "community-day") return { odds: ODDS.communityDay, note: "Community Day rate" };
    if (t === "raid-day") return { odds: increased ? ODDS.raidDay : ODDS.legendaryRaid, note: increased ? "Raid Day boosted rate" : "Raid rate" };
    if ((t === "raid-battles" || t === "raid-hour") && isLegendaryRaidName(ev.name + " " + x.title + " " + x.summary)) {
      return { odds: ODDS.legendaryRaid, note: "Legendary raid rate" };
    }
    if (t === "raid-battles" && /mega/i.test(ev.name)) return { odds: ODDS.boosted, note: "Mega raid rate" };
    if (increased) return { odds: "Boosted", note: "Increased Shiny chance" };
    return null;
  }

  // Short label for a bonus line, used as a chip on the card.
  function bonusKind(text, icon) {
    const s = (text + " " + icon).toLowerCase();
    if (/stardust/.test(s)) return "stardust";
    if (/\bxp\b/.test(s)) return "xp";
    if (/candy xl|xl candy/.test(s)) return "xl";
    if (/candy/.test(s)) return "candy";
    if (/hatch|egg/.test(s)) return "egg";
    if (/incense/.test(s)) return "incense";
    if (/lure/.test(s)) return "lure";
    if (/raid pass|raid/.test(s)) return "raid";
    if (/trade/.test(s)) return "trade";
    if (/shiny/.test(s)) return "shiny";
    if (/spawn|wild/.test(s)) return "spawn";
    if (/buddy|heart/.test(s)) return "buddy";
    if (/max particle|dynamax/.test(s)) return "max";
    if (/research|task/.test(s)) return "research";
    return "other";
  }

  function rewardKind(t) {
    const s = t.toLowerCase();
    if (/encounter/.test(s)) return "encounter";
    if (/trinket/.test(s)) return "trinket";
    if (/incubator/.test(s)) return "incubator";
    if (/candy xl|rare candy/.test(s)) return "candy";
    if (/battle pass|raid pass/.test(s)) return "pass";
    if (/lucky egg/.test(s)) return "luckyegg";
    if (/mega energy/.test(s)) return "mega";
    if (/stardust/.test(s)) return "stardust";
    if (/avatar|sticker|pose/.test(s)) return "avatar";
    if (/berr/.test(s)) return "berry";
    return "gift";
  }

  function buildCard(ev, x) {
    const sec = x.sections || {};
    const rows = (x.schedule && x.schedule.rows) || [];
    const card = {
      id: ev.id,
      name: ev.name || x.title,
      type: ev.type,
      heading: ev.heading,
      category: CATEGORY[ev.type] || "event",
      link: ev.link,
      image: ev.image,
      localTime: x.schedule ? x.schedule.localTime : true,
      start: ev.start,
      end: ev.end,
      segments: [],
      summary: x.summary,
      ticket: !!x.ticket,
      bonuses: [],
      featured: [],
      raids: [],
      eggs: [],
      research: null,
      shiny: null,
    };

    // Times. Day-by-day events keep their days; otherwise first start to last end.
    if (rows.length) {
      const starts = rows.map((r) => r.start).filter(Boolean);
      const ends = rows.map((r) => r.end || (r.kind === "end" ? r.start : "")).filter(Boolean);
      const single = rows.find((r) => r.kind === "single");
      const sRow = rows.find((r) => r.kind === "start");
      const eRow = rows.find((r) => r.kind === "end");
      if (single) { card.start = single.start; card.end = single.end || single.start; }
      else if (sRow || eRow) { card.start = (sRow || rows[0]).start; card.end = eRow ? eRow.start : card.end; if (eRow && /claim/i.test(eRow.label)) card.endLabel = "Claim by"; }
      else { card.start = starts.sort()[0]; card.end = ends.sort().slice(-1)[0] || card.end; }
      if (rows.filter((r) => r.kind === "day").length > 1) {
        card.segments = rows.filter((r) => r.kind === "day").map((r) => ({ label: r.label, start: r.start, end: r.end }));
      }
    }

    // Bonuses (keep tier names like "Tier 1 – Starting at Rank 1" or "Ticket holders").
    // GO Pass pages list milestone bonuses under Features, so every section is read;
    // a tier that shows up a second time is the Deluxe upgrade of it.
    const order = ["bonuses"].concat(Object.keys(sec).filter((k) => k !== "bonuses"));
    const usedTitles = new Set();
    for (const key of order) {
      for (const g of sec[key] || []) {
        if (!g.bonuses.length) continue;
        let title = g.title || "";
        if (title && usedTitles.has(title)) title += " (Deluxe)";
        usedTitles.add(g.title || "");
        for (const b of g.bonuses) {
          card.bonuses.push({ text: b.text.replace(/\*+$/, ""), kind: bonusKind(b.text, b.icon), group: title });
        }
      }
    }

    // GO Pass featured rewards (free and Deluxe)
    const rewardGroups = [].concat(sec.features || [], sec["go-pass"] || []).filter((g) => /reward/i.test(g.title) && (g.items || []).length);
    const seenR = new Set();
    card.passRewards = rewardGroups
      .flatMap((g) => g.items)
      .map((it) => ({ text: it.text.replace(/\*+$/, "").replace(/^(A|An|One) /, ""), deluxe: !!it.deluxe }))
      .filter((r) => !/even more|additional (rewards|encounters)|^and /i.test(r.text))
      .filter((r) => (seenR.has(r.text + r.deluxe) ? false : (seenR.add(r.text + r.deluxe), true)))
      .map((r) => Object.assign(r, { kind: rewardKind(r.text) }));
    if (ev.type === "pokemon-spotlight-hour") {
      const m = (x.description.join(" ")).match(/special bonus is ([^.]+?)\./i);
      if (m) card.bonuses.push({ text: m[1].replace(/^an? /i, ""), kind: bonusKind(m[1], ""), group: "" });
    }

    // Featured Pokémon: features and wild spawns first, then max battles.
    const featuredGroups = [].concat(sec.features || [], sec.spawns || [], sec["max-battles"] || []);
    card.featured = dedupe(flat(featuredGroups, "pokemon")).slice(0, 18);
    card.spawnGroups = featuredGroups
      .filter((g) => g.pokemon.length)
      .map((g) => ({ title: g.title, pokemon: g.pokemon }))
      .slice(0, 8);

    // Raids by tier
    for (const g of sec.raids || []) {
      if (g.pokemon.length) card.raids.push({ tier: g.title || "Raids", pokemon: g.pokemon });
    }
    for (const g of sec.eggs || []) {
      if (g.pokemon.length) card.eggs.push({ tier: g.title || "Eggs", pokemon: g.pokemon });
    }

    // Research: count tasks and list the Pokémon you can get
    const tasks = flat(sec.research, "tasks").filter((t) => !/^\?+$/.test(t.task));
    const encounters = dedupe(tasks.flatMap((t) => t.rewards.filter((r) => r.kind === "pokemon" && r.name && !/^\?+$/.test(r.name))));
    const titles = (sec.research || []).map((g) => g.title).filter((t) => t && !/^field research/i.test(t));
    if (tasks.length || titles.length) {
      card.research = { tasks: tasks.length, encounters: encounters.slice(0, 12), names: Array.from(new Set(titles)).slice(0, 4) };
    }

    // Shiny
    const shinySec = sec.shiny || [];
    const shinyNames = dedupe(flat(shinySec, "pokemon")).map((p) => p.name);
    const flagged = dedupe(
      [].concat(card.featured, flat(card.raids, "pokemon"), flat(card.eggs, "pokemon")).filter((p) => p.shiny)
    ).map((p) => p.name);
    const debut = shinySec.some((g) => /debut|first time|new/i.test(g.title + " " + g.notes.join(" ")));
    const odds = oddsFor(ev, x);
    if (shinyNames.length || flagged.length || odds) {
      card.shiny = {
        debut,
        headline: debut ? shinySec.map((g) => g.title).find((t) => /debut/i.test(t)) || "Shiny debut" : "",
        names: (shinyNames.length ? shinyNames : flagged).slice(0, 12),
        odds: odds ? odds.odds : null,
        oddsNote: odds ? odds.note : null,
      };
    }

    return card;
  }

  const api = { buildCard, CATEGORY };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.LeekHighlights = api;
})(typeof self !== "undefined" ? self : this);
