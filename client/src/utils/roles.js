export function roleHome(user) {
  if (user?.role === "staff") return "/scanner";
  if (user?.role === "admin") return "/admin";
  return "/";
}

export const ROLE_NAV = {
  guest: [
    { to: "/explore", label: "Explore Fests", icon: "explore", end: true },
    { to: "/schedule", label: "Schedule", icon: "calendar_month" },
    { to: "/planner", label: "Planner", icon: "star" },
    { to: "/tickets", label: "My Tickets", icon: "confirmation_number" },
    { to: "/perks", label: "Perks", icon: "gift" },
  ],
  student: [
    { to: "/explore", label: "Explore Fests", icon: "explore", end: true },
    { to: "/schedule", label: "Schedule", icon: "calendar_month" },
    { to: "/planner", label: "Planner", icon: "star" },
    { to: "/tickets", label: "My Tickets", icon: "confirmation_number" },
    { to: "/perks", label: "Perks", icon: "gift" },
  ],
  staff: [
    { to: "/scanner", label: "Scanner", icon: "qr_code_scanner", end: true },
    { to: "/scanner/history", label: "Scan history", icon: "history" },
    { to: "/scanner/status", label: "Gate status", icon: "fact_check" },
  ],
  admin: [
    { to: "/admin", label: "Dashboard", icon: "analytics", end: true },
    { to: "/admin/events", label: "Events", icon: "event" },
    {
      to: "/admin/offers",
      label: "Offers & Discounts",
      icon: "confirmation_number",
    },
    { to: "/admin/bookings", label: "Bookings", icon: "confirmation_number" },
    { to: "/admin/users", label: "Users", icon: "group" },
  ],
};

export function canAccessPath(user, path = "/") {
  if (!/^\/(?![\/\\])/.test(path)) return false;
  const pathname =
    String(path || "/")
      .split("?")[0]
      .split("#")[0] || "/";
  const role = user?.role || "guest";
  if (
    pathname === "/" ||
    pathname === "/explore" ||
    pathname.startsWith("/events/") ||
    pathname === "/schedule" ||
    pathname === "/planner" ||
    pathname === "/perks" ||
    pathname === "/help" ||
    pathname === "/contact"
  ) {
    return role === "guest" || role === "student";
  }
  if (pathname === "/tickets" || pathname.startsWith("/tickets/"))
    return role === "student";
  if (pathname === "/admin" || pathname.startsWith("/admin/"))
    return role === "admin";
  if (pathname === "/scanner" || pathname.startsWith("/scanner/"))
    return role === "staff";
  return true;
}
