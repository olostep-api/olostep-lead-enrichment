"use client"

import { useState } from "react"
import { formatValue, hasValue } from "@/lib/utils/values"
import { Loader2, Check, AlertCircle, X, Eye } from "lucide-react"
import type { CSVRow, EnrichmentField, EnrichmentResult } from "@/lib/types"

interface EnrichmentTableProps {
  csvData: CSVRow[]
  fields: EnrichmentField[]
  selectedColumn: string
  results: Map<string, EnrichmentResult>
  isProcessing: boolean
}

// Modal Component
function DetailsModal({ 
  row, 
  fields, 
  selectedColumn, 
  result, 
  onClose 
}: { 
  row: CSVRow
  fields: EnrichmentField[]
  selectedColumn: string
  result: EnrichmentResult | undefined
  onClose: () => void
}) {
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div className="bg-white rounded-lg max-w-md w-full mx-4 overflow-hidden" onClick={(e) => e.stopPropagation()}>
        {/* Modal Header */}
        <div className="px-6 py-4 flex items-center justify-between border-b border-gray-200">
          <h2 className="text-xl font-bold text-gray-900">Row Details</h2>
          <button
            onClick={onClose}
            className="p-1 hover:bg-gray-100 rounded transition-colors"
          >
            <X className="w-5 h-5 text-gray-600" />
          </button>
        </div>

        {/* Identifier */}
        <div className="px-6 py-3 bg-gray-50 border-b border-gray-200">
          <p className="text-sm font-medium text-gray-700">Identifier</p>
          <p className="text-sm text-gray-900 mt-0.5">{row.data[selectedColumn]}</p>
        </div>

        {/* Modal Content */}
        <div className="overflow-y-auto max-h-[60vh] px-6 py-4">
          <div className="space-y-4">
            {/* Error Message */}
            {result?.error && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
                <p className="text-sm text-red-700">{result.error}</p>
              </div>
            )}

            {/* Enrichment Fields */}
            {fields.map((field) => (
              <div key={field.id} className="space-y-2">
                <label className="block text-sm font-medium text-gray-700">
                  {field.name}
                </label>
                <div className="w-full px-4 py-2 border border-gray-300 rounded-lg bg-gray-50 text-sm text-gray-900 break-words">
                  {hasValue(result?.enrichments?.[field.id]) ? (
                    formatValue(result?.enrichments?.[field.id])
                  ) : (
                    <span className="text-gray-400 italic">No data</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 border-t border-gray-200 flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 font-medium hover:bg-gray-50 rounded-lg transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={onClose}
            className="flex-1 px-4 py-2 bg-[#645bff] text-white font-medium hover:bg-[#4d44cc] rounded-lg transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  )
}

export function EnrichmentTable({ csvData, fields, selectedColumn, results, isProcessing }: EnrichmentTableProps) {
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null)
  const [selectedRows, setSelectedRows] = useState<Set<string>>(new Set())

  const toggleRowSelection = (rowId: string) => {
    setSelectedRows((prev) => {
      const newSet = new Set(prev)
      if (newSet.has(rowId)) {
        newSet.delete(rowId)
      } else {
        newSet.add(rowId)
      }
      return newSet
    })
  }

  const toggleAllRows = () => {
    if (selectedRows.size === csvData.length) {
      setSelectedRows(new Set())
    } else {
      setSelectedRows(new Set(csvData.map((row) => row.id)))
    }
  }

  const completedCount = Array.from(results.values()).filter((r) => r.status === "completed").length

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "completed":
        return "bg-green-50 text-green-700 border border-green-200"
      case "processing":
        return "bg-blue-50 text-blue-700 border border-blue-200"
      case "error":
        return "bg-red-50 text-red-700 border border-red-200"
      default:
        return "bg-gray-50 text-gray-600 border border-gray-200"
    }
  }

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "completed":
        return <Check className="w-4 h-4 text-green-600" />
      case "processing":
        return <Loader2 className="w-4 h-4 text-blue-600 animate-spin" />
      case "error":
        return <AlertCircle className="w-4 h-4 text-red-600" />
      default:
        return null
    }
  }

  const selectedRow = selectedRowId ? csvData.find(r => r.id === selectedRowId) : null
  const selectedResult = selectedRowId ? results.get(selectedRowId) : undefined

  return (
    <>
      <div className="w-full h-full overflow-auto bg-white">
        <table className="w-full border-collapse">
          <thead className="sticky top-0 z-10 bg-gray-50">
            <tr className="border-b border-gray-200">
              <th className="w-12 px-4 py-3 text-left">
                <input
                  type="checkbox"
                  checked={selectedRows.size === csvData.length && csvData.length > 0}
                  onChange={toggleAllRows}
                  className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                {selectedColumn}
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider w-32">
                Status
              </th>
              {fields.map((field) => (
                <th
                  key={field.id}
                  className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider"
                >
                  {field.name}
                </th>
              ))}
              <th className="px-4 py-3 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider w-24">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {csvData.map((row) => {
              const result = results.get(row.id)
              const isSelected = selectedRows.has(row.id)

              return (
                <tr 
                  key={row.id} 
                  className={`hover:bg-gray-50 transition-colors ${isSelected ? 'bg-blue-50' : ''}`}
                >
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleRowSelection(row.id)}
                      className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                    />
                  </td>
                  <td className="px-4 py-3 text-sm font-medium text-gray-900">
                    {row.data[selectedColumn]}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      {getStatusIcon(result?.status || "pending")}
                      <span title={result?.error} className={`px-2 py-0.5 rounded text-xs font-medium whitespace-nowrap ${getStatusBadge(result?.status || "pending")}`}>
                        {result?.status || "pending"}
                      </span>
                    </div>
                  </td>
                  {fields.map((field) => {
                    const cellValue = result?.enrichments?.[field.id]
                    const displayValue = hasValue(cellValue) ? formatValue(cellValue) : "-"

                    return (
                      <td key={field.id} className="px-4 py-3 text-sm text-gray-700 max-w-xs">
                        <div className="truncate" title={displayValue}>
                          {displayValue}
                        </div>
                      </td>
                    )
                  })}
                  <td className="px-4 py-3 text-center">
                    <button
                      onClick={() => setSelectedRowId(row.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-gray-700 hover:text-gray-900 hover:bg-gray-100 rounded-md transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      View
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Details Modal */}
      {selectedRow && (
        <DetailsModal
          row={selectedRow}
          fields={fields}
          selectedColumn={selectedColumn}
          result={selectedResult}
          onClose={() => setSelectedRowId(null)}
        />
      )}
    </>
  )
}