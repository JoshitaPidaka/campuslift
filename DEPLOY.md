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

### Ola Maps: accurate place search, no card (recommended)

Without a key, place search and the name shown for "Use my current location" come from
OpenStreetMap, which misses many shops, colleges and landmarks around Vijayawada and Guntur. With an
Ola Maps key, the API asks Ola instead. Ola's data is built for Indian addresses and landmarks. The
maps themselves stay the free OpenFreeMap maps, and routes still come from OSRM.

Ola gives **100,000 free calls a month for each API** and needs no card or prepaid credit while
usage stays inside that. The API counts its own Ola calls (table `map_usage`, kinds `ola_*`) and
uses OpenStreetMap for the rest of the month once a kind reaches `CL_OLA_MONTHLY_CAP` (90,000).
Only signed-in students use Ola, so nobody outside the app can use up the allowance.

1. Open [maps.olakrutrim.com](https://maps.olakrutrim.com) → **Get started** and sign in to Krutrim
   Cloud (phone or email).
2. **Ola Maps → Maps Credentials → Create credentials** → copy the **API key**. Leave the domain
   list empty: the key is used only by the API server and never reaches the browser.
3. **Vercel → campuslift-api → Settings → Environment Variables** → `CL_OLA_MAPS_KEY` = the key,
   for Production → redeploy the API.

Check: sign in, open **Find a ride** and search "Benz Circle". The results say "Results from Ola
Maps" underneath. If Ola refuses the key or is down, search quietly uses OpenStreetMap.

With an Ola key set, Ola is used even when a Google key is also set. To use Google instead, set
`CL_MAPS_PROVIDER=google`.

### Google Maps: alternative (needs a billing account)

Google has the widest place data, but a new billing account in India must be activated (with a
card and, for free-trial accounts, a prepayment) before any call works. With Google on, search,
location names and every map in the app use Google. (Google's terms don't allow its places on
another company's map, so the maps switch too.) Set `CL_MAPS_PROVIDER=google` if an Ola key is
also set.

1. [console.cloud.google.com/billing](https://console.cloud.google.com/billing) → create a billing
   account (country India, your details, a card). Google asks for a card, but each service has a
   free monthly allowance in India (70,000 calls), and the app stays under it (see below).
2. Open [shell.cloud.google.com](https://shell.cloud.google.com), paste all of
   `scripts/google-maps-setup.sh` and press Enter. It creates a project, links the billing
   account, turns on **Maps JavaScript API**, **Places API (New)** and **Geocoding API**, and makes
   a key that works only on `https://campuslift-weld.vercel.app` (and localhost) and only for those
   three services. It prints the key at the end.
   (By hand instead: enable the three APIs, create an API key under **Keys & Credentials**, and
   restrict it to those websites and those APIs.)
3. **Vercel → campuslift-api → Settings → Environment Variables** → `CL_GOOGLE_MAPS_KEY` = the key,
   for Production → redeploy the API.
4. Optional: **Billing → Budgets & alerts** → a ₹100 budget, so Google emails you if anything is
   ever charged.

**No bill by design:** the app counts its own Google calls each month (table `map_usage`) and
stops using Google for a kind of call once it reaches `CL_GOOGLE_MONTHLY_CAP` (60,000, below
Google's 70,000 free). It then uses the free maps until the month ends. Each kind is counted
separately: map loads, search typing, picked places and location names. When you add your own
domain, add it to the key's website list (**Keys & Credentials → campuslift-web**).

Check: open **Find a ride**. The map shows the Google logo in its corner, and searching "Benz
Circle" lists Google results with "Results from Google Maps" under them.

This key is a browser key: it is visible in the page by design, and the website restriction is what
stops anyone else using it. If Google refuses it (a missing restriction, billing off, an API not
enabled) the app quietly goes back to the free maps, so nothing breaks.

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

### The admin console: `/admin`

Anyone whose email is in `CL_ADMIN_EMAILS` gets an **Admin console** link in their avatar menu, or can
open `yoursite/admin` directly. Everyone else sees "Admins only". It has five pages:

- **Overview**: members, verified drivers and riders, open rides, bookings, documents waiting, open reports.
- **Documents**: the review queue (AI notes, the official-record check, Send back / Mark verified).
- **Reports**: what members send from the Safety centre. Change the status and write a reply; the
  member gets a notification with it.
- **Pickup zones**: tap the map to add a place, mark it Approved or Avoid. Approved zones are tagged on
  nearby pickup pins and listed in the Safety centre.
- **Members**: the newest 100, or search by name, email or mobile.

Money never passes through CampusLift: riders and drivers settle the cost share in cash or UPI, so
there is nothing to reconcile.

### Checking Aadhaar

Members upload the **masked** Aadhaar (only the last 4 digits printed) and type those 4 digits; the
API never stores more than the last 4, even if the AI reads a full number. On the Documents page, scan
the QR code on the file with UIDAI's Aadhaar QR Scanner app (or mAadhaar): the QR is signed by UIDAI and
shows the real name, photo, date of birth and gender. **Mark verified** stays off until you tick that you
did. The Aadhaar file is deleted as soon as you mark it verified.

### Checking licences and RCs on Parivahan

The Documents page has a **Check on Parivahan** box for each driving licence and RC. It links to the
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

Nothing else changes: the API stays behind the website's `/api`. If you use a Google Maps key, add
the new domain to the key's website list.

## 5. Check it

1. Open the site → **Log in** with your email. The 6-digit code arrives by email.
2. Your email is in `CL_ADMIN_EMAILS`, so `/admin` opens.
3. Offer a ride: upload your Aadhaar, licence and RC, approve them in `/admin/documents`, then publish.
4. From a second account, find that ride and book it.

## Later

- **DigiLocker**: once your API Setu partner account is approved, set `CL_DIGILOCKER_MODE=live`, `CL_DIGILOCKER_CLIENT_ID`, `CL_DIGILOCKER_CLIENT_SECRET` and `CL_DIGILOCKER_REDIRECT_URI=https://yourname.com/verify/digilocker/callback` on the API project.
- **Log in with a mobile number**: the Email / Mobile switch on the login page appears only once phone
  sign-in works. In Supabase → Authentication → Sign In / Providers, turn on **Phone** and connect an SMS
  provider (Twilio, MessageBird, Vonage or Textlocal). SMS is paid, and Indian numbers need a DLT-registered
  sender ID and template. The switch turns on by itself within about 5 minutes of Supabase reporting
  Phone as enabled; nothing to set on Vercel.
- **College emails only**: `CL_ALLOWED_EMAIL_DOMAIN=yourcollege.ac.in` on the API project.
- **A long-running server instead** (instant WebSocket updates): `render.yaml` deploys the API to Render; then set `API_URL` to it and remove `NEXT_PUBLIC_LIVE`.
- **Policies**: have a lawyer review the pages under `/legal` for your registered business.
