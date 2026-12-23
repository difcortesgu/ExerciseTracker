import { fireEvent, render, screen } from '@testing-library/react-native';

import type { SetLogFormView } from './set-log-fields';
import { SetLogSheet, type SetLogSheetProps } from './set-log-sheet';

const aForm = (overrides: Partial<SetLogFormView> = {}): SetLogFormView => ({
  fields: ['reps', 'weight', 'rpe'],
  values: { reps: 12, weight: 60, distance: null, rpe: null },
  weightUnit: 'kg',
  distanceUnit: 'm',
  distanceUnits: ['m', 'km'],
  errors: {},
  onRepsChange: jest.fn(),
  onWeightChange: jest.fn(),
  onDistanceChange: jest.fn(),
  onRpeChange: jest.fn(),
  ...overrides,
});

async function renderSheet(overrides: Partial<SetLogSheetProps> = {}) {
  const props: SetLogSheetProps = {
    title: 'Squats',
    subtitle: 'Set 2/4 · Round 1/3',
    form: aForm(),
    onSave: jest.fn(),
    onClose: jest.fn(),
    ...overrides,
  };
  await render(<SetLogSheet {...props} />);
  return props;
}

describe('SetLogSheet', () => {
  it('names the exercise and the set', async () => {
    await renderSheet();

    expect(screen.getByRole('header', { name: 'Squats' })).toBeOnTheScreen();
    expect(screen.getByText('Set 2/4 · Round 1/3')).toBeOnTheScreen();
  });

  it('shows the prefilled values of the tracked fields, in the preferred unit', async () => {
    await renderSheet();

    expect(screen.getByLabelText('Reps')).toHaveDisplayValue('12');
    expect(screen.getByLabelText('Weight (kg)')).toHaveDisplayValue('60');
    expect(screen.getByLabelText('RPE')).toBeOnTheScreen();
  });

  it('shows only the fields the exercise tracks', async () => {
    await renderSheet();

    expect(screen.queryByLabelText('Distance (m)')).not.toBeOnTheScreen();
  });

  it('shows a distance field when the exercise tracks distance', async () => {
    await renderSheet({
      form: aForm({
        fields: ['distance'],
        values: { reps: null, weight: null, distance: 500, rpe: null },
      }),
    });

    expect(screen.getByLabelText('Distance (m)')).toHaveDisplayValue('500');
  });

  it('reports typed reps and weight', async () => {
    const props = await renderSheet();

    await fireEvent.changeText(screen.getByLabelText('Reps'), '10');
    await fireEvent.changeText(screen.getByLabelText('Weight (kg)'), '62.5');

    expect(props.form.onRepsChange).toHaveBeenLastCalledWith(10);
    expect(props.form.onWeightChange).toHaveBeenLastCalledWith(62.5);
  });

  it('reports a chosen RPE', async () => {
    const props = await renderSheet();

    await fireEvent.press(screen.getByRole('checkbox', { name: '8' }));

    expect(props.form.onRpeChange).toHaveBeenCalledWith(8);
  });

  it('shows the domain message next to the field', async () => {
    await renderSheet({ form: aForm({ errors: { reps: 'Reps must be a whole number' } }) });

    expect(screen.getByText('Reps must be a whole number')).toBeOnTheScreen();
  });

  it('saves and closes', async () => {
    const props = await renderSheet();

    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));

    expect(props.onSave).toHaveBeenCalledTimes(1);
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });
});
