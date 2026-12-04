import '@test/support/routine-animation-harness';
import { fireEvent, screen, waitFor, within } from 'expo-router/testing-library';

import { ok } from '@shared/domain/result';
import { aBlock, aRoutine } from '@test/builders/routine.builder';
import { PUSHUPS, renderRoutineEditor } from '@test/support/routine-app-harness';

import {
  BUILT_IN_TEMPLATES,
  createTemplateRegistry,
  type RoutineTemplate,
} from '../domain/routine-templates';

const routine = () =>
  aRoutine()
    .withId('templates')
    .named('Templates')
    .with(aBlock().withId('circuit').label('Circuit'))
    .build();

/** A template registered only in this test: it must show up without any UI change (S2-22). */
const WARM_UP: RoutineTemplate = {
  key: 'warm-up',
  name: 'Warm-up',
  description: 'A gentle start.',
  fields: [{ kind: 'wholeNumber', key: 'rounds', label: 'Rounds', defaultValue: 2, minimum: 1 }],
  create: (factory, values) =>
    ok(
      factory.block({
        label: 'Warm-up',
        repeat: typeof values['rounds'] === 'number' ? values['rounds'] : 1,
        children: [factory.rest()],
      }),
    ),
};

async function openTemplates(addLabel = 'Add to top level') {
  await fireEvent.press(screen.getByRole('button', { name: addLabel }));
  const menu = await screen.findByLabelText('Add menu');
  await fireEvent.press(within(menu).getByRole('button', { name: 'From template' }));
  return screen.findByLabelText('Template form');
}

const chooseTabata = () => chooseTemplate('Tabata');

/** The resulting duration the form shows ("Duration 3 min 50 s"). */
const shownDuration = (form: ReturnType<typeof screen.getByLabelText>): string | undefined =>
  within(form).getByLabelText(/^Duration /).props.accessibilityLabel;

async function chooseTemplate(name: string) {
  const form = await openTemplates();
  await fireEvent.press(within(form).getByRole('button', { name }));
  return screen.getByLabelText('Template form');
}

async function pickExerciseIn(
  form: ReturnType<typeof screen.getByLabelText>,
  name: string,
  field = 'Exercise',
) {
  await fireEvent.press(within(form).getByRole('button', { name: `Add exercise to ${field}` }));
  const picker = await screen.findByLabelText('Exercise picker');
  await fireEvent.press(
    await within(picker).findByRole('button', { name: new RegExp(`^${name}`) }),
  );
  await waitFor(() => expect(screen.queryByLabelText('Exercise picker')).not.toBeOnTheScreen());
}

describe('Insert a template (S2-22)', () => {
  it('lists the registry’s templates with their descriptions, a newly registered one included', async () => {
    await renderRoutineEditor(routine(), {
      templates: createTemplateRegistry([...BUILT_IN_TEMPLATES, WARM_UP]),
    });

    const form = await openTemplates();

    for (const name of ['Tabata', 'EMOM', 'Superset', 'Pyramid', 'Warm-up']) {
      expect(within(form).getByRole('button', { name })).toBeOnTheScreen();
    }
    expect(within(form).getByText('A gentle start.')).toBeOnTheScreen();
  });

  it('prefills the chosen template’s parameters with its defaults', async () => {
    await renderRoutineEditor(routine());

    const form = await chooseTabata();

    expect(within(form).getByRole('header', { name: 'Tabata' })).toBeOnTheScreen();
    expect(within(form).getByLabelText('Rounds')).toHaveDisplayValue('8');
    expect(within(form).getByLabelText('Work')).toHaveDisplayValue('0:20');
    expect(within(form).getByLabelText('Rest')).toHaveDisplayValue('0:10');
  });

  it('shows the resulting duration once the parameters are valid, updated as they change', async () => {
    await renderRoutineEditor(routine());
    const form = await chooseTabata();
    expect(within(form).queryByLabelText(/^Duration /)).not.toBeOnTheScreen();

    await pickExerciseIn(form, 'Pushups');

    expect(within(form).getByLabelText('Duration 3 min 50 s')).toBeOnTheScreen();
    await fireEvent.changeText(within(form).getByLabelText('Rounds'), '4');
    expect(within(form).getByLabelText('Duration 1 min 50 s')).toBeOnTheScreen();
  });

  it('inserts nothing and shows each problem next to its field (the domain’s messages)', async () => {
    await renderRoutineEditor(routine());
    const form = await chooseTabata();

    await fireEvent.changeText(within(form).getByLabelText('Rounds'), '');
    await fireEvent.press(within(form).getByRole('button', { name: 'Insert' }));

    expect(screen.getByLabelText('Template form')).toBeOnTheScreen();
    expect(within(form).getByText('Choose more exercises.')).toBeOnTheScreen();
    expect(within(form).getByText('Enter a value.')).toBeOnTheScreen();
    expect(screen.queryByLabelText(/^Block 'Tabata'/)).not.toBeOnTheScreen();
  });

  it('appends the template’s block to the block Add was opened from, expanded and editable', async () => {
    await renderRoutineEditor(routine());
    const form = await openTemplates("Add to 'Circuit'");
    await fireEvent.press(within(form).getByRole('button', { name: 'Tabata' }));
    await pickExerciseIn(screen.getByLabelText('Template form'), 'Pushups');

    await fireEvent.press(
      within(screen.getByLabelText('Template form')).getByRole('button', { name: 'Insert' }),
    );

    await waitFor(() => expect(screen.queryByLabelText('Template form')).not.toBeOnTheScreen());
    expect(screen.getByLabelText("Block 'Tabata', level 2, 8 rounds")).toBeOnTheScreen();
    expect(screen.getByLabelText('Label, Tabata')).toHaveDisplayValue('Tabata');
    expect(
      await screen.findByRole('radio', { name: `Timed mode, ${PUSHUPS.item.name}` }),
    ).toBeChecked();
  });

  it('can go back to the list and be cancelled without inserting anything', async () => {
    await renderRoutineEditor(routine());
    const form = await chooseTabata();

    await fireEvent.press(within(form).getByRole('button', { name: 'Back to templates' }));
    await fireEvent.press(
      within(screen.getByLabelText('Template form')).getByRole('button', { name: 'Cancel' }),
    );

    await waitFor(() => expect(screen.queryByLabelText('Template form')).not.toBeOnTheScreen());
    expect(screen.queryByLabelText(/^Block 'Tabata'/)).not.toBeOnTheScreen();
  });

  describe('exercise slots and toggles', () => {
    it('cancelling the exercise picker chooses no exercise', async () => {
      await renderRoutineEditor(routine());
      const form = await chooseTabata();

      await fireEvent.press(within(form).getByRole('button', { name: 'Add exercise to Exercise' }));
      const picker = await screen.findByLabelText('Exercise picker');
      await fireEvent.press(within(picker).getByRole('button', { name: 'Cancel' }));

      await waitFor(() => expect(screen.queryByLabelText('Exercise picker')).not.toBeOnTheScreen());
      expect(within(form).queryByText(PUSHUPS.item.name)).not.toBeOnTheScreen();
      expect(within(form).queryByLabelText(/^Duration /)).not.toBeOnTheScreen();
    });

    it('takes a reps target per chosen exercise where the template asks for one (EMOM)', async () => {
      await renderRoutineEditor(routine());
      const form = await chooseTemplate('EMOM');
      await pickExerciseIn(form, PUSHUPS.item.name, 'Exercises');

      await fireEvent.changeText(within(form).getByLabelText(`Reps, ${PUSHUPS.item.name}`), '12');

      expect(within(form).getByLabelText(`Reps, ${PUSHUPS.item.name}`)).toHaveDisplayValue('12');
      expect(within(form).getByLabelText(/^Duration /)).toBeOnTheScreen();
    });

    it('removes a chosen exercise again', async () => {
      await renderRoutineEditor(routine());
      const form = await chooseTabata();
      await pickExerciseIn(form, PUSHUPS.item.name);

      await fireEvent.press(
        within(form).getByRole('button', { name: `Remove '${PUSHUPS.item.name}' from Exercise` }),
      );

      expect(within(form).queryByText(PUSHUPS.item.name)).not.toBeOnTheScreen();
      expect(within(form).queryByLabelText(/^Duration /)).not.toBeOnTheScreen();
    });

    it('a toggle parameter changes the resulting duration (Pyramid, Back again)', async () => {
      await renderRoutineEditor(routine());
      const form = await chooseTemplate('Pyramid');
      await pickExerciseIn(form, PUSHUPS.item.name);
      const before = shownDuration(form);

      await fireEvent.press(within(form).getByRole('checkbox', { name: 'Back again' }));

      expect(shownDuration(form)).not.toBe(before);
    });
  });
});
