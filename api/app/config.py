"""Runtime settings, read from the environment (or api/.env)."""

from functools import lru_cache
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_prefix="CL_", extra="ignore")

    # Database: local Postgres in development, Supabase Postgres in production
    # (use the pooler connection string from Supabase > Project settings > Database).
    database_url: str = "postgresql+asyncpg://campuslift:campuslift@localhost:5432/campuslift"

    # Auth: "dev" issues email codes itself (code is logged and returned to the UI);
    # "supabase" trusts Supabase Auth sessions and verifies them against the project.
    auth_mode: Literal["dev", "supabase"] = "dev"
    supabase_url: str = ""
    supabase_anon_key: str = ""
    jwt_secret: str = "dev-only-change-me-please-32-bytes-min"
    session_days: int = 30
    allowed_email_domain: str = ""  # e.g. "vitapstudent.ac.in" to restrict sign-up
    admin_emails: str = ""  # comma separated; these accounts can review documents

    # Login emails in dev mode. With a Resend key the code is emailed; without one it is
    # logged and shown on screen so the flow can be tried locally.
    resend_api_key: str = ""
    mail_from: str = "CampusLift <login@campuslift.app>"

    # Riders can book before their college ID is checked; drivers see the badge either way.
    require_rider_verification: bool = False
    timezone: str = "Asia/Kolkata"

    # DigiLocker via API Setu. "sandbox" simulates the consent screen and issued documents.
    digilocker_mode: Literal["sandbox", "live"] = "sandbox"
    digilocker_client_id: str = ""
    digilocker_client_secret: str = ""
    digilocker_redirect_uri: str = "http://localhost:3000/verify/digilocker/callback"
    digilocker_base: str = "https://digilocker.meripehchaan.gov.in/public/oauth2"

    # Maps (free stack). Google can replace these behind the same endpoints later.
    nominatim_url: str = "https://nominatim.openstreetmap.org"
    osrm_url: str = "https://router.project-osrm.org"
    http_user_agent: str = "CampusLift/0.1 (student ride sharing pilot)"

    storage_dir: str = "storage"
    cors_origins: str = "http://localhost:3000"
    seed_demo: bool = True

    @property
    def admin_list(self) -> set[str]:
        return {e.strip().lower() for e in self.admin_emails.split(",") if e.strip()}


@lru_cache
def get_settings() -> Settings:
    return Settings()
