import * as fc from 'fast-check';

import { aDemoRoutine } from '@test/builders/demo-routine';
import { anyRoutine } from '@test/builders/routine-draft.arbitrary';
import { aBlock, anExerciseStep, aRestStep, aRoutine, aSet } from '@test/builders/routine.builder';
import { unwrap, unwrapErr } from '@test/support/unwrap';

import {
  decodeRoutineDocument,
  encodeRoutineDocument,
  ROUTINE_DOCUMENT_VERSION,
} from './routine-document';

const roundTrip = (root: Parameters<typeof encodeRoutineDocument>[0]) =>
  decodeRoutineDocument(unwrap(encodeRoutineDocument(root)), ROUTINE_DOCUMENT_VERSION);

/** A valid v1 document to break one field at a time. */
const validDocument = () => ({
  root: {
    kind: 'block',
    id: 'root',
    label: '',
    repeat: 1,
    restBetweenRoundsMs: 0,
    children: [
      {
        kind: 'exercise',
        id: 'e',
        exerciseId: 'squat',
        mode: 'reps',
        sets: [{ target: { reps: 10 }, restAfterMs: 0 }],
      },
      { kind: 'rest', id: 'r', durationMs: 30_000 },
    ],
  },
});

const decodeJson = (document: unknown, version = ROUTINE_DOCUMENT_VERSION) =>
  decodeRoutineDocument(JSON.stringify(document), version);

describe('routine document v1 (S2-10, ADR-005 §4)', () => {
  it('is version 1', () => {
    expect(ROUTINE_DOCUMENT_VERSION).toBe(1);
  });

  it('writes explicit units in the keys and a kind per node, at full precision', () => {
    const root = aBlock()
      .withId('root')
      .with(
        anExerciseStep()
          .withId('e')
          .forExercise('squat')
          .timed()
          .withSets(
            aSet()
              .reps(5)
              .weight(0.1 + 0.2, 'kg')
              .duration(12.5)
              .distance(1, 'mi')
              .restAfter(90),
          ),
        aRestStep().withId('r').duration(30),
        aBlock().withId('b').label('Inner').repeat(3).restBetweenRounds(60).withNoChildren(),
      )
      .build();

    expect(JSON.parse(unwrap(encodeRoutineDocument(root)))).toEqual({
      root: {
        kind: 'block',
        id: 'root',
        label: '',
        repeat: 1,
        restBetweenRoundsMs: 0,
        children: [
          {
            kind: 'exercise',
            id: 'e',
            exerciseId: 'squat',
            mode: 'timed',
            sets: [
              {
                target: { reps: 5, weightKg: 0.1 + 0.2, durationMs: 12_500, distanceM: 1609.344 },
                restAfterMs: 90_000,
              },
            ],
          },
          { kind: 'rest', id: 'r', durationMs: 30_000 },
          {
            kind: 'block',
            id: 'b',
            label: 'Inner',
            repeat: 3,
            restBetweenRoundsMs: 60_000,
            children: [],
          },
        ],
      },
    });
  });

  it('round-trips the demo routine and drafts with invalid values exactly', () => {
    const draft = aBlock()
      .withId('d')
      .repeat(0)
      .with(anExerciseStep().timed().withNoSets(), aRestStep().duration(0))
      .build();

    expect(unwrap(roundTrip(aDemoRoutine().root))).toEqual(aDemoRoutine().root);
    expect(unwrap(roundTrip(draft))).toEqual(draft);
  });

  it('round-trips any tree (property)', () => {
    fc.assert(
      fc.property(anyRoutine(), (routine) => {
        expect(unwrap(roundTrip(routine.root))).toEqual(routine.root);
      }),
    );
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY])(
    'refuses to encode %p rounds or reps',
    (value) => {
      expect(unwrapErr(encodeRoutineDocument(aBlock().repeat(value).build()))).toMatch(/repeat/);
      expect(
        unwrapErr(
          encodeRoutineDocument(
            aRoutine()
              .with(anExerciseStep().withSets(aSet().reps(value)))
              .build().root,
          ),
        ),
      ).toMatch(/reps/);
    },
  );

  it('decodes a valid document', () => {
    expect(unwrap(decodeJson(validDocument())).children).toHaveLength(2);
  });

  it('refuses a document that is not JSON or of an unknown version', () => {
    expect(unwrapErr(decodeRoutineDocument('{not json', 1))).toMatch(/JSON/);
    expect(unwrapErr(decodeJson(validDocument(), 2))).toMatch(/version 2/);
  });

  const broken = (change: (document: ReturnType<typeof validDocument>) => unknown) => {
    const document = validDocument();
    return decodeJson(change(document) ?? document);
  };

  it.each<[string, (document: ReturnType<typeof validDocument>) => unknown]>([
    ['not an object', () => 'text'],
    ['no root', () => ({})],
    ['a root that is not a block', (document) => ({ root: document.root.children[1] })],
    [
      'an unknown node kind',
      (document) => ({ root: { ...document.root, children: [{ kind: 'amrap', id: 'x' }] } }),
    ],
    ['a blank id', (document) => ({ root: { ...document.root, id: ' ' } })],
    ['a label that is not text', (document) => ({ root: { ...document.root, label: 3 } })],
    ['rounds that are not a number', (document) => ({ root: { ...document.root, repeat: '3' } })],
    [
      'a negative duration',
      (document) => ({ root: { ...document.root, restBetweenRoundsMs: -1 } }),
    ],
    ['children that are not a list', (document) => ({ root: { ...document.root, children: {} } })],
    [
      'a blank exercise id',
      (document) => ({
        root: { ...document.root, children: [{ ...document.root.children[0], exerciseId: '' }] },
      }),
    ],
    [
      'an unknown mode',
      (document) => ({
        root: { ...document.root, children: [{ ...document.root.children[0], mode: 'fast' }] },
      }),
    ],
    [
      'sets that are not a list',
      (document) => ({
        root: { ...document.root, children: [{ ...document.root.children[0], sets: null }] },
      }),
    ],
    [
      'a set without a target',
      (document) => ({
        root: {
          ...document.root,
          children: [{ ...document.root.children[0], sets: [{ restAfterMs: 0 }] }],
        },
      }),
    ],
    [
      'a null target field',
      (document) => ({
        root: {
          ...document.root,
          children: [
            { ...document.root.children[0], sets: [{ target: { reps: null }, restAfterMs: 0 }] },
          ],
        },
      }),
    ],
    [
      'a negative weight',
      (document) => ({
        root: {
          ...document.root,
          children: [
            { ...document.root.children[0], sets: [{ target: { weightKg: -1 }, restAfterMs: 0 }] },
          ],
        },
      }),
    ],
    [
      'a negative distance',
      (document) => ({
        root: {
          ...document.root,
          children: [
            { ...document.root.children[0], sets: [{ target: { distanceM: -1 }, restAfterMs: 0 }] },
          ],
        },
      }),
    ],
    [
      'a missing rest after a set',
      (document) => ({
        root: {
          ...document.root,
          children: [{ ...document.root.children[0], sets: [{ target: {} }] }],
        },
      }),
    ],
    [
      'a rest without a duration',
      (document) => ({ root: { ...document.root, children: [{ kind: 'rest', id: 'r' }] } }),
    ],
  ])('refuses a document with %s, explaining why', (_case, change) => {
    expect(unwrapErr(broken(change))).toMatch(/\S/);
  });
});
