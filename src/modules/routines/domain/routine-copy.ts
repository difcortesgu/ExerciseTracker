import { normaliseDisplayText } from '@shared/domain/display-text';
import { firstFreeName } from '@shared/domain/free-name';

import type { Block, Routine, RoutineNode } from './routine';
import { ROUTINE_LIMITS } from './routine-details';
import {
  createRoutineNodeFactory,
  type NodeIdSource,
  type RoutineNodeFactory,
} from './routine-node-factory';

function copyNode(nodes: RoutineNodeFactory, node: RoutineNode): RoutineNode {
  switch (node.kind) {
    case 'block':
      return copyBlock(nodes, node);
    case 'exercise':
      return nodes.exerciseStepWith(node.exerciseId, node.mode, node.sets);
    case 'rest':
      return nodes.rest(node.duration);
  }
}

function copyBlock(nodes: RoutineNodeFactory, block: Block): Block {
  return nodes.block({
    label: block.label,
    repeat: block.repeat,
    restBetweenRounds: block.restBetweenRounds,
    children: block.children.map((child) => copyNode(nodes, child)),
  });
}

/**
 * Deep copy of a routine (S2-09): a new routine id and a new id for every node, everything else
 * equal (drafts stay equal drafts: nothing is validated or repaired). New ids come from the node
 * **Factory**, the one place that creates them; sets and targets are immutable values and shared.
 */
export function copyRoutine(routine: Routine, newId: NodeIdSource, name: string): Routine {
  const nodes = createRoutineNodeFactory(newId);
  const { id } = nodes.routine();
  return Object.freeze({ id, name, notes: routine.notes, root: copyBlock(nodes, routine.root) });
}

const FIRST_NUMBER_SHOWN = 2;

/** " (copy)" for the first suggestion, then " (copy 2)", " (copy 3)" … */
const copySuffix = (attempt: number): string =>
  attempt < FIRST_NUMBER_SHOWN ? ' (copy)' : ` (copy ${attempt})`;

/** Routine names compare by display-normalised text, ignoring case (T6). */
const nameKey = (name: string): string => normaliseDisplayText(name).toLowerCase();

/**
 * The name of a duplicated routine (S2-09, A3): "<name> (copy)", or the first free "(copy n)" from
 * 2 upwards among `takenNames`, within the 80-character limit. Names need not be unique; this only
 * avoids confusing copies. The loop is the shared `firstFreeName` (T6).
 */
export function suggestCopyName(name: string, takenNames: readonly string[]): string {
  const taken = new Set(takenNames.map(nameKey));
  const suggestion = firstFreeName(normaliseDisplayText(name), {
    maxLength: ROUTINE_LIMITS.nameMaxLength,
    suffixFor: copySuffix,
    isTaken: (candidate) => taken.has(nameKey(candidate)),
  });
  return normaliseDisplayText(suggestion);
}
