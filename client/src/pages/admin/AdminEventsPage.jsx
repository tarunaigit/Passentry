import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "../../utils/toast";
import { Layout } from "../../components/layout/Layout";
import { EventPoster } from "../../components/events/EventPoster";
import {
  FestivalSelect,
  FestivalOption,
} from "../../components/ui/FestivalSelect";
import { EmptyState } from "../../components/ui/EmptyState";
import {
  AdminEventsSkeleton,
  AsyncButton,
  Skeleton,
} from "../../components/ui/Skeleton";
import { PortalIcon } from "../../components/ui/PortalIcon";
import { useApi } from "../../hooks/useApi";
import { apiFetch } from "../../api/client";
import { useAuth } from "../../context/AuthContext";
import { formatISTTimeOnly } from "../../utils/format";
import "./admin-events.css";

const CATEGORY_ORDER = [
  "Proshow",
  "Cultural",
  "Tech",
  "Workshops",
  "Gaming",
  "Sports",
];

export function AdminEventsPage() {
  const { user } = useAuth();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [venue, setVenue] = useState("all");
  const [status, setStatus] = useState("all");

  const {
    data,
    loading,
    error: loadFailed,
    refetch: loadEvents,
  } = useApi(user?.role === "admin" ? "/api/admin/analytics" : null);
  const offersApi = useApi(user?.role === "admin" ? "/api/offers" : null);

  useEffect(() => {
    if (loadFailed)
      toast.error(loadFailed.message, { toastId: "AdminEvents-load" });
  }, [loadFailed]);

  const events = data?.events || [];
  const now = Date.now();
  const activeOffers = (offersApi.data?.offers || []).filter(
    (o) => o.state === "Active" && Date.parse(o.expiresAt) > now,
  );

  const eventOfferKinds = (eventId) => {
    const kinds = new Set();
    for (const offer of activeOffers) {
      if (
        offer.events?.some((e) => e._id === eventId) ||
        offer.eventIds?.includes(eventId)
      ) {
        kinds.add(offer.kind);
      }
    }
    return kinds;
  };

  const categoryOptions = [
    { value: "all", label: "All Events", count: events.length },
    ...CATEGORY_ORDER.map((value) => ({
      value,
      label: value,
      count: events.filter((ev) => ev.category === value).length,
    })).filter((option) => option.count > 0),
  ];
  const venues = [
    ...new Set(events.map((ev) => ev.venue).filter(Boolean)),
  ].sort();
  const effectiveStatus = (ev) => {
    if (
      ev.status &&
      !["Cancelled", "Draft"].includes(ev.status) &&
      ev.endsAt &&
      new Date(ev.endsAt).getTime() <= Date.now()
    ) {
      return "Completed";
    }
    return ev.status;
  };
  const statuses = [
    ...new Set(events.map((ev) => effectiveStatus(ev)).filter(Boolean)),
  ].sort();

  const query = search.trim().toLowerCase();
  const visibleEvents = events.filter((ev) => {
    const shownStatus = effectiveStatus(ev);
    const matchQuery =
      !query ||
      [ev.title, ev.category, ev.venue, shownStatus]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(query));
    const matchCat = category === "all" || ev.category === category;
    const matchVenue = venue === "all" || ev.venue === venue;
    const matchStatus = status === "all" || shownStatus === status;
    return matchQuery && matchCat && matchVenue && matchStatus;
  });

  const handleExportCsv = async () => {
    try {
      const res = await apiFetch("/api/admin/attendees/export?eventId=all", {
        rawResponse: true,
      });
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "passentry-bookings.csv";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success("Exported bookings CSV.");
    } catch (err) {
      toast.error(err.message);
    }
  };

  const statusChip = (s) => {
    if (s === "Published") return { cls: "manage-chip--live", label: "Live" };
    if (s === "Sold out")
      return { cls: "manage-chip--sold", label: "Sold Out" };
    if (s === "Cancelled")
      return { cls: "manage-chip--cancelled", label: "Cancelled" };
    return { cls: "manage-chip--draft", label: s || "Draft" };
  };

  return (
    <Layout
      pageLoading={loading && !data}
      className="operations manage-page"
      sectionId="events"
      sectionReady={!loading}
    >
      <main className="manage-main">
        <header className="manage-head">
          <div>
            <h1>
              Manage <span>Campus Events</span>
            </h1>
            <p>
              Create, edit, and track ticket sales, venues, and active offers
              across all campus events.
            </p>
          </div>
          <div className="manage-head-actions">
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

        <section className="manage-toolbar" aria-label="Filter events">
          <label className="manage-search">
            <span className="sr-only">Search events</span>
            <svg
              viewBox="0 0 24 24"
              width="16"
              height="16"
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
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search events or venues…"
            />
          </label>

          <div
            className="manage-cat-chips"
            role="group"
            aria-label="Categories"
          >
            {categoryOptions.map(({ value, label, count }) => (
              <button
                key={value}
                type="button"
                aria-pressed={category === value}
                onClick={() => setCategory(value)}
              >
                {label}
                {!loading && ` (${count})`}
              </button>
            ))}
          </div>

          <div className="manage-selects">
            <FestivalSelect
              className="manage-category"
              aria-label="Filter by category"
              value={category}
              onValueChange={setCategory}
            >
              {categoryOptions.map(({ value, label, count }) => (
                <FestivalOption key={value} value={value}>
                  {label}
                  {!loading && ` (${count})`}
                </FestivalOption>
              ))}
            </FestivalSelect>
            <FestivalSelect
              aria-label="Filter by venue"
              value={venue}
              onValueChange={setVenue}
            >
              <FestivalOption value="all">All Venues</FestivalOption>
              {venues.map((v) => (
                <FestivalOption key={v} value={v}>
                  {v}
                </FestivalOption>
              ))}
            </FestivalSelect>
            <FestivalSelect
              aria-label="Filter by status"
              value={status}
              onValueChange={setStatus}
            >
              <FestivalOption value="all">Status: All</FestivalOption>
              {statuses.map((s) => (
                <FestivalOption key={s} value={s}>
                  {s}
                </FestivalOption>
              ))}
            </FestivalSelect>
          </div>
        </section>

        {loading && <AdminEventsSkeleton count={3} />}

        {!loading && loadFailed && (
          <button
            type="button"
            onClick={loadEvents}
            className="secondary-action"
            style={{ justifySelf: "start", height: 38, padding: "0 16px" }}
          >
            Retry loading events
          </button>
        )}

        {!loading && !loadFailed && !visibleEvents.length && (
          <EmptyState
            heading="Manage events"
            count="events"
            title="No matching events"
            message="Try clearing your search or changing the category, venue, or status filters."
            onAction={() => {
              setSearch("");
              setCategory("all");
              setVenue("all");
              setStatus("all");
            }}
            actionLabel="Reset Filters"
          />
        )}

        {!loading && visibleEvents.length > 0 && (
          <>
            <div className="manage-list">
              {visibleEvents.map((ev) => {
                const pct = ev.capacity
                  ? Math.min(
                      100,
                      Math.round((ev.bookedCount / ev.capacity) * 100),
                    )
                  : 0;
                const offers = eventOfferKinds(ev._id);
                const badge = statusChip(effectiveStatus(ev));
                return (
                  <article className="manage-card" key={ev._id}>
                    <Link
                      to={`/admin/events/${ev._id}/edit`}
                      className="manage-poster"
                      tabIndex={-1}
                      aria-hidden="true"
                    >
                      <EventPoster event={ev} alt="" loading="lazy" />
                    </Link>

                    <div className="manage-info">
                      <h2>
                        <Link to={`/admin/events/${ev._id}/edit`}>
                          {ev.title}
                        </Link>
                      </h2>
                      <p className="manage-sub">
                        {ev.category} · {formatISTTimeOnly(ev.startsAt)} ·{" "}
                        {ev.venue}
                      </p>
                      <div className="manage-sales-row">
                        <div className="manage-progress">
                          <span>
                            {ev.bookedCount} / {ev.capacity}{" "}
                            {ev.price ? "sold" : "registered"} ({pct}%)
                          </span>
                          <div className="manage-progress-track">
                            <span style={{ width: pct + "%" }} />
                          </div>
                        </div>
                        <div className="manage-chips">
                          {offersApi.loading && !!ev.price && (
                            <Skeleton width={84} height={22} variant="pill" />
                          )}
                          {offers.has("early") && (
                            <span className="manage-chip manage-chip--early">
                              Early Bird (25%)
                            </span>
                          )}
                          {offers.has("group") && (
                            <span className="manage-chip manage-chip--group">
                              Group Squad
                            </span>
                          )}
                          {!ev.price && (
                            <span className="manage-chip manage-chip--free">
                              Free Entry
                            </span>
                          )}
                          <span className={`manage-chip ${badge.cls}`}>
                            ● {badge.label}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="manage-card-actions">
                      <Link
                        to={`/admin/events/${ev._id}/edit`}
                        className="manage-action-btn"
                      >
                        {ev.status === "Cancelled" ? (
                          "View Details"
                        ) : (
                          <>
                            <svg
                              viewBox="0 0 24 24"
                              width="14"
                              height="14"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2.1"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden="true"
                            >
                              <path d="M12 20h9" />
                              <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                            </svg>
                            Edit
                          </>
                        )}
                      </Link>
                      <Link
                        to={`/admin/bookings?eventId=${ev._id}`}
                        className="pe-primary manage-action-btn manage-action-btn--primary"
                      >
                        <PortalIcon name="ticket" size={14} />
                        Bookings
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
            <footer className="manage-foot">
              <span>
                Showing {visibleEvents.length} of {events.length} campus events
              </span>
            </footer>
          </>
        )}
      </main>
    </Layout>
  );
}
export default AdminEventsPage;
