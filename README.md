# Daily Moriah

Daily Moriah is an installable, mobile-friendly Bible devotional web app. Readers can choose a date and one of seventeen complete offline Bible versions, read the daily passage and devotional, listen to the text, share content, and open Bible references in the in-app Bible reader. Admins use a protected page to manage dated readings.

The production app is static: **GitHub Pages serves the files, and the browser talks directly to Supabase.** GitHub Pages does not run the Node server. For the full setup, follow [SUPABASE_SETUP.md](SUPABASE_SETUP.md).

## What the app uses

- **Browser app:** plain HTML, CSS, and JavaScript. No frontend framework or install step.
- **Hosting:** GitHub Pages serves the app files from the `dist/` folder made by the Pages workflow.
- **Database and sign-in:** Supabase Postgres, REST Data API, and Auth. The browser uses the public publishable key, and row-level security (RLS) protects database access.
- **Progressive web app:** `manifest.json`, app icons, and a service worker let mobile users add Daily Moriah to their Home Screen and use its app-style window.
- **Offline Bible:** complete Bible JSON files in `data/`. The Pages build includes all seventeen translations, and the service worker downloads them for offline use.
- **Offline readings:** after a successful online fetch, the app stores readings in browser storage and the service worker caches the app shell. Cached readings can be shown offline; new or changed readings need a connection.
- **Local preview:** `npm start` runs a tiny Node static-file server. It is only for local preview; it is not part of the production app/API.

## Main folders and files

| Path | What it is for |
| --- | --- |
| `index.html` | Public reading page and Bible reader/settings pop-ups. |
| `styles.css` | Responsive layout and light/dark theme styles. |
| `app.js` | Date/version selection, daily verse generation, sharing, speech, and Bible reading. |
| `admin.html`, `admin.css`, `admin.js` | Supabase sign-in and devotional editor. |
| `supabase-client.js` | Browser-side Supabase Auth and database requests. |
| `supabase-config.js` | Public Supabase project URL and publishable key. It is expected to be visible in the published app. |
| `server.js` | Local-only static preview server. No API or Supabase secrets run here. |
| `service-worker.js` | App and Bible offline caching within the site folder. |
| `manifest.json` | Installable app name, colors, and relative start path. |
| `icons/` | 180, 192, and 512 pixel app icons for iOS and Android install surfaces. |
| `supabase/migrations/202612050001_add_daily_declaration.sql` | Adds the declaration field to devotional records. |
| `data/*.json` | Complete Bible files used by the local Bible reader. |
| `data/BIBLE-LICENSE.md` | Notes about included Bible text resources and attribution. |
| `data/devotionals.json` | Old JSON data snapshot for reference only; not the live database. |
| `supabase/migrations/` | Database tables, grants, and RLS policies. |
| `scripts/build-pages.js` | Collects only files needed for the Pages site into `dist/`. |
| `.github/workflows/deploy-pages.yml` | Builds and publishes the Pages site when code is pushed. |

## Quick start locally

1. Follow the Supabase setup guide to create the tables and admin account.
2. Add the Supabase URL and publishable key to `supabase-config.js`.
3. Run `npm start` in the project folder.
4. Open `http://localhost:4173` for the reader or `http://localhost:4173/admin.html` for the editor.

You can also run `npm run build:pages` to prepare the production static folder locally. GitHub Actions runs the same script for deployment.

## How a devotional is loaded

1. The browser calls Supabase's REST Data API with the public publishable key.
2. Supabase RLS allows anyone to read `devotionals` and `daily_verses`.
3. The browser maps the database rows to the format used by the page and renders the selected date.
4. It saves the last successful response in browser storage. The service worker caches local app files and Bible JSON separately.
5. Bible text lookup happens locally in the selected translation file; Supabase does not store or serve the Bible library.

The daily verse is picked deterministically from the selected local Bible and date. The user can choose the whole Bible or Psalms-only mode; that setting belongs to the browser.

## How admin sign-in and saving work

1. An admin enters their Supabase Auth email and password in `/admin.html`.
2. The browser signs in to Supabase Auth, checks that the account UUID is listed in `public.admin_users`, and stores that Auth session in browser storage.
3. For a save or delete, the browser sends the user's Auth token to the Supabase Data API.
4. Postgres RLS is the final permission check. Only an authenticated user on the admin allow-list can add, edit, or delete a devotional.

The Supabase publishable key is public by design. **Never put a Supabase secret/service-role key in `supabase-config.js`, HTML, JavaScript, or a public repository.** The migration provides RLS policies and least-privilege grants for browser access. Review those rules before changing them.

Admin Auth sessions live in that browser's local storage. Use a trusted admin device, sign out when finished on a shared device, and keep the app's scripts free of untrusted markup. The database still checks every write against RLS.

## Devotional record shape

Each row in `public.devotionals` has a unique `reading_date`. Saving for a date that already exists replaces that date's row. The explanation is an ordered JSON array called `blocks` with `paragraph`, `heading`, `bullets`, and `numbered` types. Admins can move any block up or down in the editor; the order shown there is saved and displayed to readers. The row also holds the passage, local passage references, prayer, food-for-thought verse, and daily declaration.

Admin-authored text is escaped before display. Inline Bible references use the `[[Book chapter:verse]]` format created by the editor.

## Offline behavior

On the first successful online visit, the service worker caches app files and all seventeen Bible versions. Supabase readings are fetched online and retained by the browser; if a later request fails, the app displays its last saved response. A fresh browser or cleared site storage needs to connect once to fetch readings. Admin sign-in, reading updates, and deletes require an internet connection.

When a static file changes, increment `CACHE_NAME` in `service-worker.js` and the app.js query version in `index.html`/service worker as needed, so installed copies refresh.

## Adding or changing a Bible version

Only offer a version if its complete text resource is bundled. Update the base selector in `index.html` or dynamic options in `app.js`, `BIBLE_VERSIONS` in `app.js`, the precache list in `service-worker.js`, the copy list in `scripts/build-pages.js`, and license notes in `data/BIBLE-LICENSE.md`. Convert supplied MyBible SQLite files with `node scripts/convert-mybible-resources.js`.

## Updating the database

Add schema/security changes as a new dated SQL migration under `supabase/migrations/`. Apply the migration in a development Supabase project first, then production. Keep this README and the setup guide aligned with any field, RLS, or Auth changes.
