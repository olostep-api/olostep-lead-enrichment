import { describe, expect, it } from "vitest"
import { CREDITS_PER_REQUEST, estimateCredits, identifierKey, planRequests, refusedBeforeDispatch } from "@/lib/enrichment/contract"

describe("request plan", () => {
  it("deduplicates by exact text after trimming, never by case or URL shape", () => {
    expect(identifierKey("  acme.example ")).toBe("acme.example")
    expect(identifierKey("Acme.example")).not.toBe(identifierKey("acme.example"))
    expect(identifierKey("https://acme.example/a")).not.toBe(identifierKey("https://acme.example/b"))
    expect(identifierKey("   ")).toBeNull()
    expect(identifierKey(undefined)).toBeNull()
  })

  it("groups rows that share an identifier and keeps first-seen order", () => {
    const plan = planRequests([
      { id: "r1", identifier: "beta.example" },
      { id: "r2", identifier: "acme.example" },
      { id: "r3", identifier: " beta.example" },
      { id: "r4", identifier: "" },
    ])
    expect(plan.groups).toEqual([
      { identifier: "beta.example", rowIds: ["r1", "r3"] },
      { identifier: "acme.example", rowIds: ["r2"] },
    ])
    expect(plan.blankRowIds).toEqual(["r4"])
  })

  it("estimates one request per unique identifier, whatever the number of fields", () => {
    const rows = Array.from({ length: 25 }, (_, i) => ({ id: `r${i}`, identifier: i < 6 ? "acme.example" : `c${i}.example` }))
    expect(estimateCredits(rows)).toEqual({ rows: 25, requests: 20, duplicateRows: 5, blankRows: 0, credits: 20 * CREDITS_PER_REQUEST })
    expect(estimateCredits(rows, 7).requests).toBe(7)
    expect(estimateCredits(rows, 0).credits).toBe(0)
  })
})

describe("failed start classification", () => {
  it("treats only the route's own 400 refusal as 'nothing was sent'", () => {
    expect(refusedBeforeDispatch(400)).toBe(true)
    for (const status of [401, 429, 500, 502, 503, 504]) expect(refusedBeforeDispatch(status)).toBe(false)
  })
})
