/**
 * S2-24 — Demo routine acceptance test (outside-in, written before the editor existed).
 *
 * Builds demo 2 of docs/sprints/sprint-2.md through the UI, by accessibility labels only, with the
 * real routines use cases over in-memory fakes, and checks demo 3: the stored tree, the Ready
 * status and the preview (about 7 min 48 s, 11 steps in order).
 */
import '@test/support/routine-animation-harness';
import { fireEvent, screen, waitFor, within } from 'expo-router/testing-library';

import { toSeconds } from '@shared/domain/duration';
import {
  BODYWEIGHT_SQUAT,
  PUSHUPS,
  renderRoutinesApp,
  routineHarness,
} from '@test/support/routine-app-harness';
import { unwrap } from '@test/support/unwrap';

import type { Block, ExerciseStep, RestStep, Routine } from '../domain/routine';

async function addToBlock(addLabel: string, kind: 'Exercise' | 'Rest' | 'Block'): Promise<void> {
  await fireEvent.press(screen.getByRole('button', { name: addLabel }));
  const menu = await screen.findByLabelText('Add menu');
  await fireEvent.press(within(menu).getByRole('button', { name: kind }));
}

async function pickExercise(search: string, name: string): Promise<void> {
  const picker = await screen.findByLabelText('Exercise picker');
  await fireEvent.changeText(within(picker).getByLabelText('Search exercises'), search);
  await fireEvent.press(
    await within(picker).findByRole('button', { name: new RegExp(`^${name}`) }),
  );
  await waitFor(() => expect(screen.queryByLabelText('Exercise picker')).not.toBeOnTheScreen());
}

async function buildDemoRoutine(): Promise<void> {
  await fireEvent.press(await screen.findByRole('button', { name: 'New routine' }));
  await fireEvent.changeText(await screen.findByLabelText('Routine name'), 'Demo circuit');

  await addToBlock('Add to top level', 'Block');
  await fireEvent.changeText(screen.getByLabelText('Rounds, Block'), '3');
  await fireEvent.changeText(screen.getByLabelText('Rest between rounds, Block'), '1:30');

  await addToBlock("Add to 'Block'", 'Exercise');
  await pickExercise('push', 'Pushups');
  await fireEvent.press(await screen.findByRole('radio', { name: 'Timed mode, Pushups' }));
  await fireEvent.changeText(screen.getByLabelText('Work duration, set 1, Pushups'), '0:40');

  await addToBlock("Add to 'Block'", 'Rest');
  await fireEvent.changeText(await screen.findByLabelText('Duration, Rest'), '20');

  await addToBlock("Add to 'Block'", 'Exercise');
  await pickExercise('squat', 'Bodyweight Squat');
  await fireEvent.changeText(await screen.findByLabelText('Reps, set 1, Bodyweight Squat'), '12');
}

function onlyChild(block: Block): Block {
  expect(block.children).toHaveLength(1);
  const [child] = block.children;
  if (child?.kind !== 'block') {
    throw new Error('The top level should hold one block.');
  }
  return child;
}

function expectDemoTree(routine: Routine): void {
  expect(routine.name).toBe('Demo circuit');
  const block = onlyChild(routine.root);
  expect(block.repeat).toBe(3);
  expect(toSeconds(block.restBetweenRounds)).toBe(90);
  const [pushups, rest, squats] = block.children as readonly [ExerciseStep, RestStep, ExerciseStep];
  expect(block.children.map((node) => node.kind)).toEqual(['exercise', 'rest', 'exercise']);
  expect(pushups).toMatchObject({ exerciseId: PUSHUPS.item.id, mode: 'timed' });
  expect(pushups.sets.map((set) => set.target.duration && toSeconds(set.target.duration))).toEqual([
    40,
  ]);
  expect(toSeconds(rest.duration)).toBe(20);
  expect(squats).toMatchObject({ exerciseId: BODYWEIGHT_SQUAT.item.id, mode: 'reps' });
  expect(squats.sets.map((set) => set.target.reps)).toEqual([12]);
}

const ROUND_STEPS = (round: number) => [
  `Pushups · 40 s · Round ${round}/3`,
  `Rest 20 s · Round ${round}/3`,
  `Bodyweight Squat · 12 reps · Round ${round}/3`,
];

describe('Demo routine, built through the UI (S2-24, demo criteria 1–3)', () => {
  it('stores the demo tree as Ready and previews about 7 min 48 s in the 11 steps of demo 3', async () => {
    const harness = routineHarness();
    await renderRoutinesApp(harness.container);
    expect(await screen.findByText('No routines yet')).toBeOnTheScreen();

    await buildDemoRoutine();
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Saved')).toBeOnTheScreen();
    await waitFor(() =>
      expect(screen.getByLabelText('Routine status')).toHaveTextContent('Ready · about 7 min 48 s'),
    );
    const [stored, ...others] = unwrap(await harness.store.list());
    expect(others).toHaveLength(0);
    expectDemoTree(stored?.routine ?? harness.nodeFactory.routine());

    await fireEvent.press(screen.getByRole('tab', { name: 'Preview' }));

    const preview = await screen.findByLabelText('Routine preview');
    expect(within(preview).getByText('about 7 min 48 s')).toBeOnTheScreen();
    expect(
      within(preview).getByText('1 min 48 s estimated for 3 rep-based sets'),
    ).toBeOnTheScreen();
    const steps = within(preview).getAllByTestId('preview-step');
    expect(steps).toHaveLength(11);
    const texts = steps.map((step) => step.props.accessibilityLabel as string);
    expect(texts.slice(0, 3)).toEqual(ROUND_STEPS(1).map((text, index) => `${index + 1}. ${text}`));
    expect(texts[3]).toMatch(/^4\. Rest 1 min 30 s · between rounds/);
    expect(texts.slice(4, 7)).toEqual(ROUND_STEPS(2).map((text, index) => `${index + 5}. ${text}`));
    expect(texts[7]).toMatch(/^8\. Rest 1 min 30 s · between rounds/);
    expect(texts.slice(8)).toEqual(ROUND_STEPS(3).map((text, index) => `${index + 9}. ${text}`));
  });
});
