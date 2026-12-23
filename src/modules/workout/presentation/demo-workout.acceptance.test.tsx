/**
 * S3-22 — Demo workout acceptance test (outside-in, written before the player existed).
 *
 * Drives the Workout tab and the player as the user does (accessibility labels only), with the real
 * routines use cases, plan, session and cue subscribers over in-memory fakes, `FakeClock` and a
 * manual ticker. Checks demo criteria: the cue table (A6), the summary and the background case.
 */
import '@test/support/routine-animation-harness';
import { fireEvent, screen, within } from 'expo-router/testing-library';

import {
  renderWorkoutApp,
  workoutHarness,
  type WorkoutHarness,
} from '@test/support/workout-app-harness';

jest.mock('expo-audio', () =>
  jest.requireActual<typeof import('@test/support/in-memory-expo-audio')>(
    '@test/support/in-memory-expo-audio',
  ),
);

const SHORT_BEEPS_PER_WORKOUT = 27; // 9 timed steps (countdown, 3 Pushups, 3 rests of 20 s, 2 of 90 s) x 3
const DEMO_TIMELINE_SECONDS = {
  squatsDone: [72, 240, 396],
  pauseAt: 170,
  pauseFor: 10,
} as const;
const TOTAL_TEXT = '6 min 36 s'; // 5 + 360 + (7 + 8 + 6) + 10 s paused

async function startDemo(): Promise<void> {
  await fireEvent.press(await screen.findByRole('button', { name: /^Demo circuit/ }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Start' }));
  await screen.findByText('Get ready');
}

/** Presses Done on the Squats set running now and saves RPE 8 on its sheet if `rpe` is given. */
async function finishSquats(rpe?: number): Promise<void> {
  await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
  if (rpe === undefined) return;
  const sheet = await screen.findByLabelText('Log set');
  await fireEvent.press(within(sheet).getByRole('checkbox', { name: String(rpe) }));
  await fireEvent.press(within(sheet).getByRole('button', { name: 'Save' }));
}

function expectInOrder(actual: readonly string[], expected: readonly string[]): void {
  const found = expected.reduce((from, text) => {
    const index = actual.indexOf(text, from);
    expect(index).toBeGreaterThanOrEqual(from);
    return index + 1;
  }, 0);
  expect(found).toBeGreaterThan(0);
}

describe('Demo workout (S3-22)', () => {
  let app: WorkoutHarness;

  beforeEach(async () => {
    app = await workoutHarness();
    await renderWorkoutApp(app);
  });

  it('runs the whole demo circuit with its cues and ends with the expected summary', async () => {
    await startDemo();

    await app.runUntil(6);
    expect(screen.getByLabelText('0:39 remaining')).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Pushups' })).toBeOnTheScreen();

    await app.runUntil(65 + 7); // Squats set 1 runs 65 s .. Done at 72 s
    expect(screen.getByRole('header', { name: 'Squats' })).toBeOnTheScreen();
    await finishSquats(8);
    expect(screen.getByRole('header', { name: 'Rest' })).toBeOnTheScreen();

    await app.runUntil(DEMO_TIMELINE_SECONDS.pauseAt);
    await fireEvent.press(screen.getByRole('button', { name: 'Pause' }));
    expect(screen.getByLabelText('Paused')).toBeOnTheScreen();
    await app.runFor(DEMO_TIMELINE_SECONDS.pauseFor);
    await fireEvent.press(screen.getByRole('button', { name: 'Resume' }));

    await app.runUntil(232 + 8); // Squats set 2 starts at 232 s (pause included)
    await finishSquats();
    await app.runUntil(390 + 6); // Squats set 3 starts at 390 s
    await finishSquats();

    expect(await screen.findByText('Completed')).toBeOnTheScreen();
    expect(screen.getByLabelText(`Total time ${TOTAL_TEXT}`)).toBeOnTheScreen();
    expect(screen.getAllByLabelText(/^(Pushups|Squats), Round \d\/3/)).toHaveLength(6);
    expect(screen.getByLabelText('Squats, Round 1/3: 12 reps · RPE 8')).toBeOnTheScreen();
    expect(screen.getByLabelText('Squats, Round 2/3: 12 reps')).toBeOnTheScreen();

    const { spoken, sounds, haptics } = app.cues();
    expectInOrder(spoken, [
      'Get ready. First: Pushups',
      'Pushups, 40 seconds',
      'Rest. Next: Squats',
      'Squats, 12 reps',
      'Paused',
      'Workout complete',
    ]);
    expect(spoken.at(-1)).toBe('Workout complete');
    expect(sounds.filter((sound) => sound === 'shortBeep')).toHaveLength(SHORT_BEEPS_PER_WORKOUT);
    expect(haptics.at(-1)).toBe('success');
    expect(app.keepAwake.isActive).toBe(false);
  });

  it('plays no cue while the app is in the background and replays none on return', async () => {
    await startDemo();
    await app.runUntil(66);
    await finishSquats(); // Rest of 90 s runs 66 s .. 156 s
    // Close the Done sheet, so the check below is about the return opening none (S3-19).
    await fireEvent.press(
      within(await screen.findByLabelText('Log set')).getByRole('button', { name: 'Close' }),
    );
    await app.runUntil(80);
    const before = app.cues();

    await app.awayFor(55);

    expect(app.cues()).toEqual(before);
    expect(screen.getByRole('header', { name: 'Rest' })).toBeOnTheScreen();
    expect(screen.getByLabelText('0:21 remaining')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Log set')).not.toBeOnTheScreen();
  });
});
