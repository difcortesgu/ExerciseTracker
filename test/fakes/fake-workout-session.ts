import type { LogSetError } from '@modules/workout/application/workout-errors';
import type { WorkoutSession } from '@modules/workout/application/session/workout-session';
import type { WorkoutSnapshot } from '@modules/workout/application/session/workout-snapshot';
import type {
  CommandNotAllowedError,
  PlayerCommand,
  PlayerCommandType,
} from '@modules/workout/domain/player-commands';
import type { SetLogValues } from '@modules/workout/domain/set-log';
import type { Unsubscribe } from '@shared/application/subscription';
import { err, ok, type Result } from '@shared/domain/result';

type Outcome<E> = WorkoutSnapshot | E;

export interface LoggedSet {
  readonly stepIndex: number;
  readonly values: SetLogValues;
}

const isSnapshot = <E extends object>(outcome: Outcome<E>): outcome is WorkoutSnapshot =>
  'phase' in outcome;

/**
 * Scripted fake of `WorkoutSession` (S3-11) for player screen and view-model tests: shows the
 * snapshots it was created with (`showNext`, `show`), records dispatched commands, logged sets,
 * closed log sheets, save retries and disposals, and answers arranged outcomes (`respondTo`,
 * `respondToLogSet`); otherwise every call succeeds with the current snapshot. Passes the
 * `WorkoutSession` contract suite shared with the real session.
 */
export class FakeWorkoutSession implements WorkoutSession {
  private readonly listeners = new Set<() => void>();
  private readonly responses = new Map<PlayerCommandType, Outcome<CommandNotAllowedError>>();
  private logSetResponse: Outcome<LogSetError> | null = null;
  private readonly upcoming: WorkoutSnapshot[];
  private current: WorkoutSnapshot;
  private commands: readonly PlayerCommand[] = Object.freeze([]);
  private sets: readonly LoggedSet[] = Object.freeze([]);
  private closed = 0;
  private disposals = 0;
  private retries = 0;

  constructor(first: WorkoutSnapshot, ...upcoming: readonly WorkoutSnapshot[]) {
    this.current = first;
    this.upcoming = [...upcoming];
  }

  snapshot(): WorkoutSnapshot {
    return this.current;
  }

  subscribe(listener: () => void): Unsubscribe {
    const registration = () => listener();
    this.listeners.add(registration);
    return () => {
      this.listeners.delete(registration);
    };
  }

  dispatch(command: PlayerCommand): Result<WorkoutSnapshot, CommandNotAllowedError> {
    this.commands = Object.freeze([...this.commands, command]);
    return this.answer(this.responses.get(command.type) ?? null);
  }

  logSet(stepIndex: number, values: SetLogValues): Result<WorkoutSnapshot, LogSetError> {
    this.sets = Object.freeze([...this.sets, Object.freeze({ stepIndex, values })]);
    return this.answer(this.logSetResponse);
  }

  closeLogSheet(): void {
    this.closed += 1;
  }

  retrySave(): void {
    this.retries += 1;
  }

  dispose(): void {
    this.disposals += 1;
  }

  get saveRetries(): number {
    return this.retries;
  }

  get dispatched(): readonly PlayerCommand[] {
    return this.commands;
  }

  get loggedSets(): readonly LoggedSet[] {
    return this.sets;
  }

  get closedLogSheets(): number {
    return this.closed;
  }

  get disposeCount(): number {
    return this.disposals;
  }

  get isDisposed(): boolean {
    return this.disposals > 0;
  }

  /** Test helper: `command` answers `outcome` (a snapshot is shown, an error rejects). */
  respondTo(command: PlayerCommandType, outcome: Outcome<CommandNotAllowedError>): this {
    this.responses.set(command, outcome);
    return this;
  }

  /** Test helper: every following `logSet` answers `outcome`. */
  respondToLogSet(outcome: Outcome<LogSetError>): this {
    this.logSetResponse = outcome;
    return this;
  }

  /** Test helper: shows the next scripted snapshot and notifies the listeners. */
  showNext(): void {
    const next = this.upcoming.shift();
    if (next === undefined) throw new Error('The fake session has no next snapshot scripted.');
    this.show(next);
  }

  /** Test helper: shows `snapshot` and notifies the listeners. */
  show(snapshot: WorkoutSnapshot): void {
    this.current = snapshot;
    [...this.listeners].forEach((listener) => listener());
  }

  private answer<E extends object>(outcome: Outcome<E> | null): Result<WorkoutSnapshot, E> {
    if (outcome === null) return ok(this.current);
    if (!isSnapshot(outcome)) return err(outcome);
    this.show(outcome);
    return ok(outcome);
  }
}
