/**
 * Shared contract between the enrichment route (server) and the page (client).
 *
 * Credit rules:
 * - One Olostep Answers request per unique identifier, carrying every selected field.
 * - Identifiers are deduplicated by exact match after trimming. Blank identifiers are never sent.
 * - A paid request is never retried automatically. A timeout, 5xx or network error may already have been
 *   billed, so the row ends as an error that the user can retry by hand.
 * - The estimate shown before a run uses the same plan as the server, so "estimated requests" equals the
 *   number of requests the server may dispatch.
 */

/** Documented price of one Answers request, in Olostep credits. Answers does not report usage, so this is an estimate. */
export const CREDITS_PER_REQUEST = 20

/** The UI allows at most this many fields per run; the server rejects more. */
export const MAX_FIELDS = 10

/** Answers requests in flight at once. */
export const MAX_CONCURRENT_REQUESTS = 5

export interface EnrichRowInput {
  id: string
  identifier: string
}

export interface EnrichFieldInput {
  id: string
  name: string
}

/** Body of POST /api/enrich. */
export interface EnrichRequestBody {
  rows: EnrichRowInput[]
  fields: EnrichFieldInput[]
  api_key?: string
  /** Optional cap on paid requests for this run (estimated allowance, not a billing guarantee). */
  max_requests?: number
}

/** The key used for deduplication: exact text after trimming. null means blank (never sent). */
export function identifierKey(identifier: unknown): string | null {
  if (typeof identifier !== "string") return null
  const key = identifier.trim()
  return key.length > 0 ? key : null
}

/**
 * True only when the route refused the run before streaming, so nothing was sent: it answers 400 for an invalid
 * body or a missing key. Anything else (502/504 from a proxy, 5xx, a dropped connection) may come after dispatch.
 */
export function refusedBeforeDispatch(status: number): boolean {
  return status === 400
}

export interface RequestPlan {
  /** One entry per paid request, in first-seen order: the trimmed identifier and every row it serves. */
  groups: Array<{ identifier: string; rowIds: string[] }>
  /** Rows with a blank identifier: never sent. */
  blankRowIds: string[]
}

export function planRequests(rows: readonly EnrichRowInput[]): RequestPlan {
  const byKey = new Map<string, string[]>()
  const blankRowIds: string[] = []
  for (const row of rows) {
    const key = identifierKey(row.identifier)
    if (key === null) {
      blankRowIds.push(row.id)
      continue
    }
    const rowIds = byKey.get(key)
    if (rowIds) rowIds.push(row.id)
    else byKey.set(key, [row.id])
  }
  return { groups: [...byKey].map(([identifier, rowIds]) => ({ identifier, rowIds })), blankRowIds }
}

export interface CreditEstimate {
  rows: number
  /** Paid requests the run may send (unique, non-blank identifiers, capped by max_requests). */
  requests: number
  duplicateRows: number
  blankRows: number
  credits: number
}

export function estimateCredits(rows: readonly EnrichRowInput[], maxRequests?: number): CreditEstimate {
  const plan = planRequests(rows)
  const unique = plan.groups.length
  const requests = maxRequests === undefined ? unique : Math.min(unique, Math.max(0, Math.floor(maxRequests)))
  return {
    rows: rows.length,
    requests,
    duplicateRows: rows.length - plan.blankRowIds.length - unique,
    blankRows: plan.blankRowIds.length,
    credits: requests * CREDITS_PER_REQUEST,
  }
}

/**
 * Why a row did not get a result. `uncertain` = transport failure, timeout or 5xx; it may have been billed.
 * `rejected` = HTTP 4xx with billing unverified. `malformed` = fully received 2xx body with unusable data; treat
 * as billed. Only `not_started` and `blank_identifier` mean this run dispatched no request for that row.
 */
export type RowErrorCode = "uncertain" | "rejected" | "malformed" | "not_started" | "blank_identifier"

/**
 * Server-sent events. The sequence for each row is: `processing`, then zero or more `field_complete`, then
 * exactly one `result` or `error`. The run ends with exactly one `complete` (or a run-level `error` without a
 * rowId if the run could not start).
 */
export type EnrichEvent =
  | { type: "processing"; rowId: string; message: string }
  | { type: "field_complete"; rowId: string; fieldName: string; message: string }
  | { type: "result"; rowId: string; enrichments: Record<string, unknown>; message: string }
  | { type: "error"; rowId: string; code: RowErrorCode; error: string; message: string }
  | { type: "error"; rowId?: undefined; error: string; message: string }
  | { type: "complete"; summary: RunSummary }

export interface RunSummary {
  /** Paid requests dispatched by this run (including ones that failed). */
  requests: number
  estimatedCredits: number
  rowsCompleted: number
  rowsFailed: number
  rowsNotStarted: number
  /** Set when the run stopped early: an account error, the request cap or a disconnect. */
  stoppedReason?: "unauthorized" | "payment_required" | "rate_limited" | "max_requests" | "disconnected"
}
