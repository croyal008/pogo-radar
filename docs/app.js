// PoGo Radar: Pokémon GO events at a glance.
"use strict";
{
  const CATS = [
    { id: "event", label: "Events" },
    { id: "raids", label: "Raids" },
    { id: "cd", label: "Community Day" },
    { id: "spotlight", label: "Spotlight Hour" },
    { id: "max", label: "Max Battles" },
    { id: "research", label: "Research" },
    { id: "pass", label: "GO Pass" },
    { id: "battle", label: "GO Battle League" },
    { id: "season", label: "Season" },
  ];
  const DEFAULT_HIDDEN = ["battle", "season"];
  // Which bonuses matter most, for the short list on each card
  const BONUS_ICONS = {
    spark: "M12 2l1.8 6.2L20 10l-6.2 1.8L12 18l-1.8-6.2L4 10l6.2-1.8z",
    star: "M12 3l2.6 5.6 6.1.6-4.6 4.1 1.3 6L12 16.3 6.6 19.3l1.3-6L3.3 9.2l6.1-.6z",
    candy: "M8 8a5.7 5.7 0 0 1 8 8 5.7 5.7 0 0 1-8-8zM3 5l3 1 2 2-2 2-2-1zm18 14l-3-1-2-2 2-2 2 1z",
    egg: "M12 2c3.5 0 7 6 7 11a7 7 0 0 1-14 0c0-5 3.5-11 7-11z",
    raid: "M12 2l3 6 6 1-4.5 4.5L18 20l-6-3-6 3 1.5-6.5L3 9l6-1z",
    trade: "M7 4l-4 4 4 4V9h10V7H7zm10 8v3H7v2h10v3l4-4z",
    leaf: "M20 3S9 3 6 9c-2 4 0 8 0 8L3 20l1.4 1.4 3-3s4 2 8 0c6-3 4.6-15.4 4.6-15.4zM8 16c1-4 4-7 8-9-3 3-5 5-8 9z",
    flame: "M12 2s6 5 6 11a6 6 0 0 1-12 0c0-3 2-5 2-5s0 3 2 4c0-5 2-10 2-10z",
    max: "M12 2l2 7h7l-5.5 4 2 7L12 16l-5.5 4 2-7L3 9h7z",
    heart: "M12 21l-1.5-1.3C5 15 2 12 2 8.5A4.5 4.5 0 0 1 6.5 4 5 5 0 0 1 12 6.5 5 5 0 0 1 17.5 4 4.5 4.5 0 0 1 22 8.5c0 3.5-3 6.5-8.5 11.2z",
    search: "M10 3a7 7 0 0 1 5.6 11.2l5.1 5.1-1.4 1.4-5.1-5.1A7 7 0 1 1 10 3zm0 2a5 5 0 1 0 0 10 5 5 0 0 0 0-10z",
  };
  const BONUS_KIND = { stardust: ["spark", "#a855f7"], xp: ["star", "#16a34a"], candy: ["candy", "#ec4899"], xl: ["candy", "#db2777"], egg: ["egg", "#f59e0b"], raid: ["raid", "#dc2626"], trade: ["trade", "#0891b2"], spawn: ["leaf", "#10b981"], incense: ["flame", "#ec4899"], lure: ["flame", "#ec4899"], shiny: ["spark", "#eab308"], max: ["max", "#d946ef"], buddy: ["heart", "#f43f5e"], research: ["search", "#2563eb"] };
  function bonusIcon(kind) {
    const [ic, col] = BONUS_KIND[kind] || ["spark", "#64748b"];
    return `<svg class="bic" viewBox="0 0 24 24" aria-hidden="true" style="color:${col}"><path fill="currentColor" d="${BONUS_ICONS[ic]}"/></svg>`;
  }
  const BONUS_ORDER = ["stardust", "xp", "candy", "xl", "shiny", "egg", "spawn", "trade", "raid", "incense", "lure", "max", "buddy", "research", "other"];

  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const safeUrl = (u) => (/^https:\/\//i.test(u || "") ? u : "");

  const store = {
    get(k, d) { try { const v = localStorage.getItem("pogo." + k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } },
    set(k, v) { try { localStorage.setItem("pogo." + k, JSON.stringify(v)); } catch (_) {} },
  };

  const state = {
    events: [],
    updated: null,
    filter: store.get("filter", "all"),
    hidden: store.get("hidden", DEFAULT_HIDDEN),
    showEnded: store.get("showEnded", false),
    open: new Set(),
    bosses: [],
  };

  if (store.get("size", "normal") === "large") document.documentElement.classList.add("large");

  // ---------- time ----------
  // Leek Duck gives "local time" events without a zone (they happen at that clock time
  // wherever you are) and global events with a zone. Both parse correctly with Date.
  function parseT(s) {
    if (!s) return null;
    const t = new Date(s);
    return isNaN(t) ? null : t;
  }
  const fmtDay = new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric" });
  const fmtDayYear = new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
  const fmtTimeFull = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
  const fmtHour = new Intl.DateTimeFormat(undefined, { hour: "numeric" });
  // "10 AM" on the hour, "11:59 PM" otherwise
  const fmtTime = { format: (d) => (d.getMinutes() ? fmtTimeFull : fmtHour).format(d) };
  const fmtMonth = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" });

  // Year only when it isn't obvious (more than ~10 months away or in the past year)
  function day(d) { return (Math.abs(d - Date.now()) < 300 * 86400e3 ? fmtDay : fmtDayYear).format(d); }
  function sameDay(a, b) { return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }
  function startOfDay(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }

  function span(ms) {
    const m = Math.max(1, Math.round(ms / 60000));
    if (m < 60) return `${m}m`;
    const h = Math.floor(m / 60), mm = m % 60;
    if (h < 24) return mm ? `${h}h ${mm}m` : `${h}h`;
    const d = Math.floor(h / 24), hh = h % 24;
    return hh ? `${d}d ${hh}h` : `${d}d`;
  }
  function duration(ms) {
    const h = ms / 3600e3;
    if (h < 1) return `${Math.round(ms / 60000)} min`;
    if (h < 23.5) { const r = Math.round(h * 2) / 2; return `${r} ${r === 1 ? "hour" : "hours"}`; }
    const d = Math.round(h / 24);
    return `${d} ${d === 1 ? "day" : "days"}`;
  }

  function timing(ev, now = new Date()) {
    const s = parseT(ev.start), e = parseT(ev.end) || s;
    if (!s) return { phase: "unknown", s, e };
    const phase = now < s ? "soon" : now <= e ? "live" : "ended";
    return { phase, s, e };
  }

  function whenHTML(ev) {
    const { phase, s, e } = timing(ev);
    if (!s) return `<div class="when"><div class="when-dates">Time not announced yet</div></div>`;
    const now = new Date();
    let status;
    if (phase === "live") status = `<span class="status live"><span class="pulse"></span>Live · ${ev.endLabel ? "claim" : "ends"} in ${span(e - now)}</span>`;
    else if (phase === "soon") status = `<span class="status soon">Starts in ${span(s - now)}</span>`;
    else status = `<span class="status ended">Ended</span>`;
    const dates = sameDay(s, e)
      ? `${esc(day(s))} · ${esc(fmtTime.format(s))} – ${esc(fmtTime.format(e))}`
      : `${esc(day(s))}, ${esc(fmtTime.format(s))}<span class="arrow">→</span>${ev.endLabel ? esc(ev.endLabel) + " " : ""}${esc(day(e))}, ${esc(fmtTime.format(e))}`;
    const zone = ev.localTime ? "Local time" : "Same moment worldwide · shown in your time";
    const pct = phase === "live" ? Math.min(100, Math.max(2, ((now - s) / (e - s || 1)) * 100)) : 0;
    return `<div class="when">
      <div class="when-status">${status}<span class="dur">${esc(duration(e - s))}</span></div>
      <div class="when-dates">${dates}</div>
      <div class="when-zone">${zone}</div>
      ${phase === "live" ? `<div class="bar"><i style="width:${pct.toFixed(1)}%"></i></div>` : ""}
    </div>`;
  }

  // ---------- pieces ----------
  const SPARK = `<svg class="sp" viewBox="0 0 24 24" aria-label="Can be Shiny"><path fill="currentColor" d="M12 1.5l2.4 7.1 7.1 2.4-7.1 2.4L12 20.5l-2.4-7.1L2.5 11l7.1-2.4z"/></svg>`;
  const SPARK_INLINE = `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 1.5l2.4 7.1 7.1 2.4-7.1 2.4L12 20.5l-2.4-7.1L2.5 11l7.1-2.4z"/></svg>`;

  // Small symbols for GO Pass rewards
  const RICON = {
    encounter: '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3.5 12h17" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="2.6" fill="currentColor"/>',
    trinket: '<path fill="currentColor" d="M12 20.5 4.2 12.9A4.8 4.8 0 0 1 11 6.1l1 1 1-1a4.8 4.8 0 0 1 6.8 6.8z"/>',
    incubator: '<path fill="currentColor" d="M12 2.5c-2.5 0-4.5 3.6-4.5 6.8a4.5 4.5 0 0 0 9 0c0-3.2-2-6.8-4.5-6.8z"/><path d="M3.5 12.5a8.5 8.5 0 0 0 17 0" fill="none" stroke="currentColor" stroke-width="2.4"/>',
    candy: '<path fill="currentColor" d="M8.5 8.5a5 5 0 0 1 7 7l-7-7zM8.5 8.5l7 7a5 5 0 0 1-7-7z"/><path fill="currentColor" d="M3 6l3.5-.5L8.5 8.5 5.5 10 3 6zm18 12-3.5.5-2-3 3-1.5L21 18z"/>',
    pass: '<path fill="currentColor" d="M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2.5a2.5 2.5 0 0 0 0 5V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2.5a2.5 2.5 0 0 0 0-5z"/>',
    luckyegg: '<path fill="currentColor" d="M12 2.5c-3.6 0-6.5 5.4-6.5 10a6.5 6.5 0 0 0 13 0c0-4.6-2.9-10-6.5-10z"/>',
    mega: '<path fill="currentColor" d="M13 2 4 14h6l-1 8 9-12h-6z"/>',
    stardust: '<path fill="currentColor" d="M12 2l2.9 6.6 7.1.7-5.4 4.8 1.6 7-6.2-3.7-6.2 3.7 1.6-7L2 9.3l7.1-.7z"/>',
    avatar: '<path fill="currentColor" d="M8 3 3 6l2 4 2-1v12h10V9l2 1 2-4-5-3a3 3 0 0 1-8 0z"/>',
    berry: '<circle cx="12" cy="14" r="7" fill="currentColor"/><path fill="currentColor" d="M12 7c0-2 1.5-4 4-4-.3 2.4-2 4-4 4z"/>',
    gift: '<path fill="currentColor" d="M4 10h16v3H4zM5 13h14v8H5z"/><path fill="currentColor" d="M11 10h2v11h-2zM12 10C9 10 7 8.7 7 7.3 7 5.5 9.5 5 12 10zm0 0c3 0 5-1.3 5-2.7C17 5.5 14.5 5 12 10z"/>',
  };
  function rewardHTML(r) {
    return `<span class="reward${r.deluxe ? " deluxe" : ""}"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">${RICON[r.kind] || RICON.gift}</svg>${esc(r.text)}${r.deluxe ? `<span class="dx">Deluxe</span>` : ""}</span>`;
  }
  function passRewards(ev) {
    const list = ev.passRewards || [];
    return list.filter((r) => r.deluxe).concat(list.filter((r) => !r.deluxe));
  }

  function initials(name) {
    const w = String(name || "?").replace(/^(Mega|Shadow|Dynamax|Gigantamax|Winter Attire|Holiday( Attire)?|Alolan|Galarian|Hisuian|Paldean)\s+/i, "").trim();
    return esc(w.slice(0, 2));
  }
  function monHTML(p) {
    const src = safeUrl(p.img);
    return `<span class="mon" title="${esc(p.name)}${p.shiny ? " (can be Shiny)" : ""}">${
      src ? `<img src="${esc(src)}" alt="${esc(p.name)}" loading="lazy" referrerpolicy="no-referrer" data-fb="${initials(p.name)}">` : `<span class="fallback">${initials(p.name)}</span>`
    }${p.shiny ? SPARK : ""}</span>`;
  }
  function namedMons(list) {
    return `<div class="named">${list.map((p) => `<div class="pm">${monHTML(p)}${esc(p.name)}</div>`).join("")}</div>`;
  }

  function shortBonuses(ev) {
    const seen = new Set();
    return (ev.bonuses || [])
      .slice()
      .sort((a, b) => BONUS_ORDER.indexOf(a.kind) - BONUS_ORDER.indexOf(b.kind))
      .filter((b) => (seen.has(b.text) ? false : (seen.add(b.text), true)));
  }
  function shortText(t) {
    // "1/2 Egg Hatch Distance when Eggs are placed in an Incubator during the event" -> first clause
    let s = t.replace(/^GO Pass Deluxe:\s*/i, "Deluxe: ").replace(/\s+(when|during|from \w+day|for the duration).*$/i, "");
    if (s.length > 40) s = s.slice(0, 38).replace(/\s+\S*$/, "") + "…";
    return s;
  }
  function headlineMons(ev) {
    if (ev.featured && ev.featured.length) return ev.featured;
    const raids = (ev.raids || []).flatMap((r) => r.pokemon);
    if (raids.length) return raids;
    const eggs = (ev.eggs || []).flatMap((r) => r.pokemon);
    if (eggs.length) return eggs;
    return (ev.research && ev.research.encounters) || [];
  }

  function shinyLine(ev) {
    const sh = ev.shiny;
    if (!sh) return "";
    const names = (sh.names || []).slice(0, 3).map(esc).join(", ") + ((sh.names || []).length > 3 ? ` +${sh.names.length - 3}` : "");
    let main;
    if (sh.debut) main = `<b>Shiny debut</b> ${names}`;
    else if (names) main = `<b>Shiny</b> ${names}`;
    else main = `<b>Shiny odds</b>`;
    const odds = sh.odds ? `<span class="odds">· ${esc(sh.odds)}${sh.oddsNote ? ` (${esc(sh.oddsNote.toLowerCase())})` : ""}</span>` : "";
    return `<div class="shinyline">${SPARK_INLINE}<span>${main} ${odds}</span></div>`;
  }

  function cardHTML(ev) {
    const cat = CATS.find((c) => c.id === ev.category) ? ev.category : "event";
    const bonuses = shortBonuses(ev);
    const mons = headlineMons(ev);
    const MAXB = ev.category === "pass" ? 2 : 4, MAXM = 9;
    const bonusRow = bonuses.length
      ? `<div class="bonuses">${bonuses.slice(0, MAXB).map((b) => `<span class="bonus">${bonusIcon(b.kind)}${esc(shortText(b.text))}</span>`).join("")}${bonuses.length > MAXB ? `<span class="more">+${bonuses.length - MAXB} more</span>` : ""}</div>`
      : "";
    const monRow = mons.length
      ? `<div class="mons">${mons.slice(0, MAXM).map(monHTML).join("")}${mons.length > MAXM ? `<span class="more">+${mons.length - MAXM}</span>` : ""}</div>`
      : "";
    const rewards = passRewards(ev);
    const MAXR = 5;
    const rewardRow = rewards.length
      ? `<div class="rewards">${rewards.slice(0, MAXR).map(rewardHTML).join("")}${rewards.length > MAXR ? `<span class="more">+${rewards.length - MAXR} more</span>` : ""}</div>`
      : "";
    const shiny = shinyLine(ev);
    const sparse = [bonusRow, monRow, shiny, rewardRow].filter(Boolean).length < 2;
    const img = safeUrl(ev.image);
    const open = state.open.has(ev.id);
    return `<article class="card c-${cat}${open ? " open" : ""}" data-id="${esc(ev.id)}">
      <button class="card-main" aria-expanded="${open}">
        <div class="card-top">
          ${img ? `<img class="thumb" src="${esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span class="thumb"></span>`}
          <div class="title-wrap">
            <div class="tagline"><span class="tag">${esc(ev.heading || "Event")}</span>${ev.ticket ? `<span class="ticket">Ticket</span>` : ""}</div>
            <h3 class="name">${esc(ev.name)}</h3>
          </div>
          <svg class="chev" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7.4 8.6 12 13.2l4.6-4.6L18 10l-6 6-6-6z"/></svg>
        </div>
        <div data-when>${whenHTML(ev)}</div>
        <div class="hl">
          ${ev.category === "pass" ? rewardRow + bonusRow : bonusRow + rewardRow}${monRow}${shiny}
          ${sparse && ev.summary ? `<p class="summary">${esc(ev.summary)}</p>` : ""}
        </div>
      </button>
      ${canRemind(ev) ? `<button class="remind" data-remind="${esc(ev.id)}" aria-label="Set a reminder for ${esc(ev.name)}">${BELL}</button>` : ""}
      <div class="details">${open ? detailsHTML(ev, sparse) : ""}</div>
    </article>`;
  }

  function detailsHTML(ev, summaryShown) {
    const parts = [];
    if (ev.summary && !summaryShown) parts.push(`<div class="d-sec"><p class="d-text">${esc(ev.summary)}</p></div>`);
    if (ev.segments && ev.segments.length) {
      parts.push(`<div class="d-sec"><h4>Schedule</h4><div class="segments">${ev.segments.map((g) => {
        const s = parseT(g.start), e = parseT(g.end);
        return s ? `<div><b>${esc(g.label)}</b> · ${esc(day(s))}, ${esc(fmtTime.format(s))}${e ? ` – ${esc(fmtTime.format(e))}` : ""}</div>` : "";
      }).join("")}</div></div>`);
    }
    if (ev.bonuses && ev.bonuses.length) {
      const groups = [];
      for (const b of ev.bonuses) {
        let g = groups.find((x) => x.name === b.group);
        if (!g) groups.push((g = { name: b.group, items: [] }));
        g.items.push(b.text);
      }
      parts.push(`<div class="d-sec"><h4>Bonuses</h4>${groups.map((g) => `${g.name ? `<div class="d-sub">${esc(g.name)}</div>` : ""}<ul class="d-list">${g.items.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>`).join("")}</div>`);
    }
    if (ev.passRewards && ev.passRewards.length) {
      const free = ev.passRewards.filter((r) => !r.deluxe), dx = ev.passRewards.filter((r) => r.deluxe);
      parts.push(`<div class="d-sec"><h4>GO Pass rewards</h4>${free.length ? `<div class="d-sub">Free GO Pass</div><div class="rewards">${free.map(rewardHTML).join("")}</div>` : ""}${dx.length ? `<div class="d-sub">GO Pass Deluxe adds</div><div class="rewards">${dx.map(rewardHTML).join("")}</div>` : ""}</div>`);
    }
    if (ev.spawnGroups && ev.spawnGroups.length) {
      parts.push(`<div class="d-sec"><h4>Featured Pokémon</h4>${ev.spawnGroups.map((g) => `${g.title ? `<div class="d-sub">${esc(g.title)}</div>` : ""}${namedMons(g.pokemon)}`).join("")}</div>`);
    }
    if (ev.raids && ev.raids.length) {
      parts.push(`<div class="d-sec"><h4>Raids</h4>${ev.raids.map((r) => `<div class="d-sub">${esc(r.tier)}</div>${namedMons(r.pokemon)}`).join("")}</div>`);
    }
    const counterBosses = [];
    if (ev.category === "raids") {
      for (const r of ev.raids || []) if (!/encounter|after/i.test(r.tier)) for (const p of r.pokemon) {
        const shadow = /shadow/i.test(r.tier);
        const tier = shadow ? "shadow" : /^Mega /.test(p.name) ? "mega" : bossTier(r.tier + " " + ev.name);
        counterBosses.push({ name: p.name, kind: "raid", tier });
      }
    } else if (ev.category === "max") {
      const names = (ev.featured || []).map((p) => p.name).filter((n) => /Dynamax|Gigantamax/.test(n));
      const m = ev.name.match(/(Dynamax|Gigantamax)\s+(.+?)(?:\s+during\b|\s+Max Battle|$)/);
      if (!names.length && m) names.push(m[1] + " " + m[2]);
      for (const n of names) counterBosses.push({ name: n.replace(/^(Dynamax|Gigantamax)\s+/, ""), kind: "max", tier: "max", gmax: /^Gigantamax/.test(n) });
    }
    if (counterBosses.length) {
      parts.push(`<div class="d-sec"><h4>Best counters</h4><div class="now-chips">${counterBosses.map((b) => `<button class="now-boss" data-boss="${esc(JSON.stringify(b))}">${b.tier === "shadow" ? "Shadow " : ""}${b.gmax ? "Gigantamax " : ""}${esc(b.name)} <span class="chev-r">›</span></button>`).join("")}</div></div>`);
    }
    if (ev.eggs && ev.eggs.length) {
      parts.push(`<div class="d-sec"><h4>Eggs</h4>${ev.eggs.map((r) => `<div class="d-sub">${esc(r.tier)}</div>${namedMons(r.pokemon)}`).join("")}</div>`);
    }
    if (ev.research) {
      const r = ev.research;
      const bits = [];
      if (r.names && r.names.length) bits.push(`<ul class="d-list">${r.names.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>`);
      if (r.tasks) bits.push(`<p class="d-text">${r.tasks} Field Research ${r.tasks === 1 ? "task" : "tasks"} announced.</p>`);
      if (r.encounters && r.encounters.length) bits.push(`<div class="d-sub">Encounters</div>${namedMons(r.encounters)}`);
      if (bits.length) parts.push(`<div class="d-sec"><h4>Research</h4>${bits.join("")}</div>`);
    }
    if (ev.shiny) {
      const sh = ev.shiny;
      parts.push(`<div class="d-sec"><h4>Shiny</h4>${sh.headline ? `<div class="d-sub">${esc(sh.headline)}</div>` : ""}${sh.names && sh.names.length ? `<p class="d-text">${sh.names.map(esc).join(", ")}</p>` : ""}${sh.odds ? `<p class="d-text">Odds: <b>${esc(sh.odds)}</b>${sh.oddsNote ? ` · ${esc(sh.oddsNote)}` : ""} <span class="odds">(community estimate)</span></p>` : ""}</div>`);
    }
    const link = safeUrl(ev.link);
    if (link) parts.push(`<a class="source" href="${esc(link)}" target="_blank" rel="noopener">Full details on Leek Duck ↗</a>`);
    return parts.join("");
  }

  // ---------- reminders ----------
  // A web app can't write to Reminders, so this hands the reminder to a small Apple
  // Shortcut ("PoGo Reminder") that adds it to your Pokémon GO list.
  const SHORTCUT = "PoGo Reminder";
  const BELL = `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M12 22a2.5 2.5 0 0 0 2.45-2h-4.9A2.5 2.5 0 0 0 12 22zm7-6V11a7 7 0 0 0-5.5-6.84V3.5a1.5 1.5 0 0 0-3 0v.66A7 7 0 0 0 5 11v5l-1.7 1.7a1 1 0 0 0 .7 1.7h16a1 1 0 0 0 .7-1.7z"/></svg>`;

  // "December 23, 2026 5:00 AM": built by hand so it never picks up an "at" or odd spaces
  // from the phone's date formatting, which Shortcuts can't read as a date
  function dueText(d) {
    const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    const h = d.getHours() % 12 || 12;
    return `${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()} ${h}:${String(d.getMinutes()).padStart(2, "0")} ${d.getHours() < 12 ? "AM" : "PM"}`;
  }

  function reminderOptions(ev, now = new Date()) {
    const { phase, s, e } = timing(ev, now);
    if (!s) return [];
    const at = (d) => fmtTime.format(d);
    const opts = [];
    const add = (label, when, title) => { if (when > now && !opts.some((o) => +o.when === +when)) opts.push({ label, when, title }); };
    if (phase === "soon") {
      add("At start", s, `${ev.name} starts now (${at(s)})`);
      add("15 min before", new Date(s - 15 * 60e3), `${ev.name} starts at ${at(s)}`);
      add("1 hour before", new Date(s - 3600e3), `${ev.name} starts at ${at(s)}`);
      const morning = new Date(s.getFullYear(), s.getMonth(), s.getDate(), 9, 0);
      if (s - morning >= 2 * 3600e3) add("Morning of", morning, `${ev.name} today at ${at(s)}`);
      const dayBefore = new Date(s.getFullYear(), s.getMonth(), s.getDate() - 1, 19, 0);
      if (s - now > 24 * 3600e3) add("Night before", dayBefore, `${ev.name} tomorrow at ${at(s)}`);
    }
    if (phase !== "ended" && e - s > 2 * 3600e3) {
      add("1 hour before end", new Date(e - 3600e3), `${ev.name} ${ev.endLabel ? "claim by" : "ends at"} ${at(e)}`);
      if (e - s > 36 * 3600e3) {
        const lastMorning = new Date(e.getFullYear(), e.getMonth(), e.getDate(), 9, 0);
        if (e - lastMorning >= 2 * 3600e3) add("Last day, morning", lastMorning, `Last day of ${ev.name} (ends ${at(e)})`);
      }
    }
    return opts.sort((a, b) => a.when - b.when);
  }
  function canRemind(ev) { return reminderOptions(ev).length > 0; }

  // Short note: one sentence about the event (the title already has its name). The link goes in its own "url" key
  // (the reminder's URL field shows it as a compact leekduck.com link).
  function reminderNotes(ev) {
    const lines = [];
    let d = String(ev.summary || "").replace(/\s+/g, " ").trim();
    const first = d.match(/^.*?[.!?](?=\s|$)/);
    if (first) d = first[0];
    if (d.length > 140) d = d.slice(0, 137).replace(/\s+\S*$/, "") + "…";
    if (d) lines.push(d);
    return lines.join("\n");
  }

  function shortcutUrl(ev, opt) {
    const payload = { title: opt.title, due: dueText(opt.when), notes: reminderNotes(ev), url: safeUrl(ev.link) ? ev.link : "" };
    return `shortcuts://run-shortcut?name=${encodeURIComponent(SHORTCUT)}&input=text&text=${encodeURIComponent(JSON.stringify(payload))}`;
  }

  const rdlg = $("#remind");
  function openReminder(ev) {
    const opts = reminderOptions(ev);
    $("#remind-name").textContent = ev.name;
    $("#remind-opts").innerHTML = opts.map((o, i) => `<a class="ropt" href="${esc(shortcutUrl(ev, o))}" data-i="${i}">
        <span class="ropt-l">${esc(o.label)}</span><span class="ropt-t">${esc(day(o.when))} · ${esc(fmtTime.format(o.when))}</span></a>`).join("");
    $("#setup").open = !store.get("shortcutReady", false);
    if (rdlg.showModal) rdlg.showModal(); else rdlg.setAttribute("open", "");
  }
  $("#remind-opts").addEventListener("click", (e) => {
    if (!e.target.closest(".ropt")) return;
    store.set("shortcutReady", true);
    setTimeout(() => rdlg.close(), 300);
  });
  rdlg.addEventListener("click", (e) => { if (e.target === rdlg) rdlg.close(); });

  // ---------- list ----------
  function visible() {
    const now = new Date();
    return state.events.filter((ev) => {
      if (state.filter === "all") { if (state.hidden.includes(ev.category)) return false; }
      else if (ev.category !== state.filter) return false;
      const t = timing(ev, now);
      if (t.phase === "ended") return state.showEnded && now - t.e < 24 * 3600e3;
      return true;
    });
  }

  function groupLabel(d, today) {
    const diff = Math.round((startOfDay(d) - today) / 86400e3);
    if (diff === 0) return "Today";
    if (diff === 1) return "Tomorrow";
    if (diff < 14) return fmtDay.format(d);
    return fmtMonth.format(d);
  }

  // ---------- "Right now" strip ----------
  // Today's short events (Spotlight Hour, Raid Hour, Community Day, Max Monday), the raid
  // bosses up now and the best bonuses that are live, in a few lines at the top.
  const SHORT_TYPES = /spotlight|raid-hour|community-day|max-mondays|raid-day|max-battle-day|hatch-day|research-day|go-battle-weekend/;
  function bossTier(t) { return /mega/i.test(t) ? "mega" : /5/.test(t) ? 5 : /3/.test(t) ? 3 : /1/.test(t) ? 1 : 5; }
  function nowHTML() {
    const now = new Date(), end = new Date(startOfDay(now).getTime() + 864e5);
    const today = state.events.filter((ev) => {
      const t = timing(ev, now);
      return t.s && t.e > now && t.s < end && (SHORT_TYPES.test(ev.type || "") || t.e - t.s <= 12 * 3600e3);
    }).sort((a, b) => timing(a).s - timing(b).s).slice(0, 3);
    const bosses = [];
    for (const t of state.bosses) {
      if (!/5|mega/i.test(t.tier + t.label)) continue;
      for (const b of t.bosses) bosses.push({ name: b.name, kind: "raid", tier: bossTier(t.tier + " " + t.label) });
    }
    for (const ev of state.events) {
      const t = timing(ev, now);
      if (ev.category !== "raids" || t.phase !== "live") continue;
      for (const g of ev.raids || []) if (/shadow/i.test(g.tier)) for (const p of g.pokemon) bosses.push({ name: p.name, kind: "raid", tier: "shadow" });
    }
    // Live bonuses everyone gets: no ticketed events, no "pick one" path choices, no odds and ends
    const seen = new Set(), all = [];
    for (const ev of state.events) {
      if (timing(ev, now).phase !== "live" || ev.ticket || /pass|season|battle/.test(ev.category)) continue;
      for (const b of ev.bonuses || []) {
        const k = shortText(b.text);
        if (b.kind === "other" || / — /.test(b.text) || seen.has(k)) continue;
        seen.add(k); all.push(b);
      }
    }
    const bonuses = all.sort((a, b) => BONUS_ORDER.indexOf(a.kind) - BONUS_ORDER.indexOf(b.kind)).slice(0, 3);
    if (!today.length && !bosses.length && !bonuses.length) return "";
    const timeRange = (ev) => { const { s, e, phase } = timing(ev, now); return phase === "live" ? `now – ${fmtTime.format(e)}` : `${fmtTime.format(s)} – ${fmtTime.format(e)}`; };
    return `<section class="nowbox" aria-label="Right now">
      ${today.length ? `<div class="now-row"><span class="now-k">Today</span><div class="now-v">${today.map((ev) => `<button class="now-ev" data-jump="${esc(ev.id)}"><b>${esc(ev.name)}</b> <span>${esc(timeRange(ev))}</span></button>`).join("")}</div></div>` : ""}
      ${bosses.length ? `<div class="now-row"><span class="now-k">Raids</span><div class="now-v now-chips">${bosses.map((b) => `<button class="now-boss" data-boss="${esc(JSON.stringify(b))}">${b.tier === "shadow" ? "Shadow " : ""}${esc(b.name)} <span class="chev-r">›</span></button>`).join("")}</div></div>` : ""}
      ${bonuses.length ? `<div class="now-row"><span class="now-k">Bonuses</span><div class="now-v now-chips">${bonuses.map((b) => `<span class="bonus">${bonusIcon(b.kind)}${esc(shortText(b.text))}</span>`).join("")}</div></div>` : ""}
    </section>`;
  }

  function render() {
    const list = $("#list");
    const evs = visible();
    if (!evs.length) {
      list.innerHTML = `<p class="empty">${state.events.length ? "Nothing here right now." : "No events loaded yet."}</p>`;
      return;
    }
    const now = new Date();
    const today = startOfDay(now);
    const live = [], ended = [], upcoming = new Map();
    evs.sort((a, b) => (timing(a, now).s || 0) - (timing(b, now).s || 0));
    for (const ev of evs) {
      const t = timing(ev, now);
      if (t.phase === "live") live.push(ev);
      else if (t.phase === "ended") ended.push(ev);
      else {
        const key = groupLabel(t.s, today);
        if (!upcoming.has(key)) upcoming.set(key, []);
        upcoming.get(key).push(ev);
      }
    }
    live.sort((a, b) => timing(a).e - timing(b).e);
    let html = state.filter === "all" ? nowHTML() : "";
    if (live.length) html += `<h2 class="group-h"><span class="dot"></span>Live now <span class="count">· ${live.length}</span></h2>` + live.map(cardHTML).join("");
    for (const [label, items] of upcoming) {
      html += `<h2 class="group-h">${esc(label)}</h2>` + items.map(cardHTML).join("");
    }
    if (ended.length) html += `<h2 class="group-h">Just ended</h2>` + ended.map(cardHTML).join("");
    list.innerHTML = html;
  }

  function renderChips() {
    const present = new Set(state.events.map((e) => e.category));
    const chips = [{ id: "all", label: "All" }].concat(CATS.filter((c) => present.has(c.id)));
    if (!chips.some((c) => c.id === state.filter)) state.filter = "all";
    $("#chips").innerHTML = chips.map((c) => `<button class="chip" data-f="${c.id}" aria-pressed="${state.filter === c.id}">${esc(c.label)}</button>`).join("");
  }

  function renderUpdated() {
    if (!state.updated) return;
    const ago = Date.now() - new Date(state.updated);
    $("#updated").textContent = `Updated ${ago < 90e3 ? "just now" : span(ago) + " ago"}`;
  }

  // Keep countdowns fresh without redrawing the whole list
  function tick() {
    let regroup = false;
    for (const card of document.querySelectorAll(".card")) {
      const ev = state.events.find((e) => e.id === card.dataset.id);
      if (!ev) continue;
      const box = card.querySelector("[data-when]");
      const before = box.querySelector(".status")?.className;
      box.innerHTML = whenHTML(ev);
      if (before && before !== box.querySelector(".status")?.className) regroup = true;
    }
    if (regroup) render();
    renderUpdated();
  }

  // ---------- events ----------
  $("#chips").addEventListener("click", (e) => {
    const b = e.target.closest(".chip");
    if (!b) return;
    state.filter = b.dataset.f;
    store.set("filter", state.filter);
    renderChips();
    render();
    window.scrollTo({ top: 0 });
  });

  $("#list").addEventListener("click", (e) => {
    const boss = e.target.closest("[data-boss]");
    if (boss) { if (window.RankTab) window.RankTab.openBoss(JSON.parse(boss.dataset.boss)); return; }
    const jump = e.target.closest("[data-jump]");
    if (jump) {
      const card = document.querySelector(`.card[data-id="${CSS.escape(jump.dataset.jump)}"]`);
      if (card) { card.scrollIntoView({ behavior: "smooth", block: "start" }); if (!card.classList.contains("open")) card.querySelector(".card-main").click(); }
      return;
    }
    const bell = e.target.closest("[data-remind]");
    if (bell) {
      const ev = state.events.find((x) => x.id === bell.dataset.remind);
      if (ev) openReminder(ev);
      return;
    }
    const btn = e.target.closest(".card-main");
    if (!btn) return;
    const card = btn.closest(".card");
    const id = card.dataset.id;
    const ev = state.events.find((x) => x.id === id);
    const open = !state.open.has(id);
    open ? state.open.add(id) : state.open.delete(id);
    card.classList.toggle("open", open);
    btn.setAttribute("aria-expanded", String(open));
    card.querySelector(".details").innerHTML = open && ev ? detailsHTML(ev, !!card.querySelector(".hl .summary")) : "";
  });

  // Broken sprite: show the Pokémon's initials instead
  document.addEventListener("error", (e) => {
    const img = e.target;
    if (!(img instanceof HTMLImageElement) || img.dataset.base) return;
    if (img.classList.contains("thumb")) { img.removeAttribute("src"); img.style.visibility = "hidden"; return; }
    if (img.dataset.fb != null) {
      const s = document.createElement("span");
      s.className = "fallback";
      s.textContent = img.dataset.fb;
      img.replaceWith(s);
    }
  }, true);

  // Settings
  const dlg = $("#settings");
  $("#open-settings").addEventListener("click", () => {
    $("#cat-toggles").innerHTML = CATS.map((c) => `<label class="toggle"><input type="checkbox" data-cat="${c.id}" ${state.hidden.includes(c.id) ? "" : "checked"}> ${esc(c.label)}</label>`).join("");
    for (const r of dlg.querySelectorAll('input[name="size"]')) r.checked = r.value === store.get("size", "normal");
    $("#show-ended").checked = state.showEnded;
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
  });
  dlg.addEventListener("change", (e) => {
    const t = e.target;
    if (t.dataset.cat) {
      state.hidden = CATS.map((c) => c.id).filter((id) => {
        const box = dlg.querySelector(`input[data-cat="${id}"]`);
        return box && !box.checked;
      });
      store.set("hidden", state.hidden);
    } else if (t.name === "size") {
      store.set("size", t.value);
      document.documentElement.classList.toggle("large", t.value === "large");
    } else if (t.id === "show-ended") {
      state.showEnded = t.checked;
      store.set("showEnded", state.showEnded);
    }
    render();
  });
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });

  // ---------- load ----------
  async function load() {
    try {
      const res = await fetch("data/events.json", { cache: "no-cache" });
      if (!res.ok) throw new Error(res.status);
      const data = await res.json();
      state.events = data.events || [];
      state.updated = data.updated;
      try {
        const x = await fetch("data/extras.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null));
        if (x) state.bosses = x.raids || [];
      } catch (_) {}
      renderChips();
      render();
      renderUpdated();
    } catch (err) {
      if (!state.events.length) $("#list").innerHTML = `<p class="empty">Couldn’t load events. Pull down or reopen the app to try again.</p>`;
      $("#updated").textContent = "Offline";
    }
  }

  load();
  setInterval(tick, 30000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) load(); });
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
}
