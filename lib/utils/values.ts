/** An enrichment value counts as present unless it is null, undefined or an empty string; 0 and false are values. */
export function hasValue(value: unknown): boolean {
  return value !== null && value !== undefined && value !== ""
}

export function formatValue(value: unknown): string {
  if (!hasValue(value)) return ""
  return typeof value === "string" ? value : typeof value === "number" || typeof value === "boolean" ? String(value) : JSON.stringify(value)
}
