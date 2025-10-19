"use client"

import { useState } from "react"
import { ChevronRight, Plus, X, Loader2 } from "lucide-react"
import type { EnrichmentField } from "@/lib/types"
import AnimatedGradientText from "./animated-gradient-text"

interface FieldsStepProps {
  presetFields: EnrichmentField[]
  selectedFields: EnrichmentField[]
  onAddField: (field: EnrichmentField) => void
  onRemoveField: (fieldId: string) => void
  onContinue: () => void
  geminiKey: string
  isLoading?: boolean
}

export function FieldsStep({
  presetFields,
  selectedFields,
  onAddField,
  onRemoveField,
  onContinue,
  geminiKey,
  isLoading = false,
}: FieldsStepProps) {
  const [customInput, setCustomInput] = useState("")
  const [isGenerating, setIsGenerating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleAddPreset = (field: EnrichmentField) => {
    if (selectedFields.length >= 10) {
      setError("Maximum 10 fields allowed")
      return
    }
    onAddField(field)
    setError(null)
  }

  const handleGenerateCustomField = async () => {
    if (!customInput.trim()) return

    if (selectedFields.length >= 10) {
      setError("Maximum 10 fields allowed")
      return
    }

    setIsGenerating(true)
    setError(null)

    try {
      const response = await fetch("/api/generate-field", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ naturalLanguage: customInput, geminiKey }),
      })

      if (!response.ok) throw new Error("Failed to generate field name")

      const { fieldName } = await response.json()

      const newField: EnrichmentField = {
        id: `custom-${Date.now()}`,
        name: fieldName,
        isPreset: false,
      }

      onAddField(newField)
      setCustomInput("")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate field name")
    } finally {
      setIsGenerating(false)
    }
  }

  const availablePresets = presetFields.filter((field) => !selectedFields.some((selected) => selected.id === field.id))

  return (
    <div className="flex flex-col min-h-screen z-0 w-full relative">
      <div
        className="absolute inset-0 z-0"
        style={{
          backgroundImage: "radial-gradient(circle, #e5e5e5 1px, transparent 1px)",
          backgroundSize: "24px 24px",
          opacity: 0.4,
        }}
      ></div>

      <div className="relative z-10 w-full flex justify-center pt-6 pb-4 opacity-0 animate-fade-up [animation-delay:200ms]">
        <AnimatedGradientText>
          <div className="flex items-center gap-2">
            <div className="w-1.5 h-1.5 rounded-full bg-[#645bff] animate-pulse"></div>
            <span className="text-xs font-medium text-gray-700">Step 3 of 3</span>
          </div>
        </AnimatedGradientText>
      </div>

      <main className="relative z-10 flex flex-col items-center justify-center flex-grow w-full max-w-4xl mx-auto px-6 py-12">
        <div className="text-center mb-12 space-y-4 opacity-0 animate-fade-up [animation-delay:400ms]">
          <h1 className="text-5xl md:text-6xl font-bold tracking-tight">Select Enrichment Fields</h1>
          <p className="text-gray-500 text-base md:text-lg max-w-2xl mx-auto">
            Choose up to 10 fields to enrich your data with. Use preset fields or create custom ones with AI.
          </p>
        </div>

        <div className="w-full grid grid-cols-1 lg:grid-cols-2 gap-8 opacity-0 animate-fade-up [animation-delay:600ms]">
          {/* Preset Fields */}
          <div className="space-y-4">
            <h2 className="text-lg font-semibold text-gray-900">Preset Fields</h2>
            <div className="space-y-2">
              {availablePresets.map((field) => (
                <button
                  key={field.id}
                  onClick={() => handleAddPreset(field)}
                  disabled={isLoading || selectedFields.length >= 10}
                  className="w-full p-4 text-left bg-white border border-gray-200 rounded-lg hover:border-[#645bff] hover:bg-[#645bff]/5 transition-all disabled:opacity-50 disabled:cursor-not-allowed group"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-gray-900 group-hover:text-[#645bff] transition-colors">
                      {field.name}
                    </span>
                    <Plus className="w-4 h-4 text-gray-400 group-hover:text-[#645bff] transition-colors" />
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Custom Field Input */}
          <div className="space-y-4">
            <h2 className="text-lg font-semibold text-gray-900">Custom Fields</h2>
            <div className="space-y-3">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={customInput}
                  onChange={(e) => setCustomInput(e.target.value)}
                  onKeyPress={(e) => {
                    if (e.key === "Enter") {
                      handleGenerateCustomField()
                    }
                  }}
                  placeholder="e.g., 'Number of employees'"
                  disabled={isGenerating || isLoading || selectedFields.length >= 10}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#645bff]/20 focus:border-[#645bff] disabled:opacity-50 disabled:cursor-not-allowed text-sm"
                />
                <button
                  onClick={handleGenerateCustomField}
                  disabled={!customInput.trim() || isGenerating || isLoading || selectedFields.length >= 10}
                  className="px-4 py-2 bg-[#645bff] text-white rounded-lg hover:bg-[#4d44cc] disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-2 font-medium"
                >
                  {isGenerating ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span className="hidden sm:inline">Generating...</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" />
                      <span className="hidden sm:inline">Add</span>
                    </>
                  )}
                </button>
              </div>
              <p className="text-xs text-gray-500">
                Describe what you want to enrich and AI will generate a clean field name
              </p>
            </div>
          </div>
        </div>

        {error && (
          <div className="mt-8 p-4 bg-red-50 border border-red-200 rounded-lg opacity-0 animate-fade-up [animation-delay:800ms] w-full">
            <p className="text-sm text-red-700">{error}</p>
          </div>
        )}

        {/* Selected Fields */}
        {selectedFields.length > 0 && (
          <div className="mt-8 w-full bg-white border border-gray-200 rounded-lg p-6 opacity-0 animate-fade-up [animation-delay:1000ms]">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-gray-900">Selected Fields ({selectedFields.length}/10)</h3>
            </div>
            <div className="flex flex-wrap gap-2">
              {selectedFields.map((field) => (
                <div
                  key={field.id}
                  className="inline-flex items-center gap-2 px-3 py-1.5 bg-[#645bff]/10 text-[#645bff] border border-[#645bff]/20 rounded-full text-sm font-medium"
                >
                  <span>{field.name}</span>
                  <button
                    onClick={() => onRemoveField(field.id)}
                    disabled={isLoading}
                    className="hover:text-[#4d44cc] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="mt-12 flex justify-between w-full opacity-0 animate-fade-up [animation-delay:1200ms]">
          <div className="text-sm text-gray-600">
            {selectedFields.length === 0 ? (
              <span>Select at least one field to continue</span>
            ) : (
              <span className="font-semibold text-gray-900">
                {selectedFields.length} field{selectedFields.length !== 1 ? "s" : ""} selected
              </span>
            )}
          </div>
          <button
            onClick={onContinue}
            disabled={selectedFields.length === 0 || isLoading}
            className="flex items-center gap-2 px-6 py-3 bg-[#645bff] text-white rounded-lg font-medium hover:bg-[#4d44cc] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            Start Enrichment
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </main>
    </div>
  )
}
