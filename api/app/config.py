"""Runtime settings, read from the environment (or api/.env)."""

import os
from functools import lru_cache
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


DEFAULT_SECRET = "dev-only-change-me-please-32-bytes-min"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_prefix="CL_", extra="ignore")

    # "production" refuses unsafe settings at start-up: default secrets, on-screen login
    # codes, the DigiLocker practice screen and sample rides.
    env: Literal["development", "production"] = "development"

    # Database: local Postgres in development, Supabase Postgres in production
    # (use the pooler connection string from Supabase > Project settings > Database).
    database_url: str = "postgresql+asyncpg://campuslift:campuslift@localhost:5432/campuslift"

    # Auth: "dev" issues email codes itself (code is logged and returned to the UI);
    # "supabase" trusts Supabase Auth sessions and verifies them against the project.
    auth_mode: Literal["dev", "supabase"] = "dev"
    supabase_url: str = ""
    supabase_anon_key: str = ""
    # Service key: server-only, used for the private document bucket in Supabase Storage.
    supabase_service_key: str = ""
    jwt_secret: str = DEFAULT_SECRET
    session_days: int = 30
    allowed_email_domain: str = ""  # e.g. "yourcollege.ac.in" to restrict sign-up
    admin_emails: str = ""  # comma separated; these accounts can review documents

    # Login emails in dev mode. With a Resend key the code is emailed; without one it is
    # logged and shown on screen so the flow can be tried locally.
    resend_api_key: str = ""
    mail_from: str = "CampusLift <login@campuslift.app>"

    # Riders can book before their college ID is checked; drivers see the badge either way.
    require_rider_verification: bool = False
    timezone: str = "Asia/Kolkata"

    # DigiLocker via API Setu. "off": drivers upload documents for admin review (use this until
    # the partner account is approved); "sandbox": practice consent screen, development only.
    digilocker_mode: Literal["off", "sandbox", "live"] = "sandbox"
    digilocker_client_id: str = ""
    digilocker_client_secret: str = ""
    digilocker_redirect_uri: str = "http://localhost:3000/verify/digilocker/callback"
    digilocker_base: str = "https://digilocker.meripehchaan.gov.in/public/oauth2"

    # Maps. With a Google Maps browser key the website searches places, names locations and draws
    # its maps with Google (in the browser, so the key must be restricted to the site's address).
    # Without one it uses the free stack below: Nominatim for places, OSRM for routes.
    google_maps_key: str = ""
    # Google gives 70,000 free a month for each kind of call in India. The website counts its own
    # calls and goes back to the free maps for the rest of the month once a kind reaches this.
    google_monthly_cap: int = 60000
    # Ola Maps (Krutrim): place search and location names from Ola, called from this server so the
    # key stays private. Ola gives 100,000 free calls a month for each API and needs no card while
    # usage stays inside that. The API counts its own Ola calls and uses the free stack for the rest
    # of the month (India time) once a kind of call reaches ola_monthly_cap.
    ola_maps_key: str = ""
    ola_monthly_cap: int = 90000
    ola_url: str = "https://api.olamaps.io/places/v1"
    # "auto": Ola when its key is set, else Google when its key is set, else the free stack.
    maps_provider: Literal["auto", "google", "ola", "free"] = "auto"
    nominatim_url: str = "https://nominatim.openstreetmap.org"
    osrm_url: str = "https://router.project-osrm.org"
    http_user_agent: str = "CampusLift/1.0 (student bike ride sharing)"

    # Where uploaded documents go. "auto": Supabase Storage when the service key is set, else the
    # database on a server without a disk of its own (Vercel, production), else storage_dir.
    storage: Literal["auto", "local", "db", "supabase"] = "auto"

    # An AI model takes a first look at each uploaded document; an admin still decides. "auto": the
    # Anthropic API when CL_ANTHROPIC_API_KEY is set, else Cloudflare Workers AI (free daily
    # allowance, no card) when CL_CLOUDFLARE_ACCOUNT_ID and CL_CLOUDFLARE_API_TOKEN are set, else off.
    # "gateway": Vercel AI Gateway; on Vercel the project's own OIDC token signs in.
    screening: Literal["auto", "off", "anthropic", "gateway", "cloudflare"] = "auto"
    anthropic_api_key: str = ""
    cloudflare_account_id: str = ""
    cloudflare_api_token: str = ""
    screening_model: str = ""  # empty: the provider's default in screening.MODEL
    screening_runs_per_document: int = 5  # a day, so a student re-uploading can't run up the bill
    screening_runs_per_day: int = 200  # across everyone

    storage_dir: str = "storage"
    cors_origins: str = "http://localhost:3000"
    seed_demo: bool = True

    @property
    def is_production(self) -> bool:
        return self.env == "production"

    @property
    def serverless(self) -> bool:
        """Running as short-lived functions (Vercel): no WebSockets, no disk, no long-lived pool."""
        return bool(os.environ.get("VERCEL"))

    def production_problems(self) -> list[str]:
        """Settings that would make a public deployment unsafe."""
        problems = []
        if self.jwt_secret == DEFAULT_SECRET or len(self.jwt_secret) < 32:
            problems.append("set CL_JWT_SECRET to a random string of 32+ characters")
        if self.auth_mode == "dev" and not self.resend_api_key:
            problems.append("send login emails: CL_AUTH_MODE=supabase, or CL_RESEND_API_KEY")
        if self.auth_mode == "supabase" and not (self.supabase_url and self.supabase_anon_key):
            problems.append("set CL_SUPABASE_URL and CL_SUPABASE_ANON_KEY")
        if self.digilocker_mode == "sandbox":
            problems.append("CL_DIGILOCKER_MODE must be off or live")
        if not self.admin_list:
            problems.append("set CL_ADMIN_EMAILS so someone can review documents")
        return problems

    @property
    def maps(self) -> Literal["google", "ola", "free"]:
        if self.maps_provider != "auto":
            return self.maps_provider
        if self.ola_maps_key.strip():
            return "ola"
        return "google" if self.google_maps_key.strip() else "free"

    @property
    def site_origin(self) -> str:
        """The public website's address: the first https origin allowed to call the API."""
        return next((o.strip() for o in self.cors_origins.split(",") if o.strip().startswith("https://")), "")

    @property
    def screening_provider(self) -> Literal["off", "anthropic", "gateway", "cloudflare"]:
        if self.screening == "auto":
            if self.anthropic_api_key:
                return "anthropic"
            if self.cloudflare_account_id and self.cloudflare_api_token:
                return "cloudflare"
            return "off"
        return self.screening

    @property
    def admin_list(self) -> set[str]:
        return {e.strip().lower() for e in self.admin_emails.split(",") if e.strip()}


@lru_cache
def get_settings() -> Settings:
    return Settings()
