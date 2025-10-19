"use client"

import { ChevronDown, ChevronUp, Loader2, CheckCircle2, AlertCircle, Zap } from "lucide-react"
import { useState } from "react"
import type { ActivityLog as ActivityLogType } from "@/lib/types"

interface ActivityLogProps {
  logs: ActivityLogType[]
}

export function ActivityLog({ logs }: ActivityLogProps) {
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set())

  const toggleRow = (rowId: string) => {
    const newExpanded = new Set(expandedRows)
    if (newExpanded.has(rowId)) {
      newExpanded.delete(rowId)
    } else {
      newExpanded.add(rowId)
    }
    setExpandedRows(newExpanded)
  }

  const getEventIcon = (type: string) => {
    switch (type) {
      case "completed":
        return <CheckCircle2 className="w-5 h-5 text-green-500" />
      case "processing":
        return <Loader2 className="w-5 h-5 text-blue-500 animate-spin" />
      case "error":
        return <AlertCircle className="w-5 h-5 text-red-500" />
      default:
        return <Zap className="w-5 h-5 text-slate-300" />
    }
  }

  return (
    <div className="space-y-2">
      {logs.map((log) => {
        const isExpanded = expandedRows.has(log.rowId)
        const latestEvent = log.events[log.events.length - 1]
        const isCompleted = latestEvent?.type === "completed"
        const isProcessing = latestEvent?.type === "processing"

        return (
          <div
            key={log.rowId}
            className={`border rounded-lg overflow-hidden transition-all ${
              isCompleted
                ? "border-green-200 bg-green-50/50"
                : isProcessing
                  ? "border-blue-200 bg-blue-50/50"
                  : "border-slate-200 bg-white"
            }`}
          >
            <button
              onClick={() => toggleRow(log.rowId)}
              className="w-full px-4 py-3 flex items-center justify-between hover:bg-black/5 transition-colors"
            >
              <div className="flex items-center gap-3 flex-1 text-left">
                {getEventIcon(latestEvent?.type || "pending")}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-slate-900">{log.rowId}</p>
                  <p className={`text-xs ${isCompleted ? "text-green-600 font-medium" : "text-slate-500"}`}>
                    {isCompleted ? "✓ Completed" : latestEvent?.message || "Pending"}
                  </p>
                </div>
              </div>
              {isExpanded ? (
                <ChevronUp className="w-4 h-4 text-slate-400 flex-shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400 flex-shrink-0" />
              )}
            </button>

            {isExpanded && (
              <div className="bg-black/2 border-t border-inherit px-4 py-3 space-y-2">
                {log.events.map((event, idx) => (
                  <div key={idx} className="flex gap-3 text-xs">
                    <div className="flex-shrink-0 pt-0.5">{getEventIcon(event.type)}</div>
                    <div className="flex-1 min-w-0">
                      <p className="text-slate-700">
                        <span className="font-semibold text-slate-900">
                          {event.type === "completed" ? "✓ Done" : event.type}
                        </span>
                        {event.fieldName && ` - ${event.fieldName}`}
                      </p>
                      <p className="text-slate-600 mt-0.5">{event.message}</p>
                      <p className="text-slate-400 mt-1">{event.timestamp.toLocaleTimeString()}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
