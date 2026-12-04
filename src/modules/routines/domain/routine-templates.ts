import type { DomainError } from '@shared/domain/domain-error';
import type { Duration } from '@shared/domain/duration';
import type { ExerciseId } from '@shared/domain/ids';
import { map, type Result } from '@shared/domain/result';

import { estimateDuration, type DurationEstimate } from './duration-estimate';
import { flattenRoutine } from './flatten-routine';
import type { Block, Routine } from './routine';
import { createRoutineNodeFactory, type RoutineNodeFactory } from './routine-node-factory';
import { EMOM_TEMPLATE } from './templates/emom';
import { PYRAMID_TEMPLATE } from './templates/pyramid';
import { SUPERSET_TEMPLATE } from './templates/superset';
import { TABATA_TEMPLATE } from './templates/tabata';
import { withChildren } from './tree-rewrite';
import { validateRoutine } from './validate-routine';

/**
 * Templates (S2-08, decision Q3): each template is a **Factory** that turns validated parameters
 * into one ordinary block built with the `RoutineNodeFactory`; nothing in the tree remembers the
 * template. Templates are kept in a **Registry**, so adding one is one new registration and the
 * insert form (S2-22) renders it from its `fields` without UI changes (Open/Closed).
 *
 * Phase 2 (core-dev, test-first):
 * - `templates/` folder with one file per template (`tabata.ts`, `emom.ts`, `superset.ts`,
 *   `pyramid.ts`), each exporting a `RoutineTemplate` and its named defaults (e.g.
 *   `TABATA_DEFAULTS`);
 * - shared parameter validation by field kind (one place) plus each template's own cross-field
 *   rules (pyramid: `step` ≥ 1, `from` ≠ `to`); every invalid field is reported at once;
 * - `createTemplateRegistry(templates: readonly RoutineTemplate[]): TemplateRegistry` (duplicate
 *   keys throw: programmer error) and `BUILT_IN_TEMPLATES` (Tabata, EMOM, Superset, Pyramid, in
 *   that order);
 * - `defaultTemplateValues(template): TemplateValues` (every field's default; exercise lists empty);
 * - `previewTemplate(template, values): Result<DurationEstimate, TemplateParametersError>` — the
 *   insert form's "3 min 50 s": builds the block with an internal deterministic id source, wraps it
 *   in a routine, validates and flattens it with the shared `flattenRoutine` and estimates it.
 */

/** One parameter of a template, as the insert form renders it. `key` is unique per template. */
export type TemplateField =
  | {
      readonly kind: 'wholeNumber';
      readonly key: string;
      readonly label: string;
      readonly defaultValue: number;
      readonly minimum: number;
    }
  | {
      readonly kind: 'duration';
      readonly key: string;
      readonly label: string;
      readonly defaultValue: Duration;
    }
  | {
      readonly kind: 'toggle';
      readonly key: string;
      readonly label: string;
      readonly defaultValue: boolean;
    }
  | {
      readonly kind: 'exercises';
      readonly key: string;
      readonly label: string;
      readonly minimum: number;
      /** `null` = no upper limit. */
      readonly maximum: number | null;
      /** EMOM: each slot may carry an optional reps target. */
      readonly withRepsTarget: boolean;
    };

/** One exercise chosen for an `exercises` field. */
export interface TemplateExerciseSlot {
  readonly exerciseId: ExerciseId;
  readonly reps?: number;
}

export type TemplateValue = number | Duration | boolean | readonly TemplateExerciseSlot[];

/** Values by field key, as entered in the form; a missing value is reported, never defaulted. */
export type TemplateValues = Readonly<Record<string, TemplateValue>>;

export type TemplateIssueCode =
  | 'routines.templateValueMissing'
  | 'routines.templateWholeNumberRequired'
  | 'routines.templateDurationRequired'
  | 'routines.templateTooFewExercises'
  | 'routines.templateTooManyExercises'
  | 'routines.templateRepsInvalid'
  | 'routines.templateSameEnds';

/** One invalid parameter; `field` is the `TemplateField.key` it belongs to. */
export interface TemplateIssue extends DomainError<TemplateIssueCode> {
  readonly field: string;
}

export interface TemplateParametersError extends DomainError<'routines.invalidTemplateParameters'> {
  readonly issues: readonly TemplateIssue[];
}

export interface RoutineTemplate {
  /** Stable key, e.g. `tabata`. */
  readonly key: string;
  /** Shown in the list and used as the block label ("Tabata"). */
  readonly name: string;
  /** One-line description for the insert form. */
  readonly description: string;
  readonly fields: readonly TemplateField[];
  /** Validates `values` and builds the block; on `err` no node is created. */
  create(
    factory: RoutineNodeFactory,
    values: TemplateValues,
  ): Result<Block, TemplateParametersError>;
}

/** **Registry** of templates, in display order. */
export interface TemplateRegistry {
  list(): readonly RoutineTemplate[];
  find(key: string): RoutineTemplate | null;
}

/** The built-in templates (S2-08), in display order. */
export const BUILT_IN_TEMPLATES: readonly RoutineTemplate[] = Object.freeze([
  TABATA_TEMPLATE,
  EMOM_TEMPLATE,
  SUPERSET_TEMPLATE,
  PYRAMID_TEMPLATE,
]);

/** **Registry** over `templates` in the given order; duplicate keys are a programmer error. */
export function createTemplateRegistry(templates: readonly RoutineTemplate[]): TemplateRegistry {
  const byKey = new Map<string, RoutineTemplate>();
  templates.forEach((template) => {
    if (byKey.has(template.key)) {
      throw new Error(`Two templates share the key "${template.key}".`);
    }
    byKey.set(template.key, template);
  });
  const listed = Object.freeze([...templates]);
  return Object.freeze({
    list: () => listed,
    find: (key: string) => byKey.get(key) ?? null,
  });
}

function defaultValueOf(field: TemplateField): TemplateValue {
  return field.kind === 'exercises' ? Object.freeze([]) : field.defaultValue;
}

/** The insert form's starting values: every field's default, exercise lists empty (S2-22). */
export function defaultTemplateValues(template: RoutineTemplate): TemplateValues {
  return Object.freeze(
    Object.fromEntries(template.fields.map((field) => [field.key, defaultValueOf(field)])),
  );
}

const PREVIEW_ROUTINE_NAME = 'Template preview';

/** Deterministic ids for the throw-away preview block (never stored). */
function previewIds(): () => string {
  let count = 0;
  return () => {
    count += 1;
    return `template-preview-${count}`;
  };
}

function estimateBlock(
  template: RoutineTemplate,
  nodes: RoutineNodeFactory,
  block: Block,
): DurationEstimate {
  const empty = nodes.routine();
  const routine: Routine = {
    ...empty,
    name: PREVIEW_ROUTINE_NAME,
    root: withChildren(empty.root, [block]),
  };
  const validated = validateRoutine(routine);
  if (!validated.ok) {
    throw new Error(
      `Template "${template.key}" built an invalid block: ${validated.error.message}`,
    );
  }
  return estimateDuration(flattenRoutine(validated.value));
}

/**
 * The insert form's "3 min 50 s" (S2-22): builds the block, validates and flattens it with the
 * shared `flattenRoutine` and estimates it. A template that builds an invalid block from valid
 * parameters is a programmer error (built-in templates are property-tested to be valid).
 */
export function previewTemplate(
  template: RoutineTemplate,
  values: TemplateValues,
): Result<DurationEstimate, TemplateParametersError> {
  const nodes = createRoutineNodeFactory(previewIds());
  return map(template.create(nodes, values), (block) => estimateBlock(template, nodes, block));
}
