import { ResponsiveTabs } from "../../components/ui/ResponsiveTabs";
import React, { useState } from "react";
import { toast } from "../../utils/toast";
import { Layout } from "../../components/layout/Layout";
import {
  FestivalSelect,
  FestivalOption,
} from "../../components/ui/FestivalSelect";
import {
  benefit,
  kinds,
  money,
  useRefresh,
} from "../../components/offers/Offers";
import { useChoiceMenu } from "../../hooks/useChoiceMenu";
import { PortalIcon } from "../../components/ui/PortalIcon";
import {
  ButtonSpinner,
  FormSkeleton,
  Skeleton,
  TableSkeletonRows,
} from "../../components/ui/Skeleton";
import { useApi } from "../../hooks/useApi";
import { apiFetch } from "../../api/client";
import { toISTInputValue } from "../../utils/format";
import "./admin-offers.css";

const endpoint = "/api/admin/offers";
const paise = (value) => Math.round(Number(value) * 100);
const ist = (value) => new Date(value + ":00+05:30").toISOString();

function earlyHalfwayMs(evList, fallbackStart = Date.now()) {
  const cutoffs = (evList || [])
    .map((ev) => {
      const closeMs = new Date(ev.registrationDeadline || ev.endsAt).getTime();
      const rawOpen = ev.registrationOpenedAt || ev.createdAt || fallbackStart;
      let openMs = new Date(rawOpen).getTime();
      if (!Number.isFinite(openMs) || openMs >= closeMs) {
        openMs = new Date(fallbackStart).getTime();
      }
      if (!Number.isFinite(openMs) || openMs >= closeMs) return closeMs;
      return Math.floor(openMs + (closeMs - openMs) / 2);
    })
    .filter((ms) => Number.isFinite(ms));
  return cutoffs.length ? Math.min(...cutoffs) : null;
}

const fmtISTShort = (ms) =>
  ms
    ? new Date(ms).toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "numeric",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      })
    : "";

function OfferEditor({ offer, events, offers, save, close, busy }) {
  const kind = offer.kind || "early";
  const group = kind === "group";
  const firstTier = offer.tiers?.[0];
  const initialPercent =
    firstTier?.mode === "percent" ? String(firstTier.value ?? "") : "";
  const [selected, setSelected] = useState(() =>
    (offer.eventIds || []).map(String),
  );
  const [percent, setPercent] = useState(initialPercent);
  const [limit, setLimit] = useState(
    !group && offer.ticketLimit ? String(offer.ticketLimit) : "",
  );
  const [end, setEnd] = useState(() => toISTInputValue(offer.expiresAt));

  const used = (offer.redeemed || 0) + (offer.reservations || 0);
  const demoUsed = offer.demoWindow
    ? (offer.demoWindow.redeemed || 0) + (offer.demoWindow.reservations || 0)
    : 0;
  const minLimit = Math.max(used, demoUsed);
  const isShared = (offer.eventIds?.length || 0) > 1;
  const nowMs = Date.now();
  const attachedSet = new Set((offer.eventIds || []).map(String));

  const selectableEvents = events.filter((ev) => {
    if (attachedSet.has(String(ev._id))) return true;
    const baseEligible =
      ev.price > 0 &&
      !ev.archived &&
      ev.status === "Published" &&
      new Date(ev.endsAt).getTime() > nowMs &&
      (!ev.registrationDeadline ||
        new Date(ev.registrationDeadline).getTime() > nowMs);
    if (!baseEligible) return false;
    if (!group) {
      const cutoff = earlyHalfwayMs([ev], nowMs);
      return Number.isFinite(cutoff) && cutoff > nowMs;
    }
    return true;
  });

  // Block events that already belong to ANOTHER non-archived offer of the same type.
  const takenMap = new Map();
  for (const o of offers || []) {
    if (o.archived || o.kind !== kind || String(o._id) === String(offer._id))
      continue;
    for (const eid of o.eventIds || []) takenMap.set(String(eid), o);
  }

  const selectedEvents = selectableEvents.filter((ev) =>
    selected.includes(String(ev._id)),
  );
  const maxEarlyMs = !group
    ? earlyHalfwayMs(selectedEvents, offer.startsAt || Date.now())
    : null;

  React.useEffect(() => {
    if (group || !maxEarlyMs) return;
    setEnd((prev) => {
      const prevMs = prev ? Date.parse(ist(prev)) : Infinity;
      if (prevMs > maxEarlyMs) return toISTInputValue(maxEarlyMs);
      return prev;
    });
  }, [group, maxEarlyMs]);

  function submit(e) {
    e.preventDefault();
    if (!selected.length) return toast.error("Select at least one event.");
    const pct = Number(percent);
    if (!Number.isFinite(pct) || pct < 1 || pct > 100) {
      return toast.error("Discount percentage must be between 1% and 100%.");
    }
    const ticketLimit = !group && limit ? Number(limit) : null;
    if (
      ticketLimit !== null &&
      (!Number.isInteger(ticketLimit) || ticketLimit < 1)
    ) {
      return toast.error("Ticket limit must be a whole number of at least 1.");
    }
    if (ticketLimit !== null && ticketLimit < minLimit) {
      return toast.error(
        `Ticket limit cannot be less than already used or held passes (${minLimit}).`,
      );
    }
    if (ticketLimit !== null) {
      const selectedCapacity = selectedEvents.reduce(
        (sum, ev) => sum + (Number(ev.capacity) || 0),
        0,
      );
      if (selectedCapacity > 0 && ticketLimit > selectedCapacity) {
        return toast.error(
          `Ticket limit (${ticketLimit}) cannot exceed the combined capacity of the selected events (${selectedCapacity}).`,
        );
      }
    }
    const conflict = selected.find((id) => takenMap.has(String(id)));
    if (conflict) {
      return toast.error(
        `A${group ? " Group Squad" : "n Early Bird"} offer already exists for this event. Edit or delete the existing offer instead.`,
      );
    }
    const active = offer.active ?? true;
    const startsAt = offer.startsAt || new Date().toISOString();
    const expiresAt = group ? offer.expiresAt : ist(end);
    if (Date.parse(expiresAt) <= Date.parse(startsAt)) {
      return toast.error("The offer must end after it starts.");
    }
    if (!group && maxEarlyMs && Date.parse(expiresAt) > maxEarlyMs) {
      return toast.error(
        `The Early Bird discount must end by the halfway point of registration (${fmtISTShort(maxEarlyMs)} IST).`,
      );
    }
    if (active && Date.parse(expiresAt) <= Date.now()) {
      return toast.error(
        "Choose a future end date and time to keep this offer active.",
      );
    }
    if (active && ticketLimit !== null && minLimit >= ticketLimit) {
      return toast.error(
        "Increase the ticket limit before saving this active offer.",
      );
    }

    const data = {
      kind,
      eventIds: selected,
      title: group ? `Group Squad · ${pct}% Off` : `Early Bird ${pct}% Off`,
      description: group
        ? `Book 3 or more tickets together and save ${pct}% automatically.`
        : `Book before the deadline and save ${pct}% automatically at checkout.`,
      active,
      startsAt,
      expiresAt,
      capPaise: offer.capPaise ?? null,
      ticketLimit,
      tiers: [{ from: group ? 3 : 1, mode: "percent", value: pct }],
    };
    if (group) {
      data.minSize = 3;
      data.maxSize = Math.max(3, Number(offer.maxSize) || 10);
    }
    save("/" + offer._id, "PUT", data);
  }

  React.useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape" && !busy) close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, close]);

  return (
    <div
      className="offers-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-offer-title"
      onClick={() => !busy && close()}
    >
      <form
        className="offers-modal offers-modal--editor"
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="offers-modal-head">
          <div>
            <h2 id="edit-offer-title">
              {group ? "Edit Group Squad Offer" : "Edit Early Bird Offer"}
            </h2>
            <p>
              {group
                ? "Discount for students booking together in groups"
                : "Students who book early get a discount."}
            </p>
          </div>
          <button
            type="button"
            className="offers-modal-close"
            aria-label="Close"
            disabled={busy}
            onClick={close}
          >
            ×
          </button>
        </div>

        <div className="offers-modal-body offers-editor-body">
          {isShared && (
            <p role="note" className="offers-shared-note">
              Shared offer — changes apply to all {offer.eventIds.length}{" "}
              associated events.
            </p>
          )}
          <EventPicker
            label="Eligible Paid Events"
            events={selectableEvents}
            selected={selected}
            setSelected={setSelected}
            takenMap={takenMap}
          />
          {group ? (
            <div className="offers-tiers">
              <span style={{ fontSize: 12.5, fontWeight: 650 }}>
                Group Size (Fixed)
              </span>
              <div className="offers-tier-row">
                <div className="offers-tier-fixed">3 or more students</div>
                <span className="offers-tier-arrow">→</span>
                <label className="offers-tier-pct">
                  <input
                    type="number"
                    min="1"
                    max="100"
                    required
                    value={percent}
                    onChange={(e) => setPercent(e.target.value)}
                  />
                  % OFF
                </label>
              </div>
            </div>
          ) : (
            <>
              <div className="offers-form-grid">
                <label className="offers-field">
                  Discount (% off)
                  <input
                    type="number"
                    min="1"
                    max="100"
                    required
                    value={percent}
                    onChange={(e) => setPercent(e.target.value)}
                  />
                </label>
                <label className="offers-field">
                  Ticket Limit
                  <input
                    type="number"
                    min="1"
                    placeholder="Unlimited"
                    value={limit}
                    onChange={(e) => setLimit(e.target.value)}
                  />
                </label>
              </div>
              <label className="offers-field">
                Discount Ends (IST)
                <input
                  type="datetime-local"
                  required
                  min={toISTInputValue(Date.now())}
                  max={maxEarlyMs ? toISTInputValue(maxEarlyMs) : undefined}
                  value={end}
                  onChange={(e) => setEnd(e.target.value)}
                />
                {maxEarlyMs && (
                  <small
                    style={{
                      color: "var(--muted)",
                      fontSize: 11.5,
                      marginTop: 4,
                    }}
                  >
                    Latest end time (halfway through registration) &middot;{" "}
                    {fmtISTShort(maxEarlyMs)} IST
                  </small>
                )}
              </label>
            </>
          )}
        </div>

        <div className="offers-modal-foot">
          <button
            type="button"
            className="offers-modal-cancel"
            disabled={busy}
            onClick={close}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="pe-primary"
            style={{ height: 36, padding: "0 18px", fontSize: 13 }}
            disabled={busy || !selectableEvents.length}
          >
            {busy ? (
              <>
                <ButtonSpinner size={13} /> Saving…
              </>
            ) : (
              "Save Offer"
            )}
          </button>
        </div>
      </form>
    </div>
  );
}

function EventPicker({
  label,
  events,
  selected,
  setSelected,
  takenMap = new Map(),
}) {
  const { open, rootProps, triggerProps, panel, finish } = useChoiceMenu();
  const [q, setQ] = useState("");
  React.useEffect(() => {
    if (!open) setQ("");
  }, [open]);

  const query = q.trim().toLowerCase();
  const visible = query
    ? events.filter((ev) => ev.title.toLowerCase().includes(query))
    : events;
  const available = events.filter((ev) => !takenMap.has(String(ev._id)));
  const toggle = (id) => {
    if (takenMap.has(String(id))) {
      toast.error(
        "An offer of this type already exists for this event. Edit or delete the existing offer instead.",
      );
      return;
    }
    setSelected(
      selected.includes(id)
        ? selected.filter((x) => x !== id)
        : [...selected, id],
    );
  };
  const chosen = events.filter((ev) => selected.includes(ev._id));

  return (
    <div className="offers-picker" {...rootProps}>
      <span className="offers-picker-label">{label}</span>
      <button type="button" className="offers-picker-trigger" {...triggerProps}>
        <div className="offers-picker-summary">
          {!chosen.length ? (
            <span style={{ color: "var(--muted)" }}>
              Choose paid events ({available.length} available)…
            </span>
          ) : chosen.length <= 2 ? (
            chosen.map((ev) => (
              <span className="offers-picker-pill" key={ev._id}>
                {ev.title.split(":")[0]}
              </span>
            ))
          ) : (
            <span className="offers-picker-pill">
              {chosen.length} of {available.length} events selected
            </span>
          )}
        </div>
        <span className="festival-select-arrow">
          <PortalIcon name="more" size={16} />
        </span>
      </button>

      {open && (
        <div
          ref={panel}
          className="offers-picker-panel"
          role="dialog"
          aria-label={label}
        >
          <div className="offers-picker-top">
            <input
              type="search"
              placeholder="Search paid events…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              autoFocus
            />
            <button
              type="button"
              onClick={() => setSelected(available.map((ev) => ev._id))}
            >
              Select all
            </button>
            <button type="button" onClick={() => setSelected([])}>
              Clear
            </button>
          </div>
          <div className="offers-checklist">
            {visible.map((ev) => {
              const checked = selected.includes(ev._id);
              const taken = takenMap.has(String(ev._id));
              return (
                <label
                  className="offers-check-item"
                  data-checked={checked}
                  style={
                    taken ? { opacity: 0.55, cursor: "not-allowed" } : undefined
                  }
                  key={ev._id}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={taken}
                    onChange={() => toggle(ev._id)}
                  />
                  <b>
                    {ev.title}
                    {taken && (
                      <span
                        style={{
                          marginLeft: 6,
                          fontSize: 11,
                          color: "var(--muted)",
                          fontWeight: 500,
                        }}
                      >
                        (Already has offer)
                      </span>
                    )}
                  </b>
                  <small>{money(paise(ev.price))}</small>
                </label>
              );
            })}
            {!visible.length && (
              <small style={{ color: "var(--muted)", padding: 6 }}>
                No matching paid events.
              </small>
            )}
          </div>
          <button type="button" className="offers-picker-done" onClick={finish}>
            Done ({selected.length})
          </button>
        </div>
      )}
    </div>
  );
}

export default function AdminOffersPage() {
  const { data, error, loading, refetch } = useApi(endpoint);
  const catalog = useApi("/api/events?view=catalog&includeAllStatuses=true");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [type, setType] = useState("");
  const [editing, setEditing] = useState(null);
  const [action, setAction] = useState(null);
  const busy = action !== null;
  const loadingOffers = loading && !data;
  const loadingForms = loadingOffers || (catalog.loading && !catalog.data);
  const [deleting, setDeleting] = useState(null);
  const [conflictModalOpen, setConflictModalOpen] = useState(false);
  const [conflictPicks, setConflictPicks] = useState({});
  const [expandedEvents, setExpandedEvents] = useState(() => new Set());
  const toggleExpandEvents = (id) =>
    setExpandedEvents((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  // Quick builder states
  const [ebSelected, setEbSelected] = useState([]);
  const [ebPercent, setEbPercent] = useState("25");
  const [ebEnd, setEbEnd] = useState(() =>
    toISTInputValue(Date.now() + 7 * 86400000),
  );
  const [ebLimit, setEbLimit] = useState("");
  const [ebActive, setEbActive] = useState(true);

  const [grSelected, setGrSelected] = useState([]);
  const [grPercent, setGrPercent] = useState("15");
  const [grActive, setGrActive] = useState(true);

  const toggleId = (list, setList, id) => {
    setList(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  useRefresh(refetch, !editing);

  const offers = data?.offers || [];
  const conflicts = data?.conflicts || [];
  const events = catalog.data?.events || [];
  const nowMs = Date.now();
  const isEventOfferEligible = (ev) =>
    ev.price > 0 &&
    !ev.archived &&
    ev.status === "Published" &&
    new Date(ev.endsAt).getTime() > nowMs &&
    (!ev.registrationDeadline ||
      new Date(ev.registrationDeadline).getTime() > nowMs);
  const paidEvents = events.filter(isEventOfferEligible);
  const earlyEligibleEvents = paidEvents.filter((ev) => {
    const cutoff = earlyHalfwayMs([ev], nowMs);
    return Number.isFinite(cutoff) && cutoff > nowMs;
  });
  const takenEarly = new Map();
  const takenGroup = new Map();
  for (const o of offers) {
    if (o.archived) continue;
    const map = o.kind === "early" ? takenEarly : takenGroup;
    for (const eid of o.eventIds || []) map.set(String(eid), o);
  }
  const titles = new Map(events.map((ev) => [ev._id, ev.title]));
  const eventNames = (o) => {
    const names = o.eventIds.map((id) => titles.get(id)).filter(Boolean);
    if (!names.length) return "No events";
    if (names.length > 2)
      return `${names.slice(0, 2).join(", ")} +${names.length - 2}`;
    return names.join(", ");
  };

  const filtered = offers.filter(
    (o) =>
      (!type || o.kind === type) &&
      (!status || o.state === status) &&
      (o.title + " " + eventNames(o))
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );

  const liveCount = offers.filter((o) => o.state === "Active").length;
  const earlyCount = offers.filter((o) => o.kind === "early").length;
  const groupCount = offers.filter((o) => o.kind === "group").length;
  const claimedCount = offers.reduce((sum, o) => sum + (o.redeemed || 0), 0);

  async function save(path, method, body) {
    setAction(method === "POST" ? body.kind : method + path);
    try {
      await apiFetch(endpoint + path, { method, body: JSON.stringify(body) });
      toast.success(method === "DELETE" ? "Offer deleted." : "Offer saved.");
      setEditing(null);
      refetch();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setAction(null);
    }
  }

  async function resolveConflict(eventId, kind, keepOfferId) {
    setAction(`resolve-${eventId}-${kind}`);
    try {
      await apiFetch(endpoint + "/resolve-duplicates", {
        method: "POST",
        body: JSON.stringify({ eventId, kind, keepOfferId }),
      });
      toast.success(
        "Duplicate conflict resolved. Redemption history preserved.",
      );
      refetch();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setAction(null);
    }
  }

  const ebSelectedEvents = earlyEligibleEvents.filter((ev) =>
    ebSelected.includes(ev._id),
  );
  const ebMaxMs = earlyHalfwayMs(ebSelectedEvents, Date.now());
  React.useEffect(() => {
    if (!ebMaxMs) return;
    const now = Date.now();
    setEbEnd((prev) => {
      const prevMs = prev ? Date.parse(ist(prev)) : Infinity;
      if (prevMs > ebMaxMs) return toISTInputValue(ebMaxMs);
      if (prevMs < now)
        return toISTInputValue(Math.min(now + 3600000, ebMaxMs));
      return prev;
    });
  }, [ebMaxMs]);

  function publishEarly(e) {
    e.preventDefault();
    if (!ebSelected.length)
      return toast.error("Check at least one event for the Early Bird offer.");
    const pct = Number(ebPercent);
    if (!Number.isFinite(pct) || pct < 1 || pct > 100)
      return toast.error("Discount percentage must be between 1% and 100%.");
    if (ebLimit && (!Number.isInteger(Number(ebLimit)) || Number(ebLimit) < 1))
      return toast.error("Ticket limit must be a whole number of at least 1.");
    if (ebLimit) {
      const selectedCapacity = ebSelectedEvents.reduce(
        (sum, ev) => sum + (Number(ev.capacity) || 0),
        0,
      );
      if (selectedCapacity > 0 && Number(ebLimit) > selectedCapacity)
        return toast.error(
          `Ticket limit (${ebLimit}) cannot exceed the combined capacity of the selected events (${selectedCapacity}).`,
        );
    }
    const expiresAt = ist(ebEnd);
    if (Date.parse(expiresAt) <= Date.now())
      return toast.error("Choose a future end date and time.");
    if (ebMaxMs && Date.parse(expiresAt) > ebMaxMs)
      return toast.error(
        `The Early Bird discount must end by the halfway point of registration (${fmtISTShort(ebMaxMs)} IST).`,
      );
    const conflict = ebSelected.find((id) => takenEarly.has(String(id)));
    if (conflict)
      return toast.error(
        `An Early Bird offer already exists for ${titles.get(conflict) || "a selected event"}. Edit or delete the existing offer instead.`,
      );
    save("", "POST", {
      kind: "early",
      eventIds: ebSelected,
      title: `Early Bird ${pct}% Off`,
      description: `Book before the deadline and save ${pct}% automatically at checkout.`,
      active: ebActive,
      startsAt: new Date().toISOString(),
      expiresAt,
      ticketLimit: ebLimit ? Number(ebLimit) : null,
      tiers: [{ from: 1, mode: "percent", value: pct }],
    });
    setEbSelected([]);
  }

  function publishGroup(e) {
    e.preventDefault();
    if (!grSelected.length)
      return toast.error("Check at least one event for the Group Squad offer.");
    const pct = Number(grPercent);
    if (!Number.isFinite(pct) || pct < 1 || pct > 100)
      return toast.error("Discount percentage must be between 1% and 100%.");
    const conflict = grSelected.find((id) => takenGroup.has(String(id)));
    if (conflict)
      return toast.error(
        `A Group Squad offer already exists for ${titles.get(conflict) || "a selected event"}. Edit or delete the existing offer instead.`,
      );
    save("", "POST", {
      kind: "group",
      eventIds: grSelected,
      title: `Group Squad · ${pct}% Off`,
      description: `Book 3 or more tickets together and save ${pct}% automatically.`,
      active: grActive,
      startsAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 14 * 86400000).toISOString(),
      minSize: 3,
      maxSize: 10,
      tiers: [{ from: 3, mode: "percent", value: pct }],
    });
    setGrSelected([]);
  }

  const formatRuleDate = (iso) => {
    if (!iso) return "";
    return new Date(iso).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      timeZone: "Asia/Kolkata",
    });
  };

  const ruleText = (o) => {
    if (o.kind === "early") {
      const t = o.tiers?.[0];
      return `${t ? benefit(t) : ""} OFF${o.expiresAt ? " before " + formatRuleDate(o.expiresAt) : ""}`;
    }
    return (o.tiers || [])
      .map((t) => `${benefit(t)} (${t.from} or more)`)
      .join(" · ");
  };

  return (
    <Layout className="operations offers-admin" pageLoading={loadingOffers}>
      <main className="offers-main">
        <header className="offers-head">
          <div>
            <h1>
              Offers &amp; <span>Discounts</span>
            </h1>
            <p>
              Manage Early Bird deadlines and Group Squad discounts for campus
              events.
            </p>
          </div>
          <div className="offers-head-actions">
            {loadingOffers ? (
              <Skeleton width={152} height={38} radius={9} />
            ) : (
              <span className="offers-live-pill">
                {liveCount} Live · {claimedCount} Claimed
              </span>
            )}
          </div>
        </header>

        {(error || catalog.error) && (
          <button
            type="button"
            className="secondary-action"
            style={{ justifySelf: "start", height: 36, padding: "0 14px" }}
            onClick={() => {
              refetch();
              catalog.refetch();
            }}
          >
            Retry loading offers
          </button>
        )}

        <>
          <section className="offers-builder-grid" aria-label="Create offers">
            <form className="offers-card" onSubmit={publishEarly}>
              <div className="offers-card-head">
                <div>
                  <h2>Early Bird Offer</h2>
                  <p>Students who book early get a discount.</p>
                </div>
                <span
                  className="offers-type-pill offers-type-pill--warm"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 5,
                  }}
                >
                  Time-Based
                  <svg
                    viewBox="0 0 24 24"
                    width="13"
                    height="13"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <circle cx="12" cy="13" r="8" />
                    <path d="M5 3 2 6M22 6l-3-3M12 9v4l2.5 1.5" />
                  </svg>
                </span>
              </div>
              {loadingForms ? (
                <FormSkeleton label="Loading offer fields…" />
              ) : (
                <>
                  <EventPicker
                    label="Eligible Paid Events"
                    events={earlyEligibleEvents}
                    selected={ebSelected}
                    setSelected={setEbSelected}
                    takenMap={takenEarly}
                  />
                  <div className="offers-form-grid">
                    <label className="offers-field">
                      Discount (% off)
                      <input
                        type="number"
                        min="1"
                        max="100"
                        required
                        value={ebPercent}
                        onChange={(e) => setEbPercent(e.target.value)}
                      />
                    </label>
                    <label className="offers-field">
                      Ticket Limit
                      <input
                        type="number"
                        min="1"
                        placeholder="Unlimited"
                        value={ebLimit}
                        onChange={(e) => setEbLimit(e.target.value)}
                      />
                    </label>
                  </div>
                  <label className="offers-field">
                    Discount Ends (IST)
                    <input
                      type="datetime-local"
                      required
                      min={toISTInputValue(Date.now())}
                      max={ebMaxMs ? toISTInputValue(ebMaxMs) : undefined}
                      value={ebEnd}
                      onChange={(e) => setEbEnd(e.target.value)}
                    />
                    {ebMaxMs && (
                      <small
                        style={{
                          color: "var(--muted)",
                          fontSize: 11.5,
                          marginTop: 4,
                        }}
                      >
                        Latest end time (halfway through registration) &middot;{" "}
                        {fmtISTShort(ebMaxMs)} IST
                      </small>
                    )}
                  </label>
                  <button
                    type="submit"
                    className="offers-publish-btn"
                    disabled={busy || !paidEvents.length}
                  >
                    {action === "early" ? (
                      <>
                        <ButtonSpinner size={13} /> Publishing…
                      </>
                    ) : (
                      "Publish Early Bird Offer"
                    )}
                  </button>
                </>
              )}
            </form>

            <form className="offers-card" onSubmit={publishGroup}>
              <div className="offers-card-head">
                <div>
                  <h2>Group Squad Offer</h2>
                  <p>Discount for students booking together in groups</p>
                </div>
                <span
                  className="offers-type-pill offers-type-pill--violet"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 5,
                  }}
                >
                  Squad-Based
                  <svg
                    viewBox="0 0 24 24"
                    width="13"
                    height="13"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
                  </svg>
                </span>
              </div>
              {loadingForms ? (
                <FormSkeleton label="Loading offer fields…" />
              ) : (
                <>
                  <EventPicker
                    label="Eligible Paid Events"
                    events={paidEvents}
                    selected={grSelected}
                    setSelected={setGrSelected}
                    takenMap={takenGroup}
                  />
                  <div className="offers-tiers">
                    <span style={{ fontSize: 12.5, fontWeight: 650 }}>
                      Group Size (Fixed)
                    </span>
                    <div className="offers-tier-row">
                      <div className="offers-tier-group">
                        <span className="offers-tier-fixed">
                          3 or more students
                        </span>
                      </div>
                      <span className="offers-tier-arrow" aria-hidden="true">
                        →
                      </span>
                      <div className="offers-tier-group">
                        <input
                          type="number"
                          min="1"
                          max="100"
                          required
                          aria-label="Discount percent"
                          value={grPercent}
                          onChange={(e) => setGrPercent(e.target.value)}
                        />
                        <span>% OFF</span>
                      </div>
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="offers-publish-btn"
                    disabled={busy || !paidEvents.length}
                  >
                    {action === "group" ? (
                      <>
                        <ButtonSpinner size={13} /> Publishing…
                      </>
                    ) : (
                      "Publish Group Offer"
                    )}
                  </button>
                </>
              )}
            </form>
          </section>

          <section className="offers-table-card" aria-label="Manage Offers">
            <header className="offers-table-head">
              <div>
                <h2>Manage Offers</h2>
                <p>
                  View, toggle, edit, and track all discount campaigns across
                  campus events
                </p>
              </div>
              <div className="offers-table-tools">
                <label
                  className="offers-search-wrap"
                  style={{
                    position: "relative",
                    display: "inline-flex",
                    alignItems: "center",
                  }}
                >
                  <svg
                    viewBox="0 0 24 24"
                    width="15"
                    height="15"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    style={{
                      position: "absolute",
                      left: 10,
                      color: "var(--muted)",
                      pointerEvents: "none",
                    }}
                  >
                    <circle cx="11" cy="11" r="8" />
                    <line x1="21" y1="21" x2="16.65" y2="16.65" />
                  </svg>
                  <input
                    type="search"
                    placeholder="Search offers…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    style={{ paddingLeft: 32 }}
                  />
                </label>
                <ResponsiveTabs
                  label="Filter offer type"
                  className="offers-chip-bar"
                  value={type || "all"}
                  onChange={(key) => setType(key === "all" ? "" : key)}
                  options={[
                    ["all", loadingOffers ? "All" : `All (${offers.length})`],
                    [
                      "early",
                      loadingOffers
                        ? "Early Bird"
                        : `Early Bird (${earlyCount})`,
                    ],
                    [
                      "group",
                      loadingOffers
                        ? "Group Squad"
                        : `Group Squad (${groupCount})`,
                    ],
                  ]}
                />
                <FestivalSelect
                  aria-label="Filter status"
                  value={status || "all"}
                  onValueChange={(v) => setStatus(v === "all" ? "" : v)}
                >
                  <FestivalOption value="all">Status: All</FestivalOption>
                  {[
                    "Active",
                    "Inactive",
                    "Expired",
                    "Exhausted",
                    "Scheduled",
                  ].map((s) => (
                    <FestivalOption key={s} value={s}>
                      {s}
                    </FestivalOption>
                  ))}
                </FestivalSelect>
              </div>
            </header>

            {conflicts.length > 0 && (
              <div className="offers-conflict-bar">
                <span>
                  <span className="admin-pill admin-pill--amber">
                    {conflicts.length}{" "}
                    {conflicts.length === 1 ? "Conflict" : "Conflicts"}
                  </span>
                  Duplicate offers found on the same event.
                </span>
                <button
                  type="button"
                  className="secondary-action"
                  style={{ height: 32, padding: "0 12px", fontSize: 12.5 }}
                  onClick={() => {
                    const next = {};
                    for (const c of conflicts) {
                      const key = `${c.kind}-${c.eventId}`;
                      next[key] = conflictPicks[key] || c.offers[0]?._id;
                    }
                    setConflictPicks(next);
                    setConflictModalOpen(true);
                  }}
                >
                  Resolve Duplicates
                </button>
              </div>
            )}

            <div className="offers-table-scroll">
              <table className="offers-table">
                <thead>
                  <tr>
                    <th>Type</th>
                    <th>Event</th>
                    <th>Rules</th>
                    <th>Redeemed</th>
                    <th></th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loadingOffers && (
                    <TableSkeletonRows
                      rows={5}
                      columns={7}
                      label="Loading offers…"
                      cellWidths={[
                        "72%",
                        "56%",
                        "62%",
                        "48%",
                        "52%",
                        "56%",
                        "54%",
                      ]}
                    />
                  )}
                  {(!loading || data) && !filtered.length && (
                    <tr>
                      <td colSpan={7}>
                        <div className="pe-empty-inline">
                          <span className="pe-empty-icon" aria-hidden="true">
                            <svg
                              viewBox="0 0 24 24"
                              width="28"
                              height="28"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.8"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
                              <line x1="7" y1="7" x2="7.01" y2="7" />
                            </svg>
                          </span>
                          <strong>
                            {offers.length
                              ? "No offers found"
                              : "No offers yet"}
                          </strong>
                          <span>
                            {offers.length
                              ? "Try another search or offer filter."
                              : "Publish an Early Bird or Group Squad offer above."}
                          </span>
                        </div>
                      </td>
                    </tr>
                  )}
                  {filtered.map((o) => {
                    const redeemed = o.redeemed || 0;
                    const names = o.eventIds
                      .map((id) => titles.get(id))
                      .filter(Boolean);
                    const isExpanded = expandedEvents.has(o._id);
                    const hasLimit = Boolean(o.ticketLimit);
                    const pct = hasLimit
                      ? Math.min(
                          100,
                          Math.round((redeemed / o.ticketLimit) * 100),
                        )
                      : 0;
                    return (
                      <tr key={o._id}>
                        <td>
                          <span
                            className={`offers-type-pill ${o.kind === "early" ? "offers-type-pill--warm" : "offers-type-pill--violet"}`}
                          >
                            {o.kind === "early" ? "Early Bird" : "Group Squad"}
                          </span>
                        </td>
                        <td style={{ fontWeight: 650, color: "var(--ink)" }}>
                          {catalog.loading ? (
                            <Skeleton height={16} />
                          ) : !names.length ? (
                            "No events"
                          ) : names.length <= 2 || isExpanded ? (
                            <>
                              {names.join(", ")}
                              {names.length > 2 && (
                                <>
                                  {" "}
                                  <button
                                    type="button"
                                    className="link-action"
                                    style={{
                                      fontSize: 12,
                                      fontWeight: 650,
                                      padding: 0,
                                    }}
                                    onClick={() => toggleExpandEvents(o._id)}
                                  >
                                    Show less
                                  </button>
                                </>
                              )}
                            </>
                          ) : (
                            <>
                              {names.slice(0, 2).join(", ")}{" "}
                              <button
                                type="button"
                                className="link-action"
                                style={{
                                  fontSize: 12,
                                  fontWeight: 650,
                                  padding: 0,
                                }}
                                onClick={() => toggleExpandEvents(o._id)}
                              >
                                +{names.length - 2} more
                              </button>
                            </>
                          )}
                        </td>
                        <td style={{ color: "var(--ink)", fontWeight: 500 }}>
                          {ruleText(o)}
                        </td>
                        <td
                          style={{
                            fontWeight: 600,
                            fontVariantNumeric: "tabular-nums",
                          }}
                        >
                          {hasLimit
                            ? `${redeemed} / ${o.ticketLimit}`
                            : `${redeemed} ${redeemed === 1 ? "pass" : "passes"}`}
                        </td>
                        <td>
                          {hasLimit ? (
                            <div className="offers-progress">
                              <div className="offers-progress-track">
                                <span style={{ width: pct + "%" }} />
                              </div>
                              <small>{pct}%</small>
                            </div>
                          ) : (
                            <span
                              style={{ color: "var(--muted)", fontSize: 12 }}
                            >
                              —
                            </span>
                          )}
                        </td>
                        <td>
                          <div
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 8,
                            }}
                          >
                            <button
                              type="button"
                              className="offers-toggle"
                              aria-busy={action === "PATCH/" + o._id}
                              data-on={!!o.active}
                              disabled={busy}
                              aria-label={
                                o.active ? "Deactivate offer" : "Activate offer"
                              }
                              onClick={() => {
                                if (
                                  !o.active &&
                                  (Date.parse(o.expiresAt) <= Date.now() ||
                                    (o.ticketLimit &&
                                      (o.redeemed || 0) +
                                        (o.reservations || 0) >=
                                        o.ticketLimit))
                                ) {
                                  toast.error(
                                    "Update the end date or ticket limit before enabling this offer.",
                                  );
                                  return;
                                }
                                save("/" + o._id, "PATCH", {
                                  active: !o.active,
                                });
                              }}
                            >
                              {action === "PATCH/" + o._id && (
                                <ButtonSpinner size={14} />
                              )}
                            </button>
                            <span
                              className={`admin-pill ${
                                o.state === "Active"
                                  ? "admin-pill--green"
                                  : o.state === "Expired"
                                    ? "admin-pill--red"
                                    : o.state === "Exhausted"
                                      ? "admin-pill--amber"
                                      : o.state === "Scheduled"
                                        ? "admin-pill--violet"
                                        : "admin-pill--slate"
                              }`}
                            >
                              {o.state}
                            </span>
                          </div>
                        </td>
                        <td>
                          <div className="offers-row-actions">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setEditing(o)}
                            >
                              <svg
                                viewBox="0 0 24 24"
                                width="13"
                                height="13"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.1"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                aria-hidden="true"
                              >
                                <path d="M12 20h9" />
                                <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                              </svg>
                              Edit
                            </button>
                            <button
                              type="button"
                              className="offers-del"
                              disabled={busy}
                              onClick={() => setDeleting(o)}
                            >
                              <svg
                                viewBox="0 0 24 24"
                                width="13"
                                height="13"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.1"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                aria-hidden="true"
                              >
                                <polyline points="3 6 5 6 21 6" />
                                <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                                <path d="M10 11v6M14 11v6" />
                              </svg>
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>

        {editing && (
          <OfferEditor
            offer={editing}
            events={events}
            offers={offers}
            save={save}
            busy={busy}
            close={() => setEditing(null)}
          />
        )}

        {deleting && (
          <div
            className="offers-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-offer-title"
            onClick={() => !busy && setDeleting(null)}
          >
            <div className="offers-modal" onClick={(e) => e.stopPropagation()}>
              <div className="offers-modal-head">
                <div>
                  <h2 id="delete-offer-title">Delete Offer?</h2>
                  <p>This action cannot be undone.</p>
                </div>
                <button
                  type="button"
                  className="offers-modal-close"
                  aria-label="Close"
                  disabled={busy}
                  onClick={() => setDeleting(null)}
                >
                  ×
                </button>
              </div>
              <div className="offers-modal-body">
                <p
                  style={{
                    margin: 0,
                    fontSize: 13.5,
                    color: "var(--ink)",
                    lineHeight: 1.5,
                  }}
                >
                  Are you sure you want to delete{" "}
                  <strong>{deleting.title}</strong>?
                  {(deleting.redeemed || 0) > 0 ||
                  (deleting.reservations || 0) > 0
                    ? " It will be removed from active pages while preserving historical bookings and payment records."
                    : ""}
                </p>
              </div>
              <div className="offers-modal-foot">
                <button
                  type="button"
                  className="offers-modal-cancel"
                  disabled={busy}
                  onClick={() => setDeleting(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="offers-modal-danger"
                  disabled={busy}
                  onClick={async () => {
                    const id = deleting._id;
                    await save("/" + id, "DELETE");
                    setDeleting(null);
                  }}
                >
                  {busy ? (
                    <>
                      <ButtonSpinner size={13} /> Deleting…
                    </>
                  ) : (
                    "Delete Offer"
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {conflictModalOpen && conflicts.length > 0 && (
          <div
            className="offers-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby="resolve-conflicts-title"
            onClick={() => !busy && setConflictModalOpen(false)}
          >
            <div
              className="offers-modal offers-modal--wide"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="offers-modal-head">
                <div>
                  <h2 id="resolve-conflicts-title">Resolve Duplicate Offers</h2>
                  <p>
                    Choose which offer to keep active on each event. Redemption
                    history is preserved.
                  </p>
                </div>
                <button
                  type="button"
                  className="offers-modal-close"
                  aria-label="Close"
                  disabled={busy}
                  onClick={() => setConflictModalOpen(false)}
                >
                  ×
                </button>
              </div>
              <div className="offers-modal-body offers-conflict-list">
                {conflicts.map((c) => {
                  const key = `${c.kind}-${c.eventId}`;
                  const selectedId = conflictPicks[key] || c.offers[0]?._id;
                  return (
                    <div className="offers-conflict-row" key={key}>
                      <div className="offers-conflict-info">
                        <span
                          className={`offers-type-pill ${c.kind === "early" ? "offers-type-pill--warm" : "offers-type-pill--violet"}`}
                        >
                          {c.kind === "early" ? "Early Bird" : "Group Squad"}
                        </span>
                        <strong>{c.eventTitle}</strong>
                      </div>
                      <FestivalSelect
                        aria-label={`Select offer to keep for ${c.eventTitle}`}
                        value={String(selectedId || "")}
                        onValueChange={(v) =>
                          setConflictPicks((prev) => ({ ...prev, [key]: v }))
                        }
                      >
                        {c.offers.map((opt) => (
                          <FestivalOption key={opt._id} value={String(opt._id)}>
                            {opt.title} ({opt.redeemed} redeemed)
                          </FestivalOption>
                        ))}
                      </FestivalSelect>
                      <button
                        type="button"
                        className="pe-primary"
                        style={{
                          height: 36,
                          padding: "0 14px",
                          fontSize: 12.5,
                          whiteSpace: "nowrap",
                        }}
                        disabled={busy || !selectedId}
                        onClick={async () => {
                          await resolveConflict(c.eventId, c.kind, selectedId);
                          if (conflicts.length <= 1)
                            setConflictModalOpen(false);
                        }}
                      >
                        {action === `resolve-${c.eventId}-${c.kind}` && (
                          <ButtonSpinner />
                        )}{" "}
                        Keep Selected
                      </button>
                    </div>
                  );
                })}
              </div>
              <div className="offers-modal-foot">
                <button
                  type="button"
                  className="offers-modal-cancel"
                  disabled={busy}
                  onClick={() => setConflictModalOpen(false)}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </Layout>
  );
}
