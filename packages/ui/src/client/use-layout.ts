import { useEffect, useState } from "react";
import { parseLayout, type Layout } from "./layout.js";

export type ChangeLayout = (change: (layout: Layout) => Layout) => void;

/** The arrangement of the board of one project, shared by its open pages. */
export function useLayout(project: string): readonly [Layout, ChangeLayout] {
  const key = `kydrix-ui-layout:${project}`;
  const [layout, setLayout] = useState(() => parseLayout(window.localStorage.getItem(key)));
  useEffect(() => {
    const follow = (event: StorageEvent): void => {
      if (event.key === key) setLayout(parseLayout(event.newValue));
    };
    window.addEventListener("storage", follow);
    return () => {
      window.removeEventListener("storage", follow);
    };
  }, [key]);
  const change: ChangeLayout = (apply) => {
    // From the browser and not from the screen, so two changes in a row are both kept.
    const next = apply(parseLayout(window.localStorage.getItem(key)));
    window.localStorage.setItem(key, JSON.stringify(next));
    setLayout(next);
  };
  return [layout, change];
}
