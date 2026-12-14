# Supabase Migration & Hostinger Deployment Guide

This document describes how to connect **Salman Solar & Electronics** (`supabase-migration` branch) to Supabase PostgreSQL + Supabase Auth and deploy it on Hostinger Node.js hosting.

---

## 1. Required Environment Variables

Create a `.env` file in the project root (for local dev) or configure these in your Hostinger Node.js environment settings:

| Variable | Scope | Description |
| --- | --- | --- |
| `PORT` | Server | HTTP port for Express (`5000` locally, or Hostinger-assigned `PORT`) |
| `NODE_ENV` | Server | Set to `production` on Hostinger |
| `CURRENCY` | Server | Currency code (default `PKR`) |
| `CORS_ORIGIN` | Server | Optional comma-separated allowed origins (leave blank for same-origin) |
| `SUPABASE_URL` | Server only | Your Supabase Project URL (`https://<project-ref>.supabase.co`) |
| `SUPABASE_ANON_KEY` | Server | Supabase `anon` / public key (used by backend `signInWithPassword`) |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server only** | Supabase `service_role` secret key (**NEVER** expose in `VITE_*` or frontend) |
| `DATABASE_URL` | **Server only** | Supabase PostgreSQL connection string (Pooler or Direct URI) |
| `SUPABASE_STORAGE_BUCKET` | Server | Supabase Storage bucket name (`salman_electronics`) for product, category, project, and branding media |
| `VITE_SUPABASE_URL` | Frontend (safe) | Same Project URL for optional client-side Supabase usage |
| `VITE_SUPABASE_ANON_KEY` | Frontend (safe) | Same `anon` key for optional client-side Supabase usage |
| `ADMIN_EMAIL` | Server bootstrap | Initial Super Admin email (used when `public.users` is empty) |
| `ADMIN_PASSWORD` | Server bootstrap | Initial Super Admin password |
| `EDITOR_EMAIL` | Server bootstrap | Initial Editor email (used when no Editor exists) |
| `EDITOR_PASSWORD` | Server bootstrap | Initial Editor password |

> **Security rule:** Never commit `.env` or place `SUPABASE_SERVICE_ROLE_KEY` or `DATABASE_URL` in any `VITE_*` variable or frontend file.

---

## 2. Connecting Supabase Credentials

1. Open your project in the [Supabase Dashboard](https://supabase.com/dashboard).
2. Go to **Project Settings → API**:
   - Copy **Project URL** → `SUPABASE_URL` and `VITE_SUPABASE_URL`.
   - Copy **anon / public** key → `SUPABASE_ANON_KEY` and `VITE_SUPABASE_ANON_KEY`.
   - Copy **service_role** key → `SUPABASE_SERVICE_ROLE_KEY` (backend `.env` only).
3. Go to **Project Settings → Database → Connection string (URI)**:
   - Copy the **Transaction/Session Pooler** URI (recommended for Node.js/Hostinger IPv4 compatibility) or **Direct** URI, replace `[YOUR-PASSWORD]` with your database password, and set it as `DATABASE_URL`.

---

## 3. Running Database Migrations

Organized, idempotent SQL migrations live in `supabase/migrations/`:

1. `supabase/migrations/001_initial_schema.sql` — All 23 PostgreSQL tables, foreign keys, `JSONB` media columns, and `auth.users` link (`users.auth_user_id`).
2. `supabase/migrations/002_indexes_and_triggers.sql` — Foreign-key/lookup indexes and `monthly_reports.saved_at` update trigger.
3. `supabase/migrations/003_rls_policies.sql` — Enables Row Level Security (RLS) on all tables with `is_admin()` / `is_staff()` helpers and strict read/write policies.
4. `supabase/migrations/004_seed_defaults.sql` — Idempotent seed data (`roles`, `settings`, `categories`, `products`, `installation_gallery`, `project_categories`, `completed_projects`).

### Option A: Run via Supabase Dashboard SQL Editor (Recommended)

1. Open **SQL Editor** in Supabase Dashboard.
2. Run each file in order (`001` → `002` → `003` → `004`).

### Option B: Automatic Schema Bootstrap on Server Start

If the database is fresh (`public.roles` does not exist yet), `npm start` automatically executes `supabase/migrations/001` through `004` on startup and provisions the initial `ADMIN_EMAIL` / `EDITOR_EMAIL` users in both **Supabase Auth** (`auth.users`) and `public.users`.

### Migrating Existing Data from MySQL JSON Backup

If you have a JSON backup from the previous MySQL version (e.g. `server/backups/salman-backup-*.json`):

1. Start the app connected to Supabase and log in as Super Admin (`/admin.xyz/login`).
2. Go to **Admin → Backup & SSD Storage → Upload & Restore Backup (.json)** and upload your `.json` backup.
3. Existing user password hashes (`$2b$...`) are supported automatically on first login and seamlessly linked into Supabase Auth.

---

## 4. Hostinger Node.js Deployment

1. **Repository & Branch:** Deploy the `supabase-migration` branch (or build artifacts).
2. **Build Command:** `npm install && npm run build`
   - Runs `tsc -b && vite build` to output `dist/`.
   - Note: `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (if used) must be present during `npm run build`.
3. **Start Command:** `npm start`
   - Runs `node server/index.js`, which serves:
     - `/api/*` endpoints
     - `/uploads/*` uploaded assets (unless `SUPABASE_STORAGE_BUCKET` is configured)
     - `dist/` static React app and SPA fallback routes
4. **Environment Variables:** Add all server environment variables from Section 1 in Hostinger's Node.js App panel.
5. **Health Check:** Verify `GET https://your-domain.com/api/health` returns `{"ok":true,"database":"supabase-postgresql","auth":true}`.
