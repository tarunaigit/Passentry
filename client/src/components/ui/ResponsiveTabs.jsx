import React, { useSyncExternalStore } from "react";
import { Link } from "react-router-dom";
import { FestivalSelect, FestivalOption } from "./FestivalSelect";

const smallScreen = window.matchMedia("(max-width: 1023px)");
function subscribe(listener) {
  smallScreen.addEventListener("change", listener);
  return () => smallScreen.removeEventListener("change", listener);
}

export function ResponsiveTabs({
  label,
  className,
  options,
  value,
  onChange,
  tabClass,
}) {
  const compact = useSyncExternalStore(subscribe, () => smallScreen.matches);
  if (compact) {
    return (
      <FestivalSelect
        className="compact-tabs"
        aria-label={label}
        value={value}
        onValueChange={onChange}
      >
        {options.map(([key, text]) => (
          <FestivalOption key={key} value={key}>
            {text}
          </FestivalOption>
        ))}
      </FestivalSelect>
    );
  }

  const Container = options[0]?.[2] ? "nav" : "div";
  return (
    <Container
      className={className}
      aria-label={label}
      role={tabClass ? "tablist" : Container === "nav" ? undefined : "group"}
    >
      {options.map(([key, text, to]) =>
        to ? (
          <Link
            key={key}
            to={to}
            aria-current={key === value ? "page" : undefined}
          >
            {text}
          </Link>
        ) : (
          <button
            key={key}
            type="button"
            className={tabClass}
            role={tabClass ? "tab" : undefined}
            aria-selected={tabClass ? key === value : undefined}
            aria-pressed={tabClass ? undefined : key === value}
            onClick={() => onChange(key)}
          >
            {text}
          </button>
        ),
      )}
    </Container>
  );
}
