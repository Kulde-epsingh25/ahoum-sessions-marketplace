import React, { createContext, useContext, useEffect, useState } from "react";
import { apiFetch, refreshAccessToken, registerAuthListener, setAccessToken } from "../api/client";
import type { UserProfile } from "../api/types";

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  setSession: (token: string, user: UserProfile) => void;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  setSession: () => {},
  logout: async () => {},
  refreshProfile: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    registerAuthListener(setUser);
    refreshAccessToken().finally(() => setLoading(false));
  }, []);

  const setSession = (token: string, u: UserProfile) => {
    setAccessToken(token);
    setUser(u);
  };

  const logout = async () => {
    try {
      await apiFetch("/api/auth/logout", { method: "POST", retryOn401: false });
    } finally {
      setAccessToken(null);
      setUser(null);
    }
  };

  const refreshProfile = async () => {
    const u = await apiFetch<UserProfile>("/api/me");
    setUser(u);
  };

  return (
    <AuthContext.Provider value={{ user, loading, setSession, logout, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
