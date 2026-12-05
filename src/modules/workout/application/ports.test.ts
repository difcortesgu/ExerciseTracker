import { AudioCuePlayerToken } from './audio-cue-player';
import { HapticFeedbackToken } from './haptic-feedback';
import { ScreenKeepAwakeToken } from './screen-keep-awake';
import { SpeechSynthesizerToken } from './speech-synthesizer';
import { StartWorkoutToken } from './start-workout';
import { TickerToken } from './ticker';
import { WorkoutCueSubscribersToken } from './workout-event-bus';
import { PrefillChainToken, StepKindRegistryToken, TimerEngineToken } from './workout-services';

const TOKENS = [
  // Ports (implemented by infrastructure adapters, wired in src/core/di)
  [AudioCuePlayerToken, 'workout.AudioCuePlayer'],
  [SpeechSynthesizerToken, 'workout.SpeechSynthesizer'],
  [HapticFeedbackToken, 'workout.HapticFeedback'],
  [ScreenKeepAwakeToken, 'workout.ScreenKeepAwake'],
  [TickerToken, 'workout.Ticker'],
  // Domain services and the cue subscribers, built once by the composition root (ADR-006)
  [StepKindRegistryToken, 'workout.StepKindRegistry'],
  [TimerEngineToken, 'workout.TimerEngine'],
  [PrefillChainToken, 'workout.PrefillChain'],
  [WorkoutCueSubscribersToken, 'workout.CueSubscribers'],
  // Use cases (resolved by presentation)
  [StartWorkoutToken, 'workout.StartWorkout'],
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
