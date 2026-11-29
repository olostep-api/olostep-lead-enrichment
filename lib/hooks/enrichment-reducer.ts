import type { EnrichmentResult, SSEMessage } from "@/lib/types"

/**
 * Applies one stream event to the per-row results (pure; used by useEnrichment). A row ends with exactly one
 * result or error, and a late event never overwrites that outcome.
 */
export function applyEnrichmentMessage(results: Map<string, EnrichmentResult>, message: SSEMessage): Map<string, EnrichmentResult> {
  if (!message.rowId) return results
  const next = new Map(results)
  const existing: EnrichmentResult = { ...(next.get(message.rowId) ?? { rowId: message.rowId, enrichments: {}, status: "pending" }) }
  const terminal = existing.status === "completed" || existing.status === "error"
  if (!terminal) {
    if (message.type === "result" && message.enrichments) {
      existing.enrichments = { ...existing.enrichments, ...message.enrichments }
      existing.status = "completed"
      existing.error = undefined
      existing.errorCode = undefined
    } else if (message.type === "field_complete" || message.type === "processing") {
      existing.status = "processing"
    } else if (message.type === "error") {
      existing.status = "error"
      existing.error = message.error || message.message
      existing.errorCode = message.code
    }
  }
  next.set(message.rowId, existing)
  return next
}

/**
 * After a run ends, any submitted row still without a result or error is closed as an error, so it is visible
 * and can be retried by hand. Rows that already ended are left as they are.
 */
export function finalizeUnresolved(
  results: Map<string, EnrichmentResult>,
  rowIds: readonly string[],
  code: "uncertain" | "not_started",
): Map<string, EnrichmentResult> {
  const next = new Map(results)
  const error = code === "uncertain"
    ? "The run ended before this row finished. Its request may have been billed; you can retry it manually."
    : "The run did not start. Nothing was sent for this row."
  for (const rowId of rowIds) {
    const existing = next.get(rowId)
    if (existing?.status === "completed" || existing?.status === "error") continue
    next.set(rowId, { rowId, enrichments: existing?.enrichments ?? {}, status: "error", error, errorCode: code })
  }
  return next
}
