import { collegeEmail } from "../../../../shared/email.mjs";
import { FestivalSelect, FestivalOption } from "../../components/ui/FestivalSelect";
import { canAccessPath, roleHome } from "../../utils/roles";
import React, { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AuthBackdrop } from "../../components/auth/AuthBackdrop";
import { useAuth } from "../../context/AuthContext";
import { ButtonSpinner } from "../../components/ui/Skeleton";

export function AuthPage({ defaultTab = "login" }) {
  const { login, register, emailDomain } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const redirect = params.get("redirect") || "/";

  const [error, setError] = useState("");
  const [tab, setTab] = useState(defaultTab);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showLoginPw, setShowLoginPw] = useState(false);

  const [name, setName] = useState("");
  const [signupEmail, setSignupEmail] = useState("");
  const [rollNumber, setRollNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [department, setDepartment] = useState("CSE");
  const [signupPassword, setSignupPassword] = useState("");
  const [showSignupPw, setShowSignupPw] = useState(false);

  const [submitting, setSubmitting] = useState(false);

  const ruleLength = signupPassword.length >= 8;
  const ruleLetter = /[a-zA-Z]/.test(signupPassword);
  const ruleNumber = /\d/.test(signupPassword);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await login(loginEmail, loginPassword);
      const target = canAccessPath(res.user, redirect)
        ? redirect
        : roleHome(res.user);
      navigate(target, { replace: true });
    } catch (err) {
      setError(err.message || "Login failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignup = async (e) => {
    e.preventDefault();
    setError("");
    if (emailDomain && !collegeEmail(signupEmail, emailDomain)) {
      setError(`Only @${emailDomain} emails are allowed.`);
      return;
    }
    if (!ruleLength || !ruleLetter || !ruleNumber) {
      setError(
        "Password must be 8+ characters with at least one letter and one number.",
      );
      return;
    }
    setSubmitting(true);
    try {
      const res = await register({
        name,
        email: signupEmail,
        phone,
        department,
        rollNumber,
        password: signupPassword,
      });
      const target = canAccessPath(res.user, redirect)
        ? redirect
        : roleHome(res.user);
      navigate(target, { replace: true });
    } catch (err) {
      setError(err.message || "Could not create account.");
    } finally {
      setSubmitting(false);
    }
  };

  const isLogin = tab === "login";

  return (
    <AuthBackdrop titleId="auth-dialog-title">
      <div className="w-full max-w-[420px] mx-auto flex flex-col gap-5">
        <div>
          <h1
            id="auth-dialog-title"
            className="font-headline text-headline-lg mb-2"
          >
            {isLogin ? "Sign in" : "Create account"}
          </h1>
          <p className="text-body-md text-[var(--muted)]">
            {isLogin
              ? "Use your college email to access your event tickets."
              : "Join Elysium ’26 to register for events and get your QR passes."}
          </p>
        </div>
        <div
          className="relative grid grid-cols-2 p-1 rounded bg-[var(--soft)] border border-[var(--rule)]"
          role="tablist"
          aria-label="Authentication mode"
        >
          <div
            aria-hidden="true"
            style={{
              transform: isLogin ? "translateX(0%)" : "translateX(100%)",
              background: "var(--violet, #6238f3)",
              boxShadow: "0 2px 6px rgba(98, 56, 243, 0.3)",
            }}
            className="absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded transition-transform duration-200 ease-out"
          />
          <button
            type="button"
            role="tab"
            aria-selected={isLogin}
            onClick={() => {
              setError("");
              setTab("login");
            }}
            className={`relative z-10 py-2.5 text-center text-label-lg transition-colors duration-150 rounded ${
              isLogin ? "text-white font-bold" : "text-[var(--ink)]"
            }`}
          >
            Log in
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={!isLogin}
            onClick={() => {
              setError("");
              setTab("signup");
            }}
            className={`relative z-10 py-2.5 text-center text-label-lg transition-colors duration-150 rounded ${
              !isLogin ? "text-white font-bold" : "text-[var(--ink)]"
            }`}
          >
            Sign up
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded border border-light-error dark:border-dark-error bg-light-error-container dark:bg-dark-error-container px-3.5 py-2.5 text-body-sm text-light-on-error-container dark:text-dark-on-error-container"
          >
            {error}
          </div>
        )}

        {isLogin ? (
          <form
            className="panel-fade flex flex-col gap-4"
            onSubmit={handleLogin}
          >
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="login-email"
                className="text-[13px] leading-[18px] font-semibold text-light-on-surface dark:text-dark-on-surface"
              >
                College email
              </label>
              <div className="relative flex items-center">
                <span
                  className="material-symbols-outlined absolute left-3.5 text-body-lg text-light-on-surface-variant dark:text-dark-on-surface-variant pointer-events-none"
                  aria-hidden="true"
                >
                  mail
                </span>
                <input
                  id="login-email"
                  type="email"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="Email address"
                  required
                  className="w-full h-12 rounded border border-[var(--rule)] bg-[var(--sheet)] pl-11 pr-3.5 text-body-md text-[var(--ink)] focus:border-[var(--action)] focus:outline-none focus:ring-2 focus:ring-light-primary/30"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="login-password"
                  className="text-[13px] leading-[18px] font-semibold text-light-on-surface dark:text-dark-on-surface"
                >
                  Password
                </label>
              </div>
              <div className="relative flex items-center">
                <span
                  className="material-symbols-outlined absolute left-3.5 text-body-lg text-light-on-surface-variant dark:text-dark-on-surface-variant pointer-events-none"
                  aria-hidden="true"
                >
                  lock
                </span>
                <input
                  id="login-password"
                  type={showLoginPw ? "text" : "password"}
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Enter your password"
                  required
                  className="w-full h-12 rounded border border-[var(--rule)] bg-[var(--sheet)] pl-11 pr-11 text-body-md text-[var(--ink)] focus:border-[var(--action)] focus:outline-none focus:ring-2 focus:ring-light-primary/30"
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPw((v) => !v)}
                  aria-label={showLoginPw ? "Hide password" : "Show password"}
                  className="absolute right-3 w-8 h-8 rounded flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
                >
                  <span
                    className="material-symbols-outlined text-body-lg"
                    aria-hidden="true"
                  >
                    {showLoginPw ? "visibility_off" : "visibility"}
                  </span>
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="auth-login-submit fest-btn-primary w-full h-12 mt-1 text-label-lg transition-transform duration-150 hover:-translate-y-0.5 disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <ButtonSpinner size={14} /> Signing in...
                </>
              ) : (
                "Log in"
              )}
            </button>
          </form>
        ) : (
          <form
            className="panel-fade flex flex-col gap-3.5"
            onSubmit={handleSignup}
          >
            <div className="flex flex-col gap-1">
              <label
                htmlFor="signup-name"
                className="text-[13px] leading-[18px] font-semibold text-light-on-surface dark:text-dark-on-surface"
              >
                Full name
              </label>
              <div className="relative flex items-center">
                <span
                  className="material-symbols-outlined absolute left-3.5 text-body-lg text-light-on-surface-variant dark:text-dark-on-surface-variant pointer-events-none"
                  aria-hidden="true"
                >
                  person
                </span>
                <input
                  id="signup-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Aarav Kulkarni"
                  required
                  className="w-full h-12 rounded border border-[var(--rule)] bg-[var(--sheet)] pl-11 pr-3.5 text-body-md text-[var(--ink)] focus:border-[var(--action)] focus:outline-none focus:ring-2 focus:ring-light-primary/30"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label
                htmlFor="signup-email"
                className="text-[13px] leading-[18px] font-semibold text-light-on-surface dark:text-dark-on-surface"
              >
                College email
              </label>
              <div className="relative flex items-center">
                <span
                  className="material-symbols-outlined absolute left-3.5 text-body-lg text-light-on-surface-variant dark:text-dark-on-surface-variant pointer-events-none"
                  aria-hidden="true"
                >
                  mail
                </span>
                <input
                  id="signup-email"
                  type="email"
                  value={signupEmail}
                  onChange={(e) => setSignupEmail(e.target.value)}
                  placeholder="College email"
                  required
                  className="w-full h-12 rounded border border-[var(--rule)] bg-[var(--sheet)] pl-11 pr-3.5 text-body-md text-[var(--ink)] focus:border-[var(--action)] focus:outline-none focus:ring-2 focus:ring-light-primary/30"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="signup-phone"
                  className="text-[13px] leading-[18px] font-semibold text-light-on-surface dark:text-dark-on-surface"
                >
                  Phone
                </label>
                <div className="relative flex items-center">
                  <span
                    className="material-symbols-outlined absolute left-3.5 text-body-lg text-light-on-surface-variant dark:text-dark-on-surface-variant pointer-events-none"
                    aria-hidden="true"
                  >
                    call
                  </span>
                  <input
                    id="signup-phone"
                    type="tel"
                    inputMode="numeric"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="9876543210"
                    required
                    className="w-full h-12 rounded border border-[var(--rule)] bg-[var(--sheet)] pl-11 pr-3 font-mono text-[14px] text-[var(--ink)] focus:border-[var(--action)] focus:outline-none focus:ring-2 focus:ring-light-primary/30"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="signup-roll"
                  className="text-[13px] leading-[18px] font-semibold text-light-on-surface dark:text-dark-on-surface"
                >
                  Roll number
                </label>
                <input
                  id="signup-roll"
                  value={rollNumber}
                  maxLength={40}
                  required
                  placeholder="60"
                  onChange={(e) => setRollNumber(e.target.value)}
                  className="w-full h-12 rounded border bg-[var(--sheet)] border-[var(--rule)] px-3 font-mono text-[14px] text-[var(--ink)] focus:border-[var(--action)] focus:outline-none focus:ring-2 focus:ring-light-primary/30"
                />
              </div>
              <div className="flex flex-col gap-1 sm:col-span-2">
                <label
                  htmlFor="signup-dept"
                  className="text-[13px] leading-[18px] font-semibold text-light-on-surface dark:text-dark-on-surface"
                >
                  Department
                </label>
                <div className="relative flex items-center">
                  <span
                    className="material-symbols-outlined absolute left-3.5 text-body-lg text-light-on-surface-variant dark:text-dark-on-surface-variant pointer-events-none"
                    aria-hidden="true"
                  >
                    school
                  </span>
                  <FestivalSelect
                    id="signup-dept"
                    value={department}
                    onValueChange={(value) => setDepartment(value)}
                    className="w-full h-12 pl-11"
                  >
                    <FestivalOption value="CSE">CSE</FestivalOption>
                    <FestivalOption value="ECE">ECE</FestivalOption>
                    <FestivalOption value="IT">IT</FestivalOption>
                    <FestivalOption value="Mechanical">
                      Mechanical
                    </FestivalOption>
                    <FestivalOption value="Civil">Civil</FestivalOption>
                    <FestivalOption value="EEE">EEE</FestivalOption>
                  </FestivalSelect>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="signup-password"
                className="text-[13px] leading-[18px] font-semibold text-light-on-surface dark:text-dark-on-surface"
              >
                Password
              </label>
              <div className="relative flex items-center">
                <span
                  className="material-symbols-outlined absolute left-3.5 text-body-lg text-light-on-surface-variant dark:text-dark-on-surface-variant pointer-events-none"
                  aria-hidden="true"
                >
                  lock
                </span>
                <input
                  id="signup-password"
                  type={showSignupPw ? "text" : "password"}
                  value={signupPassword}
                  onChange={(e) => setSignupPassword(e.target.value)}
                  placeholder="Create a password"
                  required
                  className="w-full h-12 rounded border border-[var(--rule)] bg-[var(--sheet)] pl-11 pr-11 text-body-md text-[var(--ink)] focus:border-[var(--action)] focus:outline-none focus:ring-2 focus:ring-light-primary/30"
                />
                <button
                  type="button"
                  onClick={() => setShowSignupPw((v) => !v)}
                  aria-label={showSignupPw ? "Hide password" : "Show password"}
                  className="absolute right-3 w-8 h-8 rounded flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant"
                >
                  <span
                    className="material-symbols-outlined text-body-lg"
                    aria-hidden="true"
                  >
                    {showSignupPw ? "visibility_off" : "visibility"}
                  </span>
                </button>
              </div>

              <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 text-[13px] leading-[18px]">
                {[
                  { ok: ruleLength, label: "8+ characters" },
                  { ok: ruleLetter, label: "A letter" },
                  { ok: ruleNumber, label: "A number" },
                ].map((r) => (
                  <li
                    key={r.label}
                    className={`flex items-center gap-1 ${
                      r.ok
                        ? "text-light-success dark:text-dark-success"
                        : "text-light-on-surface-variant dark:text-dark-on-surface-variant"
                    }`}
                  >
                    <span
                      className="material-symbols-outlined text-[16px]"
                      aria-hidden="true"
                    >
                      {r.ok ? "check_circle" : "radio_button_unchecked"}
                    </span>
                    <span>{r.label}</span>
                  </li>
                ))}
              </ul>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="fest-btn-primary w-full h-12 mt-1 text-label-lg transition-transform duration-150 hover:-translate-y-0.5 disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <ButtonSpinner size={14} /> Creating account...
                </>
              ) : (
                "Create account"
              )}
            </button>
          </form>
        )}
      </div>
    </AuthBackdrop>
  );
}
