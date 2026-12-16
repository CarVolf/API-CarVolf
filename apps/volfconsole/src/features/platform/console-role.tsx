"use client";

import { createContext, useContext } from "react";

/** Whether the signed-in console user is a Super Admin, for UI that offers Super Admin overrides. The server re-checks. */
const SuperAdminContext = createContext(false);

export function SuperAdminProvider({ value, children }: { value: boolean; children: React.ReactNode }) {
  return <SuperAdminContext value={value}>{children}</SuperAdminContext>;
}

export const useIsSuperAdmin = () => useContext(SuperAdminContext);
