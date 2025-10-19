"use client"

import { useState } from "react"
import { X, Eye, EyeOff } from "lucide-react"

interface ApiKeyModalProps {
  isOpen: boolean
  onClose: () => void
  onSubmit: (olostepKey: string, geminiKey: string) => void
}

export function ApiKeyModal({ isOpen, onClose, onSubmit }: ApiKeyModalProps) {
  const [olostepKey, setOlostepKey] = useState("")
  const [geminiKey, setGeminiKey] = useState("")
  const [showOlostep, setShowOlostep] = useState(false)
  const [showGemini, setShowGemini] = useState(false)
  const [error, setError] = useState("")

  const handleSubmit = () => {
    if (!olostepKey.trim() || !geminiKey.trim()) {
      setError("Both API keys are required")
      return
    }
    onSubmit(olostepKey, geminiKey)
    setOlostepKey("")
    setGeminiKey("")
    setError("")
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4 space-y-6 opacity-0 animate-fade-up">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-bold text-gray-900">API Configuration</h2>
          <button onClick={onClose} className="p-1 hover:bg-gray-100 rounded transition-colors">
            <X size={20} className="text-gray-600" />
          </button>
        </div>

        <p className="text-gray-600 text-sm">Enter your API keys to enable data enrichment and AI chat features.</p>

        <div className="space-y-4">
          {/* Olostep Key */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Olostep API Key</label>
            <div className="relative">
              <input
                type={showOlostep ? "text" : "password"}
                value={olostepKey}
                onChange={(e) => setOlostepKey(e.target.value)}
                placeholder="sk-..."
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#645bff]/20 focus:border-[#645bff] text-sm"
              />
              <button
                onClick={() => setShowOlostep(!showOlostep)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700"
              >
                {showOlostep ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          {/* Gemini Key */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Google Gemini API Key</label>
            <div className="relative">
              <input
                type={showGemini ? "text" : "password"}
                value={geminiKey}
                onChange={(e) => setGeminiKey(e.target.value)}
                placeholder="AIza..."
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#645bff]/20 focus:border-[#645bff] text-sm"
              />
              <button
                onClick={() => setShowGemini(!showGemini)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700"
              >
                {showGemini ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>
        </div>

        {error && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
            <p className="text-sm text-red-700">{error}</p>
          </div>
        )}

        <div className="flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 font-medium hover:bg-gray-50 rounded-lg transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            className="flex-1 px-4 py-2 bg-[#645bff] text-white font-medium hover:bg-[#4d44cc] rounded-lg transition-colors"
          >
            Continue
          </button>
        </div>
      </div>
    </div>
  )
}
