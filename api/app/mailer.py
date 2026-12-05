"""Sends the login code with Resend when a key is configured."""

import logging

import httpx

from .config import get_settings

log = logging.getLogger("campuslift.mail")


def _html(code: str) -> str:
    return f"""
<div style="font-family:Manrope,Segoe UI,Arial,sans-serif;background:#131a2c;padding:40px 0">
  <div style="max-width:440px;margin:0 auto;background:#f4eee7;border-radius:20px;padding:36px">
    <p style="margin:0 0 4px;color:#3b2a22;font-size:14px;font-weight:700">CampusLift</p>
    <h1 style="margin:0 0 20px;color:#131a2c;font-size:24px">Your login code</h1>
    <p style="margin:0 0 8px;font-size:36px;letter-spacing:10px;font-weight:800;color:#131a2c">{code}</p>
    <p style="margin:20px 0 0;color:#4b372d;font-size:14px;line-height:1.5">
      It works for 10 minutes. If you did not ask for it, you can ignore this email.
    </p>
  </div>
</div>"""


async def send_code(email: str, code: str) -> bool:
    """Returns True when the email went out, False when no mail provider is set up."""
    s = get_settings()
    if not s.resend_api_key:
        return False
    async with httpx.AsyncClient(timeout=10) as c:
        r = await c.post(
            "https://api.resend.com/emails",
            headers={"Authorization": f"Bearer {s.resend_api_key}"},
            json={"from": s.mail_from, "to": [email], "subject": f"{code} is your CampusLift code", "html": _html(code)},
        )
    if r.status_code >= 300:
        log.error("Resend refused the email: %s %s", r.status_code, r.text[:200])
        return False
    return True
