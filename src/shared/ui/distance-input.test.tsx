import { fireEvent, render, screen } from '@testing-library/react-native';

import { DistanceInput } from './distance-input';
import { lightTheme } from './theme/tokens';

type Unit = 'm' | 'km' | 'mi';

describe('DistanceInput (S2-15, S2-14)', () => {
  it('has the shown unit in its accessibility label', async () => {
    await render(
      <DistanceInput<Unit>
        label="Distance, set 1"
        units={['m', 'km']}
        unit="km"
        value={1.5}
        onChange={() => undefined}
      />,
    );

    expect(screen.getByLabelText('Distance, set 1 (km)')).toHaveDisplayValue('1.5');
  });

  it('yields the typed decimal with the shown unit', async () => {
    const onChange = jest.fn();
    await render(
      <DistanceInput<Unit>
        label="Distance, set 1"
        units={['m', 'km']}
        unit="m"
        value={null}
        onChange={onChange}
      />,
    );

    await fireEvent.changeText(screen.getByLabelText('Distance, set 1 (m)'), '400,5');

    expect(onChange).toHaveBeenLastCalledWith(400.5, 'm');
  });

  it('offers each input unit as a choice, the shown one selected', async () => {
    await render(
      <DistanceInput<Unit>
        label="Distance, set 1"
        units={['m', 'km']}
        unit="m"
        value={400}
        onChange={() => undefined}
      />,
    );

    expect(screen.getByRole('radio', { name: 'm, Distance, set 1' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'km, Distance, set 1' })).not.toBeChecked();
  });

  it('switching the unit yields the typed number in the new unit', async () => {
    const onChange = jest.fn();
    await render(
      <DistanceInput<Unit>
        label="Distance, set 1"
        units={['m', 'km']}
        unit="m"
        value={5}
        onChange={onChange}
      />,
    );

    await fireEvent.press(screen.getByRole('radio', { name: 'km, Distance, set 1' }));

    expect(onChange).toHaveBeenLastCalledWith(5, 'km');
  });

  it('shows no unit choice when there is only one unit (imperial: mi)', async () => {
    await render(
      <DistanceInput<Unit>
        label="Distance, set 1"
        units={['mi']}
        unit="mi"
        value={3.1}
        onChange={() => undefined}
      />,
    );

    expect(screen.queryByRole('radio')).not.toBeOnTheScreen();
    expect(screen.getByText('mi')).toBeOnTheScreen();
  });

  it('shows "Enter a number" for invalid text and yields nothing', async () => {
    const onChange = jest.fn();
    await render(
      <DistanceInput<Unit>
        label="Distance, set 1"
        units={['mi']}
        unit="mi"
        value={null}
        onChange={onChange}
      />,
    );

    await fireEvent.changeText(screen.getByLabelText('Distance, set 1 (mi)'), 'far');

    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText('Enter a number')).toBeOnTheScreen();
  });

  it('unit choices are large touch targets', async () => {
    await render(
      <DistanceInput<Unit>
        label="Distance, set 1"
        units={['m', 'km']}
        unit="m"
        value={400}
        onChange={() => undefined}
      />,
    );

    expect(screen.getByRole('radio', { name: 'km, Distance, set 1' })).toHaveStyle({
      minHeight: lightTheme.interaction.minTouchTargetSize,
    });
  });

  it('can show an error from the caller (e.g. a domain message)', async () => {
    await render(
      <DistanceInput<Unit>
        label="Distance, set 1"
        units={['m', 'km']}
        unit="m"
        value={400}
        error="Use a shorter distance."
        onChange={() => undefined}
      />,
    );

    expect(screen.getByText('Use a shorter distance.')).toBeOnTheScreen();
  });
});
