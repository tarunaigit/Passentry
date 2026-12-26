import { ResponsiveTabs } from "../../components/ui/ResponsiveTabs";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { toast } from "../../utils/toast";
import { PlannerPrompt } from "../../components/planner/PlannerPrompt";
import { Layout } from "../../components/layout/Layout";
import { EmptyState } from "../../components/ui/EmptyState";
import { PlannerSkeleton, MetricSkeleton } from "../../components/ui/Skeleton";
import { PortalIcon } from "../../components/ui/PortalIcon";
import { useAuth } from "../../context/AuthContext";
import { useApi } from "../../hooks/useApi";
import { eventDateIST, festivalDays } from "../../utils/festivalDays";
import { readRequest, organizerRows } from "../../utils/plannerPrompt";
import { formatISTTimeOnly } from "../../utils/format";
import {
  calendarFile,
  defaults,
  planFest,
  overlaps,
} from "../../utils/planner";
import {
  PlanEventPicker,
  categoryIcon,
  categoryName,
  money,
  timeRange,
} from "../../components/planner/PlanEventPicker";
import "./planner.css";

const initialPrefs = { ...defaults, budget: "1000" };
const loginUrl = (path) => "/login?redirect=" + encodeURIComponent(path);
const pendingPlanKey = "passentry_pending_plan";

export default function PlannerPage() {
  const { user } = useAuth();
  return (
    <Layout className="planner">
      <Planner key={user?._id || "guest"} user={user} />
    </Layout>
  );
}

function Planner({ user }) {
  const navigate = useNavigate();
  const { search, state } = useLocation();
  const params = new URLSearchParams(search);
  const organizer = params.get("mode") === "organizer";
  const [resume] = useState(() => {
    if (!user || !params.has("resume")) return null;
    try {
      const pending = JSON.parse(sessionStorage.getItem(pendingPlanKey));
      if (pending?.id === params.get("resume")) return pending;
    } catch {}
    return null;
  });
  const resumed = useRef(false);
  const incoming = useRef(state?.question);
  const [showPlan, setShowPlan] = useState(
    Boolean(resume?.plan || state?.scheduleEventId),
  );
  const [promptVersion, setPromptVersion] = useState(0);
  const [request, setRequest] = useState(resume?.plan?.request || "");
  const storageKey = "passentry_plan_" + (user?._id || "guest");
  const savedPlanKey = "passentry_saved_plan_" + (user?._id || "guest");

  const [prefs, setPrefs] = useState(() => {
    if (resume?.plan) return resume.plan.prefs;
    if (state?.scheduleEventId) return defaults;
    try {
      return {
        ...initialPrefs,
        ...JSON.parse(localStorage.getItem(storageKey)),
      };
    } catch {
      return initialPrefs;
    }
  });

  const [manual, setManual] = useState(
    resume?.plan?.eventIds ??
      (state?.scheduleEventId ? [state.scheduleEventId] : null),
  );
  const [day, setDay] = useState("");
  const [saved, setSaved] = useState(() => {
    try {
      const value = JSON.parse(localStorage.getItem(savedPlanKey));
      return (Array.isArray(value) ? value : [value]).filter(
        (p) => p?.prefs && Array.isArray(p.eventIds),
      );
    } catch {
      return [];
    }
  });
  const library = useRef(null);
  const [generating, setGenerating] = useState(false);
  const [picking, setPicking] = useState(false);
  const [now, setNow] = useState(Date.now);
  const results = useRef(null);

  const schedule = useApi("/api/events?view=catalog");
  const offersApi = useApi("/api/offers");
  const wallet = useApi(user && !organizer ? "/api/tickets/my" : null);

  const pricingPending = offersApi.loading && !offersApi.data;
  const refreshing = schedule.loading || offersApi.loading || wallet.loading;
  useEffect(() => {
    if (!refreshing) setGenerating(false);
  }, [refreshing]);

  const refresh = () => {
    schedule.refetch();
    offersApi.refetch();
    if (user && !organizer) wallet.refetch();
    setNow(Date.now());
  };

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [schedule.refetch, offersApi.refetch, wallet.refetch, user]);

  useEffect(() => {
    try {
      if (prefs !== defaults)
        localStorage.setItem(storageKey, JSON.stringify(prefs));
    } catch {}
  }, [prefs, storageKey]);

  const events = schedule.data?.events || [];
  const activeOffers = (offersApi.data?.offers || []).filter(
    (o) => o.state === "Active" && Date.parse(o.expiresAt) > now,
  );

  const days = festivalDays(
    [
      ...new Set(
        events
          .filter(
            (e) =>
              Date.parse(e.endsAt) > now &&
              !["Completed", "Cancelled"].includes(e.status),
          )
          .map((e) => eventDateIST(e.startsAt)),
      ),
    ].sort(),
  );

  const size = prefs.size || 1;
  const groupBudget =
    prefs.budget === ""
      ? ""
      : Number(prefs.budget) * (prefs.totalBudget ? 1 : size);
  const catalog = useMemo(() => {
    const passes = wallet.data?.tickets || [];
    return events
      .map((e) => {
        const booked = passes.some(
          (t) =>
            t.eventId?._id === e._id && ["used", "valid"].includes(t.status),
        );
        const pending = passes.some(
          (t) => t.eventId?._id === e._id && t.status === "pending_hold",
        );
        const base = Math.round(e.price * 100) * size;
        let savings = 0;
        for (const offer of activeOffers) {
          if (!offer.events.some((event) => event._id === e._id)) continue;
          if (offer.remaining != null && offer.remaining < size) continue;
          if (
            offer.kind === "group" &&
            (size < offer.minSize || size > offer.maxSize)
          )
            continue;
          const tier = offer.tiers.findLast((t) => t.from <= size);
          if (!tier) continue;
          const discount =
            tier.mode === "percent"
              ? Math.round((base * tier.value) / 100)
              : tier.value * size;
          savings = Math.max(
            savings,
            Math.min(base, discount, offer.capPaise ?? base),
          );
        }
        return {
          ...e,
          booked,
          pending,
          start: Date.parse(e.startsAt),
          end: Date.parse(e.endsAt),
          day: eventDateIST(e.startsAt),
          base: booked ? 0 : base,
          due: booked ? 0 : base - savings,
          seatsLeft: e.seatsLeft < size ? 0 : e.seatsLeft,
        };
      })
      .filter(
        (e) => e.end > now && !["Cancelled", "Completed"].includes(e.status),
      )
      .sort((a, b) => a.start - b.start);
  }, [schedule.data, wallet.data, offersApi.data, now, size]);

  const plan = useMemo(
    () =>
      showPlan && !manual
        ? planFest(
            catalog.map((e) => ({ ...e, price: e.due / 100 })),
            wallet.data?.tickets || [],
            { ...prefs, budget: groupBudget },
            now,
          )
        : null,
    [showPlan, manual, catalog, prefs, wallet.data, now, groupBudget],
  );

  const ids = new Set(manual ?? plan?.items.map((e) => e._id));
  const selectedItems = catalog.filter((e) => ids.has(e._id));
  const subtotal = selectedItems.reduce((n, e) => n + e.base, 0);
  const total = selectedItems.reduce((n, e) => n + e.due, 0);
  const budget = groupBudget === "" ? null : Math.round(groupBudget * 100);
  const budgetPct = budget
    ? Math.min(100, (total * 100) / budget)
    : total
      ? 100
      : 0;
  const conflict = selectedItems.some((event) =>
    catalog.some(
      (other) =>
        other._id !== event._id &&
        (ids.has(other._id) || other.booked || other.pending) &&
        overlaps(event, other, prefs.gap),
    ),
  );
  const activeDays = days.filter((d) =>
    selectedItems.some((e) => e.day === d.key),
  );
  const currentDay = activeDays.some((d) => d.key === day) ? day : "";
  const dayName = (key) => "Day " + (days.findIndex((d) => d.key === key) + 1);
  const storePlans = (list) => {
    try {
      localStorage.setItem(savedPlanKey, JSON.stringify(list));
      setSaved(list);
      return true;
    } catch {
      toast.error("Could not update saved plans on this device.");
      return false;
    }
  };
  const signInForPlan = (plan) => {
    const id = String(Date.now());
    try {
      sessionStorage.setItem(pendingPlanKey, JSON.stringify({ id, plan }));
      navigate(loginUrl("/planner?resume=" + id));
    } catch {
      navigate(loginUrl("/planner"));
    }
  };
  const openLibrary = () => {
    if (!user) return signInForPlan(null);
    if (saved.length) return library.current.showModal();
    toast.info("No saved plans yet.", {
      toastId: "planner-empty-library",
    });
  };
  const removePlan = (plan) => {
    const remaining = saved.filter((item) => item !== plan);
    if (storePlans(remaining) && !remaining.length) {
      library.current.close();
      toast.info("Plan deleted.");
    }
  };
  const savePlan = () => {
    const snapshot = {
      savedAt: new Date().toISOString(),
      request,
      prefs,
      cycles: Object.fromEntries(
        selectedItems
          .filter((e) => e.isDemo)
          .map((e) => [e._id, e.demoCycleId || "initial"]),
      ),
      eventIds: selectedItems.map((e) => e._id),
      title: selectedItems[0].title,
    };
    if (!user) return signInForPlan(snapshot);
    if (
      storePlans([
        snapshot,
        ...saved.filter(
          (p) =>
            JSON.stringify(p.eventIds) !== JSON.stringify(snapshot.eventIds) ||
            JSON.stringify(p.prefs) !== JSON.stringify(prefs),
        ),
      ])
    )
      toast.success("Plan saved on this device.");
  };
  const stalePlan = (p) =>
    p.eventIds.some((id) => {
      const event = catalog.find((e) => e._id === id);
      return (
        event?.isDemo &&
        (p.cycles?.[id] || "initial") !== (event.demoCycleId || "initial")
      );
    });
  const openPlan = (p) => {
    if (stalePlan(p)) {
      library.current.close();
      return toast.info(
        "This plan belongs to a past festival. Generate a new plan for the current dates.",
      );
    }
    setPromptVersion((version) => version + 1);
    setShowPlan(true);
    setPrefs({ ...defaults, ...p.prefs });
    setManual(p.eventIds);
    setRequest(p.request || "");
    setDay("");
    library.current.close();
    if (p.eventIds.some((id) => !catalog.some((e) => e._id === id)))
      toast.info("Past or cancelled events are no longer available.");
  };

  const download = () => {
    const file = new Blob([calendarFile(selectedItems)], {
      type: "text/calendar;charset=utf-8",
    });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = "elysium-itinerary.ics";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };

  const generate = (question, choices) => {
    if (!organizer) {
      setShowPlan(true);
      setPrefs({ ...defaults, ...(choices || readRequest(question, days)) });
      setManual(null);
      setDay("");
    }
    setRequest(question);
    setGenerating(true);
    refresh();
    requestAnimationFrame(() =>
      results.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
    );
  };

  useEffect(() => {
    if (
      incoming.current &&
      schedule.data &&
      (!user || organizer || wallet.data)
    ) {
      generate(incoming.current, state?.choices);
      incoming.current = null;
    }
  }, [schedule.data, wallet.data, organizer, user]);

  const failed = schedule.error || wallet.error;
  useEffect(() => {
    if (
      !resume ||
      resumed.current ||
      !user ||
      !wallet.data ||
      !schedule.data ||
      failed
    )
      return;
    resumed.current = true;
    sessionStorage.removeItem(pendingPlanKey);
    if (!resume.plan) openLibrary();
    else if (stalePlan(resume.plan)) {
      setShowPlan(false);
      setManual(null);
      toast.info("The festival dates changed. Generate a new plan.");
    } else if (selectedItems.length === resume.plan.eventIds.length) savePlan();
    else toast.info("Availability changed. Review your plan before saving.");
  }, [resume, user, wallet.data, schedule.data, failed]);
  if (failed) {
    return (
      <main>
        <EmptyState
          heading="Your plan"
          count="results"
          title="Couldn’t load your plan"
          message="Check your connection and retry to sync events and passes."
          onAction={refresh}
          actionLabel="Retry"
        />
      </main>
    );
  }
  if (!schedule.data || (user && !organizer && !wallet.data)) {
    return <PlannerSkeleton organizer={organizer} />;
  }

  const rows = organizer && request ? organizerRows(events, request, now) : [];
  const prompt = (
    <PlannerPrompt
      key={organizer ? request : promptVersion}
      days={days}
      initialFields={
        promptVersion
          ? prefs.fields
          : (state?.choices?.fields ??
            (params.has("free") ? { amount: 0 } : prefs.fields))
      }
      onEdit={() => setShowPlan(false)}
      heading={organizer ? "h1" : null}
      organizer={organizer}
      generating={generating && refreshing}
      onGenerate={generate}
      initialQuestion={request || state?.question}
      onModeChange={(mode) => {
        if (mode !== organizer)
          navigate(mode ? "/planner?mode=organizer" : "/planner");
      }}
    />
  );
  if (organizer)
    return (
      <main className="strategy-page">
        {prompt}
        {organizer && request && (
          <section ref={results} className="plan-results organizer-report">
            <h2>Venue &amp; Gate Strategy</h2>
            {rows.map((event) => (
              <Link
                key={event._id}
                className="fest-window"
                to={"/events/" + event._id}
              >
                <div>
                  <h3>{event.title}</h3>
                  <span>
                    {event.venue} · {event.gate} ·{" "}
                    {formatISTTimeOnly(event.startsAt)}
                  </span>
                </div>
                <p>{event.recommendation}</p>
                <b>
                  {event.fill}% filled · {event.seatsLeft} seats left
                </b>
              </Link>
            ))}
            {!rows.length && <p>No upcoming events to review.</p>}
          </section>
        )}
      </main>
    );
  const symbol = (name) => (
    <span className="fp-symbol">
      <PortalIcon name={name} size={21} />
    </span>
  );
  const close = (ref) => (
    <button
      className="fp-close"
      aria-label="Close"
      onClick={() => ref.current.close()}
    >
      <PortalIcon name="close" />
    </button>
  );
  const unavailable = selectedItems.some(
    (e) =>
      !e.booked &&
      !e.pending &&
      (e.status !== "Published" || !e.seatsLeft || e.start <= now),
  );
  return (
    <main className="fest-plan">
      <header className="fp-head">
        <div>
          <h1>
            Smart Fest <span>Planner</span>
          </h1>
          <p>Create a personalized schedule for Elysium.</p>
        </div>
        <button
          className="secondary-action fp-saved"
          aria-haspopup={user && saved.length ? "dialog" : undefined}
          onClick={openLibrary}
        >
          <PortalIcon name="bookmark" />
          <span>
            My Saved Plans{saved.length ? " (" + saved.length + ")" : ""}
          </span>
        </button>
      </header>

      {prompt}
      {showPlan && (
        <>
          {manual && (
            <p className="fp-manual">
              Your edits are kept until you generate a new plan.
            </p>
          )}

          <section className="fp-board" ref={results}>
            <div className="fp-panel">
              <div className="fp-head">
                <div className="fp-title">
                  {symbol("calendar")}
                  <div>
                    <h2>Your Personalized Fest Plan</h2>
                    <p>
                      {selectedItems.length}{" "}
                      {selectedItems.length === 1 ? "event" : "events"} ·{" "}
                      {prefs.gap} min break · IST
                    </p>
                  </div>
                </div>
                {activeDays.length > 1 && (
                  <ResponsiveTabs
                    label="Plan days"
                    className="fp-tabs"
                    value={currentDay || "all"}
                    onChange={(key) => setDay(key === "all" ? "" : key)}
                    options={[
                      ...activeDays.map((d) => [d.key, dayName(d.key)]),
                      ["all", "Full Plan"],
                    ]}
                  />
                )}
              </div>
              {activeDays
                .filter((d) => !currentDay || currentDay === d.key)
                .map((d) => (
                  <section className="fp-day" key={d.key}>
                    <h3>
                      {dayName(d.key)} <span>{d.short}</span>
                    </h3>
                    {selectedItems
                      .filter((e) => e.day === d.key)
                      .map((e) => (
                        <article key={e._id} className="fp-slot">
                          <time dateTime={e.startsAt}>{timeRange(e)}</time>
                          <div className="fp-event">
                            {symbol(categoryIcon[e.category])}
                            <div className="fp-info">
                              <Link to={"/events/" + e._id}>{e.title}</Link>
                              <p>
                                <PortalIcon name="pin" size={13} />
                                {categoryName(e.category)} · {e.venue}
                              </p>
                            </div>
                            <strong>
                              {e.booked ? (
                                "Booked"
                              ) : pricingPending && e.price ? (
                                <MetricSkeleton digits={4} />
                              ) : e.due ? (
                                money(e.due)
                              ) : (
                                "Free"
                              )}
                            </strong>
                            <Link
                              className="fp-btn"
                              to={
                                e.booked
                                  ? "/tickets"
                                  : !user && e.seatsLeft && e.start > now
                                    ? loginUrl("/events/" + e._id)
                                    : "/events/" + e._id
                              }
                            >
                              {e.booked
                                ? "View Pass"
                                : e.pending
                                  ? "View Hold"
                                  : !e.seatsLeft || e.start <= now
                                    ? "Details"
                                    : "Book Ticket"}
                            </Link>
                            {!e.booked && (
                              <button
                                className="fp-close"
                                aria-label={"Remove " + e.title}
                                onClick={() =>
                                  setManual(
                                    selectedItems
                                      .filter((item) => item !== e)
                                      .map((item) => item._id),
                                  )
                                }
                              >
                                <PortalIcon name="close" size={16} />
                              </button>
                            )}
                          </div>
                        </article>
                      ))}
                  </section>
                ))}
              {!selectedItems.length && (
                <div className="pe-empty-inline">
                  <div className="pe-empty-icon" aria-hidden="true">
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
                      <path d="M3 9a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4V9z" />
                      <line x1="9" y1="12" x2="15" y2="12" />
                    </svg>
                  </div>
                  <strong>
                    {catalog.length
                      ? "No events in this plan"
                      : "No upcoming events"}
                  </strong>
                  <span>
                    {catalog.length
                      ? "Adjust your preferences or add an event."
                      : "No upcoming events are scheduled yet."}
                  </span>
                </div>
              )}
              <button
                className="fp-btn fp-add"
                aria-haspopup="dialog"
                onClick={() => setPicking(true)}
              >
                <PortalIcon name="plus" size={16} />
                Add Event
              </button>
            </div>

            <aside className="fp-panel fp-summary">
              <div className="fp-title">
                {symbol("wallet")}
                <div>
                  <h2>Plan Summary</h2>
                  <p>
                    {size > 1
                      ? "Estimated cost for " + size + " people"
                      : "Your schedule and estimated costs"}
                  </p>
                </div>
              </div>
              <dl>
                <div>
                  <dt>Selected events</dt>
                  <dd>{selectedItems.length}</dd>
                </div>
                <div>
                  <dt>Ticket subtotal</dt>
                  <dd>{money(subtotal)}</dd>
                </div>
                <div>
                  <dt>Estimated savings</dt>
                  <dd className="fp-saving">
                    {pricingPending ? (
                      <MetricSkeleton digits={4} />
                    ) : (
                      <>
                        {subtotal > total ? "−" : ""}
                        {money(subtotal - total)}
                      </>
                    )}
                  </dd>
                </div>
                <div className="fp-total">
                  <dt>Total estimated cost</dt>
                  <dd>
                    {pricingPending ? (
                      <MetricSkeleton digits={4} />
                    ) : (
                      money(total)
                    )}
                  </dd>
                </div>
                {budget !== null && !pricingPending && (
                  <div>
                    <dt>
                      {budget >= total ? "Remaining budget" : "Over budget"}
                    </dt>
                    <dd className={budget >= total ? "fp-saving" : "fp-over"}>
                      {money(Math.abs(budget - total))}
                    </dd>
                  </div>
                )}
              </dl>
              {budget !== null && !pricingPending && (
                <div className="fp-budget">
                  <div>
                    <i style={{ width: budgetPct + "%" }} />
                  </div>
                  {money(total)} / {money(budget)}
                </div>
              )}
              {!!selectedItems.length && (
                <div
                  role="status"
                  className={
                    "fp-notice" + (conflict || unavailable ? " fp-alert" : "")
                  }
                >
                  <PortalIcon
                    name={conflict || unavailable ? "clock" : "check"}
                  />
                  {unavailable
                    ? "Some events have started or lack seats."
                    : conflict
                      ? "Schedule overlap or insufficient break."
                      : "No schedule conflicts."}
                </div>
              )}
              <div className="fp-actions">
                <button
                  className="fp-btn fp-primary"
                  onClick={savePlan}
                  disabled={!selectedItems.length}
                >
                  Save Plan
                </button>
                <button
                  className="fp-btn"
                  onClick={download}
                  disabled={!selectedItems.length}
                >
                  <PortalIcon name="download" size={16} />
                  Download Plan
                </button>
              </div>
            </aside>
          </section>
        </>
      )}
      {saved.length > 0 && (
        <dialog
          ref={library}
          className="fp-panel fp-saved-dialog"
          aria-label="My Saved Plans"
        >
          <div className="fp-head fp-saved-head">
            <div className="fp-saved-title">
              <span className="fp-saved-badge" aria-hidden="true">
                <PortalIcon name="bookmark" size={18} />
              </span>
              <div>
                <h2>My Saved Plans</h2>
                <p>
                  Saved on this device. Availability and prices refresh when
                  opened.
                </p>
              </div>
            </div>
            {close(library)}
          </div>
          <div className="fp-saved-list">
            {saved.map((p) => (
              <div className="fp-saved-row" key={p.savedAt}>
                <div className="fp-saved-meta">
                  <strong>{p.title || "Elysium plan"}</strong>
                  <small>
                    {p.eventIds.length}{" "}
                    {p.eventIds.length === 1 ? "event" : "events"} ·{" "}
                    {formatISTTimeOnly(p.savedAt)}
                  </small>
                </div>
                <div className="fp-saved-actions">
                  <button
                    type="button"
                    className="pe-primary fp-open-btn"
                    onClick={() => openPlan(p)}
                  >
                    Open
                  </button>
                  <button
                    type="button"
                    className="fp-del-btn"
                    aria-label={"Delete plan " + p.title}
                    onClick={() => removePlan(p)}
                  >
                    <PortalIcon name="close" size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </dialog>
      )}
      {picking && (
        <PlanEventPicker
          catalog={catalog}
          selected={selectedItems}
          remaining={budget === null ? null : budget - total}
          gap={prefs.gap}
          days={days}
          dayName={dayName}
          now={now}
          onChange={(items) => {
            setManual(items.map((item) => item._id));
            setDay("");
          }}
          onClose={() => setPicking(false)}
        />
      )}
    </main>
  );
}
