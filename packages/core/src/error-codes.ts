import { z } from "zod";

/** Closed registry of error codes, so skills and the visual suite can react without parsing text. */
export const ERROR_CODES = {
  USAGE_INVALID: "The command line is not valid.",
  INIT_TARGET_NOT_EMPTY: "The folder already contains something that is not a supported project.",
  INIT_ALREADY_DONE: "The folder is already a Kydrix project.",
  CONFIG_NOT_FOUND: "The project has no kydrix.config.ts.",
  CONFIG_INVALID: "The configuration file is not valid.",
  INTERNAL_ERROR: "Kydrix stopped because of an unexpected error.",
  STATE_NOT_FOUND: "The project has no .kydrix/state.json.",
  STATE_INVALID: "The state file does not follow its schema.",
  STATE_LOCKED: "Another command is working on the project.",
  EVENT_INVALID: "A line of the event log does not follow its schema.",
  EVENT_TOO_LARGE: "An event exceeds the size limit of a log line.",
  DOCS_INVALID_ID: "A requirement identifier has the wrong format.",
  DOCS_DUPLICATE_ID: "Two requirements share the same identifier.",
  DOCS_ID_CHANGED: "A requirement identifier was reused or renumbered.",
  DOCS_MISSING_CRITERION: "A requirement has no acceptance criteria.",
  DOCS_UNKNOWN_TERM: "A term is not in the lexicon.",
  DOCS_UNKNOWN_PAGE: "A page is not in the page map.",
  TDL_SYNTAX: "A line does not follow the grammar.",
  TDL_INVALID_ID: "A test identifier has the wrong format.",
  TDL_DUPLICATE_ID: "Two tests share the same identifier.",
  TDL_UNKNOWN_REQUIREMENT: "A test covers a requirement that does not exist.",
  TDL_UNKNOWN_CRITERION: "A test covers a criterion that does not exist.",
  TDL_UNKNOWN_TERM: "A test uses a term that is not in the lexicon.",
  TDL_UNKNOWN_VERB: "A step does not match any verb.",
  TDL_AMBIGUOUS_PHRASE: "A step matches more than one verb.",
  TDL_UNCOVERED_CRITERION: "An acceptance criterion has no test.",
  TDL_CHANGED_AFTER_CONFIRM: "A test changed after it was confirmed.",
  TDL_NOT_RED: "A test passes before development.",
  BUILD_UNKNOWN_TERM: "A data-kydrix value is not in the lexicon.",
  BUILD_MISSING_IMPLEMENTS: "A file in app/ does not declare the requirements it implements.",
  BUILD_MISSING_PAGE: "A page of the lexicon has no file.",
  BUILD_FAILED: "Vite could not build the app.",
  RUN_ASSERTION_FAILED: "A verification step is false.",
  RUN_MISSING_ELEMENT: "No element has the expected data-kydrix value.",
  RUN_FLAKY: "A test both failed and passed.",
  RUN_APP_NOT_STARTED: "The app did not start.",
} as const;

export type ErrorCode = keyof typeof ERROR_CODES;

export const errorCodeSchema = z.enum(Object.keys(ERROR_CODES) as [ErrorCode, ...ErrorCode[]]);
