import { sql } from 'drizzle-orm';

import { GetExerciseReferencesToken } from '@modules/exercises/application/get-exercise-references';
import { CheckRoutineToken } from '@modules/routines/application/check-routine';
import { CreateExerciseStepToken } from '@modules/routines/application/create-exercise-step';
import { CreateRoutineToken } from '@modules/routines/application/create-routine';
import { DeleteRoutineToken } from '@modules/routines/application/delete-routine';
import { DuplicateRoutineToken } from '@modules/routines/application/duplicate-routine';
import { GetRoutineToken } from '@modules/routines/application/get-routine';
import { GetWorkoutPlanToken } from '@modules/routines/application/get-workout-plan';
import { ListRoutinesToken } from '@modules/routines/application/list-routines';
import { PreviewRoutineToken } from '@modules/routines/application/preview-routine';
import {
  RoutineNodeFactoryToken,
  RoutineTemplateRegistryToken,
} from '@modules/routines/application/routine-editing';
import {
  RoutineReaderToken,
  RoutineWriterToken,
} from '@modules/routines/application/routine-repository';
import { SaveRoutineToken } from '@modules/routines/application/save-routine';
import { ClockToken } from '@shared/application/clock';
import { IdGeneratorToken } from '@shared/application/id-generator';
import { LoggerToken } from '@shared/application/logger';
import { APP_MIGRATIONS } from '@shared/infrastructure/db/app-migrations';
import { SqliteDatabaseToken } from '@shared/infrastructure/db/sqlite-database';
import { SqliteDatabaseMigrator } from '@shared/infrastructure/db/sqlite-database-migrator';
import { aDemoRoutine, DEMO_EXERCISES } from '@test/builders/demo-routine';
import { exerciseIdOf } from '@test/builders/exercise.builder';
import { anExerciseReference } from '@test/builders/routine-dtos.builder';
import { FakeClock } from '@test/fakes/fake-clock';
import { FakeExerciseReferences } from '@test/fakes/fake-exercise-references';
import { RecordingLogger } from '@test/fakes/recording-logger';
import { SequentialIdGenerator } from '@test/fakes/sequential-id-generator';
import { createTestDatabase, type TestDatabase } from '@test/support/sqlite-test-database';
import { unwrap } from '@test/support/unwrap';

import { createContainer, type Container, type Resolver } from './container';
import { registerRoutines } from './routines-registrations';

let testDatabase: TestDatabase;
let exerciseReferences: FakeExerciseReferences;

/** The shared ports and the exercises use case the routines wiring depends on, as fakes. */
function createRoutinesContainer(): Container {
  return registerRoutines(
    createContainer()
      .register(LoggerToken, () => new RecordingLogger())
      .register(ClockToken, () => new FakeClock())
      .register(IdGeneratorToken, () => new SequentialIdGenerator('node'))
      .register(SqliteDatabaseToken, () => testDatabase.database)
      .register(GetExerciseReferencesToken, () => exerciseReferences.getExerciseReferences),
  );
}

beforeEach(async () => {
  testDatabase = createTestDatabase();
  unwrap(
    await new SqliteDatabaseMigrator({
      openDatabase: () => testDatabase.database,
      migrations: APP_MIGRATIONS,
    }).migrate(),
  );
  exerciseReferences = new FakeExerciseReferences([
    anExerciseReference().withId(DEMO_EXERCISES.pushups).named('Pushups').build(),
    anExerciseReference().withId(DEMO_EXERCISES.squats).named('Bodyweight Squat').build(),
  ]);
});

afterEach(() => {
  testDatabase.close();
});

describe('registerRoutines', () => {
  it.each([
    ['CreateRoutine', (r: Resolver) => r.resolve(CreateRoutineToken)],
    ['GetRoutine', (r: Resolver) => r.resolve(GetRoutineToken)],
    ['SaveRoutine', (r: Resolver) => r.resolve(SaveRoutineToken)],
    ['ListRoutines', (r: Resolver) => r.resolve(ListRoutinesToken)],
    ['DuplicateRoutine', (r: Resolver) => r.resolve(DuplicateRoutineToken)],
    ['DeleteRoutine', (r: Resolver) => r.resolve(DeleteRoutineToken)],
    ['CheckRoutine', (r: Resolver) => r.resolve(CheckRoutineToken)],
    ['PreviewRoutine', (r: Resolver) => r.resolve(PreviewRoutineToken)],
    ['CreateExerciseStep', (r: Resolver) => r.resolve(CreateExerciseStepToken)],
    ['GetWorkoutPlan', (r: Resolver) => r.resolve(GetWorkoutPlanToken)],
  ] as const)('registers the %s use case', (_useCase, resolveUseCase) => {
    expect(resolveUseCase(createRoutinesContainer())).toEqual(expect.any(Function));
  });

  it('loads the workout plan of a saved ready routine (S3-03)', async () => {
    const container = createRoutinesContainer();
    unwrap(await container.resolve(SaveRoutineToken)(aDemoRoutine()));

    const plan = unwrap(await container.resolve(GetWorkoutPlanToken)(aDemoRoutine().id));

    expect(plan.routine.name).toBe('Demo circuit');
    expect(plan.exercises.size).toBe(2);
  });

  it('gives new nodes ids from the IdGenerator', () => {
    const factory = createRoutinesContainer().resolve(RoutineNodeFactoryToken);

    expect([factory.block().id, factory.rest().id]).toEqual(['node-1', 'node-2']);
  });

  it('offers the built-in templates', () => {
    const registry = createRoutinesContainer().resolve(RoutineTemplateRegistryToken);

    expect(registry.list().map(({ key }) => key)).toEqual([
      'tabata',
      'emom',
      'superset',
      'pyramid',
    ]);
  });

  it('uses one SQLite store for reads and writes', () => {
    const container = createRoutinesContainer();

    expect(container.resolve(RoutineReaderToken)).toBe(container.resolve(RoutineWriterToken));
  });

  it('saves a routine in the app database and lists it with its estimate', async () => {
    const container = createRoutinesContainer();

    const saved = unwrap(await container.resolve(SaveRoutineToken)(aDemoRoutine()));
    const listed = unwrap(await container.resolve(ListRoutinesToken)());

    expect(saved.check.status).toBe('ready');
    expect(listed).toEqual([
      expect.objectContaining({
        name: 'Demo circuit',
        exerciseCount: 2,
        readiness: { status: 'ready', estimate: expect.objectContaining({ repBasedStepCount: 3 }) },
      }),
    ]);
    expect(testDatabase.database.all(sql`SELECT id FROM routines`)).toEqual([{ id: 'demo' }]);
  });

  it('builds exercise steps from the exercises the library knows', async () => {
    const step = unwrap(
      await createRoutinesContainer().resolve(CreateExerciseStepToken)(
        exerciseIdOf(DEMO_EXERCISES.squats),
      ),
    );

    expect(step).toEqual(
      expect.objectContaining({ id: 'node-1', exerciseId: DEMO_EXERCISES.squats }),
    );
  });
});
