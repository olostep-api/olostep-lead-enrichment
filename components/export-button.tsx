"use client"

import { Download, Loader2 } from "lucide-react"
import { useState } from "react"
import { downloadCSV } from "@/lib/utils/csv-parser"
import type { CSVRow, EnrichmentField, EnrichmentResult } from "@/lib/types"

interface ExportButtonProps {
  csvData: CSVRow[]
  fields: EnrichmentField[]
  selectedColumn: string
  results: Map<string, EnrichmentResult>
  isProcessing: boolean
}

export function ExportButton({ csvData, fields, selectedColumn, results, isProcessing }: ExportButtonProps) {
  const [isExporting, setIsExporting] = useState(false)

  const handleExportCSV = async () => {
    setIsExporting(true)
    try {
      const exportData = csvData.map((row) => {
        const result = results.get(row.id)
        return {
          [selectedColumn]: row.data[selectedColumn],
          ...result?.enrichments,
        }
      })

      downloadCSV(exportData, `enriched-data-${new Date().toISOString().split("T")[0]}.csv`)
    } finally {
      setIsExporting(false)
    }
  }

  const handleExportJSON = async () => {
    setIsExporting(true)
    try {
      const exportData = csvData.map((row) => {
        const result = results.get(row.id)
        return {
          [selectedColumn]: row.data[selectedColumn],
          ...result?.enrichments,
        }
      })

      const json = JSON.stringify(exportData, null, 2)
      const blob = new Blob([json], { type: "application/json" })
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = `enriched-data-${new Date().toISOString().split("T")[0]}.json`
      a.click()
      window.URL.revokeObjectURL(url)
    } finally {
      setIsExporting(false)
    }
  }

  const completedCount = Array.from(results.values()).filter((r) => r.status === "completed").length

  return (
    <div className="flex gap-2">
      <button
        onClick={handleExportCSV}
        disabled={completedCount === 0 || isProcessing || isExporting}
        className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-sm font-medium"
      >
        {isExporting ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            Exporting...
          </>
        ) : (
          <>
            <Download className="w-4 h-4" />
            Export CSV
          </>
        )}
      </button>
      <button
        onClick={handleExportJSON}
        disabled={completedCount === 0 || isProcessing || isExporting}
        className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-sm font-medium"
      >
        {isExporting ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            Exporting...
          </>
        ) : (
          <>
            <Download className="w-4 h-4" />
            Export JSON
          </>
        )}
      </button>
    </div>
  )
}
