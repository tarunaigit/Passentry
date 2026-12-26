import { ResponsiveTabs } from "../../components/ui/ResponsiveTabs";
import React, { useMemo, useState } from "react";
import { toast } from "../../utils/toast";
import { Layout } from "../../components/layout/Layout";
import {
  FestivalSelect,
  FestivalOption,
} from "../../components/ui/FestivalSelect";
import {
  ButtonSpinner,
  AsyncButton,
  DirectoryStatsSkeleton,
  Skeleton,
  TableSkeletonRows,
} from "../../components/ui/Skeleton";
import { useApi } from "../../hooks/useApi";
import { apiFetch } from "../../api/client";
import "./admin-directory.css";

const DEPARTMENTS = [
  "CSE",
  "ECE",
  "IT",
  "Mechanical",
  "Civil",
  "EEE",
  "Chemical",
  "Meta",
];

function fmtJoined(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function AdminUsersPage() {
  const [role, setRole] = useState("student");
  const [department, setDepartment] = useState("all");
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);

  const query = useMemo(() => {
    const p = new URLSearchParams({
      role,
      department,
      status,
      search,
      page: String(page),
      limit: "10",
    });
    return `/api/admin/users?${p.toString()}`;
  }, [role, department, status, search, page]);

  const { data, loading, error, refetch } = useApi(query);
  const summary = data?.summary || {
    totalStudents: 0,
    newThisMonth: 0,
    activeStudents: 0,
    gatekeepers: 0,
    activeGates: 0,
    suspendedAccounts: 0,
  };
  const users = data?.users || [];
  const pagination = data?.pagination || {
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 1,
  };
  const activePct =
    summary.totalStudents > 0
      ? ((summary.activeStudents / summary.totalStudents) * 100).toFixed(1)
      : "0.0";

  function resetFilters() {
    setDepartment("all");
    setStatus("all");
    setSearch("");
    setPage(1);
  }

  async function exportCsv() {
    try {
      const p = new URLSearchParams({
        role,
        department,
        status,
        search,
        page: "1",
        limit: "100",
      });
      const res = await apiFetch(`/api/admin/users?${p.toString()}`);
      const rows = res?.users || [];
      const escape = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
      const header =
        role === "staff"
          ? [
              "Name",
              "Email",
              "Department",
              "Assigned Gates",
              "Scans Completed",
              "Status",
            ]
          : [
              "Name",
              "Email",
              "Student ID",
              "Department",
              "Total Bookings",
              "Status",
            ];
      const lines = [
        header.map(escape).join(","),
        ...rows.map((u) =>
          (role === "staff"
            ? [
                u.name,
                u.email,
                u.department,
                (u.assignedGates || []).join(" | "),
                u.scanCount,
                u.suspended ? "Suspended" : "Active",
              ]
            : [
                u.name,
                u.email,
                u.rollNumber || "",
                u.department,
                u.bookingCount,
                u.suspended ? "Suspended" : "Active",
              ]
          )
            .map(escape)
            .join(","),
        ),
      ];
      const blob = new Blob([lines.join("\n")], {
        type: "text/csv;charset=utf-8;",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download =
        role === "staff"
          ? "passentry-gatekeepers.csv"
          : "passentry-students.csv";
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(err.message || "Export failed.");
    }
  }

  async function toggleSuspended(user) {
    setBusy(true);
    try {
      const next = !user.suspended;
      await apiFetch(`/api/admin/users/${user._id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ suspended: next }),
      });
      toast.success(
        next
          ? `${user.name} has been suspended.`
          : `${user.name} has been reactivated.`,
      );
      setSelected(null);
      refetch();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  const startItem =
    pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const endItem = Math.min(
    pagination.total,
    pagination.page * pagination.limit,
  );

  return (
    <Layout className="operations admin-dir" pageLoading={loading && !data}>
      <main className="admin-dir-main">
        <header className="admin-dir-head">
          <div>
            <h1>
              Campus <span>Users</span>
            </h1>
            <p>Manage student accounts and gatekeeper access.</p>
          </div>
          <div className="admin-dir-actions">
            <AsyncButton
              type="button"
              className="pe-primary admin-dir-export"
              onClick={exportCsv}
              icon={
                <svg
                  viewBox="0 0 24 24"
                  width="15"
                  height="15"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
              }
            >
              Export CSV
            </AsyncButton>
          </div>
        </header>

        {loading ? (
          <DirectoryStatsSkeleton />
        ) : (
          <section className="admin-dir-kpis" aria-label="User metrics">
            <article className="admin-dir-kpi">
              <div className="admin-dir-kpi-top">
                <span>Total Students</span>
                <span className="admin-dir-kpi-icon" aria-hidden="true">
                  <svg
                    viewBox="0 0 24 24"
                    width="15"
                    height="15"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
                  </svg>
                </span>
              </div>
              <strong>{summary.totalStudents.toLocaleString("en-IN")}</strong>
              <small>+{summary.newThisMonth} new this month</small>
            </article>
            <article className="admin-dir-kpi">
              <div className="admin-dir-kpi-top">
                <span>Active Students</span>
                <span className="admin-pill admin-pill--green">Active</span>
              </div>
              <strong>{summary.activeStudents.toLocaleString("en-IN")}</strong>
              <small>{activePct}% active accounts</small>
            </article>
            <article className="admin-dir-kpi">
              <div className="admin-dir-kpi-top">
                <span>Gatekeepers</span>
                <span className="admin-dir-kpi-icon" aria-hidden="true">
                  <svg
                    viewBox="0 0 24 24"
                    width="15"
                    height="15"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <circle cx="8" cy="15" r="4" />
                    <path d="m10.85 12.15 9.15-9.15M18 5l2 2M15 8l2 2" />
                  </svg>
                </span>
              </div>
              <strong>{summary.gatekeepers.toLocaleString("en-IN")}</strong>
              <small>
                {summary.activeGates} active{" "}
                {summary.activeGates === 1 ? "gate" : "gates"} assigned
              </small>
            </article>
            <article className="admin-dir-kpi">
              <div className="admin-dir-kpi-top">
                <span>Suspended Accounts</span>
                <span
                  className={`admin-dir-kpi-icon ${summary.suspendedAccounts > 0 ? "admin-dir-kpi-icon--warn" : ""}`}
                  aria-hidden="true"
                >
                  <svg
                    viewBox="0 0 24 24"
                    width="15"
                    height="15"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                    <line x1="12" y1="9" x2="12" y2="13" />
                    <line x1="12" y1="17" x2="12.01" y2="17" />
                  </svg>
                </span>
              </div>
              <strong>
                {summary.suspendedAccounts.toLocaleString("en-IN")}
              </strong>
              <small>Pending review / disciplinary</small>
            </article>
          </section>
        )}

        <ResponsiveTabs
          label="User roles"
          className="admin-dir-tabs"
          tabClass="admin-dir-tab"
          value={role}
          onChange={(key) => {
            setRole(key);
            setPage(1);
          }}
          options={[
            [
              "student",
              loading ? "Students" : `Students (${summary.totalStudents})`,
            ],
            [
              "staff",
              loading ? "Gatekeepers" : `Gatekeepers (${summary.gatekeepers})`,
            ],
          ]}
        />

        <section className="admin-dir-filters" aria-label="Filter users">
          <label className="admin-dir-search">
            <svg
              viewBox="0 0 24 24"
              width="15"
              height="15"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              type="search"
              placeholder="Search name, email or student ID…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </label>
          <FestivalSelect
            aria-label="Filter by department"
            className="admin-dir-festival-select"
            value={department}
            onValueChange={(v) => {
              setDepartment(v);
              setPage(1);
            }}
          >
            <FestivalOption value="all">Dept: All</FestivalOption>
            {DEPARTMENTS.map((d) => (
              <FestivalOption key={d} value={d}>
                {d}
              </FestivalOption>
            ))}
          </FestivalSelect>
          <FestivalSelect
            aria-label="Filter by account status"
            className="admin-dir-festival-select"
            value={status}
            onValueChange={(v) => {
              setStatus(v);
              setPage(1);
            }}
          >
            <FestivalOption value="all">Status: All</FestivalOption>
            <FestivalOption value="active">Active</FestivalOption>
            <FestivalOption value="suspended">Suspended</FestivalOption>
          </FestivalSelect>
          <button
            type="button"
            className="admin-dir-clear"
            onClick={resetFilters}
          >
            Clear
          </button>
        </section>

        {error && (
          <button
            type="button"
            className="admin-dir-export"
            style={{ width: "fit-content" }}
            onClick={refetch}
          >
            Retry loading users
          </button>
        )}

        <section className="admin-dir-card" aria-label="Users table">
          <div className="admin-dir-scroll">
            <table className="admin-dir-table">
              <thead>
                {role === "student" ? (
                  <tr>
                    <th>Student</th>
                    <th>Student ID</th>
                    <th>Department</th>
                    <th>Total Bookings</th>
                    <th>Account Status</th>
                    <th>Actions</th>
                  </tr>
                ) : (
                  <tr>
                    <th>Gatekeeper</th>
                    <th>Department</th>
                    <th>Assigned Gates</th>
                    <th>Scans Completed</th>
                    <th>Account Status</th>
                    <th>Actions</th>
                  </tr>
                )}
              </thead>
              <tbody>
                {loading && (
                  <TableSkeletonRows
                    rows={6}
                    columns={6}
                    label={`Loading ${role === "staff" ? "gatekeepers" : "students"}…`}
                    cellWidths={["76%", "80%", "56%", "52%", "58%", "48%"]}
                  />
                )}
                {!loading && !users.length && (
                  <tr>
                    <td colSpan={6}>
                      <div className="pe-empty-inline">
                        <span className="pe-empty-icon" aria-hidden="true">
                          <svg
                            viewBox="0 0 24 24"
                            width="28"
                            height="28"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                            <circle cx="9" cy="7" r="4" />
                            <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
                          </svg>
                        </span>
                        <strong>
                          No {role === "staff" ? "gatekeepers" : "users"} found
                        </strong>
                        <span>Try another name or email.</span>
                        {(search ||
                          department !== "all" ||
                          status !== "all") && (
                          <button
                            type="button"
                            className="secondary-action"
                            onClick={resetFilters}
                          >
                            Clear filters
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )}
                {!loading &&
                  users.map((u) => (
                    <tr key={u._id}>
                      <td>
                        <div className="admin-dir-person">
                          <span className="admin-dir-avatar" aria-hidden="true">
                            {u.initials || u.name?.slice(0, 2).toUpperCase()}
                          </span>
                          <div>
                            <strong>{u.name}</strong>
                            <small>{u.email}</small>
                          </div>
                        </div>
                      </td>
                      {role === "student" ? (
                        <>
                          <td className="admin-dir-mono">
                            {u.rollNumber || "—"}
                          </td>
                          <td>{u.department || "—"}</td>
                          <td>
                            {u.bookingCount}{" "}
                            {u.bookingCount === 1 ? "booking" : "bookings"}
                          </td>
                        </>
                      ) : (
                        <>
                          <td>{u.department || "—"}</td>
                          <td>
                            {u.assignedGates?.length
                              ? u.assignedGates.join(", ")
                              : "Unassigned"}
                          </td>
                          <td>
                            {u.scanCount} {u.scanCount === 1 ? "scan" : "scans"}
                          </td>
                        </>
                      )}
                      <td>
                        <span
                          className={`admin-pill ${u.suspended ? "admin-pill--red" : "admin-pill--green"}`}
                        >
                          {u.suspended ? "Suspended" : "Active"}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="admin-dir-view-btn"
                          onClick={() => setSelected(u)}
                        >
                          View Profile
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          <footer className="admin-dir-foot">
            {loading ? (
              <Skeleton width={160} height={15} />
            ) : (
              <span>
                Showing {startItem}–{endItem} of {pagination.total}{" "}
                {role === "staff" ? "gatekeepers" : "students"}
              </span>
            )}
            <div className="admin-dir-pager">
              <button
                type="button"
                disabled={pagination.page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </button>
              <button type="button" aria-current="page">
                {pagination.page}
              </button>
              <button
                type="button"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          </footer>
        </section>

        {selected && (
          <div
            className="admin-dir-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="User profile"
            onClick={() => setSelected(null)}
          >
            <div
              className="admin-dir-modal"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="admin-dir-modal-head">
                <div className="admin-dir-person">
                  <span
                    className="admin-dir-avatar admin-dir-avatar--lg"
                    aria-hidden="true"
                  >
                    {selected.initials ||
                      selected.name?.slice(0, 2).toUpperCase()}
                  </span>
                  <div className="admin-dir-modal-identity">
                    <div className="admin-dir-modal-name">
                      <h2>{selected.name}</h2>
                      <span
                        className={`admin-pill ${selected.suspended ? "admin-pill--red" : "admin-pill--green"}`}
                      >
                        {selected.suspended ? "Suspended" : "Active"}
                      </span>
                    </div>
                    <p>{selected.email}</p>
                  </div>
                </div>
                <button
                  type="button"
                  className="admin-dir-close"
                  aria-label="Close"
                  onClick={() => setSelected(null)}
                >
                  ×
                </button>
              </div>
              <dl className="admin-dir-dl">
                <div>
                  <dt>Role</dt>
                  <dd>
                    {selected.role === "staff" ? "Gatekeeper" : "Student"}
                  </dd>
                </div>
                <div>
                  <dt>Department</dt>
                  <dd>{selected.department || "—"}</dd>
                </div>
                {selected.role === "student" ? (
                  <>
                    <div>
                      <dt>Student ID</dt>
                      <dd className="admin-dir-mono">
                        {selected.rollNumber || "—"}
                      </dd>
                    </div>
                    <div>
                      <dt>Total Bookings</dt>
                      <dd>{selected.bookingCount}</dd>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <dt>Assigned Gates</dt>
                      <dd>
                        {selected.assignedGates?.length
                          ? selected.assignedGates.join(", ")
                          : "Unassigned"}
                      </dd>
                    </div>
                    <div>
                      <dt>Scans Completed</dt>
                      <dd>{selected.scanCount}</dd>
                    </div>
                  </>
                )}
                <div>
                  <dt>Phone</dt>
                  <dd>{selected.phone || "—"}</dd>
                </div>
                <div>
                  <dt>Joined</dt>
                  <dd>{fmtJoined(selected.createdAt)}</dd>
                </div>
              </dl>
              <div className="admin-dir-modal-actions">
                <button
                  type="button"
                  className="admin-dir-cancel-btn"
                  onClick={() => setSelected(null)}
                >
                  Close
                </button>
                <button
                  type="button"
                  className={
                    selected.suspended
                      ? "admin-dir-status-btn admin-dir-status-btn--activate"
                      : "admin-dir-status-btn admin-dir-status-btn--suspend"
                  }
                  disabled={busy}
                  onClick={() => toggleSuspended(selected)}
                >
                  {busy ? (
                    <>
                      <ButtonSpinner size={13} /> Updating…
                    </>
                  ) : selected.suspended ? (
                    "Reactivate Account"
                  ) : (
                    "Suspend Account"
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </Layout>
  );
}

export default AdminUsersPage;
