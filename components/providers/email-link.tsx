"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { api, setToken } from "@/lib/client/api";

/**
 * If the login email carries a link instead of the code, Supabase sends the person back to the
 * site as /#access_token=… . Swap that for a CampusLift session and continue on /auth, which
 * finishes the profile or goes straight to the app.
 */
export function EmailLinkLogin() {
  useEffect(() => {
    const hash = window.location.hash;
    if (!hash.includes("access_token=") && !hash.includes("error_code=")) return;
    const params = new URLSearchParams(hash.slice(1));
    history.replaceState(null, "", location.pathname + location.search);
    const accessToken = params.get("access_token");
    if (!accessToken) {
      location.replace("/auth?link=expired");
      return;
    }
    toast("Logging you in…");
    api<{ token: string }>("/auth/link", { body: { access_token: accessToken } })
      .then((r) => {
        setToken(r.token);
        location.replace("/auth");
      })
      .catch(() => location.replace("/auth?link=expired"));
  }, []);
  return null;
}
