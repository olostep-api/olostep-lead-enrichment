"use client"

import type React from "react"
import { useState } from "react"
import { Upload, AlertCircle } from "lucide-react"
import { parseCSV } from "@/lib/utils/csv-parser"
import type { CSVRow } from "@/lib/types"
import AnimatedGradientText from "./animated-gradient-text"
import { ApiKeyModal } from "./api-key-modal"

interface UploadStepProps {
  onUpload: (rows: CSVRow[], olostepKey: string, geminiKey: string) => void
  isLoading?: boolean
}

export function UploadStep({ onUpload, isLoading = false }: UploadStepProps) {
  const [isDragging, setIsDragging] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showApiModal, setShowApiModal] = useState(false)
  const [pendingRows, setPendingRows] = useState<CSVRow[] | null>(null)

  const handleFile = async (file: File) => {
    setError(null)

    if (!file.name.endsWith(".csv")) {
      setError("Please upload a CSV file")
      return
    }

    if (file.size > 10 * 1024 * 1024) {
      setError("File size must be less than 10MB")
      return
    }

    try {
      const { headers, rows } = await parseCSV(file)

      if (rows.length === 0) {
        setError("CSV file is empty")
        return
      }

      const csvRows: CSVRow[] = rows.map((data, index) => ({
        id: `row-${index}`,
        data,
      }))

      setPendingRows(csvRows)
      setShowApiModal(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to parse CSV")
    }
  }

  const handleApiKeySubmit = (olostepKey: string, geminiKey: string) => {
    if (pendingRows) {
      onUpload(pendingRows, olostepKey, geminiKey)
      setPendingRows(null)
      setShowApiModal(false)
    }
  }

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setIsDragging(false)

    const files = e.dataTransfer.files
    if (files.length > 0) {
      handleFile(files[0])
    }
  }

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.currentTarget.files
    if (files && files.length > 0) {
      handleFile(files[0])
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
            <span className="text-xs font-medium text-gray-700">Powered by Olostep API</span>
          </div>
        </AnimatedGradientText>
      </div>

      <main className="relative z-10 flex flex-col items-center justify-center flex-grow w-full max-w-2xl mx-auto px-6 py-12">
        <div className="text-center mb-12 space-y-4">
          <h1 className="text-5xl md:text-7xl font-bold tracking-tight opacity-0 animate-fade-up [animation-delay:400ms]">
            Enrich Your Data
            <span className="block text-[#645bff] mt-2">With AI</span>
          </h1>
          <p className="text-gray-500 text-base md:text-lg max-w-2xl mx-auto opacity-0 animate-fade-up [animation-delay:600ms]">
            Upload a CSV file and let our AI enrich your data with company information, industry details, and more
          </p>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault()
            setIsDragging(true)
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`relative w-full border-2 border-dashed rounded-lg p-12 text-center transition-all opacity-0 animate-fade-up [animation-delay:800ms] ${
            isDragging ? "border-[#645bff] bg-[#645bff]/5" : "border-gray-300 bg-white hover:border-gray-400"
          }`}
        >
          <input
            type="file"
            accept=".csv"
            onChange={handleChange}
            disabled={isLoading}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
          />

          <div className="flex flex-col items-center gap-4">
            <div className="p-4 bg-[#645bff]/10 rounded-full">
              <Upload className="w-8 h-8 text-[#645bff]" />
            </div>
            <div>
              <p className="font-semibold text-gray-900 text-lg">
                {isLoading ? "Processing..." : "Drag and drop your CSV"}
              </p>
              <p className="text-sm text-gray-500 mt-1">or click to browse your files</p>
            </div>
          </div>
        </div>

        {error && (
          <div className="mt-6 p-4 bg-red-50 border border-red-200 rounded-lg flex gap-3 opacity-0 animate-fade-up [animation-delay:1000ms] w-full">
            <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
            <p className="text-sm text-red-700">{error}</p>
          </div>
        )}

        <p className="mt-8 text-xs text-gray-500 text-center opacity-0 animate-fade-up [animation-delay:1200ms]">
          Maximum file size: 10MB • Supported format: CSV
        </p>
      </main>

      <footer className="w-full py-8 px-8 mb-6 mt-auto border-t border-gray-200 opacity-0 animate-fade-up [animation-delay:1400ms]">
        <div className="max-w-md mx-auto">
          <p className="text-sm text-center text-gray-600">
            <a
              href="https://olostep.com"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#645bff] transition-colors"
            >
              Learn more
            </a>
            <span className="mx-3">•</span>
            <a
              href="https://docs.olostep.com"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#645bff] transition-colors"
            >
              Documentation
            </a>
          </p>
        </div>
      </footer>

      <ApiKeyModal
        isOpen={showApiModal}
        onClose={() => {
          setShowApiModal(false)
          setPendingRows(null)
        }}
        onSubmit={handleApiKeySubmit}
      />
    </div>
  )
}
