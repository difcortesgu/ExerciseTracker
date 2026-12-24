import { createDistance, distanceIn } from '@shared/domain/distance';
import { durationFromMilliseconds, toMilliseconds } from '@shared/domain/duration';
import { parseExerciseId } from '@shared/domain/ids';
import { andThen, err, map, ok, type Result } from '@shared/domain/result';
import { createWeight, weightIn } from '@shared/domain/weight';

import {
  parseBlockId,
  parseExerciseStepId,
  parseRestStepId,
  type Block,
  type ExerciseMode,
  type ExerciseSet,
  type RoutineNode,
  type SetTarget,
} from '../domain/routine';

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

/**
 * The routine tree as a stored JSON document (S2-10, ADR-005 §4), **version 1**: a `kind` per node
 * and explicit units in the keys (`restBetweenRoundsMs`, `durationMs`, `restAfterMs`, `weightKg`,
 * `distanceM`), full precision. Data Mapper between the domain tree and the `document` column;
 * decoding validates everything and rebuilds ids and value objects through their factories.
 * A later node kind is a new version with its own decoder and a v1 → v2 upgrader (planned).
 */
export const ROUTINE_DOCUMENT_VERSION = 1;

const MODES: Readonly<Record<ExerciseMode, true>> = { timed: true, reps: true };

/** Plain numbers must survive JSON: `NaN` / `Infinity` would come back as `null`. */
const finiteOrError = (value: number, what: string): Result<number, string> =>
  Number.isFinite(value) ? ok(value) : err(`${what} is not a finite number (${value})`);

function encodeTarget({ reps, weight, duration, distance }: SetTarget): Result<JsonRecord, string> {
  const encoded = {
    ...(weight === undefined ? {} : { weightKg: weightIn(weight, 'kg') }),
    ...(duration === undefined ? {} : { durationMs: toMilliseconds(duration) }),
    ...(distance === undefined ? {} : { distanceM: distanceIn(distance, 'm') }),
  };
  return reps === undefined
    ? ok(encoded)
    : map(finiteOrError(reps, 'reps'), (finiteReps) => ({ reps: finiteReps, ...encoded }));
}

function encodeNode(node: RoutineNode): Result<JsonRecord, string> {
  switch (node.kind) {
    case 'block':
      return andThen(finiteOrError(node.repeat, 'repeat'), (repeat) =>
        map(decodeEach(node.children, encodeNode), (children) => ({
          kind: 'block',
          id: node.id,
          label: node.label,
          repeat,
          restBetweenRoundsMs: toMilliseconds(node.restBetweenRounds),
          children,
        })),
      );
    case 'exercise':
      return map(
        decodeEach(node.sets, (set: ExerciseSet) =>
          map(encodeTarget(set.target), (target) => ({
            target,
            restAfterMs: toMilliseconds(set.restAfter),
          })),
        ),
        (sets) => ({
          kind: 'exercise',
          id: node.id,
          exerciseId: node.exerciseId,
          mode: node.mode,
          sets,
        }),
      );
    case 'rest':
      return ok({ kind: 'rest', id: node.id, durationMs: toMilliseconds(node.duration) });
  }
}

/** The tree as document v1 JSON; a non-finite rounds or reps value cannot be stored. */
export function encodeRoutineDocument(root: Block): Result<string, string> {
  return map(encodeNode(root), (encoded) => JSON.stringify({ root: encoded }));
}

const decodeDurationMs = (raw: unknown, what: string) =>
  decodeValue(raw, durationFromMilliseconds, what);

function decodeTarget(raw: unknown): Decoded<SetTarget> {
  const record = decodeRecord(raw, 'set target');
  if (!record.ok) return record;
  const fields = {
    reps: decodeOptional(record.value, 'reps', (value) => decodeFiniteNumber(value, 'reps')),
    weight: decodeOptional(record.value, 'weightKg', (value) =>
      decodeValue(value, (kg) => createWeight(kg, 'kg'), 'weightKg'),
    ),
    duration: decodeOptional(record.value, 'durationMs', (value) =>
      decodeDurationMs(value, 'durationMs'),
    ),
    distance: decodeOptional(record.value, 'distanceM', (value) =>
      decodeValue(value, (m) => createDistance(m, 'm'), 'distanceM'),
    ),
  };
  const { reps, weight, duration, distance } = fields;
  if (!reps.ok) return reps;
  if (!weight.ok) return weight;
  if (!duration.ok) return duration;
  if (!distance.ok) return distance;
  return ok(
    Object.freeze({
      ...(reps.value === undefined ? {} : { reps: reps.value }),
      ...(weight.value === undefined ? {} : { weight: weight.value }),
      ...(duration.value === undefined ? {} : { duration: duration.value }),
      ...(distance.value === undefined ? {} : { distance: distance.value }),
    }),
  );
}

function decodeSet(raw: unknown): Decoded<ExerciseSet> {
  const record = decodeRecord(raw, 'set');
  if (!record.ok) return record;
  const target = decodeTarget(record.value.target);
  if (!target.ok) return target;
  return map(decodeDurationMs(record.value.restAfterMs, 'restAfterMs'), (restAfter) =>
    Object.freeze({ target: target.value, restAfter }),
  );
}

const isMode = (text: string): text is ExerciseMode => text in MODES;

function decodeMode(raw: unknown): Decoded<ExerciseMode> {
  const text = decodeText(raw, 'mode');
  if (!text.ok) return text;
  return isMode(text.value) ? ok(text.value) : err(`mode "${text.value}" is unknown`);
}

function decodeBlock(record: JsonRecord): Decoded<Block> {
  const id = decodeId(record.id, parseBlockId, 'block id');
  const label = decodeText(record.label, 'label');
  const repeat = decodeFiniteNumber(record.repeat, 'repeat');
  const rest = decodeDurationMs(record.restBetweenRoundsMs, 'restBetweenRoundsMs');
  const children = andThen(decodeList(record.children, 'children'), (items) =>
    decodeEach(items, decodeNode),
  );
  if (!id.ok) return id;
  if (!label.ok) return label;
  if (!repeat.ok) return repeat;
  if (!rest.ok) return rest;
  if (!children.ok) return children;
  return ok(
    Object.freeze({
      kind: 'block',
      id: id.value,
      label: label.value,
      repeat: repeat.value,
      restBetweenRounds: rest.value,
      children: children.value,
    }),
  );
}

function decodeExerciseStep(record: JsonRecord): Decoded<RoutineNode> {
  const id = decodeId(record.id, parseExerciseStepId, 'exercise step id');
  const exerciseId = decodeId(record.exerciseId, parseExerciseId, 'exercise id');
  const mode = decodeMode(record.mode);
  const sets = andThen(decodeList(record.sets, 'sets'), (items) => decodeEach(items, decodeSet));
  if (!id.ok) return id;
  if (!exerciseId.ok) return exerciseId;
  if (!mode.ok) return mode;
  if (!sets.ok) return sets;
  return ok(
    Object.freeze({
      kind: 'exercise',
      id: id.value,
      exerciseId: exerciseId.value,
      mode: mode.value,
      sets: sets.value,
    }),
  );
}

function decodeRest(record: JsonRecord): Decoded<RoutineNode> {
  const id = decodeId(record.id, parseRestStepId, 'rest id');
  if (!id.ok) return id;
  return map(decodeDurationMs(record.durationMs, 'durationMs'), (duration) =>
    Object.freeze({ kind: 'rest', id: id.value, duration }),
  );
}

function decodeNode(raw: unknown): Decoded<RoutineNode> {
  const record = decodeRecord(raw, 'node');
  if (!record.ok) return record;
  switch (record.value.kind) {
    case 'block':
      return decodeBlock(record.value);
    case 'exercise':
      return decodeExerciseStep(record.value);
    case 'rest':
      return decodeRest(record.value);
    default:
      return err(`node kind ${JSON.stringify(record.value.kind)} is unknown`);
  }
}

function parseJson(document: string): Decoded<unknown> {
  try {
    return ok(JSON.parse(document));
  } catch {
    return err('the document is not valid JSON');
  }
}

/** The tree from a stored document of the given version. */
export function decodeRoutineDocument(document: string, version: number): Decoded<Block> {
  if (version !== ROUTINE_DOCUMENT_VERSION)
    return err(`document version ${version} is not supported`);
  const root = andThen(
    andThen(parseJson(document), (raw) => decodeRecord(raw, 'document')),
    ({ root: rawRoot }) => decodeRecord(rawRoot, 'root'),
  );
  if (!root.ok) return root;
  return root.value.kind === 'block' ? decodeBlock(root.value) : err('the root is not a block');
}
