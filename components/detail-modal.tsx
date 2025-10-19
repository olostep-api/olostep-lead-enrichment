"use client"

import { X } from "lucide-react"
import type { EnrichmentResult, EnrichmentField } from "@/lib/types"

interface DetailModalProps {
  result: EnrichmentResult | null
  fields: EnrichmentField[]
  identifier: string
  onClose: () => void
}

export function DetailModal({ result, fields, identifier, onClose }: DetailModalProps) {
  if (!result) return null

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg shadow-lg max-w-2xl w-full max-h-96 overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Enrichment Details</h2>
            <p className="text-sm text-slate-600 mt-1">{identifier}</p>
          </div>
          <button onClick={onClose} className="p-1 hover:bg-slate-100 rounded transition-colors">
            <X className="w-5 h-5 text-slate-600" />
          </button>
        </div>

        <div className="px-6 py-4 space-y-4">
          {fields.map((field) => (
            <div key={field.id}>
              <p className="text-xs font-semibold text-slate-600 uppercase tracking-wide mb-2">{field.name}</p>
              <p className="text-sm text-slate-900 break-words">
                {result.enrichments?.[field.id] ? (
                  String(result.enrichments[field.id])
                ) : (
                  <span className="text-slate-400">No data available</span>
                )}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
