import { afterEach, describe, expect, it, vi } from "vitest"
import { POST } from "@/app/api/enrich/route"
import { CREDITS_PER_REQUEST, estimateCredits } from "@/lib/enrichment/contract"

/**
 * Before/after comparison on mocked Answers (no network). The "before" numbers were measured on the upstream
 * route at 91c890d with the same scenarios and fault model (see the PR description); this file pins the "after"
 * behaviour so the savings cannot regress.
 */
const FIELDS = [
  ["ceo_name", "CEO Name"], ["industry", "Industry"], ["founded_year", "Founded Year"], ["employee_count", "Employee Count"],
  ["revenue", "Revenue"], ["website", "Website"], ["company_description", "Company Description"], ["company_name", "Company Name"],
].map(([id, name]) => ({ id: id!, name: name! }))

const rows = (n: number, sharing: number) =>
  Array.from({ length: n }, (_, i) => ({ id: `r${i}`, identifier: i < sharing ? "acme.example" : `company-${i}.example` }))

async function run(input: { rows: { id: string; identifier: string }[]; fields: typeof FIELDS }, faultEvery = 0, latencyMs = 200) {
  vi.useFakeTimers()
  let calls = 0
  let active = 0
  let maxActive = 0
  const seen: string[] = []
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
    calls++
    active++
    maxActive = Math.max(maxActive, active)
    const body = JSON.parse(String(init.body))
    seen.push(body.task)
    const index = seen.length - 1 // captured at dispatch time, before other workers push
    await new Promise((resolve) => setTimeout(resolve, latencyMs))
    active--
    // Fault model: every Nth distinct request fails (alternating 503 and a dropped connection).
    if (faultEvery && index % faultEvery === 0) {
      if ((index / faultEvery) % 2 === 0) return new Response("upstream", { status: 503 })
      throw new TypeError("fetch failed")
    }
    const content = Object.fromEntries(Object.keys(body.json).map((id) => [id, "value"]))
    return new Response(JSON.stringify({ result: { json_content: JSON.stringify(content) } }), { status: 200 })
  }))
  const started = Date.now()
  const response = await POST(new Request("http://local/api/enrich", { method: "POST", body: JSON.stringify({ ...input, api_key: "mock-key-not-real" }) }))
  const textPromise = response.text()
  await vi.runAllTimersAsync()
  const text = await textPromise
  const elapsed = Date.now() - started
  vi.useRealTimers()
  const events = text.split("\n\n").filter(Boolean).map((chunk) => JSON.parse(chunk.slice(6)))
  const summary = events.find((event) => event.type === "complete").summary
  return { calls, maxActive, elapsed, summary }
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe("credit usage after the optimisation (mocked Answers, 200 ms each)", () => {
  // [label, rows, rows sharing one identifier, fields, fault every Nth request, upstream requests measured at 91c890d]
  const cases = [
    ["25 rows (6 share an identifier), 4 fields", 25, 6, 4, 0, 100],
    ["same, 20% of requests fail once", 25, 6, 4, 5, 116],
    ["100 rows, 8 fields", 100, 0, 8, 0, 800],
    ["same, 20% of requests fail once", 100, 0, 8, 5, 960],
  ] as const

  it.each(cases)("%s", async (label, n, sharing, fieldCount, faultEvery, before) => {
    const input = { rows: rows(n, sharing), fields: FIELDS.slice(0, fieldCount) }
    const result = await run(input, faultEvery)
    const estimate = estimateCredits(input.rows)
    // One request per unique identifier, never more, whatever the faults.
    expect(result.calls).toBe(estimate.requests)
    expect(result.summary.requests).toBe(result.calls)
    expect(result.summary.estimatedCredits).toBe(result.calls * CREDITS_PER_REQUEST)
    expect(result.maxActive).toBeLessThanOrEqual(5)
    // No retries: every failed request fails its rows, and they stay retryable by hand.
    const failedRequests = faultEvery ? Math.ceil(estimate.requests / faultEvery) : 0
    expect(result.summary.rowsFailed).toBeGreaterThanOrEqual(failedRequests)
    console.log(JSON.stringify({ label, before_requests: before, after_requests: result.calls, reduction: `${(before / result.calls).toFixed(1)}x`, after_credits_est: result.calls * CREDITS_PER_REQUEST, rows_failed: result.summary.rowsFailed, mocked_elapsed_ms: result.elapsed }))
  })
})
