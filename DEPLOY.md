# Deploy checklist — Blockbuster Worldwide Map

This file is a step-by-step recipe for getting the app live on the web,
hosted on Vercel, with Turso as the database and Vercel Blob for image
uploads. Total time: ~20 minutes once you have accounts.

## Prerequisites

- A GitHub account (https://github.com) — free
- A Vercel account (https://vercel.com) — free, sign up with GitHub
- A Turso account (https://turso.tech) — free
- git installed locally (or GitHub Desktop)

## 1. Push the code to GitHub

```
# In the project root (after extracting the zip):
git init
git add .
git commit -m "Blockbuster worldwide map"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/blockbuster-map.git
git push -u origin main
```

Or with GitHub Desktop: drag the folder into the app → name the repo →
"Publish repository".

## 2. Set up Turso (production database)

Turso hosts a serverless SQLite database that the app uses in production.

1. Sign up at https://turso.tech (free — 500 databases, 9 GB total)
2. Install the Turso CLI: `curl -sSfL https://get.tur.so/install.sh | bash`
3. Authenticate: `turso auth login`
4. Create a database:
   ```
   turso db create blockbuster
   ```
5. Get the connection URL:
   ```
   turso db show blockbuster --url
   ```
   → Copy this (looks like `libsql://blockbuster-<you>.turso.io`)
6. Create an auth token:
   ```
   turso db tokens create blockbuster
   ```
   → Copy this too (long JWT)

## 3. Seed Turso with the store data

The merged dataset (12,460 stores) needs to be loaded into Turso once.

Easiest: use the included seed script. Set the env vars locally in `.env`
(see `.env.example`), then run:
```
bun install
bun run db:push        # creates the Store table in Turso
bun scripts/reseed.ts  # upserts all 12,460 stores
```

If you don't have bun installed, install it first:
```
curl -fsSL https://bun.sh/install | bash
```

## 4. Set up Vercel Blob (image storage)

Public/uploads/ is read-only on Vercel — uploaded images need a real
storage backend.

1. In the Vercel dashboard (after step 5 below): go to your project →
   "Storage" tab → "Create" → "Blob Store"
2. Name it `blockbuster-images`
3. Copy the resulting `BLOB_READ_WRITE_TOKEN`

## 5. Deploy to Vercel

1. Go to https://vercel.com/new
2. Import your `blockbuster-map` GitHub repo
3. Vercel auto-detects Next.js — leave the build settings alone
4. Under "Environment Variables", add these three:
   ```
   DATABASE_URL = libsql://blockbuster-<you>.turso.io
   DATABASE_AUTH_TOKEN = eyJ...your-token...
   BLOB_READ_WRITE_TOKEN = vercel_blob_rw_...your-token...
   ```
5. Click "Deploy" — ~2 minutes for the first build
6. You'll get a URL like `https://blockbuster-map.vercel.app`

## 6. Embed on Fandom wiki

On your Fandom wiki page, switch to source editor and paste:

```html
<iframe src="https://blockbuster-map.vercel.app/?embed=true"
        width="100%"
        height="600"
        style="border:0;"
        loading="lazy"
        allowfullscreen></iframe>
```

## Optional: deep-link variants

Single chain only (e.g., for a chain-specific wiki page):
```
https://blockbuster-map.vercel.app/?embed=true&chain=Blockbuster
https://blockbuster-map.vercel.app/?embed=true&chain=Mammoth+Video
```

Focus a specific store by id:
```
https://blockbuster-map.vercel.app/?embed=true&focus=bb-00001
```

Pre-filtered search:
```
https://blockbuster-map.vercel.app/?embed=true&chain=Blockbuster&q=Bend
```

## Verifying it works

After deploy, visit your Vercel URL (without `?embed=true`). You should see:
- The full map with 12,460 stores clustered across the world
- Sidebar with all 13 chains and their counts
- Search works (try "Bend", "Cullman", "Jumbo Video")
- Click a pin → popup with full store details
- "Add" button creates a new store that persists in Turso
- Edit dialog → image upload goes to Vercel Blob

If anything breaks, check Vercel dashboard → your project → "Logs" tab
for runtime errors.

## Maintenance

- **Add a store**: use the Add button in the UI (writes to Turso)
- **Bulk re-import**: drop a new file in `upload/`, ask Z.ai to re-run
  the extraction + merge scripts, push the updated `download/stores.json`
  to GitHub, then run `bun scripts/reseed.ts` against Turso
- **Update code**: edit locally, `git push`, Vercel auto-redeploys
