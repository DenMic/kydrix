import type { ReactElement } from "react";
import type { Status } from "../board.js";
import { STATUS_NAMES, StatusDot } from "./status-dot.js";
import { useTheme } from "./use-theme.js";

export type View = "phases" | "requirements";

const VIEWS: readonly (readonly [View, string])[] = [
  ["phases", "Phases"],
  ["requirements", "Requirements"],
];
const LEGEND: readonly Status[] = ["green", "yellow", "red", "grey"];

type Props = {
  readonly project: string;
  readonly view: View;
  readonly onView: (view: View) => void;
};

export function TopBar({ project, view, onView }: Props): ReactElement {
  const [theme, toggleTheme] = useTheme();
  return (
    <header className="top-bar">
      <img src="./logo.png" alt="Kydrix" width="32" height="30" />
      <h1>{project}</h1>
      <div className="segments" role="group" aria-label="View">
        {VIEWS.map(([name, label]) => (
          <button
            key={name}
            type="button"
            aria-pressed={view === name}
            onClick={() => {
              onView(name);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <ul className="legend" aria-label="Colors">
        {LEGEND.map((status) => (
          <li key={status}>
            <StatusDot status={status} />
            {STATUS_NAMES[status]}
          </li>
        ))}
      </ul>
      <button type="button" className="outlined" onClick={toggleTheme}>
        {theme === "dark" ? "Light theme" : "Dark theme"}
      </button>
    </header>
  );
}
