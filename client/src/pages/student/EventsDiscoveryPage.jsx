import React, { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { Layout } from "../../components/layout/Layout";
import { EmptyState } from "../../components/ui/EmptyState";
import { EventCardSkeletonGrid } from "../../components/ui/Skeleton";
import {
  DirectoryFilters,
  initialFilters,
} from "../../components/events/DirectoryFilters";
import {
  FestivalHome,
  FestivalGuide,
  EventCard,
  categories,
} from "../../components/events/FestivalHome";
import { HomePlanner } from "../../components/planner/PlannerPrompt";
import { useApi } from "../../hooks/useApi";
import { buildPageItems } from "../../utils/pagination";
import { eventDateIST, hasOpenPasses } from "../../utils/festivalDays";

const PAGE_SIZE = 6;
const sorts = {
  popular: [
    "Most popular",
    (a, b) =>
      Number(hasOpenPasses(b)) - Number(hasOpenPasses(a)) ||
      b.bookedCount - a.bookedCount ||
      Number(b.featured) - Number(a.featured),
  ],
  soonest: [
    "Soonest first",
    (a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt),
  ],
  low: ["Lowest price", (a, b) => a.price - b.price],
  high: ["Highest price", (a, b) => b.price - a.price],
  seats: ["Most seats left", (a, b) => b.seatsLeft - a.seatsLeft],
};

export function EventsDiscoveryPage() {
  const location = useLocation();
  const home = location.pathname === "/";
  const catalog = useApi("/api/events?view=catalog");
  const { data, refetch } = catalog;
  const listing = { ...catalog, loading: catalog.loading && !data };
  useEffect(() => {
    const demo = data?.events.filter((event) => event.isDemo);
    if (!demo?.length) return;
    const end = Math.max(...demo.map((event) => Date.parse(event.endsAt)));
    // Refresh an open tab at the festival boundary without polling.
    if (!(end > Date.now())) return;
    let timer;
    const check = () => {
      const remaining = end - Date.now();
      if (remaining <= 0) refetch();
      else timer = setTimeout(check, Math.min(remaining, 2147483647));
    };
    check();
    return () => clearTimeout(timer);
  }, [data, refetch]);
  const expanded = location.hash === "#event-directory";
  useEffect(() => {
    if (expanded && !listing.loading)
      document
        .getElementById(location.hash.slice(1))
        ?.scrollIntoView({ block: "start" });
  }, [expanded, location.key, location.hash, listing.loading]);
  return (
    <Layout pageLoading={listing.loading}>
      <main className="discovery">
        {home && <FestivalHome expanded={expanded} listing={listing} />}
        {(!home || expanded) && (
          <EventDirectory
            listing={listing}
            embedded={home}
            key={location.key}
            query={new URLSearchParams(location.search)}
          />
        )}
        {home && <HomePlanner events={listing.data?.events || []} />}
        {home && <FestivalGuide events={listing.data?.events || []} />}
      </main>
    </Layout>
  );
}

function EventDirectory({ query, embedded, listing }) {
  const Title = embedded ? "h2" : "h1";
  const [filters, setFilters] = useState(() => ({
    ...initialFilters,
    date: query.get("date") || "",
    categories: categories.filter((c) => c === query.get("category")),
    availability: query.has("available") ? "available" : "all",
    price: query.get("price") === "free" ? "0" : "all",
    search: query.get("q") || "",
  }));
  const [page, setPage] = useState(() => {
    const n = Number(query.get("page"));
    return Number.isInteger(n) && n >= 1 ? n : 1;
  });
  const syncPageUrl = (number) => {
    const params = new URLSearchParams(window.location.search);
    if (number > 1) params.set("page", String(number));
    else params.delete("page");
    const nextSearch = params.toString();
    const nextUrl =
      window.location.pathname +
      (nextSearch ? `?${nextSearch}` : "") +
      window.location.hash;
    window.history.replaceState(window.history.state, "", nextUrl);
  };
  const { data, loading, error, refetch } = listing;
  const events = data?.events || [];
  const dates = [
    ...new Set(events.map((e) => eventDateIST(e.startsAt))),
  ].sort();
  const update = (patch) => {
    setFilters((f) => ({ ...f, ...patch }));
    setPage(1);
    syncPageUrl(1);
  };
  const reset = () => update(initialFilters);
  const { price, search, sortBy } = filters;
  const active = Boolean(
    search.trim() ||
    filters.date ||
    filters.categories.length ||
    filters.venue ||
    filters.availability !== "all" ||
    price !== "all",
  );
  const filtered = events
    .filter(
      (e) =>
        (!filters.date || eventDateIST(e.startsAt) === filters.date) &&
        (!filters.venue || filters.venue === e.venue) &&
        (!filters.categories.length ||
          filters.categories.includes(e.category)) &&
        (price === "all" || e.price <= Number(price)) &&
        (filters.availability !== "available" || hasOpenPasses(e)) &&
        [e.title, e.description, e.venue, e.category].some((value) =>
          value?.toLowerCase().includes(search.trim().toLowerCase()),
        ),
    )
    .sort(sorts[sortBy][1]);
  const pageCount = Math.ceil(filtered.length / PAGE_SIZE);
  const currentPage = pageCount ? Math.min(page, pageCount) : 1;
  const start = (currentPage - 1) * PAGE_SIZE;
  const shown = filtered.slice(start, start + PAGE_SIZE);
  const changePage = (number) => {
    setPage(number);
    syncPageUrl(number);
    document
      .getElementById("event-directory")
      .scrollIntoView({ block: "start" });
  };

  return (
    <section className="festival-width catalog" id="event-directory">
      <Title>
        Explore{" "}
        <span>
          {data && events.length > 0 ? events.length + " " : ""}College Events
        </span>
      </Title>
      <p>
        Discover, filter, and book passes for concerts, hackathons, workshops
        and cultural nights.
      </p>
      <DirectoryFilters
        loading={loading}
        events={events}
        dates={dates}
        filters={filters}
        update={update}
        sortOptions={Object.entries(sorts).map(([key, [label]]) => [
          key,
          label,
        ])}
        resultCount={filtered.length}
        reset={
          data && filtered.length && (active || sortBy !== "popular")
            ? reset
            : null
        }
      />
      {loading ? (
        <EventCardSkeletonGrid count={6} label="Loading events" />
      ) : error ? (
        <EmptyState
          title="Couldn’t load events"
          onAction={refetch}
          actionLabel="Retry"
        />
      ) : shown.length ? (
        <section aria-label="Festival events" className="event-grid">
          {shown.map((event) => (
            <EventCard key={event._id} event={event} />
          ))}
        </section>
      ) : (
        <EmptyState
          heading="Festival lineup"
          count="events"
          title={active ? "No matching events" : "Lineup coming soon"}
          message={
            active
              ? "Try a different date, category or venue."
              : "Published events will appear here."
          }
          onAction={active ? reset : refetch}
          actionLabel={active ? "Reset filters" : "Refresh"}
        />
      )}
      {!!shown.length && (
        <div className="catalog-bottom">
          <span aria-live="polite">
            Showing {start + 1}–{start + shown.length} of {filtered.length}{" "}
            college events
          </span>
          {pageCount > 1 && (
            <nav className="fest-pagination" aria-label="Events pagination">
              <button
                disabled={currentPage === 1}
                onClick={() => changePage(currentPage - 1)}
              >
                Previous
              </button>
              {buildPageItems(currentPage, pageCount).map((item, i) =>
                item === "ellipsis" ? (
                  <span key={"more" + i}>…</span>
                ) : (
                  <button
                    key={item}
                    aria-current={currentPage === item ? "page" : undefined}
                    onClick={() => changePage(item)}
                  >
                    {item}
                  </button>
                ),
              )}
              <button
                disabled={currentPage === pageCount}
                onClick={() => changePage(currentPage + 1)}
              >
                Next
              </button>
            </nav>
          )}
        </div>
      )}
    </section>
  );
}
