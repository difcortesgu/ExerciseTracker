import { createOutcomeLogger } from '@shared/application/outcome-logging';

/** Logs a failed result at `warn` with its code and returns it unchanged (settings use cases). */
export const logged = createOutcomeLogger();
