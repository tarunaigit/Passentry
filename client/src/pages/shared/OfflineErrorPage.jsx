import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { Layout } from "../../components/layout/Layout";

export function OfflineErrorPage() {
  const navigate = useNavigate();
  return (
    <Layout cover>
      <main className="cover-ticket" role="alert">
        <div className="ticket-band">
          <span className="burst" aria-hidden="true" /> Elysium ’26
          <span>Offline</span>
        </div>
        <div className="auth-fields flex flex-col gap-4">
          <h1>You’re offline</h1>
          <p>
            Check your connection and try again. You can still open tickets
            saved on this device.
          </p>
          <div className="w-full flex flex-col gap-3 pt-1">
            <button
              type="button"
              onClick={() =>
                navigator.onLine ? navigate("/") : window.location.reload()
              }
              className="fest-btn-primary w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-label-lg"
            >
              <span
                className="material-symbols-outlined text-body-lg"
                aria-hidden="true"
              >
                refresh
              </span>
              <span>Retry</span>
            </button>
            <Link
              to={"/tickets"}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded border border-[var(--rule)] bg-[var(--sheet)] text-label-md text-[var(--ink)]"
            >
              <span
                className="material-symbols-outlined text-body-md"
                aria-hidden="true"
              >
                qr_code_2
              </span>
              <span>Open saved QR tickets</span>
            </Link>
          </div>
        </div>
      </main>
    </Layout>
  );
}
