import { useRouter } from 'expo-router';
import { useState, type ReactElement } from 'react';

import { Dialog, type DialogAction } from '@shared/ui';

import { useResumePrompt, type ResumeOffer } from './use-resume-prompt';
import { workoutRoutes } from './workout-routes';

interface PromptTexts {
  readonly title: string;
  readonly message: string;
}

const CORRUPT: PromptTexts = {
  title: 'Workout cannot be read',
  message: 'The unfinished workout is damaged. You can only discard it.',
};

function textsOf(offer: Exclude<ResumeOffer, { kind: 'none' }>): PromptTexts {
  switch (offer.kind) {
    case 'resume':
      return { title: 'Resume workout?', message: offer.description };
    case 'stale':
      return {
        title: 'Unfinished workout',
        message: `${offer.description}. It is too old to continue; save what you logged?`,
      };
    case 'corrupt':
      return CORRUPT;
  }
}

/**
 * "Resume workout?" (S4-19, Q6), shown over the Workout tab, the first screen at app start, when
 * a journal of a killed workout exists. Resume opens `/workout/resume`; Discard asks once more.
 * A journal older than the limit can only be saved as ended early or discarded.
 */
export function ResumePrompt(): ReactElement {
  const { offer, discard, saveAsEnded } = useResumePrompt();
  const router = useRouter();
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);

  const actions = (): readonly DialogAction[] => {
    switch (offer.kind) {
      case 'resume':
        return [
          { label: 'Resume', onPress: () => router.push(workoutRoutes.resume()) },
          { label: 'Discard', variant: 'secondary', onPress: () => setConfirmingDiscard(true) },
        ];
      case 'stale':
        return [
          { label: 'Save as ended early', onPress: () => void saveAsEnded() },
          { label: 'Discard', variant: 'secondary', onPress: () => setConfirmingDiscard(true) },
        ];
      case 'corrupt':
        return [{ label: 'Discard', variant: 'destructive', onPress: () => void discard() }];
      case 'none':
        return [];
    }
  };
  const texts = offer.kind === 'none' ? null : textsOf(offer);

  return (
    <>
      <Dialog
        visible={texts !== null && !confirmingDiscard}
        title={texts?.title ?? ''}
        message={texts?.message ?? ''}
        actions={actions()}
        // Not dismissible: the journal waits until the user decides (Android back does nothing).
        onDismiss={() => undefined}
      />
      <Dialog
        visible={confirmingDiscard}
        title="Discard this workout?"
        message="The sets you logged in it are lost."
        actions={[
          {
            label: 'Discard workout',
            variant: 'destructive',
            onPress: () => {
              setConfirmingDiscard(false);
              void discard();
            },
          },
          { label: 'Keep it', variant: 'secondary', onPress: () => setConfirmingDiscard(false) },
        ]}
        onDismiss={() => setConfirmingDiscard(false)}
      />
    </>
  );
}
