import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Layout } from "../../components/layout/Layout";
import { EventPoster } from "../../components/events/EventPoster";
import { PortalIcon } from "../../components/ui/PortalIcon";
import { EmptyState } from "../../components/ui/EmptyState";
import {
  OfferCardSkeletonGrid,
  PerksSummarySkeleton,
} from "../../components/ui/Skeleton";
import { useApi } from "../../hooks/useApi";
import { formatINR } from "../../utils/format";
import {
  FestivalSelect,
  FestivalOption,
} from "../../components/ui/FestivalSelect";
import "./perks.css";

// Kept exported for MyTicketsPage summary
export function checkedEvents(tickets) {
  const stamps = new Map();
  tickets
    .filter((t) => t.status === "used" && t.eventId?._id)
    .sort(
      (a, b) =>
        Date.parse(a.checkedInAt || a.eventId.startsAt) -
        Date.parse(b.checkedInAt || b.eventId.startsAt),
    )
    .forEach((t) => stamps.set(t.eventId._id, t.eventId));
  return [...stamps.values()];
}

export function WalletPerks({ tickets }) {
  const count = checkedEvents(tickets).length;
  return (
    <section className="wallet-benefits">
      <h2>
        <PortalIcon name="star" size="1.12em" /> Student Perks &amp; Offers
      </h2>
      <div>
        <Link to="/perks#active-offers">
          <PortalIcon name="bolt" size="1.12em" /> Early Bird savings
        </Link>
        <Link to="/perks#active-offers">
          <PortalIcon name="group" size="1.12em" /> Group squad discounts
        </Link>
        <Link to="/explore?price=free&available=1">
          <PortalIcon name="gift" size="1.12em" /> Free entry events
        </Link>
        {count > 0 && (
          <Link to="/tickets?tab=past">
            <PortalIcon name="ticket" size="1.12em" /> {count} attended
          </Link>
        )}
      </div>
    </section>
  );
}

const formatShortDate = (iso) => {
  if (!iso) return "TBA";
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
};

function tierBadge(tier) {
  if (!tier) return "OFFER";
  return tier.mode === "percent"
    ? `${tier.value}% OFF`
    : `${formatINR(Math.round(tier.value / 100))} OFF`;
}

function applyTierPrice(regular, tier) {
  if (!regular || !tier) return regular || 0;
  if (tier.mode === "percent") {
    return Math.max(0, Math.round(regular * (1 - tier.value / 100)));
  }
  return Math.max(0, regular - Math.round(tier.value / 100));
}

export default function StudentPerksPage() {
  const [filter, setFilter] = useState("all");
  const offersRef = useRef(null);
  const { hash, key } = useLocation();
  const offersApi = useApi("/api/offers");

  const now = Date.now();
  const realOffers = (offersApi.data?.offers || []).filter(
    (o) => o.state === "Active" && Date.parse(o.expiresAt) > now,
  );
  const earlyOffer = realOffers.find((o) => o.kind === "early");
  const groupOffer = realOffers.find((o) => o.kind === "group");

  const allCards = [];
  for (const offer of realOffers) {
    const tier = offer.tiers?.[0];
    const discountLabel = tierBadge(tier);
    for (const ev of offer.events || []) {
      if (
        !ev.price ||
        ev.status !== "Published" ||
        Date.parse(ev.endsAt) <= now
      )
        continue;
      const pricing = ev.prices?.[0];
      allCards.push({
        key: `${offer._id}-${ev._id}`,
        kind: offer.kind === "group" ? "group" : "early",
        badge: discountLabel,
        event: ev,
        regular: ev.price,
        discounted: pricing
          ? Math.round(pricing.perStudentPaise / 100)
          : applyTierPrice(ev.price, tier),
        href: `/events/${ev._id}${offer.kind === "group" && pricing ? "?size=" + pricing.quantity : ""}#checkout`,
      });
    }
  }

  const visibleCards =
    filter === "all" ? allCards : allCards.filter((c) => c.kind === filter);
  const earlyCount = allCards.filter((c) => c.kind === "early").length;
  const groupCount = allCards.filter((c) => c.kind === "group").length;
  const filterOptions = [
    {
      key: "all",
      label: "All Offers",
      count: allCards.length,
      icon: "category",
    },
    { key: "early", label: "Early Bird", count: earlyCount, icon: "ticket" },
    { key: "group", label: "Group Offers", count: groupCount, icon: "group" },
  ];
  const loading = offersApi.loading;

  const earlyTier = earlyOffer?.tiers?.[0];
  const earlySampleCard = allCards.find((c) => c.kind === "early");
  const earlyBase = earlySampleCard?.regular || 0;
  const earlyPrice = earlySampleCard?.discounted || 0;
  const earlySave = Math.max(0, earlyBase - earlyPrice);
  const earlyDiscountText = earlyTier
    ? earlyTier.mode === "percent"
      ? `${earlyTier.value}%`
      : formatINR(Math.round(earlyTier.value / 100))
    : null;

  const groupTier = groupOffer?.tiers?.[0];
  const groupSampleCard = allCards.find((c) => c.kind === "group");
  const squadSize = groupTier?.minSize || groupOffer?.minSize || 3;
  const groupBase = groupSampleCard?.regular || 0;
  const groupPerStudent = groupSampleCard?.discounted || 0;
  const groupTotalSave = Math.max(0, (groupBase - groupPerStudent) * squadSize);
  const groupDiscountText = groupTier
    ? groupTier.mode === "percent"
      ? `${groupTier.value}%`
      : formatINR(Math.round(groupTier.value / 100))
    : null;

  useEffect(() => {
    if (hash === "#active-offers" && !loading) {
      offersRef.current?.scrollIntoView({ block: "start" });
    }
  }, [hash, key, loading]);

  return (
    <Layout className="perks-page" pageLoading={loading && !offersApi.data}>
      <main>
        <div className="perks-fold">
          <header className="perks-hero">
            <h1>
              Campus Perks &amp; <span>Event Offers.</span>
            </h1>
            <p>
              Save on upcoming campus concerts, workshops, and fest nights with
              your college ID. Book early or bring your campus squad.
            </p>
          </header>

          {/* Informational Discount Cards (no CTA buttons inside) */}
          {loading ? (
            <PerksSummarySkeleton />
          ) : (
            <section className="offers-grid" aria-label="Discount information">
              <article className="offer-card">
                <span className="offer-badge offer-badge--warm">
                  <svg
                    className="badge-watch"
                    viewBox="0 0 24 24"
                    width="14"
                    height="14"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <circle cx="12" cy="13" r="8" />
                    <path d="M9.5 2h5M12 2v3" />
                    <line
                      className="badge-watch-hand"
                      x1="12"
                      y1="13"
                      x2="12"
                      y2="8.5"
                    />
                    <line x1="12" y1="13" x2="15" y2="14.5" />
                  </svg>
                  LIMITED TIME
                </span>
                <div className="offer-head">
                  <div
                    className="offer-icon offer-icon--early"
                    aria-hidden="true"
                  >
                    <span className="material-symbols-outlined">
                      confirmation_number
                    </span>
                  </div>
                  <div>
                    <small>Early Bird Offer</small>
                    <h2>
                      {earlyCount > 0
                        ? "Book Early & Save More"
                        : "Early Bird Discounts"}
                    </h2>
                    <p>
                      {earlyCount > 0
                        ? "Book early to save on eligible paid events. No promo code required."
                        : "No early bird offer is currently active. Check back when organizers launch the next drop."}
                    </p>
                  </div>
                </div>

                <div className="squad-tier-single">
                  <span className="squad-tier-badge">
                    {earlyCount > 0 ? "ELIGIBILITY" : "STATUS"}
                  </span>
                  <strong>
                    {earlyCount > 0
                      ? "Book early · Limited time & seats"
                      : "No active early bird window"}
                  </strong>
                </div>

                <div className="offer-price-box offer-price-box--center">
                  {earlyCount > 0 ? (
                    <>
                      <strong>Discounts &amp; deadlines vary by event</strong>
                      <small>
                        The discount may end sooner if all Early Bird tickets
                        are claimed.
                      </small>
                    </>
                  ) : (
                    <>
                      <strong>No active early bird pricing</strong>
                      <small>
                        Eligible offers appear below as soon as they go live.
                      </small>
                    </>
                  )}
                </div>

                <p className="offer-footnote">
                  <span
                    className="material-symbols-outlined"
                    aria-hidden="true"
                  >
                    check
                  </span>
                  {earlyCount > 0
                    ? `Applied automatically at checkout on ${earlyCount} upcoming ${earlyCount === 1 ? "event" : "events"}`
                    : "Applied automatically at checkout on eligible events"}
                </p>
              </article>

              <article className="offer-card">
                <span className="offer-badge offer-badge--violet">
                  <svg
                    className="badge-sparkle"
                    viewBox="0 0 24 24"
                    width="14"
                    height="14"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M12 2l2.35 6.42L21 10.77l-5.1 4.1 1.65 6.53L12 17.85 6.45 21.4 8.1 14.87 3 10.77l6.65-2.35L12 2z" />
                  </svg>
                  MOST POPULAR
                </span>
                <div className="offer-head">
                  <div
                    className="offer-icon offer-icon--squad"
                    aria-hidden="true"
                  >
                    <span className="material-symbols-outlined">groups</span>
                  </div>
                  <div>
                    <small>Group Squad Offer</small>
                    <h2>
                      {groupCount > 0
                        ? "Bring Your Squad & Save"
                        : "Group Squad Discounts"}
                    </h2>
                    <p>
                      {groupCount > 0
                        ? "Book together with friends and unlock automatic group savings at checkout on eligible events."
                        : "No group squad offer is currently active. Check back when organizers launch the next group discount."}
                    </p>
                  </div>
                </div>

                <div className="squad-tier-single">
                  <span className="squad-tier-badge">
                    {groupCount > 0 ? "ELIGIBILITY" : "STATUS"}
                  </span>
                  <strong>
                    {groupCount > 0
                      ? "Available for 3 or more students"
                      : "No active group offer"}
                  </strong>
                </div>

                <div className="offer-price-box offer-price-box--center">
                  {groupCount > 0 ? (
                    <>
                      <strong>Discounts vary by event</strong>
                      <small>
                        One combined payment · Separate QR pass for each student
                      </small>
                    </>
                  ) : (
                    <>
                      <strong>No active group pricing</strong>
                      <small>
                        Eligible offers appear below as soon as they go live.
                      </small>
                    </>
                  )}
                </div>

                <p className="offer-footnote">
                  <span
                    className="material-symbols-outlined"
                    aria-hidden="true"
                  >
                    check
                  </span>
                  {groupCount > 0
                    ? `One payment · Individual QR passes (${groupCount} ${groupCount === 1 ? "event" : "events"})`
                    : "One payment · Individual QR passes for each member"}
                </p>
              </article>
            </section>
          )}

          <section className="avail-steps" aria-label="How to avail in 3 steps">
            <strong className="avail-title">How to claim your discount</strong>
            <div className="avail-step">
              <span className="avail-step-icon">
                <PortalIcon name="id" size={18} />
              </span>
              <div>
                <b>1. Verify College ID</b>
                <small>Verify via college email or student ID</small>
              </div>
            </div>
            <div className="avail-step">
              <span className="avail-step-icon">
                <PortalIcon name="ticket" size={18} />
              </span>
              <div>
                <b>2. Pick Early Bird or Squad of 3</b>
                <small>Select your event or invite 2 friends</small>
              </div>
            </div>
            <div className="avail-step">
              <span className="avail-step-icon">
                <svg
                  viewBox="0 0 24 24"
                  width="18"
                  height="18"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <line x1="19" y1="5" x2="5" y2="19" />
                  <circle cx="6.5" cy="6.5" r="2.5" />
                  <circle cx="17.5" cy="17.5" r="2.5" />
                </svg>
              </span>
              <div>
                <b>3. Instant Discount at Checkout</b>
                <small>Automatic price drop on your pass</small>
              </div>
            </div>
          </section>
        </div>

        {/* Active Offers Event Listing */}
        <section id="active-offers" ref={offersRef} className="active-offers">
          <div className="active-offers-head">
            <div className="active-offers-title">
              <span className="event-calendar-icon" aria-hidden="true">
                <PortalIcon name="calendar" size={22} />
              </span>
              <div>
                <h2>Events with Active Offers</h2>
                <p>
                  Discover events with Early Bird or Group discounts currently
                  available.
                </p>
              </div>
            </div>
            <div
              className="offer-filter-bar"
              role="group"
              aria-label="Filter offers"
            >
              {filterOptions.map(({ key, label, count, icon }) => (
                <button
                  type="button"
                  key={key}
                  aria-pressed={filter === key}
                  onClick={() => setFilter(key)}
                >
                  {key !== "all" && <PortalIcon name={icon} size={16} />}
                  {label}
                  {!loading && ` (${count})`}
                </button>
              ))}
            </div>
            <div className="tool-select category-select">
              <i aria-hidden="true">
                <PortalIcon
                  name={
                    filterOptions.find((option) => option.key === filter).icon
                  }
                  size={16}
                />
              </i>
              <FestivalSelect
                aria-label="Filter offers"
                value={filter}
                onValueChange={setFilter}
              >
                {filterOptions.map(({ key, label, count }) => (
                  <FestivalOption key={key} value={key}>
                    {label}
                    {!loading && ` (${count})`}
                  </FestivalOption>
                ))}
              </FestivalSelect>
            </div>
          </div>

          {loading ? (
            <OfferCardSkeletonGrid count={3} />
          ) : !visibleCards.length ? (
            <EmptyState
              icon={filter === "group" ? "users" : "ticket"}
              title={
                filter === "early"
                  ? "No early bird offers right now"
                  : filter === "group"
                    ? "No group offers right now"
                    : "No active offers right now"
              }
              message="Check back soon or view all available festival discounts."
            >
              <button
                type="button"
                className="secondary-action"
                onClick={() => setFilter("all")}
              >
                Show All Offers
              </button>
            </EmptyState>
          ) : (
            <div className="active-offer-grid">
              {visibleCards.map((item) => (
                <article className="active-offer-card" key={item.key}>
                  <Link
                    to={item.href}
                    className="active-offer-poster"
                    tabIndex={-1}
                    aria-hidden="true"
                  >
                    <EventPoster event={item.event} alt="" loading="lazy" />
                    <span className="offer-corner-badge" data-kind={item.kind}>
                      {item.badge}
                    </span>
                  </Link>
                  <div className="active-offer-info">
                    <h3>
                      <Link to={item.href}>
                        {item.event.title.split(":")[0]}
                      </Link>
                    </h3>
                    <ul>
                      <li>
                        <span
                          className="material-symbols-outlined"
                          aria-hidden="true"
                        >
                          calendar_month
                        </span>
                        {formatShortDate(item.event.startsAt)}
                      </li>
                      <li>
                        <span
                          className="material-symbols-outlined"
                          aria-hidden="true"
                        >
                          location_on
                        </span>
                        <span>{item.event.venue}</span>
                      </li>
                    </ul>
                    <footer>
                      <div className="active-offer-price">
                        <strong>{formatINR(item.discounted)}</strong>
                        <s>{formatINR(item.regular)}</s>
                      </div>
                      <Link to={item.href} className="offer-view-btn">
                        View Event{" "}
                        <span
                          className="material-symbols-outlined"
                          aria-hidden="true"
                        >
                          arrow_forward
                        </span>
                      </Link>
                    </footer>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>
    </Layout>
  );
}
