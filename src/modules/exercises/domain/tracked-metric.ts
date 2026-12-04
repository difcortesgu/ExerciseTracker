/**
 * Tracked metrics moved to the shared kernel in Sprint 2 (ADR-005 §T3), because routines (and later
 * workout, history and stats) need them in their domain too. Re-exported here so the exercises
 * domain and its public API keep importing them from their own module.
 */
export {
  TRACKED_METRICS,
  normaliseTrackedMetrics,
  type TrackedMetric,
} from '@shared/domain/tracked-metric';
