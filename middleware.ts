import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/auth/supabaseMiddleware";

const PROTECTED_PREFIXES = ["/hq", "/chapter", "/api/hq", "/api/chapter"];

export async function middleware(request: NextRequest) {
  const isProtected = PROTECTED_PREFIXES.some((prefix) =>
    request.nextUrl.pathname.startsWith(prefix)
  );

  if (!isProtected) {
    return NextResponse.next();
  }

  const { supabase, response } = updateSession(request);
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    if (request.nextUrl.pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/";
    return NextResponse.redirect(redirectUrl);
  }

  return response;
}

export const config = {
  matcher: ["/hq/:path*", "/chapter/:path*", "/api/hq/:path*", "/api/chapter/:path*"]
};
