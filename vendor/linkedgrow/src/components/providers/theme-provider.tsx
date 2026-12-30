"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";
import { ReactNode } from "react";

interface Props {
  children: ReactNode;
  integrated?: boolean;
}

export function ThemeProvider({ children, integrated = false }: Props) {
  return (
    <NextThemesProvider
      attribute="class"
      storageKey={integrated ? "sellbird-theme" : "theme"}
      defaultTheme="system"
      enableSystem
      enableColorScheme
      disableTransitionOnChange
    >
      {children}
    </NextThemesProvider>
  );
}
