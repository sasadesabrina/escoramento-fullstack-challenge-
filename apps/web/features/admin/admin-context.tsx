"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

interface AdminContextValue {
  key: string | null;
  login: (key: string) => void;
  logout: () => void;
}

const AdminContext = createContext<AdminContextValue | null>(null);

export function AdminProvider({ children }: { children: ReactNode }) {
  const [key, setKey] = useState<string | null>(null);
  const value = useMemo(() => ({
    key,
    login: (nextKey: string) => setKey(nextKey),
    logout: () => setKey(null)
  }), [key]);

  return <AdminContext.Provider value={value}>{children}</AdminContext.Provider>;
}

export function useAdmin() {
  const context = useContext(AdminContext);
  if (!context) throw new Error("useAdmin deve ser usado dentro de AdminProvider");
  return context;
}
