/**
 * Human-readable labels for product UI (roles, status, etc.).
 */

export function formatRoleLabel(role: string): string {
  return role
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

export function formatMembershipStatus(status: string): string {
  return status.charAt(0).toUpperCase() + status.slice(1).toLowerCase();
}

/** Roster “Name” cell: saved display name, else email so operators still see who it is. */
export function rosterPersonLabel(row: {
  display_name: string | null;
  contact_email: string | null;
  sign_in_email?: string | null;
}): string {
  const primary = row.display_name?.trim();
  if (primary) {
    return primary;
  }
  return row.sign_in_email ?? row.contact_email ?? "—";
}

/** Account email: Auth email when server can resolve it, otherwise contact on file. */
export function rosterAccountEmail(row: {
  contact_email: string | null;
  sign_in_email?: string | null;
}): string {
  return row.sign_in_email ?? row.contact_email ?? "—";
}
