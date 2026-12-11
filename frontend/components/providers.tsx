"use client";

import { useEffect, useState, type ReactNode } from "react";
import { AuthProvider } from "@/lib/auth-context";

export function Providers({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<"light" | "dark">("light");

  useEffect(() => {
    const saved = localStorage.getItem("studyos-library-theme");
    const preference =
      saved === "dark" || saved === "light"
        ? saved
        : window.matchMedia("(prefers-color-scheme: dark)").matches
          ? "dark"
          : "light";
    setTheme(preference);
    document.documentElement.dataset.theme = preference;
  }, []);

  function toggleTheme() {
    const next = theme === "light" ? "dark" : "light";
    setTheme(next);
    localStorage.setItem("studyos-library-theme", next);
    document.documentElement.dataset.theme = next;
  }

  return (
    <AuthProvider>
      <div className="app-shell" data-theme={theme}>
        {children}
        <button
          className="theme-toggle"
          type="button"
          aria-label={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
          onClick={toggleTheme}
        >
          {theme === "light" ? "☾" : "☀"}
        </button>
      </div>
    </AuthProvider>
  );
}
