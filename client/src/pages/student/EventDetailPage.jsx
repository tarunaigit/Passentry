import { ResponsiveTabs } from "../../components/ui/ResponsiveTabs";
import {
  AsyncButton,
  ButtonSpinner,
  MetricSkeleton,
  SkeletonLines,
  EventDetailSkeleton,
  OfferPricingSkeleton,
} from "../../components/ui/Skeleton";
import { GroupBooking } from "../../components/offers/GroupBooking";
import {
  PriceSummary,
  useRefresh,
  money,
} from "../../components/offers/Offers";
import { EventPoster } from "../../components/events/EventPoster";
import { useApi } from "../../hooks/useApi";
import { PortalIcon } from "../../components/ui/PortalIcon";
import { eventDateIST, eventStatus } from "../../utils/festivalDays";
import "./event.css";
import { toast } from "../../utils/toast";
import { openCheckout } from "../../utils/checkout";
import React, { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { Layout } from "../../components/layout/Layout";
import { apiFetch } from "../../api/client";
import { useAuth } from "../../context/AuthContext";
import {
  formatINR,
  formatISTDateTime,
  formatISTTimeOnly,
} from "../../utils/format";

function Countdown({ expiresAt }) {
  const remaining = () =>
    Math.max(0, Math.ceil((Date.parse(expiresAt) - Date.now()) / 1000));
  const [seconds, setSeconds] = useState(remaining);
  useEffect(() => {
    const timer = setInterval(() => setSeconds(remaining()), 1000);
    return () => clearInterval(timer);
  }, [expiresAt]);
  return (
    String(Math.floor(seconds / 60)).padStart(2, "0") +
    ":" +
    String(seconds % 60).padStart(2, "0")
  );
}

export function EventDetailPage() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const canBuy = !user || user.role === "student";

  const [loadedEvent, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [activeOrder, setActiveOrder] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const checkoutSuccess = Boolean(receipt);
  const [submitting, setSubmitting] = useState(false);
  const [verifying, setVerifying] = useState(false);

  const loadEvent = async (signal) => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const data = await apiFetch(`/api/events/${id}`, { signal });
      setEvent(data.event);
      setActiveOrder(data.activeOrder || null);
    } catch (err) {
      if (signal?.aborted) return;
      setLoadFailed(true);
      toast.error(err.message || "Could not load event.", {
        toastId: "EventDetail-load",
      });
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    setReceipt(null);
    setActiveOrder(null);
    setEvent(null);
    loadEvent(controller.signal);
    return () => controller.abort();
  }, [id, user?._id]);

  useEffect(() => {
    if (!activeOrder?.holdExpiresAt) return;
    const timer = setTimeout(
      () => {
        setActiveOrder(null);
        refreshBooking();
        loadEvent();
      },
      Math.max(0, Date.parse(activeOrder.holdExpiresAt) - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [activeOrder]);

  const showTicketConfirmation = (title, ticketCode, order) => {
    setReceipt(order);
    toast.success(
      ({ closeToast }) => (
        <div className="passentry-ticket-notice">
          <strong>{title}</strong>
          <span className="passentry-ticket-code">{ticketCode}</span>
          <Link
            to={"/tickets"}
            onClick={() => closeToast()}
            className="font-semibold underline"
          >
            View ticket
          </Link>
        </div>
      ),
      { toastId: "ticket-" + ticketCode },
    );
  };

  const login = () =>
    navigate(
      "/login?redirect=" +
        encodeURIComponent(
          location.pathname + (size > 1 ? "?size=" + size : "") + "#checkout",
        ),
    );
  const [requested, setRequested] = useState(1);
  const [individual, setIndividual] = useState(false);
  useEffect(() => {
    setRequested(Number(new URLSearchParams(location.search).get("size")) || 1);
    setIndividual(false);
  }, [id, location.search]);
  const invitations = useApi(
    user?.role === "student" ? "/api/groups/my" : null,
    {},
    [id],
  );
  const owned = invitations.data?.groups.find(
    (g) => g.owner && g.event._id === id && g.state !== "booked",
  );
  useRefresh(invitations.refetch, Boolean(owned));
  const count =
    receipt?.pricing?.quantity ??
    activeOrder?.pricing?.quantity ??
    (individual ? 1 : (owned?.quantity ?? requested));
  const size =
    Number.isInteger(count) && count >= 1 && count <= 100 ? count : 1;
  const preview = useApi(
    loadedEvent?.status === "Cancelled" ? null : "/api/orders/quote",
    {
      method: "POST",
      body: JSON.stringify({ eventId: id, quantity: size }),
    },
  );
  const browsing =
    loadedEvent?.status !== "Cancelled" && !activeOrder && !checkoutSuccess;
  useRefresh(preview.refetch, browsing);
  const schedule = preview.data?.schedule;
  const event =
    browsing && loadedEvent?._id === id && schedule?._id === id
      ? { ...loadedEvent, ...schedule }
      : loadedEvent;

  const deadline =
    event?.registrationDeadline &&
    Date.parse(event.registrationDeadline) < Date.parse(event.endsAt)
      ? event.registrationDeadline
      : event?.endsAt;
  const price =
    receipt?.pricing ||
    activeOrder?.pricing ||
    ((!schedule || schedule._id === id) &&
    preview.data?.pricing.quantity === size
      ? preview.data.pricing
      : null);
  // The applied discount carries its own cutoff, even on quotes without a schedule.
  const cutoff =
    browsing && preview.data?.available && price?.discount?.kind === "early"
      ? price.discount.expiresAt
      : null;
  const now = Date.now();
  const earlyBird = Date.parse(cutoff) > now && Date.parse(deadline) > now;
  // Requote at the boundary instead of waiting for the next periodic refresh.
  const nextDeadline = earlyBird ? cutoff : deadline;
  useEffect(() => {
    const delay = Date.parse(nextDeadline) - Date.now();
    if (!browsing || !(delay > 0 && delay <= 2147483647)) return;
    const timer = setTimeout(preview.refetch, delay + 1);
    return () => clearTimeout(timer);
  }, [browsing, nextDeadline, preview.refetch]);
  const groups = preview.data?.groups || [];
  const groupMode = size > 1;
  const group = groupMode ? owned : null;
  const confirmed =
    group && group.members.every((m) => m.response === "confirmed");
  const priceReady = Boolean(
    activeOrder ||
    (price && preview.data?.groupEnabled && preview.data.available),
  );
  const ready = priceReady && (!groupMode || confirmed || activeOrder);
  function refreshBooking() {
    invitations.refetch();
    preview.refetch();
  }
  async function release(order) {
    try {
      await apiFetch("/api/orders/" + order._id + "/release", {
        method: "POST",
      });
      setActiveOrder(null);
      refreshBooking();
      await loadEvent();
    } catch (err) {
      toast.error(err.message);
    }
  }
  const handleCheckout = async () => {
    if (!canBuy) return;
    if (checkoutSuccess) return navigate("/tickets");
    if (!user) return login();
    if (!ready) return;
    setSubmitting(true);
    try {
      const data = await apiFetch("/api/orders/create", {
        method: "POST",
        body: JSON.stringify({
          eventId: id,
          demoCycleId: event.demoCycleId || "initial",
          groupId: activeOrder?.groupId || group?._id,
          expectedPaise: price?.totalPaise,
        }),
      });

      if (data.mode === "free_issued") {
        setEvent(data.event);
        showTicketConfirmation(
          "Free pass issued",
          data.ticket.ticketCode,
          data.order,
        );
        return;
      }

      setEvent(data.event);
      setActiveOrder(data.order);
      refreshBooking();
      try {
        await openCheckout({
          key: data.razorpayKeyId,
          order: data.order,
          event: data.event,
          user,
          onDismiss: () => toast.info("Checkout closed."),
          onFailure: (message) => {
            toast.error(message);
            release(data.order);
          },
          onPaid: (payment) => completePayment(payment),
        });
      } catch (error) {
        await release(data.order);
        throw error;
      }
    } catch (err) {
      refreshBooking();
      if (err.data?.ticket) {
        toast.info("You already have a pass. Open My Passes to view it.");
        navigate("/tickets");
      } else {
        toast.error(err.message || "Registration failed.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const completePayment = async (payment) => {
    setVerifying(true);
    try {
      const verified = await apiFetch("/api/orders/verify", {
        method: "POST",
        body: JSON.stringify(payment),
      });
      setActiveOrder(null);
      showTicketConfirmation(
        "Payment verified",
        verified.ticket.ticketCode,
        verified.order,
      );
      await loadEvent();
    } catch (err) {
      setActiveOrder(null);
      toast.error(err.message || "Payment could not be verified.");
      await loadEvent();
    } finally {
      setVerifying(false);
    }
  };

  useEffect(() => {
    if (event && !loading && location.hash === "#checkout") {
      document.getElementById("checkout")?.scrollIntoView({ block: "start" });
    }
  }, [event?._id, loading, location.hash]);

  const isSoldOut =
    event &&
    !activeOrder &&
    (event.status === "Sold out" || event.seatsLeft === 0);
  const phase = eventStatus(event);
  const closed = ["Ended", "Cancelled"].includes(phase);
  const unavailable = !checkoutSuccess && (closed || isSoldOut);
  const lineUp = useApi(event ? "/api/events?view=catalog" : null, {}, [
    event?.demoCycleId,
  ]);
  const pricingPending = preview.loading && !price && !activeOrder;
  const payable = activeOrder
    ? formatINR(activeOrder.amount)
    : price
      ? formatINR(price.totalPaise / 100)
      : "…";
  const buttonText = !event
    ? ""
    : checkoutSuccess
      ? "View ticket"
      : closed
        ? "Event " + phase.toLowerCase()
        : isSoldOut
          ? "Sold out"
          : submitting
            ? "Reserving…"
            : !user && groupMode
              ? "Sign in to book"
              : groupMode && !ready
                ? "Awaiting confirmations"
                : payable === "Free"
                  ? "Claim free pass"
                  : "Pay " + payable + " with Razorpay";
  const bookButton = (
    <button
      type="button"
      disabled={
        verifying ||
        submitting ||
        unavailable ||
        (!checkoutSuccess && !!user && !ready)
      }
      aria-busy={submitting || verifying || pricingPending}
      aria-label={pricingPending ? "Checking pass price" : undefined}
      onClick={handleCheckout}
      className="fest-cta w-full py-3 px-3 text-label-lg disabled:opacity-50"
    >
      {verifying ? (
        <>
          <ButtonSpinner /> Verifying payment…
        </>
      ) : pricingPending && !submitting && !unavailable && !checkoutSuccess ? (
        <>
          <ButtonSpinner /> Checking price…
        </>
      ) : submitting ? (
        <>
          <ButtonSpinner size={14} /> {buttonText}
        </>
      ) : (
        <>
          {buttonText} <PortalIcon name="ticket" size={16} />
        </>
      )}
    </button>
  );
  return (
    <Layout
      className="detail-page"
      contextualBack={{ to: "/#event-directory", label: "Events" }}
      hideMobileBottomNav
    >
      <main className="event-detail">
        {loading && <EventDetailSkeleton />}
        {!loading && loadFailed && (
          <button className="secondary-action" onClick={() => loadEvent()}>
            Retry loading event
          </button>
        )}
        {!loading && event && (
          <>
            <section className="event-hero">
              <EventPoster event={event} alt="" />
              <div>
                <div className="cover-labels">
                  <span>
                    {closed ? (
                      phase
                    ) : isSoldOut ? (
                      "Sold out"
                    ) : (
                      <>
                        <PortalIcon name="flame" size={13} /> {event.seatsLeft}{" "}
                        {event.seatsLeft === 1 ? "seat" : "seats"} left
                      </>
                    )}
                  </span>
                  <span>
                    <PortalIcon name="cap" size="1.12em" /> {event.category}
                  </span>
                </div>
                <h1>{event.title}</h1>
                <p>
                  {formatISTDateTime(event.startsAt)} · {event.venue}
                </p>
                <div className="cover-stats">
                  <span>
                    <PortalIcon name="ticket" size="1.12em" />{" "}
                    {formatINR(event.price)} entry
                  </span>
                  <span>
                    <PortalIcon name="group" size="1.12em" />{" "}
                    {event.bookedCount} registered
                  </span>
                  <span>
                    <PortalIcon name="pin" size="1.12em" /> {event.gate}
                  </span>
                </div>
              </div>
            </section>
            <div className="detail-columns">
              <EventSections
                key={id}
                event={event}
                schedule={lineUp.data?.events || [event]}
                pending={!lineUp.data && !lineUp.error}
              />
              {phase === "Cancelled" ? (
                <aside className="checkout-panel">
                  <h2>Event cancelled</h2>
                  <p>{event.cancellationReason}</p>
                  {user?.role === "student" && (
                    <Link to="/tickets?tab=orders" className="link-action">
                      Order History
                    </Link>
                  )}
                </aside>
              ) : (
                <aside id="checkout" className="checkout-panel">
                  <h2>
                    {checkoutSuccess ? "Booking confirmed" : "Select Your Pass"}
                  </h2>
                  {!checkoutSuccess && deadline && (
                    <dl className="pass-deadlines">
                      <div>
                        <dt>Registration deadline</dt>
                        <dd>
                          <time dateTime={deadline}>
                            {formatISTDateTime(deadline)}
                          </time>
                        </dd>
                      </div>
                      {earlyBird && (
                        <div>
                          <dt>Early Bird discount ends</dt>
                          <dd>
                            <time dateTime={cutoff}>
                              {formatISTDateTime(cutoff)}
                            </time>
                          </dd>
                        </div>
                      )}
                    </dl>
                  )}
                  {!activeOrder &&
                    !checkoutSuccess &&
                    (groups.length > 0 || groupMode || owned) && (
                      <ResponsiveTabs
                        label="Pass type"
                        className="segment-bar"
                        options={[
                          ["individual", "Individual"],
                          ["group", "Group booking"],
                        ]}
                        value={groupMode ? "group" : "individual"}
                        onChange={(key) => {
                          const single = key === "individual";
                          setIndividual(single);
                          setRequested(
                            single
                              ? 1
                              : owned?.quantity ||
                                  Math.min(...groups.map((g) => g.minSize)),
                          );
                        }}
                      />
                    )}
                  {preview.error && (
                    <button onClick={preview.refetch} className="link-action">
                      Retry pricing
                    </button>
                  )}
                  {groupMode && !checkoutSuccess && (
                    <>
                      {!preview.loading &&
                        !preview.data?.groupEnabled &&
                        !activeOrder && (
                          <p role="alert">
                            This group size is unavailable. Choose another size
                            or an individual pass.
                          </p>
                        )}
                      {!activeOrder &&
                        preview.data &&
                        !preview.data.available && (
                          <p role="alert">Not enough seats for this group.</p>
                        )}
                      {(groups.length > 0 || group) && (
                        <GroupBooking
                          key={id}
                          eventId={id}
                          demoCycleId={event.demoCycleId || "initial"}
                          groups={groups}
                          group={group}
                          size={size}
                          onSize={setRequested}
                          user={user}
                          refresh={refreshBooking}
                          refreshing={invitations.loading || preview.loading}
                          price={price}
                          next={preview.data?.nextTier}
                          available={priceReady && !invitations.loading}
                          login={login}
                        />
                      )}
                    </>
                  )}
                  <div className="pass-choice">
                    {!pricingPending && (
                      <span>
                        <PortalIcon
                          name={
                            price?.discount
                              ? price.discount.kind === "group"
                                ? "group"
                                : "bolt"
                              : "ticket"
                          }
                          size="1.12em"
                        />{" "}
                        {price?.discount
                          ? price.discount.title.toUpperCase()
                          : !event.price
                            ? "FREE ENTRY"
                            : "REGULAR ENTRY"}
                      </span>
                    )}
                    <div>
                      <b>{event.category} Entry</b>
                      <strong>{formatINR(event.price)}</strong>
                    </div>
                    <p>
                      {size} {size === 1 ? "admission" : "admissions"} ·{" "}
                      {event.venue} · {event.gate}
                    </p>
                    <p>Show your QR code and student ID at the gate.</p>
                  </div>
                  {pricingPending && <OfferPricingSkeleton />}
                  {price && <PriceSummary price={price} />}
                  {price?.discount && !groupMode && (
                    <b className="offer-saving">
                      You save {money(price.savingsPaise)} with early bird
                      pricing.
                    </b>
                  )}
                  {activeOrder && (
                    <div className="offer-actions">
                      <span>
                        Held for{" "}
                        <Countdown expiresAt={activeOrder.holdExpiresAt} />
                      </span>
                      <AsyncButton
                        className="link-action"
                        disabled={verifying}
                        onClick={() => release(activeOrder)}
                      >
                        Release hold
                      </AsyncButton>
                    </div>
                  )}
                  {checkoutSuccess && groupMode && (
                    <Link className="link-action" to="/tickets?tab=orders">
                      View group receipt
                    </Link>
                  )}
                  {canBuy && (
                    <div className="hidden lg:block">{bookButton}</div>
                  )}
                  <small>
                    ✓ Digital QR ticket &nbsp;·&nbsp; PDF download &nbsp;·&nbsp;
                    One scan per pass
                  </small>
                </aside>
              )}
            </div>
          </>
        )}
      </main>
      {!loading && event && phase !== "Cancelled" && canBuy && (
        <div className="sticky-book lg:hidden">
          <div>
            <b>{pricingPending ? <MetricSkeleton digits={4} /> : payable}</b>
            {checkoutSuccess ? (
              <small>Confirmed</small>
            ) : (
              event.price > 0 &&
              price?.totalPaise > 0 && (
                <small>
                  {activeOrder ? (
                    <Countdown expiresAt={activeOrder.holdExpiresAt} />
                  ) : (
                    "10-minute hold"
                  )}
                </small>
              )
            )}
          </div>
          {bookButton}
        </div>
      )}
    </Layout>
  );
}

function EventSections({ event, schedule, pending }) {
  const [selected, setSelected] = useState("Overview");
  const groups = new Map();
  for (const item of schedule) {
    if (item.status === "Cancelled" && event._id !== item._id) continue;
    const key = eventDateIST(item.startsAt);
    if (!groups.has(key) || item._id === event._id) groups.set(key, item);
  }
  const tabs = [
    "Overview",
    "Festival Lineup",
    "Venue & Campus Info",
    "FAQs & Guidelines",
  ];
  const visible = (n) => selected === tabs[0] || selected === tabs[n];
  return (
    <div className="detail-content">
      <ResponsiveTabs
        label="Event information"
        className="detail-tabs"
        options={tabs.map((tab) => [tab, tab])}
        value={selected}
        onChange={setSelected}
      />
      {visible(0) && (
        <section>
          <h2>About the Event</h2>
          <p>{event.description}</p>
          <div className="post-tags">
            <span>
              <PortalIcon name="category" size="1.12em" /> {event.category}
            </span>
            <span>
              <PortalIcon name="ticket" size="1.12em" /> {event.capacity} seats
            </span>
            <span>
              <PortalIcon name="clock" size="1.12em" />{" "}
              {Math.round(
                (Date.parse(event.endsAt) - Date.parse(event.startsAt)) / 60000,
              )}{" "}
              minutes
            </span>
          </div>
        </section>
      )}
      {visible(1) && (
        <section>
          <h2>Festival Lineup &amp; Schedule</h2>
          {pending ? (
            <SkeletonLines height={36} label="Loading festival lineup…" />
          ) : (
            [...groups.values()].map((item, i) => (
              <Link
                className="lineup-item"
                to={"/events/" + item._id}
                key={item._id}
                aria-current={item._id === event._id ? "page" : undefined}
              >
                <span>
                  <b>
                    DAY {i + 1} —{" "}
                    {formatISTTimeOnly(item.startsAt).split(" · ")[0]}
                  </b>{" "}
                  · {item.title}
                </span>
                <small>{item.venue}</small>
              </Link>
            ))
          )}
          <Link className="link-action" to="/schedule">
            Full schedule ↗
          </Link>
        </section>
      )}
      {visible(2) && (
        <section>
          <h2>Venue &amp; Campus Info</h2>
          <p>
            <PortalIcon name="pin" size="1.12em" /> {event.venue}
          </p>
          <p>
            <PortalIcon name="clock" size="1.12em" />{" "}
            {formatISTDateTime(event.startsAt)} –{" "}
            {formatISTTimeOnly(event.endsAt)}
          </p>
          <p>
            <PortalIcon name="cap" size="1.12em" /> Bring your student ID and
            enter through {event.gate}.
          </p>
        </section>
      )}
      {visible(3) && (
        <section>
          <h2>FAQs &amp; Guidelines</h2>
          <details>
            <summary>Where is my ticket?</summary>
            <p>
              Open My Passes for your QR code. Download the PDF before you
              travel.
            </p>
          </details>
          <details>
            <summary>Refund &amp; cancellation policy</summary>
            <p>
              You can’t cancel a ticket after booking. If the organiser cancels
              the event, contact the college administration for refund
              enquiries.
            </p>
          </details>
          <Link to="/help" className="link-action">
            Help Center ↗
          </Link>
        </section>
      )}
    </div>
  );
}
