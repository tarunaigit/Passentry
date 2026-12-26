import React, { useState } from "react";
import { toast } from "../../utils/toast";
import { apiFetch } from "../../api/client";
import { FestivalSelect, FestivalOption } from "../ui/FestivalSelect";
import { benefit, money } from "./Offers";
import { ButtonSpinner } from "../ui/Skeleton";

export function GroupBooking({
  eventId,
  demoCycleId,
  groups,
  group,
  size,
  onSize,
  user,
  refresh,
  refreshing,
  price,
  available,
  login,
  next,
}) {
  const [selected, setSelected] = useState([]);
  const [entry, setEntry] = useState("");
  const [manualRefresh, setManualRefresh] = useState(false);
  React.useEffect(() => {
    if (!refreshing) setManualRefresh(false);
  }, [refreshing]);
  const [pending, setPending] = useState(null);
  const busy = pending !== null;
  const sizes = Array.from(
    new Set(
      groups.flatMap((g) =>
        Array.from(
          { length: g.maxSize - g.minSize + 1 },
          (_, i) => g.minSize + i,
        ),
      ),
    ),
  ).sort((a, b) => a - b);
  async function action(name, fn) {
    setPending(name);
    try {
      await fn();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setPending(null);
    }
  }
  function add(e) {
    e.preventDefault();
    const identifier = entry.trim();
    if (!identifier || selected.length >= size - 1) return;
    if (selected.some((v) => v.toLowerCase() === identifier.toLowerCase()))
      return toast.error("Already added.");
    action("add", async () => {
      await apiFetch("/api/groups/lookup", {
        method: "POST",
        body: JSON.stringify({ identifier }),
      });
      setSelected([...selected, identifier]);
      setEntry("");
    });
  }
  function invite() {
    action("invite", async () => {
      await apiFetch("/api/groups", {
        method: "POST",
        body: JSON.stringify({ eventId, demoCycleId, participants: selected }),
      });
      setSelected([]);
      toast.success("Group invitations sent.");
      refresh();
    });
  }
  function cancel() {
    action("cancel", async () => {
      await apiFetch("/api/groups/" + group._id, { method: "DELETE" });
      toast.info("Invitations cancelled.");
      refresh();
    });
  }
  return (
    <div className="group-builder">
      {!group && (
        <label>
          Students including you
          <FestivalSelect
            value={String(size)}
            disabled={busy}
            onValueChange={(v) => {
              const count = Number(v);
              onSize(count);
              setSelected(selected.slice(0, count - 1));
            }}
          >
            {!sizes.includes(size) && (
              <FestivalOption value={String(size)} disabled>
                {size} unavailable
              </FestivalOption>
            )}
            {sizes.map((n) => (
              <FestivalOption key={n} value={String(n)}>
                {n}
              </FestivalOption>
            ))}
          </FestivalSelect>
        </label>
      )}
      {groups.map((o) => (
        <div key={o._id}>
          <b>
            {o.title} · {o.minSize}–{o.maxSize} students
          </b>
          {o.capPaise && <p>Up to {money(o.capPaise)} off per booking.</p>}
          <div className="offer-tags">
            {o.tiers.map((t) => (
              <span
                key={t.from}
                data-active={
                  price?.discount?.offerId === o._id &&
                  price.discount.from === t.from
                }
              >
                {t.from} or more · {benefit(t)} off
              </span>
            ))}
          </div>
        </div>
      ))}
      {price?.discount?.kind === "group" && (
        <b className="offer-saving">
          {benefit(price.discount)} group discount unlocked!
        </b>
      )}
      {price?.discount?.kind === "early" && (
        <b>Early bird gives you the best price.</b>
      )}
      {!group && price && next && (
        <p>
          Add {next.from - size} more{" "}
          {next.from - size === 1 ? "student" : "students"} to unlock{" "}
          {benefit(next)} off.
        </p>
      )}
      {price?.savingsPaise > 0 && (
        <b className="offer-saving">
          Your group saves {money(price.savingsPaise)} on this booking.
        </b>
      )}
      {!user ? (
        <button className="secondary-action" onClick={login}>
          Sign in to invite students
        </button>
      ) : (
        <>
          <div className="member-row">
            <b>{user.name}</b>
            <span>Organizer</span>
          </div>
          {group ? (
            <>
              {group.members.map((m) => (
                <div className="member-row" key={m.identifier}>
                  {m.identifier}
                  <span data-response={m.response}>
                    {m.response === "confirmed" ? "Accepted" : m.response}
                  </span>
                </div>
              ))}
              <p>
                {group.members.some((m) => m.response === "declined")
                  ? "A student declined. Cancel these invitations to start a new group."
                  : "Everyone must accept from the notification bell before you can pay."}
              </p>
              {group.state === "inviting" && (
                <div className="offer-actions">
                  <button
                    className="link-action"
                    onClick={() => {
                      setManualRefresh(true);
                      refresh();
                    }}
                  >
                    {manualRefresh && refreshing && <ButtonSpinner />} Refresh
                    status
                  </button>
                  <button
                    className="link-action"
                    disabled={busy}
                    onClick={cancel}
                  >
                    {pending === "cancel" && <ButtonSpinner />} Cancel
                    invitations
                  </button>
                </div>
              )}
            </>
          ) : (
            <>
              {selected.map((id) => (
                <div className="member-row" key={id}>
                  {id}
                  <button
                    className="link-action"
                    disabled={busy}
                    onClick={() =>
                      setSelected(selected.filter((s) => s !== id))
                    }
                  >
                    Remove
                  </button>
                </div>
              ))}
              {selected.length < size - 1 && (
                <form onSubmit={add}>
                  <label htmlFor="student-lookup">
                    College email or student ID
                  </label>
                  <div>
                    <input
                      id="student-lookup"
                      required
                      autoComplete="off"
                      value={entry}
                      maxLength={254}
                      disabled={busy}
                      onChange={(e) => setEntry(e.target.value)}
                    />
                    <button
                      className="secondary-action"
                      disabled={busy || !entry.trim()}
                    >
                      {pending === "add" && <ButtonSpinner />} Add
                    </button>
                  </div>
                </form>
              )}
              <p>
                Students accept from the notification bell. You pay once for the
                group.
              </p>
              <button
                className="secondary-action"
                disabled={
                  !available || busy || !price || selected.length !== size - 1
                }
                onClick={invite}
              >
                {pending === "invite" ? (
                  <>
                    <ButtonSpinner size={13} /> Checking…
                  </>
                ) : (
                  "Send invitations (" +
                  selected.length +
                  "/" +
                  (size - 1) +
                  ")"
                )}
              </button>
            </>
          )}
        </>
      )}
    </div>
  );
}
