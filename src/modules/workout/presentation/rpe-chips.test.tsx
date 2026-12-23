import { fireEvent, render, screen } from '@testing-library/react-native';

import { RpeChips } from './rpe-chips';

describe('RpeChips', () => {
  it('offers 6 to 10 in half steps under the label RPE', async () => {
    await render(<RpeChips value={null} onChange={() => undefined} />);

    expect(screen.getByLabelText('RPE')).toBeOnTheScreen();
    const names = screen.getAllByRole('checkbox').map((chip) => chip.props.accessibilityLabel);
    expect(names).toEqual(['6', '6.5', '7', '7.5', '8', '8.5', '9', '9.5', '10', 'Lower']);
  });

  it('reports the chosen value', async () => {
    const onChange = jest.fn();
    await render(<RpeChips value={null} onChange={onChange} />);

    await fireEvent.press(screen.getByRole('checkbox', { name: '8' }));

    expect(onChange).toHaveBeenCalledWith(8);
  });

  it('shows the current value as selected', async () => {
    await render(<RpeChips value={7.5} onChange={() => undefined} />);

    expect(screen.getByRole('checkbox', { name: '7.5' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: '8' })).not.toBeChecked();
  });

  it('clears the value when the selected chip is tapped again (RPE is optional)', async () => {
    const onChange = jest.fn();
    await render(<RpeChips value={8} onChange={onChange} />);

    await fireEvent.press(screen.getByRole('checkbox', { name: '8' }));

    expect(onChange).toHaveBeenCalledWith(null);
  });

  it('reveals 1 to 5.5 behind Lower', async () => {
    const onChange = jest.fn();
    await render(<RpeChips value={null} onChange={onChange} />);

    await fireEvent.press(screen.getByRole('checkbox', { name: 'Lower' }));
    await fireEvent.press(screen.getByRole('checkbox', { name: '5.5' }));

    expect(screen.getByRole('checkbox', { name: '1' })).toBeOnTheScreen();
    expect(onChange).toHaveBeenCalledWith(5.5);
  });

  it('shows the lower scale at once when the value is below 6', async () => {
    await render(<RpeChips value={4} onChange={() => undefined} />);

    expect(screen.getByRole('checkbox', { name: '4' })).toBeChecked();
  });
});
