/** Lexicon, requirements, state, events and gates. No browser dependency. */
export { BROWSERS, configSchema, type KydrixConfig, type KydrixSettings } from "./config.js";
export { ERROR_CODES, errorCodeSchema, type ErrorCode } from "./error-codes.js";
export {
  appendEvent,
  formatTimestamp,
  parseEventLine,
  readEvents,
  type EventLogContent,
  type EventLogOptions,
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
export { fail, ok, type Problem, type Result } from "./result.js";
export { lockProject, readState, type ProjectLock } from "./state-file.js";
export {
  projectPhase,
  requirementStateSchema,
  STATE_VERSION,
  stateSchema,
  type RequirementState,
  type State,
} from "./state-schema.js";
