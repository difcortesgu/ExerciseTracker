import { CheckRoutineToken } from './check-routine';
import { CreateExerciseStepToken } from './create-exercise-step';
import { CreateRoutineToken } from './create-routine';
import { DeleteRoutineToken } from './delete-routine';
import { DuplicateRoutineToken } from './duplicate-routine';
import { GetRoutineToken } from './get-routine';
import { GetWorkoutPlanToken } from './get-workout-plan';
import { ListRoutinesToken } from './list-routines';
import { PreviewRoutineToken } from './preview-routine';
import { RoutineNodeFactoryToken, RoutineTemplateRegistryToken } from './routine-editing';
import { RoutineReaderToken, RoutineWriterToken } from './routine-repository';
import { SaveRoutineToken } from './save-routine';

const TOKENS = [
  // Ports (implemented by infrastructure adapters, wired in src/core/di)
  [RoutineReaderToken, 'routines.RoutineReader'],
  [RoutineWriterToken, 'routines.RoutineWriter'],
  // Domain services built once by the composition root (ADR-005 §T7)
  [RoutineNodeFactoryToken, 'routines.RoutineNodeFactory'],
  [RoutineTemplateRegistryToken, 'routines.RoutineTemplateRegistry'],
  // Use cases (resolved by presentation)
  [CreateRoutineToken, 'routines.CreateRoutine'],
  [GetRoutineToken, 'routines.GetRoutine'],
  [SaveRoutineToken, 'routines.SaveRoutine'],
  [ListRoutinesToken, 'routines.ListRoutines'],
  [DuplicateRoutineToken, 'routines.DuplicateRoutine'],
  [DeleteRoutineToken, 'routines.DeleteRoutine'],
  [CheckRoutineToken, 'routines.CheckRoutine'],
  [PreviewRoutineToken, 'routines.PreviewRoutine'],
  [CreateExerciseStepToken, 'routines.CreateExerciseStep'],
  // Public use case for the workout module (Sprint 3, S3-03)
  [GetWorkoutPlanToken, 'routines.GetWorkoutPlan'],
] as const;

describe('routines port, service and use-case tokens', () => {
  it.each(TOKENS)('names its token after the port or use case (%#)', (token, description) => {
    expect(token.description).toBe(description);
  });

  it('gives every port and use case its own token', () => {
    const keys = TOKENS.map(([token]) => token.key);

    expect(new Set(keys).size).toBe(keys.length);
  });
});
