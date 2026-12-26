import { ResponsiveTabs } from "../../components/ui/ResponsiveTabs";
import React, { useEffect, useState } from "react";
import { Layout } from "../../components/layout/Layout";
import { EmptyState } from "../../components/ui/EmptyState";
import {
  FestivalSelect,
  FestivalOption,
} from "../../components/ui/FestivalSelect";
import { PortalIcon } from "../../components/ui/PortalIcon";
import {
  MetricSkeleton,
  Skeleton,
  TableSkeletonRows,
} from "../../components/ui/Skeleton";
import { useApi } from "../../hooks/useApi";
import { buildPageItems } from "../../utils/pagination";
import "./scan-history.css";

const outcomes = [
  ["all", "All scans"],
  ["VALID", "Approved"],
  ["ALREADY_USED", "Duplicates"],
  ["WRONG_EVENT", "Wrong event"],
  ["INVALID", "Invalid"],
];
const defaults = {
  eventId: "all",
  result: "all",
  hours: "all",
  sort: "latest",
  q: "",
};
const time = new Intl.DateTimeFormat("en-US", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
  timeZone: "Asia/Kolkata",
});
const day = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});

function ScanRow({ log }) {
  const [open, setOpen] = useState(false);
  const date = new Date(log.scannedAt);
  const label =
    log.result === "ALREADY_USED"
      ? "Duplicate"
      : outcomes.find(([key]) => key === log.result)?.[1];
  return (
    <>
      <tr className="history-line">
        <td>
          <time dateTime={log.scannedAt}>
            {time.format(date)}
            <small>{day.format(date)}</small>
          </time>
        </td>
        <td>
          <strong>{log.holderName}</strong>
          <small>
            {[log.rollNumber, log.department].filter(Boolean).join(" · ")}
          </small>
        </td>
        <td className="history-code">{log.ticketCode}</td>
        <td>
          {log.eventId?.title || "Event unavailable"}
          <small>{log.gate}</small>
        </td>
        <td>
          <span className="history-badge" data-outcome={log.result}>
            <PortalIcon
              name={
                log.result === "VALID"
                  ? "check"
                  : log.result === "INVALID"
                    ? "close"
                    : log.result === "WRONG_EVENT"
                      ? "pin"
                      : "clock"
              }
              size={14}
            />
            {label}
          </span>
        </td>
        <td>
          <button
            aria-expanded={open}
            aria-label={"Scan details for " + log.ticketCode}
            onClick={() => setOpen(!open)}
          >
            {open ? "Hide" : "Details"}{" "}
            <PortalIcon name={open ? "less" : "more"} size={14} />
          </button>
        </td>
      </tr>
      {open && (
        <tr className="history-detail">
          <td colSpan={6}>
            <strong>{log.message || label}</strong>
            <span>
              {[
                log.eventId?.venue,
                log.gate,
                day.format(date),
                time.format(date) + " IST",
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </td>
        </tr>
      )}
    </>
  );
}

export function ScanHistoryPage() {
  const [filters, setFilters] = useState(defaults);
  const [page, setPage] = useState(1);
  const events = useApi("/api/scanner/events");
  const query = new URLSearchParams({
    ...filters,
    q: filters.q.trim(),
    page,
    limit: 10,
  });
  const path = "/api/scanner/logs?" + query;
  const { data, loading, error, refetch, dataPath } = useApi(path, {
    delay: 180,
  });
  const pending = !error && dataPath !== path;
  const update = (patch) => {
    setFilters((prev) => ({ ...prev, ...patch }));
    setPage(1);
  };
  const filtered = Object.keys(defaults).some(
    (key) => filters[key] !== defaults[key],
  );
  const { logs = [], counts = {}, pagination } = data || {};
  const current = pagination?.page || 1;
  const pages = pagination?.totalPages || 1;
  const offset = (current - 1) * (pagination?.limit || 10);
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) refetch();
    };
    const timer = setInterval(refresh, 15000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [refetch]);
  useEffect(() => {
    if (data && !loading && page > pages) setPage(pages);
  }, [data, loading, page, pages]);

  return (
    <Layout className="history-page" headerBadge="Gate crew" pageLoading={loading && !data}>
      <main className="history-main">
        <header className="history-heading gate-heading">
          <div>
            <h1>
              Scan <span>History</span>
            </h1>
            <p>Review pass checks across your assigned events.</p>
            <small>
              <i /> Live updates every 15 seconds · IST
            </small>
          </div>
          <div className="history-metrics">
            {outcomes.map(([key, label]) => (
              <div key={key} data-outcome={key}>
                <strong>
                  {pending ? (
                    <MetricSkeleton />
                  ) : data ? (
                    (counts[key] || 0).toLocaleString("en-IN")
                  ) : (
                    "—"
                  )}
                </strong>
                <span>{key === "all" ? "Total scans" : label}</span>
              </div>
            ))}
          </div>
        </header>
        <section className="history-tools" aria-label="Filter scans">
          <label className="history-search">
            <svg
              aria-hidden="true"
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <circle cx="10" cy="10" r="7" />
              <path d="m15 15 6 6" />
            </svg>
            <input
              type="search"
              aria-label="Search scans"
              placeholder="Search name, roll ID or pass code"
              maxLength={100}
              value={filters.q}
              onChange={(e) => update({ q: e.target.value })}
            />
          </label>
          <ResponsiveTabs
            label="Scan result"
            className="segment-bar history-tabs"
            value={filters.result}
            onChange={(result) => update({ result })}
            options={outcomes.map(([key, label]) => [
              key,
              pending ? label : `${label} (${counts[key] || 0})`,
            ])}
          />
          {events.loading ? (
            <Skeleton height={38} />
          ) : (
            <FestivalSelect
              aria-label="Event"
              value={filters.eventId}
              onValueChange={(v) => update({ eventId: v })}
            >
              <FestivalOption value="all">All events</FestivalOption>
              {events.data?.events.map((ev) => (
                <FestivalOption key={ev._id} value={ev._id}>
                  {ev.title} · {ev.gate}
                </FestivalOption>
              ))}
            </FestivalSelect>
          )}
          <FestivalSelect
            aria-label="Time range"
            value={filters.hours}
            onValueChange={(v) => update({ hours: v })}
          >
            <FestivalOption value="all">All time</FestivalOption>
            <FestivalOption value="1">Last hour</FestivalOption>
            <FestivalOption value="24">Last 24 hours</FestivalOption>
            <FestivalOption value="168">Last 7 days</FestivalOption>
          </FestivalSelect>
          <FestivalSelect
            aria-label="Sort scans"
            value={filters.sort}
            onValueChange={(v) => update({ sort: v })}
          >
            <FestivalOption value="latest">Latest first</FestivalOption>
            <FestivalOption value="oldest">Oldest first</FestivalOption>
          </FestivalSelect>
          {events.error && (
            <button onClick={events.refetch}>Retry loading events</button>
          )}
        </section>
        <section
          className="history-panel"
          aria-label="Scan records"
          aria-busy={loading}
        >
          {error ? (
            <EmptyState
              title="Couldn’t load scans"
              message={error.message}
              onAction={refetch}
              actionLabel="Try again"
            />
          ) : pending ? (
            <table aria-label="Scan history">
              <thead>
                <tr>
                  {[
                    "Timestamp",
                    "Student & roll ID",
                    "Pass code",
                    "Event & gate",
                    "Status",
                    "Actions",
                  ].map((title) => (
                    <th scope="col" key={title}>
                      {title}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <TableSkeletonRows
                  rowClass="history-line"
                  rows={6}
                  columns={6}
                  label="Loading scans…"
                  cellWidths={["68%", "76%", "58%", "72%", "56%", "46%"]}
                />
              </tbody>
            </table>
          ) : !logs.length ? (
            <EmptyState
              title={filtered ? "No matching scans" : "No scans yet"}
              message={
                filtered
                  ? "Try a different search or reset your filters."
                  : "Pass checks will appear here as students arrive."
              }
              onAction={filtered ? () => update(defaults) : refetch}
              actionLabel={filtered ? "Reset filters" : "Refresh"}
            />
          ) : (
            <>
              <table aria-label="Scan history">
                <thead>
                  <tr>
                    {[
                      "Timestamp",
                      "Student & roll ID",
                      "Pass code",
                      "Event & gate",
                      "Status",
                      "Actions",
                    ].map((title) => (
                      <th scope="col" key={title}>
                        {title}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log) => (
                    <ScanRow key={log._id} log={log} />
                  ))}
                </tbody>
              </table>
              <div className="history-bottom">
                <span>
                  Showing {offset + 1}–{offset + logs.length} of{" "}
                  {pagination.total} scans
                </span>
                {filtered && (
                  <button
                    className="history-clear"
                    onClick={() => update(defaults)}
                  >
                    Reset filters
                  </button>
                )}
                <nav aria-label="Scan pages">
                  <button
                    disabled={current === 1}
                    onClick={() => setPage(current - 1)}
                  >
                    Previous
                  </button>
                  {buildPageItems(current, pages).map((n, i) =>
                    n === "ellipsis" ? (
                      <span key={"gap" + i}>…</span>
                    ) : (
                      <button
                        key={n}
                        aria-current={current === n ? "page" : undefined}
                        onClick={() => setPage(n)}
                      >
                        {n}
                      </button>
                    ),
                  )}
                  <button
                    disabled={current === pages}
                    onClick={() => setPage(current + 1)}
                  >
                    Next
                  </button>
                </nav>
              </div>
            </>
          )}
        </section>
      </main>
    </Layout>
  );
}
