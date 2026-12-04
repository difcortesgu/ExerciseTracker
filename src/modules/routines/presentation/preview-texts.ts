import { distanceDisplayUnit, type UnitPreferences } from '@modules/settings';
import { distanceIn } from '@shared/domain/distance';
import { weightIn } from '@shared/domain/weight';
import { formatDecimal } from '@shared/ui';

import type { SetTarget } from '../domain/routine';
import type { RestOrigin, RoundPosition, SetPosition } from '../domain/step-list';
import type { PreviewStep } from '../application/routine-dtos';

import { durationText, exerciseDisplayName, REST_NAME } from './node-texts';

/** UI texts of the preview rows (S2-23); every step and number comes from `PreviewRoutine`. */
const SEPARATOR = ' · ';
const UNTIL_DONE = 'until done';

const REST_ORIGIN_TEXT: Readonly<Record<RestOrigin, string | null>> = {
  standalone: null,
  afterSet: 'after set',
  betweenRounds: 'between rounds',
};

const repsText = (reps: number): string => `${reps} reps`;

function roundsText(rounds: readonly RoundPosition[]): string | null {
  return rounds.length === 0
    ? null
    : `Round ${rounds.map((round) => `${round.number}/${round.of}`).join(SEPARATOR)}`;
}

const setText = (set: SetPosition): string | null =>
  set.of > 1 ? `Set ${set.number}/${set.of}` : null;

/** Weight and distance targets in the preferred units, at most 2 decimals (S2-14, A6). */
function loadTexts(target: SetTarget, units: UnitPreferences): readonly string[] {
  const texts: string[] = [];
  if (target.weight !== undefined) {
    texts.push(`${formatDecimal(weightIn(target.weight, units.weight))} ${units.weight}`);
  }
  if (target.distance !== undefined) {
    const unit = distanceDisplayUnit(target.distance, units.distance);
    texts.push(`${formatDecimal(distanceIn(target.distance, unit))} ${unit}`);
  }
  return texts;
}

function stepParts(step: PreviewStep, units: UnitPreferences): readonly (string | null)[] {
  switch (step.kind) {
    case 'rest':
      return [`${REST_NAME} ${durationText(step.duration)}`, REST_ORIGIN_TEXT[step.restOrigin]];
    case 'work-timed':
    case 'work-reps': {
      const name = exerciseDisplayName(step.exercise);
      const amount =
        step.kind === 'work-timed'
          ? [
              durationText(step.duration),
              step.target.reps === undefined ? null : repsText(step.target.reps),
            ]
          : [step.reps === null ? UNTIL_DONE : repsText(step.reps)];
      return [name, ...amount, ...loadTexts(step.target, units), setText(step.set)];
    }
  }
}

/** "1. Pushups · 40 s · Round 1/3", "4. Rest 1 min 30 s · between rounds · Round 1/3" (S2-23). */
export function previewStepText(step: PreviewStep, units: UnitPreferences): string {
  const parts = [...stepParts(step, units), roundsText(step.rounds)].filter(
    (part): part is string => part !== null,
  );
  return `${step.number}. ${parts.join(SEPARATOR)}`;
}
