import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { EmptyState } from "../../components/ui/EmptyState";
import { PageSpinner, ScheduleSkeleton, MetricSkeleton } from "../../components/ui/Skeleton";
import { EventPoster } from "../../components/events/EventPoster";
import { Layout } from "../../components/layout/Layout";
import { PortalIcon } from "../../components/ui/PortalIcon";
import {
  EventCategoryTabs,
  EventCategorySelect,
} from "../../components/events/EventCategoryTabs";
import { useApi } from "../../hooks/useApi";
import { useRefresh } from "../../hooks/useRefresh";
import {
  eventDateIST,
  eventStatus,
  festivalDays,
} from "../../utils/festivalDays";
import { formatINR } from "../../utils/format";
import "./schedule.css";

const clock = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});
const time = (instant) => clock.format(new Date(instant)).toUpperCase();
const range = (e) =>
  time(e.startsAt) +
  " – " +
  (eventDateIST(e.startsAt) === eventDateIST(e.endsAt)
    ? time(e.endsAt)
    : "Overnight");
const categoryName = (key) => (key === "Proshow" ? "Pro-Shows" : key);
const shortRange = (e) => range(e).replace(/ (AM|PM) – (.+) \1$/, "–$2 $1");
const ended = (e) => ["Ended", "Cancelled"].includes(e.phase);

function EventPreview({ event: e, day, panel, mine, checkedIn }) {
  const open = e.phase === "Published" && e.seatsLeft > 0;
  const path = "/events/" + e._id;
  const price = e.early ? e.early.perStudentPaise / 100 : e.price;
  const discount = e.early && Math.round(100 * (1 - price / e.price));
  const group = e.group;
  return (
    <aside
      className="agenda-preview"
      ref={panel}
      tabIndex={-1}
      aria-label="Event details"
    >
      <div className="agenda-photo">
        <EventPoster event={e} alt="" />
        <div>
          <span className="agenda-tag" data-category={e.category}>
            {categoryName(e.category)}
          </span>
          {e.early && (
            <span className="agenda-tag early">
              Early Bird{discount ? " −" + discount + "%" : ""}
            </span>
          )}
        </div>
      </div>
      <div className="agenda-copy">
        <div className="agenda-line">
          <h2>
            <Link to={path}>{e.title}</Link>
          </h2>
          <span
            className="agenda-tag"
            data-status={mine ? "Published" : e.phase}
          >
            {mine
              ? checkedIn
                ? "Checked in"
                : "Confirmed"
              : open
                ? "Open for Booking"
                : e.phase}
          </span>
        </div>
        <div className="agenda-facts">
          <span>
            <PortalIcon name="calendar" size={14} />
            {day.short} · {shortRange(e)}
          </span>
          <span>
            <PortalIcon name="pin" size={14} />
            {e.venue}
          </span>
          <span>
            <PortalIcon name="id" size={14} />
            {e.gate ? "Entry via " + e.gate : "Gate to be announced"}
          </span>
          <span>
            <PortalIcon name="ticket" size={14} />
            Digital QR Pass
          </span>
        </div>
        <p>{e.description}</p>
        {!ended(e) && (
          <div>
            <div className="agenda-line">
              <small>Seats Remaining</small>
              <b>
                {e.seatsLeft} / {e.capacity}
              </b>
            </div>
            <div className="agenda-meter">
              <i
                style={{
                  width: Math.min(100, (100 * e.seatsLeft) / e.capacity) + "%",
                }}
              />
            </div>
          </div>
        )}
        {mine ? (
          <Link
            className="pe-primary"
            to={checkedIn || ended(e) ? "/tickets?tab=past" : "/tickets"}
          >
            <PortalIcon name="ticket" size={15} /> My Tickets
          </Link>
        ) : (
          <div className="agenda-purchase">
            <div>
              <strong>
                {e.pricingPending ? (
                  <MetricSkeleton digits={4} />
                ) : (
                  formatINR(price)
                )}
              </strong>{" "}
              {e.early && <del>{formatINR(e.price)}</del>}
              {group && (
                <Link to={path + "?size=" + group.quantity + "#checkout"}>
                  Group of {group.quantity} ·{" "}
                  {formatINR(group.perStudentPaise / 100)} each
                </Link>
              )}
            </div>
            <Link className="pe-primary" to={path + (open ? "#checkout" : "")}>
              {open && e.pricingPending
                ? "Book Pass"
                : open
                  ? price
                    ? "Book Pass · " + formatINR(price)
                    : "Register Free"
                  : "View Details"}{" "}
              <PortalIcon name="arrow" size={15} />
            </Link>
          </div>
        )}
        {!mine && open && !e.live && (
          <Link
            className="secondary-action"
            to="/planner"
            state={{ scheduleEventId: e._id }}
          >
            <PortalIcon name="plus" size={15} /> Add to Smart Planner
          </Link>
        )}
      </div>
    </aside>
  );
}

function Schedule({ events: catalog, now, student, onRefresh, loading }) {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const mine = student && params.get("mine") === "1";
  const wallet = useApi(mine ? "/api/tickets/my" : null);
  useRefresh(wallet.refetch, mine, 30000);
  const pending = loading || (mine && !wallet.data && !wallet.error);
  const confirmed = new Map(
    (wallet.data?.tickets || [])
      .filter((t) => t.status === "valid" || t.status === "used")
      .map((t) => [t.eventId?._id, t.status]),
  );
  const events = mine
    ? catalog.filter((e) => e.phase !== "Cancelled" && confirmed.has(e._id))
    : catalog;
  const [dayFilter, setDay] = useState("");
  const [category, setCategory] = useState("");
  const [free, setFree] = useState(false);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState("");
  const panel = useRef(null);
  const today = eventDateIST(now);
  const days = festivalDays([...new Set(catalog.map((e) => e.day))].sort());
  const matches = events.filter(
    (e) =>
      (!category || e.category === category) &&
      (!free || !e.price) &&
      [e.title, e.venue, e.gate]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const options = days.map((d) => ({
    ...d,
    items: matches.filter((e) => e.day === d.key),
  }));
  const populated = options.filter((d) => d.items.length);
  const day =
    populated.find((d) => d.key === dayFilter) ||
    populated.find((d) => d.key >= today) ||
    populated.at(-1);
  const dayIndex = populated.indexOf(day);
  const chooseDay = (d) => {
    setDay(d.key);
    setSelected("");
  };
  const items = day?.items || [];
  const chosen =
    items.find((e) => e._id === selected) ||
    items.find(
      (e) => e.phase === "Published" && !e.live && e.category === "Proshow",
    ) ||
    items.find((e) => e.phase === "Published") ||
    items[0];
  const select = (id) => {
    setSelected(id);
    if (window.matchMedia("(max-width: 900px)").matches) {
      panel.current?.focus({ preventScroll: true });
      panel.current?.scrollIntoView({ block: "start" });
    }
  };
  const reset = () => {
    setCategory("");
    setFree(false);
    setQuery("");
  };
  if (loading) return <PageSpinner />;
  const toggleSchedule = () => {
    if (!student)
      return navigate(
        "/login?redirect=" + encodeURIComponent("/schedule?mine=1"),
      );
    const next = new URLSearchParams(params);
    if (mine) next.delete("mine");
    else next.set("mine", "1");
    setParams(next, { replace: true });
    reset();
  };
  return (
    <>
      <div className="agenda-intro">
        <div>
          <h1>
            Festival <span>Schedule</span>
          </h1>
          <p>
            Live stages, entry gates, and timings across campus. All times in
            IST.
          </p>
        </div>
        <div className="agenda-tools">
          <label className="agenda-search">
            <PortalIcon name="search" size={15} />
            <input
              type="search"
              aria-label="Search the schedule"
              placeholder="Search events, venues, or gates…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="pe-primary"
            aria-pressed={mine}
            onClick={toggleSchedule}
          >
            <PortalIcon name={mine ? "check" : "calendar"} size={16} /> My
            Schedule
          </button>
        </div>
      </div>
      {!pending && options.length > 0 && (
        <div className="agenda-dates" role="group" aria-label="Schedule dates">
          {options.map((d, i) => {
            const past = d.key < today && d.items.every(ended);
            const count = d.items.length;
            return (
              <button
                key={d.key}
                disabled={!count}
                aria-pressed={day?.key === d.key}
                data-past={past}
                onClick={() => chooseDay(d)}
              >
                DAY {String(i + 1).padStart(2, "0")} · {d.short}
                <small>
                  {d.key === today && <span>Today · </span>}
                  {count} {count === 1 ? "event" : "events"}
                  {past && count ? " · Ended" : ""}
                </small>
              </button>
            );
          })}
        </div>
      )}
      {day && (
        <div className="agenda-pager" role="group" aria-label="Schedule dates">
          <button
            aria-label="Previous festival day"
            disabled={dayIndex === 0}
            onClick={() => chooseDay(populated[dayIndex - 1])}
          >
            <PortalIcon name="previous" />
          </button>
          <div aria-live="polite" aria-atomic="true">
            <strong>
              Day {options.indexOf(day) + 1} &middot; {day.short}
            </strong>
            <small>
              {day.key === today
                ? "Today · "
                : day.key < today && day.items.every(ended)
                  ? "Ended · "
                  : ""}
              {day.items.length} {day.items.length === 1 ? "event" : "events"}
            </small>
          </div>
          <button
            aria-label="Next festival day"
            disabled={dayIndex === populated.length - 1}
            onClick={() => chooseDay(populated[dayIndex + 1])}
          >
            <PortalIcon name="next" />
          </button>
        </div>
      )}
      {pending ? (
        <ScheduleSkeleton count={5} />
      ) : (
        <div className="agenda-filters">
          <EventCategorySelect
            events={events}
            value={category}
            onChange={setCategory}
          />
          <EventCategoryTabs
            events={events}
            selected={category ? [category] : free ? ["free"] : []}
            onChange={([key]) => {
              setCategory(key || "");
              if (!key) setFree(false);
            }}
          >
            <button
              className="agenda-free"
              aria-pressed={free}
              onClick={() => setFree(!free)}
            >
              <PortalIcon name="ticket" size={15} /> Free Only (
              {events.filter((e) => !e.price).length})
            </button>
          </EventCategoryTabs>
        </div>
      )}
      {pending ? null : !catalog.length ? (
        <EmptyState
          heading="Schedule"
          count="events"
          title="No events scheduled yet"
          message="Check back for festival dates and times."
          onAction={onRefresh}
        />
      ) : mine && wallet.error ? (
        <EmptyState
          icon="ticket"
          title="Couldn’t load your schedule"
          message="Please try again to load your confirmed events."
          actionLabel="Retry"
          onAction={wallet.refetch}
        />
      ) : mine && !events.length ? (
        <EmptyState
          icon="ticket"
          title="No confirmed events yet"
          message="Book an event to see it appear in your personal schedule."
        >
          <button
            type="button"
            className="secondary-action"
            onClick={toggleSchedule}
          >
            Show all events
          </button>
        </EmptyState>
      ) : !chosen ? (
        <EmptyState
          icon="ticket"
          title="No matching events"
          message="Try clearing your category or day filters."
        >
          <button type="button" className="secondary-action" onClick={reset}>
            Clear filters
          </button>
        </EmptyState>
      ) : (
        <div className="agenda-layout">
          <section className="agenda-day">
            <h2>{day.short}</h2>
            <ol>
              {items.map((e) => (
                <li className="agenda-item" key={e._id}>
                  <time dateTime={e.startsAt}>{time(e.startsAt)}</time>
                  <div
                    className="agenda-card"
                    data-selected={chosen._id === e._id}
                    data-ended={ended(e)}
                  >
                    <EventPoster event={e} alt="" />
                    <div className="agenda-info">
                      <div>
                        <button
                          aria-pressed={chosen._id === e._id}
                          onClick={() => select(e._id)}
                        >
                          {e.title}
                        </button>
                        <span className="agenda-tag" data-category={e.category}>
                          {categoryName(e.category)}
                        </span>
                        {e.live && (
                          <span className="agenda-tag available">Live Now</span>
                        )}
                        {e.early && (
                          <span className="agenda-tag early">Early Bird</span>
                        )}
                      </div>
                      <p>
                        {range(e)} · {e.venue} {e.gate && <span>{e.gate}</span>}
                      </p>
                    </div>
                    <b data-free={!e.price}>{formatINR(e.price)}</b>
                    {e.phase !== "Published" && (
                      <span className="agenda-tag" data-status={e.phase}>
                        {e.phase}
                      </span>
                    )}
                    {chosen._id === e._id && (
                      <PortalIcon name="next" size={13} />
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </section>
          <EventPreview
            event={chosen}
            day={day}
            panel={panel}
            mine={mine}
            checkedIn={confirmed.get(chosen._id) === "used"}
          />
        </div>
      )}
    </>
  );
}

export function SchedulePage() {
  const { user } = useAuth();
  const [now, setNow] = useState(Date.now);
  const schedule = useApi("/api/events?view=schedule");
  const offers = useApi("/api/offers");
  useRefresh(schedule.refetch, true, 30000);
  useRefresh(offers.refetch, true, 60000);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const prices = new Map();
  for (const offer of offers.data?.offers || []) {
    if (offer.state !== "Active" || Date.parse(offer.expiresAt) <= now)
      continue;
    for (const event of offer.events) {
      const best = prices.get(event._id) || {};
      for (const tier of event.prices) {
        if (
          tier.quantity > event.seatsLeft ||
          (offer.remaining != null && tier.quantity > offer.remaining)
        )
          continue;
        const kind = offer.kind;
        if (!best[kind] || best[kind].perStudentPaise > tier.perStudentPaise)
          best[kind] = tier;
      }
      prices.set(event._id, best);
    }
  }
  const events = (schedule.data?.events || []).map((e) => {
    const phase = eventStatus(e, now);
    const live =
      Date.parse(e.startsAt) <= now &&
      Date.parse(e.endsAt) > now &&
      !["Cancelled", "Ended"].includes(phase);
    return {
      ...e,
      phase,
      live,
      day: eventDateIST(e.startsAt),
      pricingPending:
        phase === "Published" && !!e.price && offers.loading && !offers.data,
      ...(phase === "Published" && e.price ? prices.get(e._id) : {}),
    };
  });
  return (
    <Layout className="agenda-page">
      <main className="festival-agenda">
        {schedule.error ? (
          <EmptyState
            title="Couldn’t load the schedule"
            actionLabel="Retry"
            onAction={schedule.refetch}
          />
        ) : (
          <Schedule
            key={user?._id || user?.id || "guest"}
            loading={schedule.loading && !schedule.data}
            student={user?.role === "student"}
            events={events}
            now={now}
            onRefresh={schedule.refetch}
          />
        )}
      </main>
    </Layout>
  );
}
