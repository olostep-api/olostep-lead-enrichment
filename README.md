# ✨ AI Lead Enrichment Tool
### Powered by [Olostep API](https://olostep.com) - Intelligent Web Data Extraction

![Screenshot](./public/opengraph-image.png)

## 🎯 What is this?

An open-source lead enrichment platform that transforms basic identifiers (company names, URLs, emails) into rich, structured data. Upload a CSV, select fields, and let AI automatically enrich your leads with company descriptions, CEO names, industry info, and more.

## 🚀 Features

- **Smart CSV Upload** - Drag & drop any CSV with company data
- **Flexible Identifiers** - Works with URLs, company names, emails, or any identifier
- **Natural Language Fields** - Describe what you want ("who's the ceo?") → AI generates clean field names
- **Real-time Enrichment** - Live progress tracking with streaming updates
- **AI Co-Pilot** - Chat with AI about your data during enrichment
- **Export Options** - Download enriched data as CSV or JSON

## 🛠️ How It Works

1. **Upload** - Import your CSV with company names, URLs, or any identifiers
2. **Configure** - Select which column to use as the primary identifier
3. **Define Fields** - Choose preset fields or create custom ones using natural language
4. **Enrich** - AI automatically finds and extracts data for each field
5. **Export** - Download your enriched data with all new information

## 💻 Stack

- **Framework**: Next.js 15 + TypeScript
- **Styling**: Tailwind CSS + shadcn/ui
- **Enrichment API**: [Olostep Answers](https://docs.olostep.com/features/answers/answers) - AI‑powered answers
- **Chat LLM**: Google Gemini 2.0 Flash

## 📦 Quick Start

**1. Clone & Install**
```bash
git clone https://github.com/yourusername/olostep-lead-enrichment.git
cd olostep-lead-enrichment
npm install
```

**2. Add API Keys**
Create `.env.local`:
```bash
OLOSTEP_API_KEY=your_olostep_key
GEMINI_API_KEY=your_gemini_key
```

**3. Run**
```bash
npm run dev
```

Visit `http://localhost:3000`

## 🔑 Get API Keys

- **Olostep**: [Get key](https://olostep.com) (Free tier: 100 requests/month)
- **Google Gemini**: [Get key](https://ai.google.dev/) (Free tier available)

## 🎨 Usage Example

**Input CSV:**
```csv
Company Name
OpenAI
Anthropic
Google DeepMind
```

**Select Fields:**
- Company Description
- CEO Name
- Industry
- Employee Count
- Headquarters Location

**Output:**
```csv
Company Name,Company Description,CEO Name,Industry,Employee Count,Headquarters Location
OpenAI,"AI research company focused on developing safe AGI",Sam Altman,Artificial Intelligence,500+,San Francisco
Anthropic,"AI safety company creating reliable AI systems",Dario Amodei,Artificial Intelligence,150+,San Francisco
...
```

## 🏗️ Architecture

### Backend (API Routes)

- **`/api/enrich`** - Main enrichment endpoint with streaming SSE
  - Concurrent processing (10 rows at a time)
  - Retry logic with exponential backoff (3 attempts)
  - Real-time progress updates

- **`/api/chat`** - AI chat endpoint for data insights
  - Context-aware responses about enrichment data
  - Powered by Google Gemini

- **`/api/generate-field`** - Natural language to field name
  - Converts "who's the ceo?" → "CEO Name"

### Frontend (Components)

1. **UploadStep** - CSV upload with preview
2. **ConfigureStep** - Identifier column selection
3. **FieldsStep** - Field selection with presets + custom
4. **EnrichmentTable** - Real-time enrichment display
5. **ChatPanel** - Activity logs + AI chat interface

## ⚡ Key Features

### Concurrent Processing
Processes 10 rows simultaneously for fast enrichment

### Retry Logic
Automatic retry with exponential backoff (1s → 2s → 4s) for reliability

### Real-time Updates
Server-Sent Events (SSE) stream progress updates instantly

### Flexible Data Sources
Works with any identifier - no URL required:
- Company names → "What's the industry for Anthropic?"
- Emails → "What company does john@example.com work for?"
- URLs → "What's the CEO name for example.com?"

## 📖 About Olostep

[Olostep](https://olostep.com) is a unified Web Data API built for AI agents and research workflows. It handles the complexity of web scraping so your AI can focus on intelligence, not infrastructure.

**Why Olostep powers this tool:**
- **AI-Native Answers** - `/answers` endpoint returns structured data optimized for enrichment tasks
- **No URL Required** - Works with any identifier (company name, email, etc.)
- **Clean Extraction** - Handles JavaScript rendering, proxies, and rate limits automatically
- **Structured Output** - Returns data in JSON format ready for spreadsheets
- **Reliable at Scale** - 99.5% uptime with support for millions of requests per month

**Key Features:**
- 🔍 Search the web and get AI-ready answers
- 🕷️ Crawl entire websites without sitemaps
- 📄 Parse PDFs, HTML, and documents into clean Markdown/JSON
- 🤖 Automate browser actions (click, fill forms, scroll)
- 💰 Cost-effective - Only pay for successful requests (starts at $9/month for 5K requests)

Perfect for lead enrichment, sales intelligence, market research, and any AI application that needs real-time web data.

[Get Free API Keys](https://olostep.com) • [View Documentation](https://docs.olostep.com)

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## 📝 License

MIT License - feel free to use this in your own projects!

## 🙏 Acknowledgments

- [Olostep](https://olostep.com) for the powerful data extraction API
- [Google](https://ai.google.dev/) for Gemini AI
- [shadcn/ui](https://ui.shadcn.com/) for beautiful components

---

Built with ❤️ by team Olostep