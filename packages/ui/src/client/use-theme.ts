import { useEffect, useState } from "react";

export type Theme = "dark" | "light";

const STORAGE_KEY = "kydrix-ui-theme";
const PREFERS_LIGHT = "(prefers-color-scheme: light)";

function savedTheme(): Theme | undefined {
  const saved = window.localStorage.getItem(STORAGE_KEY);
  return saved === "dark" || saved === "light" ? saved : undefined;
}

/** Follows the system until the person chooses. */
export function useTheme(): readonly [Theme, () => void] {
  const [chosen, setChosen] = useState(savedTheme);
  const [isSystemLight, setIsSystemLight] = useState(
    () => window.matchMedia(PREFERS_LIGHT).matches,
  );
  useEffect(() => {
    const query = window.matchMedia(PREFERS_LIGHT);
    const follow = (): void => {
      setIsSystemLight(query.matches);
    };
    query.addEventListener("change", follow);
    return () => {
      query.removeEventListener("change", follow);
    };
  }, []);
  const theme = chosen ?? (isSystemLight ? "light" : "dark");
  useEffect(() => {
    document.documentElement.dataset["theme"] = theme;
  }, [theme]);
  const toggle = (): void => {
    const next = theme === "dark" ? "light" : "dark";
    window.localStorage.setItem(STORAGE_KEY, next);
    setChosen(next);
  };
  return [theme, toggle];
}
