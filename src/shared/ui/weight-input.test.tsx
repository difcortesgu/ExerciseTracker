import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';

import { lightTheme } from './theme/tokens';
import { WeightInput } from './weight-input';

function Harness({ onValue }: { readonly onValue: (value: number | null) => void }) {
  const [value, setValue] = useState<number | null>(null);
  return (
    <WeightInput
      label="Weight, set 1"
      unit="lb"
      value={value}
      onChange={(next) => {
        onValue(next);
        setValue(next);
      }}
    />
  );
}

describe('WeightInput (S2-15)', () => {
  it('has the unit in its accessibility label and next to the field', async () => {
    await render(
      <WeightInput label="Weight, set 1" unit="kg" value={60} onChange={() => undefined} />,
    );

    expect(screen.getByLabelText('Weight, set 1 (kg)')).toHaveDisplayValue('60');
    expect(screen.getByText('kg')).toBeOnTheScreen();
  });

  it('shows at most 2 decimals without trailing zeros (A6)', async () => {
    await render(
      <WeightInput
        label="Weight, set 1"
        unit="lb"
        value={134.99999999}
        onChange={() => undefined}
      />,
    );

    expect(screen.getByLabelText('Weight, set 1 (lb)')).toHaveDisplayValue('135');
  });

  it.each([
    ['62.5', 62.5],
    ['62,5', 62.5],
  ])('yields %p as %p in the shown unit', async (text, value) => {
    const onValue = jest.fn();
    await render(<Harness onValue={onValue} />);

    await fireEvent.changeText(screen.getByLabelText('Weight, set 1 (lb)'), text);

    expect(onValue).toHaveBeenLastCalledWith(value);
    expect(screen.getByLabelText('Weight, set 1 (lb)')).toHaveDisplayValue(text);
  });

  it('shows "Enter a number" for text that is not a number and yields nothing', async () => {
    const onValue = jest.fn();
    await render(<Harness onValue={onValue} />);

    await fireEvent.changeText(screen.getByLabelText('Weight, set 1 (lb)'), '6.2.5');

    expect(onValue).not.toHaveBeenCalled();
    expect(screen.getByText('Enter a number')).toBeOnTheScreen();
  });

  it('yields "no value" when cleared', async () => {
    const onValue = jest.fn();
    await render(<Harness onValue={onValue} />);

    await fireEvent.changeText(screen.getByLabelText('Weight, set 1 (lb)'), '5');
    await fireEvent.changeText(screen.getByLabelText('Weight, set 1 (lb)'), '');

    expect(onValue).toHaveBeenLastCalledWith(null);
  });

  it('is a large touch target with a decimal keyboard', async () => {
    await render(
      <WeightInput label="Weight, set 1" unit="kg" value={60} onChange={() => undefined} />,
    );

    const input = screen.getByLabelText('Weight, set 1 (kg)');
    expect(input).toHaveStyle({ minHeight: lightTheme.interaction.minTouchTargetSize });
    expect(input.props.keyboardType).toBe('decimal-pad');
  });
});
