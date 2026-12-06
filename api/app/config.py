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
    allowed_email_domain: str = ""  # e.g. "vitapstudent.ac.in" to restrict sign-up
    # Logging in with a code sent to this domain proves the person studies there, so their
    # student check is done without uploading an ID card. Empty turns this off.
    student_email_domain: str = "vitapstudent.ac.in"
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

    # Maps (free stack). Google can replace these behind the same endpoints later.
    nominatim_url: str = "https://nominatim.openstreetmap.org"
    osrm_url: str = "https://router.project-osrm.org"
    http_user_agent: str = "CampusLift/1.0 (student bike ride sharing)"

    # Where uploaded documents go. "auto": Supabase Storage when the service key is set, else the
    # database on a server without a disk of its own (Vercel, production), else storage_dir.
    storage: Literal["auto", "local", "db", "supabase"] = "auto"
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
    def admin_list(self) -> set[str]:
        return {e.strip().lower() for e in self.admin_emails.split(",") if e.strip()}


@lru_cache
def get_settings() -> Settings:
    return Settings()
