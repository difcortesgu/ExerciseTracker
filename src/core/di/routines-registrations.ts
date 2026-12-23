import { GetExerciseReferencesToken } from '@modules/exercises/application/get-exercise-references';
import { CheckRoutineToken, createCheckRoutine } from '@modules/routines/application/check-routine';
import {
  createCreateExerciseStep,
  CreateExerciseStepToken,
} from '@modules/routines/application/create-exercise-step';
import {
  createCreateRoutine,
  CreateRoutineToken,
} from '@modules/routines/application/create-routine';
import {
  createDeleteRoutine,
  DeleteRoutineToken,
} from '@modules/routines/application/delete-routine';
import {
  createDuplicateRoutine,
  DuplicateRoutineToken,
} from '@modules/routines/application/duplicate-routine';
import { createGetRoutine, GetRoutineToken } from '@modules/routines/application/get-routine';
import {
  createGetWorkoutPlan,
  GetWorkoutPlanToken,
} from '@modules/routines/application/get-workout-plan';
import { createListRoutines, ListRoutinesToken } from '@modules/routines/application/list-routines';
import {
  createPreviewRoutine,
  PreviewRoutineToken,
} from '@modules/routines/application/preview-routine';
import {
  RoutineNodeFactoryToken,
  RoutineTemplateRegistryToken,
} from '@modules/routines/application/routine-editing';
import {
  RoutineReaderToken,
  RoutineWriterToken,
} from '@modules/routines/application/routine-repository';
import { createSaveRoutine, SaveRoutineToken } from '@modules/routines/application/save-routine';
import {
  createRoutineNodeFactory,
  type NodeIdSource,
} from '@modules/routines/domain/routine-node-factory';
import {
  BUILT_IN_TEMPLATES,
  createTemplateRegistry,
} from '@modules/routines/domain/routine-templates';
import { SqliteRoutineStore } from '@modules/routines/infrastructure/sqlite-routine-store';
import { ClockToken } from '@shared/application/clock';
import { createToken } from '@shared/application/di/token';
import { IdGeneratorToken } from '@shared/application/id-generator';
import { LoggerToken } from '@shared/application/logger';
import { SqliteDatabaseToken } from '@shared/infrastructure/db/sqlite-database';

import type { Container, Resolver } from './container';

/**
 * Routines module wiring (Sprint 2, ADR-005), part of the composition root: one SQLite store for
 * both repository ports, the node factory and template registry the editor uses, and the use
 * cases. Expects `LoggerToken`, `ClockToken`, `IdGeneratorToken`, `SqliteDatabaseToken` and the
 * exercises `GetExerciseReferencesToken` to be registered by the caller. Lazy singletons: nothing
 * (not even the database) is touched before a screen resolves it.
 */
export function registerRoutines(container: Container): Container {
  return registerRoutineUseCases(registerRoutineServices(container));
}

/** Composition-root-only token: the single adapter instance behind both repository ports. */
const SqliteRoutineStoreToken = createToken<SqliteRoutineStore>('routines.SqliteRoutineStore');

/** New node ids come from the shared `IdGenerator`, drawn at the moment a node is created. */
const nodeIds =
  (resolver: Resolver): NodeIdSource =>
  () =>
    resolver.resolve(IdGeneratorToken).next();

/** Ports → adapters and the domain services of the editor. */
function registerRoutineServices(container: Container): Container {
  return (
    container
      // One adapter instance implements both ports (ADR-005 §4).
      .register(
        SqliteRoutineStoreToken,
        (resolver) => new SqliteRoutineStore(resolver.resolve(SqliteDatabaseToken)),
      )
      .register(RoutineReaderToken, (resolver) => resolver.resolve(SqliteRoutineStoreToken))
      .register(RoutineWriterToken, (resolver) => resolver.resolve(SqliteRoutineStoreToken))
      .register(RoutineNodeFactoryToken, (resolver) => createRoutineNodeFactory(nodeIds(resolver)))
      .register(RoutineTemplateRegistryToken, () => createTemplateRegistry(BUILT_IN_TEMPLATES))
  );
}

/** What every use case that resolves exercises needs. */
function inspectionDependencies(resolver: Resolver) {
  return {
    getExerciseReferences: resolver.resolve(GetExerciseReferencesToken),
    logger: resolver.resolve(LoggerToken),
  };
}

function registerRoutineUseCases(container: Container): Container {
  return (
    container
      .register(CreateRoutineToken, (resolver) =>
        createCreateRoutine({ nodeFactory: resolver.resolve(RoutineNodeFactoryToken) }),
      )
      .register(GetRoutineToken, (resolver) =>
        createGetRoutine({
          reader: resolver.resolve(RoutineReaderToken),
          logger: resolver.resolve(LoggerToken),
        }),
      )
      .register(SaveRoutineToken, (resolver) =>
        createSaveRoutine({
          ...inspectionDependencies(resolver),
          writer: resolver.resolve(RoutineWriterToken),
          clock: resolver.resolve(ClockToken),
        }),
      )
      .register(ListRoutinesToken, (resolver) =>
        createListRoutines({
          ...inspectionDependencies(resolver),
          reader: resolver.resolve(RoutineReaderToken),
        }),
      )
      .register(DuplicateRoutineToken, (resolver) =>
        createDuplicateRoutine({
          reader: resolver.resolve(RoutineReaderToken),
          writer: resolver.resolve(RoutineWriterToken),
          newId: nodeIds(resolver),
          clock: resolver.resolve(ClockToken),
          logger: resolver.resolve(LoggerToken),
        }),
      )
      .register(DeleteRoutineToken, (resolver) =>
        createDeleteRoutine({
          writer: resolver.resolve(RoutineWriterToken),
          logger: resolver.resolve(LoggerToken),
        }),
      )
      .register(CheckRoutineToken, (resolver) =>
        createCheckRoutine(inspectionDependencies(resolver)),
      )
      .register(PreviewRoutineToken, (resolver) =>
        createPreviewRoutine(inspectionDependencies(resolver)),
      )
      .register(CreateExerciseStepToken, (resolver) =>
        createCreateExerciseStep({
          ...inspectionDependencies(resolver),
          nodeFactory: resolver.resolve(RoutineNodeFactoryToken),
        }),
      )
      // Public use case of the workout module's player (S3-03, ADR-006 §T8).
      .register(GetWorkoutPlanToken, (resolver) =>
        createGetWorkoutPlan({
          ...inspectionDependencies(resolver),
          reader: resolver.resolve(RoutineReaderToken),
        }),
      )
  );
}
