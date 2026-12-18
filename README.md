# Our kitchen

Devin and his wife's kitchen app: inventory, grocery list, meal plan and recipes, synced between phones.

## How it works

- `public/index.html` is the whole app. It's the same page as the Claude version.
- `src/worker.js` is a Cloudflare Worker. It serves the page and keeps the data in one Durable Object with SQLite storage. Phones keep a copy, send changes, and get a WebSocket ping when the other phone changes something.
- `src/seed.json` is the starting data. It's loaded once, the first time the site runs. Later deploys never overwrite it, so code updates are safe.
- Claude features use your own Anthropic API key, stored as the Worker secret `claude_api` (or `ANTHROPIC_API_KEY`) (Worker → Settings → Variables and Secrets). Recipes and ideas use Sonnet 5.5; the store helper and macro estimates use Haiku 5.5. `AI_DAILY_LIMIT` in `wrangler.jsonc` caps requests per day (150). Without a key, the buttons hand the question to the Claude app instead.
- There's no sign-in: anyone with the link can view and edit. To lock it to your two emails later, turn on Cloudflare Access for the workers.dev address (Worker → Settings → Domains & Routes).

## Deploying

The repo is connected to Cloudflare Workers Builds, so every push to `main` deploys automatically.

First-time setup in the Cloudflare dashboard:

1. **Workers & Pages → Create → Import a repository.**
2. Pick `devinckennedy/our-kitchen` and keep the defaults (no build command; deploy command `npx wrangler deploy`).
3. Deploy. The address is `https://our-kitchen.<your-subdomain>.workers.dev`.

## Backups

`/api/export` downloads every record as JSON. There's also a link at the bottom of the Kitchen tab.

## Local development

```
npm install
npx wrangler dev
```
