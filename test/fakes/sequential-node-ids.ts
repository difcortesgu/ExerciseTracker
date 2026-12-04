import type { NodeIdSource } from '@modules/routines/domain/routine-node-factory';

import { SequentialIdGenerator } from './sequential-id-generator';

/**
 * A deterministic `NodeIdSource` (`prefix-1`, `prefix-2`, …) over the `SequentialIdGenerator` fake,
 * the same way the composition root passes `() => idGenerator.next()` to the node factory.
 */
export function sequentialNodeIds(prefix?: string): NodeIdSource {
  const generator = new SequentialIdGenerator(prefix);
  return () => generator.next();
}
