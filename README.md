# Reindeers PO Tracker

Tracks the delivery of purchase order (PO) items between Reindeers **Purchasing**, **Receiving** and **vendors**:
Issued → Preparing → On the way → (Partially) Delivered, with discrepancies flagged to Purchasing.

Each role (Purchasing, Receiving, Vendor) signs in and sees only what it should; access is enforced on the backend.

## Features

- **Purchasing:** dashboard (POs by status, overdue POs and shipments, open discrepancies, recent activity);
  create/edit/cancel POs; search and filters; resolve discrepancies; manage vendors and logins.
- **Vendor:** sees only their own POs (open and history); acknowledges a PO (can flag different names or quantities);
  dispatches full or partial shipments with courier, tracking number, expected date and DO/invoice.
- **Receiving:** incoming shipments sorted by expected date; tablet-friendly receive form that highlights short,
  extra, wrong or damaged goods while typing; declares discrepancies with photos.
- **Automatic PO status:** Issued → Preparing → On the way → Partially delivered → Delivered, worked out from
  what was shipped and accepted, with a full timeline.
- **Notifications:** bell with unread count for every step, each also sent as a (mocked) email to the `email_log`
  table. Overdue POs and shipments are alerted once, by a background check (`OVERDUE_CHECK_MINUTES`, default 60)
  and on dashboard load.

## Stack

FastAPI · SQLAlchemy 2 · Alembic · PostgreSQL 16 · React 18 + TypeScript + Vite + Tailwind v4 · Docker Compose

## Run it

```bash
cp .env.example .env              # then set SECRET_KEY (required, 32+ random characters)
docker compose up --build -d      # db, backend (runs migrations on start), frontend
docker compose exec backend python seed.py
```

`seed.py --reset` deletes **all** data and re-creates the demo, with POs in every stage
(on the way, overdue, partially delivered, open discrepancy, delivered, new).

- App: http://localhost
- API docs: http://localhost:8000/docs

### Demo accounts (password: `Password123!`, or `SEED_PASSWORD` from `.env`)

| Role | Email |
|---|---|
| Purchasing | purchasing@reindeers.com |
| Receiving | receiving@reindeers.com |
| Vendor (Apex Industrial Supplies) | sales@apex.com |
| Vendor (Borneo Precision Parts) | orders@borneo.com |

## Development

```bash
# Backend tests (separate po_tracker_test database, created automatically on first DB start)
docker compose exec backend pytest

# Quick backend tests without Docker (SQLite stand-in)
cd backend && python -m venv .venv && .venv/Scripts/pip install -r requirements-dev.txt
TEST_DATABASE_URL=sqlite:///test.db .venv/Scripts/python -m pytest

# New migration after changing app/models
docker compose exec backend alembic revision --autogenerate -m "describe the change"
docker compose cp backend:/app/alembic/versions ./backend/alembic

# Frontend with hot reload (proxies /api to the backend on localhost:8000)
cd frontend && npm install && npm run dev     # http://localhost:5173
```

## Deploy to Vercel + Neon (free portfolio demo)

Two Vercel projects from this one repo, sharing a Neon database:

```
browser ──► frontend project (root: frontend/)  ── /api/* rewrite ──►  backend project (root: backend/, FastAPI)
                                                                              │
                                                                     Neon Postgres (Singapore)
```

The browser only ever talks to the frontend's address, so there's no CORS to set up. On Vercel the backend
switches automatically (it sees `VERCEL=1`):
- uploaded files are stored in Postgres, because Vercel's disk isn't kept
- uploads are capped at 4 MB, under Vercel's 4.5 MB request limit
- the background overdue loop is off; a daily cron job does that work instead (`backend/vercel.json`, 19:00 UTC = 03:00 MYT)

With `DEMO_MODE=true` (a demo-only site: don't keep real data on it):
- the landing page (`/`) shows **Try the demo**: visitors pick a role (Purchasing, Receiving or one of the two
  vendors) and are signed in as that demo account without a password (`POST /api/auth/demo-login`)
- **Sign in** still opens the normal login form for any other account
- the demo accounts can't be renamed, deactivated or have their password changed
- the daily job wipes and reseeds all data

Without it, the landing page offers only **Sign in**, and demo sign-in is switched off.

### 1. Database (Neon)
1. Create a project at neon.com in the region **AWS Asia Pacific (Singapore)**.
2. Under **Connect**, copy two connection strings:
   - **Pooled** (its host contains `-pooler`): this one goes to Vercel.
   - **Direct** (the same string without `-pooler`): this one is for migrations.
3. From this folder, create the tables and the demo data. This runs through your local Docker image, with the
   same `.env` as local development:
   ```bash
   docker compose run --rm -e DATABASE_URL="<direct connection string>" backend alembic upgrade head
   docker compose run --rm -e DATABASE_URL="<direct connection string>" backend python seed.py
   ```
   Re-run the `alembic upgrade head` line whenever a new migration is added.

### 2. Backend project (Vercel)
1. Go to vercel.com → **Add New → Project**, and import this GitHub repo.
2. Set **Root Directory** to `backend`. Vercel detects FastAPI.
3. Name the project **`reindeers-po-api`**. If that name is taken, see step 3.3.
4. Add these environment variables:

   | Name | Value |
   |---|---|
   | `SECRET_KEY` | a new random string: `python -c "import secrets; print(secrets.token_urlsafe(48))"` |
   | `DATABASE_URL` | Neon's **pooled** connection string (the `postgresql://` form is fine) |
   | `DEMO_MODE` | `true` |
   | `CRON_SECRET` | another random string. Vercel sends it with each cron call; anyone without it is refused |
   | `APP_URL` | the frontend's address, e.g. `https://reindeers-po.vercel.app` (used in email links) |
   | `SEED_PASSWORD` | optional; must match what `seed.py` used (default `Password123!`) |

5. Deploy, then open `https://reindeers-po-api.vercel.app/api/health`. It should say `{"status":"ok"}`.

### 3. Frontend project (Vercel)
1. **Add New → Project** again, and import the same repo.
2. Set **Root Directory** to `frontend`. Vercel detects Vite.
3. If the backend ended up with a different address than `reindeers-po-api.vercel.app`, put the real one in
   `frontend/vercel.json`, then commit and push.
4. Deploy, open the site, and sign in with one of the demo accounts.

### 4. Check the nightly reset
In the backend project, go to **Settings → Cron Jobs** and press **Run** on `/api/cron/daily` once. Any POs you
created should be gone, replaced by the six demo POs. On the free plan the job runs once a day, at some point
within the 03:00 hour.

### Updating
Pushing to the branch each Vercel project deploys from (by default `main`) redeploys both projects. If the push
added a migration, run step 1.3's `alembic upgrade head` line against Neon.

## Project layout

```
backend/
  app/
    core/       config, security (hashing, JWT, login lockout), deps (current user, role checks)
    models/     SQLAlchemy tables and status enums
    schemas/    Pydantic request/response models
    routers/    auth, vendors, users, pos, shipments, attachments, discrepancies, notifications, dashboard, cron (all under /api)
    services/   status (derived PO status rules), access (who sees which PO), po (create_po, edit, cancel, search),
                shipments (acknowledge, dispatch, receive, discrepancies), discrepancies (list, resolve),
                overdue (alerts), dashboard, notify + email (mocked), storage + attachments (uploads),
                demo (demo data, nightly reset, protected demo logins)
  alembic/      migrations
  tests/
  seed.py
frontend/src/
  api/          fetch client, types, formatting
  components/   UI kit (Reindeers Shipping Portal style), layout, status badges
  context/      AuthContext
  pages/        login, dashboard, PO list/detail/form, discrepancies, incoming shipments, receive form, vendors & users
```

## Access rules

Enforced on the backend for every request:

| Role | Sees |
|---|---|
| Purchasing | Everything; manages POs, vendors and users |
| Vendor | Only their own vendor's POs, including delivered/cancelled history |
| Receiving | POs that have at least one shipment |

A PO the user may not see returns **404**, so its existence is not revealed.
