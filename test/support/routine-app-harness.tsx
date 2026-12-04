import { router, Slot } from 'expo-router';
import { act, renderRouter, screen } from 'expo-router/testing-library';
import type { ReactElement, ReactNode } from 'react';
import { Text } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { createContainer, type Container } from '@core/di/container';
import { AppStack, DependencyProvider } from '@core/presentation';
import { domainError } from '@shared/domain/domain-error';
import type { ExerciseId } from '@shared/domain/ids';
import { err, ok } from '@shared/domain/result';
import { anEstimate, aRoutinePreview } from '@test/builders/routine-dtos.builder';
import { anExerciseListItem } from '@test/builders/exercise-dtos.builder';
import { FakeClock } from '@test/fakes/fake-clock';
import { FakeExerciseReferences } from '@test/fakes/fake-exercise-references';
import { InMemoryRoutineStore } from '@test/fakes/in-memory-routine-store';
import { RecordingLogger } from '@test/fakes/recording-logger';
import { SequentialIdGenerator } from '@test/fakes/sequential-id-generator';
import { searchingFind } from '@test/support/exercise-library-harness';
import { cachedImageUri, vocabularyOptions } from '@test/support/exercise-screen-harness';

import {
  FindExercisesToken,
  GetExerciseImageToken,
  GetExerciseReferencesToken,
  ListVocabularyOptionsToken,
  type ExerciseListItem,
  type ExerciseReference,
  type FindExercises,
  type GetExerciseReferences,
  type TrackedMetric,
} from '@modules/exercises';
import {
  CheckRoutineToken,
  CreateExerciseStepToken,
  CreateRoutineToken,
  DeleteRoutineToken,
  DuplicateRoutineToken,
  EditRoutineScreen,
  GetRoutineToken,
  ListRoutinesToken,
  NewRoutineScreen,
  PreviewRoutineToken,
  RoutineNodeFactoryToken,
  RoutinesScreen,
  RoutineTemplateRegistryToken,
  SaveRoutineToken,
  type CheckRoutine,
  type CreateExerciseStep,
  type CreateRoutine,
  type DeleteRoutine,
  type DuplicateRoutine,
  type GetRoutine,
  type ListRoutines,
  type PreviewRoutine,
  type Routine,
  type RoutineExercise,
  type RoutineNodeFactory,
  type SaveRoutine,
  type TemplateRegistry,
} from '@modules/routines';
import { createCheckRoutine } from '@modules/routines/application/check-routine';
import { createCreateExerciseStep } from '@modules/routines/application/create-exercise-step';
import { createCreateRoutine } from '@modules/routines/application/create-routine';
import { createDeleteRoutine } from '@modules/routines/application/delete-routine';
import { createDuplicateRoutine } from '@modules/routines/application/duplicate-routine';
import { createGetRoutine } from '@modules/routines/application/get-routine';
import { createListRoutines } from '@modules/routines/application/list-routines';
import { createPreviewRoutine } from '@modules/routines/application/preview-routine';
import { createSaveRoutine } from '@modules/routines/application/save-routine';
import { exerciseIdsOf } from '@modules/routines/domain/routine-iterator';
import { createRoutineNodeFactory } from '@modules/routines/domain/routine-node-factory';
import {
  BUILT_IN_TEMPLATES,
  createTemplateRegistry,
} from '@modules/routines/domain/routine-templates';
import {
  GetUnitPreferencesToken,
  SetUnitPreferencesToken,
  type GetUnitPreferences,
  type SetUnitPreferences,
  type UnitPreferences,
} from '@modules/settings';

/**
 * Test harness of the routines screens (S2-16 to S2-24): the **real** routines use cases and domain
 * services wired over in-memory fakes (routine store, clock, ids, logger), an exercise library
 * stub for the picker (search by name, as the exercises screen tests do) and an exercise lookup
 * over the same library. Screens are rendered in the production navigation (root stack, tabs
 * underneath), so the acceptance test (S2-24) drives the app as the user does.
 */

/** One exercise of the stubbed library: what the picker lists and the lookup resolves. */
export interface LibraryExercise {
  readonly item: ExerciseListItem;
  readonly trackedMetrics: readonly TrackedMetric[];
  readonly isArchived?: boolean;
}

export const libraryExercise = (
  id: string,
  name: string,
  trackedMetrics: readonly TrackedMetric[],
): LibraryExercise =>
  Object.freeze({
    item: anExerciseListItem().withId(id).named(name).with({ coverImage: null }).build(),
    trackedMetrics: Object.freeze([...trackedMetrics]),
  });

/** The demo library (S2-24): "Pushups" and "Bodyweight Squat" track reps (and weight). */
export const PUSHUPS = libraryExercise('pushups', 'Pushups', ['reps']);
export const BODYWEIGHT_SQUAT = libraryExercise('bodyweight-squat', 'Bodyweight Squat', [
  'reps',
  'weight',
]);
export const DEMO_LIBRARY: readonly LibraryExercise[] = Object.freeze([PUSHUPS, BODYWEIGHT_SQUAT]);

export const METRIC_UNITS: UnitPreferences = Object.freeze({ weight: 'kg', distance: 'metric' });

const toReference = ({ item, trackedMetrics, isArchived }: LibraryExercise): ExerciseReference =>
  Object.freeze({
    id: item.id,
    name: item.name,
    isCustom: item.isCustom,
    isArchived: isArchived ?? false,
    trackedMetrics,
  });

/** The exercise lookup over the library (archived included, unknown ids absent, S2-12). */
export const referencesOf = (library: readonly LibraryExercise[]): FakeExerciseReferences =>
  new FakeExerciseReferences(library.map(toReference));

export interface RoutineUseCases {
  readonly createRoutine: CreateRoutine;
  readonly getRoutine: GetRoutine;
  readonly saveRoutine: SaveRoutine;
  readonly listRoutines: ListRoutines;
  readonly duplicateRoutine: DuplicateRoutine;
  readonly deleteRoutine: DeleteRoutine;
  readonly checkRoutine: CheckRoutine;
  readonly previewRoutine: PreviewRoutine;
  readonly createExerciseStep: CreateExerciseStep;
  readonly getUnitPreferences: GetUnitPreferences;
  readonly setUnitPreferences: SetUnitPreferences;
  readonly findExercises: FindExercises;
  readonly getExerciseReferences: GetExerciseReferences;
}

export interface RoutineHarness {
  readonly container: Container;
  readonly store: InMemoryRoutineStore;
  readonly clock: FakeClock;
  readonly logger: RecordingLogger;
  readonly nodeFactory: RoutineNodeFactory;
}

export interface RoutineHarnessOptions {
  readonly library?: readonly LibraryExercise[];
  readonly units?: UnitPreferences;
  readonly templates?: TemplateRegistry;
  /** Replaces use cases (failures, pending answers, recorded calls). */
  readonly overrides?: Partial<RoutineUseCases>;
}

interface HarnessParts extends Omit<RoutineHarness, 'container'> {
  /** Resolved only when a screen asks for templates (built-ins unless given). */
  readonly templates: () => TemplateRegistry;
  readonly ids: SequentialIdGenerator;
  readonly library: readonly LibraryExercise[];
  readonly units: UnitPreferences;
}

function harnessParts(options: RoutineHarnessOptions): HarnessParts {
  const ids = new SequentialIdGenerator('node');
  return {
    ids,
    store: new InMemoryRoutineStore(),
    clock: new FakeClock(),
    logger: new RecordingLogger(),
    nodeFactory: createRoutineNodeFactory(() => ids.next()),
    templates: () => options.templates ?? createTemplateRegistry(BUILT_IN_TEMPLATES),
    library: options.library ?? DEMO_LIBRARY,
    units: options.units ?? METRIC_UNITS,
  };
}

/** Use cases every harness shares: units, the exercise library and its lookup. */
function sharedUseCases({ library, units }: HarnessParts) {
  return {
    getUnitPreferences: (): ReturnType<GetUnitPreferences> => Promise.resolve(ok(units)),
    setUnitPreferences: (): ReturnType<SetUnitPreferences> => Promise.resolve(ok(undefined)),
    findExercises: searchingFind(library.map((exercise) => exercise.item)).findExercises,
    getExerciseReferences: referencesOf(library).getExerciseReferences,
  };
}

function realUseCases(parts: HarnessParts): RoutineUseCases {
  const { store, clock, logger, nodeFactory, ids } = parts;
  const shared = sharedUseCases(parts);
  const { getExerciseReferences } = shared;
  return {
    ...shared,
    createRoutine: createCreateRoutine({ nodeFactory }),
    getRoutine: createGetRoutine({ reader: store, logger }),
    saveRoutine: createSaveRoutine({ writer: store, getExerciseReferences, clock, logger }),
    listRoutines: createListRoutines({ reader: store, getExerciseReferences, logger }),
    duplicateRoutine: createDuplicateRoutine({
      reader: store,
      writer: store,
      newId: () => ids.next(),
      clock,
      logger,
    }),
    deleteRoutine: createDeleteRoutine({ writer: store, logger }),
    checkRoutine: createCheckRoutine({ getExerciseReferences, logger }),
    previewRoutine: createPreviewRoutine({ getExerciseReferences, logger }),
    createExerciseStep: createCreateExerciseStep({ getExerciseReferences, nodeFactory, logger }),
  };
}

const notStubbed = (useCase: string) => () =>
  Promise.reject(new Error(`${useCase} is not stubbed in this test.`));

/** The library entries of the exercises a routine refers to, as `RoutineExercises`. */
function routineExercisesOf(routine: Routine, library: readonly LibraryExercise[]) {
  return new Map(
    [...exerciseIdsOf(routine)].map((id): [ExerciseId, RoutineExercise] => {
      const found = library.find((exercise) => exercise.item.id === id);
      return [
        id,
        found === undefined
          ? { status: 'unknown', id }
          : { status: 'available', ...toReference(found) },
      ];
    }),
  );
}

/**
 * Typed stubs for screen tests: a Ready check over the library (the demo estimate), the default
 * preview, an empty list; writes must be stubbed by the test (they reject otherwise).
 */
function stubbedUseCases(parts: HarnessParts): RoutineUseCases {
  const { nodeFactory, library } = parts;
  return {
    ...sharedUseCases(parts),
    createRoutine: () => nodeFactory.routine(),
    getRoutine: notStubbed('GetRoutine'),
    saveRoutine: notStubbed('SaveRoutine'),
    listRoutines: () => Promise.resolve(ok([])),
    duplicateRoutine: notStubbed('DuplicateRoutine'),
    deleteRoutine: notStubbed('DeleteRoutine'),
    checkRoutine: (routine) =>
      Promise.resolve(
        ok({
          status: 'ready',
          estimate: anEstimate().build(),
          exercises: routineExercisesOf(routine, library),
        }),
      ),
    previewRoutine: () => Promise.resolve(ok(aRoutinePreview().build())),
    createExerciseStep: (exerciseId) => {
      const found = library.find((exercise) => exercise.item.id === exerciseId);
      return Promise.resolve(
        found === undefined
          ? err(domainError('routines.unknownExercise', 'No such exercise.'))
          : ok(nodeFactory.exerciseStep(exerciseId, found.trackedMetrics)),
      );
    },
  };
}

function containerFor(parts: HarnessParts, useCases: RoutineUseCases): Container {
  return createContainer()
    .register(RoutineNodeFactoryToken, () => parts.nodeFactory)
    .register(RoutineTemplateRegistryToken, parts.templates)
    .register(CreateRoutineToken, () => useCases.createRoutine)
    .register(GetRoutineToken, () => useCases.getRoutine)
    .register(SaveRoutineToken, () => useCases.saveRoutine)
    .register(ListRoutinesToken, () => useCases.listRoutines)
    .register(DuplicateRoutineToken, () => useCases.duplicateRoutine)
    .register(DeleteRoutineToken, () => useCases.deleteRoutine)
    .register(CheckRoutineToken, () => useCases.checkRoutine)
    .register(PreviewRoutineToken, () => useCases.previewRoutine)
    .register(CreateExerciseStepToken, () => useCases.createExerciseStep)
    .register(GetUnitPreferencesToken, () => useCases.getUnitPreferences)
    .register(SetUnitPreferencesToken, () => useCases.setUnitPreferences)
    .register(FindExercisesToken, () => useCases.findExercises)
    .register(ListVocabularyOptionsToken, () => () => Promise.resolve(ok(vocabularyOptions)))
    .register(
      GetExerciseImageToken,
      () => (image) =>
        Promise.resolve({ status: 'available' as const, uri: cachedImageUri(image) }),
    )
    .register(GetExerciseReferencesToken, () => useCases.getExerciseReferences);
}

function harnessWith(
  options: RoutineHarnessOptions,
  buildUseCases: (parts: HarnessParts) => RoutineUseCases,
): RoutineHarness {
  const parts = harnessParts(options);
  const container = containerFor(parts, { ...buildUseCases(parts), ...options.overrides });
  const { store, clock, logger, nodeFactory } = parts;
  return { container, store, clock, logger, nodeFactory };
}

/** The **real** routines use cases over in-memory fakes (acceptance tests, S2-24). */
export function routineHarness(options: RoutineHarnessOptions = {}): RoutineHarness {
  return harnessWith(options, realUseCases);
}

/** Typed use-case stubs (screen and view-model tests), overridable per test. */
export function stubbedRoutineHarness(options: RoutineHarnessOptions = {}): RoutineHarness {
  return harnessWith(options, stubbedUseCases);
}

/** RNTL `wrapper` providing `container` inside the gesture root, as `AppShell` does in production. */
export function withRoutineContainer(container: Container) {
  return function RoutineContainerWrapper({
    children,
  }: {
    readonly children: ReactNode;
  }): ReactElement {
    return (
      <GestureHandlerRootView style={{ flex: 1 }}>
        <DependencyProvider resolver={container}>{children}</DependencyProvider>
      </GestureHandlerRootView>
    );
  };
}

function routeStandIn(name: string) {
  return function RouteStandIn(): ReactElement {
    return <Text>{name}</Text>;
  };
}

/**
 * Renders the app navigation as in production — root stack, tabs underneath, the routine editor
 * on top — wired to `container`, starting at `initialUrl` (default: the Routines tab).
 */
export async function renderRoutinesApp(container: Container, initialUrl = '/routines') {
  return renderRouter(
    {
      _layout: AppStack,
      '(tabs)/_layout': () => <Slot />,
      '(tabs)/routines': RoutinesScreen,
      '(tabs)/settings': routeStandIn('Settings tab'),
      'routines/new': NewRoutineScreen,
      'routines/[id]': EditRoutineScreen,
    },
    { initialUrl, wrapper: withRoutineContainer(container) },
  );
}

/**
 * Opens the editor on a stored `routine` (Routines tab underneath, so "back" works), with typed
 * stubs unless overridden, and waits until the editor shows.
 */
export async function renderRoutineEditor(routine: Routine, options: RoutineHarnessOptions = {}) {
  const harness = stubbedRoutineHarness({
    ...options,
    overrides: { getRoutine: () => Promise.resolve(ok(routine)), ...options.overrides },
  });
  const view = await renderRoutinesApp(harness.container, '/routines');
  await act(() => router.push(`/routines/${routine.id}`));
  await screen.findByLabelText('Routine name');
  return { view, harness };
}
