import type { CSVRow, EnrichmentField, EnrichmentResult } from "@/lib/types"
import { hasValue } from "@/lib/utils/values"

/**
 * One export record: the identifier column, then every selected field, so a failed first row cannot drop columns.
 * As before this change, a found value for a field whose id equals the identifier column replaces it; without a
 * value, the original identifier is kept.
 */
export function exportRecord(row: CSVRow, selectedColumn: string, fields: readonly EnrichmentField[], result?: EnrichmentResult): Record<string, unknown> {
  const record: Record<string, unknown> = { [selectedColumn]: row.data[selectedColumn] }
  for (const field of fields) {
    const value = result?.enrichments?.[field.id]
    if (field.id === selectedColumn && !hasValue(value)) continue
    record[field.id] = hasValue(value) || value === "" ? value : null
  }
  return record
}
