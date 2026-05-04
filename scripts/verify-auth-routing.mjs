/**
 * HTTP smoke: post-login redirect + HQ/chapter cross-redirect + no-membership banner URL.
 *
 * Proves Next.js Route Handler cookies + middleware session continuity for seeded users.
 * Does NOT replace OAuth PKCE in the browser (manual).
 *
 * Requires:
 *   - `npm run dev` running
 *   - `APP_BASE_URL` (e.g. http://localhost:3000)
 *   - `npm run seed:dev` applied to the same Supabase project as the app
 *
 * Usage: node --env-file=.env scripts/verify-auth-routing.mjs
 *
 * Exit: 0 = pass, 1 = assertion failed, 2 = missing prerequisites / connection error
 */
import { DEV_PASSWORD } from "./seed-constants.mjs";

const baseRaw = process.env.APP_BASE_URL?.trim();
if (!baseRaw) {
  console.log("SKIP: APP_BASE_URL not set — HTTP auth routing smoke not run.");
  console.log("Set APP_BASE_URL=http://localhost:3000 and start `npm run dev`, then re-run.");
  process.exit(0);
}

const base = baseRaw.replace(/\/$/, "");

function fail(msg) {
  console.error(`FAIL: ${msg}`);
  process.exit(1);
}

function ok(label) {
  console.log(`OK: ${label}`);
}

/** Merge Cookie request header with Set-Cookie response lines (name=value only). */
function absorbSetCookies(cookieHeader, setCookieArray) {
  const map = new Map();
  if (cookieHeader) {
    for (const part of cookieHeader.split(/;\s*/)) {
      const i = part.indexOf("=");
      if (i > 0) map.set(part.slice(0, i).trim(), part.slice(i + 1));
    }
  }
  for (const sc of setCookieArray) {
    const first = sc.split(";")[0].trim();
    const i = first.indexOf("=");
    if (i > 0) {
      const name = first.slice(0, i);
      const value = first.slice(i + 1);
      if (value === "" || /max-age=0/i.test(sc)) {
        map.delete(name);
      } else {
        map.set(name, value);
      }
    }
  }
  return [...map.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
}

async function fetchFollow(initialUrl, options = {}) {
  const max = 20;
  let url = initialUrl;
  let cookieHeader = options.initialCookies ?? "";
  const method = options.method ?? "GET";
  const body = options.body;
  const contentType = options.contentType;

  for (let hop = 0; hop < max; hop++) {
    const headers = { ...options.headers, ...(cookieHeader ? { Cookie: cookieHeader } : {}) };
    if (contentType) headers["Content-Type"] = contentType;

    const res = await fetch(url, { method, headers, body, redirect: "manual" });

    const setCookies = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
    cookieHeader = absorbSetCookies(cookieHeader, setCookies);

    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc) fail(`redirect without Location from ${url}`);
      url = new URL(loc, url).href;
      continue;
    }

    return { res, finalUrl: url, cookieHeader };
  }
  fail(`too many redirects from ${initialUrl}`);
}

async function signInForm(email) {
  const body = new URLSearchParams({ email, password: DEV_PASSWORD });
  return fetchFollow(`${base}/api/auth/sign-in`, {
    method: "POST",
    body,
    contentType: "application/x-www-form-urlencoded"
  });
}

function pathOf(u) {
  try {
    return new URL(u).pathname + new URL(u).search;
  } catch {
    return u;
  }
}

async function main() {
  let ping;
  try {
    ping = await fetch(`${base}/`, { redirect: "manual" });
  } catch (e) {
    console.error(`FAIL: cannot reach ${base} — is \`npm run dev\` running? (${e.message})`);
    process.exit(2);
  }
  if (!ping.ok && ping.status !== 302 && ping.status !== 200) {
    console.warn(`WARN: GET / returned status ${ping.status}`);
  }

  // 1–2: post-login destinations
  {
    const { finalUrl } = await signInForm("dev+hq_admin@coalition.test");
    if (!pathOf(finalUrl).startsWith("/hq")) {
      fail(`hq_admin sign-in expected landing under /hq, got ${finalUrl}`);
    }
    ok("hq_admin POST sign-in → /hq");
  }
  {
    const { finalUrl } = await signInForm("dev+chapter_head@coalition.test");
    if (!pathOf(finalUrl).startsWith("/chapter")) {
      fail(`chapter_head sign-in expected landing under /chapter, got ${finalUrl}`);
    }
    ok("chapter_head POST sign-in → /chapter");
  }
  // 3: finance_admin → HQ (has HQ role, no chapter dashboard perm; still lands /hq)
  {
    const { finalUrl } = await signInForm("dev+finance@coalition.test");
    if (!pathOf(finalUrl).startsWith("/hq")) {
      fail(`finance_admin sign-in expected /hq, got ${finalUrl}`);
    }
    ok("finance_admin POST sign-in → /hq");
  }

  // 6: no active membership
  {
    const { finalUrl } = await signInForm("dev+inactive_membership@coalition.test");
    const p = pathOf(finalUrl);
    if (!p.startsWith("/") || !p.includes("needs_membership=1")) {
      fail(`inactive_membership expected /?…needs_membership=1…, got ${finalUrl}`);
    }
    ok("inactive_membership sign-in → /?signed_in=1&needs_membership=1");
  }

  // 4: finance session → GET /chapter → should end on /hq (HQ role, no chapter dashboard)
  {
    const { cookieHeader } = await signInForm("dev+finance@coalition.test");
    const { finalUrl } = await fetchFollow(`${base}/chapter`, { initialCookies: cookieHeader });
    if (!pathOf(finalUrl).startsWith("/hq")) {
      fail(`finance GET /chapter should finish on /hq, got ${finalUrl}`);
    }
    ok("finance_admin GET /chapter → /hq (cross-redirect)");
  }

  // 5: chapter_head → GET /hq → /chapter
  {
    const { cookieHeader } = await signInForm("dev+chapter_head@coalition.test");
    const { finalUrl } = await fetchFollow(`${base}/hq`, { initialCookies: cookieHeader });
    if (!pathOf(finalUrl).startsWith("/chapter")) {
      fail(`chapter_head GET /hq should finish on /chapter, got ${finalUrl}`);
    }
    ok("chapter_head GET /hq → /chapter (cross-redirect)");
  }

  // 10: session continuity — cookies from sign-in must satisfy middleware on protected API
  {
    const { cookieHeader, finalUrl } = await signInForm("dev+hq_admin@coalition.test");
    if (!pathOf(finalUrl).startsWith("/hq")) fail(`continuity: expected /hq, got ${finalUrl}`);
    const api = await fetch(`${base}/api/hq/chapters`, {
      headers: { Cookie: cookieHeader, Accept: "application/json" }
    });
    if (api.status === 401) {
      fail("session lost: GET /api/hq/chapters returned 401 after sign-in (middleware rejected cookies)");
    }
    ok("session cookies accepted by middleware (GET /api/hq/chapters not 401)");
  }

  console.log("");
  console.log("Auth routing HTTP smoke passed.");
  console.log("OAuth / magic link: still verify manually in a browser (see docs/AUTH_VERIFICATION_MATRIX.md).");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
