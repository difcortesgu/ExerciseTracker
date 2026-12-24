/**
 * Public API of the `history` module (Sprint 4, ADR-007). Other modules, `app/` routes and tests
 * may import this module only through this file (enforced by eslint-plugin-boundaries); the
 * composition root imports the files it wires directly.
 *
 * Rules (docs/ENGINEERING_STANDARDS.md §1.3, ADR-001, ADR-007 §8):
 * - Re-exports only (`export … from`); no logic here (enforced by lint).
 * - Only what another module or `app/` consumes; never infrastructure adapters.
 * - Phase 2 (Sprint 4): ui-dev adds the History screens in the presentation section (for the
 *   `app/` routes). Sprint 5: `SessionChanges` / `SessionChanged` for stats.
 */

// Presentation: the History tab (S4-16) and the session detail (S4-17)
export { HistoryScreen } from './presentation/history-screen';
export { SessionDetailScreen } from './presentation/session-detail-screen';
