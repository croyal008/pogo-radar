"use strict";
const assert = require("assert");
const { parseHTML } = require("linkedom");
const X = require("../scripts/extract_extras.js");
const html = `<div class="raid-bosses" data-raid-type="regular"><div class="tier"><h2 class="header" data-tier="5"><span class="tier-label">5-Star Raids</span></h2><div class="grid">
<div class="card"><div class="boss-img"><img src="https://x/pm250.icon.png"><svg class="shiny-icon"></svg></div><div class="identity"><p class="name">Ho-Oh</p><div class="boss-type"><span class="type"><span class="type-label">Fire</span></span><span class="type"><span class="type-label">Flying</span></span></div></div></div></div></div></div>
<div class="rocket-lineups"><div class="rocket-profile"><div class="employee-info"><span class="name-title-wrapper"><div class="name">Fire-type Female Grunt</div><div class="title">Team GO Rocket Grunt</div></span><span class="quote"><span class="quote-text">Do you know how hot Pokémon fire breath can get?</span></span></div>
<div class="lineup-info"><div class="slot encounter"><span class="number">1</span><span class="shadow-pokemon" data-pokemon="Litwick" data-type1="ghost" data-type2="Fire"><svg class="shiny-icon"></svg></span></div>
<div class="slot "><span class="shadow-pokemon" data-pokemon="Magmar" data-type1="fire" data-type2="None"></span></div></div></div></div>`;
const { document } = parseHTML(`<html><body>${html}</body></html>`);
const r = X.raidBosses(document);
assert.deepStrictEqual(r[0].bosses[0], { name: "Ho-Oh", types: ["Fire", "Flying"], shiny: true, img: "https://x/pm250.icon.png" });
assert.strictEqual(r[0].tier, "5");
const ro = X.rocket(document);
assert.strictEqual(ro[0].type, "Fire"); assert.strictEqual(ro[0].role, "grunt");
assert.deepStrictEqual(ro[0].slots[0], { encounter: true, pokemon: [{ name: "Litwick", types: ["Ghost", "Fire"], shiny: true }] });
assert.deepStrictEqual(ro[0].slots[1].pokemon[0].types, ["Fire"]);
{
  const { document: d } = parseHTML(`<html><body><div class="page-content"><p>Incomplete lists are marked below.</p>
<h2 id="1-km-eggs">1 km Eggs</h2><ul class="egg-grid"><li class="pokemon-card pokemon-card-1km"><div class="icon"><img src="https://x/pm1.icon.png" alt="Bulbasaur"><svg class="shiny-icon"></svg></div><span class="name">Bulbasaur</span><div class="cp-range"><span class="label">CP </span>637 </div><div class="rarity"><svg class="mini-egg"></svg><svg class="mini-egg"></svg></div></li></ul><hr>
<h2>5 km Eggs (Adventure Sync Rewards)</h2><ul class="egg-grid"><li class="pokemon-card"><div class="icon"><img src="https://x/pm2.icon.png" alt="Ivysaur"></div><span class="name">Ivysaur</span><div class="cp-range"><span class="label">CP </span>800 - 900</div><div class="rarity"><svg class="mini-egg"></svg></div></li></ul>
<h2>Leek Duck</h2>
<div class="task-category event-field-research" data-event-end="2026-12-21T20:00:00-0800"><h2> Choose Your Path Tasks </h2><ul class="task-list">
<li class="task-item"><span class="task-text"><span>Make 5 Nice Throws</span></span><ul class="reward-list"><li class="reward" data-reward-type="item"><span class="reward-bubble"><img class="reward-image" src="https://x/Rare Candy.png"><div class="quantity">×1</div></span><span class="reward-label">Rare Candy <span>×1</span></span></li></ul></li></ul></div>
<div class="task-category"><h2>Catching Tasks</h2><ul class="task-list"><li class="task-item"><span class="task-text"><span>Catch 7 Pokémon</span></span><ul class="reward-list"><li class="reward" data-reward-type="encounter"><span class="reward-bubble"><img class="reward-image" src="https://x/pm129.icon.png"><span class="shiny-badge"><svg class="shiny-icon"></svg></span></span><span class="reward-label"><span>Magikarp</span></span><span class="cp-values"><span class="max-cp"><div>Max CP</div> 117 </span><span class="min-cp"><div>Min CP</div> 99 </span></span></li>
<li class="reward" data-reward-type="resource"><span class="reward-bubble"><img class="reward-image" src="https://x/stardust.png"><div class="quantity">×1000</div></span><span class="reward-label">Stardust <span>×1000</span></span></li></ul></li></ul></div>
</div></body></html>`);
  const e = X.eggs(d);
  assert.strictEqual(e.length, 2);
  assert.deepStrictEqual(e[0], { km: 1, label: "1 km", note: "", incomplete: false, mons: [{ name: "Bulbasaur", shiny: true, cp: "637", rarity: 2, img: "https://x/pm1.icon.png" }] });
  assert.strictEqual(e[1].note, "Adventure Sync Rewards"); assert.strictEqual(e[1].mons[0].cp, "800 - 900");
  const r = X.research(d);
  assert.strictEqual(r.length, 2);
  assert.strictEqual(r[0].title, "Choose Your Path"); assert.strictEqual(r[0].event, true);
  assert.deepStrictEqual(r[0].tasks[0].rewards[0], { type: "item", name: "Rare Candy", qty: 1, shiny: false, maxcp: 0, img: "https://x/Rare Candy.png" });
  assert.deepStrictEqual(r[1].tasks[0].rewards[0], { type: "encounter", name: "Magikarp", qty: 0, shiny: true, maxcp: 117, img: "https://x/pm129.icon.png" });
  assert.deepStrictEqual(r[1].tasks[0].rewards[1].name, "Stardust"); assert.strictEqual(r[1].tasks[0].rewards[1].qty, 1000);
}
console.log("ok extras");
