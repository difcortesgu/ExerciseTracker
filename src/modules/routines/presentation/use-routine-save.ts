import { useCallback, useState } from 'react';

import { useDependency } from '@core/presentation';

import type { Routine } from '../domain/routine';
import type { RoutineDetailsIssue } from '../domain/routine-details';
import { SaveRoutineToken } from '../application/save-routine';
import type { SaveRoutineError } from '../application/routine-errors';

import { routineErrorMessage } from './routine-error-texts';

export type SaveState =
  | { readonly status: 'idle' }
  | { readonly status: 'saving' }
  | { readonly status: 'saved' }
  | { readonly status: 'failed'; readonly message: string };

/** Domain messages for name / notes (A3), shown next to their field. */
export type DetailsFieldErrors = Partial<Record<RoutineDetailsIssue['field'], string>>;

export interface RoutineSaving {
  readonly state: SaveState;
  readonly fieldErrors: DetailsFieldErrors;
  readonly save: () => Promise<void>;
}

const IDLE: SaveState = { status: 'idle' };

function fieldErrorsOf(error: SaveRoutineError): DetailsFieldErrors {
  return error.code === 'routines.invalidDetails'
    ? Object.fromEntries(error.issues.map((issue) => [issue.field, issue.message]))
    : {};
}

/** Explicit Save (D6): drafts and ready routines alike; validation never blocks saving. */
export function useRoutineSave(
  routine: Routine,
  onSaved: (submitted: Routine, stored: Routine) => void,
): RoutineSaving {
  const saveRoutine = useDependency(SaveRoutineToken);
  const [state, setState] = useState<SaveState>(IDLE);
  const [fieldErrors, setFieldErrors] = useState<DetailsFieldErrors>({});

  const save = useCallback(async () => {
    setState({ status: 'saving' });
    const submitted = routine;
    const outcome = await saveRoutine(submitted);
    if (outcome.ok) {
      setFieldErrors({});
      onSaved(submitted, outcome.value.routine);
      setState({ status: 'saved' });
      return;
    }
    setFieldErrors(fieldErrorsOf(outcome.error));
    setState(
      outcome.error.code === 'routines.invalidDetails'
        ? IDLE
        : { status: 'failed', message: routineErrorMessage(outcome.error) },
    );
  }, [routine, saveRoutine, onSaved]);

  return { state, fieldErrors, save };
}
