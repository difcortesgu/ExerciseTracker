import type {
  CompletedSetLog,
  FinishReason,
  SessionRecord,
  SessionRoutine,
  SetLog,
  SetLogOrigin,
  SetLogValues,
} from '@modules/workout';
import { createDistance, distanceIn, type Distance } from '@shared/domain/distance';
import { durationFromMilliseconds, toMilliseconds, type Duration } from '@shared/domain/duration';
import {
  parseExerciseId,
  parseRoutineId,
  parseSessionId,
  type SessionId,
} from '@shared/domain/ids';
import { instantFromEpochMilliseconds, type Instant } from '@shared/domain/instant';
import { andThen, err, map, ok } from '@shared/domain/result';
import { createWeight, weightIn, type Weight } from '@shared/domain/weight';
import {
  decodeEach,
  decodeFiniteNumber,
  decodeId,
  decodeList,
  decodeRecord,
  decodeText,
  decodeValue,
  type Decoded,
} from '@shared/infrastructure/db/stored-decoding';

import type { SessionSummary } from '../application/history-dtos';

import type { SessionRow, SessionSetLogRow } from './history.schema';

/**
 * **Data Mapper** between saved sessions and the history rows (S4-07, ADR-007 §1): canonical units
 * in columns, rounds and block paths as JSON text. Reading validates every value through the domain
 * factories and describes the first problem; the adapter reports it as `history.storage`.
 */

const END_REASONS: readonly FinishReason[] = ['completed', 'ended'];
const PLANNED = 'planned';
const AD_HOC = 'adHoc';

/** A session row with the number of its completed logs (list query). */
export interface SummaryRow extends SessionRow {
  readonly setCount: number;
}

const instantOf = (raw: number, what: string): Decoded<Instant> =>
  decodeValue(raw, instantFromEpochMilliseconds, what);

const durationOf = (raw: number, what: string): Decoded<Duration> =>
  decodeValue(raw, durationFromMilliseconds, what);

const optionalDuration = (raw: number | null, what: string): Decoded<Duration | null> =>
  raw === null ? ok(null) : durationOf(raw, what);

// ---------------------------------------------------------------- writing

export function sessionToRow(record: SessionRecord): SessionRow {
  const { durations } = record;
  return {
    id: record.id,
    routineId: record.routine?.id ?? null,
    routineName: record.routine?.name ?? null,
    startedAt: record.startedAt,
    endedAt: record.endedAt,
    endReason: record.endReason,
    totalMs: toMilliseconds(durations.total),
    activeMs: toMilliseconds(durations.active),
    workMs: durations.work === null ? null : toMilliseconds(durations.work),
    restMs: durations.rest === null ? null : toMilliseconds(durations.rest),
  };
}

const NO_VALUE_COLUMNS = { reps: null, weightKg: null, distanceM: null, rpe: null };

const valueColumns = (values: SetLogValues) => ({
  reps: values.reps,
  weightKg: values.weight === null ? null : weightIn(values.weight, 'kg'),
  distanceM: values.distance === null ? null : distanceIn(values.distance, 'm'),
  rpe: values.rpe,
});

const timeColumns = (log: CompletedSetLog) => ({
  durationMs: log.duration === null ? null : toMilliseconds(log.duration),
  restTakenMs: log.restTaken === null ? null : toMilliseconds(log.restTaken),
});

const originColumns = (origin: SetLogOrigin) =>
  origin.kind === 'planned'
    ? {
        originKind: origin.kind,
        exerciseStepId: origin.exerciseStepId,
        blockPath: JSON.stringify(origin.blockPath),
        rounds: JSON.stringify(origin.rounds),
        setNumber: origin.setNumber,
      }
    : {
        originKind: origin.kind,
        exerciseStepId: null,
        blockPath: null,
        rounds: null,
        setNumber: origin.setNumber,
      };

export function setLogToRow(sessionId: SessionId, log: SetLog): SessionSetLogRow {
  return {
    sessionId,
    stepIndex: log.origin.stepIndex,
    status: log.status,
    exerciseId: log.exerciseId,
    ...originColumns(log.origin),
    ...(log.status === 'completed'
      ? { ...valueColumns(log.values), ...timeColumns(log) }
      : { ...NO_VALUE_COLUMNS, durationMs: null, restTakenMs: null }),
    completedAt: log.completedAt,
  };
}

// ---------------------------------------------------------------- reading

function routineOf(row: SessionRow): Decoded<SessionRoutine | null> {
  if (row.routineId === null && row.routineName === null) return ok(null);
  if (row.routineId === null || row.routineName === null) {
    return err('routine id and name are not both present');
  }
  const { routineName } = row;
  return map(decodeId(row.routineId, parseRoutineId, 'routine id'), (id) =>
    Object.freeze({ id, name: routineName }),
  );
}

function endReasonOf(raw: string): Decoded<FinishReason> {
  const found = END_REASONS.find((reason) => reason === raw);
  return found === undefined ? err(`end reason "${raw}" is unknown`) : ok(found);
}

/** The session row without its logs (the list and the record share it). */
function sessionHead(row: SessionRow) {
  return andThen(decodeId(row.id, parseSessionId, 'session id'), (id) =>
    andThen(routineOf(row), (routine) =>
      andThen(instantOf(row.startedAt, 'start'), (startedAt) =>
        andThen(instantOf(row.endedAt, 'end'), (endedAt) =>
          andThen(endReasonOf(row.endReason), (endReason) =>
            andThen(durationOf(row.totalMs, 'total time'), (total) =>
              map(durationOf(row.activeMs, 'active time'), (active) => ({
                id,
                routine,
                startedAt,
                endedAt,
                endReason,
                total,
                active,
              })),
            ),
          ),
        ),
      ),
    ),
  );
}

export function summaryFromRow(row: SummaryRow): Decoded<SessionSummary> {
  return map(sessionHead(row), (head) =>
    Object.freeze({
      id: head.id,
      routineName: head.routine?.name ?? null,
      startedAt: head.startedAt,
      totalDuration: head.total,
      setCount: row.setCount,
      endedEarly: head.endReason === 'ended',
    }),
  );
}

export function recordFromRows(
  row: SessionRow,
  logRows: readonly SessionSetLogRow[],
): Decoded<SessionRecord> {
  return andThen(sessionHead(row), (head) =>
    andThen(optionalDuration(row.workMs, 'work time'), (work) =>
      andThen(optionalDuration(row.restMs, 'rest time'), (rest) =>
        map(decodeEach(logRows, setLogFromRow), (setLogs) =>
          Object.freeze({
            id: head.id,
            routine: head.routine,
            startedAt: head.startedAt,
            endedAt: head.endedAt,
            endReason: head.endReason,
            durations: Object.freeze({ total: head.total, active: head.active, work, rest }),
            setLogs,
          }),
        ),
      ),
    ),
  );
}

function parseJson(raw: string | null, what: string): Decoded<unknown> {
  if (raw === null) return err(`${what} is missing`);
  try {
    return ok(JSON.parse(raw));
  } catch {
    return err(`${what} is not JSON`);
  }
}

const decodeBlockPath = (raw: string | null): Decoded<readonly number[]> =>
  andThen(parseJson(raw, 'block path'), (json) =>
    andThen(decodeList(json, 'block path'), (items) =>
      decodeEach(items, (item) => decodeFiniteNumber(item, 'block path index')),
    ),
  );

const decodeRound = (raw: unknown) =>
  andThen(decodeRecord(raw, 'round'), (round) =>
    andThen(decodeText(round.blockId, 'round block id'), (blockId) =>
      andThen(decodeFiniteNumber(round.number, 'round number'), (number) =>
        map(decodeFiniteNumber(round.of, 'round count'), (of) =>
          Object.freeze({ blockId, number, of }),
        ),
      ),
    ),
  );

const decodeRounds = (raw: string | null) =>
  andThen(parseJson(raw, 'rounds'), (json) =>
    andThen(decodeList(json, 'rounds'), (items) => decodeEach(items, decodeRound)),
  );

function originOf(row: SessionSetLogRow): Decoded<SetLogOrigin> {
  if (row.originKind === AD_HOC) {
    return ok(Object.freeze({ kind: AD_HOC, stepIndex: row.stepIndex, setNumber: row.setNumber }));
  }
  if (row.originKind !== PLANNED) return err(`origin kind "${row.originKind}" is unknown`);
  return andThen(decodeText(row.exerciseStepId, 'exercise step id'), (exerciseStepId) =>
    andThen(decodeBlockPath(row.blockPath), (blockPath) =>
      map(decodeRounds(row.rounds), (rounds) =>
        Object.freeze({
          kind: PLANNED,
          stepIndex: row.stepIndex,
          exerciseStepId,
          blockPath,
          rounds,
          setNumber: row.setNumber,
        }),
      ),
    ),
  );
}

const optionalWeight = (kilograms: number | null): Decoded<Weight | null> =>
  kilograms === null
    ? ok(null)
    : decodeValue(kilograms, (value) => createWeight(value, 'kg'), 'weight');

const optionalDistance = (metres: number | null): Decoded<Distance | null> =>
  metres === null
    ? ok(null)
    : decodeValue(metres, (value) => createDistance(value, 'm'), 'distance');

function valuesOf(row: SessionSetLogRow): Decoded<SetLogValues> {
  return andThen(optionalWeight(row.weightKg), (weight) =>
    map(optionalDistance(row.distanceM), (distance) =>
      Object.freeze({ reps: row.reps, weight, distance, rpe: row.rpe }),
    ),
  );
}

function completedFromRow(
  row: SessionSetLogRow,
  head: Pick<CompletedSetLog, 'exerciseId' | 'origin' | 'completedAt'>,
): Decoded<SetLog> {
  // Only a quick-workout set has no timer time (S4-15).
  if (row.durationMs === null && head.origin.kind === PLANNED) {
    return err('the duration of a completed set is missing');
  }
  return andThen(optionalDuration(row.durationMs, 'set duration'), (duration) =>
    andThen(optionalDuration(row.restTakenMs, 'rest taken'), (restTaken) =>
      map(valuesOf(row), (values) =>
        Object.freeze({ status: 'completed' as const, ...head, values, duration, restTaken }),
      ),
    ),
  );
}

export function setLogFromRow(row: SessionSetLogRow): Decoded<SetLog> {
  return andThen(decodeId(row.exerciseId, parseExerciseId, 'exercise id'), (exerciseId) =>
    andThen(originOf(row), (origin) =>
      andThen(instantOf(row.completedAt, 'completion'), (completedAt) => {
        const head = { exerciseId, origin, completedAt };
        if (row.status === 'skipped')
          return ok(Object.freeze({ status: 'skipped' as const, ...head }));
        if (row.status === 'completed') return completedFromRow(row, head);
        return err(`status "${row.status}" is unknown`);
      }),
    ),
  );
}

/** A row the query already limited to completed logs (prefill fallback). */
export function completedSetLogFromRow(row: SessionSetLogRow): Decoded<CompletedSetLog> {
  return andThen(setLogFromRow(row), (log) =>
    log.status === 'completed' ? ok(log) : err(`set log ${row.stepIndex} is not completed`),
  );
}
