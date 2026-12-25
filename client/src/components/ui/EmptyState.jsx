import React from "react";
import { PortalIcon } from "./PortalIcon";

const ICONS = {
  users: (
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
    </>
  ),
  qr: (
    <>
      <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" />
      <rect x="7" y="7" width="4" height="4" rx="1" />
      <rect x="13" y="7" width="4" height="4" rx="1" />
      <rect x="7" y="13" width="4" height="4" rx="1" />
      <rect x="13" y="13" width="4" height="4" rx="1" />
    </>
  ),
  ticket: (
    <>
      <path d="M3 9a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4V9z" />
      <line x1="9" y1="12" x2="15" y2="12" />
    </>
  ),
};

export function EmptyState({
  heading,
  count,
  title,
  message,
  icon = "ticket",
  onAction,
  actionLabel = "Refresh",
  children,
}) {
  const isScan = /scan/i.test(`${heading || ""} ${title || ""}`);
  const isUser = /user|student|gatekeeper/i.test(
    `${heading || ""} ${title || ""}`,
  );
  const glyph = ICONS[isScan ? "qr" : isUser ? "users" : icon] || ICONS.ticket;
  const body = (
    <div className="scan-empty">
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
          {glyph}
        </svg>
      </div>
      <div role="status">
        <h3>{title}</h3>
        {message && <p>{message}</p>}
      </div>
      {onAction && (
        <button
          type="button"
          className="secondary-action text-label-md"
          style={{
            height: 36,
            padding: "0 16px",
            fontSize: 12.5,
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
          }}
          onClick={onAction}
        >
          <PortalIcon name="reset" size={14} /> {actionLabel}
        </button>
      )}
      {children}
    </div>
  );
  if (!heading) return body;
  return (
    <section className="empty-panel fest-window col-span-full overflow-hidden">
      <div className="event-card-bar">
        <h2>{heading}</h2>
        <span className="card-inventory">0 {count}</span>
      </div>
      {body}
    </section>
  );
}
