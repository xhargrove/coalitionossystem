import { getEnv } from "@/lib/validation/env";

export type RuntimeReadiness = {
  supabaseUrlPresent: boolean;
  anonKeyPresent: boolean;
  anonKeyLooksPlaceholder: boolean;
  serviceRolePresent: boolean;
  readyForAuthRequests: boolean;
  readyForSeedScript: boolean;
  issues: string[];
};

/**
 * Non-throwing readiness snapshot for dev/ops. Does not replace strict env parsing at runtime.
 */
export function getRuntimeReadiness(): RuntimeReadiness {
  const issues: string[] = [];
  const url = process.env.SUPABASE_URL?.trim() ?? "";
  const anon = process.env.SUPABASE_ANON_KEY?.trim() ?? "";
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";

  const supabaseUrlPresent = url.length > 0;
  const anonKeyPresent = anon.length > 0;
  const anonKeyLooksPlaceholder =
    anon.length === 0 ||
    anon.includes("placeholder") ||
    anon === "placeholder-anon-key";
  const serviceRolePresent = service.length > 0;

  if (!supabaseUrlPresent) issues.push("SUPABASE_URL is missing.");
  if (!anonKeyPresent) issues.push("SUPABASE_ANON_KEY is missing.");
  if (anonKeyLooksPlaceholder) {
    issues.push(
      "SUPABASE_ANON_KEY looks like a placeholder; replace with the project anon key for real auth."
    );
  }

  const readyForAuthRequests =
    supabaseUrlPresent && anonKeyPresent && !anonKeyLooksPlaceholder;

  if (!serviceRolePresent) {
    issues.push(
      "SUPABASE_SERVICE_ROLE_KEY is missing (required for scripts/seed-dev-scenarios and migration verification with service role)."
    );
  }

  const readyForSeedScript = readyForAuthRequests && serviceRolePresent;

  return {
    supabaseUrlPresent,
    anonKeyPresent,
    anonKeyLooksPlaceholder,
    serviceRolePresent,
    readyForAuthRequests,
    readyForSeedScript,
    issues
  };
}

/**
 * Validates env for server components that call Supabase (throws like getEnv()).
 */
export function assertEnvForServerAuth(): void {
  getEnv();
}
