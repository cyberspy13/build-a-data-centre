# Build a data centre

A construction game about real data centres. Double-click `index.html`: no installation and no internet needed. The game saves itself in the browser.

On the internet it can also have a shared leaderboard: see "Put it on the internet".

## How it goes

Client, country, region, land, then roads, power, water and fibre, then design, construction, the blackout test and the report.

## Change the game

| What | File |
|---|---|
| Countries, regions, prices, climate | `js/data/countries.js` |
| Clients and budgets | `js/data/clients.js` |
| Design choices | `js/data/options.js` |
| Events on site | `js/data/events.js` |
| Questions of the inspector | `js/data/quiz.js` |
| Where the numbers come from | `js/data/sources.js` |

The rules are in `js/engine`, the drawings in `js/render`, the screens in `js/ui`. A new region also needs a shape: see `tools/build-maps.mjs`.

## Leaderboard

At the end of a project, the report has the button "Add to the leaderboard". Every player appears once, with the best score. The list is also on the start screen and in the menu.

- On the website (Cloudflare, see below), all players share one list.
- Opened as a file, or on a website without the server (for example GitHub Pages alone), the list stays on that device. The game says so.

| What | File |
|---|---|
| The leaderboard screens | `js/ui/leaders.js` |
| Where the game finds the server | `js/config.js` |
| The server and its database tables | `worker/index.mjs` |
| Cloudflare settings | `wrangler.jsonc` |
| The only files that Cloudflare publishes | `.assetsignore` |

The server keeps the name, the best score (with the client, the region, the kind of land and the week), the number of games and the times. It keeps a fingerprint (SHA-256) of a random code that the player's browser makes. No e-mail, no IP address.

## Put it on the internet

Cloudflare runs the game and the leaderboard together, on the free plan. It publishes only `index.html` and the folders `css`, `fonts` and `js`. Everything else in this folder stays private.

**With a terminal**, in this folder (needs Node.js):

    npx wrangler login
    npx wrangler deploy

The first deploy also creates the database `dc-leaderboard`, and the server makes its own tables. Wrangler shows the address of the game, for example `https://build-a-data-centre.<your-name>.workers.dev`.

**From GitHub**: put this folder in a GitHub repository (it can be private). In the Cloudflare dashboard, open Workers & Pages, choose Create, and import the repository. Then every push publishes the game again.

If a deploy says that the database is missing, create it once with `npx wrangler d1 create dc-leaderboard` (or in the dashboard: Storage & databases, D1, Create, name `dc-leaderboard`), then deploy again.

**Only GitHub Pages?** It shows the game, but it cannot run the server, so every device keeps its own list. To share one list, put the server on Cloudflare as above, write its address in `js/config.js` (for example `https://build-a-data-centre.<your-name>.workers.dev/api/scores`), and write your GitHub Pages address in `ALLOWED_ORIGINS` in `wrangler.jsonc`. Remember that GitHub Pages publishes every file in the repository.

## Look after the leaderboard

The best 20 players:

    npx wrangler d1 execute dc-leaderboard --remote --command "SELECT name, best, games FROM players ORDER BY best DESC LIMIT 20"

Remove a player (write the name in small letters):

    npx wrangler d1 execute dc-leaderboard --remote --command "DELETE FROM players WHERE name_key = 'bad name'; UPDATE stats SET players = (SELECT COUNT(*) FROM players)"

Try the server on your computer: `npx wrangler dev`, then open http://localhost:8787.

The score is counted in the player's browser, so a person who knows how can send a false score. The server checks everything else: a name of 2 to 20 characters that nobody else uses, a grade that matches the points, each game only once, 15 seconds between two games of one player, and at most 5,000 games a day in total, so that a flood cannot use up the free plan.

## Tests

`node --test tests/*.test.js` (needs Node 22 or newer). The tests play many complete games with robots, and test the leaderboard server with a pretend database.

## Honest limits

Published numbers, simplified rules and estimates are marked in the game under "Where the numbers come from". Many regional values and most effects of design choices are estimates. It is a game, not a planning tool.
