import type { ReactNode } from "react";

/** Read-only status chip for booking / payout labels — presentation only. */
export function WorkflowBadge({
  children,
  tone = "neutral"
}: {
  children: ReactNode;
  tone?: "neutral" | "attention";
}) {
  const cls = tone === "attention" ? " cos-badge--warn" : "";
  return <span className={`cos-badge${cls}`}>{children}</span>;
}
