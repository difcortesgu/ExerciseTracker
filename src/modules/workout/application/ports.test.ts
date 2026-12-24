import { AudioCuePlayerToken } from './ports/audio-cue-player';
import { HapticFeedbackToken } from './ports/haptic-feedback';
import { JournalStoreToken } from './ports/journal-store';
import { LastSessionLookupToken } from './ports/last-session-lookup';
import { SessionRecorderToken } from './ports/session-recorder';
import { StartQuickWorkoutToken } from './quick/start-quick-workout';
import {
  DiscardWorkoutToken,
  FindResumableWorkoutToken,
  ResumeWorkoutToken,
  SaveInterruptedWorkoutToken,
} from './resume/resume-workout';
import { ScreenKeepAwakeToken } from './ports/screen-keep-awake';
import { SpeechSynthesizerToken } from './ports/speech-synthesizer';
import { StartWorkoutToken } from './start-workout';
import { TickerToken } from './ports/ticker';
import { WorkoutCueSubscribersToken } from './cues/workout-event-bus';
import { PrefillChainToken, StepKindRegistryToken, TimerEngineToken } from './workout-services';
import { WorkoutSlotToken } from './workout-slot';

const TOKENS = [
  // Ports (implemented by infrastructure adapters, wired in src/core/di)
  [AudioCuePlayerToken, 'workout.AudioCuePlayer'],
  [SpeechSynthesizerToken, 'workout.SpeechSynthesizer'],
  [HapticFeedbackToken, 'workout.HapticFeedback'],
  [ScreenKeepAwakeToken, 'workout.ScreenKeepAwake'],
  [TickerToken, 'workout.Ticker'],
  // Sprint 4 ports (ADR-007): the journal adapter, and two ports history implements (DIP)
  [JournalStoreToken, 'workout.JournalStore'],
  [SessionRecorderToken, 'workout.SessionRecorder'],
  [LastSessionLookupToken, 'workout.LastSessionLookup'],
  // Domain services and the cue subscribers, built once by the composition root (ADR-006)
  [StepKindRegistryToken, 'workout.StepKindRegistry'],
  [TimerEngineToken, 'workout.TimerEngine'],
  [PrefillChainToken, 'workout.PrefillChain'],
  [WorkoutCueSubscribersToken, 'workout.CueSubscribers'],
  [WorkoutSlotToken, 'workout.WorkoutSlot'],
  // Use cases (resolved by presentation)
  [StartWorkoutToken, 'workout.StartWorkout'],
  [StartQuickWorkoutToken, 'workout.StartQuickWorkout'],
  [FindResumableWorkoutToken, 'workout.FindResumableWorkout'],
  [ResumeWorkoutToken, 'workout.ResumeWorkout'],
  [DiscardWorkoutToken, 'workout.DiscardWorkout'],
  [SaveInterruptedWorkoutToken, 'workout.SaveInterruptedWorkout'],
] as const;

describe('workout port, service and use-case tokens', () => {
  it.each(TOKENS)('names its token after the port or use case (%#)', (token, description) => {
    expect(token.description).toBe(description);
  });

  it('gives every port and use case its own token', () => {
    const keys = TOKENS.map(([token]) => token.key);

    expect(new Set(keys).size).toBe(keys.length);
  });
});
