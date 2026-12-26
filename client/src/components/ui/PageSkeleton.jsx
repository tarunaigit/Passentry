import React from "react";
import { matchPath, useLocation } from "react-router-dom";
import { AuthBackdrop } from "../auth/AuthBackdrop";
import { Layout } from "../layout/Layout";
import { PageSpinner } from "./Skeleton";

export function PageSuspenseFallback({ cover = false, pendingRole }) {
  const { pathname } = useLocation();
  const page = pathname.toLowerCase().replace(/\/+$/, "") || "/";
  if (!cover && (page === "/login" || page === "/signup")) {
    return (
      <AuthBackdrop titleId="auth-pending">
        <span id="auth-pending" className="pe-skeleton-sr">
          Authentication
        </span>
        <PageSpinner />
      </AuthBackdrop>
    );
  }
  const detail = !cover && Boolean(matchPath("/events/:id", page));
  return (
    <Layout
      pending
      pendingRole={pendingRole}
      cover={cover || page === "/offline"}
      contextualBack={
        detail ? { to: "/#event-directory", label: "Events" } : null
      }
      hideMobileBottomNav={detail}
    >
      <PageSpinner />
    </Layout>
  );
}
