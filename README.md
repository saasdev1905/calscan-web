# CalScan: calories, nutrition facts and AI meal scanning

Website: https://calscanai.app · iPhone and Android apps: CalScan Calorie Counter

## Layout

```
server/   API that every client reads (Fastify, TypeScript), port 8788
  config/layers.json        which source feeds each data layer, free or pro
  config/foods.json         tier 1: curated whole foods (slug, USDA query, portions, rank)
  config/sectors.json       food groups
  config/restaurants/*.json tier 2: one file per chain, from its official nutrition guide
site/     website (Next.js 15), port 3000
deploy/   server setup (cPanel/Apache or nginx), PM2, update script
docs/     Turkish setup guide
```

Visitors → Cloudflare → Apache/nginx → `site` (3000) and `server` (8788).
The site and the apps never call USDA, Open Food Facts or any other source directly;
only the server does, on a schedule, and everyone reads the same cached data.

## Data tiers and quality rules

| Tier | Source | Rule for a page to exist |
|---|---|---|
| 1 whole foods | USDA FoodData Central (Foundation, SR Legacy) | in `config/foods.json`, quality score ≥ 60 |
| 2 restaurants | chains' own nutrition PDFs → `config/restaurants/` | file present |
| 3 products | Open Food Facts | photo + ≥ 8 nutrients + edited < 2 y + ≥ 50 scans; page made on first visit |
| recipes | TheMealDB (→ Spoonacular) | nutrition shown only when ≥ 70% of ingredients match |

## Develop

```bash
npm install
DATA_MODE=demo npm run dev:server   # example data, no API keys needed
npm run dev:site                    # http://localhost:3000
```

## API (all under /api on the site)

`/v1/health` · `/v1/foods` · `/v1/foods/:slug` · `/v1/compare/:a/:b` · `/v1/sectors` · `/v1/sectors/:id` · `/v1/trending` ·
`/v1/products/:barcode` · `/v1/products?q=` · `/v1/recipes` · `/v1/recipes/:slug` · `/v1/restaurants` · `/v1/search?q=` · `/v1/img/:file`

Pro (phase 4, Stripe): Photo Scan, Meal Planner, Adaptive Coach, Recipe Pro, Weekly Report. Each $5/week or $15/month, plus credits.
