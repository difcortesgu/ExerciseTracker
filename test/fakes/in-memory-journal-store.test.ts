import {
  aTimedJournalHeader,
  describeJournalStoreContract,
} from '@test/contracts/workout/journal-store.contract';
import { at } from '@test/support/workout-engine';

import { InMemoryJournalStore } from './in-memory-journal-store';

describeJournalStoreContract('InMemoryJournalStore', () => new InMemoryJournalStore());

describe('InMemoryJournalStore test helpers', () => {
  const entry = { type: 'quickFinished', reason: 'completed', at: at(1) } as const;

  it('fails every method with workout.journalStorage until it recovers', () => {
    const store = new InMemoryJournalStore();
    const failure = {
      ok: false,
      error: expect.objectContaining({
        code: 'workout.journalStorage',
        details: { cause: 'disk full' },
      }),
    };

    store.failWith('disk full');

    expect(store.begin(aTimedJournalHeader())).toEqual(failure);
    expect(store.append(entry)).toEqual(failure);
    expect(store.load()).toEqual(failure);
    expect(store.clear()).toEqual(failure);
    store.recover();
    expect(store.load()).toEqual({ ok: true, value: null });
  });

  it('can fail only clear, keeping the journal readable, until it recovers', () => {
    const store = new InMemoryJournalStore();
    store.begin(aTimedJournalHeader());

    store.failClearWith('disk full');

    expect(store.clear()).toEqual({
      ok: false,
      error: expect.objectContaining({
        code: 'workout.journalStorage',
        details: { cause: 'disk full' },
      }),
    });
    expect(store.load()).toEqual({
      ok: true,
      value: { header: aTimedJournalHeader(), entries: [] },
    });
    store.recover();
    expect(store.clear()).toEqual({ ok: true, value: undefined });
    expect(store.hasJournal).toBe(false);
  });

  it('can hold a corrupt journal, as a decode failure would show it', () => {
    const store = new InMemoryJournalStore();

    store.corrupt('unknown version 9');

    expect(store.load()).toEqual({
      ok: false,
      error: expect.objectContaining({
        code: 'workout.journalCorrupt',
        details: { reason: 'unknown version 9' },
      }),
    });
    expect(store.clear()).toEqual({ ok: true, value: undefined });
    expect(store.load()).toEqual({ ok: true, value: null });
  });

  it('exposes the current journal for assertions', () => {
    const store = new InMemoryJournalStore();
    store.begin(aTimedJournalHeader());
    store.append(entry);

    expect(store.entries).toEqual([entry]);
    expect(store.hasJournal).toBe(true);
  });
});
