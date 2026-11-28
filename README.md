# Kharcha

Log spending in a few seconds and see what is left for today. An installable web app
(phone and laptop) that works offline. Entries live on the device in IndexedDB.

Live at https://kharcha.swarnimstha.com.np

## Run it

```sh
npm install
npm run dev       # http://localhost:5180
npm test          # unit tests, colour-contrast and accessibility (axe-core) checks
npm run build     # type-check + production build with service worker
npm run preview   # http://localhost:4180, the built app
```

`npm run icons` regenerates the PNG icons from `public/favicon.svg`.

## What is where

- `src/lib/parse.ts`: the quick-add box (`eggs 170, jar 60`; the last number is the amount).
- `src/lib/categories.ts`: categories and the keyword rules that file new items.
- `src/lib/budget.ts`: "left for today": what is left this month divided by the days left.
- `src/lib/insights.ts`: what the Insights screen shows: month totals, your usual month,
  pace, small extras and most-bought items. Months with a week or more unlogged are never
  compared or projected, because a gap in logging looks like saving.
- `src/components/charts/`: the month chart, category bars and day calendar, built in plain
  HTML with no chart library. Each chart has a table view.
- `src/lib/dates.ts`: AD and BS (Bikram Sambat) dates.
- `src/lib/xlsx.ts`, `src/lib/importer.ts`: Excel import and JSON backups.
- `src/lib/db.ts`: the Dexie database. Its keys already follow Dexie Cloud's rules for phone and laptop sync later.

## Your data stays out of this repo

This repo is public, so spending data never goes in it. `.gitignore` blocks `.xlsx`,
`.csv` and `kharcha-backup-*.json`. To check the importer against your own workbook
without adding it:

```sh
KHARCHA_XLSX=/path/to/FINANCE.xlsx npx vitest run src/lib/realFile.test.ts
```

## Deploying

Vercel deploys every push to `main` to production, and every other branch to its own
preview link. `vercel.json` makes the tests part of the build, so a failing test stops a
deploy. It also lets browsers keep the hashed files in `assets/` for a year.

The domain is a CNAME record at Cloudflare (`kharcha` → Vercel, DNS only, not proxied),
so the address stays the same even if the hosting changes. The app is served from the root
of its address (`BASE` in `vite.config.ts`). The browser keeps data per address, so if the
address ever changes, carry entries over with a backup: Settings → Download a backup, then
import it at the new address.
