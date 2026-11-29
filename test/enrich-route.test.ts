import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { POST } from "@/app/api/enrich/route"
import type { EnrichEvent } from "@/lib/enrichment/contract"
import { applyEnrichmentMessage } from "@/lib/hooks/enrichment-reducer"
import { exportRecord } from "@/lib/utils/export-record"
import { convertToCSV } from "@/lib/utils/csv-parser"
import type { EnrichmentResult } from "@/lib/types"

const fields = [{ id: "company", name: "Company" }]
const rows = (count: number) => Array.from({ length: count }, (_, i) => ({ id: `r${i}`, identifier: `company${i}.example` }))
const success = (value: unknown = { company: "Fictional Company" }) => Response.json({ result: { json_content: JSON.stringify(value) } })
const input = (extra: object = {}) => ({ rows: rows(1), fields, api_key: "fictional-test-placeholder", ...extra })
const request = (body: unknown, signal?: AbortSignal) => new Request("http://enrichment.example/api/enrich", {
  method: "POST", body: JSON.stringify(body), signal,
})
async function events(response: Response): Promise<EnrichEvent[]> {
  return (await response.text()).split("\n\n").filter(Boolean).map((line) => JSON.parse(line.slice(6)))
}
const summary = (messages: EnrichEvent[]) => {
  const complete = messages.filter((event) => event.type === "complete")
  expect(complete).toHaveLength(1)
  return complete[0].summary
}
function checkOrder(messages: EnrichEvent[], ids: string[]) {
  expect(messages.at(-1)?.type).toBe("complete")
  expect(messages.slice(0, ids.length).map((event) => event.type)).toEqual(ids.map(() => "processing"))
  for (const id of ids) {
    const own = messages.filter((event) => "rowId" in event && event.rowId === id)
    expect(own[0].type).toBe("processing")
    expect(own.filter((event) => event.type === "result" || event.type === "error")).toHaveLength(1)
    expect(["result", "error"]).toContain(own.at(-1)?.type)
  }
  summary(messages)
}
const deferred = <T,>() => {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => { resolve = done })
  return { promise, resolve }
}
async function flush() { for (let i = 0; i < 30; i++) await Promise.resolve() }

beforeEach(() => { vi.stubGlobal("fetch", vi.fn(async () => success())) })
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe("enrichment route", () => {
  it("sends one request per unique trimmed identifier for 25 rows and four fields", async () => {
    const data = rows(25).map((row, i) => ({ ...row, identifier: i < 3 ? " " : ` company${i % 7}.example ` }))
    const selected = Array.from({ length: 4 }, (_, i) => ({ id: `f${i}`, name: `Field ${i}` }))
    const response = await POST(request(input({ rows: data, fields: selected })))
    expect(response.headers.get("content-type")).toBe("text/event-stream")
    expect(response.headers.get("cache-control")).toBe("no-cache")
    expect(response.headers.get("connection")).toBe("keep-alive")
    const messages = await events(response)
    expect(fetch).toHaveBeenCalledTimes(7)
    expect(summary(messages)).toEqual({ requests: 7, estimatedCredits: 140, rowsCompleted: 22, rowsFailed: 3, rowsNotStarted: 0 })
    checkOrder(messages, data.map(({ id }) => id))
  })

  it("keeps ten custom ids distinct from duplicate names and Unicode, and fans out values", async () => {
    const selected = Array.from({ length: 10 }, (_, i) => ({ id: i === 9 ? "__proto__" : `custom-${i}`, name: "名前 Café" }))
    const values = Object.fromEntries(selected.map(({ id }, i) => [id, i === 0 ? 0 : i === 1 ? false : i === 2 ? "" : `value ${i}`]))
    vi.mocked(fetch).mockResolvedValueOnce(success({ ...values, extra: "ignored" }))
    const data = [{ id: "a", identifier: " company.example " }, { id: "b", identifier: "company.example" }]
    const messages = await events(await POST(request(input({ rows: data, fields: selected }))))
    expect(fetch).toHaveBeenCalledTimes(1)
    const [url, options] = vi.mocked(fetch).mock.calls[0]
    expect(url).toBe("https://api.olostep.com/v1/answers")
    expect(options?.method).toBe("POST")
    const payload = JSON.parse(options?.body as string)
    expect(Object.keys(payload).sort()).toEqual(["json", "task"])
    expect(payload.json).toEqual(Object.fromEntries(selected.map(({ id, name }) => [id, name])))
    expect(payload.task).toContain("company.example")
    for (const field of selected) expect(payload.task).toContain(`${field.id}: ${field.name}`)
    const results = messages.filter((event) => event.type === "result")
    expect(results.map((event) => event.enrichments)).toEqual([values, values])
    expect(messages.filter((event) => event.type === "field_complete")).toHaveLength(20)
    checkOrder(messages, ["a", "b"])
  })

  it("sets missing requested own keys to null and emits fields only for non-null values", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(success({ company: null, extra: "ignored" }))
    const messages = await events(await POST(request(input({ fields: [...fields, { id: "toString", name: "Other" }] }))))
    expect(messages.find((event) => event.type === "result")).toMatchObject({ enrichments: { company: null, toString: null } })
    expect(messages.filter((event) => event.type === "field_complete")).toHaveLength(0)
  })

  it.each([null, [], 42, "text"])("rejects non-object json_content %j", async (value) => {
    vi.mocked(fetch).mockResolvedValueOnce(success(value))
    const messages = await events(await POST(request(input())))
    expect(messages[1]).toMatchObject({ type: "error", code: "malformed" })
    expect(fetch).toHaveBeenCalledTimes(1)
    checkOrder(messages, ["r0"])
  })

  it.each([
    { result: { json_content: "{" } }, { result: {} }, {}, { result: { json_content: {} } },
  ])("rejects malformed or missing content %j", async (value) => {
    vi.mocked(fetch).mockResolvedValueOnce(Response.json(value))
    const messages = await events(await POST(request(input())))
    expect(messages[1]).toMatchObject({ type: "error", code: "malformed" })
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it("keeps partial results and emits fields only for present non-null values", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(success({ company: "Fictional Company" }))
    const messages = await events(await POST(request(input({ fields: [...fields, { id: "missing", name: "Missing" }] }))))
    expect(messages.find((event) => event.type === "result")).toMatchObject({ enrichments: { company: "Fictional Company", missing: null } })
    expect(messages.filter((event) => event.type === "field_complete")).toHaveLength(1)
  })

  it("fans out a group error to duplicate rows and clears its deadline", async () => {
    vi.useFakeTimers()
    vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 503 }))
    const data = [{ id: "a", identifier: "company.example" }, { id: "b", identifier: " company.example " }]
    const messages = await events(await POST(request(input({ rows: data }))))
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(messages.filter((event) => event.type === "error")).toHaveLength(2)
    expect(summary(messages)).toMatchObject({ rowsFailed: 2, requests: 1 })
    expect(vi.getTimerCount()).toBe(0)
    checkOrder(messages, ["a", "b"])
  })

  it("clears the deadline after successful body parsing", async () => {
    vi.useFakeTimers()
    await events(await POST(request(input())))
    expect(vi.getTimerCount()).toBe(0)
  })

  it("rejects an unreadable 2xx response body", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response("not json"))
    expect((await events(await POST(request(input()))))[1]).toMatchObject({ code: "malformed" })
  })

  it.each([400, 401, 402, 403, 404, 422, 429, 500, 503])("makes exactly one attempt for HTTP %i", async (status) => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status }))
    const messages = await events(await POST(request(input())))
    expect(messages[1]).toMatchObject({ type: "error", code: status >= 500 ? "uncertain" : "rejected" })
    if (status >= 500) expect(messages[1]).toMatchObject({ message: expect.stringMatching(/may have been billed.*retry.*manually/i) })
    else expect(messages[1]).toMatchObject({ message: expect.stringContaining("Billing could not be confirmed") })
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(summary(messages)).toMatchObject({ requests: 1, estimatedCredits: 20, rowsFailed: 1 })
    checkOrder(messages, ["r0"])
  })

  it.each([[401, "unauthorized"], [403, "unauthorized"], [402, "payment_required"], [429, "rate_limited"]] as const)("stops new dispatch for %i but reports all in-flight outcomes", async (status, stoppedReason) => {
    const pending = Array.from({ length: 5 }, () => deferred<Response>())
    vi.mocked(fetch).mockImplementation((_, options) => {
      const i = Number(JSON.parse(options?.body as string).task.match(/company(\d+)/)[1])
      return pending[i].promise
    })
    const response = await POST(request(input({ rows: rows(9) })))
    expect(fetch).toHaveBeenCalledTimes(5)
    pending[0].resolve(new Response(null, { status }))
    await flush()
    for (const item of pending.slice(1)) item.resolve(success())
    const messages = await events(response)
    expect(fetch).toHaveBeenCalledTimes(5)
    expect(summary(messages)).toEqual({ requests: 5, estimatedCredits: 100, rowsFailed: 1, rowsCompleted: 4, rowsNotStarted: 4, stoppedReason })
    expect(messages.filter((event) => event.type === "error" && "code" in event && event.code === "not_started")).toHaveLength(4)
    checkOrder(messages, rows(9).map(({ id }) => id))
  })

  it("continues after ordinary rejection and uncertain errors", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 422 })).mockRejectedValueOnce(new Error("fictional network failure"))
    const messages = await events(await POST(request(input({ rows: rows(8) }))))
    expect(fetch).toHaveBeenCalledTimes(8)
    expect(summary(messages)).toEqual({ requests: 8, estimatedCredits: 160, rowsCompleted: 6, rowsFailed: 2, rowsNotStarted: 0 })
  })

  it("does not retry network errors or expose their details", async () => {
    vi.mocked(fetch).mockRejectedValueOnce(new Error("private upstream details"))
    const messages = await events(await POST(request(input())))
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(messages[1]).toMatchObject({ code: "uncertain", message: expect.stringMatching(/may have been billed.*retry.*manually/i) })
    expect(JSON.stringify(messages)).not.toContain("private upstream details")
  })

  it.each(["ENOTFOUND", "EAI_AGAIN", "ECONNREFUSED", "ECONNRESET", "UND_ERR_SOCKET", "CERT_HAS_EXPIRED"])("reports only allowlisted transport code %s with uncertain billing", async (code) => {
    vi.mocked(fetch).mockRejectedValueOnce(Object.assign(new TypeError("private transport details"), {
      cause: { code, message: "secret URL and headers" },
    }))
    const messages = await events(await POST(request(input())))
    expect(messages[1]).toMatchObject({ code: "uncertain", message: expect.stringContaining(code) })
    expect(messages[1]).toMatchObject({ message: expect.stringMatching(/may have been billed.*retry.*manually/i) })
    expect(JSON.stringify(messages)).not.toContain("private transport details")
    expect(JSON.stringify(messages)).not.toContain("secret URL and headers")
    expect(JSON.stringify(messages)).not.toContain("nothing was sent")
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(summary(messages)).toMatchObject({ requests: 1, estimatedCredits: 20 })
  })

  it.each(["PRIVATE_TOKEN_ABC123", "ENOTFOUND secret", undefined])("drops arbitrary transport code %#", async (code) => {
    vi.mocked(fetch).mockRejectedValueOnce(Object.assign(new Error("private cause text"), { cause: { code } }))
    const messages = await events(await POST(request(input())))
    const failure = messages.find(event => event.type === "error")!
    expect(failure).toMatchObject({ code: "uncertain", message: expect.stringContaining("network") })
    expect(JSON.stringify(messages)).not.toContain("private cause text")
    if(code) expect(JSON.stringify(messages)).not.toContain(code)
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it("classifies a reset during a successful response body as uncertain, never malformed or free", async () => {
    const body = new ReadableStream({ start(controller) {
      controller.enqueue(new TextEncoder().encode('{"result":'))
      controller.error(Object.assign(new TypeError("private body failure"), { cause: { code: "ECONNRESET" } }))
    } })
    vi.mocked(fetch).mockResolvedValueOnce(new Response(body, { status: 200 }))
    const messages = await events(await POST(request(input())))
    expect(messages[1]).toMatchObject({ code: "uncertain", message: expect.stringContaining("ECONNRESET") })
    expect(JSON.stringify(messages)).not.toContain("private body failure")
    expect(summary(messages)).toMatchObject({ requests: 1, rowsFailed: 1, estimatedCredits: 20 })
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it("shares duplicate results through the table's row reducer and CSV/JSON export without another request", async () => {
    const csvRows = [
      { id: "original", data: { domain: "duplicate.example" } },
      { id: "duplicate", data: { domain: " duplicate.example " } },
      { id: "blank", data: { domain: "" } },
    ]
    const selected = [
      { id: "description", name: "Description", isPreset: false },
      { id: "industry", name: "Industry", isPreset: true },
      { id: "hq", name: "Headquarters", isPreset: false },
    ]
    const values = { description: "Fictional robotics", industry: "Robotics", hq: "Example City" }
    vi.mocked(fetch).mockResolvedValueOnce(success(values))
    const messages = await events(await POST(request(input({
      rows: csvRows.map(row => ({ id: row.id, identifier: row.data.domain })), fields: selected, max_requests: 1,
    }))))
    const results = messages.reduce((acc,event) => applyEnrichmentMessage(acc,event), new Map<string,EnrichmentResult>())
    expect(results.get("original")).toMatchObject({ status: "completed", enrichments: values })
    expect(results.get("duplicate")).toMatchObject({ status: "completed", enrichments: values })
    expect(results.get("blank")).toMatchObject({ status: "error", errorCode: "blank_identifier" })
    const exported = csvRows.map(row => exportRecord(row,"domain",selected,results.get(row.id)))
    expect(exported[1]).toEqual({ domain: " duplicate.example ", ...values })
    expect(JSON.parse(JSON.stringify(exported))[1]).toEqual(exported[1])
    const csv = convertToCSV(exported)
    expect(csv.match(/Fictional robotics/g)).toHaveLength(2)
    expect(csv.match(/Example City/g)).toHaveLength(2)
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(summary(messages)).toMatchObject({ requests: 1, rowsCompleted: 2, rowsFailed: 1, estimatedCredits: 20 })
  })

  it.each(["fetch", "body"])("times out %s after 90 seconds without retry", async (phase) => {
    vi.useFakeTimers()
    const pending = new Promise<Response>(() => {})
    const stalledBody = new ReadableStream({ start() {} })
    vi.mocked(fetch).mockImplementationOnce(() => phase === "fetch" ? pending : Promise.resolve(new Response(stalledBody)))
    const response = await POST(request(input()))
    const messagesPromise = events(response)
    await vi.advanceTimersByTimeAsync(89_999)
    expect(vi.getTimerCount()).toBe(1)
    await vi.advanceTimersByTimeAsync(1)
    const messages = await messagesPromise
    expect(messages[1]).toMatchObject({ code: "uncertain", message: expect.stringContaining("timed out") })
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(vi.mocked(fetch).mock.calls[0][1]?.signal?.aborted).toBe(true)
    expect(vi.getTimerCount()).toBe(0)
  })

  it.each([0, 2, 5])("enforces max_requests %i including caps smaller than the pool", async (max_requests) => {
    const messages = await events(await POST(request(input({ rows: rows(9), max_requests }))))
    expect(fetch).toHaveBeenCalledTimes(max_requests)
    expect(summary(messages)).toEqual({ requests: max_requests, estimatedCredits: max_requests * 20, rowsCompleted: max_requests, rowsFailed: 0, rowsNotStarted: 9 - max_requests, stoppedReason: "max_requests" })
    checkOrder(messages, rows(9).map(({ id }) => id))
  })

  it("does not mark a fully dispatched plan as capped", async () => {
    expect(summary(await events(await POST(request(input({ max_requests: 1 })))))).not.toHaveProperty("stoppedReason")
  })

  it("stops dispatch on request abort and reports in-flight results", async () => {
    const abort = new AbortController()
    const pending = deferred<Response>()
    vi.mocked(fetch).mockImplementation(async () => (await pending.promise).clone())
    const response = await POST(request(input({ rows: rows(8) }), abort.signal))
    expect(fetch).toHaveBeenCalledTimes(5)
    abort.abort()
    pending.resolve(success())
    const messages = await events(response)
    expect(fetch).toHaveBeenCalledTimes(5)
    expect(summary(messages)).toMatchObject({ rowsCompleted: 5, rowsNotStarted: 3, stoppedReason: "disconnected" })
    checkOrder(messages, rows(8).map(({ id }) => id))
  })

  it("never dispatches for an already aborted request", async () => {
    const abort = new AbortController()
    abort.abort()
    const messages = await events(await POST(request(input({ rows: rows(3) }), abort.signal)))
    expect(fetch).not.toHaveBeenCalled()
    expect(summary(messages)).toMatchObject({ requests: 0, rowsNotStarted: 3, stoppedReason: "disconnected" })
  })

  it("stops dispatch when the response reader cancels and lets paid requests finish", async () => {
    vi.useFakeTimers()
    const pending = deferred<Response>()
    vi.mocked(fetch).mockImplementation(async () => (await pending.promise).clone())
    const response = await POST(request(input({ rows: rows(8) })))
    await response.body!.cancel()
    pending.resolve(success())
    await flush()
    expect(fetch).toHaveBeenCalledTimes(5)
    expect(vi.getTimerCount()).toBe(0)
  })

  it("refills free worker slots without waiting for a batch and never exceeds five", async () => {
    const pending = Array.from({ length: 12 }, () => deferred<Response>())
    let active = 0
    let peak = 0
    let calls = 0
    vi.mocked(fetch).mockImplementation(async () => {
      active++
      peak = Math.max(peak, active)
      const response = await pending[calls++].promise
      active--
      return response
    })
    const response = await POST(request(input({ rows: rows(12) })))
    expect(calls).toBe(5)
    pending[1].resolve(success())
    await flush()
    expect(calls).toBe(6)
    for (const item of pending) item.resolve(success())
    const messages = await events(response)
    expect(peak).toBe(5)
    expect(calls).toBe(12)
    checkOrder(messages, rows(12).map(({ id }) => id))
  })

  it("handles missing identifiers and an empty rows array without sending requests", async () => {
    const messages = await events(await POST(request(input({ rows: [{ id: "blank" }] }))))
    expect(messages[1]).toMatchObject({ code: "blank_identifier" })
    expect(summary(messages)).toMatchObject({ rowsFailed: 1, requests: 0 })
    expect(summary(await events(await POST(request(input({ rows: [] })))))).toMatchObject({ requests: 0, rowsCompleted: 0 })
    expect(fetch).not.toHaveBeenCalled()
  })

  it.each([
    null, [], {}, input({ rows: null }), input({ rows: {} }), input({ rows: [null] }),
    input({ rows: [{ id: " " }] }), input({ rows: [{ id: 5 }] }), input({ rows: [{ id: "a", identifier: null }] }),
    input({ rows: [{ id: "a", identifier: 5 }] }), input({ fields: [] }), input({ fields: null }),
    input({ fields: Array.from({ length: 11 }, (_, i) => ({ id: `${i}`, name: "Field" })) }),
    input({ fields: [{ id: "a", name: "One" }, { id: "a", name: "Two" }] }),
    input({ fields: [null] }), input({ fields: [{ id: " " , name: "Field" }] }),
    input({ fields: [{ id: 1, name: "Field" }] }), input({ fields: [{ id: "a", name: 1 }] }),
    input({ max_requests: -1 }), input({ max_requests: 1.5 }), input({ max_requests: "1" }), input({ max_requests: null }),
    input({ api_key: 123 }),
  ])("returns 400 JSON before streaming for invalid body %#", async (body) => {
    const response = await POST(request(body))
    expect(response.status).toBe(400)
    expect(response.headers.get("content-type")).toContain("application/json")
    expect(await response.json()).toEqual({ error: expect.any(String) })
    expect(fetch).not.toHaveBeenCalled()
  })

  it("stops dispatch when enqueue fails", async () => {
    vi.spyOn(ReadableStreamDefaultController.prototype, "enqueue").mockImplementationOnce(() => {
      throw new TypeError("Reader disconnected")
    })
    const response = await POST(request(input({ rows: rows(8) })))
    await response.text()
    expect(fetch).not.toHaveBeenCalled()
  })

  it("keeps server key fallback and body key precedence", async () => {
    vi.resetModules()
    vi.stubEnv("OLOSTEP_API_KEY", "fictional-server-placeholder")
    try {
      const { POST: isolatedPost } = await import("@/app/api/enrich/route")
      await events(await isolatedPost(request(input({ api_key: "" }))))
      await events(await isolatedPost(request(input())))
      expect(vi.mocked(fetch).mock.calls.map(([, options]) => options?.headers)).toEqual([
        { Authorization: "Bearer fictional-server-placeholder", "Content-Type": "application/json" },
        { Authorization: "Bearer fictional-test-placeholder", "Content-Type": "application/json" },
      ])
    } finally { vi.unstubAllEnvs() }
  })

  it("returns the existing missing-key 400 response", async () => {
    vi.resetModules()
    vi.stubEnv("OLOSTEP_API_KEY", "")
    try {
      const { POST: isolatedPost } = await import("@/app/api/enrich/route")
      const response = await isolatedPost(request(input({ api_key: "" })))
      expect(response.status).toBe(400)
      expect(await response.json()).toEqual({ error: "API key required" })
      expect(fetch).not.toHaveBeenCalled()
    } finally { vi.unstubAllEnvs() }
  })

  it("returns 400 for invalid JSON", async () => {
    const response = await POST(new Request("http://enrichment.example/api/enrich", { method: "POST", body: "{" }))
    expect(response.status).toBe(400)
    expect(fetch).not.toHaveBeenCalled()
  })
})
