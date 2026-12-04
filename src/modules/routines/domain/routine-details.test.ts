import { aRoutine } from '@test/builders/routine.builder';
import { unwrap, unwrapErr } from '@test/support/unwrap';

import { normaliseRoutineDetails, ROUTINE_LIMITS } from './routine-details';

describe('ROUTINE_LIMITS (A3)', () => {
  it('limits names to 80, notes to 2 000 and block labels to 40 characters', () => {
    expect(ROUTINE_LIMITS).toEqual({
      nameMaxLength: 80,
      notesMaxLength: 2_000,
      blockLabelMaxLength: 40,
    });
    expect(Object.isFrozen(ROUTINE_LIMITS)).toBe(true);
  });
});

describe('normaliseRoutineDetails', () => {
  it('trims the name and collapses inner whitespace', () => {
    const routine = aRoutine().named('  Demo   circuit \t').build();

    expect(unwrap(normaliseRoutineDetails(routine)).name).toBe('Demo circuit');
  });

  it('keeps everything else, including the notes as typed', () => {
    const routine = aRoutine().named(' Demo ').withNotes('  Line 1\n\nLine 2 ').build();

    const normalised = unwrap(normaliseRoutineDetails(routine));

    expect(normalised).toEqual({ ...routine, name: 'Demo' });
    expect(normalised.root).toBe(routine.root);
  });

  it('returns the same routine when the name is already normalised', () => {
    const routine = aRoutine().named('Demo').build();

    expect(unwrap(normaliseRoutineDetails(routine))).toBe(routine);
  });

  it('allows an empty name (drafts)', () => {
    expect(unwrap(normaliseRoutineDetails(aRoutine().named('   ').build())).name).toBe('');
  });

  it('accepts a name of exactly 80 characters after normalisation, counting emoji as one', () => {
    const name = `  ${'💪'.repeat(80)}  `;

    expect(unwrap(normaliseRoutineDetails(aRoutine().named(name).build())).name).toBe(
      '💪'.repeat(80),
    );
  });

  it('rejects a name over 80 characters with routines.nameTooLong', () => {
    const error = unwrapErr(normaliseRoutineDetails(aRoutine().named('a'.repeat(81)).build()));

    expect(error.code).toBe('routines.invalidDetails');
    expect(error.issues).toEqual([
      expect.objectContaining({
        code: 'routines.nameTooLong',
        field: 'name',
        details: { maximum: 80 },
      }),
    ]);
  });

  it('rejects notes over 2 000 characters with routines.notesTooLong', () => {
    const error = unwrapErr(
      normaliseRoutineDetails(aRoutine().withNotes('n'.repeat(2_001)).build()),
    );

    expect(error.issues).toEqual([
      expect.objectContaining({
        code: 'routines.notesTooLong',
        field: 'notes',
        details: { maximum: 2_000 },
      }),
    ]);
  });

  it('reports every violated limit at once, with readable messages', () => {
    const routine = aRoutine().named('a'.repeat(81)).withNotes('n'.repeat(2_001)).build();

    const error = unwrapErr(normaliseRoutineDetails(routine));

    expect(error.issues.map(({ field }) => field)).toEqual(['name', 'notes']);
    error.issues.forEach(({ message }) => expect(message).toMatch(/\S/));
    expect(error.message).toMatch(/\S/);
  });
});
