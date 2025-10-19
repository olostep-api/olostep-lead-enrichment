"use client"

import { useState, useRef, useEffect } from "react"
import { Send, Loader2, MessageCircle } from "lucide-react"
import type { ChatMessage, ActivityLog, EnrichmentField } from "@/lib/types"
import { ActivityLog as ActivityLogComponent } from "./activity-log"

interface ChatPanelProps {
  messages: ChatMessage[]
  isLoading: boolean
  activityLogs: ActivityLog[]
  fields: EnrichmentField[]
  totalRows: number
  processedRows: number
  geminiKey: string
  onSendMessage: (message: string, geminiKey: string) => void
}

export function ChatPanel({
  messages,
  isLoading,
  activityLogs,
  fields,
  totalRows,
  processedRows,
  geminiKey,
  onSendMessage,
}: ChatPanelProps) {
  const [input, setInput] = useState("")
  const [activeTab, setActiveTab] = useState<"activity" | "chat">("activity")
  const messagesEndRef = useRef<HTMLDivElement>(null)

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }

  useEffect(() => {
    scrollToBottom()
  }, [messages, activityLogs])

  const handleSend = () => {
    if (!input.trim() || isLoading) return

    onSendMessage(input, geminiKey)
    setInput("")
  }

  return (
    <div className="flex flex-col h-full bg-white border-l border-gray-200">
      {/* Header */}
      <div className="border-b border-gray-200 p-4 bg-gradient-to-r from-[#645bff]/5 to-transparent">
        <div className="flex items-center gap-2 mb-2">
          <MessageCircle className="w-5 h-5 text-[#645bff]" />
          <h2 className="text-lg font-semibold text-gray-900">Co-Pilot</h2>
        </div>
        <p className="text-sm text-gray-600">
          {processedRows} of {totalRows} rows processed
        </p>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-gray-200 bg-gray-50">
        <button
          onClick={() => setActiveTab("activity")}
          className={`flex-1 px-4 py-3 text-sm font-medium transition-all ${
            activeTab === "activity"
              ? "text-[#645bff] border-b-2 border-[#645bff] bg-white"
              : "text-gray-600 hover:text-gray-900"
          }`}
        >
          Activity
        </button>
        <button
          onClick={() => setActiveTab("chat")}
          className={`flex-1 px-4 py-3 text-sm font-medium transition-all ${
            activeTab === "chat"
              ? "text-[#645bff] border-b-2 border-[#645bff] bg-white"
              : "text-gray-600 hover:text-gray-900"
          }`}
        >
          Chat
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {activeTab === "activity" ? (
          <ActivityLogComponent logs={activityLogs} />
        ) : (
          <div className="space-y-4">
            {messages.length === 0 ? (
              <div className="text-center py-12">
                <MessageCircle className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                <p className="text-sm text-gray-500">No messages yet</p>
                <p className="text-xs text-gray-400 mt-1">Ask me anything about your enrichment!</p>
              </div>
            ) : (
              messages.map((msg) => (
                <div key={msg.id} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                  <div
                    className={`max-w-xs px-4 py-3 rounded-lg ${
                      msg.role === "user"
                        ? "bg-[#645bff] text-white rounded-br-none"
                        : "bg-gray-100 text-gray-900 rounded-bl-none"
                    }`}
                  >
                    <p className="text-sm break-words leading-relaxed">{msg.content}</p>
                    <p className={`text-xs mt-2 ${msg.role === "user" ? "text-[#645bff]/70" : "text-gray-500"}`}>
                      {msg.timestamp.toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>
                </div>
              ))
            )}
            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      {/* Input */}
      <div className="border-t border-gray-200 p-4 space-y-3 bg-gray-50">
        {activeTab === "chat" && (
          <div className="flex gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyPress={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault()
                  handleSend()
                }
              }}
              placeholder="Ask me anything..."
              disabled={isLoading}
              className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#645bff]/20 focus:border-[#645bff] disabled:opacity-50 disabled:cursor-not-allowed text-sm"
            />
            <button
              onClick={handleSend}
              disabled={!input.trim() || isLoading}
              className="px-4 py-2 bg-[#645bff] text-white rounded-lg hover:bg-[#4d44cc] disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-2 font-medium"
            >
              {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
