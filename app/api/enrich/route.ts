import { NextResponse } from "next/server"
import {
  CREDITS_PER_REQUEST, MAX_CONCURRENT_REQUESTS, MAX_FIELDS, planRequests,
  type EnrichEvent, type EnrichRequestBody, type RowErrorCode, type RunSummary,
} from "@/lib/enrichment/contract"
import { requestAnswers } from "@/lib/enrichment/answers"

export const runtime = "nodejs"
export const maxDuration = 300
export const dynamic = "force-dynamic"

const OLOSTEP_API_KEY = process.env.OLOSTEP_API_KEY

function validBody(body: unknown): body is EnrichRequestBody {
  if (!body || typeof body !== "object") return false
  const { rows, fields, max_requests, api_key } = body as EnrichRequestBody
  return Array.isArray(rows) && rows.every((row) => row &&
    typeof row.id === "string" && row.id.trim().length > 0 &&
    (row.identifier === undefined || typeof row.identifier === "string")) &&
    Array.isArray(fields) && fields.length >= 1 && fields.length <= MAX_FIELDS &&
    fields.every((field) => field && typeof field.id === "string" && field.id.trim().length > 0 && typeof field.name === "string") &&
    new Set(fields.map((field) => field.id)).size === fields.length &&
    (max_requests === undefined || (Number.isInteger(max_requests) && max_requests >= 0)) &&
    (api_key === undefined || typeof api_key === "string")
}

export async function POST(request: Request) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 })
  }
  if (!validBody(body)) return NextResponse.json({ error: "Invalid enrichment request" }, { status: 400 })
  const { rows, fields, api_key, max_requests } = body
  const apiKey = api_key || OLOSTEP_API_KEY
  if (!apiKey) return NextResponse.json({ error: "API key required" }, { status: 400 })

  const plan = planRequests(rows)
  const encoder = new TextEncoder()
  let disconnect = () => {}
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const summary: RunSummary = { requests: 0, estimatedCredits: 0, rowsCompleted: 0, rowsFailed: 0, rowsNotStarted: 0 }
      let writable = true
      // Disconnect stops dispatch only: paid attempts already in flight must finish.
      disconnect = () => { summary.stoppedReason = "disconnected" }
      request.signal.addEventListener("abort", disconnect)
      if (request.signal.aborted) disconnect()
      const emit = (event: EnrichEvent) => {
        if (!writable) return
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`))
        } catch {
          writable = false
          disconnect()
        }
      }
      const fail = (rowId: string, code: RowErrorCode, message: string) => {
        if (code === "not_started") summary.rowsNotStarted++
        else summary.rowsFailed++
        emit({ type: "error", rowId, code, error: message, message })
      }
      try {
        for (const row of rows) emit({ type: "processing", rowId: row.id, message: `Starting enrichment for ${row.identifier ?? ""}` })
        for (const rowId of plan.blankRowIds) fail(rowId, "blank_identifier", "No identifier was provided.")
        let next = 0
        const worker = async () => {
          while (next < plan.groups.length && !summary.stoppedReason) {
            if (max_requests !== undefined && summary.requests >= max_requests) {
              summary.stoppedReason = "max_requests"
              break
            }
            const group = plan.groups[next++]
            summary.requests++
            const outcome = await requestAnswers(group.identifier, fields, apiKey)
            if ("code" in outcome) {
              if (outcome.stoppedReason && summary.stoppedReason !== "disconnected") summary.stoppedReason = outcome.stoppedReason
              for (const rowId of group.rowIds) fail(rowId, outcome.code, outcome.message)
            } else {
              for (const rowId of group.rowIds) {
                for (const field of fields) {
                  if (outcome.enrichments[field.id] !== null) {
                    emit({ type: "field_complete", rowId, fieldName: field.name, message: `Found ${field.name}: ${String(outcome.enrichments[field.id]).substring(0, 50)}` })
                  }
                }
                summary.rowsCompleted++
                emit({ type: "result", rowId, enrichments: outcome.enrichments, message: `Completed enrichment for ${group.identifier}` })
              }
            }
          }
        }
        await Promise.all(Array.from({ length: Math.min(MAX_CONCURRENT_REQUESTS, plan.groups.length) }, worker))
        for (const group of plan.groups.slice(next)) {
          for (const rowId of group.rowIds) fail(rowId, "not_started", "Request was not started.")
        }
        summary.estimatedCredits = summary.requests * CREDITS_PER_REQUEST
        emit({ type: "complete", summary })
      } finally {
        request.signal.removeEventListener("abort", disconnect)
        try { controller.close() } catch { /* The reader may already have disconnected. */ }
      }
    },
    cancel() { disconnect() },
  })
  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" },
  })
}
