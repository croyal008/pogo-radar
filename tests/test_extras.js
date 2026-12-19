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
console.log("ok extras");
