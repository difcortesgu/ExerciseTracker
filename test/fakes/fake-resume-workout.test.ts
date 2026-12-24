import { unwrap } from '@test/support/unwrap';

import { aResumableWorkout, FakeResumeWorkout } from './fake-resume-workout';

describe('FakeResumeWorkout', () => {
  it('describes the journal until it is discarded', async () => {
    const fake = new FakeResumeWorkout(aResumableWorkout());
    expect(unwrap(await fake.findResumableWorkout())).not.toBeNull();

    await fake.discardWorkout();

    expect(unwrap(await fake.findResumableWorkout())).toBeNull();
    expect(fake.discards).toBe(1);
  });

  it('removes the journal when the interrupted workout is saved', async () => {
    const fake = new FakeResumeWorkout(aResumableWorkout({ stale: true }));

    await fake.saveInterruptedWorkout();

    expect(unwrap(await fake.findResumableWorkout())).toBeNull();
    expect(fake.interruptedSaves).toBe(1);
  });

  it('answers a corrupt journal until it is discarded', async () => {
    const fake = new FakeResumeWorkout(aResumableWorkout());
    fake.makeCorrupt();
    const found = await fake.findResumableWorkout();
    expect(found.ok ? null : found.error.code).toBe('workout.journalCorrupt');

    await fake.discardWorkout();

    expect((await fake.findResumableWorkout()).ok).toBe(true);
  });

  it('has nothing to resume without an arranged session', async () => {
    const result = await new FakeResumeWorkout(aResumableWorkout()).resumeWorkout();

    expect(result.ok ? null : result.error.code).toBe('workout.noJournal');
  });
});
