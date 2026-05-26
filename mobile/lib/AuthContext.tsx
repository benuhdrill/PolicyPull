import React, { createContext, useContext, useEffect, useState } from "react";
import { getStoredToken, getStoredUser, logout as authLogout, AuthUser } from "./auth";

interface AuthContextValue {
  token: string | null;
  user: AuthUser | null;
  isLoading: boolean;
  setAuth: (token: string, user: AuthUser) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  token: null, user: null, isLoading: true,
  setAuth: () => {}, logout: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser]   = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    Promise.all([getStoredToken(), getStoredUser()]).then(([t, u]) => {
      setToken(t);
      setUser(u);
      setIsLoading(false);
    });
  }, []);

  function setAuth(t: string, u: AuthUser) {
    setToken(t);
    setUser(u);
  }

  async function logout() {
    await authLogout();
    setToken(null);
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ token, user, isLoading, setAuth, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
