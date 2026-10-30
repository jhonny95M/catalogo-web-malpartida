/** Tailwind classes shared by the inventory forms. */
export const FIELD =
  'h-10 w-full rounded-lg border border-border bg-card px-3 text-sm text-foreground outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20'
export const LABEL = 'mb-1 block text-xs font-semibold text-muted-foreground'

export function inputValue(event: Event) {
  return (event.target as HTMLInputElement | HTMLSelectElement).value
}
