import { NextResponse } from "next/server"
import { generateText } from "ai"
import { createGoogleGenerativeAI } from "@ai-sdk/google"

export const runtime = "nodejs"
export const maxDuration = 60
export const dynamic = "force-dynamic"

interface ChatRequest {
  message: string
  geminiKey: string
  enrichmentData: {
    totalRows: number
    processedRows: number
    fields: string[]
    sampleData: any[]
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json()
    console.log("[Chat API] Request body keys:", Object.keys(body))
    console.log("[Chat API] Has geminiKey:", !!body.geminiKey)
    console.log("[Chat API] geminiKey length:", body.geminiKey?.length)
    
    const { message, geminiKey, enrichmentData }: ChatRequest = body

    if (!message || !message.trim()) {
      return NextResponse.json({ error: "Message required" }, { status: 400 })
    }

    if (!geminiKey || !geminiKey.trim()) {
      console.error("[Chat API] Gemini key missing or empty")
      return NextResponse.json({ error: "Gemini API key required" }, { status: 400 })
    }

    const context = `You are a helpful AI assistant analyzing data enrichment results.

Current enrichment status:
- Total rows: ${enrichmentData.totalRows}
- Processed rows: ${enrichmentData.processedRows}
- Fields being enriched: ${enrichmentData.fields.join(", ")}

Sample enriched data (first few rows):
${JSON.stringify(enrichmentData.sampleData, null, 2)}

User question: ${message}

Provide a concise, helpful answer based on the enrichment data.`

    const encoder = new TextEncoder()
    const stream = new ReadableStream({
      async start(controller) {
        try {
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({
                type: "status",
                message: "Analyzing...",
              })}\n\n`,
            ),
          )

          console.log("[Chat API] Calling Gemini with key length:", geminiKey.length)

          // Create provider with API key
          const google = createGoogleGenerativeAI({
            apiKey: geminiKey,
          })

          const { text } = await generateText({
            model: google("gemini-2.0-flash-lite"),
            prompt: context,
          })

          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({
                type: "response",
                message: text,
              })}\n\n`,
            ),
          )

          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({
                type: "complete",
              })}\n\n`,
            ),
          )
        } catch (error: any) {
          console.error("[Chat API] Generation error:", error)
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({
                type: "error",
                message: "Failed to process question: " + error.message,
              })}\n\n`,
            ),
          )

          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({
                type: "complete",
              })}\n\n`,
            ),
          )
        } finally {
          controller.close()
        }
      },
    })

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    })
  } catch (error: any) {
    console.error("[Chat API] Route error:", error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}