import { NextResponse } from "next/server"

export const runtime = "nodejs"
export const maxDuration = 300
export const dynamic = "force-dynamic"

const OLOSTEP_API_KEY = process.env.OLOSTEP_API_KEY

interface EnrichRequest {
  rows: Array<{ id: string; identifier: string }>
  fields: Array<{ id: string; name: string }>
  api_key?: string
}

async function fetchWithRetry(url: string, options: RequestInit, maxRetries = 3): Promise<Response> {
  let lastError: Error | null = null

  for (let i = 0; i < maxRetries; i++) {
    try {
      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), 90000) // 90s timeout

      const response = await fetch(url, {
        ...options,
        signal: controller.signal,
      })

      clearTimeout(timeoutId)

      if (response.ok) return response

      // Retry on 429 (rate limit) or 5xx errors
      if ((response.status === 429 || response.status >= 500) && i < maxRetries - 1) {
        const delay = Math.pow(2, i) * 1000
        await new Promise((resolve) => setTimeout(resolve, delay))
        continue
      }

      return response
    } catch (error: any) {
      lastError = error
      
      if (i < maxRetries - 1) {
        const delay = Math.pow(2, i) * 1000
        await new Promise((resolve) => setTimeout(resolve, delay))
        continue
      }
    }
  }

  throw lastError || new Error("Max retries exceeded")
}

export async function POST(request: Request) {
  try {
    const { rows, fields, api_key }: EnrichRequest = await request.json()
    const apiKey = api_key || OLOSTEP_API_KEY

    if (!apiKey) {
      return NextResponse.json({ error: "API key required" }, { status: 400 })
    }

    const encoder = new TextEncoder()
    const stream = new ReadableStream({
      async start(controller) {
        try {
          const MAX_CONCURRENT = 20 // Increased from 5 to 20
          
          const enrichmentsMap = new Map<string, Record<string, any>>()
          const completedFieldsMap = new Map<string, Set<string>>()
          let isClosed = false

          // Initialize maps for all rows
          rows.forEach((row) => {
            enrichmentsMap.set(row.id, {})
            completedFieldsMap.set(row.id, new Set())
          })

          // Create all API call tasks upfront
          const allTasks = rows.flatMap((row) =>
            fields.map((field) => ({
              row,
              field,
            }))
          )

          console.log(`Processing ${allTasks.length} total tasks with concurrency ${MAX_CONCURRENT}`)

          // Send initial processing messages
          rows.forEach((row) => {
            if (!isClosed) {
              try {
                controller.enqueue(
                  encoder.encode(
                    `data: ${JSON.stringify({
                      type: "processing",
                      rowId: row.id,
                      message: `Starting enrichment for ${row.identifier}`,
                    })}\n\n`,
                  ),
                )
              } catch (e) {
                isClosed = true
              }
            }
          })

          // Process tasks in batches with concurrency limit
          for (let i = 0; i < allTasks.length; i += MAX_CONCURRENT) {
            const batch = allTasks.slice(i, i + MAX_CONCURRENT)
            const batchNum = Math.floor(i / MAX_CONCURRENT) + 1
            const totalBatches = Math.ceil(allTasks.length / MAX_CONCURRENT)

            console.log(`Processing batch ${batchNum}/${totalBatches} (${batch.length} tasks)`)

            await Promise.all(
              batch.map(async ({ row, field }) => {
                try {
                  const task = `What is the ${field.name} for ${row.identifier}?`

                  console.log(`Fetching ${field.name} for ${row.identifier}`)

                  const response = await fetchWithRetry(
                    "https://api.olostep.com/v1/answers",
                    {
                      method: "POST",
                      headers: {
                        Authorization: `Bearer ${apiKey}`,
                        "Content-Type": "application/json",
                      },
                      body: JSON.stringify({
                        task,
                        json: { [field.id]: field.name },
                      }),
                    },
                    3,
                  )

                  if (!response.ok) {
                    console.error(`API error for ${field.name} on ${row.identifier}: ${response.status}`)
                    const enrichments = enrichmentsMap.get(row.id)!
                    enrichments[field.id] = null
                    completedFieldsMap.get(row.id)!.add(field.id)
                  } else {
                    const data = await response.json()

                    if (data.result?.json_content) {
                      const jsonData = JSON.parse(data.result.json_content)
                      const enrichments = enrichmentsMap.get(row.id)!
                      enrichments[field.id] = jsonData[field.id] || null
                      completedFieldsMap.get(row.id)!.add(field.id)

                      console.log(`✓ Got ${field.name} for ${row.identifier}`)

                      if (jsonData[field.id] && !isClosed) {
                        try {
                          controller.enqueue(
                            encoder.encode(
                              `data: ${JSON.stringify({
                                type: "field_complete",
                                rowId: row.id,
                                fieldName: field.name,
                                message: `Found ${field.name}: ${String(jsonData[field.id]).substring(0, 50)}`,
                              })}\n\n`,
                            ),
                          )
                        } catch (e) {
                          isClosed = true
                        }
                      }
                    } else {
                      const enrichments = enrichmentsMap.get(row.id)!
                      enrichments[field.id] = null
                      completedFieldsMap.get(row.id)!.add(field.id)
                    }
                  }

                  // Check if all fields for this row are complete
                  const completedFields = completedFieldsMap.get(row.id)!
                  if (completedFields.size === fields.length && !isClosed) {
                    const enrichments = enrichmentsMap.get(row.id)!
                    try {
                      controller.enqueue(
                        encoder.encode(
                          `data: ${JSON.stringify({
                            type: "result",
                            rowId: row.id,
                            enrichments,
                            message: `Completed enrichment for ${row.identifier}`,
                          })}\n\n`,
                        ),
                      )
                    } catch (e) {
                      isClosed = true
                    }
                  }
                } catch (error: any) {
                  console.error(`Fatal error for ${field.name} on ${row.identifier}:`, error.message)
                  const enrichments = enrichmentsMap.get(row.id)!
                  enrichments[field.id] = null
                  completedFieldsMap.get(row.id)!.add(field.id)

                  // Send error notification
                  if (!isClosed) {
                    try {
                      controller.enqueue(
                        encoder.encode(
                          `data: ${JSON.stringify({
                            type: "error",
                            rowId: row.id,
                            fieldName: field.name,
                            message: `Failed to fetch ${field.name}: ${error.message}`,
                          })}\n\n`,
                        ),
                      )
                    } catch (e) {
                      isClosed = true
                    }
                  }

                  // Still check if row is complete
                  const completedFields = completedFieldsMap.get(row.id)!
                  if (completedFields.size === fields.length && !isClosed) {
                    const enrichments = enrichmentsMap.get(row.id)!
                    try {
                      controller.enqueue(
                        encoder.encode(
                          `data: ${JSON.stringify({
                            type: "result",
                            rowId: row.id,
                            enrichments,
                            message: `Completed enrichment for ${row.identifier}`,
                          })}\n\n`,
                        ),
                      )
                    } catch (e) {
                      isClosed = true
                    }
                  }
                }
              }),
            )

            // No delay between batches - removed the 500ms wait
          }

          console.log("All batches completed")
          if (!isClosed) {
            try {
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "complete" })}\n\n`))
            } catch (e) {
              console.log("Controller already closed on complete")
            }
          }
        } catch (error: any) {
          console.error("Fatal stream error:", error)
          try {
            controller.enqueue(
              encoder.encode(
                `data: ${JSON.stringify({
                  type: "error",
                  error: error.message,
                })}\n\n`,
              ),
            )
          } catch (e) {
            console.log("Controller already closed on error")
          }
        } finally {
          try {
            controller.close()
          } catch (e) {
            // Already closed
          }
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
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}