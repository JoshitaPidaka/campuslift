# Put CampusLift online

About 30–40 minutes, all in your browser. Keys go straight into each dashboard; nobody else needs to see them.

You will end up with:

- **yourname.com**: the website (Vercel)
- **API**: the backend (Render)
- **Database, login emails and document storage**: Supabase

Below, replace `yourname.com` with your domain and `you@gmail.com` with your own email.

---

## 1. Supabase: database and login emails

1. supabase.com → **New project**. Name `campuslift`. Region **South Asia (Mumbai)**. Choose a strong database password and save it in your password manager.
2. When it's ready, click **Connect** (top bar) → **Session pooler**. Copy the URI. Make two edits:
   - Change `postgresql://` to `postgresql+asyncpg://`.
   - Put your database password where it says `[YOUR-PASSWORD]`.

   This is your **DATABASE URL**.
3. **Project Settings → API Keys → Legacy API keys.** Copy the `anon` key and the `service_role` key. Keep the service_role key secret.
   - **Project Settings → Data API** shows the **Project URL**, like `https://abcd1234.supabase.co`.
4. **Authentication → Sign In / Providers → Email.** Keep Email on. Set **Email OTP Length** to `6`.
5. **Authentication → Emails → Templates → Magic Link.** Replace the body with:

   ```html
   <h2>Your CampusLift code</h2>
   <p>Enter this code to log in: <strong>{{ .Token }}</strong></p>
   <p>It expires in 1 hour. If you didn't ask for it, ignore this email.</p>
   ```

6. **Authentication → Emails → SMTP Settings.** Turn on custom SMTP. Supabase's built-in sender only mails your own team, so real users need this. Choose one:
   - **Resend** (best with your .com):
     1. At resend.com, add your domain and add the DNS records it shows.
     2. Create an API key.
     3. Enter host `smtp.resend.com`, port `465`, username `resend`, password = the Resend API key, sender `login@yourname.com`.
   - **Gmail** (no domain needed, about 500 emails a day):
     1. Create an App Password at myaccount.google.com/apppasswords (this needs 2-Step Verification on).
     2. Enter host `smtp.gmail.com`, port `587`, username `you@gmail.com`, password = the App Password, sender `you@gmail.com`.
7. **Authentication → Rate Limits.** Set emails per hour to `100`.
8. **Authentication → URL Configuration.** Set Site URL to `https://yourname.com`.

## 2. Render: the API

1. render.com → **New → Blueprint** → connect GitHub and pick `JoshitaPidaka/campuslift`. It reads `render.yaml`.
2. Fill in the values it asks for:

   | Key | Value |
   | --- | --- |
   | `CL_DATABASE_URL` | the DATABASE URL from step 1.2 |
   | `CL_SUPABASE_URL` | the Project URL |
   | `CL_SUPABASE_ANON_KEY` | the anon key |
   | `CL_SUPABASE_SERVICE_KEY` | the service_role key |
   | `CL_ADMIN_EMAILS` | `you@gmail.com` (everyone who may approve driver documents, comma separated) |
   | `CL_CORS_ORIGINS` | `https://yourname.com,https://www.yourname.com` |

3. Choose a plan: **Starter ($7/month)** stays awake. **Free** sleeps after 15 minutes, so the next visitor waits about a minute.
4. Deploy. Open `https://campuslift-api.onrender.com/api/health`. It should say `"env":"production"`.

   If it fails to start, the log line starting `Not starting in production. Fix:` names what is missing.

## 3. Vercel: the website

1. vercel.com → **Add New → Project** → import `JoshitaPidaka/campuslift`. Framework: Next.js (detected).
2. Environment variables:

   | Key | Value |
   | --- | --- |
   | `NEXT_PUBLIC_API_URL` | `https://campuslift-api.onrender.com` (or `https://api.yourname.com` after step 4) |
   | `NEXT_PUBLIC_CONTACT_EMAIL` | the support address to show in the footer, e.g. `help@yourname.com` |

3. Deploy.

## 4. Your .com

1. **Vercel → Project → Settings → Domains** → add `yourname.com` and `www.yourname.com`.
   - Bought it on Vercel? Nothing more to do.
   - Bought it elsewhere? Add the records Vercel shows at your registrar: usually an `A` record for `@` → `76.76.21.21` and a `CNAME` for `www` → `cname.vercel-dns.com`.
2. Optional, for a tidy API address:
   1. **Render → campuslift-api → Settings → Custom Domains** → `api.yourname.com`, and add the `CNAME` it shows.
   2. Then set `NEXT_PUBLIC_API_URL=https://api.yourname.com` in Vercel and redeploy.

## 5. Check it

1. Open `https://yourname.com` → **Log in** with your email. The 6-digit code should arrive by email.
2. Because your email is in `CL_ADMIN_EMAILS`, you can open `/app/admin`.
3. Offer a ride: upload a licence and RC, approve them in `/app/admin`, then publish.
4. Find that ride from a second account and book it.

## Later

- **DigiLocker:** once your API Setu partner account is approved, set `CL_DIGILOCKER_MODE=live` plus `CL_DIGILOCKER_CLIENT_ID`, `CL_DIGILOCKER_CLIENT_SECRET` and `CL_DIGILOCKER_REDIRECT_URI=https://yourname.com/verify/digilocker/callback` on Render. Until then, drivers upload documents and admins approve them.
- **College emails only:** set `CL_ALLOWED_EMAIL_DOMAIN=vitapstudent.ac.in` on Render.
- **Policies:** have a lawyer review the pages under `/legal` for your registered business.
