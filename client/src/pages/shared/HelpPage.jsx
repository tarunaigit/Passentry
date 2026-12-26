import React, { useState } from "react";
import { Layout } from "../../components/layout/Layout";
import { PortalIcon } from "../../components/ui/PortalIcon";
import "./help.css";

const FAQS = [
  {
    id: "offers",
    icon: "local_offer",
    question: "How do early bird and group discounts work?",
    answer:
      "Open Student Perks to see eligible events and deadlines. Checkout applies the single offer with the highest savings. An early bird limit must cover everyone in the booking. Once you begin payment, your seats and price are held for ten minutes.",
  },
  {
    id: "groups",
    icon: "group",
    question: "How do I book with friends?",
    answer:
      "Choose Group booking on an eligible event and include yourself in the group size. Add registered college emails or student IDs. Invited students accept from the notification bell before you pay. Each student gets a separate QR pass. The organizer can open the payment receipt in Order History.",
  },
  {
    id: "qr-entry",
    icon: "qr_code_2",
    question: "How does QR entry work at the venue gate?",
    answer:
      "Once your registration or Razorpay checkout completes, Passentry issues a signed QR pass under My Passes. Show the QR code on your phone or your downloaded PDF ticket at the assigned gate—gate staff scans it once for entry.",
  },
  {
    id: "offline-tickets",
    icon: "wifi_off",
    question: "Can I access my tickets if campus Wi-Fi drops?",
    answer:
      "Yes. Open My Passes at least once while online so your passes cache locally, and download the PDF ticket copy as a backup. When offline, the My Passes wallet remains reachable with your signed QR codes.",
  },
  {
    id: "refunds",
    icon: "currency_rupee",
    question: "What is the refund and cancellation policy?",
    answer:
      "Tickets cannot be self-cancelled once issued. If the festival organiser cancels an event, contact the college administration for refund enquiries. Passentry does not process refunds.",
  },
  {
    id: "contact",
    icon: "support_agent",
    question: "Who do I contact for payment or ticket issues?",
    answer:
      "Email support@passentry.com with your college email and Razorpay order or ticket code (typical response time is under 2 hours), or visit the Student Activities Centre (SAC) helpdesk between 9:00 AM and 8:00 PM IST.",
  },
];

export function HelpPage({ contact = false }) {
  const [openId, setOpenId] = useState("qr-entry");

  return (
    <Layout className="help-page">
      <main>
        <header className="help-intro">
          <h1>
            {contact ? (
              <>
                Contact <span>Us</span>
              </>
            ) : (
              <>
                Help <span>Center</span>
              </>
            )}
          </h1>
          <p>
            {contact
              ? "Get help with a payment, booking, or QR pass."
              : "Find answers about passes, gate entry, and refunds."}
          </p>
        </header>

        <div className="help-grid">
          {contact ? (
            <section className="help-panel">
              <h2>Payment and ticket support</h2>
              <p className="help-answer">
                {FAQS.find(({ id }) => id === "contact").answer}
              </p>
            </section>
          ) : (
            <section className="help-panel" aria-labelledby="faq-heading">
              <h2 id="faq-heading">Frequently asked questions</h2>
              {FAQS.map(({ id, icon, question, answer }) => {
                const isOpen = openId === id;
                return (
                  <div className="help-question" key={id}>
                    <h3>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        aria-controls={`faq-panel-${id}`}
                        onClick={() => setOpenId(isOpen ? null : id)}
                      >
                        <span
                          className="help-icon material-symbols-outlined"
                          aria-hidden="true"
                        >
                          {icon}
                        </span>
                        {question}
                        <span className="help-chevron">
                          <PortalIcon
                            name={isOpen ? "less" : "more"}
                            size={17}
                          />
                        </span>
                      </button>
                    </h3>
                    <p
                      className="help-answer"
                      id={`faq-panel-${id}`}
                      hidden={!isOpen}
                    >
                      {answer}
                    </p>
                  </div>
                );
              })}
            </section>
          )}

          <aside className="help-aside" aria-label="Festival support desk">
            <section className="help-panel help-contact">
              <span
                className="help-icon material-symbols-outlined"
                aria-hidden="true"
              >
                support_agent
              </span>
              <h2>Festival support desk</h2>
              <p>
                <PortalIcon name="pin" size={16} /> Student Activities Centre
                (SAC)
              </p>
              <p>
                <PortalIcon name="clock" size={16} /> 9:00 AM – 8:00 PM IST
              </p>
              <hr className="help-support-divider" />
              <div className="help-support-mail">
                <span className="help-mail-icon" aria-hidden="true">
                  <svg
                    viewBox="0 0 24 24"
                    width="18"
                    height="18"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <rect x="2" y="4" width="20" height="16" rx="2" />
                    <path d="m22 7-10 6L2 7" />
                  </svg>
                </span>
                <div>
                  <small>Support Email</small>
                  <strong>support@passentry.com</strong>
                </div>
              </div>
              <p className="help-support-note">
                Have more questions? Email us anytime. Typical response time is
                under 2 hours.
              </p>
            </section>
          </aside>
        </div>
      </main>
    </Layout>
  );
}
