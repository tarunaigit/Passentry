import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "../../utils/toast";
import { Layout } from "../../components/layout/Layout";
import {
  FestivalSelect,
  FestivalOption,
} from "../../components/ui/FestivalSelect";
import { PortalIcon } from "../../components/ui/PortalIcon";
import {
  AdminDashboardSkeleton,
  AsyncButton,
  MetricSkeleton,
  Skeleton,
  SkeletonLines,
  AdminActivitySkeleton,
} from "../../components/ui/Skeleton";
import { useApi } from "../../hooks/useApi";
import { apiFetch } from "../../api/client";
import { useAuth } from "../../context/AuthContext";
import { formatINR } from "../../utils/format";
import "./admin-dashboard.css";

function TrendChart({ trend = [] }) {
  if (!trend.length) {
    return (
      <div className="admin-trend-empty">
        Booking trend will appear as students register.
      </div>
    );
  }
  const width = 620;
  const height = 210;
  const padX = 44;
  const padTop = 20;
  const padBot = 32;
  const maxVal = Math.max(4, ...trend.map((t) => t.count));
  const stepX = trend.length > 1 ? (width - padX * 2) / (trend.length - 1) : 0;

  const pts = trend.map((t, i) => ({
    x: padX + i * stepX,
    y: padTop + (1 - t.count / maxVal) * (height - padTop - padBot),
    label: t.label,
    count: t.count,
  }));

  const line = pts
    .map((p, i) => (i === 0 ? `M${p.x},${p.y}` : `L${p.x},${p.y}`))
    .join(" ");
  const area = `${line} L${pts.at(-1).x},${height - padBot} L${pts[0].x},${height - padBot} Z`;
  const gridLevels = [0, 0.5, 1];

  return (
    <svg
      className="admin-trend-svg"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="Ticket sales trend"
    >
      <defs>
        <linearGradient id="adminTrendFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#6c47ef" stopOpacity="0.24" />
          <stop offset="100%" stopColor="#6c47ef" stopOpacity="0.01" />
        </linearGradient>
      </defs>
      {gridLevels.map((lvl) => {
        const y = padTop + (1 - lvl) * (height - padTop - padBot);
        const val = Math.round(maxVal * lvl);
        return (
          <g key={lvl}>
            <line
              x1={padX}
              x2={width - padX}
              y1={y}
              y2={y}
              stroke="var(--rule)"
              strokeDasharray={lvl === 0 ? undefined : "4 4"}
            />
            <text
              x={padX - 8}
              y={y + 4}
              textAnchor="end"
              fontSize="10"
              fill="var(--muted)"
            >
              {val}
            </text>
          </g>
        );
      })}
      <path d={area} fill="url(#adminTrendFill)" />
      <path
        d={line}
        fill="none"
        stroke="#6c47ef"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {pts.map((p) => (
        <g key={p.label}>
          <circle
            cx={p.x}
            cy={p.y}
            r="4.5"
            fill="#6c47ef"
            stroke="var(--sheet)"
            strokeWidth="2"
          />
          <text
            x={p.x}
            y={height - 10}
            textAnchor="middle"
            fontSize="10.5"
            fill="var(--muted)"
          >
            {p.label}
          </text>
        </g>
      ))}
    </svg>
  );
}

function RecentActivity({ eventFilter }) {
  const { data, error, refetch } = useApi(
    "/api/admin/activity?eventId=" + eventFilter,
  );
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

  return (
    <section className="admin-panel" aria-labelledby="activity-title">
      <div className="admin-panel-head">
        <h2 id="activity-title">Recent Activity Stream</h2>
        {error ? (
          <button className="link-action" onClick={refetch}>
            Retry
          </button>
        ) : (
          data && <span className="activity-live">Live updates</span>
        )}
      </div>
      {!data?.activity.length ? (
        !error && !data ? (
          <AdminActivitySkeleton rows={4} />
        ) : (
          <p className="activity-empty" role="status">
            {error
              ? "Could not load activity."
              : "New passes and check-ins will appear here."}
          </p>
        )
      ) : (
        <table
          className="admin-activity-table"
          aria-labelledby="activity-title"
        >
          <thead>
            <tr>
              <th>Student Name</th>
              <th>Event Name</th>
              <th>Offer Applied</th>
              <th>Amount</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {data.activity.map((row) => (
              <tr key={row.id}>
                <td>
                  {row.student || "Student"}
                  {row.roll && " (" + row.roll + ")"}
                </td>
                <td>{row.event || "Event unavailable"}</td>
                <td>
                  {row.offer
                    ? `${row.offer}${row.percent != null && !row.offer.includes("%") ? ` (${row.percent}% off)` : ""}`
                    : row.offerKind === "early"
                      ? `Early Bird${row.percent != null ? ` (${row.percent}% off)` : ""}`
                      : row.offerKind === "group"
                        ? `Group Squad${row.percent != null ? ` (${row.percent}% off)` : ""}`
                        : "—"}
                </td>
                <td>
                  {row.amount == null
                    ? "—"
                    : row.amount === 0
                      ? "₹0"
                      : formatINR(row.amount)}
                </td>
                <td>
                  <span className="admin-status-pill">
                    <PortalIcon name="check" size={13} />
                    {row.checkedIn
                      ? row.gate
                        ? "Scanned at " + row.gate
                        : "Checked in"
                      : "QR issued"}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

export function AdminDashboardPage() {
  const { user } = useAuth();
  const [eventFilter, setEventFilter] = useState("all");

  const {
    data,
    loading,
    error: loadFailed,
    refetch: loadAnalytics,
  } = useApi(
    user?.role === "admin"
      ? "/api/admin/analytics?eventId=" + eventFilter
      : null,
  );
  const offersApi = useApi(user?.role === "admin" ? "/api/offers" : null);

  useEffect(() => {
    if (loadFailed)
      toast.error(loadFailed.message, { toastId: "AdminDashboardPage-load" });
  }, [loadFailed]);

  const handleExportCsv = async () => {
    try {
      const res = await apiFetch(
        `/api/admin/attendees/export?eventId=${eventFilter}`,
        { rawResponse: true },
      );
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "passentry-attendees.csv";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success("Exported attendees CSV.");
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleReverify = async (orderId) => {
    try {
      const res = await apiFetch(`/api/admin/orders/${orderId}/reverify`, {
        method: "POST",
      });
      toast.success(res.message);
      await loadAnalytics();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const events = data?.events || [];
  const kpis = data?.kpis;
  const totalCapacity = kpis ? kpis.paidRegistrations + kpis.seatsLeft : 0;
  const now = Date.now();
  const activeOffers = (offersApi.data?.offers || []).filter(
    (o) => o.state === "Active" && Date.parse(o.expiresAt) > now,
  );
  const earlyOffers = activeOffers.filter((o) => o.kind === "early");
  const groupOffers = activeOffers.filter((o) => o.kind === "group");

  const unissued = data?.unissuedOrders || [];

  return (
    <Layout
      pageLoading={loading && !data}
      className="operations dashboard-page"
      sectionId="dashboard"
      sectionReady={!loading}
    >
      <main className="admin-dash-main">
        {!user || user.role !== "admin" ? (
          <section
            className="admin-panel"
            style={{
              textAlign: "center",
              padding: "48px 24px",
              alignItems: "center",
            }}
          >
            <h1>Admin access required</h1>
            <p>
              Sign in with an organizer account to manage events, revenue
              analytics, offers, and attendees.
            </p>
            <Link
              to="/login"
              className="pe-primary"
              style={{ height: 40, padding: "0 20px" }}
            >
              Go to login
            </Link>
          </section>
        ) : (
          <>
            <header className="admin-dash-head">
              <div>
                <h1>
                  Campus Event <span>Dashboard</span>
                </h1>
                <p>Event sales, ticket check-ins, and active student offers.</p>
              </div>
              <div className="admin-dash-actions">
                <FestivalSelect
                  aria-label="Filter by event"
                  value={eventFilter}
                  onValueChange={setEventFilter}
                >
                  <FestivalOption value="all">All events</FestivalOption>
                  {events.map((ev) => (
                    <FestivalOption key={ev._id} value={ev._id}>
                      {ev.title}
                    </FestivalOption>
                  ))}
                </FestivalSelect>
                <Link to="/admin/events/new" className="pe-primary">
                  + New event
                </Link>
                <AsyncButton
                  type="button"
                  onClick={handleExportCsv}
                  className="secondary-action"
                  icon={
                    <svg
                      viewBox="0 0 24 24"
                      width="15"
                      height="15"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                      <polyline points="7 10 12 15 17 10" />
                      <line x1="12" y1="15" x2="12" y2="3" />
                    </svg>
                  }
                >
                  Export CSV
                </AsyncButton>
              </div>
            </header>

            {loading && <AdminDashboardSkeleton />}

            {!loading && loadFailed && (
              <button
                type="button"
                onClick={loadAnalytics}
                className="secondary-action"
                style={{ justifySelf: "start", height: 38, padding: "0 16px" }}
              >
                Retry loading analytics
              </button>
            )}

            {!loading && data && kpis && (
              <>
                {/* 4 KPI Cards */}
                <section className="admin-kpi-grid" aria-label="Key metrics">
                  <article className="admin-kpi-card">
                    <div className="admin-kpi-top">
                      <span>Tickets Sold</span>
                      <Link to="/admin/events" aria-label="View events">
                        →
                      </Link>
                    </div>
                    <p className="admin-kpi-value">
                      {kpis.paidRegistrations.toLocaleString("en-IN")}
                    </p>
                    <p className="admin-kpi-sub">
                      / {totalCapacity.toLocaleString("en-IN")} capacity (
                      {kpis.fillPercent}%)
                    </p>
                    <div className="admin-kpi-bar">
                      <span
                        style={{ width: Math.min(100, kpis.fillPercent) + "%" }}
                      />
                    </div>
                    <span className="admin-kpi-chip" data-tone="green">
                      +{kpis.todayDelta} today
                    </span>
                  </article>

                  <article className="admin-kpi-card">
                    <div className="admin-kpi-top">
                      <span>Total Revenue</span>
                      <Link to="/admin/events" aria-label="View revenue">
                        →
                      </Link>
                    </div>
                    <p className="admin-kpi-value">
                      {kpis.totalRevenue ? formatINR(kpis.totalRevenue) : "₹0"}
                    </p>
                    <p className="admin-kpi-sub">Razorpay verified payments</p>
                    <div className="admin-kpi-bar">
                      <span
                        data-tone="green"
                        style={{ width: kpis.totalRevenue ? "75%" : "6%" }}
                      />
                    </div>
                    <span className="admin-kpi-chip" data-tone="green">
                      {kpis.seatsLeft.toLocaleString("en-IN")} seats left
                    </span>
                  </article>

                  <article className="admin-kpi-card">
                    <div className="admin-kpi-top">
                      <span>Checked-In Students</span>
                      <Link
                        to="/staff/history"
                        aria-label="View check-in history"
                      >
                        →
                      </Link>
                    </div>
                    <p className="admin-kpi-value">
                      {kpis.checkedIn.toLocaleString("en-IN")}
                    </p>
                    <p className="admin-kpi-sub">
                      Out of {kpis.paidRegistrations} tickets (
                      {kpis.checkInPercent}% entry)
                    </p>
                    <div className="admin-kpi-bar">
                      <span
                        style={{
                          width: Math.min(100, kpis.checkInPercent) + "%",
                        }}
                      />
                    </div>
                    <span className="admin-kpi-chip">
                      {kpis.noShows} no-shows / pending
                    </span>
                  </article>

                  <article className="admin-kpi-card">
                    <div className="admin-kpi-top">
                      <span>Active Offers</span>
                      <Link to="/admin/offers" aria-label="Manage offers">
                        →
                      </Link>
                    </div>
                    <p className="admin-kpi-value">
                      {offersApi.loading ? (
                        <MetricSkeleton />
                      ) : (
                        activeOffers.length.toLocaleString("en-IN")
                      )}
                    </p>
                    <p className="admin-kpi-sub">
                      {offersApi.loading ? (
                        <Skeleton width="80%" height={14} />
                      ) : (
                        `${earlyOffers.length} Early Bird · ${groupOffers.length} Group Squad`
                      )}
                    </p>
                    <div className="admin-kpi-bar">
                      <span
                        style={{ width: activeOffers.length ? "100%" : "0%" }}
                      />
                    </div>
                    <span className="admin-kpi-chip">Manage in Offers</span>
                  </article>
                </section>

                {/* Sales Trend + Quick Actions & Offers */}
                <section className="admin-mid-grid">
                  <article className="admin-panel">
                    <div className="admin-panel-head">
                      <h2>Ticket Sales Trend</h2>
                      <span className="admin-panel-tag">Daily Bookings</span>
                    </div>
                    <TrendChart trend={data.dailyTrend || []} />
                    <div className="admin-venue-chips">
                      <b>Venue Capacity:</b>
                      {events.slice(0, 4).map((ev) => {
                        const pct = ev.capacity
                          ? Math.round((ev.bookedCount / ev.capacity) * 100)
                          : 0;
                        return (
                          <span key={ev._id}>
                            {ev.venue} ({pct}% Full)
                          </span>
                        );
                      })}
                    </div>
                  </article>

                  <aside className="admin-panel">
                    <div className="admin-panel-head">
                      <h2>Quick Actions &amp; Offers</h2>
                    </div>
                    <Link
                      to="/admin/offers"
                      className="admin-quick-btn admin-quick-btn--warm"
                    >
                      <span>+ New Early Bird Discount</span>
                      {!offersApi.loading && (
                        <span className="admin-quick-chip admin-quick-chip--warm">
                          {earlyOffers[0]?.tiers?.[0]
                            ? earlyOffers[0].tiers[0].mode === "percent"
                              ? `${earlyOffers[0].tiers[0].value}% OFF`
                              : `${formatINR(Math.round(earlyOffers[0].tiers[0].value / 100))} OFF`
                            : "Configure"}
                        </span>
                      )}
                    </Link>
                    <Link to="/admin/offers" className="admin-quick-btn">
                      <span>+ New Group Squad Discount</span>
                      {!offersApi.loading && (
                        <span className="admin-quick-chip admin-quick-chip--violet">
                          {groupOffers[0]?.minSize
                            ? `${groupOffers[0].minSize} or more`
                            : "Configure"}
                        </span>
                      )}
                    </Link>
                    <div className="admin-offer-list">
                      {offersApi.loading ? (
                        <SkeletonLines label="Loading offers…" height={38} />
                      ) : activeOffers.length === 0 ? (
                        <div
                          className="pe-empty-inline"
                          style={{ padding: "20px 12px" }}
                        >
                          <div
                            className="pe-empty-icon"
                            aria-hidden="true"
                            style={{ width: 48, height: 48 }}
                          >
                            <svg
                              viewBox="0 0 24 24"
                              width="22"
                              height="22"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.8"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="M3 9a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4V9z" />
                              <line x1="9" y1="12" x2="15" y2="12" />
                            </svg>
                          </div>
                          <strong style={{ fontSize: 15 }}>
                            No active offers
                          </strong>
                          <span>
                            Launch one above to apply student discounts.
                          </span>
                        </div>
                      ) : (
                        activeOffers.slice(0, 3).map((offer) => {
                          const label =
                            offer.kind === "early"
                              ? "Early Bird"
                              : "Group Squad";
                          const count =
                            offer.eventIds?.length || offer.events?.length || 0;
                          return (
                            <div
                              className="admin-offer-item"
                              key={offer._id + (offer.cycleId || "")}
                            >
                              <div>
                                <b>{offer.title}</b>
                                <small>
                                  {count} {count === 1 ? "event" : "events"}
                                </small>
                              </div>
                              <div className="admin-kpi-bar">
                                <span
                                  data-tone={
                                    offer.kind === "early" ? "green" : undefined
                                  }
                                  style={{ width: "65%" }}
                                />
                              </div>
                              <small>
                                {label} · {offer.redeemed || 0} redeemed
                              </small>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </aside>
                </section>

                <RecentActivity key={eventFilter} eventFilter={eventFilter} />

                {/* Conditional payment recovery */}
                {unissued.length > 0 && (
                  <section className="admin-alert-grid">
                    <article className="admin-panel">
                      <div className="admin-panel-head">
                        <h2>Unissued paid orders ({unissued.length})</h2>
                      </div>
                      {unissued.map((order) => (
                        <div className="admin-alert-row" key={order._id}>
                          <div>
                            <b>{order.userId?.name || "Student"}</b>
                            <div
                              style={{ fontSize: 12, color: "var(--muted)" }}
                            >
                              {order.eventId?.title} · {formatINR(order.amount)}
                            </div>
                          </div>
                          <AsyncButton
                            type="button"
                            className="secondary-action"
                            style={{
                              height: 34,
                              padding: "0 12px",
                              fontSize: 12,
                            }}
                            onClick={() => handleReverify(order._id)}
                          >
                            Re-verify &amp; Issue
                          </AsyncButton>
                        </div>
                      ))}
                    </article>
                  </section>
                )}
              </>
            )}
          </>
        )}
      </main>
    </Layout>
  );
}
export default AdminDashboardPage;
