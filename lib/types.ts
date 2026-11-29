// Core types for the enrichment app
import type { RowErrorCode, RunSummary } from "@/lib/enrichment/contract"

export interface CSVRow {
  id: string
  data: Record<string, string>
}

export interface EnrichmentField {
  id: string
  name: string
  isPreset: boolean
}

export interface EnrichmentResult {
  rowId: string
  enrichments: Record<string, any>
  status: "pending" | "processing" | "completed" | "error"
  error?: string
  /** Why the row failed; `uncertain` means the request may have been billed. */
  errorCode?: RowErrorCode
}

export interface EnrichmentState {
  step: "upload" | "configure" | "fields" | "enrichment" | "complete"
  csvData: CSVRow[]
  selectedColumn: string | null
  fields: EnrichmentField[]
  results: Map<string, EnrichmentResult>
  isProcessing: boolean
  apiKey: string
}

export interface SSEMessage {
  type: "processing" | "field_complete" | "result" | "complete" | "error"
  rowId?: string
  fieldName?: string
  enrichments?: Record<string, any>
  message?: string
  error?: string
  /** Row-level errors only. */
  code?: RowErrorCode
  /** `complete` only. */
  summary?: RunSummary
}

export interface ChatMessage {
  id: string
  role: "user" | "assistant"
  content: string
  timestamp: Date
}

export interface ActivityLog {
  rowId: string
  events: Array<{
    timestamp: Date
    type: "processing" | "field_complete" | "completed" | "error"
    message: string
    fieldName?: string
  }>
}

export type ActivityLogType = ActivityLog
