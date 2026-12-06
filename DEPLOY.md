# Put CampusLift online

Everything runs on free plans:

- **Website**: Vercel project `campuslift` (this folder)
- **API**: Vercel project `campuslift-api` (root directory `api`, Mumbai region)
- **Database and login emails**: Supabase

The website forwards `/api/*` to the API project, so the browser only ever talks to one address.
Live updates (ride accepted, driver's position) are fetched every few seconds, because Vercel
functions can't keep WebSockets open.

---

## 1. Supabase

1. Create a project (region **South Asia (Mumbai)**).
2. Create a database login just for the API. In **SQL Editor**, with your own strong password:

   ```sql
   create role campuslift_api with login password 'CHOOSE-A-LONG-PASSWORD' connection limit 40;
   grant usage, create on schema public to campuslift_api;
   ```

   The API creates its tables on first start, owned by this role, with row-level security on,
   so Supabase's public Data API can't read them.
3. **Connect → Transaction pooler**. Note the host, e.g. `aws-1-ap-south-1.pooler.supabase.com`. Your DATABASE URL is:

   ```
   postgresql+asyncpg://campuslift_api.<project-ref>:<password>@<pooler-host>:6543/postgres
   ```

4. **Authentication → Sign In / Providers → Email**: keep Email on, **Email OTP Length** `6`.
5. **Authentication → Emails → Templates**: in both **Magic Link** and **Confirm signup**, replace the body with:

   ```html
   <h2>Your CampusLift code</h2>
   <p>Enter this code to log in: <strong>{{ .Token }}</strong></p>
   <p>It expires in 1 hour. If you didn't ask for it, ignore this email.</p>
   ```

6. **Authentication → Emails → SMTP Settings**: Supabase's built-in sender only mails your own team, so real users need custom SMTP.
   - **Gmail** (free, about 500 emails a day):
     1. Create an App Password at myaccount.google.com/apppasswords (needs 2-Step Verification on).
     2. Enter host `smtp.gmail.com`, port `587`, username = your Gmail, password = the App Password, sender = your Gmail, sender name `CampusLift`.
   - **Resend** (once you own a domain): host `smtp.resend.com`, port `465`, username `resend`, password = Resend API key, sender `login@yourdomain.com`.
7. **Authentication → Rate Limits**: emails per hour `100`.

## 2. Vercel: the API

From the `api` folder:

```bash
vercel link --project campuslift-api
```

Set these environment variables (Production):

| Key | Value |
| --- | --- |
| `CL_ENV` | `production` |
| `CL_DATABASE_URL` | the DATABASE URL from step 1.3 |
| `CL_AUTH_MODE` | `supabase` |
| `CL_SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| `CL_SUPABASE_ANON_KEY` | Project Settings → API Keys → `anon` |
| `CL_JWT_SECRET` | a random string of 32+ characters |
| `CL_ADMIN_EMAILS` | who may approve driver documents, comma separated |
| `CL_DIGILOCKER_MODE` | `off` |
| `CL_SEED_DEMO` | `false` |

Then `vercel deploy --prod`. Open `https://campuslift-api.vercel.app/api/health`: it should show
`"env":"production"`, `"database":"ok"` and an empty `problems` list.

Uploaded licences and RCs are stored in the database. To use Supabase Storage instead, also set
`CL_SUPABASE_SERVICE_KEY` (the `service_role` key).

### AI check of uploaded documents (optional)

An AI model reads each uploaded licence, RC, insurance or college ID first. It tells the student at
once about a blurry photo or the wrong document, and leaves you a summary, the fields it read and a
pass/fail list in `/app/admin`. It never approves or rejects anything: you still decide. Until it is
switched on, uploads go straight to your review as before.

**Free, no card: Cloudflare Workers AI** (what production is set up for)

It uses Meta's Llama 4 Scout on Cloudflare. The free plan gives a daily allowance (10,000
"neurons"; by our estimate around 50 documents a day) and never charges: past the allowance, checks fail until it
resets at 00:00 UTC (5:30 am in India), and you review those uploads by hand. Cloudflare doesn't
train on what you send.

1. Sign up at dash.cloudflare.com (free plan, no card).
2. Go to **AI → Workers AI → Use REST API**. Copy the **Account ID** and select **Create a Workers
   AI API Token**, then copy the token. It's shown only once.
3. Vercel → `campuslift-api` → Settings → Environment Variables (Production):
   - `CL_CLOUDFLARE_ACCOUNT_ID` = the account ID
   - `CL_CLOUDFLARE_API_TOKEN` = the token (mark it Sensitive)
4. Redeploy `campuslift-api`. With `CL_SCREENING` unset or `auto`, the check switches itself on.
   `/api/health` shows `"ai_check": {"provider": "cloudflare", "auth": "token"}`.

Photos are shrunk to 1600 px before they're sent. For PDFs, the first page is turned into a picture
and any text inside the PDF goes along with it. `CL_SCREENING_MODEL` can name another Workers AI
model that reads images (for example `@cf/mistralai/mistral-small-3.1-24b-instruct`).

**Other options:**

- **Gemini on Vercel AI Gateway:** free monthly credit, but Vercel needs a card on file first
  (Vercel → AI Gateway → add a card; the free credit isn't charged). Set `CL_SCREENING` = `gateway`
  and `CL_SCREENING_MODEL` = `google/gemini-2.5-flash`. There's no key to copy: on Vercel, the
  project signs in with its own token.
- **Claude** reads documents more carefully but isn't free. On the gateway, buy credits and set
  `CL_SCREENING` = `gateway` with no `CL_SCREENING_MODEL`. With an Anthropic API key, set
  `CL_ANTHROPIC_API_KEY` (Sensitive). Claude Opus 5.5 costs roughly 3 to 7 US cents a document;
  `anthropic/claude-haiku-5.5` (or `claude-haiku-5-5` with a key) is well under a cent.

Don't use Google AI Studio's free Gemini key: its terms say not to send personal information to
the free service, and licences are personal information. If you switch provider, update the AI
sentence in the privacy notice (`data/legal.ts`).

Each document is checked at most 5 times a day and 200 checks a day in total
(`CL_SCREENING_RUNS_PER_DOCUMENT`, `CL_SCREENING_RUNS_PER_DAY`); **Run again** in the admin page
ignores the limits. Set `CL_SCREENING=off` to stop it.

### Checking licences and RCs on Parivahan

The admin page has a **Check on Parivahan** box for each driving licence and RC. It links to the
government's lookup and gives you the number (and, for licences, the date of birth) the AI read, with
copy buttons. **Mark verified** stays off until you tick "I looked this up on Parivahan and it
matches". If the AI check is off or couldn't read the document, type the details from the file.

- Driving licence: parivahan.gov.in → licence status page (licence number + date of birth). Compare
  the name and valid-till date, and check that MCWG or MCWOG is listed.
- RC: parivahan.gov.in → Informational Services → Know Your Vehicle Details (sign in with a mobile
  OTP), or the mParivahan app. Compare the model, the registration validity and the owner's name
  (partly hidden).

After you verify or send back a document, the API deletes the full number and date of birth from the
AI's notes and keeps the last four characters.

## 3. Vercel: the website

From the project root:

```bash
vercel link --project campuslift
```

| Key | Value |
| --- | --- |
| `API_URL` | `https://campuslift-api.vercel.app` |
| `NEXT_PUBLIC_LIVE` | `poll` |
| `NEXT_PUBLIC_CONTACT_EMAIL` | optional: a support address for the footer |

Then `vercel deploy --prod`.

## 4. Your .com

**Vercel → campuslift → Settings → Domains** → add `yourname.com` and `www.yourname.com`.

- Bought it on Vercel? Nothing more to do.
- Bought it elsewhere? At your registrar, add an `A` record for `@` → `76.76.21.21` and a `CNAME` for `www` → `cname.vercel-dns.com`.

Nothing else changes: the API stays behind the website's `/api`.

## 5. Check it

1. Open the site → **Log in** with your email. The 6-digit code arrives by email.
2. Your email is in `CL_ADMIN_EMAILS`, so `/app/admin` opens.
3. Offer a ride: upload a licence and RC, approve them in `/app/admin`, then publish.
4. From a second account, find that ride and book it.

## Later

- **DigiLocker**: once your API Setu partner account is approved, set `CL_DIGILOCKER_MODE=live`, `CL_DIGILOCKER_CLIENT_ID`, `CL_DIGILOCKER_CLIENT_SECRET` and `CL_DIGILOCKER_REDIRECT_URI=https://yourname.com/verify/digilocker/callback` on the API project.
- **College emails only**: `CL_ALLOWED_EMAIL_DOMAIN=vitapstudent.ac.in` on the API project.
- **A long-running server instead** (instant WebSocket updates): `render.yaml` deploys the API to Render; then set `API_URL` to it and remove `NEXT_PUBLIC_LIVE`.
- **Policies**: have a lawyer review the pages under `/legal` for your registered business.
