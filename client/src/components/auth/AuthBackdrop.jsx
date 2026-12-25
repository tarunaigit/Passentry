import React from "react";
import { Layout } from "../layout/Layout";

export function AuthBackdrop({ children, titleId }) {
  return (
    <Layout cover className="auth-entry">
      <div className="auth-split-shell">
        <aside className="auth-split-brand" aria-hidden="true">
          <div className="auth-split-brand-top">
            <img src="/icon.svg" alt="" width="28" height="28" />
            <span>Passentry · Elysium ’26</span>
          </div>
          <div className="auth-split-brand-copy">
            <h2>Your Campus Fest Season. Sorted.</h2>
            <p>
              Book live concerts, hackathons, workshops, and cultural nights
              with instant QR entry at the gate.
            </p>
          </div>
          <ul className="auth-split-perks">
            <li>
              <span className="auth-perk-dot" />
              <div>
                <strong>Instant QR Passes</strong>
                <small>Verified digital tickets ready in seconds.</small>
              </div>
            </li>
            <li>
              <span className="auth-perk-dot" />
              <div>
                <strong>Early Bird &amp; Squad Savings</strong>
                <small>
                  Automatic discounts for early birds and 3 or more friends.
                </small>
              </div>
            </li>
            <li>
              <span className="auth-perk-dot" />
              <div>
                <strong>Offline-Ready Wallet</strong>
                <small>Access your passes even when campus Wi-Fi drops.</small>
              </div>
            </li>
          </ul>
        </aside>

        <main
          aria-labelledby={titleId}
          className="auth-modal-enter auth-split-form"
        >
          <div className="auth-fields">{children}</div>
        </main>
      </div>
    </Layout>
  );
}
