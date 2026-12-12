"use client";
import { Moon, Sun } from "lucide-react";
import { useEffect, useSyncExternalStore } from "react";

const themeKey = "alamut-theme";
const themeChanged = "alamut:theme-changed";

function readDarkTheme() {
  return localStorage.getItem(themeKey) === "dark";
}

function subscribe(onChange: () => void) {
  window.addEventListener(themeChanged, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(themeChanged, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function useDarkTheme() {
  return useSyncExternalStore(subscribe, readDarkTheme, () => false);
}

export function usePanelTheme() {
  const dark = useDarkTheme();
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [dark]);
  return dark;
}

export default function ThemeToggle() {
  const dark = useDarkTheme();
  const label = dark ? "تغییر به حالت روشن" : "تغییر به حالت تیره";
  return (
    <button
      type="button"
      className="icon-btn"
      aria-label={label}
      title={label}
      onClick={() => {
        localStorage.setItem(themeKey, readDarkTheme() ? "light" : "dark");
        window.dispatchEvent(new Event(themeChanged));
      }}
    >
      {dark ? <Sun size={20} aria-hidden="true" /> : <Moon size={20} aria-hidden="true" />}
    </button>
  );
}
