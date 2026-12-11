"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { apiRequest, clearToken, getMe, getToken, saveToken } from "./api";
import type { User } from "./types";

interface AuthContextValue {
  user: User | null;
  token: string | null;
  loading: boolean;
  acceptSession: (token: string, user?: User) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);
    
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const existing = getToken();
    if (!existing) {
      setLoading(false);
      return () => {
        active = false;
      };
    }

    setToken(existing);
    getMe(existing)
      .then((authenticatedUser) => {
        if (active) setUser(authenticatedUser);
      })
      .catch(() => {
        if (active) {
          clearToken();
          setToken(null);
          setUser(null);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const acceptSession = useCallback(async (newToken: string, returnedUser?: User) => {
    saveToken(newToken);
    setToken(newToken);
    setUser(returnedUser ?? (await getMe(newToken)));
  }, []);

  const logout = useCallback(async () => {
    const currentToken = getToken();
    clearToken();
    setToken(null);
    setUser(null);
    if (currentToken) {
      await apiRequest("/auth/logout", {
        method: "POST",
        token: currentToken,
        skipAuthRedirect: true,
      }).catch(() => undefined);
    }
  }, []);

  const value = useMemo(
    () => ({ user, token, loading, acceptSession, logout }),
    [user, token, loading, acceptSession, logout],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used within AuthProvider");
  return value;
}
