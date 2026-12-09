import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { ThemePreference } from "@/types";
import { useAuth } from "./AuthContext";
import { updateMyProfile } from "@/services/profiles";

interface ThemeState {
  theme: ThemePreference;
  resolved: "light" | "dark";
  setTheme: (theme: ThemePreference) => void;
  toggle: () => void;
}

const ThemeContext = createContext<ThemeState | null>(null);
const STORAGE_KEY = "endostory-theme"; // simple cache d'affichage ; la préférence est stockée dans le profil

function readCached(): ThemePreference {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v === "light" || v === "dark" || v === "system" ? v : "system";
  } catch {
    return "system";
  }
}

function systemPrefersDark() {
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const { profile } = useAuth();
  const [theme, setThemeState] = useState<ThemePreference>(readCached);
  const [systemDark, setSystemDark] = useState(systemPrefersDark);

  useEffect(() => {
    if (profile?.theme) setThemeState(profile.theme);
  }, [profile?.theme]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => setSystemDark(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const resolved: "light" | "dark" = theme === "system" ? (systemDark ? "dark" : "light") : theme;

  useEffect(() => {
    document.documentElement.classList.toggle("dark", resolved === "dark");
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      /* stockage indisponible : sans conséquence */
    }
  }, [resolved, theme]);

  const setTheme = useCallback(
    (next: ThemePreference) => {
      setThemeState(next);
      if (profile) void updateMyProfile(profile.id, { theme: next }).catch(() => undefined);
    },
    [profile],
  );

  const toggle = useCallback(() => setTheme(resolved === "dark" ? "light" : "dark"), [resolved, setTheme]);

  return <ThemeContext.Provider value={{ theme, resolved, setTheme, toggle }}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeState {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme doit être utilisé dans <ThemeProvider>");
  return ctx;
}
