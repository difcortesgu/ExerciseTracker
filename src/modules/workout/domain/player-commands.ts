import { domainError, type DomainError } from '@shared/domain/domain-error';
import type { Instant } from '@shared/domain/instant';

/**
 * **Command pattern** (S3-07, ADR-002 §3/§5, ADR-006 §T1): player commands are values. Every
 * accepted command is appended with its instant to the state's **command log**; replaying the log
 * from `idle` over the same timeline rebuilds the same state (`TimerEngine.replay`). The log is the
 * source of truth that Sprint 4 persists to rebuild a session after the process was killed.
 */
export const PLAYER_COMMAND_TYPES = Object.freeze([
  'start',
  'pause',
  'resume',
  'skip',
  'back',
  'done',
  'end',
] as const);

export type PlayerCommandType = (typeof PLAYER_COMMAND_TYPES)[number];

export interface PlayerCommand {
  readonly type: PlayerCommandType;
}

/** One accepted command and the instant it was applied at. */
export interface RecordedCommand {
  readonly command: PlayerCommand;
  readonly at: Instant;
}

/** Append-only, in application order (instants never decrease). */
export type CommandLog = readonly RecordedCommand[];

/**
 * The command is not accepted in the current phase (e.g. `resume` while running, `done` on a
 * timed step or while paused, anything after `finished`). `details`: `{ command, phase }`. The
 * state is unchanged; never an exception (S3-07).
 */
export type CommandNotAllowedError = DomainError<'workout.commandNotAllowed'>;

/** `workout.commandNotAllowed` for `command` in `phase` (S3-07). */
export const commandNotAllowed = (
  command: PlayerCommandType,
  phase: string,
): CommandNotAllowedError =>
  domainError('workout.commandNotAllowed', `"${command}" is not possible while ${phase}.`, {
    command,
    phase,
  });
