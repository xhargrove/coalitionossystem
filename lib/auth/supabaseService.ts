import { createClient } from "@supabase/supabase-js";
import { getEnv } from "@/lib/validation/env";

/**
 * Service-role Supabase client. Use only from protected server routes after permission checks.
 * Never import in Client Components.
 */
export function getSupabaseServiceClient() {
  const env = getEnv();
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is not configured");
  }

  return createClient(env.SUPABASE_URL, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false
    }
  });
}
