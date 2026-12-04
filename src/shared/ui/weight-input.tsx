import type { ReactElement } from 'react';

import { DecimalField } from './decimal-field';

export interface WeightInputProps {
  /** e.g. "Weight, set 1"; the unit is added to the accessibility name ("Weight, set 1 (kg)"). */
  readonly label: string;
  /** The preferred weight unit (S2-14), e.g. "kg" or "lb". */
  readonly unit: string;
  /** In `unit`; `null` = no target. */
  readonly value: number | null;
  readonly onChange: (value: number | null) => void;
  readonly error?: string;
}

/** Weight field (S2-15) in the user's unit; the caller converts to the canonical `Weight`. */
export function WeightInput(props: WeightInputProps): ReactElement {
  return <DecimalField {...props} />;
}
