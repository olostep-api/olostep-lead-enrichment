import type { SSEMessage } from "@/lib/types"

export async function handleSSEStream(
  response: Response,
  onMessage: (message: SSEMessage) => void,
  onError: (error: string) => void,
  onComplete: () => void,
) {
  if (!response.body) {
    onError("No response body")
    return
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ""

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break

      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split("\n")
      buffer = lines.pop() || ""

      for (const line of lines) {
        if (line.startsWith("data: ")) {
          try {
            const message = JSON.parse(line.slice(6)) as SSEMessage

            if (message.type === "complete") {
              onComplete()
            } else if (message.type === "error") {
              onError(message.error || "Unknown error")
            } else {
              onMessage(message)
            }
          } catch (e) {
            console.error("Failed to parse SSE message:", e)
          }
        }
      }
    }
  } catch (error) {
    onError(error instanceof Error ? error.message : "Stream error")
  } finally {
    reader.releaseLock()
  }
}
