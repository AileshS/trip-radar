# Trip Radar ✈️

Our family's flight-deal tracker and vacation planner. It watches round-trip fares from **Austin (AUS), Houston (HOU) and Dallas (DFW)** to 21 destinations and flags fares that are well below normal. It also shows where to go each month, when each place is cheapest, weather, things to do, and booking links.

**Hosting is free:** a GitHub Action you run by hand updates the data and commits it, and Cloudflare Pages (or Vercel) rebuilds the static site on every commit. There's no server and no database.

```
GitHub Actions (run manually) → scripts/*.ts → data/*.json (committed) → Cloudflare Pages rebuilds the site
```

## Pages

| Page | What it does |
|---|---|
| **Trips** (home) | Pick a school break or long weekend and see the cheapest trips for those dates, one card at a time |
| **Discover** | Three tabs: cheap right now, new places, recommended |
| **Track** | Search any city, pick breaks / long weekends / custom dates, press Track. It's saved to `config/tracked.json` and priced the next time you run the workflow |
| **Destination** | Prices by airport and month, price history, weather, things to do, hotel links, cost calculator |

A fare is a **Deal** when it's ≥20% below that route's typical price for that month, and a **Steal** at ≥35%. "Typical" is the median of our own tracked history. Until a route has 5 days of history, it uses `typicalFare` from `config/destinations.json`.

## One-time setup (about 15 minutes)

### 1. Get the free flight-price token
1. Sign up at **https://www.travelpayouts.com** (free).
2. Go to **Programs**, search for **Aviasales**, and join it.
3. Go to **Profile → API token** and copy the token.

### 2. Put the code on GitHub
1. Create a new **public** repo on GitHub (public repos get unlimited free Actions minutes), e.g. `trip-radar`.
2. From this folder:
   ```powershell
   git init
   git add .
   git commit -m "Trip Radar"
   git branch -M main
   git remote add origin https://github.com/AileshS/trip-radar.git
   git push -u origin main
   ```
3. In the repo, go to **Settings → Secrets and variables → Actions → New repository secret**. Set the name to `TRAVELPAYOUTS_TOKEN` and the value to the token.
4. Go to **Actions → Update travel data → Run workflow** to fetch data. It only runs when you start it, so repeat this (or press **Update prices** at the bottom of the site) whenever you want fresh prices.

### 3. Publish the site (free)
**Cloudflare Pages:** dash.cloudflare.com → Workers & Pages → Create → Pages → Connect to Git → pick the repo.
- Build command: `npm run build`
- Output directory: `dist`
- Environment variable: `NODE_VERSION` = `24`

You'll get a `https://trip-radar.pages.dev` link to share with the family. Every data commit redeploys automatically.

*(Vercel works too: import the repo, and it detects Astro.)*

### 4. Turn on the Track and Update prices buttons (about 5 minutes)
The Track page saves places by committing to `config/tracked.json` in your repo, and **Update prices** starts the workflow, so Vercel needs a GitHub token.

1. GitHub → Settings → Developer settings → **Fine-grained tokens** → Generate new token. Repository access: **only** `trip-radar`. Permissions: **Contents → Read and write** and **Actions → Read and write**. Copy the token.
2. Vercel → your project → Settings → **Environment Variables**, add:
   - `GITHUB_TOKEN` = the token
   - `GITHUB_REPO` = `AileshS/trip-radar`
   - `FAMILY_CODE` = any passcode you share with the family (stops strangers editing the list)
3. Vercel → Deployments → **Redeploy** the latest one.

After someone presses Track, press **Update prices** at the bottom of the site to fetch its prices (about 10 minutes).

## Customizing

- **Destinations:** `config/destinations.json`. Add a city with its airport/city code, coordinates, a `typicalFare` guess and `hotelPerNight`, then run *Update travel data* with "refresh destination info" checked.
- **Home airports, family size, deal thresholds, school breaks:** `config/family.json`
- **Tracked places:** use the Track page, or edit `config/tracked.json` on github.com

## Running locally

```powershell
npm install
npm run mock      # sample prices (no token needed)
npm run fetch:info  # real photos, sights, weather, holidays (keyless)
npm run dev       # http://localhost:4321
```

With a token: `$env:TRAVELPAYOUTS_TOKEN="..."; npm run fetch`

## Data sources

| What | Source | Key? |
|---|---|---|
| Flight prices | Travelpayouts / Aviasales Data API (`prices_for_dates`) | Free token |
| Photos & summaries | Wikipedia REST API | No |
| Things to do | Wikidata (ranked by how many Wikipedias cover them) | No |
| Weather by month | Open-Meteo historical archive | No |
| Live weather | Open-Meteo forecast | No |
| Holidays | Nager.Date | No |
| Hotels / tours | Deep links to Booking, Airbnb, Google Hotels, GetYourGuide, Viator | No |

Notes:
- Aviasales prices are **cached** fares that travelers found recently. They're great for spotting trends but can be a day or two old, so always confirm on Google Flights (each ticket has a link).
- Nothing runs on a schedule. Prices are only as fresh as the last manual run.
