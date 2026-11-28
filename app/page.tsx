"use client"

import { useRef, useState } from "react"
import { UploadStep } from "@/components/upload-step"
import { ConfigureStep } from "@/components/configure-step"
import { FieldsStep } from "@/components/fields-step"
import { EnrichmentTable } from "@/components/enrichment-table"
import { ChatPanel } from "@/components/chat-panel"
import { ExportButton } from "@/components/export-button"
import { useEnrichment } from "@/lib/hooks/use-enrichment"
import { useChat } from "@/lib/hooks/use-chat"
import { handleSSEStream } from "@/lib/utils/sse-handler"
import type { CSVRow, ActivityLog, SSEMessage } from "@/lib/types"
import { estimateCredits, identifierKey, refusedBeforeDispatch, type EnrichRowInput, type RunSummary } from "@/lib/enrichment/contract"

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

  // Synchronous guard: a double click must never start a second paid run.
  const runningRef = useRef(false)
  const [maxRequests, setMaxRequests] = useState<number | undefined>(undefined)
  const [summary, setSummary] = useState<RunSummary | null>(null)
  const [runError, setRunError] = useState<string | null>(null)
  const [retryConfirming, setRetryConfirming] = useState(false)

  const allRows = (): EnrichRowInput[] =>
    enrichment.state.csvData.map((row) => ({ id: row.id, identifier: row.data[enrichment.state.selectedColumn!] ?? "" }))

  const logEvent = (message: SSEMessage) => {
    if (!message.rowId) return
    // The activity log names a finished row "completed".
    const event = {
      timestamp: new Date(),
      type: (message.type === "result" ? "completed" : message.type) as ActivityLog["events"][number]["type"],
      message: message.type === "error" ? message.error || message.message || "Error" : message.message || "",
      fieldName: message.fieldName,
    }
    setActivityLogs((prev) => {
      const existing = prev.find((log) => log.rowId === message.rowId)
      if (!existing) return [...prev, { rowId: message.rowId!, events: [event] }]
      return prev.map((log) => (log.rowId === message.rowId ? { ...log, events: [...log.events, event] } : log))
    })
  }

  /** Runs the given rows (all rows by default). Used by Start and by the explicit manual retry. */
  const runEnrichment = async (rows: EnrichRowInput[], retry = false) => {
    if (runningRef.current) return
    if (!enrichment.state.selectedColumn || enrichment.state.fields.length === 0 || rows.length === 0) return
    runningRef.current = true
    setSummary(null)
    setRunError(null)
    setRetryConfirming(false)
    if (retry) enrichment.prepareRetry(rows.map((row) => row.id))
    else enrichment.startEnrichment()

    const fields = enrichment.state.fields.map((f) => ({ id: f.id, name: f.name }))
    const rowIds = rows.map((row) => row.id)
    // Only an HTTP refusal proves nothing was dispatched: the server starts work as soon as it opens the stream.
    let refused = false

    try {
      const response = await fetch("/api/enrich", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows, fields, api_key: enrichment.state.apiKey, ...(maxRequests !== undefined ? { max_requests: maxRequests } : {}) }),
      })

      if (!response.ok) {
        refused = refusedBeforeDispatch(response.status)
        const body = await response.json().catch(() => null)
        throw new Error(body?.error || `Enrichment request failed (HTTP ${response.status})`)
      }

      await handleSSEStream(
        response,
        (message) => {
          enrichment.updateResult(message)
          logEvent(message)
        },
        (error) => setRunError(error),
        (runSummary) => {
          if (runSummary) setSummary(runSummary)
        },
      )
      // Only after the stream has fully ended: a cut stream can leave rows without an outcome, so close them.
      enrichment.finalizeRows(rowIds, "uncertain")
      enrichment.completeEnrichment()
    } catch (error) {
      setRunError(error instanceof Error ? error.message : "Failed to start enrichment")
      enrichment.finalizeRows(rowIds, refused ? "not_started" : "uncertain")
      enrichment.completeEnrichment()
    } finally {
      runningRef.current = false
    }
  }

  const handleStartEnrichment = () => runEnrichment(allRows())

  // Rows that failed for a reason a retry can fix. Blank identifiers are never sent, so they are not retried.
  const failedRows = allRows().filter((row) => {
    const result = enrichment.state.results.get(row.id)
    // Decided by the identifier itself, not by the error code: a blank row is never sent, whatever closed it.
    return result?.status === "error" && identifierKey(row.identifier) !== null
  })
  const retryEstimate = estimateCredits(failedRows, maxRequests)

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
        estimate={estimateCredits(allRows(), maxRequests)}
        maxRequests={maxRequests}
        onMaxRequestsChange={setMaxRequests}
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
                {summary && (
                  <>
                    {" "}• {summary.requests} Answers request{summary.requests !== 1 ? "s" : ""} sent (≈ {summary.estimatedCredits.toLocaleString()} credits, estimated)
                    {summary.rowsFailed > 0 && ` • ${summary.rowsFailed} failed`}
                    {summary.rowsNotStarted > 0 && ` • ${summary.rowsNotStarted} not started`}
                    {summary.stoppedReason && ` • stopped: ${summary.stoppedReason.replace("_", " ")}`}
                  </>
                )}
              </p>
              {runError && (
                <p role="alert" className="text-sm text-red-700 mt-1">
                  {runError}
                </p>
              )}
            </div>
            {!enrichment.state.isProcessing && failedRows.length > 0 && (
              <div className="flex items-center gap-2">
                {retryConfirming ? (
                  <>
                    <span className="text-sm text-gray-700">
                      Retry {failedRows.length} row{failedRows.length !== 1 ? "s" : ""}: up to {retryEstimate.requests} request{retryEstimate.requests !== 1 ? "s" : ""} ≈ {retryEstimate.credits.toLocaleString()} credits. Rows marked “may have been billed” can be charged again.
                    </span>
                    <button type="button" onClick={() => runEnrichment(failedRows, true)} className="px-3 py-2 rounded-lg bg-[#645bff] text-white text-sm font-medium hover:bg-[#4d44cc]">
                      Confirm retry
                    </button>
                    <button type="button" onClick={() => setRetryConfirming(false)} className="px-3 py-2 rounded-lg border border-gray-300 text-sm">
                      Cancel
                    </button>
                  </>
                ) : (
                  <button type="button" onClick={() => setRetryConfirming(true)} className="px-3 py-2 rounded-lg border border-gray-300 text-sm font-medium hover:bg-gray-50">
                    Retry failed rows ({failedRows.length})
                  </button>
                )}
              </div>
            )}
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