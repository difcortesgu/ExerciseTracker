import { createDistance, distanceIn, type Distance } from '@shared/domain/distance';
import { durationFromMilliseconds, toMilliseconds, type Duration } from '@shared/domain/duration';
import { parseExerciseId, parseRoutineId, parseSessionId } from '@shared/domain/ids';
import { instantFromEpochMilliseconds, type Instant } from '@shared/domain/instant';
import { err, map, ok } from '@shared/domain/result';
import { TRACKED_METRICS, type TrackedMetric } from '@shared/domain/tracked-metric';
import { createWeight, weightIn, type Weight } from '@shared/domain/weight';
import {
  decodeEach,
  decodeFiniteNumber,
  decodeId,
  decodeList,
  decodeOptional,
  decodeRecord,
  decodeText,
  decodeValue,
  type Decoded,
  type JsonRecord,
} from '@shared/infrastructure/db/stored-decoding';

import type { JournalEntry, JournalHeader } from '../application/ports/journal-store';
import { PLAYER_COMMAND_TYPES, type PlayerCommandType } from '../domain/player-commands';
import type { SessionRoutine } from '../domain/session-record';
import type { SetLog, SetLogOrigin, SetLogValues } from '../domain/set-log';
import type {
  PlayedStep,
  RestOrigin,
  RoundPosition,
  SetPosition,
  StepOrigin,
  TimelineExercise,
  TimelineStep,
  WorkTarget,
} from '../domain/timeline';

/**
 * **Codec** of the workout journal (S4-09, ADR-007 §3): domain values ⇄ JSON text with explicit
 * canonical units in the keys (`…Ms`, `…Kg`, `…M`). Decoding re-validates every branded value
 * through its domain factory and describes the first problem; the SQLite adapter reports it as
 * `workout.journalCorrupt`. A new format bumps `JOURNAL_FORMAT_VERSION`.
 */
export const JOURNAL_FORMAT_VERSION = 1;

const REST_ORIGINS: readonly RestOrigin[] = ['afterSet', 'betweenRounds', 'standalone'];
const FINISH_REASONS = ['completed', 'ended'] as const;

// ------------------------------------------------------------------------------- encoding

const ms = (duration: Duration): number => toMilliseconds(duration);

const encodeTarget = (target: WorkTarget) => ({
  ...(target.reps === undefined ? {} : { reps: target.reps }),
  ...(target.weight === undefined ? {} : { weightKg: weightIn(target.weight, 'kg') }),
  ...(target.distance === undefined ? {} : { distanceM: distanceIn(target.distance, 'm') }),
  ...(target.duration === undefined ? {} : { durationMs: ms(target.duration) }),
});

const encodeExercise = (exercise: TimelineExercise) => ({
  id: exercise.id,
  name: exercise.name,
  trackedMetrics: exercise.trackedMetrics,
});

function encodeStep(step: TimelineStep): unknown {
  switch (step.kind) {
    case 'countdown':
      return { kind: step.kind, durationMs: ms(step.duration) };
    case 'rest':
      return {
        kind: step.kind,
        durationMs: ms(step.duration),
        restOrigin: step.restOrigin,
        restStepId: step.restStepId,
        path: step.path,
        rounds: step.rounds,
      };
    default: {
      const common = {
        kind: step.kind,
        path: step.path,
        rounds: step.rounds,
        exercise: encodeExercise(step.exercise),
        exerciseStepId: step.exerciseStepId,
        set: step.set,
        target: encodeTarget(step.target),
      };
      return step.kind === 'work-timed'
        ? { ...common, durationMs: ms(step.duration) }
        : { ...common, reps: step.reps };
    }
  }
}

export function encodeJournalHeader(header: JournalHeader): string {
  return JSON.stringify(
    header.kind === 'quick'
      ? { kind: header.kind, sessionId: header.sessionId, startedAtMs: header.startedAt }
      : {
          kind: header.kind,
          sessionId: header.sessionId,
          routine: header.routine,
          startedAtMs: header.startedAt,
          steps: header.timeline.steps.map(encodeStep),
        },
  );
}

const encodeValues = (values: SetLogValues) => ({
  reps: values.reps,
  weightKg: values.weight === null ? null : weightIn(values.weight, 'kg'),
  distanceM: values.distance === null ? null : distanceIn(values.distance, 'm'),
  rpe: values.rpe,
});

function encodeSetLog(log: SetLog): unknown {
  const common = {
    status: log.status,
    exerciseId: log.exerciseId,
    origin: log.origin,
    completedAtMs: log.completedAt,
  };
  return log.status === 'skipped'
    ? common
    : {
        ...common,
        values: encodeValues(log.values),
        durationMs: log.duration === null ? null : ms(log.duration),
        restTakenMs: log.restTaken === null ? null : ms(log.restTaken),
      };
}

function encodeEntry(entry: JournalEntry): unknown {
  switch (entry.type) {
    case 'command':
      return { type: entry.type, command: entry.command.command.type, atMs: entry.command.at };
    case 'setLog':
      return { type: entry.type, log: encodeSetLog(entry.log) };
    case 'exerciseAdded':
      return { type: entry.type, exercise: encodeExercise(entry.exercise), atMs: entry.at };
    default:
      return { type: entry.type, reason: entry.reason, atMs: entry.at };
  }
}

export const encodeJournalEntry = (entry: JournalEntry): string =>
  JSON.stringify(encodeEntry(entry));

// ------------------------------------------------------------------------------- decoding

function parseJson(text: string): Decoded<JsonRecord> {
  try {
    return decodeRecord(JSON.parse(text), 'journal record');
  } catch {
    return err('journal record is not JSON');
  }
}

const oneOf = <T extends string>(options: readonly T[], raw: unknown, what: string): Decoded<T> => {
  const found = options.find((option) => option === raw);
  return found === undefined ? err(`${what} "${String(raw)}" is unknown`) : ok(found);
};

const instantOf = (raw: unknown, what: string): Decoded<Instant> =>
  decodeValue(raw, instantFromEpochMilliseconds, what);

const durationOf = (raw: unknown, what: string): Decoded<Duration> =>
  decodeValue(raw, durationFromMilliseconds, what);

const weightOf = (raw: unknown): Decoded<Weight> =>
  decodeValue(raw, (kg) => createWeight(kg, 'kg'), 'weight');

const distanceOf = (raw: unknown): Decoded<Distance> =>
  decodeValue(raw, (m) => createDistance(m, 'm'), 'distance');

/** `null` stays `null`; anything else goes through `decode`. */
const nullable = <T>(raw: unknown, decode: (value: unknown) => Decoded<T>): Decoded<T | null> =>
  raw === null ? ok(null) : decode(raw);

const numbers = (raw: unknown, what: string): Decoded<readonly number[]> => {
  const list = decodeList(raw, what);
  return list.ok ? decodeEach(list.value, (item) => decodeFiniteNumber(item, what)) : list;
};

function decodeRound(raw: unknown): Decoded<RoundPosition> {
  const round = decodeRecord(raw, 'round');
  if (!round.ok) return round;
  const blockId = decodeText(round.value.blockId, 'round block id');
  if (!blockId.ok) return blockId;
  const number = decodeFiniteNumber(round.value.number, 'round number');
  if (!number.ok) return number;
  const of = decodeFiniteNumber(round.value.of, 'round count');
  if (!of.ok) return of;
  return ok(Object.freeze({ blockId: blockId.value, number: number.value, of: of.value }));
}

function decodeOrigin(record: JsonRecord): Decoded<StepOrigin> {
  const path = numbers(record.path, 'step path');
  if (!path.ok) return path;
  const roundList = decodeList(record.rounds, 'rounds');
  if (!roundList.ok) return roundList;
  const rounds = decodeEach(roundList.value, decodeRound);
  if (!rounds.ok) return rounds;
  return ok({ path: Object.freeze([...path.value]), rounds: rounds.value });
}

function decodeExercise(raw: unknown): Decoded<TimelineExercise> {
  const exercise = decodeRecord(raw, 'exercise');
  if (!exercise.ok) return exercise;
  const id = decodeId(exercise.value.id, parseExerciseId, 'exercise id');
  if (!id.ok) return id;
  const name = decodeText(exercise.value.name, 'exercise name');
  if (!name.ok) return name;
  const metricList = decodeList(exercise.value.trackedMetrics, 'tracked metrics');
  if (!metricList.ok) return metricList;
  const metrics = decodeEach(metricList.value, (metric) =>
    oneOf<TrackedMetric>(TRACKED_METRICS, metric, 'tracked metric'),
  );
  if (!metrics.ok) return metrics;
  return ok(Object.freeze({ id: id.value, name: name.value, trackedMetrics: metrics.value }));
}

/** Only the keys present in the stored target, each validated. */
function decodeTarget(raw: unknown): Decoded<WorkTarget> {
  const target = decodeRecord(raw, 'target');
  if (!target.ok) return target;
  const reps = decodeOptional(target.value, 'reps', (value) =>
    decodeFiniteNumber(value, 'target reps'),
  );
  if (!reps.ok) return reps;
  const weight = decodeOptional(target.value, 'weightKg', weightOf);
  if (!weight.ok) return weight;
  const distance = decodeOptional(target.value, 'distanceM', distanceOf);
  if (!distance.ok) return distance;
  const duration = decodeOptional(target.value, 'durationMs', (value) =>
    durationOf(value, 'target duration'),
  );
  if (!duration.ok) return duration;
  return ok(
    Object.freeze({
      ...(reps.value === undefined ? {} : { reps: reps.value }),
      ...(weight.value === undefined ? {} : { weight: weight.value }),
      ...(distance.value === undefined ? {} : { distance: distance.value }),
      ...(duration.value === undefined ? {} : { duration: duration.value }),
    }),
  );
}

function decodeSetPosition(raw: unknown): Decoded<SetPosition> {
  const set = decodeRecord(raw, 'set');
  if (!set.ok) return set;
  const number = decodeFiniteNumber(set.value.number, 'set number');
  if (!number.ok) return number;
  return map(decodeFiniteNumber(set.value.of, 'set count'), (of) =>
    Object.freeze({ number: number.value, of }),
  );
}

function decodeRest(record: JsonRecord): Decoded<PlayedStep> {
  const origin = decodeOrigin(record);
  if (!origin.ok) return origin;
  const duration = durationOf(record.durationMs, 'rest duration');
  if (!duration.ok) return duration;
  const restOrigin = oneOf(REST_ORIGINS, record.restOrigin, 'rest origin');
  if (!restOrigin.ok) return restOrigin;
  const restStepId = nullable(record.restStepId, (value) => decodeText(value, 'rest step id'));
  if (!restStepId.ok) return restStepId;
  return ok(
    Object.freeze({
      kind: 'rest',
      ...origin.value,
      duration: duration.value,
      restOrigin: restOrigin.value,
      restStepId: restStepId.value,
    }),
  );
}

function decodeWork(record: JsonRecord, kind: 'work-timed' | 'work-reps'): Decoded<PlayedStep> {
  const origin = decodeOrigin(record);
  if (!origin.ok) return origin;
  const exercise = decodeExercise(record.exercise);
  if (!exercise.ok) return exercise;
  const exerciseStepId = decodeText(record.exerciseStepId, 'exercise step id');
  if (!exerciseStepId.ok) return exerciseStepId;
  const set = decodeSetPosition(record.set);
  if (!set.ok) return set;
  const target = decodeTarget(record.target);
  if (!target.ok) return target;
  const common = {
    ...origin.value,
    exercise: exercise.value,
    exerciseStepId: exerciseStepId.value,
    set: set.value,
    target: target.value,
  };
  if (kind === 'work-timed') {
    const duration = durationOf(record.durationMs, 'work duration');
    return map(duration, (value) => Object.freeze({ kind, duration: value, ...common }));
  }
  const reps = nullable(record.reps, (value) => decodeFiniteNumber(value, 'reps'));
  return map(reps, (value) => Object.freeze({ kind, duration: null, reps: value, ...common }));
}

function decodeStep(raw: unknown): Decoded<TimelineStep> {
  const record = decodeRecord(raw, 'step');
  if (!record.ok) return record;
  const kind = record.value.kind;
  if (kind === 'countdown') {
    return map(durationOf(record.value.durationMs, 'countdown duration'), (duration) =>
      Object.freeze({ kind, duration }),
    );
  }
  if (kind === 'rest') return decodeRest(record.value);
  if (kind === 'work-timed' || kind === 'work-reps') return decodeWork(record.value, kind);
  return err(`step kind "${String(kind)}" is unknown`);
}

function decodeRoutine(raw: unknown): Decoded<SessionRoutine> {
  const routine = decodeRecord(raw, 'routine');
  if (!routine.ok) return routine;
  const id = decodeId(routine.value.id, parseRoutineId, 'routine id');
  if (!id.ok) return id;
  return map(decodeText(routine.value.name, 'routine name'), (name) =>
    Object.freeze({ id: id.value, name }),
  );
}

export function decodeJournalHeader(text: string, version: number): Decoded<JournalHeader> {
  if (version !== JOURNAL_FORMAT_VERSION)
    return err(`journal format version ${version} is unknown`);
  const record = parseJson(text);
  if (!record.ok) return record;
  const kind = oneOf(['timed', 'quick'] as const, record.value.kind, 'journal kind');
  if (!kind.ok) return kind;
  const startedAt = instantOf(record.value.startedAtMs, 'start');
  if (!startedAt.ok) return startedAt;
  const sessionId = decodeId(record.value.sessionId, parseSessionId, 'session id');
  if (!sessionId.ok) return sessionId;
  if (kind.value === 'quick')
    return ok(
      Object.freeze({ kind: 'quick', sessionId: sessionId.value, startedAt: startedAt.value }),
    );
  const routine = decodeRoutine(record.value.routine);
  if (!routine.ok) return routine;
  const stepList = decodeList(record.value.steps, 'steps');
  if (!stepList.ok) return stepList;
  const steps = decodeEach(stepList.value, decodeStep);
  if (!steps.ok) return steps;
  return ok(
    Object.freeze({
      kind: 'timed',
      sessionId: sessionId.value,
      routine: routine.value,
      timeline: Object.freeze({ steps: steps.value }),
      startedAt: startedAt.value,
    }),
  );
}

function decodeLogOrigin(raw: unknown): Decoded<SetLogOrigin> {
  const origin = decodeRecord(raw, 'set log origin');
  if (!origin.ok) return origin;
  const kind = oneOf(['planned', 'adHoc'] as const, origin.value.kind, 'origin kind');
  if (!kind.ok) return kind;
  const stepIndex = decodeFiniteNumber(origin.value.stepIndex, 'step index');
  if (!stepIndex.ok) return stepIndex;
  const setNumber = decodeFiniteNumber(origin.value.setNumber, 'set number');
  if (!setNumber.ok) return setNumber;
  if (kind.value === 'adHoc') {
    return ok(
      Object.freeze({ kind: kind.value, stepIndex: stepIndex.value, setNumber: setNumber.value }),
    );
  }
  const step = decodeOrigin({ path: origin.value.blockPath, rounds: origin.value.rounds });
  if (!step.ok) return step;
  const exerciseStepId = decodeText(origin.value.exerciseStepId, 'exercise step id');
  if (!exerciseStepId.ok) return exerciseStepId;
  return ok(
    Object.freeze({
      kind: kind.value,
      stepIndex: stepIndex.value,
      exerciseStepId: exerciseStepId.value,
      blockPath: step.value.path,
      rounds: step.value.rounds,
      setNumber: setNumber.value,
    }),
  );
}

function decodeValues(raw: unknown): Decoded<SetLogValues> {
  const values = decodeRecord(raw, 'set values');
  if (!values.ok) return values;
  const number = (value: unknown, what: string) =>
    nullable(value, (item) => decodeFiniteNumber(item, what));
  const reps = number(values.value.reps, 'reps');
  if (!reps.ok) return reps;
  const weight = nullable(values.value.weightKg, weightOf);
  if (!weight.ok) return weight;
  const distance = nullable(values.value.distanceM, distanceOf);
  if (!distance.ok) return distance;
  const rpe = number(values.value.rpe, 'rpe');
  if (!rpe.ok) return rpe;
  return ok(
    Object.freeze({
      reps: reps.value,
      weight: weight.value,
      distance: distance.value,
      rpe: rpe.value,
    }),
  );
}

function decodeSetLog(raw: unknown): Decoded<SetLog> {
  const log = decodeRecord(raw, 'set log');
  if (!log.ok) return log;
  const status = oneOf(['completed', 'skipped'] as const, log.value.status, 'set log status');
  if (!status.ok) return status;
  const exerciseId = decodeId(log.value.exerciseId, parseExerciseId, 'exercise id');
  if (!exerciseId.ok) return exerciseId;
  const origin = decodeLogOrigin(log.value.origin);
  if (!origin.ok) return origin;
  const completedAt = instantOf(log.value.completedAtMs, 'completion');
  if (!completedAt.ok) return completedAt;
  const head = {
    exerciseId: exerciseId.value,
    origin: origin.value,
    completedAt: completedAt.value,
  };
  if (status.value === 'skipped') return ok(Object.freeze({ status: 'skipped', ...head }));
  const values = decodeValues(log.value.values);
  if (!values.ok) return values;
  // Only a quick-workout set has no timer time (S4-15).
  const duration =
    origin.value.kind === 'adHoc'
      ? nullable(log.value.durationMs, (value) => durationOf(value, 'set duration'))
      : durationOf(log.value.durationMs, 'set duration');
  if (!duration.ok) return duration;
  const restTaken = nullable(log.value.restTakenMs, (value) => durationOf(value, 'rest taken'));
  if (!restTaken.ok) return restTaken;
  return ok(
    Object.freeze({
      status: 'completed',
      ...head,
      values: values.value,
      duration: duration.value,
      restTaken: restTaken.value,
    }),
  );
}

function decodeCommandEntry(record: JsonRecord): Decoded<JournalEntry> {
  const type = oneOf<PlayerCommandType>(PLAYER_COMMAND_TYPES, record.command, 'command');
  if (!type.ok) return type;
  return map(instantOf(record.atMs, 'command instant'), (at) =>
    Object.freeze({
      type: 'command',
      command: Object.freeze({ command: Object.freeze({ type: type.value }), at }),
    }),
  );
}

function decodeTimedEntry(record: JsonRecord): Decoded<JournalEntry> {
  const at = instantOf(record.atMs, 'entry instant');
  if (!at.ok) return at;
  if (record.type === 'exerciseAdded') {
    return map(decodeExercise(record.exercise), (exercise) =>
      Object.freeze({ type: 'exerciseAdded', exercise, at: at.value }),
    );
  }
  return map(oneOf(FINISH_REASONS, record.reason, 'finish reason'), (reason) =>
    Object.freeze({ type: 'quickFinished', reason, at: at.value }),
  );
}

export function decodeJournalEntry(text: string): Decoded<JournalEntry> {
  const record = parseJson(text);
  if (!record.ok) return record;
  switch (record.value.type) {
    case 'command':
      return decodeCommandEntry(record.value);
    case 'setLog':
      return map(decodeSetLog(record.value.log), (log) => Object.freeze({ type: 'setLog', log }));
    case 'exerciseAdded':
    case 'quickFinished':
      return decodeTimedEntry(record.value);
    default:
      return err(`journal entry type "${String(record.value.type)}" is unknown`);
  }
}
