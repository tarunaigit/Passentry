import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useCallback,
} from "react";
import { apiFetch } from "../api/client";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [config, setConfig] = useState({});
  useEffect(() => {
    apiFetch("/api/health")
      .then(setConfig)
      .catch(() => {});
  }, []);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const sessionRevision = useRef(0);

  const refreshUser = useCallback(async () => {
    const revision = ++sessionRevision.current;
    try {
      const data = await apiFetch("/api/auth/me");
      if (revision !== sessionRevision.current) return null;
      localStorage.setItem("passentry_profile", JSON.stringify(data.user));
      setUser(data.user);
      return data.user;
    } catch (err) {
      if (revision !== sessionRevision.current) return null;
      if (!navigator.onLine || err instanceof TypeError) {
        const cached = JSON.parse(
          localStorage.getItem("passentry_profile") || "null",
        );
        setUser(cached);
        return cached;
      }
      localStorage.removeItem("passentry_cached_tickets");
      localStorage.removeItem("passentry_profile");
      setUser(null);
      return null;
    } finally {
      if (revision === sessionRevision.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    localStorage.removeItem("passentry_token");
    refreshUser();
  }, [refreshUser]);

  // Keep auth synchronized across open browser tabs
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === "passentry_profile") refreshUser();
    };
    window.addEventListener("online", refreshUser);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("online", refreshUser);
      window.removeEventListener("storage", onStorage);
    };
  }, [refreshUser]);

  function updateSession(account) {
    sessionRevision.current++;
    localStorage.removeItem("passentry_cached_tickets");
    if (account)
      localStorage.setItem("passentry_profile", JSON.stringify(account));
    else localStorage.removeItem("passentry_profile");
    setUser(account);
    setLoading(false);
  }

  const login = async (email, password) => {
    const data = await apiFetch("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    updateSession(data.user);
    return data;
  };

  const register = async (payload) => {
    const data = await apiFetch("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    updateSession(data.user);
    return data;
  };

  const logout = async () => {
    localStorage.removeItem("passentry_token");
    await apiFetch("/api/auth/logout", { method: "POST" });
    updateSession(null);
  };

  return (
    <AuthContext.Provider
      value={{
        emailDomain: config.allowedEmailDomain,
        user,
        setUser,
        loading,
        login,
        register,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
