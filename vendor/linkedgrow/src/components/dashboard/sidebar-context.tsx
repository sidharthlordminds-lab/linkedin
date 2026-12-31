"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

type SidebarContextValue = {
  isOpen: boolean;
  isDesktopOpen: boolean;
  toggleDesktop: () => void;
  open: () => void;
  close: () => void;
  toggle: () => void;
};

const SidebarContext = createContext<SidebarContextValue | null>(null);

/**
 * The mobile drawer is opened from the topbar and rendered by the sidebar, and
 * those two are siblings. Rather than lifting the whole chrome into one giant
 * client component, they share this.
 */
export function SidebarProvider({ children }: { children: React.ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [isDesktopOpen, setDesktopOpen] = useState(true);
  useEffect(() => {
    setDesktopOpen(window.localStorage.getItem("cit-linkedin-sidebar") !== "closed");
  }, []);
  const toggleDesktop = useCallback(() => {
    setDesktopOpen((current) => {
      window.localStorage.setItem("cit-linkedin-sidebar", current ? "closed" : "open");
      return !current;
    });
  }, []);

  const open = useCallback(() => setIsOpen(true), []);
  const close = useCallback(() => setIsOpen(false), []);
  const toggle = useCallback(() => setIsOpen((v) => !v), []);

  const value = useMemo(
    () => ({ isOpen, isDesktopOpen, toggleDesktop, open, close, toggle }),
    [isOpen, isDesktopOpen, toggleDesktop, open, close, toggle]
  );

  return (
    <SidebarContext.Provider value={value}>{children}</SidebarContext.Provider>
  );
}

export function useSidebar(): SidebarContextValue {
  const ctx = useContext(SidebarContext);
  if (!ctx) {
    throw new Error("useSidebar must be used inside SidebarProvider");
  }
  return ctx;
}
