"use client"

import { useState, useCallback } from "react"
import type { EnrichmentState, EnrichmentField, CSVRow, SSEMessage } from "@/lib/types"
import { applyEnrichmentMessage, finalizeUnresolved } from "@/lib/hooks/enrichment-reducer"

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
    setState((prev) => ({ ...prev, results: applyEnrichmentMessage(prev.results, message) }))
  }, [])

  /** Closes rows of the run that never ended (stream cut, request failed) as errors, so they can be retried. */
  const finalizeRows = useCallback((rowIds: string[], code: "uncertain" | "not_started") => {
    setState((prev) => ({ ...prev, results: finalizeUnresolved(prev.results, rowIds, code) }))
  }, [])

  /** Manual retry: put the given rows back to pending before the page sends them again. */
  const prepareRetry = useCallback((rowIds: string[]) => {
    setState((prev) => {
      const results = new Map(prev.results)
      for (const rowId of rowIds) results.set(rowId, { rowId, enrichments: {}, status: "pending" })
      return { ...prev, results, step: "enrichment", isProcessing: true }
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
    prepareRetry,
    finalizeRows,
    completeEnrichment,
    presetFields: PRESET_FIELDS,
  }
}