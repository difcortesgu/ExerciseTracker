import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';

import { DurationInput } from './duration-input';
import { lightTheme } from './theme/tokens';

const LABEL = 'Work duration, set 1';

/** A parent that keeps the value, like a view model would. */
function Harness({
  initial,
  onValue,
}: {
  readonly initial: number | null;
  readonly onValue: (seconds: number | null) => void;
}) {
  const [seconds, setSeconds] = useState(initial);
  return (
    <DurationInput
      label={LABEL}
      seconds={seconds}
      onChange={(value) => {
        onValue(value);
        setSeconds(value);
      }}
    />
  );
}

describe('DurationInput (S2-15)', () => {
  it('shows the value as m:ss in an input found by the caller’s label', async () => {
    await render(<DurationInput label={LABEL} seconds={90} onChange={() => undefined} />);

    expect(screen.getByLabelText(LABEL)).toHaveDisplayValue('1:30');
  });

  it('shows an empty field for "no value"', async () => {
    await render(<DurationInput label={LABEL} seconds={null} onChange={() => undefined} />);

    expect(screen.getByLabelText(LABEL)).toHaveDisplayValue('');
  });

  it.each([
    ['1:30', 90],
    ['90', 90],
    ['0:45', 45],
  ])('yields %p as %p seconds', async (text, seconds) => {
    const onValue = jest.fn();
    await render(<Harness initial={30} onValue={onValue} />);

    await fireEvent.changeText(screen.getByLabelText(LABEL), text);

    expect(onValue).toHaveBeenLastCalledWith(seconds);
    expect(screen.getByLabelText(LABEL)).toHaveDisplayValue(text);
  });

  it('yields "no value" when the field is cleared', async () => {
    const onValue = jest.fn();
    await render(<Harness initial={30} onValue={onValue} />);

    await fireEvent.changeText(screen.getByLabelText(LABEL), '');

    expect(onValue).toHaveBeenLastCalledWith(null);
  });

  it.each(['1:75', 'abc'])(
    'shows "Enter minutes:seconds" for %p and yields nothing',
    async (text) => {
      const onValue = jest.fn();
      await render(<Harness initial={30} onValue={onValue} />);

      await fireEvent.changeText(screen.getByLabelText(LABEL), text);

      expect(onValue).not.toHaveBeenCalled();
      expect(screen.getByText('Enter minutes:seconds')).toBeOnTheScreen();
      expect(screen.getByLabelText(LABEL)).toHaveDisplayValue(text);
    },
  );

  it('clears the message once the text is valid again', async () => {
    await render(<Harness initial={30} onValue={() => undefined} />);

    await fireEvent.changeText(screen.getByLabelText(LABEL), '1:75');
    await fireEvent.changeText(screen.getByLabelText(LABEL), '1:15');

    expect(screen.queryByText('Enter minutes:seconds')).not.toBeOnTheScreen();
  });

  it('shows a value changed elsewhere (e.g. a default filled in by the domain)', async () => {
    const view = await render(
      <DurationInput label={LABEL} seconds={null} onChange={() => undefined} />,
    );

    await view.rerender(<DurationInput label={LABEL} seconds={30} onChange={() => undefined} />);

    expect(screen.getByLabelText(LABEL)).toHaveDisplayValue('0:30');
  });

  it('can show an error from the caller (e.g. a domain message)', async () => {
    await render(
      <DurationInput
        label={LABEL}
        seconds={0}
        error="A rest must last longer than zero seconds."
        onChange={() => undefined}
      />,
    );

    expect(screen.getByText('A rest must last longer than zero seconds.')).toBeOnTheScreen();
  });

  it('is a large touch target with a numeric keyboard', async () => {
    await render(<DurationInput label={LABEL} seconds={90} onChange={() => undefined} />);

    const input = screen.getByLabelText(LABEL);
    expect(input).toHaveStyle({ minHeight: lightTheme.interaction.minTouchTargetSize });
    expect(input.props.keyboardType).toBe('numbers-and-punctuation');
  });

  it('can stand for a duration when cleared (e.g. 0 s for a rest), keeping the field empty', async () => {
    const onChange = jest.fn();
    function Rest() {
      const [seconds, setSeconds] = useState<number | null>(20);
      return (
        <DurationInput
          label="Duration, Rest"
          seconds={seconds}
          emptyValue={0}
          onChange={(next) => {
            onChange(next);
            setSeconds(next);
          }}
        />
      );
    }
    await render(<Rest />);

    await fireEvent.changeText(screen.getByLabelText('Duration, Rest'), '');

    expect(onChange).toHaveBeenLastCalledWith(0);
    expect(screen.getByLabelText('Duration, Rest')).toHaveDisplayValue('');
  });
});
