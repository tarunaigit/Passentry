---
name: "Passentry — Modern Editorial Utility"
description: "High-trust, energetic editorial utility design system for Passentry (NITK Elysium '26 fest ticketing, live admin analytics, and gate QR check-in) in both light and dark modes."
---

## Overview

Passentry is a mobile-first, responsive college fest ticketing and event platform built for **NITK · Elysium '26**. Its visual language—**Modern Editorial Utility**—combines the crisp typographic hierarchy of an editorial publication with the clarity, speed, and reliability of a transactional utility tool.

The interface is clean, high-trust, energetic, and student-friendly: generous whitespace, structured 1px hairline borders, and tonal surface layering replace heavy drop shadows and decorative clutter. Every screen centers on **one primary action**, uses sentence case for all labels and buttons, displays prices in INR (`₹499` or `Free`), and formats all timestamps in IST (`Sat, 14 Mar · 6:30 PM IST`).

## Colors

The palette anchors on **Cobalt Blue** (`#0037B0` brand, `#1D4ED8` interactive CTA) for trust and primary actions, paired with **Editorial Coral** (`#A73A00` accessible text/surface, `#FD651E` live indicators and seat-scarcity highlights). Surfaces use a cool-tinted off-white (`#FAF8FF`) and crisp white cards (`#FFFFFF`) in light mode, and deep slate neutrals (`#12131B`, `#1A1B23`) in dark mode—never pure `#000000`. Semantic colors (`#15803D` success, `#B45309` warning, `#BA1A1A` error) are reserved strictly for ticket, payment, and gate check-in states.

- **Brand & Interactive:** `brand-cobalt` (`#0037B0`), `action-blue` (`#1D4ED8`), `coral-live` (`#FD651E`), `coral-deep` (`#A73A00`).
- **Light Mode Surfaces:** `background` (`#FAF8FF`), `surface-container-lowest` (`#FFFFFF`), `outline-variant` (`#C4C5D7`), `on-surface` (`#1A1B23`).
- **Dark Mode Surfaces:** `background` (`#12131B`), `surface-container-low` (`#1A1B23`), `surface-container` (`#1E1F27`), `outline-variant` (`#444655`), `on-surface` (`#E3E1ED`).
- **Semantic Gate & Ticket States:** `success` (`#15803D`), `warning` (`#B45309`), `error` (`#BA1A1A`) in light mode, with high-contrast equivalents in dark mode.

```yaml
colors:
  brand-cobalt: "#0037B0"
  action-blue: "#1D4ED8"
  coral-deep: "#A73A00"
  coral-live: "#FD651E"
  light:
    primary: "#1D4ED8"
    on-primary: "#FFFFFF"
    primary-container: "#DCE1FF"
    on-primary-container: "#001551"
    secondary: "#A73A00"
    on-secondary: "#FFFFFF"
    secondary-container: "#FFDBCE"
    on-secondary-container: "#370E00"
    background: "#FAF8FF"
    on-background: "#1A1B23"
    surface: "#FAF8FF"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F4F2FE"
    surface-container: "#EEEDF8"
    surface-container-high: "#E8E7F2"
    on-surface: "#1A1B23"
    on-surface-variant: "#444655"
    outline: "#747686"
    outline-variant: "#C4C5D7"
    success: "#15803D"
    on-success: "#FFFFFF"
    success-container: "#DCFCE7"
    on-success-container: "#052E16"
    warning: "#B45309"
    on-warning: "#FFFFFF"
    warning-container: "#FEF3C7"
    on-warning-container: "#451A03"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD5"
    on-error-container: "#930009"
  dark:
    primary: "#B7C4FF"
    on-primary: "#002681"
    primary-container: "#0037B0"
    on-primary-container: "#DCE1FF"
    secondary: "#FFB599"
    on-secondary: "#5A1C00"
    secondary-container: "#A73A00"
    on-secondary-container: "#FFDBCE"
    background: "#12131B"
    on-background: "#E3E1ED"
    surface: "#12131B"
    surface-container-lowest: "#0D0E15"
    surface-container-low: "#1A1B23"
    surface-container: "#1E1F27"
    surface-container-high: "#292932"
    on-surface: "#E3E1ED"
    on-surface-variant: "#C4C5D7"
    outline: "#8E90A0"
    outline-variant: "#444655"
    success: "#79DB8D"
    on-success: "#003916"
    success-container: "#005323"
    on-success-container: "#95F8A7"
    warning: "#FFB68E"
    on-warning: "#532200"
    warning-container: "#763300"
    on-warning-container: "#FFDBCA"
    error: "#FFB4AB"
    on-error: "#690004"
    error-container: "#930009"
    on-error-container: "#FFDAD5"
```

## Typography

Use the bundled Space Mono regular and bold faces for all text, with `monospace` as the fallback. Apply `tabular-nums` to prices, seat counts and timestamps.

Every level above `32px` defines a `-mobile` counterpart (`<= 32px`) for mobile viewports.

```yaml
typography:
  display-lg:
    fontFamily: "Space Mono"
    fontSize: 40px
    fontWeight: 700
    lineHeight: 46px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Space Mono"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 34px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Space Mono"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 34px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Space Mono"
    fontSize: 22px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.15px
  headline-sm:
    fontFamily: "Space Mono"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Space Mono"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Space Mono"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Space Mono"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 16px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Space Mono"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  label-md:
    fontFamily: "Space Mono"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.1px
  label-sm:
    fontFamily: "Space Mono"
    fontSize: 11px
    fontWeight: 500
    lineHeight: 14px
    letterSpacing: 0.2px
  mono-lg:
    fontFamily: "Space Mono"
    fontSize: 18px
    fontWeight: 700
    lineHeight: 24px
    letterSpacing: 0px
  mono-md:
    fontFamily: "Space Mono"
    fontSize: 14px
    fontWeight: 700
    lineHeight: 20px
    letterSpacing: 0px
  mono-sm:
    fontFamily: "Space Mono"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 16px
    letterSpacing: 0px
```

## Layout & Spacing

Mobile-first responsive grid with a strict **8px spacing scale** (4px half-step for micro-adjustments).

- **Desktop (`>= 1024px`):** Max content width `1280px`, `24px` horizontal page margins, 12-column fluid grid, solid sticky top navbar (no backdrop blur).
- **Mobile (`< 1024px`):** Single-column or 2-column compact grid, `16px` horizontal page margins, solid sticky top header + fixed bottom tab bar (`z-30`, with `pb-24` content clearance).

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 48px
  page-margin: 24px
  page-margin-mobile: 16px
```

## Elevation & Depth

Depth comes strictly from **tonal surface layering** and **1px hairline borders** (`outline-variant`: `#C4C5D7` in light mode, `#444655` in dark mode)—never heavy drop shadows. Sticky navbars and bottom tab bars use **solid surface fills** (`bg-light-surface-container-lowest` / `bg-dark-surface-container-low`) with a 1px bottom/top hairline border and **zero backdrop blur**.

## Shapes

Crisp, structured geometry across all interactive and containment surfaces:

- **Cards & Modals:** `12px` (`rounded-md`)
- **Buttons, Inputs & Small Controls:** `8px` (`rounded`)
- **Status Chips, Category Pills & Live Badges:** `9999px` (`rounded-full`)

```yaml
rounded:
  sm: 4px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  full: 9999px
```

## Motion & Micro-interaction

Fast, utilitarian transitions that confirm user intent without theatrical delay. Animate `transform`, `opacity`, and `color` only. Respect `prefers-reduced-motion`.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone:** Direct, energetic, trustworthy, student-friendly. Avoid buzzwords ("Reimagine", "Elevate", "Seamlessly").
- **Capitalisation:** **Sentence case** on all headings, labels, navigation items, chips, and buttons (e.g., `Register for ₹499`, `My tickets`, `Scan QR ticket`).
- **Pricing & Time:** Always display INR with symbol (`₹499`) or `Free` when `0`. Always format dates and times in IST: `Sat, 14 Mar · 6:30 PM IST`.
- **States:** Every screen includes explicit UI states for **loading skeleton**, **empty state**, **error state with Retry button**, and **success confirmation**, plus visible keyboard focus rings, labelled inputs, and descriptive `alt` text on all event posters.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Chip** → `@components/chip.html` — `chip-action`, `chip-input`, `chip-with-icon`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
