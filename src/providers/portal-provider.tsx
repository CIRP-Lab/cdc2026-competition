"use client";

import { createContext, useContext, useState, useSyncExternalStore, type ReactNode } from "react";
import type { PortalService } from "@/services/portal/contracts";
import { createMockPortalService } from "@/services/portal/mock-service";

const PortalContext = createContext<PortalService | null>(null);

export function PortalProvider({ children }: { children: ReactNode }) {
  // One instance per root layout/browser runtime. Never create a module-level store.
  const [service] = useState(createMockPortalService);
  return <PortalContext.Provider value={service}>{children}</PortalContext.Provider>;
}

export function usePortal() {
  const service = useContext(PortalContext);
  if (!service) throw new Error("Portal components require the enabled demo provider.");
  const session = useSyncExternalStore(service.subscribe, service.getSession, service.getSession);
  return { service, session };
}
