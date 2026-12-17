# REELSCOPE — See Beyond the Screen

ReelScope is an independent movie and television analysis platform and editorial publication built with **HTML5**, **CSS3**, **Vanilla JavaScript (ES Modules)**, **Supabase**, **TMDB API**, and **Netlify Functions**.

> **Tagline:** `REELSCOPE — SEE BEYOND THE SCREEN.`  
> **Official Contact:** [reelscope1508@gmail.com](mailto:reelscope1508@gmail.com)

---

## Features & Architecture

- **Public Editorial Pages**:
  - `/` (`index.html`) — Editorial Hero, Featured Movie Analysis, Trending Movies, Recently Published Analysis, Popular Series, Featured Bongo Movies, YouTube Screening Room, Community & Official Channels, and Footer with TMDB attribution.
  - `/movies` (`movies.html`) & `/movie` (`movie.html`) — Movie index with search, genre filtering, sorting, official streaming links, and connected essays.
  - `/series` (`series.html`) & `/series-detail` (`series-detail.html`) — Television index with season counts, season notes, streaming links, and essays.
  - `/bongo-movies` (`bongo-movies.html`) — Dedicated Tanzanian cinema section with Swahili storytelling metadata, cultural context, and Bongo Cinema Analysis.
  - `/analysis` (`analysis.html`) & `/article` (`article.html`) — Filterable archive across 6 editorial categories (*Movie Reviews*, *Character Analysis*, *Plot Explanations*, *Ending Explained*, *Hidden Details & Symbolism*, *Storytelling & Filmmaking*) and long-form XSS-safe Markdown article reader with reading-progress bar.
  - `/about` (`about.html`) & `404.html` — Editorial mission, contact details, and official social links.
- **Private Admin Studio (`/admin/login` & `/admin/dashboard`)**:
  - No public visitor registration or login anywhere on the website.
  - Fail-closed Supabase Auth + `public.admin_users` allowlist enforced via PostgreSQL Row Level Security (RLS), explicit SQL table privilege restrictions, and server-side JWT/role validation in Netlify Functions.
  - Full CRUD for Movies, Series, Bongo Movies, Analysis Articles (Markdown toolbar, live preview, default `"ReelScope Editorial"` author editable per essay), TMDB search & import via protected Netlify Functions, official streaming links builder, Featured/Trending curation, Homepage Hero & YouTube settings, and **Brand Identity Management** (upload/preview/replace/restore custom raster logo & favicon, site name, and tagline in `reelscope-media/brand/`).
- **Security Hardening**:
  - **Isolated Public Build (`dist/`):** `scripts/build-public.mjs` uses an explicit allowlist to copy only public web and admin assets into `dist/`, ensuring `.env`, `.git/`, `supabase/`, `netlify/`, `scripts/`, and documentation are never published as static files.
  - **No Remote JS CDN Dependencies:** `@supabase/supabase-js@2.49.4` (MIT) is vendored locally in `js/vendor/`, enabling strict `script-src 'self'` CSP headers and production `Strict-Transport-Security` in `netlify.toml`.
  - **Raster-Only Uploads with Binary Verification:** Client-side magic-byte validation (`js/media-validation.js`) paired with Supabase Storage bucket/policy checks blocks user-uploaded SVG, XML, and HTML files across all upload workflows (while preserving ReelScope's built-in static default SVG logo and favicon).

---

## Project Structure

```text
reel scope/
├── index.html                           # Homepage
├── movies.html                          # Movies catalog
├── movie.html                           # Movie & Bongo Movie detail page
├── series.html                          # Series catalog
├── series-detail.html                   # Series detail page
├── bongo-movies.html                    # Tanzanian Bongo Movies section
├── analysis.html                        # Analysis archive
├── article.html                         # Long-form article reader
├── about.html                           # About & official channels
├── 404.html                             # Custom 404 page
├── style.css                            # Public editorial design system
├── script.js                            # Shared header, mobile drawer, social links
├── css/
│   └── admin.css                        # Private Admin Studio styles
├── js/
│   ├── config.js                        # Site config & runtime config loader (/.netlify/functions/public-config)
│   ├── supabase.js                      # Vendored Supabase client & sanitized read queries
│   ├── media-validation.js              # Binary magic-byte & anti-spoofing upload validator
│   ├── ui.js                            # SVG icons, hardened URL validator, XSS-safe Markdown & UI helpers
│   ├── brand.js                         # Dynamic Brand Identity hydration & default SVG lockup fallback
│   ├── home.js                          # Homepage data orchestration
│   ├── catalog.js                       # Movies / Series / Bongo catalog controller
│   ├── detail.js                        # Movie / Series detail controller
│   ├── analysis.js                      # Analysis archive & article reader
│   ├── tmdb.js                          # Admin-only TMDB proxy client
│   ├── auth.js                          # Admin sign-in & fail-closed session guard
│   ├── admin.js                         # 12-workflow Admin Studio controller
│   └── vendor/
│       ├── supabase-js.esm.js           # Locally vendored @supabase/supabase-js@2.49.4 ESM bundle
│       └── supabase-js.LICENSE.txt      # MIT license & dependency attribution manifest
├── admin/
│   ├── login.html                       # /admin/login
│   └── dashboard.html                   # /admin/dashboard
├── netlify/
│   ├── lib/
│   │   └── verify-admin.js              # Server-side Supabase JWT + exact admin_users role guard
│   └── functions/
│       ├── public-config.js             # Exposes public SUPABASE_URL & SUPABASE_ANON_KEY only
│       ├── tmdb-search.js               # Protected admin TMDB search proxy
│       └── tmdb-details.js              # Protected admin TMDB metadata & credits proxy
├── supabase/
│   ├── schema.sql                       # Complete schema, triggers, RLS, table privileges & Storage setup
│   ├── seed.sql                         # Real genre & analysis category taxonomy
│   └── migrations/
│       ├── brand_identity.sql           # Adds public.brand_settings & brand/ Storage folder support
│       ├── restrict_svg_uploads.sql     # Removes SVG uploads & enforces raster extensions in Storage
│       └── harden_content_table_privileges.sql # Defense-in-depth REVOKE/GRANT table privileges
├── assets/icons/
│   ├── favicon.svg                      # Built-in default SVG favicon
│   └── reelscope-logo.svg               # Built-in default SVG logo lockup
├── images/
│   └── hero-matte.svg                   # Default editorial matte backdrop
├── scripts/
│   ├── build-public.mjs                 # Allowlist public build script -> dist/
│   └── dev-server.mjs                   # Loopback-only local static server rooted strictly at dist/
├── dist/                                # Generated public build output (gitignored; built via build-public.mjs)
├── netlify.toml                         # Build config, clean URL redirects, CSP, HSTS & admin headers
├── .env.example                         # Environment variable reference
└── .gitignore
```

---

## Environment Variables

Copy `.env.example` to `.env` for local Netlify CLI development, or set these in **Netlify → Site configuration → Environment variables**:

| Variable | Visibility | Where Used | Purpose |
| --- | --- | --- | --- |
| `SUPABASE_URL` | Public | `netlify/functions/public-config.js`, `verify-admin.js` | Your Supabase project URL (returned by `public-config`) |
| `SUPABASE_ANON_KEY` | Public | `netlify/functions/public-config.js`, `verify-admin.js` | Supabase public anonymous/publishable key (returned by `public-config`; safe for browser under RLS) |
| `TMDB_READ_ACCESS_TOKEN` | **Server-side secret** | `netlify/functions/tmdb-search.js`, `tmdb-details.js` | TMDB API v4 Read Access Token (server-side only; **never** returned by `public-config`, sent to the browser, or exposed to frontend JS) |

Public runtime configuration (`SUPABASE_URL` and `SUPABASE_ANON_KEY` **only**) is returned exclusively by the `/.netlify/functions/public-config` endpoint (there is no client-side `window` override).

> **Security Warning:** `TMDB_READ_ACCESS_TOKEN` must remain strictly server-side inside the admin-protected TMDB Netlify Functions and must **never** be returned by `public-config`, exposed to browser JavaScript, or included in frontend configuration. Likewise, never place `SUPABASE_SERVICE_ROLE_KEY` in any frontend file (`js/*.js`, `*.html`) or commit `.env` to Git. ReelScope operates completely without `SUPABASE_SERVICE_ROLE_KEY` in application code by using Supabase Auth JWTs, PostgreSQL RLS, and explicit table privileges.

---

## Step 1: Supabase Setup & Database SQL Files

Review all SQL files carefully before running them in **Supabase Dashboard → SQL Editor → New Query**. Do not assume any migration has been applied to a live project until you execute and verify it yourself in the SQL Editor.

### SQL Files & Execution Order

| Order | File | When to Run | Purpose |
| --- | --- | --- | --- |
| **1** | `supabase/schema.sql` | **Fresh projects** | Creates all 8 tables (`admin_users`, `categories`, `movies`, `series`, `bongo_movies`, `articles`, `featured_content`, `brand_settings`), indexes, triggers, `public.is_admin()`, RLS policies, defense-in-depth table privileges, and the raster-only `reelscope-media` Storage bucket (`5 MB` limit). Already includes the hardening changes from all three migrations below for clean installs. |
| **2** | `supabase/seed.sql` | **After `schema.sql`** | Idempotently inserts the 6 editorial analysis categories and 15 cinema genres into `public.categories`. Contains zero fabricated movies or reviews. |
| **3 (existing DBs)** | `supabase/migrations/brand_identity.sql` | **Existing projects created before Brand Identity was added** | Non-destructively adds `public.brand_settings`, its RLS policies, and `brand/` folder write support on `storage.objects`. *(Note: `brand_identity.sql` historically enabled `image/svg+xml` — always follow it with migration #4 below.)* |
| **4 (existing DBs)** | `supabase/migrations/restrict_svg_uploads.sql` | **Existing projects (run after `brand_identity.sql`)** | Non-destructively removes `'image/svg+xml'` from `reelscope-media` `allowed_mime_types` and enforces folder-scoped raster file extensions plus non-SVG/XML/HTML metadata checks on `storage.objects` `INSERT`/`UPDATE`. Does **not** delete existing objects; includes optional commented read-only audit queries to inspect legacy assets. |
| **5 (existing DBs)** | `supabase/migrations/harden_content_table_privileges.sql` | **Existing projects (run last)** | Idempotently revokes `INSERT`, `UPDATE`, `DELETE`, and `TRUNCATE` from `PUBLIC` and `anon` (and `TRUNCATE` from `authenticated`) across all 7 content/settings tables while keeping `SELECT` for `anon` and RLS-gated CRUD for `authenticated`. Includes optional commented read-only verification queries. |

### Allowed Media Upload Formats

User-uploaded SVG files are **disallowed** across every upload workflow (existing built-in default ReelScope SVG branding in `assets/icons/` remains part of the application source):
- **Posters, Backdrops, Article Covers, Inline Article Images & Hero:** JPEG, PNG, WebP, or AVIF (`5 MB` max).
- **Custom Brand Logo (`reelscope-media/brand/`):** PNG, JPEG, or WebP (`2 MB` max; transparent PNG or WebP recommended).
- **Custom Browser Favicon (`reelscope-media/brand/`):** PNG, JPEG, WebP, or ICO (`1 MB` max).

### Disable Public Signups & Provision Administrators Privately

1. **Disable Public Signups**:
   - In Supabase Dashboard → **Authentication → Providers → Email** (and **Sign In / Up** settings), set **Allow new users to sign up** to **OFF** so public visitors cannot self-register.
2. **Provision Administrator Accounts Manually** *(Repeat for each authorized administrator; never publish or commit credentials)*:
   - Go to **Authentication → Users → Add user → Create new user**, enter the administrator's email and a strong private password, and enable **Auto Confirm User**.
   - Copy the newly created user's `UID` from the Users table and run this in **SQL Editor** (use `'super_admin'` or `'admin'`):
     ```sql
     INSERT INTO public.admin_users (user_id, email, role)
     VALUES ('PASTE-AUTH-USER-UUID-HERE', 'admin-user@example.com', 'super_admin');
     ```
3. Copy your **Project URL** (`SUPABASE_URL`) and **anon/publishable public key** (`SUPABASE_ANON_KEY`) from **Project Settings → API**.

---

## Step 2: TMDB API Setup

1. Create or sign in to a [TMDB](https://www.themoviedb.org/) account and open **Settings → API**.
2. Generate an API key / **API Read Access Token (v4 auth)**.
3. Store the **API Read Access Token** in Netlify / `.env` as `TMDB_READ_ACCESS_TOKEN`.
4. ReelScope includes the required TMDB attribution notice in the footer and on TMDB-sourced detail views: *"This product uses the TMDB API but is not endorsed or certified by TMDB."*

---

## Step 3: Local Development (Windows PowerShell)

> **Windows PowerShell Note:** If PowerShell execution policy blocks `npm.ps1`, use `npm.cmd` instead of `npm`.

### Option A — Local Static Preview (Must Build `dist/` First)

`scripts/dev-server.mjs` binds strictly to `127.0.0.1`, refuses to serve dotfiles or internal directories, and serves **exclusively** from the generated `dist/` folder (it will exit with an error if `dist/` has not been built yet).

1. Build (or rebuild after source changes) the clean public output directory:
   ```powershell
   node scripts/build-public.mjs
   ```
2. Start the local static preview server:
   ```powershell
   node scripts/dev-server.mjs
   ```
Open `http://127.0.0.1:4173`. This mirrors Netlify's clean URL rewrites (`/movies`, `/series`, `/bongo-movies`, `/analysis`, `/about`, `/admin/login`, `/admin/dashboard`) without exposing repository files. *(Note: HSTS headers from `netlify.toml` apply to HTTPS production only; browsers ignore HSTS on plain HTTP localhost.)*

### Option B — Full Local Preview with Netlify Functions & `.env`

Install Netlify CLI globally if desired (`npm.cmd install -g netlify-cli`), create `.env` from `.env.example`, and run:

```powershell
netlify dev
```

Netlify Dev automatically uses `netlify.toml` (`node scripts/build-public.mjs`, publish directory `dist`, functions directory `netlify/functions`) to serve both the static site and live `/.netlify/functions/public-config`, `tmdb-search`, and `tmdb-details`.

---

## Step 4: Deploy to Netlify

1. Initialize Git if not already done, confirm `.env`, `dist/`, and `.netlify/` are ignored by `.gitignore`, and push the repository to GitHub, GitLab, or Bitbucket.
2. In Netlify, choose **Add new site → Import an existing project** and select your repository.
3. Verify build settings (read automatically from `netlify.toml`):
   - **Build command:** `node scripts/build-public.mjs`
   - **Publish directory:** `dist`
   - **Functions directory:** `netlify/functions`
4. Add `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `TMDB_READ_ACCESS_TOKEN` under **Site configuration → Environment variables**.
5. Trigger a deploy and verify clean URLs:
   - `/` (Homepage)
   - `/movies`, `/series`, `/bongo-movies`, `/analysis`, `/about`
   - `/admin/login` & `/admin/dashboard`

---

## Post-Deployment Live Verification Checklist

Once connected to your real Supabase project, pending migrations, and TMDB token on HTTPS:

1. **Auth Lockdown & Draft Isolation**:
   - Confirm Supabase Auth **Allow new users to sign up** is **OFF**.
   - Create a movie in `draft` status in `/admin/dashboard` → confirm it appears in the Admin table but is **invisible** on `/movies` and via anonymous `anon` Supabase REST queries.
   - Confirm `anon` database writes (`INSERT`/`UPDATE`/`DELETE`/`TRUNCATE`) are blocked at both PostgreSQL privilege and RLS layers.
   - Change the movie's status to `published` → confirm it appears on `/movies`, `/movie?slug=...`, and on `/` if marked Trending or Featured.
2. **Admin Auth & Non-Admin Rejection**:
   - Confirm visiting `/admin/dashboard` while logged out redirects immediately to `/admin/login`.
   - Confirm signing in with a test Supabase Auth user **not** present in `public.admin_users` is rejected and signed out automatically, and receives HTTP `403` from protected TMDB functions.
   - Confirm signing in with an authorized `admin_users` account (`admin` or `super_admin`) opens `/admin/dashboard`.
3. **TMDB Import, Raster Uploads & SVG Rejection**:
   - In Admin Studio → Movies → **Search TMDB** → **Import**, verify metadata pre-fills cleanly (`HTTP 200`), edit a field, and save.
   - Upload a PNG/JPEG/WebP poster (`reelscope-media/posters/movies/...`) and confirm it overrides the TMDB poster on `/movies` and `/movie`.
   - Confirm SVG uploads (including `.svg` renamed to `.png`) are rejected both in the browser UI and by Supabase Storage after applying `restrict_svg_uploads.sql`.
4. **Long-Form Article, Search & Brand Identity**:
   - Write an analysis essay with a cover image upload, inline Markdown image, custom/default author (`ReelScope Editorial`), and linked Movie/Series/Bongo Movie; publish and verify `/article?slug=...`.
   - Verify catalog and analysis search with normal titles (including apostrophes and hyphens) and confirm Brand Identity custom logo/favicon save, reload persistence, and restore-default behavior.
5. **CSP & HSTS Over HTTPS**:
   - Inspect response headers and browser DevTools console on your deployed HTTPS site to confirm `Content-Security-Policy` (`script-src 'self'`), `Strict-Transport-Security`, zero CSP errors, and working Supabase/TMDB/YouTube embeds.
