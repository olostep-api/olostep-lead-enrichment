import { NextResponse } from "next/server"
import { generateText } from "ai"
import { createGoogleGenerativeAI } from "@ai-sdk/google"

export const runtime = "nodejs"
export const maxDuration = 30
export const dynamic = "force-dynamic"

export async function POST(request: Request) {
  try {
    const { naturalLanguage, geminiKey } = await request.json()

    console.log("[Generate Field] Has geminiKey:", !!geminiKey)

    if (!naturalLanguage?.trim()) {
      return NextResponse.json({ error: "Input required" }, { status: 400 })
    }

    if (!geminiKey?.trim()) {
      console.error("[Generate Field] Gemini key missing")
      return NextResponse.json({ error: "Gemini API key required" }, { status: 400 })
    }

    const prompt = `Generate a clean, professional column name from this description:
"${naturalLanguage}"

Rules:
- Return ONLY the column name
- Use Title Case (e.g., "Company Name")
- 2-4 words max
- No special characters

Examples:
"ceo's name" → CEO Name
"how many employees" → Employee Count

Now generate:`

    // Create provider with API key
    const google = createGoogleGenerativeAI({
      apiKey: geminiKey,
    })

    const { text } = await generateText({
      model: google("gemini-2.0-flash-lite"),
      prompt,
    })

    const fieldName = text.trim()

    return NextResponse.json({ fieldName })
  } catch (error: any) {
    console.error("[Generate Field] Error:", error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}