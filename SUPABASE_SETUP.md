# Supabase and GitHub Pages setup

Daily Moriah is a static app on GitHub Pages. It connects from the browser directly to Supabase Auth and the Supabase Data API. It does not need a hosted Node server, server environment variables, or a GitHub Actions secret for the database connection.

## Before you start

You need a Supabase project and a GitHub repository containing this project. You also need permission to edit the Supabase project and GitHub Pages settings.

The browser uses a **publishable key**. Anyone can see it in a webpage, and that is expected. RLS and table grants control what that key can access. **Never put a Supabase secret/service-role key in this project**; those keys bypass RLS and must stay on a backend.

Official references: [Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys), [Securing Supabase data](https://supabase.com/docs/guides/database/secure-data), and [GitHub Pages custom workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

## 1. Create a Supabase project

1. Create a project in the Supabase Dashboard and save its database password privately.
2. Open **Project Settings → API Keys** (some dashboard layouts show **Connect** or **API**).
3. Copy the **Project URL** and **publishable key** (`sb_publishable_...`). If the project only has the old `anon` key, it can be used as the public browser key too.
4. Do not copy or use the secret/service-role key.

## 2. Create the tables and security policies

1. In the Supabase Dashboard, open **SQL Editor → New query**.
2. For a new project, run `supabase/migrations/202612030001_initial_schema.sql` first to create the tables and policies.
3. Run `supabase/migrations/202612050001_add_daily_declaration.sql` to add the declaration field. If the project already has the initial schema, run only this new migration.
4. In **Table Editor**, confirm `devotionals`, `daily_verses`, and `admin_users` exist in the `public` schema, and that `devotionals.daily_declaration` exists.
5. Confirm RLS is enabled on all three tables.

The migration allows readers to select devotional and fallback verse rows. Only authenticated admins can insert, update, or delete devotional rows. Admin membership rows are readable only by their own signed-in user; browser clients cannot edit the allow-list.

## 3. Create an admin account

1. Open **Authentication → Users → Add user**.
2. Create the admin email and password. Confirm the user if Supabase asks.
3. Copy the user's UUID from the Auth user list.
4. In SQL Editor, add that UUID to the admin allow-list:

   ```sql
   insert into public.admin_users (user_id)
   values ('e611a7f8-0e92-4dc8-998b-2eac68b08ae2');
   ```

   Replace the example UUID with the actual user's UUID.

5. Turn off public registration in **Authentication → Settings → Sign In** (the dashboard wording may be “Allow new users to sign up”). Create admin accounts through the dashboard only.

To add another admin, create their Auth account and add their UUID to `admin_users`. To revoke admin access, delete their row from that table.

## 4. Connect the app to your Supabase project

Edit `supabase-config.js` and replace the two sample values:

```js
window.DAILY_MORIAH_CONFIG = {
  supabaseUrl: "https://YOUR_PROJECT_REF.supabase.co",
  publishableKey: "sb_publishable_YOUR_KEY"
};
```

Use the exact URL and publishable key from step 1. These values are public browser settings, so they are included in the published website. The RLS rules are what protect the database.

## 5. Set Supabase Auth site URLs

In **Authentication → URL Configuration**:

1. Set **Site URL** to the full GitHub Pages URL, including the repository name, for example `https://OWNER.github.io/REPOSITORY/`.
2. Add the same URL to the allowed redirect URLs. Also add `http://localhost:4173/**` for local preview.
3. If you later use a custom domain, set its app URL and allowed redirects too.

Replace `OWNER` and `REPOSITORY` with the actual GitHub account/organization and repository. Password sign-in does not redirect, but these settings are useful for Auth flows and future links.

## 6. Publish with GitHub Pages

This project includes `.github/workflows/deploy-pages.yml`. When a commit is pushed to `main` or `master`, GitHub Actions builds the static site and deploys the resulting `dist/` folder. It copies the reader, admin page, browser Supabase client, PWA manifest and icons, and seventeen Bible JSON files. It leaves out Node server code, database migration files, the old JSON devotional snapshot, source archives, and the demo video.

1. Push the project to a GitHub repository.
2. If your default branch is neither `main` nor `master`, edit the workflow's `branches` list to match it.
3. In the repository, open **Settings → Pages**.
4. Under **Build and deployment → Source**, choose **GitHub Actions**.
5. Push a commit to the selected branch, then follow its deployment in the **Actions** tab.
6. Open the Pages URL shown by the deployment. The public reader is the root page; the admin editor is `/admin.html`.
7. On Android, open the reader in Chrome and use the **Install Daily Moriah** option in Settings (or the browser's install prompt). On iPhone/iPad, open it in Safari, tap **Share → Add to Home Screen**. Open the new Home Screen icon once while online so the app shell and complete Bible files can be cached.

No Supabase secret is needed in GitHub Actions. The workflow only assembles and publishes static files. The Supabase URL and publishable key are supplied through `supabase-config.js`.

## 7. Local preview

1. Keep `supabase-config.js` filled with your project URL and public key.
2. Run `npm start` in the project folder.
3. Open `http://localhost:4173` or `http://localhost:4173/admin.html`.

The Node process only serves local files. The browser still connects directly to Supabase. `npm run build:pages` prepares `dist/` locally without publishing it.

## 8. Add approved devotional records

The old `data/devotionals.json` file is a reference snapshot, not the live database. It contains a test/example reading, so do not import the whole file automatically.

1. Review its dates and content; decide which readings are approved.
2. Open the live `/admin.html` page and sign in with an allow-listed Supabase admin account.
3. Add approved readings with the date, title, Bible reference/text, explanation blocks, prayer, food-for-thought verse, and daily declaration.
4. Select each date in the public app and confirm it displays correctly.

Bible JSON files are independent of devotional records and remain local/offline.

## 9. What happens online and offline

- **Online reader:** the browser fetches current readings and fallback verse rows directly from Supabase.
- **Offline reader:** the last successful reading response is saved in browser storage. The app shell and Bible text are cached by the service worker. A new browser or cleared site data needs one successful online load before readings are available offline.
- **Install:** after opening the app online, users can add it to the mobile Home Screen. It then opens in its own app-style window. Installation is offered by compatible browsers; iPhone/iPad users can use Safari's **Share → Add to Home Screen** menu.
- **Admin changes:** sign-in, save, and delete require an internet connection. RLS checks every database write.
- **Admin session:** Supabase Auth tokens are stored in that browser's local storage and refreshed by the client. Sign out on shared devices. The database still enforces permissions if someone edits the page or makes their own API request.

## 10. Troubleshooting

| Issue | What to check |
| --- | --- |
| “Add the Supabase project URL…” | Replace both sample values in `supabase-config.js`, then reload the site. |
| Public page shows no readings | Confirm the migration ran, table `devotionals` has rows, and the public select grant/policy is present. |
| Login works in Auth but not as admin | Add that Auth user's UUID to `public.admin_users`. |
| Save or delete gets a permission error | Check that the migration ran and the user is on the allow-list; RLS is the database's final check. |
| App works locally but not at Pages URL | Check **Settings → Pages**, the workflow run, and that the workflow branch matches your repository's default branch. |
| Bible or page assets are missing under `/REPOSITORY/` | Keep the relative paths and `<base href="./">` settings; do not change them to root paths starting with `/`. |
| Installed app shows an older version | Increase `CACHE_NAME` in `service-worker.js`, push the change, then open the site online once. |
| Offline readings are missing | Open the app while online once; the browser needs a successful Supabase response to save a reading copy. |

## 11. Database changes later

Add schema or RLS changes in a new dated SQL migration under `supabase/migrations/`. Apply it in a development Supabase project first, then production. Update this setup guide and `README.md` when fields, Auth, or security rules change.
