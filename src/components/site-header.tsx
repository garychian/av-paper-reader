"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { THEME_STORAGE_KEY } from "@/lib/prefs";
import { papers } from "@/lib/papers";

const THEME_EVENT = "driving-paper-theme-change";

function subscribeTheme(onStoreChange: () => void) {
  window.addEventListener(THEME_EVENT, onStoreChange);
  return () => window.removeEventListener(THEME_EVENT, onStoreChange);
}

function readTheme() {
  return document.documentElement.classList.contains("dark");
}

export function SiteHeader() {
  const dark = useSyncExternalStore(subscribeTheme, readTheme, () => false);

  function toggleTheme() {
    const next = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem(THEME_STORAGE_KEY, next ? "dark" : "light");
    window.dispatchEvent(new Event(THEME_EVENT));
  }

  return (
    <header className="sticky top-0 z-30 border-b border-border/80 bg-background/90 backdrop-blur">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-card focus:px-3 focus:py-2"
      >
        跳到正文
      </a>
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link href="/" className="min-w-0">
          <span className="font-serif text-lg leading-none font-semibold tracking-tight">自动驾驶论文阅读</span>
          <span className="mt-1 block text-xs text-muted-foreground">本地阅读 {papers.length} 篇论文</span>
        </Link>
        <div className="flex shrink-0 items-center gap-2">
          <Link href="/topics" className="rounded-lg px-2 py-2 text-sm font-medium hover:bg-muted">主题图谱</Link>
          <Button variant="ghost" size="sm" onClick={toggleTheme} aria-pressed={dark}>
            {dark ? "浅色" : "深色"}
          </Button>
        </div>
      </div>
    </header>
  );
}
