# Cheesy Bites HRM — Automated Payroll & Biometric Attendance

Single-app **React + Node.js (Express) + PostgreSQL 16** repository configured for **Vercel** and **GitHub Actions CI/CD**.

## Structure

- `src/` & `public/logo.png` — React 18 + Vite + Tailwind CSS frontend.
- `server/` — Node.js Express API, `payrollEngine.js` (`BR-01`–`BR-12`), ZKTeco `.xls`/`.xlsx` importer, PostgreSQL pool & migration runner, and unit tests.
- `api/index.js` & `vercel.json` — Vercel serverless API handler (`/api/*`) + Vite SPA (`dist/`).
- `database/cheesy_bites_payroll_postgres.sql` — Authoritative PostgreSQL 16 schema & seed (`CB-001`–`CB-014`).
- `.github/workflows/` — CI (`ci.yml`) and Vercel CD (`deploy-vercel.yml`).

## Deploy to Vercel

1. Create a PostgreSQL database (Neon, Supabase, or Vercel Postgres) and copy `DATABASE_URL`.
2. Initialize schema & seed once:
   ```bash
   DATABASE_URL="postgresql://..." npm run db:migrate
   ```
3. Import `linkhant98-dev/cheesybites-hrm` into Vercel, add `DATABASE_URL` in Environment Variables, and deploy.

## Local Development

```bash
docker compose up -d
cp .env.example .env
npm install
npm test
npm run dev:api   # Terminal 1 (http://localhost:4000)
npm run dev       # Terminal 2 (http://localhost:5173)
```
