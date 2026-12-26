import React from "react";

export function Skeleton({
  width,
  height,
  radius,
  variant,
  className = "",
  style,
}) {
  const classes = [
    "pe-skeleton",
    variant ? `pe-skeleton--${variant}` : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <span
      className={classes}
      aria-hidden="true"
      style={{
        width,
        height,
        borderRadius:
          radius ??
          (!variant && typeof height === "number" && height <= 22
            ? 4
            : undefined),
        ...style,
      }}
    />
  );
}

// Keep the original line box and alignment as counts and prices resolve.
export function MetricSkeleton({ digits = 2 }) {
  return (
    <Skeleton
      className="pe-sk-value"
      width={`${digits}ch`}
      height="0.75em"
      radius={4}
    />
  );
}

export function PageSpinner() {
  return (
    <div className="pe-page-spinner" role="status" aria-label="Loading page">
      <span className="pe-page-spinner-mark" aria-hidden="true">
        <img src="/icon.svg" width="28" height="28" alt="" />
      </span>
    </div>
  );
}

export function ButtonSpinner({ size = 14, className = "" }) {
  return (
    <span
      className={`pe-btn-spinner ${className}`.trim()}
      aria-hidden="true"
      style={{ width: size, height: size }}
    />
  );
}

// Keep progress local to the button, including actions repeated in table rows.
export function AsyncButton({ onClick, icon, children, disabled, ...props }) {
  const [pending, setPending] = React.useState(false);
  async function handleClick(event) {
    setPending(true);
    try {
      await onClick(event);
    } finally {
      setPending(false);
    }
  }
  return (
    <button
      {...props}
      disabled={disabled || pending}
      aria-busy={pending}
      onClick={handleClick}
    >
      {pending ? <ButtonSpinner /> : icon}
      {children}
    </button>
  );
}

export function SkeletonLines({
  count = 3,
  height = 16,
  label,
  className = "",
}) {
  return (
    <div className={`pe-sk-stack ${className}`} role="status" aria-busy="true">
      <span className="pe-skeleton-sr">{label}</span>
      {Array.from({ length: count }, (_, i) => (
        <Skeleton
          key={i}
          width={i === count - 1 ? "64%" : "100%"}
          height={height}
        />
      ))}
    </div>
  );
}

export function FormSkeleton({ fields = 3, label }) {
  return (
    <div
      className="pe-sk-stack"
      role="status"
      aria-busy="true"
      style={{ gap: 18 }}
    >
      <span className="pe-skeleton-sr">{label}</span>
      {Array.from({ length: fields }, (_, i) => (
        <div key={i} className="pe-sk-field">
          <Skeleton width="34%" height={14} />
          <Skeleton height={42} />
        </div>
      ))}
      <Skeleton height={42} />
    </div>
  );
}

export function DirectoryStatsSkeleton({ bookings = false }) {
  return (
    <section className="admin-dir-kpis" role="status" aria-busy="true">
      <span className="pe-skeleton-sr">Loading statistics…</span>
      {[0, 1, 2, 3].map((i) => (
        <article className="admin-dir-kpi pe-sk-stack" key={i}>
          <div className="admin-dir-kpi-top">
            <Skeleton width={i === 3 ? 124 : 96} height={12} />
          </div>
          <strong>
            <MetricSkeleton digits={bookings && i === 2 ? 5 : 3} />
          </strong>
          <small>
            <Skeleton width={126} height={11} />
          </small>
        </article>
      ))}
    </section>
  );
}

export function PerksSummarySkeleton() {
  return (
    <section className="offers-grid">
      {["Early Bird", "Group Squad"].map((kind) => (
        <div className="pe-sk-panel" key={kind}>
          <Skeleton width={52} height={52} radius={14} />
          <Skeleton width="66%" height={26} />
          <SkeletonLines label={`Loading ${kind} offers…`} />
          <Skeleton height={86} />
          <Skeleton width="80%" height={16} />
        </div>
      ))}
    </section>
  );
}

export function EventCardSkeletonGrid({ count = 6, label = "Loading events" }) {
  return (
    <div className="event-grid" role="status" aria-busy="true">
      <span className="pe-skeleton-sr">{label}…</span>
      {Array.from({ length: count }).map((_, i) => (
        <article key={i} className="pe-sk-event-card" aria-hidden="true">
          <Skeleton className="pe-sk-event-poster" />
          <div className="pe-sk-event-body">
            <div className="pe-sk-between">
              <Skeleton width="60%" height={18} />
              <Skeleton width="22%" height={12} />
            </div>
            <Skeleton width="46%" height={12} style={{ marginBlock: 4 }} />
            <Skeleton width="96%" height={12} />
            <Skeleton width="72%" height={12} />
          </div>
          <div className="pe-sk-event-footer">
            <Skeleton width={48} height={14} />
            <Skeleton width={106} height={35} radius={9} />
          </div>
        </article>
      ))}
    </div>
  );
}

export function EventDetailSkeleton() {
  return (
    <div className="pe-sk-detail" role="status" aria-busy="true">
      <span className="pe-skeleton-sr">Loading event details…</span>
      <section className="pe-sk-detail-hero" aria-hidden="true">
        <div className="pe-sk-detail-info">
          <div className="pe-sk-row">
            <Skeleton width={96} height={24} variant="pill" />
            <Skeleton width={76} height={24} variant="pill" />
          </div>
          <Skeleton width="85%" height={34} />
          <Skeleton width="64%" height={20} variant="sm" />
          <div className="pe-sk-row">
            <Skeleton width={110} height={28} variant="pill" />
            <Skeleton width={100} height={28} variant="pill" />
          </div>
        </div>
        <Skeleton className="pe-sk-detail-media" />
      </section>
      <section className="pe-sk-detail-grid" aria-hidden="true">
        <div className="pe-sk-panel">
          <Skeleton width="38%" height={22} />
          <Skeleton width="100%" height={14} variant="sm" />
          <Skeleton width="96%" height={14} variant="sm" />
          <Skeleton width="84%" height={14} variant="sm" />
          <Skeleton width="62%" height={14} variant="sm" />
        </div>
        <div className="pe-sk-panel">
          <Skeleton width="48%" height={22} />
          <Skeleton width="100%" height={40} radius={10} />
          <Skeleton width="100%" height={40} radius={10} />
          <Skeleton width="100%" height={44} radius={10} />
        </div>
      </section>
    </div>
  );
}

export function TicketPassSkeletonGrid({ count = 2, view }) {
  return (
    <div className="pe-sk-stack" style={{ gap: 20 }}>
      <div
        className="pe-sk-row"
        style={{ flexWrap: "wrap" }}
        aria-hidden="true"
      >
        <Skeleton width={118} height={36} variant="pill" />
        <Skeleton width={148} height={36} variant="pill" />
        <Skeleton width={112} height={36} variant="pill" />
        <Skeleton width={120} height={36} variant="pill" />
      </div>
      {view === "orders" ? (
        <OrderHistorySkeleton />
      ) : view === "groups" ? (
        <GroupInboxSkeleton />
      ) : (
        <section
          className="qr-pass-grid"
          role="status"
          aria-label="Loading passes"
          aria-busy="true"
        >
          {Array.from({ length: count }).map((_, i) => (
            <article key={i} className="pe-sk-pass-card">
              <div className="pe-sk-pass-body">
                <div className="pe-sk-stack">
                  <Skeleton width="38%" height={20} variant="pill" />
                  <Skeleton width="88%" height={26} />
                  <Skeleton width="70%" height={14} />
                  <Skeleton width="58%" height={14} />
                  <Skeleton width="72%" height={14} />
                  <Skeleton width="44%" height={20} />
                </div>
                <Skeleton className="pe-sk-pass-qr" />
              </div>
              <div className="pe-sk-between" style={{ marginTop: 4 }}>
                <Skeleton width="46%" height={36} radius={10} />
                <Skeleton width="46%" height={36} radius={10} />
              </div>
            </article>
          ))}
        </section>
      )}
    </div>
  );
}

export function OrderHistorySkeleton({ count = 3 }) {
  return (
    <section className="past-orders" role="status" aria-busy="true">
      <span className="pe-skeleton-sr">Loading orders…</span>
      <h2>Order History</h2>
      <div className="pe-sk-orders" aria-hidden="true">
        {Array.from({ length: count }).map((_, i) => (
          <div key={i} className="pe-sk-order-row">
            <div className="pe-sk-stack" style={{ flex: 1, minWidth: 0 }}>
              <Skeleton width="46%" height={18} />
              <Skeleton width="32%" height={14} variant="sm" />
              <Skeleton width="28%" height={12} variant="sm" />
            </div>
            <div className="pe-sk-row">
              <Skeleton width={76} height={24} variant="pill" />
              <Skeleton width={64} height={20} variant="sm" />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export function ScheduleSkeleton({ count = 4, label = "Loading schedule" }) {
  return (
    <div className="pe-sk-schedule" role="status" aria-busy="true">
      <span className="pe-skeleton-sr">{label}…</span>
      <div
        className="pe-sk-row"
        style={{ flexWrap: "wrap" }}
        aria-hidden="true"
      >
        <Skeleton width={104} height={36} variant="pill" />
        <Skeleton width={104} height={36} variant="pill" />
        <Skeleton width={104} height={36} variant="pill" />
      </div>
      <div className="pe-sk-agenda">
        <div className="pe-sk-panel">
          <Skeleton width={140} height={22} />
          {Array.from({ length: count }).map((_, i) => (
            <div key={i} className="pe-sk-schedule-row" aria-hidden="true">
              <div className="pe-sk-stack">
                <Skeleton width={68} height={18} />
                <Skeleton width={52} height={13} variant="sm" />
              </div>
              <div className="pe-sk-stack">
                <Skeleton width="24%" height={18} variant="pill" />
                <Skeleton width="66%" height={20} />
                <Skeleton width="48%" height={14} variant="sm" />
              </div>
              <Skeleton width={68} height={22} radius={10} />
            </div>
          ))}
        </div>
        <div className="pe-sk-panel">
          <Skeleton height={180} />
          <Skeleton width="80%" height={24} />
          <Skeleton width="56%" height={16} />
          <Skeleton width="68%" height={16} />
          <Skeleton height={44} />
        </div>
      </div>
    </div>
  );
}

export function OfferCardSkeletonGrid({ count = 3 }) {
  return (
    <div className="active-offer-grid" role="status" aria-busy="true">
      <span className="pe-skeleton-sr">Loading active offers…</span>
      {Array.from({ length: count }).map((_, i) => (
        <article key={i} className="pe-sk-active-offer" aria-hidden="true">
          <Skeleton className="pe-sk-offer-poster" />
          <div className="pe-sk-stack">
            <Skeleton width="82%" height={16} />
            <Skeleton width="54%" height={12} />
            <Skeleton width="68%" height={12} />
            <div className="pe-sk-between">
              <Skeleton width={46} height={14} />
              <Skeleton width={92} height={32} />
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}

export function OffersColumnsSkeleton() {
  return (
    <div className="offer-columns" role="status" aria-busy="true">
      <span className="pe-skeleton-sr">Checking available offers…</span>
      {[0, 1].map((col) => (
        <section
          key={col}
          aria-hidden="true"
          className="pe-sk-stack"
          style={{ gap: 12 }}
        >
          <Skeleton width="48%" height={24} />
          <div className="pe-sk-offer-card">
            <div className="pe-sk-between">
              <Skeleton width={88} height={22} variant="pill" />
              <Skeleton width={64} height={22} variant="pill" />
            </div>
            <Skeleton width="72%" height={18} />
            <Skeleton width="90%" height={14} variant="sm" />
          </div>
        </section>
      ))}
    </div>
  );
}

export function InvitationListSkeleton({ count = 2 }) {
  return (
    <div role="status" aria-busy="true">
      <span className="pe-skeleton-sr">Loading invitations…</span>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="pe-sk-invite" aria-hidden="true">
          <Skeleton width="70%" height={16} />
          <Skeleton width="92%" height={13} variant="sm" />
          <div className="pe-sk-row" style={{ marginTop: 4 }}>
            <Skeleton width={76} height={28} radius={8} />
            <Skeleton width={76} height={28} radius={8} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function AdminDashboardSkeleton() {
  return (
    <div role="status" aria-busy="true">
      <span className="pe-skeleton-sr">Loading dashboard analytics…</span>
      <div className="admin-kpi-grid" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="pe-sk-kpi-card">
            <div className="pe-sk-between">
              <Skeleton width={100} height={12} />
              <Skeleton width={14} height={14} />
            </div>
            <div className="admin-kpi-value">
              <MetricSkeleton digits={i === 1 ? 5 : 2} />
            </div>
            <Skeleton width={132} height={12} />
            <Skeleton height={6} variant="pill" />
            <Skeleton width={94} height={21} radius={6} />
          </div>
        ))}
      </div>
      <div className="pe-sk-dash-grid" aria-hidden="true">
        <div className="pe-sk-panel" style={{ minHeight: 240 }}>
          <div className="pe-sk-between">
            <Skeleton width="38%" height={20} />
            <Skeleton width={92} height={26} variant="pill" />
          </div>
          <Skeleton width="100%" height={168} radius={10} />
        </div>
        <div className="pe-sk-panel" style={{ minHeight: 240 }}>
          <Skeleton width="46%" height={20} />
          <div className="pe-sk-stack" style={{ gap: 14 }}>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="pe-sk-between">
                <Skeleton width="58%" height={15} variant="sm" />
                <Skeleton width="22%" height={15} variant="sm" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function AdminActivitySkeleton({ rows = 4 }) {
  return (
    <table className="admin-activity-table" role="status" aria-busy="true">
      <caption className="pe-skeleton-sr">Loading activity…</caption>
      <thead>
        <tr>
          <th>Student Name</th>
          <th>Event Name</th>
          <th>Offer Applied</th>
          <th>Amount</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody aria-hidden="true">
        <TableSkeletonRows
          rows={rows}
          columns={5}
          cellWidths={["68%", "74%", "54%", "48%", "60%"]}
        />
      </tbody>
    </table>
  );
}

export function AdminEventsSkeleton({ count = 3 }) {
  return (
    <div className="manage-list" role="status" aria-busy="true">
      <span className="pe-skeleton-sr">Loading events…</span>
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="manage-card pe-sk-manage-card"
          aria-hidden="true"
        >
          <Skeleton width="100%" height={98} radius={10} />
          <div className="pe-sk-stack">
            <div className="pe-sk-row">
              <Skeleton width={82} height={20} variant="pill" />
              <Skeleton width={68} height={20} variant="pill" />
            </div>
            <Skeleton width="56%" height={20} />
            <Skeleton width="40%" height={14} variant="sm" />
          </div>
          <div className="pe-sk-row manage-card-actions">
            <Skeleton width={76} height={34} radius={9} />
            <Skeleton width={76} height={34} radius={9} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function TableSkeletonRows({
  rows = 5,
  columns = 6,
  cellWidths = [],
  label = "Loading records…",
  rowClass = "",
}) {
  return (
    <>
      {Array.from({ length: rows }).map((_, rowIdx) => (
        <tr
          key={rowIdx}
          className={`pe-sk-table-row ${rowClass}`}
          aria-hidden={rowIdx > 0 ? "true" : undefined}
        >
          {Array.from({ length: columns }).map((__, colIdx) => (
            <td key={colIdx}>
              {rowIdx === 0 && colIdx === 0 && (
                <span className="pe-skeleton-sr" role="status">
                  {label}
                </span>
              )}
              <Skeleton
                width={
                  cellWidths[colIdx] ||
                  (colIdx === 0
                    ? "78%"
                    : colIdx === columns - 1
                      ? "64%"
                      : "60%")
                }
                height={16}
                variant={colIdx === columns - 2 ? "pill" : "sm"}
                aria-hidden="true"
              />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

export function EventEditorSkeleton() {
  return (
    <div role="status" aria-busy="true">
      <span className="pe-skeleton-sr">Loading event details…</span>
      <div
        className="pe-sk-between"
        style={{ marginBottom: 20 }}
        aria-hidden="true"
      >
        <div className="pe-sk-stack" style={{ flex: 1 }}>
          <Skeleton width={120} height={16} variant="sm" />
          <Skeleton width="38%" height={30} />
        </div>
        <div className="pe-sk-row">
          <Skeleton width={104} height={38} radius={10} />
          <Skeleton width={128} height={38} radius={10} />
        </div>
      </div>
      <div className="pe-sk-editor-grid" aria-hidden="true">
        <section className="pe-sk-panel" style={{ gap: 18 }}>
          <Skeleton width="34%" height={20} />
          <div className="pe-sk-field">
            <Skeleton width={108} height={13} variant="sm" />
            <Skeleton width="100%" height={40} radius={10} />
          </div>
          <div className="pe-sk-field">
            <Skeleton width={92} height={13} variant="sm" />
            <Skeleton width="100%" height={96} radius={10} />
          </div>
          <div className="pe-sk-field-pair">
            <div className="pe-sk-field">
              <Skeleton width={80} height={13} variant="sm" />
              <Skeleton width="100%" height={40} radius={10} />
            </div>
            <div className="pe-sk-field">
              <Skeleton width={80} height={13} variant="sm" />
              <Skeleton width="100%" height={40} radius={10} />
            </div>
          </div>
          <div className="pe-sk-field-pair">
            <div className="pe-sk-field">
              <Skeleton width={96} height={13} variant="sm" />
              <Skeleton width="100%" height={40} radius={10} />
            </div>
            <div className="pe-sk-field">
              <Skeleton width={88} height={13} variant="sm" />
              <Skeleton width="100%" height={40} radius={10} />
            </div>
          </div>
        </section>
        <section className="pe-sk-panel" style={{ gap: 16 }}>
          <Skeleton width="42%" height={20} />
          <Skeleton width="100%" height={180} radius={12} />
          <Skeleton width="100%" height={40} radius={10} />
          <Skeleton width="100%" height={40} radius={10} />
        </section>
      </div>
    </div>
  );
}

export function CancelledBookingsSkeleton({ count = 3 }) {
  return (
    <div
      className="pe-sk-stack"
      role="status"
      aria-busy="true"
      style={{ gap: 12 }}
    >
      <span className="pe-skeleton-sr">Loading bookings…</span>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="ee-rules pe-sk-stack" aria-hidden="true">
          <Skeleton width="58%" height={16} />
          <Skeleton width="76%" height={14} variant="sm" />
          <Skeleton width="44%" height={14} variant="sm" />
        </div>
      ))}
    </div>
  );
}

export function GateStatusSkeleton() {
  return (
    <div role="status" aria-busy="true">
      <span className="pe-skeleton-sr">Loading gate activity…</span>
      <div className="pe-sk-gate-kpis" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="pe-sk-kpi-card">
            <Skeleton width={122} height={13} />
            <strong>
              <MetricSkeleton digits={i === 3 ? 4 : 6} />
            </strong>
            <Skeleton width={144} height={12} />
            <Skeleton height={6} variant="pill" />
            <Skeleton width={118} height={12} />
          </div>
        ))}
      </div>
      <div className="pe-sk-gate-grid" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <div key={i} className="pe-sk-panel">
            <div className="pe-sk-between">
              <Skeleton width="52%" height={20} />
              <Skeleton width={76} height={22} variant="pill" />
            </div>
            <Skeleton width="100%" height={10} variant="pill" />
            <div className="pe-sk-between">
              <Skeleton width="34%" height={14} variant="sm" />
              <Skeleton width="26%" height={14} variant="sm" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PlannerSkeleton({ organizer = false }) {
  return (
    <main className="pe-sk-planner" aria-busy="true">
      <header
        className="pe-sk-between"
        style={{ flexWrap: "wrap" }}
        aria-hidden="true"
      >
        <div className="pe-sk-stack" style={{ flex: 1, minWidth: 220 }}>
          <Skeleton width="42%" height={32} />
          <Skeleton width="60%" height={16} variant="sm" />
        </div>
        <Skeleton width={148} height={40} radius={10} />
      </header>
      <section className="pe-sk-planner-prompt" aria-hidden="true">
        <Skeleton width="30%" height={18} />
        <Skeleton width="100%" height={52} radius={12} />
        <div className="pe-sk-planner-chips">
          <Skeleton width={132} height={34} variant="pill" />
          <Skeleton width={118} height={34} variant="pill" />
          <Skeleton width={144} height={34} variant="pill" />
          <Skeleton width={110} height={34} variant="pill" />
        </div>
        <div className="pe-sk-between" style={{ marginTop: 4 }}>
          <Skeleton width={160} height={14} variant="sm" />
          <Skeleton width={142} height={40} radius={10} />
        </div>
      </section>
      {organizer ? (
        <SkeletonLines count={3} height={76} label="Loading event strategy…" />
      ) : (
        <div className="pe-sk-agenda">
          <SkeletonLines
            className="pe-sk-panel"
            count={3}
            height={64}
            label="Loading planned events…"
          />
          <SkeletonLines
            className="pe-sk-panel"
            count={5}
            height={24}
            label="Loading cost estimates…"
          />
        </div>
      )}
    </main>
  );
}

export function GroupInboxSkeleton({ count = 2 }) {
  return (
    <section className="group-inbox" role="status" aria-busy="true">
      <span className="pe-skeleton-sr">Loading group bookings…</span>
      {Array.from({ length: count }).map((_, i) => (
        <article key={i} className="pe-sk-order-row" aria-hidden="true">
          <div className="pe-sk-stack" style={{ flex: 1, minWidth: 0 }}>
            <Skeleton width="52%" height={18} />
            <Skeleton width="68%" height={14} variant="sm" />
            <Skeleton width="36%" height={12} variant="sm" />
          </div>
          <div className="pe-sk-row">
            <Skeleton width={88} height={26} variant="pill" />
            <Skeleton width={96} height={34} radius={10} />
          </div>
        </article>
      ))}
    </section>
  );
}

export function OfferPricingSkeleton() {
  return (
    <div className="pe-sk-pricing" role="status" aria-busy="true">
      <span className="pe-skeleton-sr">Checking offers…</span>
      <div className="pe-sk-between" aria-hidden="true">
        <Skeleton width="44%" height={14} variant="sm" />
        <Skeleton width="22%" height={14} variant="sm" />
      </div>
      <div className="pe-sk-between" aria-hidden="true">
        <Skeleton width="32%" height={16} />
        <Skeleton width="26%" height={18} />
      </div>
    </div>
  );
}
