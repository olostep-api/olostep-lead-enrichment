import Papa from "papaparse"
import { formatValue } from "@/lib/utils/values"

export interface ParsedCSV {
  headers: string[]
  rows: Array<Record<string, string>>
}

export function parseCSV(file: File): Promise<ParsedCSV> {
  return new Promise((resolve, reject) => {
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        if (results.errors.length > 0) {
          reject(new Error("Failed to parse CSV"))
          return
        }

        const headers = results.meta.fields || []
        const rows = results.data as Array<Record<string, string>>

        resolve({ headers, rows })
      },
      error: (error) => {
        reject(new Error(`CSV parsing error: ${error.message}`))
      },
    })
  })
}

export function detectIdentifierColumn(headers: string[]): string | null {
  const identifierPatterns = ["email", "url", "website", "domain", "company", "name"]

  for (const header of headers) {
    const lowerHeader = header.toLowerCase()
    if (identifierPatterns.some((pattern) => lowerHeader.includes(pattern))) {
      return header
    }
  }

  return headers[0] || null
}

export function convertToCSV(data: Array<Record<string, any>>): string {
  if (data.length === 0) return ""

  const headers = Object.keys(data[0])
  const rows = data.map((row) =>
    headers
      .map((header) => {
        const value = row[header]
        const stringValue = formatValue(value)
        return `"${stringValue.replace(/"/g, '""')}"`
      })
      .join(","),
  )

  return [headers.map((h) => `"${h}"`).join(","), ...rows].join("\n")
}

export function downloadCSV(data: Array<Record<string, any>>, filename: string) {
  const csv = convertToCSV(data)
  const blob = new Blob([csv], { type: "text/csv" })
  const url = window.URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  a.click()
  window.URL.revokeObjectURL(url)
}
