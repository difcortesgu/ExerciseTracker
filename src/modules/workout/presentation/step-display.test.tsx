import { render, screen } from '@testing-library/react-native';
import { useColorScheme } from 'react-native';

import { darkTheme, lightTheme } from '@shared/ui';

import { StepDisplay, type StepDisplayProps } from './step-display';

const timedWork: StepDisplayProps = {
  kind: 'work',
  title: 'Pushups',
  clock: { text: '0:40', caption: 'remaining' },
  counters: ['Set 2/4', 'Round 2/3', 'Step 7 of 11'],
  targets: [],
  nextText: 'Next: Rest 20 s',
  progress: { value: 6.5, max: 11, label: 'Workout progress' },
  paused: false,
};

describe('StepDisplay', () => {
  afterEach(() => {
    jest.mocked(useColorScheme).mockReset();
  });

  it('shows the time as the largest text, with the step name and counters', async () => {
    await render(<StepDisplay {...timedWork} />);

    const clock = screen.getByLabelText('0:40 remaining');
    expect(screen.getByText('0:40')).toBe(clock.children[0]);
    expect(screen.getByRole('header', { name: 'Pushups' })).toBeOnTheScreen();
    expect(screen.getByText('Set 2/4 · Round 2/3 · Step 7 of 11')).toBeOnTheScreen();
    expect(screen.getByText('Next: Rest 20 s')).toBeOnTheScreen();
  });

  it('makes the countdown larger than the heading', async () => {
    await render(<StepDisplay {...timedWork} />);

    const clockSize = (screen.getByText('0:40').props.style as { fontSize: number }).fontSize;
    expect(clockSize).toBeGreaterThan(lightTheme.typography.headingSize);
  });

  it('shows the progress bar with its values', async () => {
    await render(<StepDisplay {...timedWork} />);

    expect(screen.getByRole('progressbar', { name: 'Workout progress' })).toHaveAccessibilityValue({
      min: 0,
      max: 11,
      now: 6.5,
    });
  });

  it('marks a rest with the word Rest, not only with colour', async () => {
    await render(<StepDisplay {...timedWork} kind="rest" title="Rest" />);

    expect(screen.getByLabelText('Rest step')).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Rest' })).toBeOnTheScreen();
  });

  it('shows the targets of a rep-based step', async () => {
    await render(
      <StepDisplay
        {...timedWork}
        title="Squats"
        clock={{ text: '0:12', caption: 'elapsed' }}
        targets={['12 reps', '60 kg']}
      />,
    );

    expect(screen.getByText('12 reps · 60 kg')).toBeOnTheScreen();
    expect(screen.getByLabelText('0:12 elapsed')).toBeOnTheScreen();
  });

  it('shows Paused prominently while paused', async () => {
    await render(<StepDisplay {...timedWork} paused />);

    expect(screen.getByRole('alert', { name: 'Paused' })).toBeOnTheScreen();
  });

  it('shows no Paused banner while running', async () => {
    await render(<StepDisplay {...timedWork} />);

    expect(screen.queryByRole('alert', { name: 'Paused' })).not.toBeOnTheScreen();
  });

  it('does not announce every second as a live region', async () => {
    await render(<StepDisplay {...timedWork} />);

    expect(screen.getByLabelText('0:40 remaining').props.accessibilityLiveRegion).toBeUndefined();
  });

  it('uses the dark theme colours in dark mode', async () => {
    jest.mocked(useColorScheme).mockReturnValue('dark');

    await render(<StepDisplay {...timedWork} />);

    expect(screen.getByText('0:40')).toHaveStyle({ color: darkTheme.colors.text });
  });
});
