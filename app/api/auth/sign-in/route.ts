import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { loadUserContextFromSupabaseClient } from "@/lib/auth/context";
import { applyCookies, mergeCookieSets, type CookieToSet } from "@/lib/auth/httpCookies";
import { resolvePostLoginRedirectPath } from "@/lib/auth/postLoginRedirect";
import { getEnv } from "@/lib/validation/env";

const bodySchema = z.object({
  email: z.string().email(),
  password: z.string().min(1)
});

/** 303 so the browser follows with GET after a form POST (307 would repeat POST). */
function redirectToLogin(request: NextRequest, message: string) {
  const origin = new URL(request.url).origin;
  return NextResponse.redirect(
    new URL(`/login?error=${encodeURIComponent(message)}`, origin),
    303
  );
}

function createRouteSupabase(
  env: ReturnType<typeof getEnv>,
  cookieWriter: {
    getAll: () => { name: string; value: string }[];
    setAll: (cookiesToSet: CookieToSet[]) => void;
  }
) {
  return createServerClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return cookieWriter.getAll();
      },
      setAll(cookiesToSet: CookieToSet[]) {
        cookieWriter.setAll(cookiesToSet);
      }
    }
  });
}

/**
 * Lets deferred `@supabase/ssr` storage writes (microtasks) call `setAll` before we build the HTTP response.
 */
function yieldToAuthStorage(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

/**
 * Password sign-in — sets Supabase auth cookies on the outgoing response.
 *
 * **Form POST:** merge every `setAll` from the Supabase client, then one `NextResponse.redirect` + `applyCookies`.
 * Do not mutate `Location` on an existing redirect — Next can drop that; do not rely on `cookies()` from
 * `next/headers` for the redirect response body.
 */
export async function POST(request: NextRequest) {
  const contentType = request.headers.get("content-type") ?? "";
  const useJson = contentType.includes("application/json");

  let email: string;
  let password: string;

  if (useJson) {
    let json: unknown;
    try {
      json = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
    }
    const parsed = bodySchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid email or password payload" }, { status: 400 });
    }
    email = parsed.data.email;
    password = parsed.data.password;
  } else {
    const fd = await request.formData();
    email = String(fd.get("email") ?? "").trim();
    password = String(fd.get("password") ?? "");
    const parsed = bodySchema.safeParse({ email, password });
    if (!parsed.success) {
      return redirectToLogin(request, "Enter a valid email and password.");
    }
    email = parsed.data.email;
    password = parsed.data.password;
  }

  const env = getEnv();
  const origin = new URL(request.url).origin;

  if (useJson) {
    let sessionCookies: CookieToSet[] = [];
    const supabase = createRouteSupabase(env, {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet: CookieToSet[]) {
        sessionCookies = mergeCookieSets(sessionCookies, cookiesToSet);
      }
    });

    const { error } = await supabase.auth.signInWithPassword({ email, password });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }

    const res = NextResponse.json({ ok: true as const });
    applyCookies(res, sessionCookies);
    return res;
  }

  let sessionCookies: CookieToSet[] = [];
  const supabase = createRouteSupabase(env, {
    getAll: () => request.cookies.getAll(),
    setAll(cookiesToSet: CookieToSet[]) {
      sessionCookies = mergeCookieSets(sessionCookies, cookiesToSet);
    }
  });

  const { data: signInData, error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    return redirectToLogin(request, error.message);
  }

  if (!signInData.session) {
    return redirectToLogin(
      request,
      "Sign-in did not establish a session. Confirm SUPABASE_URL and SUPABASE_ANON_KEY match your project."
    );
  }

  await supabase.auth.getSession();
  await yieldToAuthStorage();

  const ctx = await loadUserContextFromSupabaseClient(supabase);
  const path = resolvePostLoginRedirectPath(ctx);

  const res = NextResponse.redirect(new URL(path, origin), 302);
  applyCookies(res, sessionCookies);
  return res;
}
