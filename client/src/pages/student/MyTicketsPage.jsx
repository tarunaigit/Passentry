import { ResponsiveTabs } from "../../components/ui/ResponsiveTabs";
import { EmptyState } from "../../components/ui/EmptyState";
import {
  AsyncButton,
  TicketPassSkeletonGrid,
  OrderHistorySkeleton,
} from "../../components/ui/Skeleton";
import { toast } from "../../utils/toast";
import React, { useEffect, useState, useRef } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import { Layout } from "../../components/layout/Layout";
import { apiFetch } from "../../api/client";
import { useAuth } from "../../context/AuthContext";
import { PortalIcon } from "../../components/ui/PortalIcon";
import { useApi } from "../../hooks/useApi";
import { eventStatus } from "../../utils/festivalDays";
import { WalletPerks } from "./StudentPerksPage";
import { GroupContext } from "../../components/offers/GroupInvitations";
import { GroupInbox, money } from "../../components/offers/Offers";
import { calendarFile } from "../../utils/planner";
import "./wallet.css";
import {
  formatINR,
  formatISTDateTime,
  formatISTTimeOnly,
} from "../../utils/format";

export function MyTicketsPage() {
  return (
    <Layout className="wallet-page">
      <TicketWallet />
    </Layout>
  );
}

function TicketWallet() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { search, hash } = useLocation();
  const view = new URLSearchParams(search).get("tab") || "active";

  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  const isPast = (t) =>
    ["used", "cancelled", "expired"].includes(t.status) ||
    ["Ended", "Cancelled"].includes(eventStatus(t.eventId));
  const active = tickets.filter(
    (t) =>
      !isPast(t) && !(t.status === "pending_hold" && t.orderId?.groupMember),
  );
  const history = tickets.filter(isPast);
  const upcoming = active.filter(
    (t) => t.status === "valid" && Date.parse(t.eventId?.endsAt) > Date.now(),
  );
  const itinerary = tickets
    .filter((t) => t.eventId?.startsAt && (t.status === "used" || !isPast(t)))
    .sort(
      (a, b) => new Date(a.eventId.startsAt) - new Date(b.eventId.startsAt),
    );

  const loadTickets = async (background = false) => {
    if (!user) {
      setTickets([]);
      setLoading(false);
      return;
    }
    if (!background) setLoading(true);
    setLoadFailed(false);
    try {
      const data = await apiFetch("/api/tickets/my");
      if (
        JSON.parse(localStorage.getItem("passentry_profile") || "null")?._id !==
        user._id
      )
        return;
      const rank = (ticket) =>
        ({ valid: ticket.isFreePass ? 1 : 0, pending_hold: 2, used: 3 })[
          ticket.status
        ] ?? 4;
      const passes = (data.tickets || []).sort((a, b) => rank(a) - rank(b));
      setTickets(passes);
      localStorage.setItem(
        "passentry_cached_tickets",
        JSON.stringify({ owner: user._id, passes }),
      );
    } catch (err) {
      if (
        JSON.parse(localStorage.getItem("passentry_profile") || "null")?._id !==
        user._id
      )
        return;
      const cached = JSON.parse(
        localStorage.getItem("passentry_cached_tickets") || "null",
      );
      if (
        (!navigator.onLine || err instanceof TypeError) &&
        cached?.owner === user._id
      ) {
        setTickets(cached.passes);
      } else {
        setTickets([]);
        setLoadFailed(true);
        toast.error(err.message || "Could not load your tickets.", {
          toastId: "MyTickets-load",
        });
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setTickets([]);
    loadTickets();
  }, [user]);

  useEffect(() => {
    if (!loading && hash.startsWith("#ticket-"))
      document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash, loading, view]);

  const handleDownloadPdf = async (ticket) => {
    try {
      const res = await apiFetch(`/api/tickets/${ticket._id}/pdf`, {
        rawResponse: true,
      });
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${ticket.ticketCode}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success(`PDF ticket ${ticket.ticketCode}.pdf downloaded.`);
    } catch (err) {
      toast.error(err.message || "Could not download PDF.");
    }
  };

  const groupState = React.useContext(GroupContext);
  const bookedGroups = groupState?.data?.groups.filter(
    (g) => g.state === "booked",
  );
  const bookedIds =
    bookedGroups &&
    [
      ...bookedGroups.map((g) => g._id),
      ...(groupState.data.cancellations || []).map((e) => e._id),
    ]
      .sort()
      .join(",");
  const previousBookings = useRef();
  useEffect(() => {
    if (bookedIds === undefined) return;
    if (
      previousBookings.current !== undefined &&
      previousBookings.current !== bookedIds
    ) {
      loadTickets(true);
    }
    previousBookings.current = bookedIds;
  }, [bookedIds]);
  const pendingGroups = (groupState?.data?.groups || []).filter(
    (g) => g.owner && g.state !== "booked",
  );
  const sections = [
    ["active", "Active Passes (" + active.length + ")", "/tickets"],
    [
      "groups",
      groupState?.loading && !groupState.data
        ? "Group Bookings"
        : `Group Bookings (${pendingGroups.length})`,
      "/tickets?tab=groups",
    ],
    ["past", "Past Fests (" + history.length + ")", "/tickets?tab=past"],
    ["orders", "Order History", "/tickets?tab=orders"],
  ];
  const current = view === "past" ? history : active;
  return (
    <main className="digital-wallet">
      <header className="wallet-header">
        <div>
          <h1>
            My Digital <span>QR Passes</span>
          </h1>
          <p>
            Show these QR passes at the campus entry gate or download them
            offline before the fest.
          </p>
        </div>
        <Link className="secondary-action wallet-browse-btn" to="/explore">
          Browse More Fests
        </Link>
      </header>
      {loading && <TicketPassSkeletonGrid view={view} />}
      {!loading && loadFailed && (
        <button className="secondary-action" onClick={() => loadTickets()}>
          Retry loading tickets
        </button>
      )}
      {!loading && !loadFailed && (
        <>
          <ResponsiveTabs
            label="Wallet sections"
            className="wallet-tabs"
            value={view}
            onChange={(key) => navigate(sections.find(([id]) => id === key)[2])}
            options={sections}
          />
          {view === "groups" ? (
            <GroupInbox
              view="groups"
              onBookingChange={() => loadTickets(true)}
            />
          ) : view === "orders" ? (
            <>
              <GroupInbox
                view="orders"
                onBookingChange={() => loadTickets(true)}
              />
              <OrderHistory key={bookedIds || "orders"} />
            </>
          ) : !current.length ? (
            <EmptyState
              icon="ticket"
              title={view === "past" ? "No past passes yet" : "No passes yet"}
              message={
                view === "past"
                  ? "Your checked-in and completed campus events will appear here after the fest."
                  : "Book an event to get your first pass."
              }
            >
              <Link to="/explore" className="pe-primary">
                Explore Fests
              </Link>
            </EmptyState>
          ) : (
            <section className="qr-pass-grid" aria-label="Ticket passes">
              {current.map((ticket) => (
                <DigitalPass
                  key={ticket._id}
                  ticket={ticket}
                  user={user}
                  download={handleDownloadPdf}
                />
              ))}
            </section>
          )}
        </>
      )}
    </main>
  );
}

function OrderHistory() {
  const { data, loading, error, refetch } = useApi("/api/orders/my");
  if (loading) return <OrderHistorySkeleton count={3} />;
  if (error)
    return (
      <button className="secondary-action" onClick={refetch}>
        Retry loading orders
      </button>
    );
  return (
    <section className="past-orders">
      <h2>Order History</h2>
      {!data?.orders?.length && (
        <EmptyState
          icon="ticket"
          title="No orders yet"
          message="Your completed ticket receipts will appear here."
        />
      )}
      {data?.orders?.map((order) => (
        <div key={order._id}>
          <div>
            <b>{order.eventId?.title || "Event"}</b>
            <p>{formatISTDateTime(order.createdAt)}</p>
            {order.demoSnapshot && (
              <small>
                Event date &middot; {formatISTDateTime(order.eventId.startsAt)}
                <br />
              </small>
            )}
            {!order.groupMember && (
              <small>{order.razorpayOrderId || order._id}</small>
            )}
            {order.eventId?.status === "Cancelled" && (
              <div className="order-cancellation">
                <strong>Event cancelled</strong>
                <p>
                  {order.eventId.cancellationReason || "No reason recorded."}
                </p>
                {order.amount > 0 &&
                  [
                    "paid",
                    "paid_unissued",
                    "refund_pending",
                    "refund_failed",
                    "refunded",
                  ].includes(order.status) && (
                    <p>
                      For refund enquiries, contact the college administration.
                      <br />
                      support@passentry.com
                      <br />
                      Student Activities Centre (SAC) helpdesk
                    </p>
                  )}
              </div>
            )}
            {!!order.pricing?.discount && (
              <p>
                {order.pricing.discount.title} ·{" "}
                {money(order.pricing.savingsPaise)} off
              </p>
            )}
          </div>
          <div>
            <b>{order.groupMember ? "Group pass" : formatINR(order.amount)}</b>
            <p>
              {order.eventId?.status === "Cancelled"
                ? "Cancelled"
                : order.status.replaceAll("_", " ")}
            </p>
          </div>
        </div>
      ))}
    </section>
  );
}

function DigitalPass({ ticket, user, download }) {
  const dialog = useRef(null);
  const ev = ticket.eventId || {};
  const holder = ticket.userId || user;
  const pending = ticket.status === "pending_hold";
  const expired = ticket.status === "expired";
  const used = ticket.status === "used";
  const phase = eventStatus(ev);
  const past =
    expired ||
    ticket.status === "cancelled" ||
    ["Ended", "Cancelled"].includes(phase);
  const badgeText = expired
    ? "EXPIRED"
    : used
      ? "CHECKED IN"
      : ticket.status === "cancelled"
        ? "CANCELLED"
        : past
          ? phase.toUpperCase()
          : pending
            ? "PAYMENT PENDING"
            : "VALID FOR ENTRY";
  const badgeState = used
    ? "used"
    : pending
      ? "pending"
      : past
        ? "past"
        : "valid";
  const dateLabel = ev.startsAt
    ? new Date(ev.startsAt).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        timeZone: "Asia/Kolkata",
      })
    : "TBA";
  const timeLabel = ev.startsAt ? formatISTTimeOnly(ev.startsAt) : "";
  const path = "/events/" + ev._id;
  const isFree = ticket.isFreePass || !ev.price;
  const paymentRef =
    ticket.orderId?.razorpayPaymentId ||
    ticket.orderId?.razorpayOrderId ||
    (isFree ? "free_pass" : ev.gate || "");
  const qr = (size) => (
    <QRCodeSVG
      title={"Signed QR code for ticket " + ticket.ticketCode}
      value={ticket.qrPayload}
      marginSize={2}
      size={size}
      fgColor="#101528"
      bgColor="#fff"
      level="M"
    />
  );
  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(ticket.ticketCode);
      toast.success(`Copied ${ticket.ticketCode}`);
    } catch {
      toast.error("Could not copy pass code.");
    }
  };
  const calendar = () => {
    const item = {
      ...ev,
      booked: true,
      start: Date.parse(ev.startsAt),
      end: Date.parse(ev.endsAt),
    };
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([calendarFile([item])], { type: "text/calendar" }),
    );
    a.download = "passentry-event.ics";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  return (
    <article className="qr-pass-card" id={"ticket-" + ticket._id}>
      <div className="qr-pass-body">
        <div className="qr-pass-info">
          <div className="qr-pass-top">
            <span className="qr-pass-code">{ticket.ticketCode}</span>
            <span className="qr-pass-status" data-state={badgeState}>
              <span className="material-symbols-outlined" aria-hidden="true">
                {badgeState === "valid"
                  ? "check_circle"
                  : badgeState === "used"
                    ? "verified"
                    : badgeState === "pending"
                      ? "schedule"
                      : "event_busy"}
              </span>
              {badgeText}
            </span>
          </div>
          <h3>
            {expired ? (
              ev.title
            ) : (
              <Link to={path}>{ev.title || "Festival Event"}</Link>
            )}
          </h3>
          <p className="qr-pass-tier">
            {ev.category || "Campus"} ·{" "}
            {isFree
              ? "Free Student Entry (×1)"
              : "Event Ticket (×1)"}
          </p>
          <ul className="qr-pass-meta">
            <li>
              <PortalIcon name="calendar" size={14} />
              <span>
                {expired
                  ? formatISTDateTime(ev.startsAt)
                  : timeLabel || dateLabel}
              </span>
            </li>
            <li>
              <PortalIcon name="pin" size={14} />
              <span>
                {[ev.venue, ev.gate].filter(Boolean).join(", ") ||
                  "Campus Venue"}
              </span>
            </li>
          </ul>
          <dl className="qr-pass-holder">
            <div>
              <dt>STUDENT</dt>
              <dd>{holder.name}</dd>
            </div>
            <div>
              <dt>CAMPUS ID</dt>
              <dd>{holder.rollNumber || "—"}</dd>
            </div>
          </dl>
        </div>
        <div className="qr-pass-qr">
          {pending || expired ? (
            <div className="qr-pass-pending">
              <span className="material-symbols-outlined" aria-hidden="true">
                timer
              </span>
            </div>
          ) : (
            <button
              type="button"
              className="qr-code-btn"
              aria-label={"Enlarge QR for " + ev.title}
              onClick={() => dialog.current.showModal()}
            >
              {qr(128)}
            </button>
          )}
          <div className="qr-pass-price">
            <b>
              {pending
                ? "HELD"
                : isFree
                  ? "FREE ENTRY"
                  : ticket.orderId?.groupMember || ticket.orderId?.groupId
                    ? "GROUP PASS"
                    : "PAID " + formatINR(ticket.orderId?.amount ?? ev.price)}
            </b>
            {paymentRef && <small>{paymentRef}</small>}
          </div>
        </div>
      </div>
      <footer className="qr-pass-footer">
        {!pending && !expired && (
          <AsyncButton
            type="button"
            className="qr-copy-btn"
            onClick={copyCode}
            icon={
              <svg
                viewBox="0 0 24 24"
                width="15"
                height="15"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect x="9" y="9" width="13" height="13" rx="2" />
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
              </svg>
            }
          >
            Copy Pass Code
          </AsyncButton>
        )}
        {expired ? (
          ticket.checkedInAt ? (
            <span>Checked in {formatISTDateTime(ticket.checkedInAt)}</span>
          ) : null
        ) : pending && past ? (
          <Link to="/explore" className="qr-dark-btn">
            Explore Fests
          </Link>
        ) : pending && ticket.orderId?.groupMember ? (
          <span>Organizer payment pending</span>
        ) : pending ? (
          <Link className="qr-dark-btn" to={path + "#checkout"}>
            Complete Payment
          </Link>
        ) : (
          <AsyncButton
            type="button"
            className="qr-dark-btn"
            onClick={() => download(ticket)}
            icon={
              <span className="material-symbols-outlined" aria-hidden="true">
                download
              </span>
            }
          >
            Download PDF
          </AsyncButton>
        )}
      </footer>
      {!pending && !expired && (
        <dialog ref={dialog} className="full-qr">
          <h3>{ev.title}</h3>
          <p>
            {badgeText} · {ev.gate || ev.venue}
          </p>
          {qr(320)}
          <div className="dialog-actions">
            {ev.endsAt && !past && (
              <button
                type="button"
                className="secondary-action"
                onClick={calendar}
              >
                Add to Calendar
              </button>
            )}
            <button
              type="button"
              className="secondary-action"
              onClick={() => dialog.current.close()}
            >
              Close
            </button>
          </div>
        </dialog>
      )}
    </article>
  );
}
