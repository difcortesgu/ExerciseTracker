import { fireEvent, render, screen } from '@testing-library/react-native';
import { useColorScheme } from 'react-native';

import { SegmentedControl } from './segmented-control';
import { darkTheme, lightTheme } from './theme/tokens';

type Mode = 'timed' | 'reps';

const OPTIONS = [
  { value: 'timed', label: 'Timed', accessibilityLabel: 'Timed mode, Pushups' },
  { value: 'reps', label: 'Reps', accessibilityLabel: 'Reps mode, Pushups' },
] as const;

describe('SegmentedControl (one choice out of a few)', () => {
  afterEach(() => {
    jest.mocked(useColorScheme).mockReset();
  });

  it('is a radio group named by its label, with each option a radio', async () => {
    await render(
      <SegmentedControl<Mode>
        label="Mode, Pushups"
        options={OPTIONS}
        value="timed"
        onChange={() => undefined}
      />,
    );

    expect(screen.getByLabelText('Mode, Pushups').props.accessibilityRole).toBe('radiogroup');
    expect(screen.getByRole('radio', { name: 'Timed mode, Pushups' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Reps mode, Pushups' })).not.toBeChecked();
    expect(screen.getByText('Reps')).toBeOnTheScreen();
  });

  it('reports the chosen value', async () => {
    const onChange = jest.fn();
    await render(
      <SegmentedControl<Mode> label="Mode" options={OPTIONS} value="timed" onChange={onChange} />,
    );

    await fireEvent.press(screen.getByRole('radio', { name: 'Reps mode, Pushups' }));

    expect(onChange).toHaveBeenCalledWith('reps');
  });

  it('names options by their visible label when no accessibility label is given', async () => {
    await render(
      <SegmentedControl
        label="Weight unit"
        options={[
          { value: 'kg', label: 'kg' },
          { value: 'lb', label: 'lb' },
        ]}
        value="lb"
        onChange={() => undefined}
      />,
    );

    expect(screen.getByRole('radio', { name: 'lb' })).toBeChecked();
  });

  it('options are large touch targets; the chosen one is filled (visible without colour alone)', async () => {
    jest.mocked(useColorScheme).mockReturnValue('dark');
    await render(
      <SegmentedControl<Mode>
        label="Mode"
        options={OPTIONS}
        value="timed"
        onChange={() => undefined}
      />,
    );

    expect(screen.getByRole('radio', { name: 'Timed mode, Pushups' })).toHaveStyle({
      minHeight: darkTheme.interaction.minTouchTargetSize,
      backgroundColor: darkTheme.colors.accent,
    });
    expect(screen.getByRole('radio', { name: 'Reps mode, Pushups' })).toHaveStyle({
      backgroundColor: 'transparent',
      borderColor: darkTheme.colors.border,
    });
  });

  it('uses the light theme by default', async () => {
    await render(
      <SegmentedControl<Mode>
        label="Mode"
        options={OPTIONS}
        value="reps"
        onChange={() => undefined}
      />,
    );

    expect(screen.getByRole('radio', { name: 'Reps mode, Pushups' })).toHaveStyle({
      backgroundColor: lightTheme.colors.accent,
    });
  });
});
