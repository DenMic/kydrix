/** Lexicon, requirements, state, events and gates. No browser dependency. */
export { BROWSERS, configSchema, type KydrixConfig, type KydrixSettings } from "./config.js";
export {
  confirmationsSchema,
  NO_CONFIRMATIONS,
  type Confirmations,
} from "./confirmations-schema.js";
export { closest } from "./docs/closest.js";
export { checkDocs, type CheckOptions } from "./docs/check-docs.js";
export { findTerm, type Term, type TermType } from "./docs/lexicon.js";
export { blockText, type TextBlock } from "./docs/markdown.js";
export type { PageEntry } from "./docs/page-map.js";
export { readDocs, type Docs } from "./docs/read-docs.js";
export type { Priority, Requirement } from "./docs/requirements.js";
export { ERROR_CODES, errorCodeSchema, type ErrorCode } from "./error-codes.js";
export {
  appendEvent,
  formatTimestamp,
  parseEventLine,
  readEvents,
  readRecentEvents,
  type EventLogContent,
  type EventLogOptions,
  type RecentEvents,
} from "./event-log.js";
export {
  EVENT_VERSION,
  eventSchema,
  type EventInput,
  type EventType,
  type KydrixEvent,
} from "./event-schema.js";
export {
  gateNameSchema,
  gateResultSchema,
  phaseSchema,
  requirementIdSchema,
  testIdSchema,
  testResultSchema,
  timestampSchema,
  type GateName,
  type GateResult,
  type Phase,
  type TestResult,
} from "./identifiers.js";
export { projectFiles } from "./project-files.js";
export { ifExists, retryTransient } from "./file-system.js";
export {
  reportSchema,
  worstResult,
  type Report,
  type TestReport,
  type TestRun,
} from "./report-schema.js";
export { fail, ok, type Problem, type Result } from "./result.js";
export { lockProject, readConfirmations, readState, type ProjectLock } from "./state-file.js";
export {
  projectPhase,
  withRequirement,
  requirementStateSchema,
  STATE_VERSION,
  stateSchema,
  type RequirementState,
  type State,
} from "./state-schema.js";
