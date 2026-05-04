"use client";

import { useCallback, useEffect, useState } from "react";
import { formatUsdFromMinor } from "@/lib/bar/formatDisplay";

type OrderRow = {
  id: string;
  status: string;
  pickupCode: string;
  totalMinor: number;
  createdAt: string;
  items: Array<{ name: string; quantity: number }>;
};

export function BarOrdersQueueClient({ chapterId }: { chapterId: string }) {
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/bar/chapter/orders?chapterId=${encodeURIComponent(chapterId)}`);
      const data = (await res.json()) as { orders?: OrderRow[]; error?: string };
      if (!res.ok) {
        setErr(data.error ?? "Could not load orders");
        return;
      }
      setOrders(data.orders ?? []);
      setErr(null);
    } catch {
      setErr("Network error");
    }
  }, [chapterId]);

  useEffect(() => {
    void load();
    const t = window.setInterval(() => void load(), 5000);
    return () => window.clearInterval(t);
  }, [load]);

  async function setStatus(orderId: string, status: "ready" | "fulfilled") {
    const res = await fetch(`/api/bar/chapter/orders/${encodeURIComponent(orderId)}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chapterId, orderId, status })
    });
    if (!res.ok) {
      const data = (await res.json()) as { error?: string };
      alert(data.error ?? "Update failed");
      return;
    }
    void load();
  }

  if (err) {
    return <p className="cos-warning-text">{err}</p>;
  }

  if (orders.length === 0) {
    return <p className="cos-muted-block">No paid tickets in the queue right now.</p>;
  }

  return (
    <ul className="cos-list" style={{ listStyle: "none", padding: 0 }}>
      {orders.map((o) => (
        <li key={o.id} className="cos-panel" style={{ marginBottom: "0.75rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem" }}>
            <div>
              <strong>Code {o.pickupCode}</strong> · {formatUsdFromMinor(o.totalMinor)} · {o.status}
            </div>
            <div style={{ display: "flex", gap: "0.5rem" }}>
              {o.status === "paid" ? (
                <button type="button" className="cos-button" onClick={() => void setStatus(o.id, "ready")}>
                  Mark ready
                </button>
              ) : null}
              {o.status === "ready" ? (
                <button type="button" className="cos-button" onClick={() => void setStatus(o.id, "fulfilled")}>
                  Mark fulfilled
                </button>
              ) : null}
            </div>
          </div>
          <ul className="cos-list" style={{ margin: "0.5rem 0 0" }}>
            {o.items.map((it, i) => (
              <li key={`${o.id}-${i}`}>
                {it.quantity}× {it.name}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}
