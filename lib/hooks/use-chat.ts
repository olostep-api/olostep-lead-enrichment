"use client"

import { useState, useCallback } from "react"
import type { ChatMessage } from "@/lib/types"
import { handleSSEStream } from "@/lib/utils/sse-handler"

export function useChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [isLoading, setIsLoading] = useState(false)

  const sendMessage = useCallback(
    async (
      message: string,
      enrichmentData: {
        totalRows: number
        processedRows: number
        fields: string[]
        sampleData: any[]
      },
      geminiKey: string,
    ) => {
      if (!message.trim() || !geminiKey?.trim()) return

      const userMessage: ChatMessage = {
        id: Date.now().toString(),
        role: "user",
        content: message,
        timestamp: new Date(),
      }

      setMessages((prev) => [...prev, userMessage])
      setIsLoading(true)

      try {
        const response = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message,
            geminiKey, // Make sure this is passed
            enrichmentData,
          }),
        })

        if (!response.ok) {
          throw new Error("Chat request failed")
        }

        let assistantMessage = ""

        await handleSSEStream(
          response,
          (data) => {
            if (data.type === "response") {
              assistantMessage = data.message
            }
          },
          (error) => {
            console.error("Chat error:", error)
            const errorMessage: ChatMessage = {
              id: Date.now().toString(),
              role: "assistant",
              content: "Sorry, I encountered an error processing your question.",
              timestamp: new Date(),
            }
            setMessages((prev) => [...prev, errorMessage])
          },
          () => {
            if (assistantMessage) {
              const aiMessage: ChatMessage = {
                id: Date.now().toString(),
                role: "assistant",
                content: assistantMessage,
                timestamp: new Date(),
              }
              setMessages((prev) => [...prev, aiMessage])
            }
            setIsLoading(false)
          },
        )
      } catch (error) {
        console.error("Failed to send message:", error)
        const errorMessage: ChatMessage = {
          id: Date.now().toString(),
          role: "assistant",
          content: "Sorry, I couldn't process your message.",
          timestamp: new Date(),
        }
        setMessages((prev) => [...prev, errorMessage])
        setIsLoading(false)
      }
    },
    [],
  )

  return {
    messages,
    isLoading,
    sendMessage,
  }
}