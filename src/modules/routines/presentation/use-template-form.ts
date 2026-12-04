import { useMemo, useState } from 'react';

import { useDependency } from '@core/presentation';
import { durationFromSeconds, isDuration, toSeconds } from '@shared/domain/duration';
import type { ExerciseId } from '@shared/domain/ids';

import type { Block, BlockId } from '../domain/routine';
import {
  defaultTemplateValues,
  previewTemplate,
  type RoutineTemplate,
  type TemplateField,
  type TemplateIssue,
  type TemplateValue,
  type TemplateValues,
} from '../domain/routine-templates';
import {
  RoutineNodeFactoryToken,
  RoutineTemplateRegistryToken,
} from '../application/routine-editing';

import { totalText } from './routine-texts';

/** One chosen exercise of an `exercises` field, with the name to show (from the picker). */
export interface ChosenExercise {
  readonly exerciseId: ExerciseId;
  readonly name: string;
  readonly reps: number | null;
}

/** What the form holds per field; `null` = the input is empty (reported by the domain, never defaulted). */
export type FieldInput =
  | { readonly kind: 'number'; readonly value: number | null }
  | { readonly kind: 'toggle'; readonly value: boolean }
  | { readonly kind: 'exercises'; readonly value: readonly ChosenExercise[] };

type Inputs = Readonly<Record<string, FieldInput>>;

function inputOf(field: TemplateField, value: TemplateValue | undefined): FieldInput {
  switch (field.kind) {
    case 'wholeNumber':
      return { kind: 'number', value: typeof value === 'number' ? value : null };
    case 'duration':
      return {
        kind: 'number',
        value: isDuration(value) ? toSeconds(value) : null,
      };
    case 'toggle':
      return { kind: 'toggle', value: value === true };
    case 'exercises':
      return { kind: 'exercises', value: [] };
  }
}

/** The domain's values from the form; empty inputs are left out so the domain reports them. */
function valuesOf(template: RoutineTemplate, inputs: Inputs): TemplateValues {
  const entries = template.fields.flatMap((field): [string, TemplateValue][] => {
    const input = inputs[field.key];
    if (input === undefined || input.value === null) return [];
    if (input.kind === 'exercises') {
      return [
        [
          field.key,
          input.value.map(({ exerciseId, reps }) =>
            reps === null ? { exerciseId } : { exerciseId, reps },
          ),
        ],
      ];
    }
    if (field.kind === 'duration' && input.kind === 'number') {
      const duration = durationFromSeconds(input.value);
      return duration.ok ? [[field.key, duration.value]] : [];
    }
    return [[field.key, input.value]];
  });
  return Object.fromEntries(entries);
}

export interface TemplateForm {
  readonly templates: readonly RoutineTemplate[];
  readonly template: RoutineTemplate | null;
  readonly choose: (template: RoutineTemplate | null) => void;
  readonly inputs: Inputs;
  readonly setInput: (key: string, input: FieldInput) => void;
  /** "3 min 50 s" for valid parameters (the shared flatten + estimate), else `null`. */
  readonly durationText: string | null;
  /** Issues per field key; shown once Insert was tapped. */
  readonly issuesFor: (key: string) => readonly TemplateIssue[];
  /** The template's block, or `null` (nothing inserted, issues shown). */
  readonly insert: () => Block | null;
}

/**
 * View model of "Add → From template" (S2-22, D3): the registry's templates, the chosen one's
 * parameter fields prefilled with its defaults, the resulting duration while editing, and Insert.
 * Parameter rules are the domain's (`create` / `previewTemplate`); nothing is re-checked here.
 */
export function useTemplateForm(parentId: BlockId | null): TemplateForm {
  const registry = useDependency(RoutineTemplateRegistryToken);
  const factory = useDependency(RoutineNodeFactoryToken);
  const templates = useMemo(() => registry.list(), [registry]);
  const [template, setTemplate] = useState<RoutineTemplate | null>(null);
  const [inputs, setInputs] = useState<Inputs>({});
  const [issues, setIssues] = useState<readonly TemplateIssue[] | null>(null);

  const choose = (next: RoutineTemplate | null) => {
    setTemplate(next);
    setIssues(null);
    if (next === null) return setInputs({});
    const defaults = defaultTemplateValues(next);
    setInputs(
      Object.fromEntries(
        next.fields.map((field) => [field.key, inputOf(field, defaults[field.key])]),
      ),
    );
  };

  const values = template === null ? null : valuesOf(template, inputs);
  const preview = template === null || values === null ? null : previewTemplate(template, values);

  return {
    templates,
    template,
    choose,
    inputs,
    setInput: (key, input) => setInputs((current) => ({ ...current, [key]: input })),
    durationText: preview?.ok === true ? totalText(preview.value) : null,
    issuesFor: (key) => (issues ?? []).filter((issue) => issue.field === key),
    insert: () => {
      if (template === null || values === null || parentId === null) return null;
      const created = template.create(factory, values);
      setIssues(created.ok ? null : created.error.issues);
      return created.ok ? created.value : null;
    },
  };
}
