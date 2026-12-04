import { characterCount, normaliseDisplayText } from '@shared/domain/display-text';
import { domainError, type DomainError } from '@shared/domain/domain-error';
import { err, ok, type Result } from '@shared/domain/result';

import type { Routine } from './routine';

/**
 * Name, notes and label limits of a routine (A3) and the save-time check of name and notes.
 *
 * Phase 2 (core-dev, test-first), in this file:
 * - `ROUTINE_LIMITS = { nameMaxLength: 80, notesMaxLength: 2_000, blockLabelMaxLength: 40 }`
 *   (characters, counted like exercise names);
 * - `normaliseRoutineDetails(routine: Routine): Result<Routine, RoutineDetailsError>` — name
 *   trimmed with inner whitespace collapsed (shared `normaliseDisplayText`, T6), then the limits;
 *   every violated limit is reported (`details.maximum`). An empty name is allowed (drafts).
 */
export type RoutineDetailsErrorCode = 'routines.nameTooLong' | 'routines.notesTooLong';

export interface RoutineDetailsIssue extends DomainError<RoutineDetailsErrorCode> {
  readonly field: 'name' | 'notes';
}

export interface RoutineDetailsError extends DomainError<'routines.invalidDetails'> {
  readonly issues: readonly RoutineDetailsIssue[];
}

/** Limits in characters ({@link characterCount}), A3. */
export const ROUTINE_LIMITS = Object.freeze({
  nameMaxLength: 80,
  notesMaxLength: 2_000,
  blockLabelMaxLength: 40,
});

const MESSAGES: Readonly<Record<RoutineDetailsErrorCode, (maximum: number) => string>> = {
  'routines.nameTooLong': (maximum) => `The name can have at most ${maximum} characters.`,
  'routines.notesTooLong': (maximum) => `The notes can have at most ${maximum} characters.`,
};

function limitIssue(
  code: RoutineDetailsErrorCode,
  field: RoutineDetailsIssue['field'],
  text: string,
  maximum: number,
): readonly RoutineDetailsIssue[] {
  return characterCount(text) > maximum
    ? [Object.freeze({ ...domainError(code, MESSAGES[code](maximum), { maximum }), field })]
    : [];
}

/**
 * Save-time check of a routine's name and notes (S2-11, A3): the name is display-normalised
 * (shared `normaliseDisplayText`, T6), then every limit is checked and every violation reported.
 * An empty name is allowed (drafts; `validateRoutine` reports it). Returns the same routine object
 * when the name is already normalised.
 */
export function normaliseRoutineDetails(routine: Routine): Result<Routine, RoutineDetailsError> {
  const name = normaliseDisplayText(routine.name);
  const issues = [
    ...limitIssue('routines.nameTooLong', 'name', name, ROUTINE_LIMITS.nameMaxLength),
    ...limitIssue('routines.notesTooLong', 'notes', routine.notes, ROUTINE_LIMITS.notesMaxLength),
  ];
  if (issues.length > 0) {
    const message = 'The routine name or notes are too long.';
    return err(Object.freeze({ ...domainError('routines.invalidDetails', message), issues }));
  }
  return ok(name === routine.name ? routine : Object.freeze({ ...routine, name }));
}
