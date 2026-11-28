import type { EnrichFieldInput, RowErrorCode, RunSummary } from "./contract"

type Outcome =
  | { enrichments: Record<string, unknown> }
  | { code: RowErrorCode; message: string; stoppedReason?: RunSummary["stoppedReason"] }

const UNCERTAIN = "The request may have been billed. You can retry it manually."

/** One paid attempt, with a deadline covering both fetch and the response body. */
export async function requestAnswers(identifier: string, fields: EnrichFieldInput[], apiKey: string): Promise<Outcome> {
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error("Answers deadline exceeded"))
      controller.abort()
    }, 90_000)
  })

  try {
    return await Promise.race([deadline, (async (): Promise<Outcome> => {
      const response = await fetch("https://api.olostep.com/v1/answers", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          task: `Find the following fields for ${identifier}. Return values keyed by field id:\n${fields.map((field) => `${field.id}: ${field.name}`).join("\n")}`,
          json: Object.fromEntries(fields.map((field) => [field.id, field.name])),
        }),
      })
      if (!response.ok) {
        const stoppedReason = response.status === 401 || response.status === 403 ? "unauthorized"
          : response.status === 402 ? "payment_required"
          : response.status === 429 ? "rate_limited" : undefined
        return response.status >= 500
          ? { code: "uncertain", message: UNCERTAIN }
          : { code: "rejected", message: `Answers rejected the request (HTTP ${response.status}).`, stoppedReason }
      }
      try {
        const data = await response.json()
        const content: unknown = JSON.parse(data.result.json_content)
        if (content === null || typeof content !== "object" || Array.isArray(content)) throw new Error("Expected object")
        return {
          enrichments: Object.fromEntries(fields.map(({ id }) => [
            id, Object.prototype.hasOwnProperty.call(content, id) ? (content as Record<string, unknown>)[id] : null,
          ])),
        }
      } catch {
        return { code: "malformed", message: "Answers returned an unreadable result; treat this request as billed." }
      }
    })()])
  } catch {
    return { code: "uncertain", message: UNCERTAIN }
  } finally {
    clearTimeout(timer)
  }
}
