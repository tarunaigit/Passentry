import React from "react";

// Additional glyphs for the hub, outside the bundled Material Symbols subset.
const shapes = {
  menu: <path d="M3 5h18M3 12h18M3 19h18" strokeWidth="1.8" />,
  support: (
    <path d="M3 14v-3a9 9 0 0 1 18 0v6a4 4 0 0 1-4 4h-5M3 11h3a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H5a2 2 0 0 1-2-2zm18 0h-3a1 1 0 0 0-1 1v5a1 1 0 0 0 1 1h2" />
  ),
  bell: (
    <path d="M18 9a6 6 0 0 0-12 0c0 6-3 6-3 8h18c0-2-3-2-3-8ZM10 20a2.3 2.3 0 0 0 4 0" />
  ),
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="7.5" />
      <path d="m16 16 5 5" />
    </>
  ),
  bookmark: <path d="M6 3h12v18l-6-4-6 4z" />,
  wallet: (
    <path d="M20 8H5a2 2 0 0 1-.5-4L17 2v6M3 6v13a2 2 0 0 0 2 2h15V8m1 5h-5a2 2 0 0 0 0 4h5z" />
  ),
  gamepad: (
    <path d="M8 6h8q4 0 5 6l1 5q0 4-4 1l-3-3H9l-3 3q-4 3-4-1l1-5q1-6 5-6Zm-3 5h4m-2-2v4m9-1h.1M18 10h.1" />
  ),
  sparkles: (
    <path d="M10 3q1 8 8 9-7 1-8 9-1-8-8-9 7-1 8-9Zm9-1v5m-2.5-2.5h5M19 17v4m-2-2h4" />
  ),
  download: <path d="M12 3v12m-5-5 5 5 5-5M3 15v5h18v-5" />,
  plus: <path d="M5 12h14M12 5v14" />,
  pause: <path d="M8 5v14M16 5v14" strokeWidth="4" />,
  play: <path d="m6 4 13 8-13 8Z" fill="currentColor" />,
  flame: (
    <path d="M13 2c1 6-5 6-3 12 2-1 4-3 5-6 9 8 2 14-3 14S2 18 5 11c1 1 1 2 2 2C6 7 11 6 13 2Z" />
  ),
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="3" />
      <path d="M7 3v4m10-4v4M3 10h18M8 14h1m3 0h1m3 0h.1M8 17h1m3 0h1" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M12 6v6l4 2" />
    </>
  ),
  pin: (
    <>
      <path d="M20 10q0 5-8 12-8-7-8-12a8 8 0 1 1 16 0Z" />
      <circle cx="12" cy="10" r="2.8" />
    </>
  ),
  cap: <path d="m2 9 10-5 10 5-10 5L2 9Zm4 2v6q6 5 12 0v-6m4-2v8" />,
  group: (
    <>
      <circle cx="9" cy="8" r="4" />
      <path d="M2 20v-1q0-5 7-5t7 5v1M16 4a4 4 0 0 1 0 8m2 3q4 1 4 5" />
    </>
  ),
  category: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1.4" />
      <rect x="14" y="3" width="7" height="7" rx="1.4" />
      <rect x="3" y="14" width="7" height="7" rx="1.4" />
      <rect x="14" y="14" width="7" height="7" rx="1.4" />
    </>
  ),
  music: (
    <>
      <path d="M9 17V6l12-3v12M9 10l12-3" />
      <ellipse cx="6" cy="18" rx="3" ry="2.5" />
      <ellipse cx="18" cy="15" rx="3" ry="2.5" />
    </>
  ),
  code: <path d="m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16" />,
  mic: (
    <>
      <rect x="9" y="2" width="6" height="13" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0m-7 7v4m-4 0h8" />
    </>
  ),
  pen: <path d="m3 16 13-13q1-1 2 0l3 3q1 1 0 2L8 21H3Zm10-10 5 5M3 16l5 5" />,
  rupee: <path d="M5 4h14M5 9h14M6 4h4a5 5 0 0 1 0 10H6l9 7" />,
  sort: <path d="M6 3v18m-4-4 4 4 4-4m8 4V3m-4 4 4-4 4 4" />,
  external: <path d="M6 18 18 6M6 6h12v12" />,
  arrow: <path d="M3 12h18m-7-7 7 7-7 7" />,
  id: (
    <>
      <rect x="2" y="4" width="20" height="16" rx="3" />
      <circle cx="8" cy="10" r="2" />
      <path d="M5 16q3-5 6 0m3-6h5m-5 4h4" />
    </>
  ),
  medal: (
    <>
      <circle cx="12" cy="15" r="6" />
      <path d="M9 9 5 2h5l4 7m1 0 4-7h-5l-2 4" />
    </>
  ),
  phone: (
    <>
      <rect x="6" y="2" width="12" height="20" rx="2" />
      <path d="M11 18h2" />
    </>
  ),
  list: (
    <path d="M10 6h11m-11 6h11m-11 6h11M3 5l1 1 2-2M3 11l1 1 2-2M3 17l1 1 2-2" />
  ),
  gift: (
    <>
      <rect x="2" y="8" width="20" height="4" rx="1" />
      <path d="M4 12v9h16v-9M12 8v13M12 8C9-2 1 5 6 8m6 0c3-10 11-3 6 0" />
    </>
  ),
  brain: (
    <path d="M12 5a3 3 0 0 0-6 0v1a4 4 0 0 0-2 6 4 4 0 0 0 2 7 3 3 0 0 0 6 0V5a3 3 0 0 1 6 0v1a4 4 0 0 1 2 6 4 4 0 0 1-2 7 3 3 0 0 1-6 0M6 6q3 0 3 3M18 6q-3 0-3 3M6 19q0-3 3-4m9 4q0-3-3-4M4 12h2m12 0h2" />
  ),
  send: <path d="m3 10 18-7-7 18-3-8-8-3Zm8 3L21 3" />,
  check: <path d="m4 12 5 5L20 6" />,
  ticket: (
    <path d="M2 5h20v5a2 2 0 0 0 0 4v5H2v-5a2 2 0 0 0 0-4V5Zm14 0v2m0 4v2m0 4v2" />
  ),
  account: (
    <>
      <circle cx="12" cy="12" r="9.5" />
      <circle cx="12" cy="9" r="3" />
      <path d="M5 18.5Q12 11 19 18.5" />
    </>
  ),
  bolt: <path d="M14 2 4 14h7l-1 8 10-13h-7z" fill="currentColor" />,
  star: (
    <path
      d="m12 2 3 6.4 7 1-5 5 1.2 7-6.2-3.3-6.2 3.3 1.2-7-5-5 7-1z"
      fill="currentColor"
    />
  ),
  filters: (
    <>
      <path d="M3 6h5m4 0h9M3 12h11m4 0h3M3 18h3m4 0h11" />
      <circle cx="10" cy="6" r="2" />
      <circle cx="16" cy="12" r="2" />
      <circle cx="8" cy="18" r="2" />
    </>
  ),
  reset: <path d="M3 11a9 9 0 1 1 2 7M3 4v7h7" />,
  more: <path d="m6 9 6 6 6-6" />,
  less: <path d="m6 15 6-6 6 6" />,
  down: <path d="M12 3v17m-7-7 7 7 7-7" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  cancel: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M5.64 5.64 18.36 18.36" />
    </>
  ),
  previous: <path d="m15 6-6 6 6 6" />,
  next: <path d="m9 6 6 6-6 6" />,
  shield: (
    <path d="M12 3 5 6v6c0 4.5 3 7.8 7 9 4-1.2 7-4.5 7-9V6l-7-3Zm-2.5 9 1.8 1.8L15 10" />
  ),
  logout: (
    <>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="m16 17 5-5-5-5M21 12H9" />
    </>
  ),
};

export function PortalIcon({ name, size = 18 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {shapes[name]}
    </svg>
  );
}
