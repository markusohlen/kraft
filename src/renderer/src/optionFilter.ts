export interface Option {
  value: string
  label: string
}

/** The options whose label contains every word of `query`, ignoring case, in their original order. */
export function filterOptions<T extends Option>(options: readonly T[], query: string): T[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  return options.filter((option) => words.every((word) => option.label.toLowerCase().includes(word)))
}

/**
 * The value to keep chosen once the shown options change: the current one while it is still shown,
 * otherwise the first shown option, so the choice never hides behind the filter. Null when nothing is shown.
 */
export function visibleChoice(current: string, shown: readonly Option[]): string | null {
  if (shown.some((option) => option.value === current)) return current
  return shown[0]?.value ?? null
}
