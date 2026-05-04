import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";
import { loadUserContextFromSupabaseClient } from "@/lib/auth/context";
import {
  applyCookies,
  isSafeInternalNextPath,
  mergeCookieSets,
  type CookieToSet
} from "@/lib/auth/httpCookies";
import { resolvePostLoginRedirectPath } from "@/lib/auth/postLoginRedirect";
import { getEnv } from "@/lib/validation/env";

function yieldToAuthStorage(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

/**
 * OAuth / magic-link PKCE callback — configure the same URL in Supabase Dashboard → Auth → URL config.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const nextParam = searchParams.get("next");

  if (!code) {
    return NextResponse.redirect(new URL("/login?error=missing_code", origin), 303);
  }

  const env = getEnv();
  let sessionCookies: CookieToSet[] = [];

  const supabase = createServerClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: CookieToSet[]) {
        sessionCookies = mergeCookieSets(sessionCookies, cookiesToSet);
      }
    }
  });

  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    return NextResponse.redirect(
      new URL(`/login?error=${encodeURIComponent(error.message)}`, origin),
      303
    );
  }

  await supabase.auth.getSession();
  await yieldToAuthStorage();

  const ctx = await loadUserContextFromSupabaseClient(supabase);
  const smartPath = resolvePostLoginRedirectPath(ctx);
  const destination =
    nextParam && isSafeInternalNextPath(nextParam) ? nextParam : smartPath;

  const res = NextResponse.redirect(new URL(destination, origin), 302);
  applyCookies(res, sessionCookies);
  return res;
}
