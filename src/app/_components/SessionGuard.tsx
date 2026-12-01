"use client";

import { useEffect } from "react";

// Login and password reset legitimately answer 401/4xx, so they must not trigger a redirect.
const IGNORED = ["/api/session", "/api/password-reset"];

function pathOf(input: RequestInfo | URL): string | null {
  try {
    const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(raw, window.location.origin);
    return url.origin === window.location.origin ? url.pathname : null;
  } catch {
    return null;
  }
}

// If any API call is rejected as unauthenticated (for example the account was deleted while the
// user was signed in), drop the session cookie and send the user back to the login page.
export function SessionGuard() {
  useEffect(() => {
    const originalFetch = window.fetch;
    let redirecting = false;

    window.fetch = async (...args: Parameters<typeof fetch>) => {
      const response = await originalFetch(...args);
      const path = pathOf(args[0]);
      if (
        response.status === 401 &&
        !redirecting &&
        path?.startsWith("/api/") &&
        !IGNORED.includes(path) &&
        window.location.pathname !== "/"
      ) {
        redirecting = true;
        await originalFetch("/api/session", { method: "DELETE" }).catch(() => {});
        // Full reload on purpose: it drops stale client state along with the dead session.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign(`${window.location.origin}/`);
      }
      return response;
    };

    return () => {
      window.fetch = originalFetch;
    };
  }, []);

  return null;
}
