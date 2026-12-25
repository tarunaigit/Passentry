import React, { useState } from "react";
import { Layout } from "../../components/layout/Layout";

const TOC_ITEMS = [
  { id: "privacy-note", label: "Privacy note" },
  { id: "data-we-collect", label: "Data we collect" },
  { id: "how-we-use-it", label: "How we use it" },
  { id: "payments", label: "Payments" },
  { id: "your-rights", label: "Your rights" },
  { id: "terms-of-use", label: "Terms of use" },
  { id: "refunds-and-cancellations", label: "Refunds and cancellations" },
  { id: "contact", label: "Contact" },
];

export function PrivacyTermsPage() {
  const [activeId, setActiveId] = useState("privacy-note");

  return (
    <Layout
      className="legal-page"
      heading={{
        title: "Privacy and terms",
        illustration: "legal",
        subtitle:
          "Ticket rules, payments and student data · Updated 1 Mar 2026",
      }}
    >
      <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 lg:px-6 py-6 lg:py-8 pb-24 lg:pb-12 grid grid-cols-12 gap-6 content-start">
        {/* Mobile TOC Chips (hidden whenever desktop Contents navigation box is shown) */}
        <div className="lg:hidden col-span-12">
          <div className="directory-tools">
            <div
              className="flex items-center gap-2"
              role="group"
              aria-label="On this page"
            >
              {TOC_ITEMS.map((item) => (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  onClick={() => setActiveId(item.id)}
                  className={
                    activeId === item.id
                      ? "shrink-0 px-3.5 py-1.5 rounded bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary text-label-md"
                      : "shrink-0 px-3.5 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface text-label-md"
                  }
                >
                  {item.label}
                </a>
              ))}
            </div>
          </div>
        </div>

        {/* Sticky Left Sidebar (Desktop 3 Cols) */}
        <aside className="hidden lg:block col-span-3 sticky top-24 self-start">
          <nav
            aria-label="On this page"
            className="fest-window overflow-hidden"
          >
            <div className="event-card-bar">
              <h2>Contents</h2>
              <span className="card-inventory">{TOC_ITEMS.length}</span>
            </div>
            <ul>
              {TOC_ITEMS.map((item) => {
                const active = activeId === item.id;
                return (
                  <li key={item.id} className="fest-ledger-item">
                    <a
                      href={`#${item.id}`}
                      aria-current={active ? "location" : undefined}
                      onClick={() => setActiveId(item.id)}
                      className={
                        active
                          ? "fest-toc-active px-4 py-2.5 flex items-center justify-between gap-2 text-[13px] leading-[18px] font-bold"
                          : "fest-ledger-row px-4 py-2.5 flex items-center justify-between gap-2 text-[13px] leading-[18px] font-semibold text-light-on-surface dark:text-dark-on-surface"
                      }
                    >
                      <span>{item.label}</span>
                      <span
                        aria-hidden="true"
                        className="font-mono text-[12px]"
                      >
                        {active ? "→" : "·"}
                      </span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </nav>
        </aside>

        {/* Content Column (7 Columns on Desktop) */}
        <div className="col-span-12 lg:col-span-7 lg:col-start-5 flex flex-col gap-6 max-w-[70ch]">
          <section
            id="privacy-note"
            className="scroll-mt-24 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-6 flex flex-col gap-3"
          >
            <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
              Privacy note
            </h2>
            <p className="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Passentry collects only the minimum details required to issue
              verifiable event passes and manage gate check-ins. We do not sell,
              rent, or share student profiles with third-party advertisers.
            </p>
          </section>

          <section
            id="data-we-collect"
            className="scroll-mt-24 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-6 flex flex-col gap-3"
          >
            <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
              Data we collect
            </h2>
            <p className="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              When you register on Passentry, we only collect four fields:
            </p>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-body-md text-light-on-surface dark:text-dark-on-surface">
              <li className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-3.5 py-2.5 flex items-center gap-2">
                <span
                  className="material-symbols-outlined text-body-lg text-light-primary dark:text-dark-primary"
                  aria-hidden="true"
                >
                  check
                </span>
                <span>Full name</span>
              </li>
              <li className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-3.5 py-2.5 flex items-center gap-2">
                <span
                  className="material-symbols-outlined text-body-lg text-light-primary dark:text-dark-primary"
                  aria-hidden="true"
                >
                  check
                </span>
                <span>
                  College email (
                  <span className="font-mono text-[13px]">college</span>)
                </span>
              </li>
              <li className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-3.5 py-2.5 flex items-center gap-2">
                <span
                  className="material-symbols-outlined text-body-lg text-light-primary dark:text-dark-primary"
                  aria-hidden="true"
                >
                  check
                </span>
                <span>Phone number</span>
              </li>
              <li className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-3.5 py-2.5 flex items-center gap-2">
                <span
                  className="material-symbols-outlined text-body-lg text-light-primary dark:text-dark-primary"
                  aria-hidden="true"
                >
                  check
                </span>
                <span>Department</span>
              </li>
            </ul>
          </section>

          <section
            id="how-we-use-it"
            className="scroll-mt-24 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-6 flex flex-col gap-3"
          >
            <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
              How we use it
            </h2>
            <p className="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Your details are used to manage your account, generate signed QR
              tickets, and allow event staff to verify entry at the venue gate.
            </p>
          </section>

          <section
            id="payments"
            className="scroll-mt-24 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-6 flex flex-col gap-3"
          >
            <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
              Payments
            </h2>
            <p className="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              All ticket payments are processed by Razorpay. We never store card
              details, UPI PINs, or bank credentials on Passentry servers—we
              only record the Razorpay order and payment IDs needed to reconcile
              your booking.
            </p>
          </section>

          <section
            id="your-rights"
            className="scroll-mt-24 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-6 flex flex-col gap-3"
          >
            <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
              Your rights
            </h2>
            <p className="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              An admin can delete a user&apos;s data on request. To remove your
              Passentry account and personal information, email the fest team
              from your registered{" "}
              <span className="font-mono text-[13px] text-light-on-surface dark:text-dark-on-surface">
                college
              </span>{" "}
              address.
            </p>
          </section>

          <section
            id="terms-of-use"
            className="scroll-mt-24 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-6 flex flex-col gap-3"
          >
            <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
              Terms of use
            </h2>
            <p className="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              A Passentry account is required to purchase or claim passes.
              Tickets are non-transferable and valid for one scan only. Present
              your student ID alongside your QR ticket at the venue gate.
            </p>
          </section>

          <section
            id="refunds-and-cancellations"
            className="scroll-mt-24 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-6 flex flex-col gap-3"
          >
            <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
              Refunds and cancellations
            </h2>
            <p className="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Tickets cannot be self-cancelled in v1. If the organiser cancels
              an event, the college administration handles refund enquiries.
            </p>
          </section>

          <section
            id="contact"
            className="scroll-mt-24 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-6 flex flex-col gap-3"
          >
            <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
              Contact
            </h2>
            <p className="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              For account deletion requests, refund queries, or ticket support,
              reach out to the Elysium &apos;26 fest team at{" "}
              support@passentry.com or visit the Student Activities Centre (SAC)
              helpdesk.
            </p>
          </section>
        </div>
      </main>
    </Layout>
  );
}
