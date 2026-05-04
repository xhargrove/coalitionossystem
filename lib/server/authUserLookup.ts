import { getEnv } from "@/lib/validation/env";
import { createClient } from "@supabase/supabase-js";

export type WithSignInEmail<T extends { user_id: string }> = T & { sign_in_email: string | null };

/**
 * Adds each person's Supabase Auth email for rows already returned by an RLS-scoped membership query.
 * Uses the service role **only** to read `auth.users` by id — same user ids the caller was allowed to list.
 * If `SUPABASE_SERVICE_ROLE_KEY` is unset, `sign_in_email` is null (use roster `contact_email` / `display_name` instead).
 */
export async function enrichRosterWithSignInEmail<T extends { user_id: string }>(
  rows: T[]
): Promise<WithSignInEmail<T>[]> {
  const env = getEnv();
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey || rows.length === 0) {
    return rows.map((r) => ({ ...r, sign_in_email: null }));
  }

  const admin = createClient(env.SUPABASE_URL, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  const ids = [...new Set(rows.map((r) => r.user_id))];
  const emailById = new Map<string, string>();

  await Promise.all(
    ids.map(async (uid) => {
      const { data, error } = await admin.auth.admin.getUserById(uid);
      if (!error && data.user?.email) {
        emailById.set(uid, data.user.email);
      }
    })
  );

  return rows.map((r) => ({
    ...r,
    sign_in_email: emailById.get(r.user_id) ?? null
  }));
}
