# Kharcha

Log spending in a few seconds and see what is left for today. An installable web app
(phone and laptop) that works offline. Entries live on the device in IndexedDB.

Live at https://sthaswarnim17.github.io/kharcha/

## Run it

```sh
npm install
npm run dev       # http://localhost:5180/kharcha/
npm test          # unit tests, including colour-contrast checks
npm run build     # type-check + production build with service worker
npm run preview   # http://localhost:4180/kharcha/, the built app
```

`npm run icons` regenerates the PNG icons from `public/favicon.svg`.

## What is where

- `src/lib/parse.ts`: the quick-add box (`eggs 170, jar 60`; the last number is the amount).
- `src/lib/categories.ts`: categories and the keyword rules that file new items.
- `src/lib/budget.ts`: "left for today": what is left this month divided by the days left.
- `src/lib/dates.ts`: AD and BS (Bikram Sambat) dates.
- `src/lib/xlsx.ts`, `src/lib/importer.ts`: Excel import and JSON backups.
- `src/lib/db.ts`: the Dexie database. Its keys already follow Dexie Cloud's rules for phone and laptop sync later.

## Your data stays out of this repo

The repo is public once it is on GitHub Pages, so spending data never goes in it.
`.gitignore` blocks `.xlsx`, `.csv` and `kharcha-backup-*.json`. To check the importer
against your own workbook without adding it:

```sh
KHARCHA_XLSX=/path/to/FINANCE.xlsx npx vitest run src/lib/realFile.test.ts
```

## Deploying

`.github/workflows/deploy.yml` tests, builds and publishes to GitHub Pages on every push to
`main`. `BASE` in `vite.config.ts` is `/kharcha/`, to match the Pages address. On a domain of
its own (such as `kharcha.swarnimstha.com.np`) it becomes `/`. The browser keeps data per
address, so after a move, carry entries over with a backup (Settings → Download a backup,
then import it at the new address).
