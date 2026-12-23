import { useCallback, useState, type ReactElement } from "react";
import type { Board } from "../board.js";
import { Details } from "./details.js";
import { History } from "./history.js";
import { NextStep } from "./next-step.js";
import { PhasesView } from "./phases-view.js";
import { RequirementsView } from "./requirements-view.js";
import { TopBar, type View } from "./top-bar.js";
import { useBoard, type Connection } from "./use-board.js";

function Notice({ problem, isConnected }: Connection): ReactElement | null {
  if (!isConnected) {
    return (
      <div role="alert" className="notice">
        <strong>The board is not connected.</strong>
        <span>
          Run <code>npx kydrix ui</code> again in the project folder, and use the address it prints.
        </span>
      </div>
    );
  }
  if (problem === undefined) return null;
  return (
    <div role="alert" className="notice">
      <strong>{problem.message}</strong>
      <span>{problem.hint}</span>
      <code>{problem.file}</code>
    </div>
  );
}

type ScreenProps = {
  readonly board: Board;
  readonly connection: Connection;
  readonly token: string;
};

function Screen({ board, connection, token }: ScreenProps): ReactElement {
  const [view, setView] = useState<View>("phases");
  const [selected, setSelected] = useState<string>();
  const close = useCallback(() => {
    setSelected(undefined);
  }, []);
  const requirement = board.requirements.find(({ id }) => id === selected);
  const ofBoard = { board, selected: requirement?.id, onOpen: setSelected };
  return (
    <div className="app">
      <TopBar project={board.project} view={view} onView={setView} />
      <Notice {...connection} />
      <main>
        <div className="board">
          <NextStep {...ofBoard} />
          {view === "phases" ? <PhasesView {...ofBoard} /> : <RequirementsView {...ofBoard} />}
        </div>
        {requirement !== undefined && (
          <Details
            key={requirement.id}
            requirement={requirement}
            history={board.history}
            token={token}
            onClose={close}
          />
        )}
      </main>
      <History history={board.history} damagedLines={board.damagedLines} />
    </div>
  );
}

/** Shows the last board received, or why there is none. */
export function App({ token }: { readonly token: string }): ReactElement {
  const connection = useBoard(token);
  const { board } = connection;
  if (board === undefined) return <Notice {...connection} />;
  return <Screen board={board} connection={connection} token={token} />;
}
