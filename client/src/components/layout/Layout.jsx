import { useMenuDismiss } from "../../hooks/useMenuDismiss";
import { GroupContext, InvitationBell } from "../offers/GroupInvitations";
import { useApi } from "../../hooks/useApi";
import { useRefresh } from "../../hooks/useRefresh";
import { FestivalHeading } from "./FestivalHeading";
import { PortalIcon } from "../ui/PortalIcon";
import { ROLE_NAV, roleHome } from "../../utils/roles";
import React, { useEffect, useRef, useState } from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useNavigationType,
} from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";

const MOBILE_GRID_COLS = {
  1: "grid-cols-1",
  2: "grid-cols-2",
  3: "grid-cols-3",
  4: "grid-cols-4",
  5: "grid-cols-5",
};

function isNavItemActive(item, pathname) {
  if (item.to === "/explore")
    return pathname === "/explore" || pathname.startsWith("/events/");
  if (item.to === "/admin") return pathname === "/admin";
  if (item.to === "/admin/events") {
    return (
      pathname === "/admin/events" || pathname.startsWith("/admin/events/")
    );
  }
  if (item.to === "/admin/bookings") {
    return pathname.startsWith("/admin/bookings");
  }
  if (item.to === "/scanner") return pathname === "/scanner";
  return pathname === item.to || pathname.startsWith(`${item.to}/`);
}

export function DesktopBackLink({ to, label }) {
  return (
    <Link
      to={to}
      aria-label={"Back to " + label.toLowerCase()}
      className="detail-back hidden lg:inline-flex items-center gap-2 text-label-lg w-fit col-span-full"
    >
      <span aria-hidden="true" className="material-symbols-outlined text-lg">
        arrow_back
      </span>
      {label}
    </Link>
  );
}

function ThemeButton({ onSelect }) {
  const { theme, toggleTheme } = useTheme();
  const label = theme === "dark" ? "Light mode" : "Dark mode";
  return (
    <button
      type="button"
      className={onSelect ? undefined : "header-icon theme-switch"}
      aria-label={onSelect ? undefined : "Toggle color theme"}
      title={onSelect ? undefined : "Switch to " + label.toLowerCase()}
      onClick={() => {
        toggleTheme();
        onSelect?.();
      }}
    >
      <span
        className="material-symbols-outlined text-body-lg"
        aria-hidden="true"
      >
        {theme === "dark" ? "light_mode" : "dark_mode"}
      </span>
      {onSelect && label}
    </button>
  );
}

function GuestOptions() {
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const trigger = useRef(null);
  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };

  useMenuDismiss(open, setOpen, root, trigger);

  return (
    <div className="guest-options" ref={root}>
      <button
        ref={trigger}
        type="button"
        className="header-icon"
        aria-label="Theme and help"
        aria-expanded={open}
        aria-controls={open ? "guest-options-panel" : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        <PortalIcon name="menu" size={21} />
      </button>
      {open && (
        <div id="guest-options-panel" className="guest-options-panel">
          <ThemeButton onSelect={close} />
          <Link to="/help" onClick={() => setOpen(false)}>
            <PortalIcon name="support" size={19} /> Help Center
          </Link>
        </div>
      )}
    </div>
  );
}

export function Layout({
  children,
  className = "",
  hideFooter = false,
  hideHeader = false,
  hideMobileBottomNav = false,
  contextualBack = null,
  sectionId,
  sectionReady = true,
  heading,
  showPageHeading = true,
  cover = false,
  hideCoverBack = false,
  headerBadge,
  headerRight = null,
}) {
  const { user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const profile = useRef(null);
  const profileTrigger = useRef(null);
  useMenuDismiss(menuOpen, setMenuOpen, profile, profileTrigger);
  const location = useLocation();
  const navigate = useNavigate();
  const studentId = user?.role === "student" ? user._id : null;
  const groupPath =
    location.pathname === "/tickets"
      ? "/api/groups/my"
      : "/api/groups/my?view=invitations";
  const groups = useApi(studentId ? groupPath : null, {}, [studentId]);
  const waitingForPayment = groups.data?.groups.some(
    (g) => !g.owner && g.state !== "booked" && g.response === "confirmed",
  );
  useRefresh(
    groups.refetch,
    Boolean(studentId),
    waitingForPayment ? 5000 : 15000,
  );
  const navigationType = useNavigationType();
  const section = useRef(null);
  const scrolledKey = useRef(null);

  useEffect(() => {
    if (scrolledKey.current === location.key) return;
    if (sectionId && location.hash === "#" + sectionId) {
      if (!sectionReady) return;
      section.current?.scrollIntoView({ block: "start" });
    } else if (!location.hash && navigationType === "PUSH") {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
    scrolledKey.current = location.key;
  }, [sectionId, sectionReady, location.hash, location.key, navigationType]);

  const isHome = !cover && location.pathname === "/";
  const navLinks = ROLE_NAV[user ? user.role : "guest"] || ROLE_NAV.guest;

  const studentView = !user || user.role === "student";
  const desktopLinks = studentView
    ? [
        { to: "/explore", label: "Explore Fests" },
        { to: "/schedule", label: "Schedule" },
        { to: "/perks", label: "Student Perks" },
        { to: "/planner", label: "Smart Planner" },
        ...(user ? [{ to: "/tickets", label: "My Passes" }] : []),
      ]
    : navLinks;
  const currentTab = location.pathname.startsWith("/events/")
    ? "/explore"
    : location.pathname;
  const mobileTabClass = ({ isActive }) =>
    isActive
      ? "flex flex-col items-center justify-center gap-0.5 text-light-primary dark:text-dark-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-light-primary"
      : "flex flex-col items-center justify-center gap-0.5 text-light-on-surface-variant dark:text-dark-on-surface-variant focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-light-primary";

  const brandClass = `${contextualBack ? "hidden lg:flex" : "flex"} items-center gap-2.5 lg:gap-3 min-w-0`;
  const brandContent = (
    <>
      <img
        className="pass-mark"
        src="/icon.svg"
        alt=""
        width="30"
        height="30"
      />
      <span className="flex flex-col">
        <span className="pass-brand">Passentry</span>
        {(!studentView || headerBadge) && (
          <span className="pass-subtitle">
            {headerBadge || (user.role === "admin" ? "Admin" : "Gate crew")}
          </span>
        )}
      </span>
    </>
  );

  return (
    <div
      data-role={user?.role || "guest"}
      className={`min-h-screen flex flex-col festival-board ${isHome ? "festival-home" : cover ? "festival-cover" : "festival-inner"} ${className}`}
    >
      {!hideHeader && (
        <header className="fest-header z-30">
          <div className="festival-width mx-auto flex items-center justify-between gap-4">
            {contextualBack && (
              <div className="flex lg:hidden items-center gap-3 min-w-0">
                <Link
                  to={contextualBack.to}
                  className="inline-flex items-center gap-2 text-label-lg text-light-on-surface dark:text-dark-on-surface hover:text-light-primary dark:hover:text-dark-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary rounded px-1.5 py-1"
                >
                  <span
                    className="material-symbols-outlined text-body-lg"
                    aria-hidden="true"
                  >
                    arrow_back
                  </span>
                  <span className="truncate">{contextualBack.label}</span>
                </Link>
              </div>
            )}
            {hideCoverBack ? (
              <div className={brandClass}>{brandContent}</div>
            ) : (
              <Link to={roleHome(user)} className={brandClass}>
                {brandContent}
              </Link>
            )}

            {!cover && (
              <nav
                aria-label="Primary navigation"
                className="hidden lg:flex items-center gap-2"
              >
                {desktopLinks.map((item) => {
                  const active = studentView
                    ? item.to === currentTab
                    : isNavItemActive(item, location.pathname);
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      aria-current={active ? "page" : undefined}
                      className="px-3.5 py-2"
                    >
                      {item.label}
                    </Link>
                  );
                })}
              </nav>
            )}

            <div className="header-actions flex items-center gap-2 lg:gap-3 shrink-0">
              {studentId && !cover && (
                <InvitationBell
                  studentId={studentId}
                  key={location.key}
                  feed={groups}
                  onOpen={() => setMenuOpen(false)}
                />
              )}
              {!cover && studentId && !isHome && !contextualBack && (
                <Link
                  className="mobile-help lg:hidden"
                  to="/help"
                  aria-label="Help"
                  title="Student Help Center"
                >
                  <PortalIcon name="support" size={19} />
                </Link>
              )}
              {headerRight && <div className="lg:hidden">{headerRight}</div>}

              {cover ? (
                !hideCoverBack && (
                  <Link to={roleHome(user)} className="pe-primary join-pass">
                    Back home
                  </Link>
                )
              ) : user ? (
                <div className="relative profile-control" ref={profile}>
                  <button
                    ref={profileTrigger}
                    type="button"
                    onClick={() => setMenuOpen((v) => !v)}
                    aria-label={`Profile ${user.name}`}
                    aria-expanded={menuOpen}
                    className="inline-flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary rounded-full"
                  >
                    <div className="w-9 h-9 rounded-full bg-brand-cobalt text-white flex items-center justify-center font-bold text-label-md">
                      {user.initials || user.name.charAt(0)}
                    </div>
                  </button>
                  {menuOpen && (
                    <div className="board-user-menu absolute right-0 mt-2 w-64 rounded border border-[var(--rule)] bg-[var(--sheet)] text-[var(--ink)] overflow-hidden flex flex-col z-50">
                      <div className="p-3 border-b border-[var(--rule)] bg-[var(--soft)]">
                        <p className="text-label-lg font-bold text-light-on-surface dark:text-dark-on-surface">
                          {user.name}
                        </p>
                        <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                          {user.email}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 mt-2">
                          <span className="px-2 py-0.5 festival-badge bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container text-label-sm capitalize">
                            {user.role}
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-col">
                        {user.role === "student" && (
                          <Link
                            to={"/tickets"}
                            onClick={() => setMenuOpen(false)}
                            className="board-user-item px-3.5 py-2.5 text-body-md flex items-center justify-between"
                          >
                            <span>My tickets</span>
                            <span
                              aria-hidden="true"
                              className="font-mono text-mono-sm"
                            >
                              →
                            </span>
                          </Link>
                        )}
                        <Link
                          to={"/legal"}
                          onClick={() => setMenuOpen(false)}
                          className="board-user-item px-3.5 py-2.5 text-body-md flex items-center justify-between"
                        >
                          <span>Privacy and Terms</span>
                          <span
                            aria-hidden="true"
                            className="font-mono text-mono-sm"
                          >
                            →
                          </span>
                        </Link>
                        <button
                          type="button"
                          onClick={async () => {
                            setMenuOpen(false);
                            await logout();
                            navigate("/");
                          }}
                          className="board-user-item w-full text-left px-3.5 py-2.5 text-body-md flex items-center justify-between"
                        >
                          <span>Log out</span>
                          <span
                            aria-hidden="true"
                            className="font-mono text-mono-sm"
                          >
                            →
                          </span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <Link to="/login" className="pe-primary join-pass">
                  Login <PortalIcon name="ticket" size={15} />
                </Link>
              )}

              {!user ? <GuestOptions key={location.key} /> : <ThemeButton />}
            </div>
          </div>
        </header>
      )}

      {showPageHeading && heading && <FestivalHeading {...heading} />}
      <div
        ref={section}
        id={sectionId}
        className="site-content flex-1 flex flex-col relative"
      >
        <GroupContext.Provider value={groups}>{children}</GroupContext.Provider>
      </div>

      {!cover &&
        !hideFooter &&
        (studentView ? (
          <FestivalFooter brand={brandContent} />
        ) : (
          <WorkspaceFooter user={user} />
        ))}

      {/* Mobile Bottom Tab Bar */}
      {!cover && !hideMobileBottomNav && (
        <nav
          aria-label="Mobile bottom navigation"
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-t border-light-outline-variant dark:border-dark-outline-variant"
        >
          <div
            className={`grid ${MOBILE_GRID_COLS[navLinks.length] || "grid-cols-1"} h-16`}
          >
            {navLinks.map((item) => {
              const active = isNavItemActive(item, location.pathname);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-label={item.label}
                  aria-current={active ? "page" : undefined}
                  className={mobileTabClass({ isActive: active })}
                >
                  <>
                    {["/perks", "/planner"].includes(item.to) ? (
                      <PortalIcon
                        name={item.to === "/perks" ? "gift" : "star"}
                        size={19}
                      />
                    ) : (
                      <span
                        className="material-symbols-outlined text-headline-sm"
                        style={
                          active
                            ? { fontVariationSettings: "'FILL' 1" }
                            : undefined
                        }
                        aria-hidden="true"
                      >
                        {item.icon}
                      </span>
                    )}
                    <span className="text-label-sm whitespace-nowrap">
                      {item.to === "/tickets"
                        ? "Tickets"
                        : item.to === "/admin/offers"
                          ? "Offers"
                          : item.to === "/explore"
                            ? "Explore"
                            : item.label}
                    </span>
                  </>
                </Link>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}

function FestivalFooter({ brand }) {
  const columns = [
    [
      "Explore Fests",
      ["Concerts & Pro-Shows", "/explore?category=Proshow"],
      ["Tech & Hackathons", "/explore?category=Tech"],
      ["Cultural Nights", "/explore?category=Cultural"],
      ["Workshops", "/explore?category=Workshops"],
      ["Gaming & Esports", "/explore?category=Gaming"],
      ["Sports", "/explore?category=Sports"],
      ["All Events", "/explore"],
    ],
    [
      "For Organizers",
      ["Host a Fest", "/#host"],
      ["Organizer Strategy", "/planner?mode=organizer"],
      ["Festival Schedule", "/schedule"],
      ["Entry Guidelines", "/help"],
    ],
    [
      "Student Perks",
      ["Active Offers", "/perks#active-offers"],
      ["Free Events", "/explore?price=free&available=1"],
      ["Smart Planner", "/planner"],
      ["My Passes", "/tickets"],
    ],
    [
      "Support",
      ["Help Center", "/help"],
      ["Order History", "/tickets?tab=orders"],
      ["Privacy Policy", "/legal#privacy-note"],
      ["Terms of Use", "/legal#terms-of-use"],
    ],
  ];
  return (
    <footer className="campus-footer">
      <div className="footer-map">
        <div>
          <Link className="flex items-center gap-1.5" to="/">
            {brand}
          </Link>
          <p>Your Campus Fest Season. Sorted.</p>
        </div>
        {columns.map(([heading, ...links]) => (
          <div key={heading}>
            <strong>{heading}</strong>
            {links.map(([label, url]) => (
              <Link key={label} to={url}>
                {label}
              </Link>
            ))}
            {heading === "Support" && (
              <a href="mailto:support@passentry.com">Contact Us</a>
            )}
          </div>
        ))}
      </div>
      <div className="footer-credit">
        <span>
          © {new Date().getFullYear()} Passentry. All rights reserved.
        </span>
      </div>
    </footer>
  );
}

function WorkspaceFooter({ user }) {
  return (
    <footer className="workspace-footer">
      <div className="festival-width">
        <div className="workspace-credit">
          <img src="/icon.svg" alt="" width="20" height="20" />
          <strong>Passentry</strong>
          <span>{user.role === "admin" ? "Admin" : "Gatekeeper"}</span>
        </div>
        <p
          className="workspace-copyright"
          style={{ margin: 0, fontSize: 12.5, color: "var(--muted)" }}
        >
          © {new Date().getFullYear()} Passentry. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
