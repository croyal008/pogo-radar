// Battle League IV maths: CP, best level under a league cap, stat product and its rank
// among all 4,096 IV combinations. Works in the browser (window.PvP) and in Node.
"use strict";
(function (root) {
  const LEAGUES = {
    great: { name: "Great League", cap: 1500 },
    ultra: { name: "Ultra League", cap: 2500 },
    master: { name: "Master League", cap: Infinity },
  };

  // cpm[i] is the CP multiplier at level 1 + i/2
  const level = (i) => 1 + i / 2;

  function cp(s, iv, m) {
    return Math.max(10, Math.floor(((s[0] + iv[0]) * Math.sqrt(s[1] + iv[1]) * Math.sqrt(s[2] + iv[2]) * m * m) / 10));
  }

  // Highest level (index into cpm, up to maxIdx) whose CP fits under the cap; -1 if even level 1 is over.
  function bestIdx(s, iv, cap, cpm, maxIdx) {
    if (cap === Infinity) return maxIdx;
    let lo = 0, hi = maxIdx, ans = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (cp(s, iv, cpm[mid]) <= cap) { ans = mid; lo = mid + 1; } else hi = mid - 1;
    }
    return ans;
  }

  function evaluate(s, iv, cap, cpm, maxIdx) {
    const i = bestIdx(s, iv, cap, cpm, maxIdx);
    if (i < 0) return null;
    const m = cpm[i];
    const atk = (s[0] + iv[0]) * m, def = (s[1] + iv[1]) * m, hp = Math.max(10, Math.floor((s[2] + iv[2]) * m));
    return { iv, idx: i, level: level(i), cp: cp(s, iv, m), atk, def, hp, sp: atk * def * hp };
  }

  const cache = new Map();
  // Every IV combination (at or above the floor) ranked by stat product, best first.
  function table(key, s, cap, cpm, maxIdx, floor = 0) {
    const k = `${key}|${cap}|${maxIdx}|${floor}`;
    if (cache.has(k)) return cache.get(k);
    const all = [];
    for (let a = floor; a <= 15; a++)
      for (let d = floor; d <= 15; d++)
        for (let h = floor; h <= 15; h++) {
          const e = evaluate(s, [a, d, h], cap, cpm, maxIdx);
          if (e) all.push(e);
        }
    all.sort((x, y) => y.sp - x.sp || y.atk - x.atk);
    if (cache.size > 60) cache.clear();
    cache.set(k, all);
    return all;
  }

  // The full breakdown for one Pokémon, one league and the IVs the player typed in.
  function check(key, s, iv, league, cpm, opts = {}) {
    const cap = LEAGUES[league].cap;
    const maxIdx = Math.min(cpm.length - 1, (opts.buddy ? 51 : 50) * 2 - 2);
    const floor = opts.floor || 0;
    const me = evaluate(s, iv, cap, cpm, maxIdx);
    if (!me) return { league, tooHigh: true };
    const all = table(key, s, cap, cpm, maxIdx, floor);
    const top = all[0];
    let rank = 1;
    for (const e of all) { if (e.sp > me.sp + 1e-9) rank++; else break; }
    const belowFloor = iv.some((v) => v < floor);
    return {
      league, me, top, rank: belowFloor ? null : rank, total: all.length,
      pct: (me.sp / top.sp) * 100,
      // A perfect 15/15/15 at max level still fits under the cap: the league is effectively uncapped
      underCap: cap !== Infinity && cp(s, [15, 15, 15], cpm[maxIdx]) <= cap,
    };
  }

  const api = { LEAGUES, cp, level, evaluate, check, table };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PvP = api;
})(typeof window !== "undefined" ? window : globalThis);
