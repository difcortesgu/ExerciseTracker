import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useState, type ReactElement } from 'react';

import { useDependency } from '@core/presentation';
import { parseRoutineId, type RoutineId } from '@shared/domain/ids';
import { Button, ErrorState, Heading, LoadingState, Screen, useResultLoader } from '@shared/ui';

import { CreateRoutineToken } from '../application/create-routine';
import { GetRoutineToken } from '../application/get-routine';

import { routineErrorMessage } from './routine-error-texts';
import { RoutineEditorView } from './routine-editor-view';
import { useBackToRoutines } from './use-back-to-routines';

const NEW_TITLE = 'New routine';
const EDIT_TITLE = 'Edit routine';

/** "Routine not found" with a way back (unknown or deleted routine, invalid link). */
function RoutineNotFound(): ReactElement {
  const back = useBackToRoutines();
  return (
    <Screen>
      <Heading>Routine not found</Heading>
      <Button label="Back to routines" onPress={back} />
    </Screen>
  );
}

function StoredRoutineEditor({ id }: { readonly id: RoutineId }): ReactElement {
  const getRoutine = useDependency(GetRoutineToken);
  const { state, reload } = useResultLoader(useCallback(() => getRoutine(id), [getRoutine, id]));
  switch (state.status) {
    case 'loading':
      return (
        <Screen>
          <LoadingState label="Loading routine" />
        </Screen>
      );
    case 'failed':
      return state.error.code === 'routines.notFound' ? (
        <RoutineNotFound />
      ) : (
        <Screen>
          <ErrorState
            title="Could not open the routine"
            message={routineErrorMessage(state.error)}
            onRetry={reload}
          />
        </Screen>
      );
    case 'loaded':
      return (
        <Screen>
          <RoutineEditorView key={state.value.id} initial={state.value} />
        </Screen>
      );
  }
}

/** `app/routines/new.tsx`: a new, unsaved routine (decision Q6) in the editor (S2-16, S2-17). */
export function NewRoutineScreen(): ReactElement {
  const createRoutine = useDependency(CreateRoutineToken);
  const [initial] = useState(createRoutine);
  return (
    <>
      <Stack.Screen options={{ title: NEW_TITLE }} />
      <Screen>
        <RoutineEditorView initial={initial} />
      </Screen>
    </>
  );
}

/** `app/routines/[id].tsx`: a stored routine in the editor; an invalid id is "Routine not found". */
export function EditRoutineScreen(): ReactElement {
  const { id } = useLocalSearchParams<{ id: string }>();
  const parsed = parseRoutineId(id);
  return (
    <>
      <Stack.Screen options={{ title: EDIT_TITLE }} />
      {parsed.ok ? <StoredRoutineEditor id={parsed.value} /> : <RoutineNotFound />}
    </>
  );
}
