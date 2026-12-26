import { useMenuDismiss } from "../../hooks/useMenuDismiss";
import React, { createContext, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { apiFetch } from "../../api/client";
import { formatISTDateTime } from "../../utils/format";
import { toast } from "../../utils/toast";
import { PortalIcon } from "../ui/PortalIcon";
import {
  ButtonSpinner,
  Skeleton,
  InvitationListSkeleton,
} from "../ui/Skeleton";
import "./invitations.css";

export const GroupContext = createContext(null);

export function useInvitationFeed(feed, studentId, open) {
  const data = feed?.data;
  const seenKey = "passentry.cancellations." + studentId;
  const [seen, setSeen] = useState(() => {
    try {
      return studentId ? localStorage.getItem(seenKey) || "" : "";
    } catch {
      return "";
    }
  });
  const notices = data?.cancellations || [];
  const unread = notices.filter((e) => e.cancelledAt > seen).length;
  useEffect(() => {
    if (!open || !unread || !studentId) return;
    setSeen(notices[0].cancelledAt);
    try {
      localStorage.setItem(seenKey, notices[0].cancelledAt);
    } catch {
      /* Session only */
    }
  }, [open, unread, notices, seenKey, studentId]);
  const invitations = (data?.groups || []).filter(
    (g) =>
      !g.owner &&
      (g.state === "inviting" || g.state === "checkout") &&
      g.response !== "declined" &&
      Date.parse(g.event.endsAt) > Date.now() &&
      !["Cancelled", "Completed"].includes(g.event.status),
  );
  const pending = invitations.filter((g) => g.response === "pending").length;
  return {
    invitations,
    notices,
    pending,
    unread,
    count: pending + unread,
  };
}

export function InvitationPanel({ feed, invitationState, onBack }) {
  const { data, refetch, error } = feed;
  const { invitations, notices, pending } = invitationState;
  return (
    <section
      id="invitation-list"
      className="invitation-popover"
      aria-label="Group Invitations"
    >
      <div className="invitation-heading">
        <div className="flex items-center gap-2">
          {onBack && (
            <button
              type="button"
              className="link-action"
              aria-label="Back to menu"
              onClick={onBack}
            >
              <PortalIcon name="previous" size={16} />
            </button>
          )}
          <h2>{notices.length ? "Notifications" : "Group Invitations"}</h2>
        </div>
        <span aria-live="polite">
          {!data && !error ? (
            <Skeleton width={74} height={16} />
          ) : (
            `${pending} pending`
          )}
        </span>
      </div>
      <div className="invitation-list">
        {error ? (
          <button type="button" className="link-action" onClick={refetch}>
            Retry loading invitations
          </button>
        ) : !data ? (
          <InvitationListSkeleton count={2} />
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
  );
}

export function InvitationBell({ feed, onOpen, studentId }) {
  const { refetch } = feed;
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const trigger = useRef(null);
  const invitationState = useInvitationFeed(feed, studentId, open);
  const { pending, unread, count } = invitationState;

  useMenuDismiss(open, setOpen, root, trigger);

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
        <InvitationPanel feed={feed} invitationState={invitationState} />
      )}
    </div>
  );
}

function Invitation({ group, refetch }) {
  const [response, setResponse] = useState(null);
  const busy = response !== null;
  const locked = group.state === "checkout";
  const accepted = group.response === "confirmed";

  async function respond(action) {
    setResponse(action);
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
      setResponse(null);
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
              {response === "withdraw" && <ButtonSpinner size={13} />}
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
                {response === "accept" && <ButtonSpinner size={13} />}
                Accept
              </button>
              <button
                type="button"
                className="secondary-action"
                disabled={busy}
                onClick={() => respond("decline")}
              >
                {response === "decline" && <ButtonSpinner size={13} />}
                Decline
              </button>
            </>
          )}
        </div>
      )}
    </article>
  );
}
