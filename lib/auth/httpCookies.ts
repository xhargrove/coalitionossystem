import type { NextResponse } from "next/server";

export type CookieToSet = {
  name: string;
  value: string;
  options?: Record<string, unknown>;
};

/** Supabase may call `setAll` more than once; merge by cookie name (last write wins). */
export function mergeCookieSets(existing: CookieToSet[], incoming: CookieToSet[]): CookieToSet[] {
  const map = new Map<string, CookieToSet>();
  for (const c of existing) {
    map.set(c.name, c);
  }
  for (const c of incoming) {
    map.set(c.name, c);
  }
  return [...map.values()];
}

export function applyCookies(res: NextResponse, cookiesToSet: CookieToSet[]) {
  cookiesToSet.forEach(({ name, value, options }) => {
    res.cookies.set(name, value, options as Record<string, unknown>);
  });
}

/** Allow only same-origin relative paths for `next` query (open redirects). */
export function isSafeInternalNextPath(path: string): boolean {
  if (!path.startsWith("/")) return false;
  if (path.startsWith("//")) return false;
  if (path.includes("://") || path.includes("\\")) return false;
  return true;
}
