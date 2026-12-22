# Site mirror

The **Website visuals v2 → Municipality detail (site copy)** view renders the
Klimatkollen municipality page with the site's own code, so a change tried here
looks exactly as it would on klimatkollen.se.

- `vendor/` — files copied from [Klimatbyran/frontend](https://github.com/Klimatbyran/frontend)
  by `scripts/sync-site-mirror.mjs`. Re-running the script overwrites them, so
  don't commit hand edits here. `SYNCED_FROM.json` records the commit.
- `shims/` — small stand-ins for things only the real site has: page SEO, the
  `/:lang/municipalities/:id` URL, the language switch, and the `/api` proxy
  (pointed at Validate's Unearth proxy instead).
- `tailwind.config.js` + `site-mirror.css` — the site's Tailwind theme, scoped
  to `.site-mirror` so its colour names never touch Validate's own UI.
- `SiteMunicipalityMirror.tsx` — wraps the site page with the providers the
  site's `main.tsx` sets up.

## Pulling in site changes

```sh
# frontend checked out next to validate-frontend (any branch, e.g. an open PR)
node scripts/sync-site-mirror.mjs ../frontend
```

The script prints an `npm install …` line if the site starts using a package
Validate doesn't have yet. Copied `.ts`/`.tsx` files carry `// @ts-nocheck`:
the site's own CI type-checks them.

## Trying a design change

Edit the copied component under `vendor/` locally to try something out, then
make the change in Klimatbyran/frontend once it looks right and re-sync.
