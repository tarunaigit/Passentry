import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  eventDateIST,
  hasOpenPasses,
  eventStatus,
} from "../../utils/festivalDays";
import { PortalIcon } from "../ui/PortalIcon";
import { formatINR, formatISTTimeOnly } from "../../utils/format";
import { FestivalSelect, FestivalOption } from "../ui/FestivalSelect";
import { PassShowcase, featuredEvent } from "./PassShowcase";
import { EventPoster } from "./EventPoster";
import { EmptyState } from "../ui/EmptyState";
import { EventCardSkeletonGrid, Skeleton } from "../ui/Skeleton";

export const categories = [
  "Tech",
  "Cultural",
  "Workshops",
  "Proshow",
  "Gaming",
  "Sports",
];

export const categoryNames = {
  Proshow: "Pro-Show / Concert",
  Tech: "Tech & Hackathon",
  Cultural: "Cultural Nights",
  Workshops: "Workshops",
  Gaming: "Gaming & Esports",
  Sports: "Sports",
};
export const categoryIcons = {
  Proshow: "music",
  Tech: "code",
  Cultural: "mic",
  Workshops: "pen",
  Gaming: "bolt",
  Sports: "star",
};

export function EventCard({ event }) {
  const status = eventStatus(event);
  const bookable = status === "Published";
  const path = "/events/" + event._id;
  const action = !bookable ? "Details" : event.price ? "Book Pass" : "Register";
  return (
    <article className="fest-event-card campus-card">
      <Link to={path} className="campus-photo" tabIndex={-1} aria-hidden="true">
        <EventPoster event={event} loading="lazy" alt="" />
        <div>
          <PortalIcon name="pin" size={15} />
          <span>{event.venue}</span>
          <b>{bookable ? event.seatsLeft + " left" : status}</b>
        </div>
      </Link>
      <div className="campus-info">
        <div className="campus-name">
          <h3>
            <Link to={path} title={event.title}>
              {event.title.split(": ")[0]}
            </Link>
          </h3>
          <span>
            <PortalIcon name={categoryIcons[event.category]} size={14} />
            {categoryNames[event.category]}
          </span>
        </div>
        <div className="campus-meta">
          <PortalIcon name="calendar" size={14} />
          <time dateTime={event.startsAt}>
            {formatISTTimeOnly(event.startsAt)}
          </time>
        </div>
        <p>{event.description}</p>
        <footer>
          <strong data-free={!event.price}>
            {event.price ? formatINR(event.price) : "Free Entry"}
          </strong>
          <Link
            to={path}
            className="admit-link"
            aria-label={action + " · " + event.title}
          >
            <PortalIcon name={bookable ? "ticket" : "arrow"} size={16} />
            {action}
          </Link>
        </footer>
      </div>
    </article>
  );
}

function CampusEvents({ events, loading, error, refetch }) {
  const [filter, setFilter] = useState("");
  const matching = events.filter((e) => !filter || e.category === filter);
  const top = matching.slice(0, 6);
  const upcoming =
    top.length > 0 &&
    top.every((e) => !["Ended", "Cancelled"].includes(eventStatus(e)));
  return (
    <section className="campus-lineup">
      <div className="festival-width trending-section">
        <div className="section-intro">
          <div className="campus-heading">
            <span className="event-calendar-icon" aria-hidden="true">
              <PortalIcon name="calendar" size={22} />
            </span>
            <div>
              <p>{upcoming ? "Live across campus" : "Upcoming & recent"}</p>
              <h2>{upcoming ? "Upcoming Campus Events" : "Campus Events"}</h2>
            </div>
          </div>
          <div
            className="segment-bar"
            role="group"
            aria-label="Campus event categories"
          >
            {["", ...Object.keys(categoryNames)].map((key) => (
              <button
                key={key}
                aria-pressed={key === filter}
                onClick={() => setFilter(key)}
              >
                {categoryNames[key] || "All"}
              </button>
            ))}
          </div>
          <div className="tool-select category-select">
            <i aria-hidden="true">
              <PortalIcon
                name={categoryIcons[filter] || "category"}
                size={16}
              />
            </i>
            <FestivalSelect
              aria-label="Campus event categories"
              value={filter || "*"}
              onValueChange={(key) => setFilter(key === "*" ? "" : key)}
            >
              <FestivalOption value="*">All Events</FestivalOption>
              {Object.entries(categoryNames).map(([key, name]) => (
                <FestivalOption key={key} value={key}>
                  {name}
                </FestivalOption>
              ))}
            </FestivalSelect>
          </div>
          <Link to={filter ? "/explore?category=" + filter : "/explore"}>
            View all{!loading && ` (${matching.length})`}{" "}
            <PortalIcon name="external" size={14} />
          </Link>
        </div>
        {loading ? (
          <EventCardSkeletonGrid count={6} label="Loading campus events" />
        ) : error ? (
          <button className="secondary-action" onClick={refetch}>
            Retry loading events
          </button>
        ) : top.length ? (
          <div className="event-grid">
            {top.map((ev) => (
              <EventCard key={ev._id} event={ev} />
            ))}
          </div>
        ) : (
          <EmptyState
            icon="ticket"
            title={filter ? "No events found" : "No events yet"}
            message={
              filter
                ? "No events in this category yet. Try another category."
                : "Check back soon for the festival lineup."
            }
          />
        )}
      </div>
    </section>
  );
}

function PassFinder({ days }) {
  const navigate = useNavigate();
  const [category, setCategory] = useState("all");
  const [date, setDate] = useState("all");
  const find = (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    const query = e.currentTarget.elements.query.value.trim();
    if (query) params.set("q", query);
    if (category !== "all") params.set("category", category);
    if (date !== "all") params.set("date", date);
    navigate("/?" + params + "#event-directory");
  };
  return (
    <form
      className="pass-finder"
      onSubmit={find}
      role="search"
      aria-label="Find passes"
    >
      <label>
        <span>
          <i className="material-symbols-outlined" aria-hidden="true">
            location_on
          </i>{" "}
          Event or Venue
        </span>
        <input type="search" name="query" placeholder="Music, coding…" />
      </label>
      <div>
        <span>
          <i className="material-symbols-outlined" aria-hidden="true">
            calendar_month
          </i>{" "}
          Date / Day
        </span>
        <FestivalSelect
          aria-label="Festival date"
          value={date}
          onValueChange={setDate}
        >
          <FestivalOption value="all">All dates</FestivalOption>
          {days.map((day) => (
            <FestivalOption key={day.key} value={day.key}>
              {day.short}
            </FestivalOption>
          ))}
        </FestivalSelect>
      </div>
      <div>
        <span>
          <PortalIcon name="category" size={14} /> Category
        </span>
        <FestivalSelect
          aria-label="Event category"
          value={category}
          onValueChange={setCategory}
        >
          <FestivalOption value="all">All events</FestivalOption>
          {categories.map((c) => (
            <FestivalOption key={c} value={c}>
              {c}
            </FestivalOption>
          ))}
        </FestivalSelect>
      </div>
      <button className="pe-primary" type="submit">
        Find Passes <PortalIcon name="ticket" size={15} />
      </button>
    </form>
  );
}

export function FestivalHome({ expanded, listing }) {
  const navigate = useNavigate();
  const [heroQuery, setHeroQuery] = useState("");
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const { data, error, refetch } = listing;
  const events = (data?.events || []).filter((ev) => ev.status !== "Cancelled");
  const days = [...new Set(events.map((event) => eventDateIST(event.startsAt)))];
  const venueCount = new Set(events.map((ev) => ev.venue).filter(Boolean)).size;
  const totalSeats = events.reduce(
    (sum, ev) => sum + (Number(ev.capacity) || 0),
    0,
  );
  const availableCategories = [
    ...new Set(events.map((ev) => ev.category).filter(Boolean)),
  ];
  const searchPlaceholder = availableCategories.length
    ? `Search ${availableCategories.slice(0, 3).join(", ").toLowerCase()}, or venues…`
    : "Search events or venues…";
  const isLive = events.some(
    (event) =>
      ["Published", "Sold out"].includes(eventStatus(event, now)) &&
      Date.parse(event.startsAt) <= now &&
      now < Date.parse(event.endsAt),
  );
  const bookingOpen = events.some((event) => hasOpenPasses(event, now));
  const seasonYear = days[0]?.slice(0, 4);
  const seasonLabel = [
    "Elysium",
    seasonYear,
    isLive || bookingOpen ? "· live passes" : "",
  ]
    .filter(Boolean)
    .join(" ");
  const popular = [...events].sort(
    (a, b) =>
      Number(hasOpenPasses(b, now)) - Number(hasOpenPasses(a, now)) ||
      Number(b.status === "Published") - Number(a.status === "Published") ||
      Number(!!b.featured) - Number(!!a.featured) ||
      b.bookedCount - a.bookedCount,
  );
  const highlight = featuredEvent(popular);
  const trending = highlight
    ? [highlight, ...popular.filter((ev) => ev !== highlight)]
    : popular;

  const handleHeroSearch = (e) => {
    e.preventDefault();
    const q = heroQuery.trim();
    navigate(q ? `/explore?q=${encodeURIComponent(q)}` : "/explore");
  };

  return (
    <>
      <section className="festival-width landing">
        <div className="landing-copy">
          <Link
            className="season-chip landing-season"
            data-live={isLive || bookingOpen}
            to="/schedule"
          >
            {isLive || bookingOpen ? (
              <span className="season-dot" aria-hidden="true" />
            ) : (
              <PortalIcon name="calendar" size={14} />
            )}
            {listing.loading ? "Festival Schedule" : seasonLabel}
          </Link>
          <h1>
            Your Campus Fest.
            <br />
            <span>Season. Sorted.</span>
          </h1>
          <p>
            Book instant QR passes for live proshows, hackathons, esports, and
            cultural nights right inside your campus community.
          </p>
          <form
            className="hero-search"
            role="search"
            aria-label="Search campus events"
            onSubmit={handleHeroSearch}
          >
            <span
              className="material-symbols-outlined hero-search-icon"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              value={heroQuery}
              onChange={(e) => setHeroQuery(e.target.value)}
              placeholder={searchPlaceholder}
              aria-label="Search campus events or venues"
            />
            <button type="submit" className="pe-primary hero-search-btn">
              Search
            </button>
          </form>
          <div className="landing-ctas">
            <Link className="pe-primary" to="/explore">
              Browse Events{" "}
              <span
                className="material-symbols-outlined"
                style={{ fontSize: 17 }}
                aria-hidden="true"
              >
                arrow_forward
              </span>
            </Link>
            <Link className="secondary-action" to="/schedule">
              <PortalIcon name="calendar" size={16} /> View Schedule
            </Link>
          </div>
          {!listing.loading && events.length > 0 && (
            <div className="hero-stats" aria-label="Festival highlights">
              <div className="hero-stat">
                <strong>{events.length.toLocaleString("en-IN")}</strong>
                <span>Fest events</span>
              </div>
              <div className="hero-stat">
                <strong>{venueCount.toLocaleString("en-IN")}</strong>
                <span>Campus venues</span>
              </div>
              <div className="hero-stat">
                <strong>{totalSeats.toLocaleString("en-IN")}</strong>
                <span>Total seats</span>
              </div>
            </div>
          )}
        </div>
        <div className="showcase-slot">
          {listing.loading ? (
            <div
              className="hero-collage"
              role="status"
              aria-busy="true"
              aria-label="Loading featured events"
            >
              <div className="hero-bento" aria-hidden="true">
                <Skeleton width="100%" height={380} radius={22} />
                <div className="hero-bento-side">
                  <Skeleton width="100%" height={183} radius={20} />
                  <Skeleton width="100%" height={183} radius={20} />
                </div>
              </div>
            </div>
          ) : (
            <PassShowcase events={popular} highlight={highlight} />
          )}
        </div>
      </section>
      {!expanded && (
        <CampusEvents
          events={trending}
          loading={listing.loading}
          error={error}
          refetch={refetch}
        />
      )}
    </>
  );
}

function DashboardPreview({ events }) {
  const total = events.reduce((sum, e) => sum + e.bookedCount, 0);
  const capacity = events.reduce((sum, e) => sum + e.capacity, 0);
  const percent = capacity ? Math.round((100 * total) / capacity) : 0;
  const points = events
    .slice(0, 8)
    .map((e) => (100 * e.bookedCount) / e.capacity);
  return (
    <div className="dashboard-preview" aria-hidden="true">
      <div>
        Festival dashboard <span>{events.length} events</span>
      </div>
      <section>
        <small>Passes booked</small>
        <b>{total.toLocaleString("en-IN")}</b>
        <svg viewBox="0 0 130 58">
          <defs>
            <linearGradient id="graphFill" x1="0" x2="0" y1="0" y2="1">
              <stop stopColor="#7552ff" stopOpacity=".3" />
              <stop offset="1" stopColor="#855cff" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path
            d="M0 48C17 40 17 25 34 31S53 40 67 25S86 7 99 17S118 14 130 3V58H0Z"
            fill="url(#graphFill)"
          />
          <path
            d="M0 48C17 40 17 25 34 31S53 40 67 25S86 7 99 17S118 14 130 3"
            fill="none"
            stroke="#6545eb"
            strokeWidth="1.6"
          />
        </svg>
      </section>
      <section>
        <small>Capacity filled</small>
        <b>{percent}%</b>
        <progress value={percent} max="100" />
      </section>
      <section>
        <small>Event bookings</small>
        <div>
          {points.map((p, i) => (
            <i
              key={i}
              style={{
                height: Math.max(8, (p * 100) / Math.max(1, ...points)) + "%",
              }}
            />
          ))}
        </div>
      </section>
    </div>
  );
}

export function FestivalGuide({ events }) {
  return (
    <div className="festival-width landing-guide">
      <section className="how-it-works" aria-label="How Passentry works">
        <div>
          <span className="season-chip">
            <PortalIcon name="bolt" size={14} /> SIMPLE &amp; STUDENT-FIRST
          </span>
          <h2>
            How Passentry <span>Works</span>
          </h2>
          <p>
            Book, share, and scan in seconds. Your college fest starts here.
          </p>
        </div>
        {[
          [
            "id",
            "Student Sign-In",
            "Use your college email to access free events and keep your passes together.",
            "/tickets",
          ],
          [
            "ticket",
            "2-Tap Holographic Pass",
            "Open your digital pass on your phone. Show your QR code at the gate, even offline.",
            "/tickets",
          ],
          [
            "gift",
            "Student Perks",
            "Find early bird prices and book together for group discounts.",
            "/perks",
          ],
        ].map(([icon, title, text, to], i) => (
          <Link to={to} key={title}>
            <span aria-hidden="true">
              <PortalIcon name={icon} size={23} />
            </span>
            <h3>
              {i + 1}. {title}
            </h3>
            <p>{text}</p>
          </Link>
        ))}
      </section>
    </div>
  );
}
