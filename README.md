# Salman Solar & Electronics

Full-stack solar and electronics storefront with an admin & POS management dashboard powered by React, TypeScript, Express, and Supabase (PostgreSQL + Auth + RLS).

## Run locally

```bash
npm install
cp .env.example .env
# Fill in SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, and DATABASE_URL
npm run dev
```

- Website: http://127.0.0.1:5173/
- API: http://localhost:5000
- Admin login: http://127.0.0.1:5173/admin.xyz/login

## Build & Start (Production / Hostinger)

```bash
npm install
npm run build
npm start
```

When `dist/` is built via `npm run build`, `server/index.js` serves both the React SPA and the `/api/*` + `/uploads/*` endpoints on `PORT`.

## Environment Variables

See `.env.example` and `SUPABASE_MIGRATION.md` for full setup, database migration, and Hostinger deployment instructions.
