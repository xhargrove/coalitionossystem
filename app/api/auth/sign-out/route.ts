import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";
import { getEnv } from "@/lib/validation/env";

type CookieToSet = {
  name: string;
  value: string;
  options?: Record<string, unknown>;
};

export async function POST(request: NextRequest) {
  const env = getEnv();
  let response = NextResponse.json({ ok: true as const });

  const supabase = createServerClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: CookieToSet[]) {
        response = NextResponse.json({ ok: true as const });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options as Record<string, unknown>);
        });
      }
    }
  });

  const { error } = await supabase.auth.signOut();
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return response;
}
