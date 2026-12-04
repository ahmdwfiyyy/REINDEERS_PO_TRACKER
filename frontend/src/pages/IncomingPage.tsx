import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { api, errorText, query } from "../api/client";
import type { Page, Shipment } from "../api/types";
import ShipmentCard from "../components/ShipmentCard";
import { Banner, Card, EmptyState, InboxIcon, Loading, Pager, primaryBtn } from "../components/ui";
import type { Notice } from "../components/ui";

type Tab = "incoming" | "received";
const PAGE_SIZE = 20;

/** Receiving's start page: shipments on the way, soonest expected first. */
export default function IncomingPage() {
  const location = useLocation();
  const [tab, setTab] = useState<Tab>("incoming");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Page<Shipment> | null>(null);
  const [error, setError] = useState("");
  const [notice] = useState<Notice>(() => {
    const text = (location.state as { notice?: string } | null)?.notice;
    return text ? { type: "success", text } : null;
  });
  const shipments = data?.items ?? null;

  // Paged on the server: "On the way" soonest expected first, "Received" most recently received first
  useEffect(() => {
    setData(null);
    setError("");
    api<Page<Shipment>>(`/api/shipments${query({ state: tab, page, page_size: PAGE_SIZE })}`)
      .then(setData)
      .catch((err) => setError(errorText(err)));
  }, [tab, page]);

  const switchTab = (next: Tab) => {
    setTab(next);
    setPage(1);
  };

  return (
    <Card
      title="Incoming shipments"
      description="Open a shipment when the goods arrive at the dock, then count and confirm what came in."
    >
      <Banner notice={error ? { type: "error", text: error } : notice} />

      <div className="mb-5 inline-flex rounded bg-canvas p-0.5" role="tablist">
        {(
          [
            ["incoming", "On the way"],
            ["received", "Received"],
          ] as [Tab, string][]
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            onClick={() => switchTab(value)}
            className={`rounded px-5 py-2.5 text-sm font-bold transition-colors ${tab === value ? "bg-white text-ink shadow-sm" : "text-slate-500 hover:text-ink"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {!shipments && !error && <Loading />}
      {shipments && shipments.length === 0 && (
        <EmptyState
          title={tab === "incoming" ? "Nothing on the way" : "Nothing received yet"}
          text={tab === "incoming" ? "Shipments appear here as soon as a vendor dispatches them." : undefined}
        />
      )}
      {shipments && shipments.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-2">
          {shipments.map((s) => (
            <ShipmentCard
              key={s.id}
              shipment={s}
              showPo
              actions={
                s.status === "ON_THE_WAY" && (
                  <Link to={`/shipments/${s.id}/receive`} className={`${primaryBtn} w-full sm:w-auto`}>
                    <InboxIcon className="h-4 w-4" />
                    Receive this shipment
                  </Link>
                )
              }
            />
          ))}
        </div>
      )}
      {data && data.items.length > 0 && (
        <div className="flex items-center justify-between pt-4 text-sm text-slate-500">
          <span>
            {data.total} shipment{data.total === 1 ? "" : "s"}
          </span>
          <Pager page={data.page} pages={data.pages} onPage={setPage} />
        </div>
      )}
    </Card>
  );
}
