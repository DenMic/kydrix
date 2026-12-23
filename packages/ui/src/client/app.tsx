import { useCallback, useState, type ReactElement } from "react";
import type { Board, BoardRequirement } from "../board.js";
import { Canvas } from "./canvas.js";
import { ChatPanel } from "./chat-panel.js";
import { CommandResult } from "./command-result.js";
import { Details } from "./details.js";
import { History } from "./history.js";
import { MainArea } from "./main-area.js";
import { ReopenDialog } from "./reopen-dialog.js";
import { TopBar, type View } from "./top-bar.js";
import { useBoard, type Connection } from "./use-board.js";
import { ChatContext, useChatControls } from "./use-chat.js";
import { CommandsContext, useCommandRunner } from "./use-commands.js";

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

type Chosen = readonly [BoardRequirement | undefined, (id: string) => void, () => void];

/** A requirement picked by a person, always as it is on the last board. */
function useChosen({ requirements }: Board): Chosen {
  const [chosen, choose] = useState<string>();
  const clear = useCallback(() => {
    choose(undefined);
  }, []);
  return [requirements.find(({ id }) => id === chosen), choose, clear];
}

function Screen({ board, connection, token }: ScreenProps): ReactElement {
  const [view, setView] = useState<View>("phases");
  const [requirement, open, close] = useChosen(board);
  const [toReopen, askToReopen, stopAsking] = useChosen(board);
  return (
    <div className="app">
      <TopBar project={board.project} view={view} onView={setView} />
      <Notice {...connection} />
      <CommandResult />
      <MainArea>
        <Canvas
          board={board}
          view={view}
          selected={requirement?.id}
          onOpen={open}
          onReopen={askToReopen}
        />
        {requirement !== undefined && (
          <Details
            key={requirement.id}
            requirement={requirement}
            history={board.history}
            token={token}
            onReopen={askToReopen}
            onClose={close}
          />
        )}
        <ChatPanel board={board} onOpen={open} />
      </MainArea>
      <History history={board.history} damagedLines={board.damagedLines} />
      <ReopenDialog requirement={toReopen} onClose={stopAsking} />
    </div>
  );
}

/** Shows the last board received, or why there is none. */
export function App({ token }: { readonly token: string }): ReactElement {
  const [connection, chat] = useBoard(token);
  const commands = useCommandRunner(token);
  const controls = useChatControls(token, chat);
  const { board } = connection;
  if (board === undefined) return <Notice {...connection} />;
  return (
    <CommandsContext value={commands}>
      <ChatContext value={controls}>
        <Screen board={board} connection={connection} token={token} />
      </ChatContext>
    </CommandsContext>
  );
}
