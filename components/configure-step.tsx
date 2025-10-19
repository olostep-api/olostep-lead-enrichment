"use client"

import { useState } from "react"
import { ChevronRight, CheckCircle2 } from "lucide-react"
import type { CSVRow } from "@/lib/types"
import { detectIdentifierColumn } from "@/lib/utils/csv-parser"
import AnimatedGradientText from "./animated-gradient-text"

interface ConfigureStepProps {
  csvData: CSVRow[]
  onConfigure: (column: string) => void
  isLoading?: boolean
}

export function ConfigureStep({ csvData, onConfigure, isLoading = false }: ConfigureStepProps) {
  const headers = csvData.length > 0 ? Object.keys(csvData[0].data) : []
  const detectedColumn = detectIdentifierColumn(headers)
  const [selectedColumn, setSelectedColumn] = useState<string | null>(detectedColumn)

  const handleContinue = () => {
    if (selectedColumn) {
      onConfigure(selectedColumn)
    }
  }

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
            <span className="text-xs font-medium text-gray-700">Step 2 of 3</span>
          </div>
        </AnimatedGradientText>
      </div>

      <main className="relative z-10 flex flex-col items-center justify-center flex-grow w-full max-w-3xl mx-auto px-6 py-12">
        <div className="text-center mb-12 space-y-4 opacity-0 animate-fade-up [animation-delay:400ms]">
          <h1 className="text-5xl md:text-6xl font-bold tracking-tight">Select Identifier Column</h1>
          <p className="text-gray-500 text-base md:text-lg max-w-2xl mx-auto">
            Choose which column contains the identifier (email, URL, company name, etc.)
          </p>
        </div>

        <div className="w-full space-y-3 opacity-0 animate-fade-up [animation-delay:600ms]">
          {headers.map((header, index) => {
            const isSelected = selectedColumn === header
            const isDetected = header === detectedColumn

            return (
              <button
                key={header}
                onClick={() => setSelectedColumn(header)}
                disabled={isLoading}
                className={`w-full p-6 border-2 rounded-lg text-left transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
                  isSelected
                    ? "border-[#645bff] bg-[#645bff]/5 shadow-md"
                    : "border-gray-200 bg-white hover:border-gray-300 hover:shadow-sm"
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-3">
                      <p className="font-semibold text-gray-900 text-lg">{header}</p>
                      {isDetected && (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-50 text-green-700 border border-green-200">
                          Auto-detected
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-gray-500 mt-2">
                      Sample:{" "}
                      <span className="text-gray-700 font-medium">{csvData[0]?.data[header]?.substring(0, 60)}</span>
                    </p>
                  </div>
                  {isSelected && (
                    <div className="flex-shrink-0 ml-4">
                      <CheckCircle2 className="w-6 h-6 text-[#645bff]" />
                    </div>
                  )}
                </div>
              </button>
            )
          })}
        </div>

        <div className="mt-12 flex justify-between w-full opacity-0 animate-fade-up [animation-delay:800ms]">
          <div className="text-sm text-gray-600">
            Total rows: <span className="font-semibold text-gray-900">{csvData.length}</span>
          </div>
          <button
            onClick={handleContinue}
            disabled={!selectedColumn || isLoading}
            className="flex items-center gap-2 px-6 py-3 bg-[#645bff] text-white rounded-lg font-medium hover:bg-[#4d44cc] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            Continue
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </main>
    </div>
  )
}
