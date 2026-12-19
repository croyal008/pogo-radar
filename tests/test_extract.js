// Quick check that the page reader and card builder work in Node: node tests/test_extract.js
const fs = require("fs"), path = require("path"), assert = require("assert");
const { parseHTML } = require("linkedom");
const { extractEvent } = require("../scripts/extract.js");
const { buildCard } = require("../scripts/highlights.js");
const { document } = parseHTML(fs.readFileSync(path.join(__dirname, "fixture.html"), "utf8"));
const x = extractEvent(document);
const c = buildCard({ id: "winter", type: "event", name: "Winter Holiday 2026", link: "", image: "" }, x);
assert.equal(c.start, "2026-12-22T10:00:00");
assert.equal(c.end, "2026-12-28T20:00:00");
assert.equal(c.ticket, false, "a ticket box in Sales is not an event ticket");
assert.deepEqual(c.bonuses.map((b) => b.kind), ["stardust"]);
assert.equal(c.bonuses[0].group, "Tier 1 – Starting at Rank 1");
assert.deepEqual(c.featured.map((p) => [p.name, p.shiny]), [["Vanillite", true], ["Winter Attire Tangela", true]]);
assert.equal(c.raids[0].tier, "One-Star Raids");
assert.equal(c.research.tasks, 1);
assert.deepEqual(c.research.encounters.map((p) => p.name), ["Treecko"]);
assert.ok(c.shiny.debut);
assert.deepEqual(c.shiny.names, ["Rolycoly"]);
console.log("ok", JSON.stringify(c).length, "bytes");

// GO Pass: featured rewards (free and Deluxe) and milestone bonuses under Features
{
  const { document } = parseHTML(fs.readFileSync(path.join(__dirname, "fixture_pass.html"), "utf8"));
  const c = buildCard({ id: "pass", type: "go-pass", name: "GO Pass: January", link: "", image: "" }, extractEvent(document));
  assert.deepEqual(c.passRewards.map((r) => [r.text, r.deluxe, r.kind]), [
    ["Encounter with Reshiram", false, "encounter"],
    ["Rare Candy XL", false, "candy"],
    ["Premium Battle Pass", false, "pass"],
    ["Lucky Egg", false, "luckyegg"],
    ["Lucky Trinket", true, "trinket"],
  ]);
  assert.deepEqual(c.bonuses.map((b) => b.group), ["Tier 2 – Rank 25", "Tier 2 – Rank 25 (Deluxe)"]);
  console.log("ok pass");
}
