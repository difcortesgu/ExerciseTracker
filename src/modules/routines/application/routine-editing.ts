import { createToken } from '@shared/application/di/token';

import type { RoutineNodeFactory } from '../domain/routine-node-factory';
import type { TemplateRegistry } from '../domain/routine-templates';

/**
 * DI tokens for the domain services the editor needs (ADR-005 §T7). The editor view model edits the
 * in-memory routine with the pure domain functions (S2-05) and creates nodes and template blocks
 * with these two services, which the composition root builds once:
 * - `RoutineNodeFactoryToken` → `createRoutineNodeFactory(() => idGenerator.next())`;
 * - `RoutineTemplateRegistryToken` → `createTemplateRegistry(BUILT_IN_TEMPLATES)`.
 * Tests register a factory over a deterministic id sequence and, for S2-22, a registry with an
 * extra fake template.
 */
export const RoutineNodeFactoryToken = createToken<RoutineNodeFactory>(
  'routines.RoutineNodeFactory',
);

export const RoutineTemplateRegistryToken = createToken<TemplateRegistry>(
  'routines.RoutineTemplateRegistry',
);
