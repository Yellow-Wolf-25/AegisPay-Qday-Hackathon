"use client";

import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "aegispay-theme-v4";
const EVENT_NAME = "aegispay-theme-sync";

export function useTheme() {
  const [darkMode, setDarkMode] = useState<boolean>(false);

  useEffect(() => {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    const initialDark = saved === "dark";
    document.documentElement.classList.toggle("dark", initialDark);
    setDarkMode(initialDark);

    const onSync = (e: Event) => {
      const next = (e as CustomEvent<boolean>).detail;
      setDarkMode(next);
    };
    window.addEventListener(EVENT_NAME, onSync);
    return () => window.removeEventListener(EVENT_NAME, onSync);
  }, []);

  const toggleTheme = useCallback(() => {
    setDarkMode((prev) => {
      const next = !prev;
      if (typeof window !== "undefined") {
        document.documentElement.classList.toggle("dark", next);
        window.localStorage.setItem(STORAGE_KEY, next ? "dark" : "light");
        window.dispatchEvent(new CustomEvent<boolean>(EVENT_NAME, { detail: next }));
      }
      return next;
    });
  }, []);

  return { darkMode, toggleTheme };
}
