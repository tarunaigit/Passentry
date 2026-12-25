import React, { useEffect, useRef, useState } from "react";
import { PortalIcon } from "../ui/PortalIcon";
import { FestivalSelect, FestivalOption } from "../ui/FestivalSelect";
import { additionBlocker } from "../../utils/planner";

export const categoryIcon = {
  Tech: "code",
  Cultural: "music",
  Workshops: "pen",
  Proshow: "mic",
  Gaming: "gamepad",
  Sports: "medal",
};
export const categoryName = (name) => (name === "Proshow" ? "Pro-Shows" : name);
export const money = (paise) =>
  "₹" + (paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const clock = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
  timeZone: "Asia/Kolkata",
});
export const timeRange = (event) =>
  clock.format(event.start) + " – " + clock.format(event.end);

export function PlanEventPicker({
  catalog,
  selected,
  remaining,
  gap,
  days,
  dayName,
  now,
  onChange,
  onClose,
}) {
  const dialog = useRef(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [date, setDate] = useState("");
  // Keep just-added rows in place so people can undo a choice or add another.
  const [initial] = useState(() => new Set(selected.map((item) => item._id)));
  useEffect(() => {
    dialog.current.showModal();
  }, []);

  const ids = new Set(selected.map((item) => item._id));
  const commitments = catalog.filter(
    (item) => ids.has(item._id) || item.booked || item.pending,
  );
  const needle = query.toLowerCase().trim();
  const choices = catalog.filter(
    (item) =>
      !initial.has(item._id) &&
      (!category || item.category === category) &&
      (!date || item.day === date) &&
      [item.title, item.venue, categoryName(item.category)]
        .join(" ")
        .toLowerCase()
        .includes(needle),
  );
  const filtered = category || date || needle;
  const done = () => dialog.current.close();
  return (
    <dialog
      ref={dialog}
      className="fp-panel fp-picker"
      aria-labelledby="picker-title"
      onClose={onClose}
    >
      <header className="fp-head">
        <div>
          <h2 id="picker-title">Add Event to Plan</h2>
          <p>Choose events that fit your schedule and remaining budget.</p>
        </div>
        <button
          type="button"
          className="fp-close"
          aria-label="Close"
          onClick={done}
        >
          <PortalIcon name="close" size={22} />
        </button>
      </header>
      <div className="picker-metrics" aria-live="polite">
        <div>
          <span className="fp-symbol">
            <PortalIcon name="wallet" size={24} />
          </span>
          <div>
            {remaining < 0 ? "Over budget" : "Remaining budget"}
            <strong className={remaining < 0 ? "fp-over" : "fp-saving"}>
              {remaining === null ? "No limit" : money(Math.abs(remaining))}
            </strong>
          </div>
        </div>
        <div>
          <span className="fp-symbol">
            <PortalIcon name="clock" size={24} />
          </span>
          <div>
            Minimum break<strong>{gap} min</strong>
          </div>
        </div>
      </div>
      <div className="picker-filters">
        <label className="fp-field">
          <PortalIcon name="search" />
          <input
            type="search"
            aria-label="Search events"
            placeholder="Search events…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <FestivalSelect
          portalRef={dialog}
          aria-label="Filter by category"
          value={category || "all"}
          onValueChange={(value) => setCategory(value === "all" ? "" : value)}
        >
          <FestivalOption value="all">All categories</FestivalOption>
          {Object.keys(categoryIcon).map((c) => (
            <FestivalOption key={c} value={c}>
              {categoryName(c)}
            </FestivalOption>
          ))}
        </FestivalSelect>
        <FestivalSelect
          portalRef={dialog}
          aria-label="Filter by day"
          value={date || "all"}
          onValueChange={(value) => setDate(value === "all" ? "" : value)}
        >
          <FestivalOption value="all">All fest days</FestivalOption>
          {days.map((d) => (
            <FestivalOption key={d.key} value={d.key}>
              {dayName(d.key)} · {d.short}
            </FestivalOption>
          ))}
        </FestivalSelect>
      </div>
      <div className="picker-list">
        {choices.map((event) => {
          const added = ids.has(event._id);
          const reason = added
            ? ""
            : additionBlocker(event, commitments, remaining, gap, now);
          return (
            <article className="picker-row" key={event._id} data-added={added}>
              <div className="picker-name">
                <span className="fp-symbol">
                  <PortalIcon
                    name={categoryIcon[event.category] || "ticket"}
                    size={22}
                  />
                </span>
                <div>
                  <h3>{event.title}</h3>
                  <p>
                    {categoryName(event.category)} ·{" "}
                    <PortalIcon name="pin" size={13} /> {event.venue}
                  </p>
                </div>
              </div>
              <div className="picker-time">
                <span>{dayName(event.day)}</span>
                <time dateTime={event.startsAt}>{timeRange(event)}</time>
              </div>
              <div className="picker-price">
                <strong className={!event.due ? "fp-saving" : ""}>
                  {event.booked
                    ? "Booked"
                    : event.due
                      ? money(event.due)
                      : "Free"}
                </strong>
                {reason && <small id={"reason-" + event._id}>{reason}</small>}
              </div>
              <button
                type="button"
                className="fp-btn"
                disabled={Boolean(reason)}
                aria-pressed={added}
                aria-label={(added ? "Remove " : "Add ") + event.title}
                aria-describedby={reason ? "reason-" + event._id : undefined}
                onClick={() =>
                  onChange(
                    added
                      ? selected.filter((item) => item._id !== event._id)
                      : [...selected, event],
                  )
                }
              >
                <PortalIcon name={added ? "check" : "plus"} size={16} />
                {added ? "Added" : "Add"}
              </button>
            </article>
          );
        })}
        {!choices.length && (
          <div className="picker-empty" role="status">
            <strong>
              {filtered
                ? "No matching events"
                : catalog.length
                  ? "All events are in your plan"
                  : "No upcoming events"}
            </strong>
            {filtered && (
              <button
                className="fp-link"
                onClick={() => {
                  setCategory("");
                  setDate("");
                  setQuery("");
                }}
              >
                Clear filters
              </button>
            )}
          </div>
        )}
      </div>
      <footer>
        <p>
          {ids.size > initial.size
            ? ids.size - initial.size + " added to your plan"
            : "Only available events can be added."}
        </p>
        <button className="fp-btn fp-primary" onClick={done}>
          Done
        </button>
      </footer>
    </dialog>
  );
}
