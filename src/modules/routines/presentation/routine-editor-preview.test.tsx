import '@test/support/routine-animation-harness';
import { fireEvent, screen, waitFor, within } from 'expo-router/testing-library';

import { domainError } from '@shared/domain/domain-error';
import { err, ok } from '@shared/domain/result';
import {
  aRepsPreviewStep,
  aRestPreviewStep,
  aRoutinePreview,
  aTimedPreviewStep,
} from '@test/builders/routine-dtos.builder';
import { blockIdOf } from '@test/builders/routine-ids';
import { aBlock, aRoutine } from '@test/builders/routine.builder';
import { pendingCalls } from '@test/support/exercise-screen-harness';
import { renderRoutineEditor } from '@test/support/routine-app-harness';

import type { Routine } from '../domain/routine';
import type { PreviewRoutine } from '../application/preview-routine';

import { MAX_MOUNTED_PREVIEW_STEPS } from './routine-preview-panel';

const routine = (): Routine =>
  aRoutine()
    .withId('preview')
    .named('Preview')
    .with(aBlock().withId('circuit').label('Circuit').repeat(3))
    .build();

const round = (number: number) => ({ blockId: blockIdOf('circuit'), number, of: 3 });

const readyPreview = () =>
  aRoutinePreview()
    .withSteps(
      aTimedPreviewStep({ number: 1, seconds: 40, rounds: [round(1)] }),
      aRestPreviewStep({ number: 2, seconds: 20, restOrigin: 'standalone', rounds: [round(1)] }),
      aRepsPreviewStep({ number: 3, reps: 12, rounds: [round(1)] }),
      aRestPreviewStep({ number: 4, seconds: 90, restOrigin: 'betweenRounds', rounds: [round(1)] }),
    )
    .build();

const openPreview = async () => {
  await fireEvent.press(screen.getByRole('tab', { name: 'Preview' }));
  return screen.findByLabelText('Routine preview');
};

const stepLabels = (preview: ReturnType<typeof screen.getByLabelText>) =>
  within(preview)
    .getAllByTestId('preview-step')
    .map((step) => step.props.accessibilityLabel as string);

describe('Live preview (S2-23)', () => {
  it('shows the total, the estimated part and the numbered steps from PreviewRoutine', async () => {
    await renderRoutineEditor(routine(), {
      overrides: { previewRoutine: () => Promise.resolve(ok(readyPreview())) },
    });

    const preview = await openPreview();

    expect(within(preview).getByText('about 7 min 48 s')).toBeOnTheScreen();
    expect(
      within(preview).getByText('1 min 48 s estimated for 3 rep-based sets'),
    ).toBeOnTheScreen();
    expect(stepLabels(preview)).toEqual([
      '1. Pushups · 40 s · Round 1/3',
      '2. Rest 20 s · Round 1/3',
      '3. Pushups · 12 reps · Round 1/3',
      '4. Rest 1 min 30 s · between rounds · Round 1/3',
    ]);
    expect(screen.getByRole('tab', { name: 'Preview' })).toBeSelected();
  });

  it('reflects unsaved edits: the preview is asked for the routine as edited, without saving', async () => {
    const previewed: Routine[] = [];
    const previewRoutine: PreviewRoutine = (edited) => {
      previewed.push(edited);
      return Promise.resolve(ok(readyPreview()));
    };
    const saveRoutine = jest.fn();
    await renderRoutineEditor(routine(), { overrides: { previewRoutine, saveRoutine } });

    await fireEvent.changeText(screen.getByLabelText('Rounds, Circuit'), '5');
    await openPreview();

    await waitFor(() => expect(previewed.at(-1)?.root.children[0]).toMatchObject({ repeat: 5 }));
    expect(saveRoutine).not.toHaveBeenCalled();
  });

  it('for a draft, says how many problems to fix and lists them instead of a partial list', async () => {
    await renderRoutineEditor(routine(), {
      overrides: { previewRoutine: () => Promise.resolve(ok(aRoutinePreview().draft().build())) },
    });

    const preview = await openPreview();

    expect(within(preview).getByText('Fix 1 problem to see the preview')).toBeOnTheScreen();
    expect(within(preview).queryAllByTestId('preview-step')).toHaveLength(0);
    expect(
      within(preview).getByRole('button', { name: /^A block needs at least one exercise/ }),
    ).toBeOnTheScreen();
  });

  it('tapping a problem goes back to Edit and highlights its node', async () => {
    const draft = aRoutinePreview().draft().build();
    const pointingAtCircuit =
      draft.status === 'draft'
        ? { ...draft, issues: draft.issues.map((issue) => ({ ...issue, path: [0] })) }
        : draft;
    await renderRoutineEditor(routine(), {
      overrides: { previewRoutine: () => Promise.resolve(ok(pointingAtCircuit)) },
    });
    const preview = await openPreview();

    await fireEvent.press(within(preview).getByRole('button', { name: /^A block needs/ }));

    expect(screen.getByRole('tab', { name: 'Edit' })).toBeSelected();
    expect(await screen.findByTestId('node-row-circuit')).toBeSelected();
  });

  it('virtualises a long step list (500+ steps)', async () => {
    const steps = Array.from({ length: 520 }, (_unused, index) =>
      aRestPreviewStep({ number: index + 1, seconds: 10, restOrigin: 'standalone' }),
    );
    await renderRoutineEditor(routine(), {
      overrides: {
        previewRoutine: () =>
          Promise.resolve(
            ok(
              aRoutinePreview()
                .withSteps(...steps)
                .build(),
            ),
          ),
      },
    });

    const preview = await openPreview();

    const mounted = within(preview).getAllByTestId('preview-step').length;
    expect(mounted).toBeGreaterThan(0);
    expect(mounted).toBeLessThanOrEqual(MAX_MOUNTED_PREVIEW_STEPS);
  });

  it('shows a loading state, and the error with Retry when the preview failed', async () => {
    const { fn, calls } = pendingCalls<[Routine], Awaited<ReturnType<PreviewRoutine>>>();
    await renderRoutineEditor(routine(), { overrides: { previewRoutine: fn } });

    await fireEvent.press(screen.getByRole('tab', { name: 'Preview' }));
    expect(screen.getByLabelText('Loading preview')).toBeOnTheScreen();

    calls[0]?.resolve(err(domainError('exercises.storageFailed', 'busy')));
    expect(await screen.findByLabelText('Could not show the preview')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
    calls[1]?.resolve(ok(readyPreview()));

    expect(await screen.findByLabelText('Routine preview')).toBeOnTheScreen();
  });
});
