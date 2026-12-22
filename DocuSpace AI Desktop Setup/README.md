<h1 align="center">DocuSpace AI — Desktop Edition</h1>

<p align="center">
  <strong>Self-Contained Dual-Mode Hybrid RAG &amp; Multi-Provider AI Workspace for Windows PC</strong> built with <strong>FastAPI</strong>, <strong>LangGraph</strong>, <strong>Qdrant</strong>, <strong>BGE-Base-v1.5</strong>, <strong>BGE-Reranker-Base</strong>, <strong>DeBERTa-v3</strong>, <strong>Docling + RapidOCR</strong>, <strong>Microsoft Presidio</strong>, and a <strong>React + Vite + Tailwind CSS</strong> interface — paired with a High-DPI <strong>Tkinter Control Panel (<code>dashboard.py</code>)</strong>.
</p>

<p align="center">
  <a href="../README.md"><img src="https://img.shields.io/badge/%E2%86%90%20DocuSpace%20AI%20Hub-All%20Editions-10b981" alt="Back to Hub" /></a>
  <img src="https://img.shields.io/badge/Python-3.11%2B-3776AB?logo=python&logoColor=white" alt="Python" />
  <img src="https://img.shields.io/badge/FastAPI-0.115%2B-009688?logo=fastapi&logoColor=white" alt="FastAPI" />
  <img src="https://img.shields.io/badge/Orchestration-LangGraph-1C3C3C" alt="LangGraph" />
  <img src="https://img.shields.io/badge/Vector%20DB-Qdrant-DC244C" alt="Qdrant" />
  <img src="https://img.shields.io/badge/Frontend-React%2018%20%2B%20Vite-61DAFB?logo=react&logoColor=black" alt="React" />
  <img src="https://img.shields.io/badge/License-MIT-green.svg" alt="License: MIT" />
</p>

---

## 📋 Table of Contents

<table>
  <thead>
    <tr>
      <th align="center">No.</th>
      <th align="center">Section</th>
      <th align="center">What You'll Learn</th>
      <th align="center">Quick Jump</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td align="left">1</td>
      <td align="left"><strong>Project Overview</strong></td>
      <td align="left">Local CPU RAG architecture, multi-provider APIs &amp; 1-click launcher</td>
      <td align="left"><a href="#-project-overview">Go ↗</a></td>
    </tr>
    <tr>
      <td align="left">2</td>
      <td align="left"><strong>How It Works (Workflow Diagrams)</strong></td>
      <td align="left">Multimodal ingestion pipeline &amp; LangGraph CRAG query lifecycle</td>
      <td align="left"><a href="#-how-it-works-workflow-diagrams">Go ↗</a></td>
    </tr>
    <tr>
      <td align="left">3</td>
      <td align="left"><strong>AI Models &amp; Hardware Placement</strong></td>
      <td align="left">Local CPU retrieval/security engines + 11 cloud LLM &amp; Vision APIs</td>
      <td align="left"><a href="#-ai-models--hardware-placement">Go ↗</a></td>
    </tr>
    <tr>
      <td align="left">4</td>
      <td align="left"><strong>Complete Tech Stack</strong></td>
      <td align="left">Python backend, document parsers, security engines &amp; React frontend</td>
      <td align="left"><a href="#-complete-tech-stack">Go ↗</a></td>
    </tr>
    <tr>
      <td align="left">5</td>
      <td align="left"><strong>Quick Start (Windows Desktop)</strong></td>
      <td align="left">Environment setup, frontend build, Control Panel &amp; 1-click batch launch</td>
      <td align="left"><a href="#-quick-start-windows-desktop">Go ↗</a></td>
    </tr>
    <tr>
      <td align="left">6</td>
      <td align="left"><strong>Work Interface &amp; Features</strong></td>
      <td align="left">Control Panel buttons, React chat workspace, Settings &amp; file lifecycle</td>
      <td align="left"><a href="#-work-interface--features">Go ↗</a></td>
    </tr>
    <tr>
      <td align="left">7</td>
      <td align="left"><strong>Project Structure</strong></td>
      <td align="left">Complete single-folder desktop layout &amp; file responsibilities</td>
      <td align="left"><a href="#-project-structure">Go ↗</a></td>
    </tr>
    <tr>
      <td align="left">8</td>
      <td align="left"><strong>Security &amp; Privacy</strong></td>
      <td align="left">5-layer defense, Presidio PII redaction, DeBERTa guard &amp; <code>.env</code> storage</td>
      <td align="left"><a href="#-security--privacy">Go ↗</a></td>
    </tr>
    <tr>
      <td align="left">9</td>
      <td align="left"><strong>License</strong></td>
      <td align="left">Open-source MIT license</td>
      <td align="left"><a href="#-license">Go ↗</a></td>
    </tr>
  </tbody>
</table>

---

## ✨ Project Overview

**DocuSpace AI Desktop Edition** is built for **Windows PCs (CPU-friendly, zero local GPU required)**. It runs heavy retrieval, OCR, reranking, and security scanning locally on your CPU while streaming fast answers from free OpenRouter models or your preferred official AI provider APIs:

- **Dual-Mode Intelligence:** Switch seamlessly between **General Chat** and **`Chat with files`** (document-grounded RAG with clickable `[1]` source citations and an Evidence Drawer) in one workspace.
- **CPU-Optimized Hybrid Search & Cross-Encoder Reranking:** Combines persistent **Qdrant (`BAAI/bge-base-en-v1.5`)** semantic search and **BM25** lexical matching via **Reciprocal Rank Fusion (RRF)**, followed by **`BAAI/bge-reranker-base`** re-scoring and parent-child context expansion.
- **11 AI Providers in One UI:** Supports **OpenRouter** (strictly `:free` enforcement with automatic fallback & daily quota checks) plus official **ChatGPT**, **Gemini**, **Claude**, **Grok**, **Qwen**, **Kimi**, **Perplexity**, **Minimax**, **Mistral AI**, and **GLM** APIs.
- **Zero-CLI Windows Control Panel:** Launch via `start_docuspace.bat` / `dashboard.py` with clean buttons for **Launch / Start**, **Open Web App**, **Fix Port & Locks**, **Health Check**, and **Stop Server**.
- **Complete File Lifecycle:** Upload via drag-and-drop, inspect originals inside the **Original | AI Text** modal, soft-delete into **Recently Deleted**, and recover or permanently purge anytime.

---

## 🔄 How It Works (Workflow Diagrams)

### 📥 Local Multimodal Ingestion & Workspace Storage

```mermaid
flowchart TD
    Upload["User Upload / Drag & Drop"] --> Validate["Extension (Allowed/Blocked) & Size (≤ 50 MB) Validation"]

    Validate -->|"Store Raw Copy"| Vault["workspace/docs/ (Original File Vault)"]
    Validate -->|".pdf"| PDF["Docling + RapidOCR + Multi-Provider Vision Fallback"]
    Validate -->|".docx / .pptx / .html"| DOC["Ordered XML, Slides, Notes, Tables & Images"]
    Validate -->|".xlsx / .xls / .csv"| TAB["Pandas Multi-Sheet Markdown Tables"]
    Validate -->|".png / .jpg / .webp"| IMG["Vision API Description + RapidOCR"]
    Validate -->|"Code / MD / JSON / TXT"| TXT["Structured Text & Code Loader"]

    PDF --> Overview["Build Document Overview & Table Index"]
    DOC --> Overview
    TAB --> Overview
    IMG --> Overview
    TXT --> Overview

    Overview --> Chunk["Parent-Child Chunker (1400 / 480 chars with Overlap)"]
    Chunk --> SecScan["Microsoft Presidio PII Redaction & DeBERTa Injection Scan"]
    SecScan --> Index["BAAI/bge-base-en-v1.5 Embeddings -> Qdrant + BM25 Index"]

    Vault --> Active["Active Files (Preview Original/AI Text, Download, Rename)"]
    Index --> Active
    Active -->|"Soft Delete"| Trash["Recently Deleted (Recover / Delete Forever)"]
```

### 🔁 Dual-Mode Query & LangGraph CRAG Workflow

```mermaid
flowchart TD
    Msg["User Message + Mode Toggle + Target Doc IDs"] --> API["FastAPI (/api/chat/stream)"]
    API --> Guard["Layer 1: Identity Shield + DeBERTa Prompt Guard + Presidio Redactor"]

    Guard -->|"Blocked / Identity Probe"| Deflect["Safe Deflection Reply"]
    Guard -->|"Chat with files: OFF"| General["Isolated General Chat History + Selected Provider Stream"]
    Guard -->|"Chat with files: ON"| Rewrite["Query Rewriter & Overview Intent Detector"]

    Rewrite --> Retrieve["Qdrant (BGE-Base) + BM25 -> RRF (k=60) -> BGE-Reranker-Base"]
    Retrieve --> Gate{"Confidence Score ≥ 0.06?"}
    Gate -->|"Retry 0 (Low Score)"| Retry["Broaden Query & Re-search"]
    Retry --> Retrieve
    Gate -->|"Below Threshold"| Abstain["Safe Abstention (No Hallucination)"]
    Gate -->|"Evidence Verified"| Synth["Grounded Synthesis inside untrusted_context + [N] Citations"]

    Deflect --> OutGuard["Output Sanitizer & Audit Log (logs/audit_logs.jsonl)"]
    General --> OutGuard
    Abstain --> OutGuard
    Synth --> OutGuard
    OutGuard --> UI(["SSE Token Stream -> React SaaS UI"])
```

---

## 🤖 AI Models & Hardware Placement

<table>
  <thead>
    <tr>
      <th align="center">Component</th>
      <th align="center">Model / Provider</th>
      <th align="center">Runtime</th>
      <th align="center">Device</th>
      <th align="center">Purpose</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td align="left"><strong>Dense Embeddings</strong></td>
      <td align="left"><code>BAAI/bge-base-en-v1.5</code></td>
      <td align="left">SentenceTransformers (<code>./models/hf_cache</code>)</td>
      <td align="left"><strong>Local CPU</strong></td>
      <td align="left">Fast semantic vector retrieval in Qdrant</td>
    </tr>
    <tr>
      <td align="left"><strong>Cross-Encoder Reranker</strong></td>
      <td align="left"><code>BAAI/bge-reranker-base</code></td>
      <td align="left">Transformers CrossEncoder</td>
      <td align="left"><strong>Local CPU</strong></td>
      <td align="left">Relevance scoring &amp; abstention gate</td>
    </tr>
    <tr>
      <td align="left"><strong>Prompt Injection Guard</strong></td>
      <td align="left"><code>protectai/deberta-v3-base-prompt-injection-v2</code></td>
      <td align="left">Transformers Classification</td>
      <td align="left"><strong>Local CPU</strong></td>
      <td align="left">Detects jailbreaks &amp; indirect document injections</td>
    </tr>
    <tr>
      <td align="left"><strong>OCR &amp; Layout</strong></td>
      <td align="left"><code>Docling</code> + <code>RapidOCR</code> (ONNX)</td>
      <td align="left">ONNXRuntime</td>
      <td align="left"><strong>Local CPU</strong></td>
      <td align="left">PDF table parsing &amp; scanned image/PDF OCR</td>
    </tr>
    <tr>
      <td align="left"><strong>Free Cloud LLM &amp; Vision</strong></td>
      <td align="left"><strong>OpenRouter</strong> (<code>:free</code> strict) — <code>nemotron-3.5-super-vl:free</code>, <code>gemma-4-31b-it:free</code>, etc.</td>
      <td align="left">Async HTTPS SSE Streaming</td>
      <td align="left"><strong>Cloud API</strong></td>
      <td align="left">$0.00 generation, RAG synthesis &amp; image understanding</td>
    </tr>
    <tr>
      <td align="left"><strong>Direct Commercial APIs</strong></td>
      <td align="left"><strong>ChatGPT</strong>, <strong>Gemini</strong>, <strong>Claude</strong>, <strong>Grok</strong>, <strong>Qwen</strong>, <strong>Kimi</strong>, <strong>Perplexity</strong>, <strong>Minimax</strong>, <strong>Mistral AI</strong>, <strong>GLM</strong></td>
      <td align="left">OpenAI / Anthropic Protocols</td>
      <td align="left"><strong>Cloud API</strong></td>
      <td align="left">Direct user-key routing &amp; local usage tracking</td>
    </tr>
  </tbody>
</table>

---

## 🧰 Complete Tech Stack

<table>
  <thead>
    <tr>
      <th align="center">Layer</th>
      <th align="center">Technologies</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td align="left"><strong>Backend &amp; Orchestration</strong></td>
      <td align="left"><code>FastAPI</code>, <code>Uvicorn</code>, <code>Pydantic</code>, <code>LangGraph</code> (CRAG <code>StateGraph</code>), <code>httpx</code></td>
    </tr>
    <tr>
      <td align="left"><strong>Retrieval &amp; Storage</strong></td>
      <td align="left"><code>Qdrant</code> (persistent local index), <code>rank-bm25</code>, Reciprocal Rank Fusion, <code>workspace/</code> JSON sessions &amp; raw files</td>
    </tr>
    <tr>
      <td align="left"><strong>Parsing &amp; Security</strong></td>
      <td align="left"><code>Docling</code>, <code>RapidOCR</code>, <code>python-docx</code>, <code>python-pptx</code>, <code>pandas</code>, <code>openpyxl</code>, <code>Microsoft Presidio</code>, <code>DeBERTa-v3</code></td>
    </tr>
    <tr>
      <td align="left"><strong>Frontend SaaS UI</strong></td>
      <td align="left"><code>React 18</code>, <code>Vite</code>, <code>Tailwind CSS</code>, <code>marked</code>, <code>highlight.js</code></td>
    </tr>
    <tr>
      <td align="left"><strong>Desktop Launcher &amp; Tests</strong></td>
      <td align="left">High-DPI <code>Tkinter</code> Control Panel (<code>dashboard.py</code>), <code>start_docuspace.bat</code>, <code>pytest</code></td>
    </tr>
  </tbody>
</table>

---

## 🚀 Quick Start (Windows Desktop)

1. **Create a Python virtual environment & install dependencies:**
   ```powershell
   cd "DocuSpace AI Desktop Setup"
   python -m venv venv
   venv\Scripts\activate
   pip install -r requirements.txt
   ```
2. **Build the React frontend:**
   ```powershell
   cd frontend
   npm install
   npm run build
   cd ..
   ```
3. **Configure environment *(optional — API keys can also be added directly from Settings UI)*:**
   ```powershell
   copy .env.example .env
   ```
4. **Launch DocuSpace AI:**
   Double-click **`start_docuspace.bat`** (or run `python dashboard.py`), then click **`Launch / Start DocuSpace AI`** to open `http://127.0.0.1:8000`.

### 🧪 Run Tests
```powershell
pytest -q tests/test_workspace.py
```

---

## 💻 Work Interface & Features

### 🎛️ Windows Control Panel (`dashboard.py`)
- **`Launch / Start DocuSpace AI`:** Clears locks if needed, starts FastAPI + Uvicorn on port `8000`, waits for health check, and opens your browser automatically.
- **`Open Web App` / `Fix Port & Locks` / `Health Check` / `Stop Server`:** Manage the server cleanly without touching a CLI terminal.

### 💬 Web Workspace (`React + Vite + Tailwind`)
- **Top Bar & Mode Toggle:** Toggle **`Chat with files`** on/off, scope files via the document dropdown (`All files` / selected file), and manage API keys from the **Settings** gear icon.
- **Composer Model Selector:** Browse **`OpenRouter >`** free models, select **`ChatGPT`**, **`Gemini`**, **`Claude`**, **`Grok`** in 1 click, expand **`More >`** (`Qwen`, `Kimi`, `Perplexity`, `Minimax`, `Mistral AI`, `GLM`), or open **`View Usage`**.
- **Settings Drawer:** Top card manages API keys (`Show`, `Add New`, `Delete` with confirmation); bottom **Active Model** card tracks requests, tokens, speed, `429` limits, and daily free quota.
- **Sidebar & File Viewer:** Manage `Chats`, `Files`, and `Recently Deleted` with multi-select bulk actions (`Select`, `All`, `Delete (N)`, `Recover (N)`), plus **Original | AI Text** preview modal and clickable `[1]` **Evidence Drawer** citations.

---

## 📁 Project Structure

```text
DocuSpace AI Desktop Setup/
├── backend/
│   ├── __init__.py          # Package initializer
│   ├── config.py            # 11 provider specs, CPU model paths, RAG_* thresholds & .env loader
│   ├── evals.py             # RAG evaluation helpers
│   ├── graph.py             # LangGraph CRAG workflow & query routing
│   ├── ingestion.py         # Docling, RapidOCR, DOCX/PPTX/XLSX/PDF parsers & chunker
│   ├── llm.py               # OpenRouter (:free) & multi-provider SSE client + Vision engine
│   ├── retrieval.py         # Qdrant (BGE-Base), BM25, RRF fusion, Reranker & Trash manager
│   ├── security.py          # Presidio PII redaction, DeBERTa injection guard, RBAC & audit log
│   └── server.py            # FastAPI endpoints, static React serving, Settings & CRUD APIs
├── frontend/
│   ├── src/
│   │   ├── components/      # ChatWorkspace, SettingsDrawer, Sidebar, FilePreviewModal, etc.
│   │   ├── App.jsx          # Main workspace state
│   │   ├── api.js           # Backend REST + SSE client
│   │   ├── index.css        # Dark SaaS theme
│   │   └── main.jsx         # Entry point
│   ├── index.html
│   ├── package.json
│   ├── package-lock.json
│   └── vite.config.js
├── tests/
│   └── test_workspace.py    # Pytest suite (keys, strict :free guard, security, CRUD, RAG)
├── dashboard.py             # High-DPI Windows Tkinter Control Panel
├── start_docuspace.bat      # 1-click Windows launcher
├── requirements.txt         # Python dependencies
├── .env.example             # Environment variable template
├── LICENSE                  # MIT License
└── README.md                # Desktop Edition documentation
```

---

## 🔒 Security & Privacy

- **5-Layer Defense ([backend/security.py](backend/security.py)):** Prompt injection guard (`DeBERTa-v3` + regex), Presidio PII/secret redaction, RBAC & multi-tenant pre-filtering, `<untrusted_context>` prompt sandboxing, and SHA-256 audit logging.
- **Strictly Free Guard on OpenRouter:** `assert_strictly_free_model()` blocks any non-`:free` OpenRouter model ID from being selected or invoked when using OpenRouter.
- **Isolated Key Persistence (`.env`):** API keys entered via Settings are written locally into `.env` (gitignored), masked in previews, and protected by an in-app confirmation modal before deletion.

---

## 📜 License

Released under the [MIT License](LICENSE) — Copyright © 2026 [**dipzz0**](https://github.com/dipzz0).
