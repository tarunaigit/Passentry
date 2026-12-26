import React, { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigationType,
} from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { Slide, ToastContainer } from "react-toastify";
import { ThemeProvider, useTheme } from "./context/ThemeContext";
import { EventsDiscoveryPage } from "./pages/student/EventsDiscoveryPage";
const EventDetailPage = lazy(() =>
  import("./pages/student/EventDetailPage").then((module) => ({
    default: module.EventDetailPage,
  })),
);
const SchedulePage = lazy(() =>
  import("./pages/student/SchedulePage").then((module) => ({
    default: module.SchedulePage,
  })),
);
const HelpPage = lazy(() =>
  import("./pages/shared/HelpPage").then((module) => ({
    default: module.HelpPage,
  })),
);
const MyTicketsPage = lazy(() =>
  import("./pages/student/MyTicketsPage").then((module) => ({
    default: module.MyTicketsPage,
  })),
);
const AdminDashboardPage = lazy(() =>
  import("./pages/admin/AdminDashboardPage").then((module) => ({
    default: module.AdminDashboardPage,
  })),
);
const AdminEventsPage = lazy(() =>
  import("./pages/admin/AdminEventsPage").then((module) => ({
    default: module.AdminEventsPage,
  })),
);
const AdminBookingsPage = lazy(() =>
  import("./pages/admin/AdminBookingsPage").then((module) => ({
    default: module.AdminBookingsPage,
  })),
);
const AdminUsersPage = lazy(() =>
  import("./pages/admin/AdminUsersPage").then((module) => ({
    default: module.AdminUsersPage,
  })),
);
const CreateEditEventPage = lazy(() =>
  import("./pages/admin/CreateEditEventPage").then((module) => ({
    default: module.CreateEditEventPage,
  })),
);
const GateScannerPage = lazy(() =>
  import("./pages/gatekeeper/GateScannerPage").then((module) => ({
    default: module.GateScannerPage,
  })),
);
const ScanHistoryPage = lazy(() =>
  import("./pages/gatekeeper/ScanHistoryPage").then((module) => ({
    default: module.ScanHistoryPage,
  })),
);
const GateStatusPage = lazy(() =>
  import("./pages/gatekeeper/GateStatusPage").then((module) => ({
    default: module.GateStatusPage,
  })),
);
const AuthPage = lazy(() =>
  import("./pages/auth/AuthPage").then((module) => ({
    default: module.AuthPage,
  })),
);
const PrivacyTermsPage = lazy(() =>
  import("./pages/shared/PrivacyTermsPage").then((module) => ({
    default: module.PrivacyTermsPage,
  })),
);
const OfflineErrorPage = lazy(() =>
  import("./pages/shared/OfflineErrorPage").then((module) => ({
    default: module.OfflineErrorPage,
  })),
);
const NotFoundPage = lazy(() =>
  import("./pages/shared/NotFoundPage").then((module) => ({
    default: module.NotFoundPage,
  })),
);
import { roleHome } from "./utils/roles";
import { PageSuspenseFallback } from "./components/ui/PageSkeleton";
const StudentPerksPage = lazy(() => import("./pages/student/StudentPerksPage"));
const AdminOffersPage = lazy(() => import("./pages/admin/AdminOffersPage"));
const PlannerPage = lazy(() => import("./pages/student/PlannerPage"));

function RequireRole({ roles, children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) {
    return (
      <PageSuspenseFallback
        pendingRole={roles.length === 1 ? roles[0] : undefined}
      />
    );
  }

  const currentRole = user ? user.role : "guest";
  if (roles.includes(currentRole)) return children;

  if (!user) {
    const originalPath = location.pathname + location.search + location.hash;
    return (
      <Navigate
        to={`/login?redirect=${encodeURIComponent(originalPath)}`}
        replace
      />
    );
  }

  return <Navigate to={roleHome(user)} replace />;
}

function AppRoutes() {
  const location = useLocation();
  const pathname = location.pathname;
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  if (!isOnline && pathname !== "/tickets" && pathname !== "/offline") {
    return (
      <Suspense fallback={<PageSuspenseFallback cover />}>
        <OfflineErrorPage />
      </Suspense>
    );
  }

  return (
    <Routes>
      <Route
        path="/"
        element={
          <RequireRole roles={["guest", "student"]}>
            <EventsDiscoveryPage />
          </RequireRole>
        }
      />
      <Route
        path="/explore"
        element={
          <RequireRole roles={["guest", "student"]}>
            <EventsDiscoveryPage />
          </RequireRole>
        }
      />
      <Route
        path="/events/:id"
        element={
          <RequireRole roles={["guest", "student"]}>
            <EventDetailPage />
          </RequireRole>
        }
      />
      <Route
        path="/schedule"
        element={
          <RequireRole roles={["guest", "student"]}>
            <SchedulePage />
          </RequireRole>
        }
      />
      <Route
        path="/perks"
        element={
          <RequireRole roles={["guest", "student"]}>
            <StudentPerksPage />
          </RequireRole>
        }
      />
      <Route
        path="/planner"
        element={
          <RequireRole roles={["guest", "student"]}>
            <PlannerPage key={location.key} />
          </RequireRole>
        }
      />
      <Route
        path="/contact"
        element={
          <RequireRole roles={["guest", "student"]}>
            <HelpPage key="contact" contact />
          </RequireRole>
        }
      />
      <Route
        path="/help"
        element={
          <RequireRole roles={["guest", "student"]}>
            <HelpPage />
          </RequireRole>
        }
      />
      <Route
        path="/tickets"
        element={
          <RequireRole roles={["student"]}>
            <MyTicketsPage />
          </RequireRole>
        }
      />
      <Route
        path="/admin"
        element={
          <RequireRole roles={["admin"]}>
            <AdminDashboardPage />
          </RequireRole>
        }
      />
      <Route
        path="/admin/offers"
        element={
          <RequireRole roles={["admin"]}>
            <AdminOffersPage />
          </RequireRole>
        }
      />
      <Route
        path="/admin/events"
        element={
          <RequireRole roles={["admin"]}>
            <AdminEventsPage />
          </RequireRole>
        }
      />
      <Route
        path="/admin/bookings"
        element={
          <RequireRole roles={["admin"]}>
            <AdminBookingsPage />
          </RequireRole>
        }
      />
      <Route
        path="/admin/users"
        element={
          <RequireRole roles={["admin"]}>
            <AdminUsersPage />
          </RequireRole>
        }
      />
      <Route
        path="/admin/events/new"
        element={
          <RequireRole roles={["admin"]}>
            <CreateEditEventPage />
          </RequireRole>
        }
      />
      <Route
        path="/admin/events/:id/edit"
        element={
          <RequireRole roles={["admin"]}>
            <CreateEditEventPage />
          </RequireRole>
        }
      />
      <Route
        path="/scanner"
        element={
          <RequireRole roles={["staff"]}>
            <GateScannerPage />
          </RequireRole>
        }
      />
      <Route
        path="/scanner/history"
        element={
          <RequireRole roles={["staff"]}>
            <ScanHistoryPage />
          </RequireRole>
        }
      />
      <Route
        path="/scanner/status"
        element={
          <RequireRole roles={["staff"]}>
            <GateStatusPage />
          </RequireRole>
        }
      />
      <Route path="/login" element={<AuthPage defaultTab="login" />} />
      <Route path="/signup" element={<AuthPage defaultTab="signup" />} />
      <Route path="/legal" element={<PrivacyTermsPage />} />
      <Route path="/offline" element={<OfflineErrorPage />} />
      <Route
        path="*"
        element={
          <Suspense fallback={<PageSuspenseFallback cover />}>
            <NotFoundPage />
          </Suspense>
        }
      />
    </Routes>
  );
}

function PageScroll() {
  const { pathname, hash } = useLocation();
  const navigationType = useNavigationType();
  const prevPathname = useRef(pathname);

  useEffect(() => {
    if ("scrollRestoration" in window.history) {
      window.history.scrollRestoration = "auto";
    }
  }, []);

  useLayoutEffect(() => {
    const pathnameChanged = prevPathname.current !== pathname;
    prevPathname.current = pathname;

    // Preserve browser back/forward scroll restoration.
    if (navigationType === "POP") return;

    // Only reset scroll when navigating to a different page without an anchor hash.
    if (pathnameChanged && !hash) {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    }
  }, [pathname, hash, navigationType]);

  return null;
}

function Notifications() {
  const { theme } = useTheme();
  return (
    <ToastContainer
      className="passentry-notifications"
      position="bottom-right"
      theme={theme}
      transition={Slide}
      autoClose={2500}
      closeButton={false}
      hideProgressBar
      limit={1}
    />
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <PageScroll />
          <Suspense fallback={<PageSuspenseFallback />}>
            <AppRoutes />
          </Suspense>
          <Notifications />
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}
