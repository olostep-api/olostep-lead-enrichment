"use client"

import { useState } from "react"
import { UploadStep } from "@/components/upload-step"
import { ConfigureStep } from "@/components/configure-step"
import { FieldsStep } from "@/components/fields-step"
import { EnrichmentTable } from "@/components/enrichment-table"
import { ChatPanel } from "@/components/chat-panel"
import { ExportButton } from "@/components/export-button"
import { useEnrichment } from "@/lib/hooks/use-enrichment"
import { useChat } from "@/lib/hooks/use-chat"
import { handleSSEStream } from "@/lib/utils/sse-handler"
import type { CSVRow, ActivityLog } from "@/lib/types"

export default function Home() {
  const enrichment = useEnrichment()
  const chat = useChat()
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([])
  const [selectedRows, setSelectedRows] = useState<Set<string>>(new Set())

  const handleUpload = (rows: CSVRow[], olostepKey: string, geminiKey: string) => {
    enrichment.setCSVData(rows, olostepKey, geminiKey)
  }

  const handleConfigure = (column: string) => {
    enrichment.setSelectedColumn(column)
  }

  const handleAddField = (fieldId: string) => {
    const field = enrichment.presetFields.find((f) => f.id === fieldId)
    if (field) {
      enrichment.addField(field)
    }
  }

  const handleStartEnrichment = async () => {
    if (!enrichment.state.selectedColumn || enrichment.state.fields.length === 0) return

    enrichment.startEnrichment()

    const rows = enrichment.state.csvData.map((row) => ({
      id: row.id,
      identifier: row.data[enrichment.state.selectedColumn!],
    }))

    const fields = enrichment.state.fields.map((f) => ({
      id: f.id,
      name: f.name,
    }))

    try {
      const response = await fetch("/api/enrich", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows, fields, api_key: enrichment.state.apiKey }),
      })

      if (!response.ok) throw new Error("Enrichment request failed")

      await handleSSEStream(
        response,
        (message) => {
          enrichment.updateResult(message)

          if (message.rowId) {
            setActivityLogs((prev) => {
              const existing = prev.find((log) => log.rowId === message.rowId)
              if (!existing) {
                return [
                  ...prev,
                  {
                    rowId: message.rowId,
                    events: [
                      {
                        timestamp: new Date(),
                        type: message.type as any,
                        message: message.message || "",
                        fieldName: message.fieldName,
                      },
                    ],
                  },
                ]
              }

              return prev.map((log) => {
                if (log.rowId === message.rowId) {
                  return {
                    ...log,
                    events: [
                      ...log.events,
                      {
                        timestamp: new Date(),
                        type: message.type as any,
                        message: message.message || "",
                        fieldName: message.fieldName,
                      },
                    ],
                  }
                }
                return log
              })
            })
          }
        },
        (error) => {
          console.error("Enrichment error:", error)
        },
        () => {
          enrichment.completeEnrichment()
        },
      )
    } catch (error) {
      console.error("Failed to start enrichment:", error)
      enrichment.completeEnrichment()
    }
  }

  const handleSendMessage = async (message: string, geminiKey: string) => {
    const sampleData = enrichment.state.csvData.slice(0, 3).map((row) => {
      const result = enrichment.state.results.get(row.id)
      return {
        [enrichment.state.selectedColumn || "identifier"]: row.data[enrichment.state.selectedColumn || ""],
        ...result?.enrichments,
      }
    })

    await chat.sendMessage(
      message,
      {
        totalRows: enrichment.state.csvData.length,
        processedRows: Array.from(enrichment.state.results.values()).filter((r) => r.status === "completed").length,
        fields: enrichment.state.fields.map((f) => f.name),
        sampleData,
      },
      geminiKey,
    )
  }

  // Render different steps
  if (enrichment.state.step === "upload") {
    return <UploadStep onUpload={handleUpload} isLoading={false} />
  }

  if (enrichment.state.step === "configure") {
    return <ConfigureStep csvData={enrichment.state.csvData} onConfigure={handleConfigure} isLoading={false} />
  }

  if (enrichment.state.step === "fields") {
    return (
      <FieldsStep
        presetFields={enrichment.presetFields}
        selectedFields={enrichment.state.fields}
        onAddField={(field) => enrichment.addField(field)}
        onRemoveField={(fieldId) => enrichment.removeField(fieldId)}
        onContinue={handleStartEnrichment}
        geminiKey={enrichment.state.geminiKey}
        isLoading={false}
      />
    )
  }

  // Enrichment and complete steps
  return (
    <div className="flex h-screen bg-white overflow-hidden">
      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <div className="bg-white border-b border-gray-200 px-6 py-4 flex-shrink-0">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Olostep Enrich</h1>
              <p className="text-sm text-gray-600 mt-1">
                {enrichment.state.csvData.length} rows • {enrichment.state.fields.length} fields
              </p>
            </div>
            <ExportButton
              csvData={enrichment.state.csvData}
              fields={enrichment.state.fields}
              selectedColumn={enrichment.state.selectedColumn || ""}
              results={enrichment.state.results}
              isProcessing={enrichment.state.isProcessing}
              selectedRows={selectedRows}
            />
          </div>
        </div>

        {/* Table */}
        <div className="flex-1 min-h-0">
          <EnrichmentTable
            csvData={enrichment.state.csvData}
            fields={enrichment.state.fields}
            selectedColumn={enrichment.state.selectedColumn || ""}
            results={enrichment.state.results}
            isProcessing={enrichment.state.isProcessing}
            selectedRows={selectedRows}
            onSelectionChange={setSelectedRows}
          />
        </div>
      </div>

      {/* Chat Panel */}
      <div className="w-96 border-l border-gray-200 flex flex-col bg-white flex-shrink-0">
        <ChatPanel
          messages={chat.messages}
          isLoading={chat.isLoading}
          activityLogs={activityLogs}
          fields={enrichment.state.fields}
          totalRows={enrichment.state.csvData.length}
          processedRows={Array.from(enrichment.state.results.values()).filter((r) => r.status === "completed").length}
          geminiKey={enrichment.state.geminiKey}
          onSendMessage={handleSendMessage}
        />
      </div>
    </div>
  )
}