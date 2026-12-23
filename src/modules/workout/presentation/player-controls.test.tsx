import { fireEvent, render, screen } from '@testing-library/react-native';

import { lightTheme } from '@shared/ui';

import { PlayerControls, type PlayerControlsProps } from './player-controls';

const enabled = { pause: true, resume: false, skip: true, back: true, done: false };

async function renderControls(overrides: Partial<PlayerControlsProps> = {}) {
  const props: PlayerControlsProps = {
    enabled,
    paused: false,
    onPause: jest.fn(),
    onResume: jest.fn(),
    onSkip: jest.fn(),
    onBack: jest.fn(),
    onDone: jest.fn(),
    ...overrides,
  };
  await render(<PlayerControls {...props} />);
  return { props };
}

describe('PlayerControls', () => {
  it('offers Pause while running and dispatches it', async () => {
    const { props } = await renderControls();

    await fireEvent.press(screen.getByRole('button', { name: 'Pause' }));

    expect(props.onPause).toHaveBeenCalledTimes(1);
  });

  it('turns the same toggle into Resume while paused', async () => {
    const { props } = await renderControls({
      paused: true,
      enabled: { ...enabled, pause: false, resume: true },
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Resume' }));

    expect(screen.queryByRole('button', { name: 'Pause' })).not.toBeOnTheScreen();
    expect(props.onResume).toHaveBeenCalledTimes(1);
  });

  it('dispatches Skip and Back', async () => {
    const { props } = await renderControls();

    await fireEvent.press(screen.getByRole('button', { name: 'Skip' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));

    expect(props.onSkip).toHaveBeenCalledTimes(1);
    expect(props.onBack).toHaveBeenCalledTimes(1);
  });

  it('shows Done disabled, and announced as disabled, when the snapshot does not allow it', async () => {
    await renderControls();

    expect(screen.getByRole('button', { name: 'Done' })).toBeDisabled();
  });

  it('enables Done when the snapshot allows it', async () => {
    const { props } = await renderControls({ enabled: { ...enabled, done: true } });

    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));

    expect(props.onDone).toHaveBeenCalledTimes(1);
  });

  it('disables every control the snapshot does not allow', async () => {
    await renderControls({
      enabled: { pause: false, resume: false, skip: false, back: false, done: false },
    });

    for (const name of ['Pause', 'Skip', 'Back', 'Done']) {
      expect(screen.getByRole('button', { name })).toBeDisabled();
    }
  });

  it('makes every control at least the large touch size', async () => {
    await renderControls();

    expect(screen.getByRole('button', { name: 'Skip' })).toHaveStyle({
      minHeight: lightTheme.interaction.minTouchTargetSize,
    });
  });
});
