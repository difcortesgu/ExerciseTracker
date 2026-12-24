import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { Text } from 'react-native';

import { createContainer } from '@core/di/container';
import { aResumableWorkout, FakeResumeWorkout } from '@test/fakes/fake-resume-workout';
import { withRoutineContainer } from '@test/support/routine-app-harness';

import {
  DiscardWorkoutToken,
  FindResumableWorkoutToken,
  SaveInterruptedWorkoutToken,
} from '../application/resume/resume-workout';

import { ResumePrompt } from './resume-prompt';

async function renderPrompt(resume: FakeResumeWorkout) {
  const container = createContainer()
    .register(FindResumableWorkoutToken, () => resume.findResumableWorkout)
    .register(DiscardWorkoutToken, () => resume.discardWorkout)
    .register(SaveInterruptedWorkoutToken, () => resume.saveInterruptedWorkout);
  return renderRouter(
    {
      index: ResumePrompt,
      'workout/resume': () => <Text>Resumed workout</Text>,
    },
    { initialUrl: '/', wrapper: withRoutineContainer(container) },
  );
}

const press = async (name: string) => fireEvent.press(await screen.findByRole('button', { name }));

describe('ResumePrompt (S4-19)', () => {
  it('shows nothing when there is no workout to resume', async () => {
    const resume = new FakeResumeWorkout(null);
    await renderPrompt(resume);

    await waitFor(() => expect(resume.resumes).toBe(0));
    expect(screen.queryByRole('header', { name: 'Resume workout?' })).not.toBeOnTheScreen();
  });

  it('asks "Resume workout?" with the routine name and the time so far', async () => {
    await renderPrompt(new FakeResumeWorkout(aResumableWorkout()));

    expect(await screen.findByRole('header', { name: 'Resume workout?' })).toBeOnTheScreen();
    expect(screen.getByText('Demo circuit, 12 min so far')).toBeOnTheScreen();
  });

  it('calls a quick workout "Quick workout"', async () => {
    await renderPrompt(
      new FakeResumeWorkout(aResumableWorkout({ kind: 'quick', routineName: null })),
    );

    expect(await screen.findByText('Quick workout, 12 min so far')).toBeOnTheScreen();
  });

  it('opens the resumed workout on Resume', async () => {
    await renderPrompt(new FakeResumeWorkout(aResumableWorkout()));

    await press('Resume');

    expect(await screen.findByText('Resumed workout')).toBeOnTheScreen();
  });

  it('asks again before discarding, and Keep leaves the journal alone', async () => {
    const resume = new FakeResumeWorkout(aResumableWorkout());
    await renderPrompt(resume);

    await press('Discard');
    expect(await screen.findByRole('header', { name: 'Discard this workout?' })).toBeOnTheScreen();
    await press('Keep it');

    expect(await screen.findByRole('header', { name: 'Resume workout?' })).toBeOnTheScreen();
    expect(resume.discards).toBe(0);
  });

  it('discards the workout once confirmed and goes away', async () => {
    const resume = new FakeResumeWorkout(aResumableWorkout());
    await renderPrompt(resume);

    await press('Discard');
    await press('Discard workout');

    await waitFor(() => expect(resume.discards).toBe(1));
    expect(screen.queryByRole('header', { name: 'Resume workout?' })).not.toBeOnTheScreen();
  });

  it('offers to save an old workout as ended early instead of resuming it', async () => {
    const resume = new FakeResumeWorkout(aResumableWorkout({ stale: true }));
    await renderPrompt(resume);

    expect(await screen.findByRole('header', { name: 'Unfinished workout' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Resume' })).not.toBeOnTheScreen();
    await press('Save as ended early');

    await waitFor(() => expect(resume.interruptedSaves).toBe(1));
    expect(screen.queryByRole('header', { name: 'Unfinished workout' })).not.toBeOnTheScreen();
  });

  it('says the saved workout cannot be read and lets the user discard it', async () => {
    const resume = new FakeResumeWorkout(aResumableWorkout());
    resume.makeCorrupt();
    await renderPrompt(resume);

    expect(await screen.findByRole('header', { name: 'Workout cannot be read' })).toBeOnTheScreen();
    await press('Discard');

    await waitFor(() => expect(resume.discards).toBe(1));
    expect(screen.queryByRole('header', { name: 'Workout cannot be read' })).not.toBeOnTheScreen();
  });
});
