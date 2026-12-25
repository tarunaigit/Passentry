import React from "react";
import { Link } from "react-router-dom";
import { Layout } from "../../components/layout/Layout";

export function NotFoundPage() {
  return (
    <Layout cover>
      <main className="cover-ticket" aria-labelledby="missing-page">
        <div className="ticket-band">
          <span className="burst" aria-hidden="true" /> Elysium ’26
          <span>Error 404</span>
        </div>
        <div className="auth-fields flex flex-col gap-4">
          <h1 id="missing-page">Page not found</h1>
          <p>
            This link may have moved or expired. Find your event in the lineup
            or open a saved pass.
          </p>
          <div className="w-full flex flex-col sm:flex-row gap-3 pt-1">
            <Link
              to={"/"}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary text-label-lg"
            >
              <span
                className="material-symbols-outlined text-body-lg"
                aria-hidden="true"
              >
                explore
              </span>
              <span>Browse events</span>
            </Link>
            <Link
              to={"/tickets"}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface text-label-lg"
            >
              <span>My tickets</span>
            </Link>
          </div>
        </div>
      </main>
    </Layout>
  );
}
