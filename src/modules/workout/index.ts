/**
 * Public API of the `workout` module. Other modules, `app/` routes and tests may import this
 * module only through this file (enforced by eslint-plugin-boundaries); the composition root
 * (`src/core/di`) imports the files it wires directly (ADR-001 §3-4).
 *
 * Rules (docs/ENGINEERING_STANDARDS.md §1.3, ADR-001, ADR-007 §8):
 * - Re-exports only (`export … from`); no logic here (enforced by lint).
 * - **Only what another module or `app/` consumes** (S4-05, B3-11). Add an export together with
 *   its first consumer outside the module, in the section of the layer it comes from; remove it
 *   with its last consumer. Today: `app/` and `test/support` (screens); `history` (session record,
 *   set-log types and the S3-10 validation, the prefill query).
 * - Never export infrastructure adapters; they are wired in `src/core/di` only.
 * - Phase 2 (Sprint 4): core-dev edits the domain and application sections, ui-dev the
 *   presentation section only.
 */

// Domain: the saved session and its set logs (history stores, lists and edits them; ADR-007 §1)
export type { FinishReason } from './domain/engine-state';
export type { SessionDurations, SessionRecord, SessionRoutine } from './domain/session-record';
export type {
  CompletedSetLog,
  InvalidSetLogError,
  LoggedField,
  SetLog,
  SetLogIssue,
  SetLogIssueReason,
  SetLogOrigin,
  SetLogValues,
  SkippedSetLog,
} from './domain/set-log';
export { loggedFieldsOf, validateSetLogValues } from './domain/set-log';
export type { LastSessionLogs } from './domain/last-session-logs';

// Application: the query history answers for the last-session prefill (ADR-007 §4)
export type { LastSessionQuery } from './application/ports/last-session-lookup';

// Presentation: Workout tab (S3-16) and the player route (S3-17 to S3-20)
export { WorkoutScreen } from './presentation/workout-screen';
export { WorkoutPlayerScreen } from './presentation/player-screen';
// Quick workout (S4-18) and the resumed workout (S4-19)
export { QuickWorkoutScreen } from './presentation/quick-workout-screen';
export { ResumedWorkoutScreen } from './presentation/resumed-workout-screen';

// Presentation: the set-log form History reuses to correct a saved set (S4-17, one form for the
// log sheet, the summary and the history; no copy)
export { SetLogSheet } from './presentation/set-log-sheet';
export { setDetail as setLogDetailText } from './presentation/player-texts';
export {
  useSetLogForm,
  type SetLogForm,
  type SetLogSaveOutcome,
} from './presentation/use-set-log-form';
