import React from "react";
import { festivalDays } from "../../utils/festivalDays";
import { formatINR } from "../../utils/format";
import { FestivalSelect, FestivalOption } from "../ui/FestivalSelect";
import { PortalIcon } from "../ui/PortalIcon";
import { EventCategoryTabs, EventCategorySelect } from "./EventCategoryTabs";

export const initialFilters = {
  search: "",
  categories: [],
  date: "",
  venue: "",
  price: "all",
  availability: "all",
  sortBy: "popular",
};

function ToolSelect({ icon, label, value, onChange, options }) {
  return (
    <div className="tool-select">
      <i aria-hidden="true">
        <PortalIcon name={icon} size={14} />
      </i>
      <FestivalSelect aria-label={label} value={value} onValueChange={onChange}>
        {options.map(([key, text]) => (
          <FestivalOption key={key} value={key}>
            {text}
          </FestivalOption>
        ))}
      </FestivalSelect>
    </div>
  );
}

export function DirectoryFilters({
  events,
  dates,
  filters,
  update,
  reset,
  sortOptions,
  resultCount,
  loading,
}) {
  const venues = [...new Set(events.map((e) => e.venue))].sort();
  // The highest price includes every event, which Any Price already covers.
  const limits = [...new Set(events.map((e) => e.price))]
    .filter((price) => price > 0)
    .sort((a, b) => a - b)
    .slice(0, -1);
  return (
    <>
      <EventCategoryTabs
        loading={loading}
        events={events}
        selected={filters.categories}
        onChange={(categories) => update({ categories })}
      />
      <div className="catalog-filter-shell">
        <div className="catalog-tools">
          <label>
            <span aria-hidden="true">
              <PortalIcon name="search" size={16} />
            </span>
            <input
              type="search"
              aria-label="Search events"
              placeholder="Search events…"
              value={filters.search}
              onChange={(e) => update({ search: e.target.value })}
            />
          </label>
          <EventCategorySelect
            loading={loading}
            events={events}
            value={filters.categories[0]}
            onChange={(key) => update({ categories: key ? [key] : [] })}
          />
          <ToolSelect
            icon="pin"
            label="Venue"
            value={filters.venue || "*"}
            onChange={(v) => update({ venue: v === "*" ? "" : v })}
            options={[["*", "All Venues"], ...venues.map((v) => [v, v])]}
          />
          <ToolSelect
            icon="calendar"
            label="Event dates"
            value={filters.date || "*"}
            onChange={(v) => update({ date: v === "*" ? "" : v })}
            options={[
              ["*", "All Dates"],
              ...festivalDays(dates).map((day) => [day.key, day.short]),
            ]}
          />
          <ToolSelect
            icon="rupee"
            label="Price"
            value={filters.price}
            onChange={(price) => update({ price })}
            options={[
              ["all", "Any Price"],
              ["0", "₹0"],
              ...limits.map((value) => [
                String(value),
                "Up to " + formatINR(value),
              ]),
            ]}
          />
          <ToolSelect
            icon="sort"
            label="Sort events"
            value={filters.sortBy}
            onChange={(sortBy) => update({ sortBy })}
            options={sortOptions}
          />
          <button
            className="pe-switch"
            role="switch"
            aria-checked={filters.availability === "available"}
            onClick={() =>
              update({
                availability:
                  filters.availability === "available" ? "all" : "available",
              })
            }
          >
            <i />
            Open passes only
          </button>
        </div>
        {reset && (
          <div className="catalog-results">
            <span role="status">
              {resultCount} {resultCount === 1 ? "event" : "events"} found
            </span>
            <button type="button" onClick={reset}>
              <PortalIcon name="reset" size={14} /> Clear filters
            </button>
          </div>
        )}
      </div>
    </>
  );
}
