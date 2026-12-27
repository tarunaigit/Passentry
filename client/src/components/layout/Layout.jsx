import { useMenuDismiss } from "../../hooks/useMenuDismiss";
import { ButtonSpinner, PageSpinner, Skeleton } from "../ui/Skeleton";
import {
  GroupContext,
  InvitationPanel,
  useInvitationFeed,
} from "../offers/GroupInvitations";
import { useApi } from "../../hooks/useApi";
import { useRefresh } from "../../hooks/useRefresh";
import { FestivalHeading } from "./FestivalHeading";
import { PortalIcon } from "../ui/PortalIcon";
import { ROLE_NAV, roleHome } from "../../utils/roles";
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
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

function NavbarOptions({ studentId, feed, showHelp = true, onOpen }) {
  const [open, setOpen] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const root = useRef(null);
  const trigger = useRef(null);
  const invitationState = useInvitationFeed(
    feed,
    studentId,
    open && showNotifications,
  );
  const count = studentId ? invitationState.count : 0;

  useEffect(() => {
    if (!open) setShowNotifications(false);
  }, [open]);

  const close = () => {
    setOpen(false);
    setShowNotifications(false);
    trigger.current?.focus();
  };

  useMenuDismiss(open, setOpen, root, trigger);

  const label = studentId
    ? `Menu${count ? `, ${count} notifications` : ""}`
    : "Theme and help";

  return (
    <div className="guest-options" ref={root}>
      <button
        ref={trigger}
        type="button"
        className="header-icon navbar-options-trigger"
        aria-label={label}
        aria-expanded={open}
        aria-controls={
          open
            ? showNotifications
              ? "invitation-list"
              : "guest-options-panel"
            : undefined
        }
        onClick={() => {
          if (!open) onOpen?.();
          setOpen((value) => !value);
        }}
      >
        <PortalIcon name="menu" size={21} />
        {count > 0 && !open && (
          <b className="nav-menu-count" aria-hidden="true">
            {count > 99 ? "99+" : count}
          </b>
        )}
      </button>
      {open && showNotifications && studentId && feed ? (
        <InvitationPanel
          feed={feed}
          invitationState={invitationState}
          onBack={() => setShowNotifications(false)}
        />
      ) : (
        open && (
          <div id="guest-options-panel" className="guest-options-panel">
            <ThemeButton onSelect={close} />
            {studentId && feed && (
              <button
                type="button"
                onClick={() => {
                  feed.refetch();
                  setShowNotifications(true);
                }}
              >
                <PortalIcon name="bell" size={19} />
                Notifications
                {count > 0 && (
                  <b className="nav-menu-badge">
                    {count > 99 ? "99+" : count}
                  </b>
                )}
              </button>
            )}
            {showHelp && (
              <Link to="/help" onClick={() => setOpen(false)}>
                <PortalIcon name="support" size={19} /> Help Center
              </Link>
            )}
          </div>
        )
      )}
    </div>
  );
}

export function Layout({
  children,
  className = "",
  pending = false,
  pageLoading = false,
  pendingRole,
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
  const [loggingOut, setLoggingOut] = useState(false);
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
  const groups = useApi(studentId && !pending ? groupPath : null, {}, [
    studentId,
  ]);
  const waitingForPayment = groups.data?.groups.some(
    (g) => !g.owner && g.state !== "booked" && g.response === "confirmed",
  );
  useRefresh(
    groups.refetch,
    Boolean(studentId) && !pending,
    waitingForPayment ? 5000 : 15000,
  );
  const navigationType = useNavigationType();
  const section = useRef(null);
  const scrolledKey = useRef(null);

  // Ensure lazy-loaded routes start at the top once their layout mounts.
  useLayoutEffect(() => {
    if (!location.hash && navigationType !== "POP") {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    }
  }, []);

  useEffect(() => {
    if (scrolledKey.current === location.key) return;
    if (sectionId && location.hash === "#" + sectionId) {
      if (!sectionReady) return;
      section.current?.scrollIntoView({ block: "start" });
    }
    scrolledKey.current = location.key;
  }, [sectionId, sectionReady, location.hash, location.key]);

  const isHome = !cover && location.pathname === "/";
  // A protected route can show its navigation while the session is resolving.
  const navRole = user?.role || pendingRole || "guest";
  const navLinks = ROLE_NAV[navRole] || ROLE_NAV.guest;

  const studentView = navRole === "guest" || navRole === "student";
  const desktopLinks = studentView
    ? [
        { to: "/explore", label: "Explore Fests" },
        { to: "/schedule", label: "Schedule" },
        { to: "/perks", label: "Student Perks" },
        { to: "/planner", label: "Smart Planner" },
        ...(navRole === "student"
          ? [{ to: "/tickets", label: "My Passes" }]
          : []),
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
            {headerBadge || (navRole === "admin" ? "Admin" : "Gate crew")}
          </span>
        )}
      </span>
    </>
  );

  return (
    <div
      data-role={navRole}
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
              <Link
                to={roleHome({ role: navRole })}
                className={brandClass}
                onClick={() => {
                  if (location.pathname === roleHome({ role: navRole })) {
                    window.scrollTo({ top: 0, left: 0, behavior: "smooth" });
                  }
                }}
              >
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
              {headerRight && <div className="lg:hidden">{headerRight}</div>}

              {cover ? (
                !hideCoverBack && (
                  <Link to={roleHome(user)} className="pe-primary join-pass">
                    Back home
                  </Link>
                )
              ) : pendingRole && !user ? (
                <Skeleton width={36} height={36} variant="circle" />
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
                      {loggingOut ? (
                        <ButtonSpinner />
                      ) : (
                        user.initials || user.name.charAt(0)
                      )}
                    </div>
                  </button>
                  {menuOpen && (
                    <div className="board-user-menu">
                      <div className="board-user-header">
                        <p className="board-user-name">{user.name}</p>
                        <p className="board-user-email">{user.email}</p>
                        <span className="board-user-role capitalize">
                          {user.role}
                        </span>
                      </div>
                      <div className="board-user-list">
                        {user.role === "student" && (
                          <Link
                            to={"/tickets"}
                            onClick={() => setMenuOpen(false)}
                            className="board-user-item"
                          >
                            <PortalIcon name="ticket" size={19} />
                            My tickets
                          </Link>
                        )}
                        <Link
                          to={"/legal"}
                          onClick={() => setMenuOpen(false)}
                          className="board-user-item"
                        >
                          <PortalIcon name="shield" size={19} />
                          Privacy and Terms
                        </Link>
                        <button
                          type="button"
                          onClick={async () => {
                            setMenuOpen(false);
                            setLoggingOut(true);
                            try {
                              await logout();
                              navigate("/");
                            } finally {
                              setLoggingOut(false);
                            }
                          }}
                          className="board-user-item"
                        >
                          <PortalIcon name="logout" size={19} />
                          Log out
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <Link to="/login" className="pe-primary join-pass">
                  Login
                </Link>
              )}

              {studentView ? (
                <NavbarOptions
                  key={location.key}
                  studentId={studentId}
                  feed={groups}
                  showHelp={studentView}
                  onOpen={() => setMenuOpen(false)}
                />
              ) : (
                <ThemeButton />
              )}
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
        <GroupContext.Provider value={groups}>
          {pageLoading ? <PageSpinner /> : children}
        </GroupContext.Provider>
      </div>

      {!cover &&
        !hideFooter &&
        (studentView ? (
          <FestivalFooter brand={brandContent} />
        ) : (
          <WorkspaceFooter role={navRole} />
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
      "My Bookings",
      ["My Passes", "/tickets"],
      ["Group Bookings", "/tickets?tab=groups"],
      ["Order History", "/tickets?tab=orders"],
      ["Past Fests", "/tickets?tab=past"],
    ],
    [
      "Student Perks",
      ["Active Offers", "/perks#active-offers"],
      ["Free Events", "/explore?price=free&available=1"],
      ["Smart Planner", "/planner"],
      ["Festival Schedule", "/schedule"],
    ],
    [
      "Support",
      ["Help Center", "/help"],
      ["Contact Us", "/contact"],
      ["Privacy & Terms", "/legal"],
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

function WorkspaceFooter({ role }) {
  return (
    <footer className="workspace-footer">
      <div className="festival-width">
        <div className="workspace-credit">
          <img src="/icon.svg" alt="" width="20" height="20" />
          <strong>Passentry</strong>
          <span>{role === "admin" ? "Admin" : "Gatekeeper"}</span>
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
