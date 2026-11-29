import type { RunSummary } from "@/lib/enrichment/contract"
import type { SSEMessage } from "@/lib/types"

/**
 * Reads the enrichment event stream.
 * - Row events (processing, field_complete, result, and errors that carry a rowId) go to `onMessage`, so a
 *   failed row is shown as failed instead of disappearing into the console.
 * - A run-level error (no rowId) goes to `onError`.
 * - `onComplete` is called exactly once, also when the stream breaks or ends without a `complete` event, so the
 *   page never stays in the processing state.
 */
export async function handleSSEStream(
  response: Response,
  onMessage: (message: SSEMessage) => void,
  onError: (error: string) => void,
  onComplete: (summary?: RunSummary) => void,
) {
  let completed = false
  const complete = (summary?: RunSummary) => {
    if (completed) return
    completed = true
    onComplete(summary)
  }

  if (!response.body) {
    onError("No response body")
    complete()
    return
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ""

  const handleLine = (line: string) => {
    if (!line.startsWith("data: ")) return
    let message: SSEMessage
    try {
      message = JSON.parse(line.slice(6)) as SSEMessage
    } catch {
      console.error("Failed to parse an enrichment event")
      return
    }
    if (message.type === "complete") complete(message.summary)
    else if (message.type === "error" && !message.rowId) onError(message.error || message.message || "Unknown error")
    else onMessage(message)
  }

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split("\n")
      buffer = lines.pop() || ""
      lines.forEach(handleLine)
    }
    buffer += decoder.decode()
    if (buffer) handleLine(buffer)
    if (!completed) onError("The enrichment stream ended before the run completed")
  } catch (error) {
    onError(error instanceof Error ? error.message : "Stream error")
  } finally {
    reader.releaseLock()
    complete()
  }
}
