import React from "react";
import { useChoiceMenu } from "../../hooks/useChoiceMenu";
import { PortalIcon } from "../ui/PortalIcon";
import { FestivalSelect, FestivalOption } from "../ui/FestivalSelect";
import { categoryIcon, categoryName } from "./PlanEventPicker";

const counts = Array.from({ length: 10 }, (_, i) => i + 1);
const budgets = [
  0, 100, 200, 250, 300, 500, 750, 1000, 1250, 1500, 2000, 2500, 3000, 4000,
  5000, 7500, 10000,
];
const format = (n) => n.toLocaleString("en-IN");
const join = (values) => new Intl.ListFormat("en-IN").format(values);

function MultiChoice({ label, options, values, onChange }) {
  const { open, rootProps, triggerProps, panel } = useChoiceMenu();
  return (
    <span className="sentence-multi" {...rootProps}>
      <button
        type="button"
        className="sentence-slot"
        aria-label={label}
        {...triggerProps}
      >
        {values.length
          ? join(values.map((v) => options[v]))
          : "[" + label + "]"}
        <span className="festival-select-arrow">
          <PortalIcon name="more" size={16} />
        </span>
      </button>
      {open && (
        <span
          ref={panel}
          className="sentence-options"
          role="group"
          aria-label={label}
        >
          {Object.entries(options).map(([id, name]) => (
            <label key={id}>
              <input
                type="checkbox"
                checked={values.includes(id)}
                onChange={(e) =>
                  onChange(
                    !e.target.checked
                      ? values.filter((v) => v !== id)
                      : id === "all"
                        ? ["all"]
                        : [...values.filter((v) => v !== "all"), id],
                  )
                }
              />
              {name}
            </label>
          ))}
        </span>
      )}
    </span>
  );
}

export function sentenceData(fields, days) {
  const { limit, size, amount, gap, categories = [], dates = [] } = fields;
  const labels = Object.fromEntries(
    days.map((day, i) => [day.key, "Day " + (i + 1)]),
  );
  const complete =
    limit &&
    size &&
    amount != null &&
    gap != null &&
    categories.length &&
    dates.length &&
    dates.every((d) => d === "all" || labels[d]);
  const interests = categories.includes("all") ? [] : categories;
  const when = dates.includes("all") ? [] : dates;
  const question = complete
    ? "Plan " +
      limit +
      (limit === 1 ? " event" : " events") +
      " for " +
      size +
      (size === 1 ? " person" : " people") +
      " interested in " +
      (interests.length
        ? join(interests.map(categoryName))
        : "all categories") +
      " on " +
      (when.length ? join(when.map((d) => labels[d])) : "all festival days") +
      " with a budget of ₹" +
      format(amount) +
      " and a minimum break of " +
      gap +
      " minutes between events."
    : "";
  return {
    question,
    choices: {
      fields,
      limit,
      size,
      budget: String(amount),
      totalBudget: true,
      gap,
      categories: interests,
      strictCategory: true,
      days: when,
      interests: "",
    },
  };
}

export function PlanSentence({ fields, setFields, days }) {
  const change = (key, value) => setFields((old) => ({ ...old, [key]: value }));
  const slot = (key, label, options, display = String) => (
    <FestivalSelect
      className="sentence-slot"
      contentClassName="sentence-select-menu"
      aria-label={label}
      placeholder={"[" + label + "]"}
      value={String(fields[key] ?? "")}
      onValueChange={(value) => change(key, Number(value))}
    >
      {options.map((n) => (
        <FestivalOption key={n} value={String(n)}>
          {display(n)}
        </FestivalOption>
      ))}
    </FestivalSelect>
  );
  const categories = Object.keys(categoryIcon);
  const dates = (fields.dates || []).filter(
    (key) => key === "all" || days.some((d) => d.key === key),
  );
  return (
    <div className="plan-sentence">
      Plan{" "}
      {slot(
        "limit",
        "number of events",
        counts,
        (n) => n + (n === 1 ? " event" : " events"),
      )}{" "}
      for{" "}
      {slot(
        "size",
        "number of people",
        counts,
        (n) => n + (n === 1 ? " person" : " people"),
      )}{" "}
      interested in{" "}
      <MultiChoice
        label="categories"
        values={fields.categories || []}
        onChange={(v) => change("categories", v)}
        options={{
          all: "all categories",
          ...Object.fromEntries(categories.map((c) => [c, categoryName(c)])),
        }}
      />{" "}
      on{" "}
      <MultiChoice
        label="festival days"
        values={dates}
        onChange={(v) => change("dates", v)}
        options={{
          all: "all festival days",
          ...Object.fromEntries(
            days.map((d, i) => [d.key, "Day " + (i + 1) + " · " + d.short]),
          ),
        }}
      />{" "}
      with a budget of{" "}
      <span style={{ whiteSpace: "nowrap" }}>
        ₹{slot("amount", "amount", budgets, format)}
      </span>{" "}
      and a minimum break of{" "}
      {slot(
        "gap",
        "minutes",
        [0, 5, 10, 15, 20, 30, 45, 60, 90, 120],
        (n) => n + " minutes",
      )}{" "}
      between events.
    </div>
  );
}
