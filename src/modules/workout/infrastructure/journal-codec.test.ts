import * as fc from 'fast-check';

import { aCommandScript } from '@test/builders/engine-script.arbitrary';
import { createDistance } from '@shared/domain/distance';
import { createWeight } from '@shared/domain/weight';
import { seconds } from '@test/builders/builder-support';
import { aWorkoutTimeline } from '@test/builders/timeline.arbitrary';
import { aCompletedSetLog } from '@test/builders/set-log.builder';
import {
  aRepsWorkStep,
  aRestTimelineStep,
  aRound,
  aTimedWorkStep,
  aTimeline,
} from '@test/builders/timeline.builder';
import {
  aQuickJournalHeader,
  aTimedJournalHeader,
  someJournalEntries,
} from '@test/contracts/workout/journal-store.contract';
import { unwrap } from '@test/support/unwrap';
import { anEngine, runScript } from '@test/support/workout-engine';

import type { JournalHeader } from '../application/ports/journal-store';

import {
  decodeJournalEntry,
  decodeJournalHeader,
  encodeJournalEntry,
  encodeJournalHeader,
  JOURNAL_FORMAT_VERSION,
} from './journal-codec';

const engine = anEngine();
const roundTripHeader = (header: JournalHeader) =>
  decodeJournalHeader(encodeJournalHeader(header), JOURNAL_FORMAT_VERSION);

describe('journal codec (S4-09, ADR-007 §3)', () => {
  describe('round trips', () => {
    it('keeps any timed header equal (property)', () => {
      fc.assert(
        fc.property(aWorkoutTimeline(), (timeline) => {
          const header = { ...aTimedJournalHeader(), timeline };

          expect(roundTripHeader(header)).toEqual({ ok: true, value: header });
        }),
      );
    });

    it('keeps the demo timeline and a quick header equal', () => {
      expect(roundTripHeader(aTimedJournalHeader())).toEqual({
        ok: true,
        value: aTimedJournalHeader(),
      });
      expect(roundTripHeader(aQuickJournalHeader())).toEqual({
        ok: true,
        value: aQuickJournalHeader(),
      });
    });

    it('keeps targets of reps, weight, distance and duration', () => {
      const step = aTimedWorkStep({
        target: {
          reps: 8,
          weight: unwrap(createWeight(42.5, 'kg')),
          distance: unwrap(createDistance(400, 'm')),
          duration: seconds(30),
        },
      });
      const header = { ...aTimedJournalHeader(), timeline: aTimeline(step) };

      expect(roundTripHeader(header)).toEqual({ ok: true, value: header });
    });

    it('keeps every accepted command of any script equal (property)', () => {
      fc.assert(
        fc.property(aWorkoutTimeline(), aCommandScript(), (timeline, script) => {
          const { final } = runScript(engine, timeline, script);

          final.commandLog.forEach((command) => {
            const entry = { type: 'command' as const, command };
            expect(decodeJournalEntry(encodeJournalEntry(entry))).toEqual({
              ok: true,
              value: entry,
            });
          });
        }),
      );
    });

    it('keeps one entry of each type equal', () => {
      someJournalEntries().forEach((entry) => {
        expect(decodeJournalEntry(encodeJournalEntry(entry))).toEqual({ ok: true, value: entry });
      });
    });
  });

  describe('corrupt data', () => {
    it('refuses an unknown format version', () => {
      expect(decodeJournalHeader(encodeJournalHeader(aQuickJournalHeader()), 9)).toEqual({
        ok: false,
        error: 'journal format version 9 is unknown',
      });
    });

    it.each([
      ['not JSON', '{', /JSON/],
      ['an unknown kind', '{"kind":"other"}', /kind/],
      ['a start that is not a number', '{"kind":"quick","startedAtMs":"x"}', /start/],
      ['a missing session id', '{"kind":"quick","startedAtMs":0}', /session id/],
      ['a blank session id', '{"kind":"quick","sessionId":" ","startedAtMs":0}', /session id/],
      [
        'a step of an unknown kind',
        '{"kind":"timed","sessionId":"s","routine":{"id":"r","name":"R"},"startedAtMs":0,"steps":[{"kind":"amrap"}]}',
        /step kind/,
      ],
      [
        'an unknown rest origin',
        '{"kind":"timed","sessionId":"s","routine":{"id":"r","name":"R"},"startedAtMs":0,"steps":[{"kind":"rest","durationMs":1000,"restOrigin":"x","restStepId":null,"path":[],"rounds":[]}]}',
        /rest origin/,
      ],
      [
        'an unknown tracked metric',
        '{"kind":"timed","sessionId":"s","routine":{"id":"r","name":"R"},"startedAtMs":0,"steps":[{"kind":"work-reps","reps":null,"path":[],"rounds":[],"exercise":{"id":"e","name":"E","trackedMetrics":["speed"]},"exerciseStepId":"s","set":{"number":1,"of":1},"target":{}}]}',
        /tracked metric/,
      ],
    ])('refuses a header with %s', (_case, text, reason) => {
      expect(decodeJournalHeader(text, JOURNAL_FORMAT_VERSION)).toEqual({
        ok: false,
        error: expect.stringMatching(reason),
      });
    });

    it.each([
      ['an unknown type', '{"type":"other"}', /entry type/],
      ['an unknown command', '{"type":"command","command":"jump","atMs":0}', /command/],
      ['an unknown finish reason', '{"type":"quickFinished","reason":"maybe","atMs":0}', /reason/],
      ['an unknown log status', '{"type":"setLog","log":{"status":"maybe"}}', /status/],
      [
        'an unknown origin kind',
        '{"type":"setLog","log":{"status":"skipped","exerciseId":"e","completedAtMs":0,"origin":{"kind":"x"}}}',
        /origin/,
      ],
    ])('refuses an entry with %s', (_case, text, reason) => {
      expect(decodeJournalEntry(text)).toEqual({
        ok: false,
        error: expect.stringMatching(reason),
      });
    });

    describe('every stored value is validated', () => {
      const fullTimeline = aTimeline(
        aTimedWorkStep({
          rounds: [aRound('circuit', 1, 2)],
          target: {
            reps: 8,
            weight: unwrap(createWeight(42.5, 'kg')),
            distance: unwrap(createDistance(400, 'm')),
            duration: seconds(30),
          },
        }),
        aRestTimelineStep(),
        aRepsWorkStep(),
      );
      const headerJson = (): unknown =>
        JSON.parse(encodeJournalHeader({ ...aTimedJournalHeader(), timeline: fullTimeline }));

      /** `node` with `value` at `path` (keys and indexes), as stored JSON text. */
      const setAt = (
        node: unknown,
        path: readonly (string | number)[],
        value: unknown,
      ): unknown => {
        const [key, ...rest] = path;
        if (key === undefined) return value;
        if (Array.isArray(node)) {
          return node.map((item: unknown, index) =>
            index === key ? setAt(item, rest, value) : item,
          );
        }
        if (typeof node !== 'object' || node === null) return node;
        return Object.fromEntries(
          Object.entries(node).map(([name, item]) => [
            name,
            name === key ? setAt(item, rest, value) : item,
          ]),
        );
      };
      const withValueAt = (json: unknown, path: readonly (string | number)[], value: unknown) =>
        JSON.stringify(setAt(json, path, value));

      it.each([
        [['routine'], 1],
        [['routine', 'id'], ' '],
        [['routine', 'name'], 1],
        [['steps'], {}],
        [['steps', 0], 1],
        [['steps', 0, 'durationMs'], 'x'],
        [['steps', 1, 'path'], {}],
        [['steps', 1, 'path', 0], 'x'],
        [['steps', 1, 'rounds'], {}],
        [['steps', 1, 'rounds', 0], 1],
        [['steps', 1, 'rounds', 0, 'blockId'], 1],
        [['steps', 1, 'rounds', 0, 'number'], 'x'],
        [['steps', 1, 'rounds', 0, 'of'], 'x'],
        [['steps', 1, 'exercise'], 1],
        [['steps', 1, 'exercise', 'id'], ' '],
        [['steps', 1, 'exercise', 'name'], 1],
        [['steps', 1, 'exercise', 'trackedMetrics'], {}],
        [['steps', 1, 'exerciseStepId'], 1],
        [['steps', 1, 'set'], 1],
        [['steps', 1, 'set', 'number'], 'x'],
        [['steps', 1, 'set', 'of'], 'x'],
        [['steps', 1, 'target'], 1],
        [['steps', 1, 'target', 'reps'], 'x'],
        [['steps', 1, 'target', 'weightKg'], -1],
        [['steps', 1, 'target', 'distanceM'], -1],
        [['steps', 1, 'target', 'durationMs'], -1],
        [['steps', 1, 'durationMs'], 'x'],
        [['steps', 2, 'path'], 1],
        [['steps', 2, 'durationMs'], 'x'],
        [['steps', 2, 'restStepId'], 1],
        [['steps', 3, 'reps'], 'x'],
      ])('refuses a header with a bad value at %j', (path, value) => {
        const text = withValueAt(headerJson(), path, value);

        expect(decodeJournalHeader(text, JOURNAL_FORMAT_VERSION)).toMatchObject({ ok: false });
      });

      const logJson = (): unknown =>
        JSON.parse(
          encodeJournalEntry({
            type: 'setLog',
            log: aCompletedSetLog({ step: aRepsWorkStep({ rounds: [aRound('b', 1, 2)] }) }),
          }),
        );

      it.each([
        [['log'], 1],
        [['log', 'exerciseId'], ' '],
        [['log', 'origin'], 1],
        [['log', 'origin', 'blockPath'], 1],
        [['log', 'origin', 'stepIndex'], 'x'],
        [['log', 'origin', 'exerciseStepId'], 1],
        [['log', 'origin', 'setNumber'], 'x'],
        [['log', 'completedAtMs'], 'x'],
        [['log', 'values'], 1],
        [['log', 'values', 'reps'], 'x'],
        [['log', 'values', 'weightKg'], -1],
        [['log', 'values', 'distanceM'], -1],
        [['log', 'values', 'rpe'], 'x'],
        [['log', 'durationMs'], 'x'],
        [['log', 'restTakenMs'], 'x'],
      ])('refuses a set log with a bad value at %j', (path, value) => {
        expect(decodeJournalEntry(withValueAt(logJson(), path, value))).toMatchObject({
          ok: false,
        });
      });

      it.each([
        ['{"type":"command","command":"start","atMs":"x"}'],
        ['{"type":"exerciseAdded","exercise":1,"atMs":0}'],
        [
          '{"type":"exerciseAdded","exercise":{"id":"e","name":"E","trackedMetrics":[]},"atMs":"x"}',
        ],
        [
          '{"type":"exerciseAdded","exercise":{"id":"e","name":"E","trackedMetrics":["x"]},"atMs":0}',
        ],
        ['[]'],
      ])('refuses the entry %s', (text) => {
        expect(decodeJournalEntry(text)).toMatchObject({ ok: false });
      });

      it('refuses a header that is not an object', () => {
        expect(decodeJournalHeader('[]', JOURNAL_FORMAT_VERSION)).toMatchObject({ ok: false });
      });
    });
  });
});
