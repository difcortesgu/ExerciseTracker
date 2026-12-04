/**
 * "1 problem", "3 rounds": a count with its noun in the right number (English UI, A1). The one
 * pluralisation rule of the app's texts (Sprint 2 design review: three copies before).
 */
export function countText(count: number, singular: string, pluralForm = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}
