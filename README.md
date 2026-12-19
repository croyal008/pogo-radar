# PoGo Radar

An iPhone web app for Pokémon GO. It starts with **Events**: every current and upcoming event from
[Leek Duck](https://leekduck.com/events/), boiled down to what matters.

Each event card shows, in the same layout every time:

- **When:** a Live / Starts-in countdown, the exact start and end in your time, and how long it runs.
- **Bonuses:** Stardust, XP, Candy, hatch distance and so on, most important first.
- **Pokémon:** the featured Pokémon (or the raid bosses, eggs or research encounters), with a gold
  sparkle on the ones that can be Shiny.
- **Shiny:** debuts, which Pokémon can be Shiny, and typical odds for Community Day and raids.

Tap a card for the full breakdown (bonus tiers, raids by tier, eggs, research) and a link to the
Leek Duck article.

## Rankings

The **Rankings** tab ranks every Pokémon for raids and Max Battles.

- **Raids:** best attackers overall or by type, with Shadow, Mega, Legendary, Elite TM moves and
  Unreleased filters. Ranked with the community raid DPS formula (the same approach as DialgaDex):
  level 40, perfect IVs, against a typical raid boss.
- **Max Battles:** Dynamax and Gigantamax attackers (damage of a level-3 Max Move), tanks
  (Defense × HP) and healers (HP).
- Tap any Pokémon for its stats, max CP, best movesets, raid and Max Battle ranks, weaknesses and moves.

Game data comes from Niantic's Game Master as extracted by PokeMiners (via
`mgrann03/pokemon-resources`) and is refreshed with the events. Which Pokémon can Dynamax or
Gigantamax is kept in `scripts/dynamax.json`; new Dynamax Pokémon from Leek Duck Max Battle events
are added automatically.

## How it works

- `scripts/build_events.js` reads the Leek Duck events list and each event's page, and writes
  `docs/data/events.json`. If a page can't be read, the last good copy of that event is kept.
- GitHub runs it every 3 hours (`.github/workflows/events.yml`), for free.
- GitHub Pages serves the app from `docs/`.
- Shiny odds are community estimates (about 1 in 25 on Community Day, 1 in 20 for legendary raids,
  1 in 10 on Raid Days with boosted odds), not official numbers.

## One-time setup

1. **Turn on the website.** Settings → Pages → Deploy from a branch → **main**, folder **/docs** → Save.
2. **Let the job save its work.** Settings → Actions → General → Workflow permissions →
   **Read and write permissions** → Save.
3. **Run it once now:** Actions → Update events → Run workflow.

## Put it on your iPhone

Open `https://croyal008.github.io/pogo-radar/` in **Safari**, tap **Share → Add to Home Screen → Add**.

## Changing things later

- **Which kinds of events show under “All”:** tap the gear in the app. GO Battle League and the
  Season overview are off by default.
- **How often it updates:** the `cron` line in `.github/workflows/events.yml` (times are UTC).

Event information and Pokémon images come from Leek Duck. This is a personal, unofficial app.
