# CampusLift

Shared bike rides for students, made for VIT-AP University, Amaravati.

- `app/`, `components/`, `lib/`: the website (Next.js 16, Tailwind 4, Motion, MapLibre with free OpenFreeMap tiles; place search from Ola Maps when `CL_OLA_MAPS_KEY` is set, else OpenStreetMap; Google Maps optional)
- `api/`: the backend (FastAPI, async SQLAlchemy and Postgres; works with Supabase or a local Postgres)

## Run it on your computer

You need Node 20.9 or newer, Python 3.10 or newer, and a Postgres database (a free Supabase project, Docker, or a local install).

### 1. The database

**Option A: Supabase (free).** Create a project at supabase.com. Open Project settings → Database → Connection string → Session pooler, and copy the URI. Change `postgresql://` to `postgresql+asyncpg://`.

**Option B: Docker.**

```bash
docker run -d --name campuslift-db -e POSTGRES_USER=campuslift -e POSTGRES_PASSWORD=campuslift -e POSTGRES_DB=campuslift -p 5432:5432 postgres:16
```

### 2. The backend (port 8000)

```bash
cd api
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env             # then edit .env: set CL_DATABASE_URL, CL_JWT_SECRET and CL_ADMIN_EMAILS
uvicorn app.main:app --reload --port 8000
```

Tables are created on first start, and six sample rides (marked "Sample") are added so search has something to show. Turn the samples off with `CL_SEED_DEMO=false`.

API docs: http://localhost:8000/api/docs

### 3. The website (port 3000)

In a second terminal, from the project root:

```bash
npm install
npm run dev
```

Open http://localhost:3000. The site forwards `/api/*` to the backend on port 8000.

## Trying it out

- **Log in** with any email. In dev mode the 6-digit code appears on screen as "Test mode". To email real codes, set `CL_RESEND_API_KEY`.
- **Offer a ride**: verify first on the DigiLocker practice screen (sandbox mode, no real DigiLocker account involved), add your bike, then publish.
- **Find a ride**: the sample drivers accept within a few seconds and move along their route, so you can try the live map, pickup code, check-out and rating.
- **Admin**: put your email in `CL_ADMIN_EMAILS` to open the admin console at `/admin`: figures, document review, reports, pickup zones and members.

## Going live

Step-by-step for Supabase, Render, Vercel and your .com domain: [DEPLOY.md](DEPLOY.md).

| What | Setting |
| --- | --- |
| Supabase database | `CL_DATABASE_URL` = session-pooler URI with `+asyncpg` |
| Supabase email login | `CL_AUTH_MODE=supabase`, `CL_SUPABASE_URL`, `CL_SUPABASE_ANON_KEY`. In Supabase, add `{{ .Token }}` to the Magic Link email template, keep the code length at 6, and set up custom SMTP (the built-in sender has tight limits). |
| College emails only | `CL_ALLOWED_EMAIL_DOMAIN=yourcollege.ac.in` |
| Real DigiLocker | Once the API Setu partner account is approved: `CL_DIGILOCKER_MODE=live`, client id, secret, redirect URI |
| Separate API host | `API_URL` for the website build; `NEXT_PUBLIC_WS_URL` for live updates |

Never commit `api/.env`.

The policy pages under `/legal` are plain-language policies. Have a lawyer review them for your registered business.
