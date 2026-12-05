# Home Video Store Map — Project Status

## Overview

Interactive world map of video rental store locations (Blockbuster, Hollywood Video, Movie Gallery, Family Video, and 100+ independent stores). Built for a Fandom wiki. Users can search, filter by chain, click pins for details, and add/edit stores with image uploads.

## Tech Stack

- **Framework**: Next.js 16 (App Router) + TypeScript
- **Database**: Prisma ORM with SQLite (local dev) / Turso libSQL (production)
- **Map**: Leaflet + react-leaflet + react-leaflet-markercluster
- **UI**: Tailwind CSS 4 + shadcn/ui (New York style)
- **Runtime**: Bun (not npm)
- **Bundler**: Webpack (NOT Turbopack — Turbopack crashes with Prisma on Windows)
- **Image storage**: Local filesystem (dev) / Vercel Blob (production)
- **Geocoding**: Mapbox Geocoding API (free tier, 50k req/month)

## Current State (as of last session)

### Working
- ✅ 12,327 stores loaded from 3 sources (Excel, PDF bankruptcy filing, Fandom wiki export)
- ✅ 300 distinct chains (independent stores split into real names)
- ✅ Map with marker clustering, colored per chain
- ✅ Search with pin highlighting
- ✅ Chain filter sidebar (scrollable, with region/state filter)
- ✅ Click popup with all store details (active toggle, dates, specialty, notes, images, address)
- ✅ Hover tooltip (store name, image, active status)
- ✅ Add/Edit dialog with image upload
- ✅ Embed mode (`?embed=true` URL param) for Fandom wiki iframe
- ✅ URL params: `?chain=`, `?active=`, `?q=`, `?focus=`
- ✅ Dynamic chain colors (hash-based for 300+ chain names)
- ✅ Tags field on stores (e.g., `["independent"]`) — 314 stores tagged
- ✅ Mapbox geocoding completed: 2,629 stores geocoded via Mapbox (geoSource="mapbox")
- ✅ 0 stores at US centroid (was ~1,660 — all fixed via Mapbox + state centroids)
- ✅ 41 stores manually corrected by user (geoSource="user")
- ✅ Only 1 store still labeled "Independent" (split nearly complete)
- ✅ Dev server: `bun run dev` (uses webpack by default — see package.json)

### Known Issues / TODO
1. **"All independent" filter checkbox** in sidebar doesn't work (broken logic in `ChainList` component)
2. **No delete UI** — stores can only be deleted via API (`DELETE /api/stores/[id]`) or DB script
3. **No export button** — must run `bun scripts/export-db.ts` from command line
4. **~9 stores have no coordinates** (no city/state/country data at all)
5. **Some addresses may still be imprecise** — Mapbox geocoding improved ~2,600 stores but street-level precision varies

### Not Yet Done
- Deploy to Vercel + Turso (user has GitHub repo set up, Turso account created)
- Embed on Fandom wiki
- The 3 TODO items above (to be fixed after deployment)

## Key Files

### Source code
- `src/app/page.tsx` — main map page (sidebar + map + dialog)
- `src/app/layout.tsx` — root layout, page title ("Home Video Store Map")
- `src/app/globals.css` — Leaflet CSS + custom pin/cluster styles
- `src/lib/db.ts` — Prisma client with libSQL adapter (resolves relative paths on Windows)
- `src/lib/types/store.ts` — TypeScript types, chain colors, `getChainColor()` function
- `src/lib/api.ts` — client-side API helpers
- `src/lib/storage.ts` — image storage (Vercel Blob in prod, local FS in dev)
- `src/components/store-map.tsx` — Leaflet map with markers, popups, clusters
- `src/components/store-popup.tsx` — click popup content (active toggle, image gallery, etc.)
- `src/components/store-sidebar.tsx` — sidebar with search, filters, chain list, region filter
- `src/components/store-form-dialog.tsx` — add/edit dialog with image upload
- `src/components/embed-overlay.tsx` — compact UI for Fandom iframe embedding
- `src/components/map-legend.tsx` — chain color legend
- `src/components/ui/dialog.tsx` — shadcn dialog (z-index set to `z-[2000]` to fix Leaflet popup conflict)

### API routes
- `src/app/api/stores/route.ts` — GET (list) + POST (create)
- `src/app/api/stores/[id]/route.ts` — GET + PATCH + DELETE
- `src/app/api/stores/[id]/images/route.ts` — POST (upload image)
- `src/app/api/stores/[id]/images/[idx]/route.ts` — DELETE (remove image)
- `src/app/api/stats/route.ts` — GET chain counts + bbox

### Database
- `prisma/schema.prisma` — Store model with all fields including `tags` and `images` (stored as JSON strings)
- `prisma/schema.sql` — SQL version for Turso setup (run via `turso db shell`)

### Scripts (run with `bun scripts/<name>`)
- `reseed.ts` — upsert all stores from `download/stores.json` into DB (does NOT delete)
- `clean-reseed.ts` — delete stale stores + upsert all from `download/stores.json` (USE THIS when removing stores)
- `export-db.ts` — dump current DB to `download/stores.json` + `download/stores.geojson` (BACKUP)
- `geocode-mapbox.ts` — re-geocode country/state centroid stores via Mapbox API (requires `MAPBOX_ACCESS_TOKEN` in `.env`)
- `split-independent-db.ts` — split "Independent" chain stores into real names directly in DB
- `extract_pdf.py` — parse Blockbuster bankruptcy PDF (Python)
- `extract_txt.py` — parse Fandom wiki markup export (Python)
- `merge_and_reseed.py` — merge all sources + geocode + write stores.json (Python)
- `split_independent.py` — split Independent stores in stores.json file (Python, use split-independent-db.ts instead for DB-level split)

### Data files
- `download/stores.json` — master data file (12,327 stores, all fields including tags)
- `download/stores.geojson` — GeoJSON version for wiki import
- `download/map-stats.json` — summary stats
- `upload/` — original source files (Excel, PDF, txt wiki export)

## Environment Variables (.env)

```
# Local dev (SQLite)
DATABASE_URL=file:./db/custom.db

# Production (Turso) — uncomment for deploy
# DATABASE_URL=libsql://your-db.turso.io
# DATABASE_AUTH_TOKEN=eyJ...

# Mapbox (for geocoding)
MAPBOX_ACCESS_TOKEN=pk.your-token

# Vercel Blob (for image uploads in production)
# BLOB_READ_WRITE_TOKEN=vercel_blob_...
```

## Important Commands

```powershell
# Start dev server (webpack, not Turbopack)
bun run dev

# Push schema changes to DB
bun run db:push

# Regenerate Prisma client (after schema change)
bun run db:generate

# Load data from stores.json into DB (deletes stale + upserts)
bun scripts/clean-reseed.ts

# Export DB to stores.json (BACKUP — run after making edits)
bun scripts/export-db.ts

# Geocode stores stuck at country/state centroids (needs Mapbox token)
bun scripts/geocode-mapbox.ts --limit=500

# Split Independent stores into real names (in DB, preserves coordinates)
bun scripts/split-independent-db.ts

# Clear build cache (if weird errors)
Remove-Item -Recurse -Force .next
```

## Data Pipeline

1. Source files in `upload/` (Excel, PDF, txt)
2. Python scripts extract + merge → `download/stores.json`
3. `clean-reseed.ts` loads stores.json into DB
4. App reads from DB at runtime via `/api/stores`
5. User edits (add/edit/delete) go to DB via API
6. `export-db.ts` dumps DB back to stores.json (for backup or sharing)

## Deployment Steps

1. Push code to GitHub
2. Create Turso database: `turso db create home-video-store-map`
3. Create schema: `turso db shell home-video-store-map < prisma/schema.sql`
4. In Vercel: import GitHub repo, add env vars (DATABASE_URL, DATABASE_AUTH_TOKEN, MAPBOX_ACCESS_TOKEN, BLOB_READ_WRITE_TOKEN)
5. Seed Turso: temporarily set Turso URL in `.env`, run `bun scripts/clean-reseed.ts`
6. Deploy
7. Embed on Fandom wiki: `<iframe src="https://your-app.vercel.app/?embed=true" width="100%" height="600">`

## Lessons Learned (from previous sessions)

1. **Don't use Turbopack** — crashes with Prisma on Windows. Always use `--webpack` flag (now default in package.json)
2. **Don't use `tee` in npm scripts** — Windows doesn't have it (removed from package.json)
3. **libSQL adapter needs absolute paths on Windows** — db.ts resolves relative→absolute
4. **Prisma CLI `db:push` only accepts `file:` URLs** — not `libsql://`. Use `schema.sql` + Turso shell for production schema
5. **Don't use Nominatim for geocoding** — gave bad results, overwrote correct coordinates. Use Mapbox instead
6. **City-name geocoding is unreliable** — "Springfield", "Portland", "Aurora" etc. exist in many states. Always use full address for geocoding
7. **PDF parser regex must require no leading whitespace** — address lines start with whitespace + street number, store# lines start at column 0
8. **Dialog z-index must be `z-[2000]`** — Leaflet popups are at z-700, Radix Dialog defaults to z-50
9. **Pin CSS needs `display: block`** — `<span>` is inline by default, width/height ignored
10. **`bun pm trust --all` needed after install** — bun blocks postinstall scripts by default

## User Preferences

- Prefers being asked questions before assuming (don't guess — ask)
- Running on Windows (PowerShell)
- Project folder: `C:\Users\root\Pictures\Wikishit\map\Video-Store-Map\`
- Has GitHub repo, Turso account, Mapbox account
- User has manually corrected ~83 coordinate errors and ~526 opening dates
- User is in pain (medical) — be patient and concise
- User splits "Independent" stores into their actual store names (each indie store = its own chain)
- User wants independent stores to still have an "independent" tag for filtering
