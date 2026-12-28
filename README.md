# Cheesy Bites Co., Ltd. — Automated Payroll & Biometric Attendance System (`cheesybites-hrm`)

Full-stack **Node.js + React + PostgreSQL 16** payroll system with **Vercel serverless deployment** and **GitHub Actions CI/CD**, designed to automate Cheesy Bites' monthly payroll from ZKTeco fingerprint timesheet exports (`1_StandardReport.xls`).

## Project Structure

- `api/index.js` & `vercel.json` — Vercel serverless Express wrapper (`/api/*`) + SPA frontend hosting (`frontend/dist`) + standalone branded preview at `/preview.html`.
- `.github/workflows/ci.yml` — Runs payroll engine unit tests (`BR-01`–`BR-12`), live PostgreSQL 16 schema migration validation, and React production build on every push/PR to `main`.
- `.github/workflows/deploy-vercel.yml` — Automatic production deployment to Vercel after CI succeeds.
- `backend/` — Express REST API, unit-tested `payrollEngine.js`, ZKTeco `.xls`/`.xlsx` parser, Excel exporter, and `src/db/migrate.js`.
- `frontend/` — React 18 + Vite + Tailwind CSS app + `public/preview.html` (standalone zero-DB branded preview).
- `database/` — `cheesy_bites_payroll_postgres.sql` (PostgreSQL 16 schema + seed with formal IDs `CB-001`–`CB-014`) and `cheesy_bites_payroll.db` (populated SQLite DB).

## Deploy to Vercel (3 Steps)

1. **Provision PostgreSQL** (free tier on [Neon](https://neon.tech) or [Supabase](https://supabase.com)) and copy its `DATABASE_URL`.
2. **Initialize the database** once from your machine:
   ```bash
   DATABASE_URL="postgresql://..." npm run db:migrate
   ```
3. **Import `linkhant98-dev/cheesybites-hrm` in Vercel**:
   - Add Environment Variable `DATABASE_URL` in Vercel Project Settings.
   - Deploy — Vercel reads `vercel.json` automatically (`/` serves the React app, `/api/*` runs the Express API, `/preview.html` serves the standalone branded preview).

## Enable GitHub Actions CD (Optional)

In GitHub **Settings → Secrets and variables → Actions**, add:
- `VERCEL_TOKEN`
- `VERCEL_ORG_ID`
- `VERCEL_PROJECT_ID`

## Local Development

```bash
docker compose up -d
cp backend/.env.example backend/.env
npm run install:all
npm test
npm --prefix backend run dev
npm --prefix frontend run dev
```
