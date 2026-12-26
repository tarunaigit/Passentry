import React, { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "../../utils/toast";
import { Layout } from "../../components/layout/Layout";
import {
  FestivalSelect,
  FestivalOption,
} from "../../components/ui/FestivalSelect";
import {
  AsyncButton,
  DirectoryStatsSkeleton,
  Skeleton,
  TableSkeletonRows,
} from "../../components/ui/Skeleton";
import { useApi } from "../../hooks/useApi";
import { apiFetch } from "../../api/client";
import { formatINR } from "../../utils/format";
import "./admin-directory.css";

const CATEGORIES = [
  "Tech",
  "Cultural",
  "Workshops",
  "Proshow",
  "Gaming",
  "Sports",
];

function fmtDate(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function paymentPillClass(status) {
  if (status === "Paid" || status === "Free") return "admin-pill--green";
  if (status === "Pending") return "admin-pill--amber";
  if (status === "Failed") return "admin-pill--red";
  return "admin-pill--slate";
}

function bookingPillClass(status) {
  if (status === "Confirmed") return "admin-pill--green";
  if (status === "Pending") return "admin-pill--amber";
  return "admin-pill--red";
}

export function AdminBookingsPage() {
  const [searchParams] = useSearchParams();
  const initialEvent = searchParams.get("eventId") || "all";

  const [eventId, setEventId] = useState(initialEvent);
  const [category, setCategory] = useState("all");
  const [bookingStatus, setBookingStatus] = useState("all");
  const [paymentStatus, setPaymentStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);

  const query = useMemo(() => {
    const p = new URLSearchParams({
      eventId,
      category,
      bookingStatus,
      paymentStatus,
      search,
      page: String(page),
      limit: "10",
    });
    return `/api/admin/bookings?${p.toString()}`;
  }, [eventId, category, bookingStatus, paymentStatus, search, page]);

  const { data, loading, error, refetch } = useApi(query);
  const summary = data?.summary || {
    totalBookings: 0,
    totalValue: 0,
    confirmed: 0,
    totalRevenue: 0,
    cancelled: 0,
    allCount: 0,
    paymentsCount: 0,
  };
  const bookings = data?.bookings || [];
  const events = data?.events || [];
  const pagination = data?.pagination || {
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 1,
  };
  const confirmRate =
    summary.totalBookings > 0
      ? ((summary.confirmed / summary.totalBookings) * 100).toFixed(1)
      : "0.0";

  function resetFilters() {
    setEventId("all");
    setCategory("all");
    setBookingStatus("all");
    setPaymentStatus("all");
    setSearch("");
    setPage(1);
  }

  async function exportCsv() {
    try {
      const res = await apiFetch(
        `/api/admin/attendees/export?eventId=${eventId}`,
        { rawResponse: true },
      );
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "passentry-bookings.csv";
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(err.message || "Export failed.");
    }
  }

  const startItem =
    pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const endItem = Math.min(
    pagination.total,
    pagination.page * pagination.limit,
  );

  return (
    <Layout className="operations admin-dir" pageLoading={loading && !data}>
      <main className="admin-dir-main">
        <header className="admin-dir-head">
          <div>
            <h1>
              Campus <span>Bookings</span>
            </h1>
            <p>
              Manage event registrations, tickets, payments and cancellations in
              one place.
            </p>
          </div>
          <div className="admin-dir-actions">
            <AsyncButton
              type="button"
              className="pe-primary admin-dir-export"
              onClick={exportCsv}
              icon={
                <svg
                  viewBox="0 0 24 24"
                  width="15"
                  height="15"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.1"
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

        {loading ? (
          <DirectoryStatsSkeleton bookings />
        ) : (
          <section className="admin-dir-kpis" aria-label="Booking metrics">
            <article className="admin-dir-kpi">
              <div className="admin-dir-kpi-top">
                <span>Total Bookings</span>
              </div>
              <strong>{summary.totalBookings.toLocaleString("en-IN")}</strong>
              <small>{formatINR(summary.totalValue)} total value</small>
            </article>
            <article className="admin-dir-kpi">
              <div className="admin-dir-kpi-top">
                <span>Confirmed</span>
              </div>
              <strong>{summary.confirmed.toLocaleString("en-IN")}</strong>
              <small>{confirmRate}% confirmation rate</small>
            </article>
            <article className="admin-dir-kpi">
              <div className="admin-dir-kpi-top">
                <span>Total Revenue</span>
              </div>
              <strong>
                {summary.totalRevenue ? formatINR(summary.totalRevenue) : "₹0"}
              </strong>
              <small>Processed via Razorpay</small>
            </article>
            <article className="admin-dir-kpi">
              <div className="admin-dir-kpi-top">
                <span>Cancelled</span>
              </div>
              <strong>{summary.cancelled.toLocaleString("en-IN")}</strong>
              <small>Cancelled bookings</small>
            </article>
          </section>
        )}

        <section className="admin-dir-filters" aria-label="Filter bookings">
          <label className="admin-dir-search">
            <svg
              viewBox="0 0 24 24"
              width="15"
              height="15"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              type="search"
              placeholder="Search booking ID, student name, email or transaction ID…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </label>
          <FestivalSelect
            aria-label="Filter by event"
            className="admin-dir-festival-select"
            value={eventId}
            onValueChange={(v) => {
              setEventId(v);
              setPage(1);
            }}
          >
            <FestivalOption value="all">All Events</FestivalOption>
            {events.map((ev) => (
              <FestivalOption key={ev._id} value={ev._id}>
                {ev.title}
              </FestivalOption>
            ))}
          </FestivalSelect>
          <FestivalSelect
            aria-label="Filter by category"
            className="admin-dir-festival-select"
            value={category}
            onValueChange={(v) => {
              setCategory(v);
              setPage(1);
            }}
          >
            <FestivalOption value="all">Category: All</FestivalOption>
            {CATEGORIES.map((c) => (
              <FestivalOption key={c} value={c}>
                {c}
              </FestivalOption>
            ))}
          </FestivalSelect>
          <FestivalSelect
            aria-label="Filter by booking status"
            className="admin-dir-festival-select"
            value={bookingStatus}
            onValueChange={(v) => {
              setBookingStatus(v);
              setPage(1);
            }}
          >
            <FestivalOption value="all">Booking: All</FestivalOption>
            <FestivalOption value="Confirmed">Confirmed</FestivalOption>
            <FestivalOption value="Pending">Pending</FestivalOption>
            <FestivalOption value="Cancelled">Cancelled</FestivalOption>
          </FestivalSelect>
          <FestivalSelect
            aria-label="Filter by payment status"
            className="admin-dir-festival-select"
            value={paymentStatus}
            onValueChange={(v) => {
              setPaymentStatus(v);
              setPage(1);
            }}
          >
            <FestivalOption value="all">Payment: All</FestivalOption>
            <FestivalOption value="Paid">Paid</FestivalOption>
            <FestivalOption value="Free">Free</FestivalOption>
            <FestivalOption value="Pending">Pending</FestivalOption>
            <FestivalOption value="Failed">Failed</FestivalOption>
          </FestivalSelect>
          <button
            type="button"
            className="admin-dir-clear"
            onClick={resetFilters}
          >
            Clear
          </button>
        </section>

        {error && (
          <button
            type="button"
            className="admin-dir-export"
            style={{ width: "fit-content" }}
            onClick={refetch}
          >
            Retry loading bookings
          </button>
        )}

        <section className="admin-dir-card" aria-label="Bookings table">
          <div className="admin-dir-scroll">
            <table className="admin-dir-table">
              <thead>
                <tr>
                  <th>Booking ID</th>
                  <th>Student</th>
                  <th>Event</th>
                  <th>Ticket Quantity</th>
                  <th>Booking Date</th>
                  <th>Amount</th>
                  <th>Payment Status</th>
                  <th>Booking Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading && (
                  <TableSkeletonRows
                    rows={6}
                    columns={9}
                    label="Loading bookings…"
                    cellWidths={[
                      "72%",
                      "78%",
                      "70%",
                      "52%",
                      "64%",
                      "54%",
                      "58%",
                      "58%",
                      "50%",
                    ]}
                  />
                )}
                {!loading && !bookings.length && (
                  <tr>
                    <td colSpan={9}>
                      <div className="pe-empty-inline">
                        <span className="pe-empty-icon" aria-hidden="true">
                          <svg
                            viewBox="0 0 24 24"
                            width="28"
                            height="28"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M3 9a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4V9z" />
                            <line x1="9" y1="12" x2="15" y2="12" />
                          </svg>
                        </span>
                        <strong>No bookings yet</strong>
                        <span>
                          Bookings will appear here when students register.
                        </span>
                        {(search ||
                          eventId !== "all" ||
                          category !== "all" ||
                          bookingStatus !== "all" ||
                          paymentStatus !== "all") && (
                          <button
                            type="button"
                            className="secondary-action"
                            onClick={resetFilters}
                          >
                            Clear filters
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )}
                {!loading &&
                  bookings.map((row) => (
                    <tr key={row._id}>
                      <td className="admin-dir-mono">{row.bookingCode}</td>
                      <td>
                        <div className="admin-dir-person">
                          <div>
                            <strong>{row.studentName}</strong>
                            <small>
                              {row.studentEmail}
                              {row.department ? ` · ${row.department}` : ""}
                            </small>
                          </div>
                        </div>
                      </td>
                      <td style={{ fontWeight: 600 }}>
                        {row.eventTitle}
                        {row.archived && (
                          <small>
                            {" "}
                            &middot;{" "}
                            {new Date(row.eventStartsAt).toLocaleDateString(
                              "en-IN",
                              { timeZone: "Asia/Kolkata" },
                            )}
                          </small>
                        )}
                      </td>
                      <td>
                        {row.quantity}{" "}
                        {row.quantity === 1 ? "ticket" : "tickets"}
                      </td>
                      <td
                        style={{
                          whiteSpace: "nowrap",
                          color: "var(--muted)",
                          fontSize: 12.5,
                        }}
                      >
                        {fmtDate(row.createdAt)}
                      </td>
                      <td
                        style={{
                          fontWeight: 700,
                          fontVariantNumeric: "tabular-nums",
                        }}
                      >
                        {row.amount > 0 ? formatINR(row.amount) : "Free"}
                      </td>
                      <td>
                        <span
                          className={`admin-pill ${paymentPillClass(row.paymentStatus)}`}
                        >
                          {row.paymentStatus}
                        </span>
                      </td>
                      <td>
                        <span
                          className={`admin-pill ${bookingPillClass(row.bookingStatus)}`}
                        >
                          {row.bookingStatus}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="admin-dir-view-btn"
                          onClick={() => setSelected(row)}
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          <footer className="admin-dir-foot">
            {loading ? (
              <Skeleton width={160} height={15} />
            ) : (
              <span>
                Showing {startItem}–{endItem} of {pagination.total} bookings
              </span>
            )}
            <div className="admin-dir-pager">
              <button
                type="button"
                disabled={pagination.page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </button>
              <button type="button" aria-current="page">
                {pagination.page}
              </button>
              <button
                type="button"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          </footer>
        </section>

        {selected && (
          <div
            className="admin-dir-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="Booking details"
            onClick={() => setSelected(null)}
          >
            <div
              className="admin-dir-modal"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="admin-dir-modal-head">
                <div>
                  <h2>Booking {selected.bookingCode}</h2>
                  <p>
                    {selected.eventTitle}
                    {selected.archived &&
                      " - " + fmtDate(selected.eventStartsAt)}
                  </p>
                </div>
                <button
                  type="button"
                  className="admin-dir-close"
                  aria-label="Close"
                  onClick={() => setSelected(null)}
                >
                  ×
                </button>
              </div>
              <dl className="admin-dir-dl">
                <div>
                  <dt>Student</dt>
                  <dd>{selected.studentName}</dd>
                </div>
                <div>
                  <dt>Email</dt>
                  <dd>{selected.studentEmail}</dd>
                </div>
                <div>
                  <dt>Department</dt>
                  <dd>{selected.department || "—"}</dd>
                </div>
                <div>
                  <dt>Tickets</dt>
                  <dd>
                    {selected.quantity}{" "}
                    {selected.quantity === 1 ? "ticket" : "tickets"}
                  </dd>
                </div>
                <div>
                  <dt>Amount</dt>
                  <dd>
                    {selected.amount > 0 ? formatINR(selected.amount) : "Free"}
                  </dd>
                </div>
                <div>
                  <dt>Booked At</dt>
                  <dd>{fmtDate(selected.createdAt)}</dd>
                </div>
                <div>
                  <dt>Payment Status</dt>
                  <dd>
                    <span
                      className={`admin-pill ${paymentPillClass(selected.paymentStatus)}`}
                    >
                      {selected.paymentStatus}
                    </span>
                  </dd>
                </div>
                <div>
                  <dt>Booking Status</dt>
                  <dd>
                    <span
                      className={`admin-pill ${bookingPillClass(selected.bookingStatus)}`}
                    >
                      {selected.bookingStatus}
                    </span>
                  </dd>
                </div>
                {selected.razorpayPaymentId && (
                  <div>
                    <dt>Payment ID</dt>
                    <dd className="admin-dir-mono">
                      {selected.razorpayPaymentId}
                    </dd>
                  </div>
                )}
              </dl>
              {selected.tickets?.length > 0 && (
                <div>
                  <strong
                    style={{
                      fontSize: 12.5,
                      color: "var(--muted)",
                      textTransform: "uppercase",
                      letterSpacing: ".04em",
                    }}
                  >
                    Issued Passes
                  </strong>
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      gap: 6,
                      marginTop: 8,
                    }}
                  >
                    {selected.tickets.map((t) => (
                      <span
                        className="admin-pill admin-pill--violet admin-dir-mono"
                        key={t.ticketCode}
                      >
                        {t.ticketCode}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              <div className="admin-dir-modal-actions">
                <button
                  type="button"
                  className="admin-dir-view-btn"
                  onClick={() => setSelected(null)}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </Layout>
  );
}

export default AdminBookingsPage;
