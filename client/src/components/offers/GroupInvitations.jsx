import { useMenuDismiss } from "../../hooks/useMenuDismiss";
import React, { createContext, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { apiFetch } from "../../api/client";
import { formatISTDateTime } from "../../utils/format";
import { toast } from "../../utils/toast";
import { PortalIcon } from "../ui/PortalIcon";
import "./invitations.css";

export const GroupContext = createContext(null);

export function InvitationBell({ feed, onOpen, studentId }) {
  const { data, refetch, error } = feed;
  const [open, setOpen] = useState(false);
  const seenKey = "passentry.cancellations." + studentId;
  const [seen, setSeen] = useState(() => {
    try {
      return localStorage.getItem(seenKey) || "";
    } catch {
      return "";
    }
  });
  const notices = data?.cancellations || [];
  const unread = notices.filter((e) => e.cancelledAt > seen).length;
  useEffect(() => {
    if (!open || !unread) return;
    setSeen(notices[0].cancelledAt);
    try {
      localStorage.setItem(seenKey, notices[0].cancelledAt);
    } catch {
      /* Session only */
    }
  }, [open, unread, notices, seenKey]);
  const root = useRef(null);
  const trigger = useRef(null);
  const invitations = (data?.groups || []).filter(
    (g) =>
      !g.owner &&
      (g.state === "inviting" || g.state === "checkout") &&
      g.response !== "declined" &&
      Date.parse(g.event.endsAt) > Date.now() &&
      !["Cancelled", "Completed"].includes(g.event.status),
  );
  const pending = invitations.filter((g) => g.response === "pending").length;

  useMenuDismiss(open, setOpen, root, trigger);

  const count = pending + unread;
  return (
    <div className="invitation-menu" ref={root}>
      <button
        type="button"
        className="invitation-bell"
        ref={trigger}
        aria-label={
          "Group invitations, " +
          pending +
          " pending" +
          (unread ? ", " + unread + " new cancellations" : "")
        }
        aria-expanded={open}
        aria-controls={open ? "invitation-list" : undefined}
        onClick={() => {
          if (!open) {
            onOpen();
            refetch();
          }
          setOpen(!open);
        }}
      >
        <PortalIcon name="bell" size={20} />
        {count > 0 && <span>{count > 99 ? "99+" : count}</span>}
      </button>
      {open && (
        <section
          id="invitation-list"
          className="invitation-popover"
          aria-label="Group Invitations"
        >
          <div className="invitation-heading">
            <h2>{notices.length ? "Notifications" : "Group Invitations"}</h2>
            <span aria-live="polite">{pending} pending</span>
          </div>
          <div className="invitation-list">
            {error ? (
              <button type="button" className="link-action" onClick={refetch}>
                Retry loading invitations
              </button>
            ) : !data ? (
              <p role="status">Loading invitations…</p>
            ) : !invitations.length && !notices.length ? (
              <p role="status">No active group invitations.</p>
            ) : (
              invitations.map((group) => (
                <Invitation key={group._id} group={group} refetch={refetch} />
              ))
            )}
            {notices.map((event) => (
              <article key={event._id} className="group-invite">
                <b>{event.title} cancelled</b>
                <p>{event.cancellationReason}</p>
                <Link className="link-action" to="/tickets?tab=orders">
                  Order History
                </Link>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function Invitation({ group, refetch }) {
  const [busy, setBusy] = useState(false);
  const locked = group.state === "checkout";
  const accepted = group.response === "confirmed";

  async function respond(action) {
    setBusy(true);
    try {
      const body =
        action === "withdraw"
          ? { withdraw: true }
          : { accept: action === "accept" };
      await apiFetch("/api/groups/" + group._id + "/respond", {
        method: "POST",
        body: JSON.stringify(body),
      });
      toast.success(
        action === "withdraw"
          ? "Acceptance withdrawn."
          : action === "accept"
            ? "Invitation accepted."
            : "Invitation declined.",
      );
    } catch (err) {
      toast.error(err.message);
    } finally {
      refetch();
      setBusy(false);
    }
  }

  return (
    <article className="group-invite">
      <div className="invite-title">
        <Link to={"/events/" + group.event._id}>{group.event.title}</Link>
        <span className={accepted ? "accepted" : ""}>
          {locked ? "Checkout in progress" : accepted ? "Accepted" : "Pending"}
        </span>
      </div>
      <p>
        {formatISTDateTime(group.event.startsAt)} · {group.event.venue}
      </p>
      <p>
        Invited by <strong>{group.organizer}</strong> · {group.quantity}{" "}
        students
      </p>
      {accepted || locked ? (
        <strong>Awaiting organizer’s payment</strong>
      ) : (
        <p>The organizer pays for everyone.</p>
      )}
      {!locked && (
        <div className="invite-actions">
          {accepted ? (
            <button
              type="button"
              className="secondary-action"
              disabled={busy}
              onClick={() => respond("withdraw")}
            >
              Withdraw Acceptance
            </button>
          ) : (
            <>
              <button
                type="button"
                className="pe-primary"
                disabled={busy}
                onClick={() => respond("accept")}
              >
                Accept
              </button>
              <button
                type="button"
                className="secondary-action"
                disabled={busy}
                onClick={() => respond("decline")}
              >
                Decline
              </button>
            </>
          )}
        </div>
      )}
    </article>
  );
}
