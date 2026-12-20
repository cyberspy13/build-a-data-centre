// Settings for whoever puts the game on a website.
(function (DC) {
DC.config = {
  // Where the leaderboard server answers. 'api/scores' means: on the same website as the game (Cloudflare, see README.md).
  // If the game runs on GitHub Pages and the server on Cloudflare, write the full address of the server here, for example
  // 'https://build-a-data-centre.yourname.workers.dev/api/scores', and set ALLOWED_ORIGINS in wrangler.jsonc.
  board: 'api/scores',
};
})(globalThis.DC = globalThis.DC || {});
