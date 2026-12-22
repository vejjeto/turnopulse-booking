"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type ReactNode, useEffect, useState } from "react";
import { create } from "zustand";

export type Locale = "es" | "en";
export type ThemeMode = "dark" | "light";

interface UiState {
  locale: Locale;
  theme: ThemeMode;
  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
}

export const useUiStore = create<UiState>((set) => ({
  locale: "es",
  theme: "dark",
  setLocale: (locale) => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem("turnopulse-locale", locale);
    }
    set({ locale });
  },
  toggleLocale: () =>
    set((state) => {
      const next: Locale = state.locale === "es" ? "en" : "es";
      if (typeof window !== "undefined") {
        window.localStorage.setItem("turnopulse-locale", next);
      }
      return { locale: next };
    }),
  setTheme: (theme) => {
    if (typeof document !== "undefined") {
      document.documentElement.classList.toggle("dark", theme === "dark");
    }
    if (typeof window !== "undefined") {
      window.localStorage.setItem("turnopulse-theme", theme);
    }
    set({ theme });
  },
  toggleTheme: () =>
    set((state) => {
      const next: ThemeMode = state.theme === "dark" ? "light" : "dark";
      if (typeof document !== "undefined") {
        document.documentElement.classList.toggle("dark", next === "dark");
      }
      if (typeof window !== "undefined") {
        window.localStorage.setItem("turnopulse-theme", next);
      }
      return { theme: next };
    }),
}));

export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 10_000,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  const setTheme = useUiStore((s) => s.setTheme);
  const setLocale = useUiStore((s) => s.setLocale);

  useEffect(() => {
    const storedTheme = window.localStorage.getItem("turnopulse-theme");
    if (storedTheme === "light" || storedTheme === "dark") {
      setTheme(storedTheme);
    } else {
      setTheme(
        document.documentElement.classList.contains("dark") ? "dark" : "light",
      );
    }
    const storedLocale = window.localStorage.getItem("turnopulse-locale");
    if (storedLocale === "es" || storedLocale === "en") {
      setLocale(storedLocale);
    }
  }, [setLocale, setTheme]);

  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}
