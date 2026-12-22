"use client";

import { CalendarCheck2, ExternalLink, Globe, Moon, Sun } from "lucide-react";
import Link from "next/link";
import { useUiStore } from "./providers";

interface TopBarProps {
  mode: "admin" | "public";
  businessName: string;
  businessSlug: string;
}

export function TopBar({ mode, businessName, businessSlug }: TopBarProps) {
  const locale = useUiStore((s) => s.locale);
  const theme = useUiStore((s) => s.theme);
  const toggleLocale = useUiStore((s) => s.toggleLocale);
  const toggleTheme = useUiStore((s) => s.toggleTheme);

  return (
    <header className="sticky top-0 z-30 border-b border-zinc-200/80 bg-white/85 backdrop-blur-md dark:border-zinc-800/80 dark:bg-[#09090b]/85">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-zinc-900 dark:text-zinc-100"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm shadow-indigo-500/30">
              <CalendarCheck2 className="h-5 w-5" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold tracking-tight sm:text-base">
                  TurnoPulse
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                  <span className="status-live-dot rounded-full bg-emerald-500" />
                  {locale === "es" ? "En vivo" : "Live"}
                </span>
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {businessName}
              </p>
            </div>
          </Link>
        </div>

        <div className="flex items-center gap-2">
          {mode === "admin" ? (
            <>
              <Link
                href="/api/docs"
                target="_blank"
                rel="noreferrer"
                className="hidden items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-600 transition hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900 md:inline-flex"
              >
                API Docs
              </Link>
              <Link
                href={`/b/${businessSlug}`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-500"
              >
                <span>
                  {locale === "es" ? "Enlace Público" : "Public Booking"}
                </span>
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </>
          ) : (
            <Link
              href="/demo"
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-900"
            >
              {locale === "es" ? "Panel Admin" : "Admin Panel"}
            </Link>
          )}

          <button
            type="button"
            onClick={toggleLocale}
            aria-label="Toggle language"
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-900"
          >
            <Globe className="h-3.5 w-3.5" />
            <span>{locale.toUpperCase()}</span>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle color theme"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-900"
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
