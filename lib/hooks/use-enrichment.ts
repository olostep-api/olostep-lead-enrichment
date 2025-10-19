"use client"

import { useState, useCallback } from "react"
import type { EnrichmentState, EnrichmentField, CSVRow, SSEMessage } from "@/lib/types"

const PRESET_FIELDS: EnrichmentField[] = [
  { id: "company_name", name: "Company Name", isPreset: true },
  { id: "company_description", name: "Company Description", isPreset: true },
  { id: "industry", name: "Industry", isPreset: true },
  { id: "employee_count", name: "Employee Count", isPreset: true },
  { id: "ceo_name", name: "CEO Name", isPreset: true },
  { id: "founded_year", name: "Founded Year", isPreset: true },
  { id: "revenue", name: "Revenue", isPreset: true },
  { id: "website", name: "Website", isPreset: true },
]

export function useEnrichment() {
  const [state, setState] = useState<EnrichmentState & { geminiKey: string }>({
    step: "upload",
    csvData: [],
    selectedColumn: null,
    fields: [],
    results: new Map(),
    isProcessing: false,
    apiKey: "",
    geminiKey: "",
  })

  const setCSVData = useCallback((csvData: CSVRow[], olostepKey: string, geminiKey: string) => {
    setState((prev) => ({ ...prev, csvData, step: "configure", apiKey: olostepKey, geminiKey }))
  }, [])

  const setSelectedColumn = useCallback((column: string) => {
    setState((prev) => ({ ...prev, selectedColumn: column, step: "fields" }))
  }, [])

  const addField = useCallback((field: EnrichmentField) => {
    setState((prev) => {
      if (prev.fields.length >= 10) return prev
      if (prev.fields.some((f) => f.id === field.id)) return prev
      return { ...prev, fields: [...prev.fields, field] }
    })
  }, [])

  const removeField = useCallback((fieldId: string) => {
    setState((prev) => ({
      ...prev,
      fields: prev.fields.filter((f) => f.id !== fieldId),
    }))
  }, [])

  const startEnrichment = useCallback(() => {
    setState((prev) => ({ ...prev, step: "enrichment", isProcessing: true }))
  }, [])

  const updateResult = useCallback((message: SSEMessage) => {
    setState((prev) => {
      const newResults = new Map(prev.results)

      if (message.rowId) {
        const existing = newResults.get(message.rowId) || {
          rowId: message.rowId,
          enrichments: {},
          status: "pending" as const,
        }

        if (message.type === "result" && message.enrichments) {
          existing.enrichments = { ...existing.enrichments, ...message.enrichments }
          existing.status = "completed"
        } else if (message.type === "field_complete" && message.fieldName) {
          existing.status = "processing"
        } else if (message.type === "processing") {
          existing.status = "processing"
        } else if (message.type === "error") {
          existing.status = "error"
          existing.error = message.error
        }

        newResults.set(message.rowId, { ...existing })
      }

      // Force new object to trigger re-render
      return { ...prev, results: newResults }
    })
  }, [])

  const completeEnrichment = useCallback(() => {
    setState((prev) => ({ ...prev, isProcessing: false, step: "complete" }))
  }, [])

  return {
    state,
    setCSVData,
    setSelectedColumn,
    addField,
    removeField,
    startEnrichment,
    updateResult,
    completeEnrichment,
    presetFields: PRESET_FIELDS,
  }
}