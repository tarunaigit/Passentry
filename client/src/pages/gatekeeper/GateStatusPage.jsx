import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { EmptyState } from "../../components/ui/EmptyState";
import { Layout } from "../../components/layout/Layout";
import { PortalIcon } from "../../components/ui/PortalIcon";
import {
  ButtonSpinner,
  GateStatusSkeleton,
} from "../../components/ui/Skeleton";
import { useApi } from "../../hooks/useApi";
import { formatISTDateTime } from "../../utils/format";
import "./gate-status.css";

const num = (n) => n.toLocaleString("en-IN");
const updateTime = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Kolkata",
  hour: "numeric",
  minute: "2-digit",
});
const pct = (n, total) => (total ? +((100 * n) / total).toFixed(1) : 0);
const icon = (name) => (
  <span className="material-symbols-outlined" aria-hidden="true">
    {name}
  </span>
);

function summarize(events) {
  const totals = {};
  for (const key of [
    "entries",
    "issued",
    "recent",
    "pace",
    "duplicates",
    "invalid",
    "scans",
    "capacity",
  ]) {
    totals[key] = events.reduce((sum, event) => sum + (event[key] || 0), 0);
  }
  totals.staff = [
    ...new Map(
      events.flatMap((event) =>
        event.assignedStaff.map((person) => [person._id, person.name]),
      ),
    ).values(),
  ];
  totals.last = Math.max(
    0,
    ...events.map((event) => Date.parse(event.last) || 0),
  );
  return totals;
}

function exportReport({ events, now }) {
  const rows = [
    [
      "Updated",
      "Gate",
      "Event",
      "Venue",
      "Capacity",
      "Passes",
      "Checked in",
      "Scans/min",
      "Duplicates",
      "Invalid or wrong event",
      "Last scan",
    ],
    ...events.map((e) => [
      now,
      e.gate,
      e.title,
      e.venue,
      e.capacity,
      e.issued,
      e.entries,
      e.pace || 0,
      e.duplicates || 0,
      e.invalid || 0,
      e.last || "",
    ]),
  ];
  const quote = (value) =>
    '"' +
    String(value)
      .replace(/^(?=\s*[=+@-])/, "'")
      .replaceAll('"', '""') +
    '"';
  const csv = rows.map((row) => row.map(quote).join(",")).join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
  );
  link.download = "gate-status-" + now.slice(0, 10) + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function Meter({ value }) {
  return (
    <div className="gs-track" aria-hidden="true">
      <div style={{ width: Math.min(value, 100) + "%" }} />
    </div>
  );
}

function Metric({ title, value, detail, progress, note, to }) {
  return (
    <a className="gs-panel gs-metric" href={to}>
      <div className="gs-row">
        {title}
        {icon("arrow_forward")}
      </div>
      <strong>{value}</strong>
      <span>{detail}</span>
      <Meter value={progress} />
      <span>{note}</span>
    </a>
  );
}

function GateCard({ name, events, now, onInspect }) {
  const g = summarize(events);
  const percent = pct(g.entries, g.issued);
  const finished = events.every(
    (e) => e.status === "Completed" || Date.parse(e.endsAt) <= now,
  );
  const label = g.pace ? "Active" : finished ? "Ended" : "Standby";
  return (
    <article className="gs-panel gs-gate">
      <div className="gs-row">
        <h2>
          {name}
          {events.length === 1 && " — " + events[0].venue}
        </h2>
        <span className="gs-badge" data-tone={label}>
          {label}
        </span>
      </div>
      {events.length === 1 ? (
        <p>{events[0].title}</p>
      ) : (
        <button
          type="button"
          className="gs-breakdown-trigger"
          aria-haspopup="dialog"
          onClick={() => onInspect({ name, events })}
        >
          {events.length} events · View breakdown
        </button>
      )}
      <div>
        <strong>
          {num(g.entries)} / {num(g.issued)} Checked In ({percent}%)
        </strong>
        <Meter value={percent} />
        <div className="gs-row">
          <strong>{g.pace} scans/min</strong>
          <span>
            {g.duplicates} duplicate{g.duplicates === 1 ? "" : "s"} ·{" "}
            {g.invalid} invalid
          </span>
        </div>
      </div>
      <div className="gs-crew">
        Assigned staff
        {g.staff.map((name, i) => (
          <span key={i}>
            <b>{name.slice(0, 1)}</b>
            {name}
          </span>
        ))}
      </div>
      <p>
        Last scan ·{" "}
        {g.last ? formatISTDateTime(new Date(g.last)) : "No scans yet"}
      </p>
    </article>
  );
}

function GateBreakdownModal({ gate, now, onClose }) {
  const dialog = useRef(null);
  const summary = summarize(gate.events);
  const totalPct = pct(summary.entries, summary.issued);
  const finished = gate.events.every(
    (e) => e.status === "Completed" || Date.parse(e.endsAt) <= now,
  );
  const tone = summary.pace ? "Active" : finished ? "Ended" : "Standby";

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  return (
    <dialog
      ref={dialog}
      className="gs-directory gs-breakdown-dialog"
      aria-labelledby="gate-breakdown-title"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.close();
      }}
    >
      <div className="gs-directory-body">
        <div className="gs-row">
          <div className="gs-breakdown-head">
            <h2 id="gate-breakdown-title">{gate.name} — Event Breakdown</h2>
            <span className="gs-badge" data-tone={tone}>
              {tone}
            </span>
          </div>
          <button
            type="button"
            aria-label="Close gate breakdown"
            onClick={() => dialog.current?.close()}
          >
            <PortalIcon name="close" size={18} />
          </button>
        </div>

        <div className="gs-breakdown-summary">
          <div className="gs-row">
            <strong>
              {num(summary.entries)} / {num(summary.issued)} Checked In (
              {totalPct}%)
            </strong>
            <span>{gate.events.length} events</span>
          </div>
          <Meter value={totalPct} />
          <div className="gs-row gs-breakdown-meta">
            <span>{summary.pace} scans/min</span>
            <span>
              {summary.duplicates} duplicate
              {summary.duplicates === 1 ? "" : "s"} · {summary.invalid} invalid
            </span>
          </div>
        </div>

        <ul tabIndex={0} aria-label={`${gate.name} events breakdown`}>
          {gate.events.map((e) => {
            const eventPct = pct(e.entries || 0, e.issued || 0);
            return (
              <li key={e._id} className="gs-breakdown-item">
                <div className="gs-row">
                  <strong>{e.title}</strong>
                  <span className="gs-breakdown-count">
                    {num(e.entries || 0)} / {num(e.issued || 0)} ({eventPct}%)
                  </span>
                </div>
                <div className="gs-breakdown-venue">
                  {e.venue}
                  {e.startsAt && ` · ${formatISTDateTime(e.startsAt)}`}
                </div>
                <Meter value={eventPct} />
                <div className="gs-row gs-breakdown-meta">
                  <span>{e.pace || 0} scans/min</span>
                  <span>
                    {e.duplicates || 0} duplicate
                    {(e.duplicates || 0) === 1 ? "" : "s"} · {e.invalid || 0}{" "}
                    invalid
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </dialog>
  );
}

function Dashboard({ data }) {
  const { events, now, alerts } = data;
  const [selectedGate, setSelectedGate] = useState(null);
  const total = summarize(events);
  const groups = new Map();
  for (const event of events) {
    const name = event.gate?.trim() || "Gate pending";
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(event);
  }
  const active = [...groups.values()].filter((list) =>
    list.some((e) => e.pace),
  ).length;
  const rejected = total.invalid + total.duplicates;
  const percent = pct(total.entries, total.issued);
  const nowMs = Date.parse(now);
  return (
    <>
      <section className="gs-summary" aria-label="Gate overview">
        <Metric
          title="Total Gate Entries"
          value={num(total.entries) + " / " + num(total.issued)}
          detail={percent + "% of passes checked in"}
          progress={percent}
          note={"+" + num(total.recent) + " in the last 30 min"}
          to="#gates"
        />
        <Metric
          title="Active Entry Gates"
          value={active + " / " + groups.size + " gates"}
          detail={total.staff.length + " gatekeepers assigned"}
          progress={pct(active, groups.size)}
          note="Scanning in the last minute"
          to="#gates"
        />
        <Metric
          title="Current Scan Pace"
          value={total.pace + " scans/min"}
          detail={num(total.scans) + " scans overall"}
          progress={pct(total.pace, total.scans)}
          note="Share scanned in the last minute"
          to="/scanner/history"
        />
        <Metric
          title="Rejected / Flagged"
          value={num(rejected) + " scans"}
          detail={
            total.duplicates + " duplicates · " + total.invalid + " invalid"
          }
          progress={pct(rejected, total.scans)}
          note={pct(rejected, total.scans) + "% of all scans"}
          to="#alerts"
        />
      </section>
      <section
        className="gs-grid"
        id="gates"
        aria-label="Gate check-in progress"
      >
        {[...groups].map(([name, list]) => (
          <GateCard
            key={name}
            name={name}
            events={list}
            now={nowMs}
            onInspect={setSelectedGate}
          />
        ))}
        <article className="gs-panel gs-alerts" id="alerts">
          <div className="gs-row">
            <h2>{icon("warning")}Entry Alerts</h2>
            <Link to="/scanner/history">Scan History</Link>
          </div>
          {alerts.map((a) => (
            <div key={a._id}>
              <small>
                {formatISTDateTime(a.scannedAt)} ·{" "}
                {events.find((e) => e._id === a.eventId)?.gate}
              </small>
              <p>
                <strong>
                  {
                    {
                      ALREADY_USED: "Duplicate",
                      INVALID: "Invalid pass",
                      WRONG_EVENT: "Wrong event",
                    }[a.result]
                  }
                </strong>{" "}
                · {a.message}
              </p>
            </div>
          ))}
          {!alerts.length && (
            <p>No duplicate, invalid or wrong-event scans recorded.</p>
          )}
        </article>
      </section>
      {selectedGate && (
        <GateBreakdownModal
          gate={selectedGate}
          now={nowMs}
          onClose={() => setSelectedGate(null)}
        />
      )}
    </>
  );
}

function GateDirectory({ events, onClose }) {
  const dialog = useRef(null);
  const [query, setQuery] = useState("");
  const term = query.trim().toLowerCase();
  const matches = events.filter((e) =>
    [e.gate, e.venue, e.title].some((value) =>
      value?.toLowerCase().includes(term),
    ),
  );

  useEffect(() => {
    dialog.current.showModal();
  }, []);

  return (
    <dialog
      ref={dialog}
      className="gs-directory"
      aria-labelledby="directory-title"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.close();
      }}
    >
      <div className="gs-directory-body">
        <div className="gs-row">
          <h2 id="directory-title">Gate Directory</h2>
          <button
            type="button"
            aria-label="Close gate directory"
            onClick={() => dialog.current.close()}
          >
            <PortalIcon name="close" size={18} />
          </button>
        </div>
        <label className="gs-directory-search">
          <PortalIcon name="search" size={16} />
          <input
            type="search"
            aria-label="Search gate directory"
            placeholder="Search gates, venues or events"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <ul key={term} tabIndex={0} aria-label="Gate assignments">
          {matches.map((e) => (
            <li key={e._id}>
              <span className="admin-pill admin-pill--violet">
                {e.gate?.trim() || "Gate pending"}
              </span>
              <div>
                <strong>{e.title}</strong>
                <div>{e.venue}</div>
                <time dateTime={e.startsAt}>
                  {formatISTDateTime(e.startsAt)}
                </time>
              </div>
            </li>
          ))}
          {!matches.length && <li role="status">No matching assignments.</li>}
        </ul>
      </div>
    </dialog>
  );
}

export function GateStatusPage() {
  const { data, error, loading, refetch } = useApi("/api/scanner/overview");
  const [manualRefresh, setManualRefresh] = useState(false);
  useEffect(() => {
    if (!loading) setManualRefresh(false);
  }, [loading]);
  const [directory, setDirectory] = useState(false);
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
  const available = !!data?.events.length;
  return (
    <Layout className="status-page" headerBadge="Gate crew" pageLoading={loading && !data}>
      <main className="gs-main">
        <header className="gate-heading gs-row">
          <div>
            <div className="gs-title">
              <h1>
                Gate <span>Status</span>
              </h1>
              {data && (
                <span className="gs-badge" data-tone="Active">
                  Live Monitoring
                </span>
              )}
            </div>
            <p>
              Track check-ins, scan rates and entry alerts across your assigned
              gates.
            </p>
          </div>
          <div className="gs-actions">
            <button
              className="gs-refresh"
              disabled={loading}
              onClick={() => {
                setManualRefresh(true);
                refetch();
              }}
              aria-label="Refresh gate status"
              title={
                data
                  ? "Last updated " + formatISTDateTime(data.now)
                  : "Refresh gate status"
              }
            >
              {manualRefresh && loading ? (
                <ButtonSpinner size={13} />
              ) : (
                <PortalIcon name="reset" size={15} />
              )}
              {data ? (
                <time dateTime={data.now}>
                  Updated {updateTime.format(new Date(data.now))} IST
                </time>
              ) : manualRefresh && loading ? (
                "Updating…"
              ) : (
                "Refresh"
              )}
            </button>
            {available && (
              <>
                <button
                  className="secondary-action"
                  aria-haspopup="dialog"
                  onClick={() => setDirectory(true)}
                >
                  {icon("map")}Gate Directory
                </button>
                <button
                  className="secondary-action"
                  onClick={() => exportReport(data)}
                >
                  {icon("download")}Export CSV
                </button>
              </>
            )}
            <Link to="/scanner#scanner" className="pe-primary">
              {icon("qr_code_scanner")}Scanner
            </Link>
          </div>
        </header>
        {error && (
          <div role="alert">
            Could not load gate activity. Use Refresh to try again.
          </div>
        )}
        {!data && loading && <GateStatusSkeleton />}
        {data && !available && (
          <EmptyState
            heading="Gate assignments"
            count="events"
            title="No assigned events"
            message="Events will appear here when an organizer assigns you to a gate."
            onAction={refetch}
          />
        )}
        {available && directory && (
          <GateDirectory
            events={data.events}
            onClose={() => setDirectory(false)}
          />
        )}
        {available && <Dashboard data={data} />}
      </main>
    </Layout>
  );
}
