import { describe, expect, it, vi } from "vitest"
import { handleSSEStream } from "@/lib/utils/sse-handler"
import { applyEnrichmentMessage, finalizeUnresolved } from "@/lib/hooks/enrichment-reducer"
import { convertToCSV } from "@/lib/utils/csv-parser"
import { formatValue, hasValue } from "@/lib/utils/values"
import { exportRecord } from "@/lib/utils/export-record"
import type { EnrichmentResult, SSEMessage } from "@/lib/types"

const stream = (chunks: string[], fail = false) =>
  new Response(new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(new TextEncoder().encode(chunk))
      if (fail) controller.error(new Error("connection reset"))
      else controller.close()
    },
  }))
const event = (data: object) => `data: ${JSON.stringify(data)}\n\n`

async function read(response: Response) {
  const messages: SSEMessage[] = []
  const errors: string[] = []
  const onComplete = vi.fn()
  await handleSSEStream(response, (m) => messages.push(m), (e) => errors.push(e), onComplete)
  return { messages, errors, onComplete }
}

describe("handleSSEStream", () => {
  it("forwards row errors to the row, run errors to onError, and completes once with the summary", async () => {
    const summary = { requests: 1, estimatedCredits: 20, rowsCompleted: 0, rowsFailed: 1, rowsNotStarted: 0 }
    const { messages, errors, onComplete } = await read(stream([
      event({ type: "processing", rowId: "r1", message: "start" }),
      // Split across chunks on purpose.
      event({ type: "error", rowId: "r1", code: "uncertain", error: "may have been billed", message: "x" }).slice(0, 20),
      event({ type: "error", rowId: "r1", code: "uncertain", error: "may have been billed", message: "x" }).slice(20),
      event({ type: "error", error: "run problem", message: "x" }),
      event({ type: "complete", summary }),
    ]))
    expect(messages.map((m) => m.type)).toEqual(["processing", "error"])
    expect(messages[1]).toMatchObject({ rowId: "r1", code: "uncertain" })
    expect(errors).toEqual(["run problem"])
    expect(onComplete).toHaveBeenCalledTimes(1)
    expect(onComplete).toHaveBeenCalledWith(summary)
  })

  it("preserves Gemini status and response events with its existing complete event", async () => {
    const { messages, errors, onComplete } = await read(stream([
      event({ type: "status", message: "Thinking" }),
      event({ type: "response", message: "Fictional assistant reply" }),
      event({ type: "complete" }),
    ]))
    expect(messages.map(message => message.type)).toEqual(["status", "response"])
    expect(messages[1].message).toBe("Fictional assistant reply")
    expect(errors).toEqual([])
    expect(onComplete).toHaveBeenCalledTimes(1)
    expect(onComplete).toHaveBeenCalledWith(undefined)
  })

  it("finalises the run when the stream ends early or breaks", async () => {
    const early = await read(stream([event({ type: "processing", rowId: "r1", message: "start" })]))
    expect(early.errors).toEqual(["The enrichment stream ended before the run completed"])
    expect(early.onComplete).toHaveBeenCalledTimes(1)
    const broken = await read(stream([event({ type: "processing", rowId: "r1", message: "start" })], true))
    expect(broken.errors).toEqual(["connection reset"])
    expect(broken.onComplete).toHaveBeenCalledTimes(1)
    const empty = await read(new Response(null))
    expect(empty.onComplete).toHaveBeenCalledTimes(1)
  })
})

describe("applyEnrichmentMessage", () => {
  const apply = (messages: SSEMessage[]) => messages.reduce((results, m) => applyEnrichmentMessage(results, m), new Map<string, EnrichmentResult>())

  it("keeps a row error and its code; a late event does not overwrite it", () => {
    const results = apply([
      { type: "processing", rowId: "r1" },
      { type: "error", rowId: "r1", code: "uncertain", error: "may have been billed" },
      { type: "result", rowId: "r1", enrichments: { ceo: "x" } },
      { type: "processing", rowId: "r1" },
    ])
    expect(results.get("r1")).toMatchObject({ status: "error", errorCode: "uncertain", error: "may have been billed", enrichments: {} })
  })

  it("completes a row with its enrichments, keeping 0 and false", () => {
    const results = apply([
      { type: "processing", rowId: "r1" },
      { type: "field_complete", rowId: "r1", fieldName: "Employees" },
      { type: "result", rowId: "r1", enrichments: { employees: 0, public: false, ceo: null } },
    ])
    expect(results.get("r1")).toMatchObject({ status: "completed", enrichments: { employees: 0, public: false, ceo: null } })
  })

  it("ignores events without a rowId", () => {
    const before = new Map<string, EnrichmentResult>()
    expect(applyEnrichmentMessage(before, { type: "complete" })).toBe(before)
  })
})

describe("values in the table and exports", () => {
  it("treats 0 and false as values and null/empty as missing", () => {
    expect([0, false, "x"].map(hasValue)).toEqual([true, true, true])
    expect([null, undefined, ""].map(hasValue)).toEqual([false, false, false])
    expect(formatValue(0)).toBe("0")
    expect(formatValue(false)).toBe("false")
    expect(formatValue({ a: 1 })).toBe('{"a":1}')
  })

  it("exports 0 and false instead of empty cells", () => {
    expect(convertToCSV([{ company: "Acme", employees: 0, public: false, ceo: null }])).toBe('"company","employees","public","ceo"\n"Acme","0","false",""')
  })
})

describe("interrupted runs", () => {
  it("closes rows that never ended as retryable errors and leaves finished rows alone", () => {
    let results = new Map<string, EnrichmentResult>()
    results = applyEnrichmentMessage(results, { type: "processing", rowId: "r1" })
    results = applyEnrichmentMessage(results, { type: "result", rowId: "r2", enrichments: { ceo: "x" } })
    results = applyEnrichmentMessage(results, { type: "error", rowId: "r3", code: "blank_identifier", error: "No identifier" })
    const closed = finalizeUnresolved(results, ["r1", "r2", "r3", "r4"], "uncertain")
    expect(closed.get("r1")).toMatchObject({ status: "error", errorCode: "uncertain" })
    expect(closed.get("r4")).toMatchObject({ status: "error", errorCode: "uncertain" })
    expect(closed.get("r2")).toMatchObject({ status: "completed", enrichments: { ceo: "x" } })
    expect(closed.get("r3")).toMatchObject({ status: "error", errorCode: "blank_identifier" })
    expect(finalizeUnresolved(new Map(), ["r1"], "not_started").get("r1")).toMatchObject({ errorCode: "not_started" })
  })
})

describe("export columns", () => {
  it("keeps every field column when the first row failed", () => {
    const csv = convertToCSV([
      { company: "Blank Co", employees: null, public: null },
      { company: "Acme", employees: 0, public: false },
    ])
    expect(csv).toBe('"company","employees","public"\n"Blank Co","",""\n"Acme","0","false"')
  })
})

describe("export records", () => {
  const fields = [{ id: "website", name: "Website", isPreset: true }, { id: "employees", name: "Employees", isPreset: true }]
  const row = { id: "r1", data: { website: "failed.example", note: "x" } }
  it("keeps the identifier when the same-named field has no value", () => {
    expect(exportRecord(row, "website", fields, { rowId: "r1", enrichments: {}, status: "error" })).toEqual({ website: "failed.example", employees: null })
    expect(exportRecord(row, "website", fields, undefined)).toEqual({ website: "failed.example", employees: null })
  })
  it("lets a found value replace the identifier, as before, and keeps 0", () => {
    expect(exportRecord(row, "website", fields, { rowId: "r1", enrichments: { website: "https://failed.example", employees: 0 }, status: "completed" }))
      .toEqual({ website: "https://failed.example", employees: 0 })
  })
})
