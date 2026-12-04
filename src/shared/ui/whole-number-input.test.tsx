import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';

import { lightTheme } from './theme/tokens';
import { WholeNumberInput } from './whole-number-input';

const LABEL = 'Reps, set 1';

function Harness({ onValue }: { readonly onValue: (value: number | null) => void }) {
  const [value, setValue] = useState<number | null>(10);
  return (
    <WholeNumberInput
      label={LABEL}
      value={value}
      onChange={(next) => {
        onValue(next);
        setValue(next);
      }}
    />
  );
}

describe('WholeNumberInput (S2-15)', () => {
  it('shows the value in an input found by its label', async () => {
    await render(<WholeNumberInput label={LABEL} value={12} onChange={() => undefined} />);

    expect(screen.getByLabelText(LABEL)).toHaveDisplayValue('12');
  });

  it('yields the typed number', async () => {
    const onValue = jest.fn();
    await render(<Harness onValue={onValue} />);

    await fireEvent.changeText(screen.getByLabelText(LABEL), '12');

    expect(onValue).toHaveBeenLastCalledWith(12);
  });

  it('accepts digits only: other characters are dropped as they are typed', async () => {
    const onValue = jest.fn();
    await render(<Harness onValue={onValue} />);

    await fireEvent.changeText(screen.getByLabelText(LABEL), '1-2.a');

    expect(onValue).toHaveBeenLastCalledWith(12);
    expect(screen.getByLabelText(LABEL)).toHaveDisplayValue('12');
  });

  it('yields "no value" for an empty field (reps "until done")', async () => {
    const onValue = jest.fn();
    await render(<Harness onValue={onValue} />);

    await fireEvent.changeText(screen.getByLabelText(LABEL), '');

    expect(onValue).toHaveBeenLastCalledWith(null);
    expect(screen.getByLabelText(LABEL)).toHaveDisplayValue('');
  });

  it('shows a placeholder for "no value" when given', async () => {
    await render(
      <WholeNumberInput
        label={LABEL}
        value={null}
        placeholder="until done"
        onChange={() => undefined}
      />,
    );

    expect(screen.getByPlaceholderText('until done')).toBeOnTheScreen();
  });

  it('is a large touch target with a number pad', async () => {
    await render(<WholeNumberInput label={LABEL} value={3} onChange={() => undefined} />);

    const input = screen.getByLabelText(LABEL);
    expect(input).toHaveStyle({ minHeight: lightTheme.interaction.minTouchTargetSize });
    expect(input.props.keyboardType).toBe('number-pad');
  });

  it('can stand for a number when cleared (a value the model always has, e.g. rounds)', async () => {
    const onChange = jest.fn();
    function Rounds() {
      const [value, setValue] = useState<number | null>(3);
      return (
        <WholeNumberInput
          label="Rounds"
          value={value}
          emptyValue={0}
          onChange={(next) => {
            onChange(next);
            setValue(next);
          }}
        />
      );
    }
    await render(<Rounds />);

    await fireEvent.changeText(screen.getByLabelText('Rounds'), '');

    expect(onChange).toHaveBeenLastCalledWith(0);
    expect(screen.getByLabelText('Rounds')).toHaveDisplayValue('');
  });

  it('can show an error from the caller (e.g. a domain message)', async () => {
    await render(
      <WholeNumberInput
        label={LABEL}
        value={0}
        error="A block repeats at least once."
        onChange={() => undefined}
      />,
    );

    expect(screen.getByText('A block repeats at least once.')).toBeOnTheScreen();
  });
});
