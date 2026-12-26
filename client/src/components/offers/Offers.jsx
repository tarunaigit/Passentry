import { useRefresh } from "../../hooks/useRefresh";
import { GroupContext } from "./GroupInvitations";
import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useApi } from "../../hooks/useApi";
import { formatISTDateTime } from "../../utils/format";
import { PortalIcon } from "../ui/PortalIcon";
import { EventPoster } from "../events/EventPoster";
import { EmptyState } from "../ui/EmptyState";
import {
  GroupInboxSkeleton,
  OffersColumnsSkeleton,
} from "../ui/Skeleton";
import "./offers.css";

export const money = (paise) =>
  "₹" + (paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 });
export const benefit = (tier) =>
  tier.mode === "percent" ? tier.value + "%" : money(tier.value) + " per pass";
export const kinds = { early: "Early bird", group: "Group booking" };
export const validity = (offer) =>
  [offer.startsAt, offer.expiresAt]
    .map((d) =>
      new Date(d).toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      }),
    )
    .join(" – ") + " IST";

export { useRefresh };

function remaining(end, now) {
  const seconds = Math.max(0, Math.ceil((Date.parse(end) - now) / 1000));
  const clock = [
    Math.floor(seconds / 3600) % 24,
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
  return (seconds >= 86400 ? Math.floor(seconds / 86400) + "d " : "") + clock;
}

function OfferCard({ offer, now }) {
  const group = offer.kind === "group";
  const state = now >= Date.parse(offer.expiresAt) ? "Expired" : offer.state;
  return (
    <article className="deal-card" data-kind={offer.kind}>
      <header>
        <div className="deal-label">
          <PortalIcon name={group ? "group" : "clock"} />
          {kinds[offer.kind]}
        </div>
        <strong>
          {state === "Active"
            ? "Ends in " + remaining(offer.expiresAt, now)
            : state}
        </strong>
      </header>
      <h3>{offer.title}</h3>
      <p>
        {offer.description?.replace(
          /before the early bird cutoff/i,
          "before the Early Bird discount ends",
        )}
      </p>
      <div className="offer-tags">
        {offer.tiers.map((t) => (
          <span key={t.from}>
            {group && t.from + "+ students · "}
            {benefit(t)} off
          </span>
        ))}
      </div>
      <small>{validity(offer)}</small>
      <small>
        {group
          ? offer.minSize +
            "–" +
            offer.maxSize +
            " students including you. Everyone must confirm."
          : "Applied automatically at checkout."}
        {offer.capPaise
          ? " Up to " + money(offer.capPaise) + " per booking."
          : ""}
        {offer.ticketLimit
          ? " " +
            offer.remaining +
            " of " +
            offer.ticketLimit +
            " discounted passes available."
          : ""}
      </small>
      {offer.events.map((event) => {
        const eligible = event.prices[0];
        const available =
          state === "Active" &&
          event.status === "Published" &&
          Date.parse(event.endsAt) > now &&
          eligible.quantity <= event.seatsLeft &&
          event.price > 0;
        const path =
          "/events/" +
          event._id +
          (group && available ? "?size=" + eligible.quantity : "") +
          "#checkout";
        return (
          <div className="offer-event" key={event._id}>
            <EventPoster event={event} alt="" loading="lazy" />
            <div>
              <Link to={"/events/" + event._id}>{event.title}</Link>
              <small>
                {formatISTDateTime(event.startsAt)} · {event.venue}
              </small>
              {event.price > 0 ? (
                event.prices.map((p) => (
                  <div key={p.quantity}>
                    <s>{money(p.unitPaise)}</s>{" "}
                    <b>{money(p.perStudentPaise)}</b>
                    {group && " each for " + p.quantity}
                  </div>
                ))
              ) : (
                <b>Free entry</b>
              )}
              {state === "Active" && !available && event.price > 0 && (
                <small>
                  {event.status === "Cancelled"
                    ? "Cancelled"
                    : Date.parse(event.endsAt) <= now ||
                        event.status === "Completed"
                      ? "Event ended"
                      : event.seatsLeft === 0
                        ? "Sold out"
                        : "Too few seats for this discount"}
                </small>
              )}
            </div>
            <Link
              className={available ? "pe-primary" : "link-action"}
              to={path}
            >
              {available ? (group ? "Start group" : "Book pass") : "Details"}
            </Link>
          </div>
        );
      })}
    </article>
  );
}

export function Offers() {
  const { data, loading, error, refetch } = useApi("/api/offers");
  useRefresh(refetch);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  if (error)
    return (
      <button className="secondary-action" onClick={refetch}>
        Retry loading offers
      </button>
    );
  if (!data && loading) return <OffersColumnsSkeleton />;
  return (
    <div className="offer-columns" id="offers">
      {Object.keys(kinds).map((kind) => {
        const offers = (data?.offers || []).filter((o) => o.kind === kind);
        const active = offers.filter(
          (o) => o.state === "Active" && Date.parse(o.expiresAt) > now,
        );
        const other = offers.filter((o) => !active.includes(o));
        return (
          <section key={kind}>
            <h2>
              {kind === "early"
                ? "Early Bird Offers"
                : "Group Booking Discounts"}
            </h2>
            {!active.length && (
              <EmptyState
                icon={kind === "early" ? "ticket" : "users"}
                title={
                  kind === "early"
                    ? "No early bird offers right now"
                    : "No group discounts right now"
                }
                message="Check back soon for new student discounts on campus events."
              >
                <Link className="secondary-action" to="/explore">
                  Explore Fests
                </Link>
              </EmptyState>
            )}
            {active.map((o) => (
              <OfferCard key={o._id + (o.cycleId || "")} offer={o} now={now} />
            ))}
            {!!other.length && (
              <details>
                <summary>Upcoming and closed offers ({other.length})</summary>
                {other.map((o) => (
                  <OfferCard
                    key={o._id + (o.cycleId || "")}
                    offer={o}
                    now={now}
                  />
                ))}
              </details>
            )}
          </section>
        );
      })}
    </div>
  );
}

export function PriceSummary({ price }) {
  return (
    <div className="offer-summary" aria-live="polite">
      <div>
        Passes × {price.quantity}
        <b>{money(price.subtotalPaise)}</b>
      </div>
      {price.discount && (
        <div className="offer-saving">
          {price.discount.title}
          <b>−{money(price.savingsPaise)}</b>
        </div>
      )}
      {price.quantity > 1 && (
        <div>
          Average per student<b>{money(price.perStudentPaise)}</b>
        </div>
      )}
      <div>
        Total<b>{money(price.totalPaise)}</b>
      </div>
    </div>
  );
}

export function GroupInbox({ view, onBookingChange }) {
  const { data, refetch, error } = React.useContext(GroupContext);
  const previous = useRef();
  const groups = data?.groups || [];
  const history = view === "orders";
  const owned = groups.filter(
    (g) => g.owner && (history ? g.state === "booked" : g.state !== "booked"),
  );
  useEffect(() => {
    if (!data) return;
    const current = data.groups
      .filter((g) => g.state !== "inviting")
      .map((g) => [g._id, g.state, g.event.status])
      .join("|");
    if (previous.current !== undefined && current !== previous.current)
      onBookingChange();
    previous.current = current;
  }, [data, onBookingChange]);

  if (view === "past" || view === "active") return null;
  if (error)
    return (
      <button className="link-action" onClick={refetch}>
        Retry loading group bookings
      </button>
    );
  if (!data && !error) {
    return <GroupInboxSkeleton count={history ? 1 : 2} />;
  }
  if (!owned.length) {
    if (view !== "groups") return null;
    return (
      <EmptyState
        icon="users"
        title="No active group bookings"
        message="Start a group booking on any eligible event to invite friends and track confirmations here."
      >
        <Link className="pe-primary" to="/explore">
          Explore Fests
        </Link>
      </EmptyState>
    );
  }
  return (
    <section className="group-inbox" id="group-bookings">
      {history && <h2>Group receipts</h2>}
      {owned.map((group) => (
        <article key={group._id}>
          <div>
            <b>
              {group.event.title} · {group.quantity} students
            </b>
            <p>
              {formatISTDateTime(group.event.startsAt)} · {group.event.venue}
            </p>
            <p>
              {group.members.filter((m) => m.response === "confirmed").length +
                1}{" "}
              confirmed including you
            </p>
            {!history && group.members.length > 0 && (
              <p className="group-member-statuses">
                {group.members
                  .map((m) => `${m.identifier} (${m.response})`)
                  .join(" · ")}
              </p>
            )}
          </div>
          {history && group.order ? (
            <details>
              <summary>View payment receipt</summary>
              <p>{group.organizer} · Organizer</p>
              {group.members.map((m) => (
                <p key={m.identifier}>
                  {m.identifier} · {m.response}
                </p>
              ))}
              <p>
                {group.event.status === "Cancelled" && "Event cancelled · "}
                {group.order.status.replaceAll("_", " ")} ·{" "}
                {formatISTDateTime(group.order.createdAt)}
              </p>
              <p>Order {group.order._id}</p>
              <p>{group.order.razorpayPaymentId || "Free admission"}</p>
              <p>{group.order.razorpayOrderId}</p>
              <PriceSummary price={group.order.pricing} />
            </details>
          ) : (
            <Link
              className="pe-primary"
              to={
                "/events/" +
                group.event._id +
                "?size=" +
                group.quantity +
                "#checkout"
              }
            >
              Manage group
            </Link>
          )}
        </article>
      ))}
    </section>
  );
}
