import React from "react";
import { matchPath, useLocation } from "react-router-dom";
import { AuthBackdrop } from "../auth/AuthBackdrop";
import { Layout } from "../layout/Layout";
import {
  AdminDashboardSkeleton,
  AdminEventsSkeleton,
  DirectoryStatsSkeleton,
  EventCardSkeletonGrid,
  EventDetailSkeleton,
  EventEditorSkeleton,
  FormSkeleton,
  GateStatusSkeleton,
  OfferCardSkeletonGrid,
  PerksSummarySkeleton,
  PlannerSkeleton,
  ScheduleSkeleton,
  Skeleton,
  SkeletonLines,
  TableSkeletonRows,
  TicketPassSkeletonGrid,
} from "./Skeleton";

function Heading() {
  return (
    <div className="pe-sk-stack">
      <Skeleton width="min(78%, 380px)" height={38} />
      <Skeleton width="min(96%, 520px)" height={16} />
    </div>
  );
}

function Table({ columns }) {
  return (
    <>
      <Skeleton height={42} />
      <div className="pe-sk-panel">
        <table className="w-full table-fixed">
          <tbody>
            <TableSkeletonRows columns={columns} />
          </tbody>
        </table>
      </div>
    </>
  );
}

function RouteContent({ page, tab }) {
  switch (page) {
    case "/":
      return (
        <>
          <div className="pe-sk-split">
            <div className="pe-sk-panel">
              <Skeleton width="38%" height={26} variant="pill" />
              <Skeleton height={108} />
              <SkeletonLines label="Loading festival highlights…" />
              <Skeleton width="68%" height={44} />
            </div>
            <Skeleton height={330} radius={18} />
          </div>
          <EventCardSkeletonGrid />
        </>
      );
    case "/explore":
      return (
        <>
          <Skeleton height={48} />
          <Skeleton height={36} />
          <EventCardSkeletonGrid />
        </>
      );
    case "/events/:id":
      return <EventDetailSkeleton />;
    case "/schedule":
      return <ScheduleSkeleton count={5} />;
    case "/tickets":
      return <TicketPassSkeletonGrid view={tab} />;
    case "/perks":
      return (
        <>
          <PerksSummarySkeleton />
          <OfferCardSkeletonGrid />
        </>
      );
    case "/contact":
      return (
        <div className="pe-sk-split">
          <SkeletonLines
            className="pe-sk-panel"
            count={5}
            label="Loading contact information…"
          />
          <SkeletonLines
            className="pe-sk-panel"
            count={6}
            label="Loading support desk…"
          />
        </div>
      );
    case "/help":
    case "/legal":
      return (
        <div className="pe-sk-split">
          <SkeletonLines
            className="pe-sk-panel"
            height={46}
            count={6}
            label={page === "/help" ? "Loading FAQs…" : "Loading contents…"}
          />
          <SkeletonLines
            className="pe-sk-panel"
            count={page === "/help" ? 6 : 16}
            label="Loading information…"
          />
        </div>
      );
    case "/admin":
      return <AdminDashboardSkeleton />;
    case "/admin/events":
      return (
        <>
          <Skeleton height={46} />
          <AdminEventsSkeleton />
        </>
      );
    case "/admin/events/new":
    case "/admin/events/:id/edit":
      return <EventEditorSkeleton />;
    case "/admin/bookings":
    case "/admin/users":
      return (
        <>
          <DirectoryStatsSkeleton bookings={page === "/admin/bookings"} />
          <Table columns={page === "/admin/users" ? 6 : 9} />
        </>
      );
    case "/admin/offers":
      return (
        <>
          <div className="pe-sk-split">
            {["Early Bird", "Group Squad"].map((kind) => (
              <div className="pe-sk-panel" key={kind}>
                <Skeleton width="52%" height={24} />
                <FormSkeleton label={`Loading ${kind} form…`} />
              </div>
            ))}
          </div>
          <Table columns={7} />
        </>
      );
    case "/scanner":
      return (
        <div className="pe-sk-split">
          <div className="pe-sk-panel">
            <Skeleton height={38} />
            <Skeleton height={310} />
            <Skeleton height={42} />
          </div>
          <div className="pe-sk-stack">
            <Skeleton height={216} />
            <SkeletonLines
              className="pe-sk-panel"
              height={52}
              label="Loading recent scans…"
            />
          </div>
        </div>
      );
    case "/scanner/history":
      return <Table columns={6} />;
    case "/scanner/status":
      return <GateStatusSkeleton />;
  }
}

// Used while resolving the session and while downloading a route's JS and CSS.
export function PageSuspenseFallback({ cover = false, pendingRole }) {
  const { pathname, search } = useLocation();
  const page = cover
    ? "/offline"
    : matchPath("/events/:id", pathname)
      ? "/events/:id"
      : matchPath("/admin/events/:id/edit", pathname)
        ? "/admin/events/:id/edit"
        : pathname.toLowerCase().replace(/\/+$/, "") || "/";

  if (page === "/login" || page === "/signup") {
    return (
      <AuthBackdrop titleId="auth-pending">
        <div className="w-full max-w-[420px] mx-auto flex flex-col gap-5">
          <span id="auth-pending" className="pe-skeleton-sr">
            Authentication
          </span>
          <Heading />
          <Skeleton height={42} />
          <FormSkeleton
            fields={page === "/login" ? 2 : 6}
            label="Loading form…"
          />
        </div>
      </AuthBackdrop>
    );
  }
  const detail = page === "/events/:id";
  const editor =
    page === "/admin/events/new" || page === "/admin/events/:id/edit";

  return (
    <Layout
      pending
      pendingRole={pendingRole}
      cover={page === "/offline"}
      contextualBack={
        detail ? { to: "/#event-directory", label: "Events" } : null
      }
      hideMobileBottomNav={detail}
    >
      {page === "/offline" ? (
        <main className="cover-ticket">
          <Skeleton height={46} radius={0} />
          <div className="auth-fields pe-sk-stack">
            <Heading />
            <SkeletonLines label="Loading page…" />
            <Skeleton height={44} />
          </div>
        </main>
      ) : page === "/planner" ? (
        <PlannerSkeleton
          organizer={new URLSearchParams(search).get("mode") === "organizer"}
        />
      ) : (
        <main className="pe-sk-route" aria-busy="true">
          {!detail && !editor && page !== "/" && <Heading />}
          <RouteContent
            page={page}
            tab={new URLSearchParams(search).get("tab")}
          />
        </main>
      )}
    </Layout>
  );
}
