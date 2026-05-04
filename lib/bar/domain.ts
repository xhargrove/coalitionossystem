import { BarError } from "@/lib/bar/errors";

export type BarOrderStatus =
  | "pending_payment"
  | "paid"
  | "ready"
  | "fulfilled"
  | "cancelled"
  | "refunded";

export const BAR_ORDER_TERMINAL_STATUSES: ReadonlySet<BarOrderStatus> = new Set([
  "fulfilled",
  "cancelled",
  "refunded"
]);

export function assertOrderTransitionAllowed(from: BarOrderStatus, to: BarOrderStatus): void {
  if (from === to) {
    return;
  }
  if (BAR_ORDER_TERMINAL_STATUSES.has(from)) {
    throw new BarError(
      "bar_invalid_status_transition",
      `Cannot change order from terminal status "${from}".`,
      409
    );
  }

  const allowed: Record<BarOrderStatus, ReadonlySet<BarOrderStatus>> = {
    pending_payment: new Set(["paid", "cancelled"]),
    paid: new Set(["ready", "cancelled", "refunded"]),
    ready: new Set(["fulfilled", "cancelled", "refunded"]),
    fulfilled: new Set([]),
    cancelled: new Set([]),
    refunded: new Set([])
  };

  if (!allowed[from]?.has(to)) {
    throw new BarError(
      "bar_invalid_status_transition",
      `Cannot transition order from "${from}" to "${to}".`,
      409
    );
  }
}

export type CartLineInput = { menuItemId: string; quantity: number };

export type PricedLine = {
  menuItemId: string;
  name: string;
  unitPriceMinor: number;
  quantity: number;
  lineTotalMinor: number;
};

export function computeOrderTotals(lines: PricedLine[]): {
  subtotalMinor: number;
  totalMinor: number;
} {
  const subtotalMinor = lines.reduce((acc, line) => acc + line.lineTotalMinor, 0);
  return { subtotalMinor, totalMinor: subtotalMinor };
}

/** Platform fee in minor units; rounds up so the org never under-collects at the margin. */
export function computePlatformFeeMinor(totalMinor: number, platformFeeBps: number): number {
  if (platformFeeBps <= 0) return 0;
  if (platformFeeBps > 10000) {
    throw new BarError("bar_invalid_cart", "Invalid platform fee basis points.", 400);
  }
  return Math.ceil((totalMinor * platformFeeBps) / 10000);
}
