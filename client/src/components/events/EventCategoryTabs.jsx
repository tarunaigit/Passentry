import React from "react";
import { categoryIcons } from "./FestivalHome";
import { PortalIcon } from "../ui/PortalIcon";

import { FestivalSelect, FestivalOption } from "../ui/FestivalSelect";

const tabs = [
  ["", "All Events"],
  ["Proshow", "Pro-Show Concerts"],
  ["Tech", "Tech & Hackathons"],
  ["Cultural", "Cultural Nights"],
  ["Workshops", "Workshops"],
  ["Gaming", "Gaming"],
  ["Sports", "Sports"],
];

function categoriesWithCounts(events, loading) {
  if (loading) return tabs;
  return tabs.map(([key, label]) => [
    key,
    label +
      " (" +
      (key ? events.filter((e) => e.category === key).length : events.length) +
      ")",
  ]);
}

export function EventCategorySelect({ events, loading, value, onChange }) {
  return (
    <div className="tool-select category-select">
      <i aria-hidden="true">
        <PortalIcon name={categoryIcons[value] || "category"} size={15} />
      </i>
      <FestivalSelect
        aria-label="Event category"
        value={value || "*"}
        onValueChange={(key) => onChange(key === "*" ? "" : key)}
      >
        {categoriesWithCounts(events, loading).map(([key, label]) => (
          <FestivalOption key={key} value={key || "*"}>
            {label}
          </FestivalOption>
        ))}
      </FestivalSelect>
    </div>
  );
}

export function EventCategoryTabs({
  events,
  loading,
  selected,
  onChange,
  children,
}) {
  return (
    <div className="category-tabs" role="group" aria-label="Quick categories">
      {categoriesWithCounts(events, loading).map(([key, label]) => (
        <button
          key={key}
          aria-pressed={key ? selected.includes(key) : !selected.length}
          onClick={() =>
            onChange(
              !key || (selected.length === 1 && selected[0] === key)
                ? []
                : [key],
            )
          }
        >
          <PortalIcon name={categoryIcons[key] || "category"} size={15} />{" "}
          {label}
        </button>
      ))}
      {children}
    </div>
  );
}
