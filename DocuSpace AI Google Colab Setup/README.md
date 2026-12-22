<h1 align="center">DocuSpace AI — Google Colab Edition</h1>

<p align="center">
  <strong>A Dual-Mode, Multimodal Enterprise RAG &amp; Document Workspace</strong> built with <strong>LangGraph</strong>, <strong>Qdrant</strong>, <strong>BGE-M3</strong>, <strong>BGE-Reranker-v2-M3</strong>, <strong>SmolVLM-500M</strong>, <strong>DeBERTa-v3</strong>, and <strong>Qwen3-8B (4-bit)</strong> — wrapped in a minimalist dark SaaS interface and a one-click Google Colab Control Panel.
</p>

<p align="center">
  <a href="../README.md"><img src="https://img.shields.io/badge/%E2%86%90%20DocuSpace%20AI%20Hub-All%20Editions-10b981" alt="Back to Hub" /></a>
  <a href="https://colab.research.google.com/github/dipzz0/DocuSpace-AI/blob/main/DocuSpace%20AI%20Google%20Colab%20Setup/DocuSpace_AI_Colab.ipynb"><img src="https://colab.research.google.com/assets/colab-badge.svg" alt="Open In Colab" /></a>
  <img src="https://img.shields.io/badge/Python-3.10%2B-3776AB?logo=python&logoColor=white" alt="Python" />
  <img src="https://img.shields.io/badge/FastAPI-0.115%2B-009688?logo=fastapi&logoColor=white" alt="FastAPI" />
  <img src="https://img.shields.io/badge/Orchestration-LangGraph-1C3C3C" alt="LangGraph" />
  <img src="https://img.shields.io/badge/Vector%20DB-Qdrant-DC244C" alt="Qdrant" />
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
      <td align="left">Core capabilities, dual-mode design, and key highlights</td>
      <td align="left"><a href="#-project-overview">Go ↗</a></td>
    </tr>
    <tr>
      <td align="left">2</td>
      <td align="left"><strong>How It Works (Flow Diagrams)</strong></td>
      <td align="left">Multimodal ingestion pipeline &amp; CRAG query lifecycle</td>
      <td align="left"><a href="#-how-it-works-flow-diagrams">Go ↗</a></td>
    </tr>
    <tr>
      <td align="left">3</td>
      <td align="left"><strong>AI Models &amp; Hardware Placement</strong></td>
      <td align="left">Complete breakdown of all models, precision &amp; GPU/CPU allocation</td>
      <td align="left"><a href="#-ai-models--hardware-placement">Go ↗</a></td>
    </tr>
    <tr>
      <td align="left">4</td>
      <td align="left"><strong>Complete Tech Stack</strong></td>
      <td align="left">Frameworks, parsers, search engines, security &amp; frontend libraries</td>
      <td align="left"><a href="#-complete-tech-stack">Go ↗</a></td>
    </tr>
    <tr>
      <td align="left">5</td>
      <td align="left"><strong>Quick Start (Google Colab)</strong></td>
      <td align="left">Self-contained Colab notebook &amp; local Git clone launch</td>
      <td align="left"><a href="#-quick-start-google-colab">Go ↗</a></td>
    </tr>
    <tr>
      <td align="left">6</td>
      <td align="left"><strong>Colab Control Panel Buttons</strong></td>
      <td align="left">Guide to all interactive launcher, update &amp; recovery controls</td>
      <td align="left"><a href="#-colab-control-panel-buttons">Go ↗</a></td>
    </tr>
    <tr>
      <td align="left">7</td>
      <td align="left"><strong>DocuSpace AI Interface &amp; Features</strong></td>
      <td align="left">Complete guide to chat modes, viewer, bulk select &amp; Recently Deleted</td>
      <td align="left"><a href="#-docuspace-ai-interface--features">Go ↗</a></td>
    </tr>
    <tr>
      <td align="left">8</td>
      <td align="left"><strong>Security, Privacy &amp; Guardrails</strong></td>
      <td align="left">5-layer defense-in-depth, PII redaction &amp; anti-hallucination gates</td>
      <td align="left"><a href="#-security-privacy--guardrails">Go ↗</a></td>
    </tr>
    <tr>
      <td align="left">9</td>
      <td align="left"><strong>Project Structure</strong></td>
      <td align="left">Repository directory layout and module responsibilities</td>
      <td align="left"><a href="#-project-structure">Go ↗</a></td>
    </tr>
    <tr>
      <td align="left">10</td>
      <td align="left"><strong>Configuration &amp; Tuning</strong></td>
      <td align="left">Customizable <code>RAG_*</code> environment variables</td>
      <td align="left"><a href="#-configuration--tuning">Go ↗</a></td>
    </tr>
    <tr>
      <td align="left">11</td>
      <td align="left"><strong>Running Tests</strong></td>
      <td align="left">Automated unit, ingestion, security &amp; API test suite</td>
      <td align="left"><a href="#-running-tests">Go ↗</a></td>
    </tr>
    <tr>
      <td align="left">12</td>
      <td align="left"><strong>Troubleshooting &amp; FAQ</strong></td>
      <td align="left">Common Colab GPU, lock, cache, and upload fixes</td>
      <td align="left"><a href="#-troubleshooting--faq">Go ↗</a></td>
    </tr>
    <tr>
      <td align="left">13</td>
      <td align="left"><strong>License</strong></td>
      <td align="left">Open-source MIT license</td>
      <td align="left"><a href="#-license">Go ↗</a></td>
    </tr>
  </tbody>
</table>

---

## ✨ Project Overview

**DocuSpace AI** is a self-hosted, privacy-first AI workspace that seamlessly switches between **General AI Chat** and **Document-Grounded Enterprise RAG** inside a single conversation thread:

- **Dual-Mode Intelligence:** Chat freely in *General Chat* mode or toggle **`Chat with files`** (auto-enabled whenever you upload or drag-and-drop files) for strictly grounded answers with interactive `[1]` source citations.
- **True Hybrid Retrieval + Cross-Encoder Reranking:** Combines dense semantic search (**Qdrant + `BAAI/bge-m3`**) and sparse lexical search (**`BM25Okapi`**) using **Reciprocal Rank Fusion (RRF)**, followed by **`BAAI/bge-reranker-v2-m3`** scoring and parent-child context expansion.
- **Full-Document & Multi-Table Awareness:** Detects document sections and Markdown tables during ingestion (`Document Overview` index) and uses sequential whole-document sampling (`get_overview_chunks`) for summaries, topic lists, and table-counting queries so middle pages are never skipped.
- **Multimodal Document & Image Understanding:** Parses PDFs (`Docling` + `RapidOCR`), ordered Word `.docx` (paragraphs, tables, textboxes, embedded images), PowerPoint `.pptx`, Excel/CSV spreadsheets, HTML, source code, and standalone images (`SmolVLM-500M` + `RapidOCR`).
- **Original File Preview + Full File Lifecycle:** View original uploaded images, PDFs, Word docs, slides, spreadsheets, and code directly inside the modal (`Original` | `AI Text` tabs), plus soft-delete to **Recently Deleted** (`View`, `Download`, `Rename`, `Recover`, `Delete Forever`, `Delete All`) with in-app confirmation prompts.
- **Enterprise Security Layer:** Microsoft Presidio + regex PII redaction, DeBERTa-v3 + heuristic Prompt Injection Guard, RBAC & multi-tenant pre-filtering, and `<untrusted_context>` isolation.

---

## 🔄 How It Works (Flow Diagrams)

### 📥 Complete Multimodal Ingestion, Storage & Document Lifecycle

```mermaid
flowchart TD
    Upload["User Upload / Drag & Drop"] --> Validate["Extension (Allowed/Blocked) & Size (≤ 50 MB) Validation"]

    Validate -->|"Save Raw Copy"| RawVault["Original File Vault (Saved in docs/ for Preview & Download)"]
    Validate -->|".pdf"| P_PDF["Docling + RapidOCR + SmolVLM Fallback"]
    Validate -->|".docx / .pptx / .html"| P_DOC["Ordered XML, Slides, Notes, Tables & Images"]
    Validate -->|".xlsx / .xls / .csv"| P_TAB["Pandas Multi-Sheet Markdown Tables"]
    Validate -->|".png / .jpg / .webp / .tiff"| P_IMG["SmolVLM-500M Vision + RapidOCR"]
    Validate -->|"Code / MD / JSON / TXT"| P_TXT["Structured Text & Section Loader"]

    subgraph Parsers["Multimodal Parsing & OCR Engine"]
        P_PDF
        P_DOC
        P_TAB
        P_IMG
        P_TXT
    end

    P_PDF --> Overview["Build Document Overview & Markdown Table Index"]
    P_DOC --> Overview
    P_TAB --> Overview
    P_IMG --> Overview
    P_TXT --> Overview

    Overview --> Chunk["Parent-Child Chunker (1400 / 480 chars with Overlap)"]
    Chunk --> SecScan["Presidio PII Redaction & DeBERTa Injection Scan"]
    SecScan --> Embed["Batched BGE-M3 Embeddings (1024-dim) → Qdrant + BM25Okapi"]

    RawVault --> Store["Persistent Storage (Google Drive MyDrive/DocuSpace_AI or Local Workspace)"]
    Embed --> Store

    Store --> Active["Active Files (View Original or AI Text, Download, Rename, Chat Scope)"]
    Active -->|"Soft Delete (Confirm Modal)"| Trash["Recently Deleted (View, Download & Rename Still Available)"]
    Trash -->|"Recover (Restores File & Re-indexes Qdrant + BM25)"| Active
    Trash -->|"Delete Forever / Delete All (Confirm Modal)"| Purge(["Purged Permanently from Index & Disk"])
```

### 🔁 Complete Dual-Mode Query & LangGraph CRAG Workflow

```mermaid
flowchart TD
    UserMsg["User Message + Mode Toggle + Target Doc IDs + Role & Tenant ID"] --> Server["FastAPI Endpoint (/api/chat or /api/chat/stream)"]

    subgraph Layer1["Layer 1: Input Security Guard & Mode Routing"]
        Guard["input_guard: Identity Shield + DeBERTa Prompt Guard + Presidio PII Redactor"]
    end

    Server --> Guard
    Guard -->|"Blocked / Identity Probe"| BlockResp["blocked_response (Safe Deflection Reply)"]
    Guard -->|"Chat with files: OFF"| Normal["normal_chat (Isolated General History + Qwen3-8B Stream)"]
    Guard -->|"Chat with files: ON"| Rewrite["rewrite_query (History Condenser + Overview Intent Detection)"]

    subgraph Layer2["Layer 2: Hybrid Retrieval, Reranking & CRAG Confidence Gate"]
        PreFilter["retrieve_rerank: Pre-Filter by RBAC Role, Tenant ID & Target Docs"]
        PreFilter -->|"Overview, Summary, List or Count Query"| OverviewSample["Sequential Whole-Doc Overview & Table Sampler"]
        PreFilter -->|"Focused Question"| HybridSearch["Dense Qdrant (BGE-M3) + Sparse BM25 → RRF (k=60) → BGE-Reranker-v2-M3 + Neighbor Expand"]

        OverviewSample --> Gate{"CRAG Confidence Gate (Score ≥ 0.06?)"}
        HybridSearch --> Gate

        Gate -->|"Low Score (Retry 0)"| Retry["increment_retry → Broaden Query & Re-search"]
        Gate -->|"No Docs / Below Threshold"| Abstain["abstain_response (Safe Abstention — Zero Hallucination)"]
        Gate -->|"Grounded Evidence Found"| Gen["generate_grounded (Qwen3-8B inside untrusted_context + Inline Citations)"]
        Gen --> Verify["verify_answer (Faithfulness & Citation Alignment Check)"]
    end

    Rewrite --> PreFilter
    Retry --> Rewrite

    subgraph Layer3["Layer 3: Output Guard, Persistence & Streaming Response"]
        OutGuard["output_guard: Identity Leak Filter + Citation Sanitizer + PII Masking"]
        Audit["Append logs/audit_logs.jsonl (SHA-256 Hash & Latency) + Save SessionStore JSON"]
        UI(["SSE Token Stream → UI Markdown Answer + Citation Badges + Evidence Drawer"])
    end

    BlockResp --> OutGuard
    Normal --> OutGuard
    Abstain --> OutGuard
    Verify --> OutGuard
    OutGuard --> Audit --> UI
```

---

## 🤖 AI Models & Hardware Placement

DocuSpace AI is engineered to fit comfortably inside a single **16 GB T4 GPU** (~7.3–9.5 GB VRAM allocated) by offloading non-generation security/layout models to CPU and moving the Vision model on-demand:

<table>
  <thead>
    <tr>
      <th align="center">Component</th>
      <th align="center">Model ID</th>
      <th align="center">Precision / Runtime</th>
      <th align="center">Device</th>
      <th align="center">Purpose</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td align="left"><strong>Chat &amp; RAG LLM</strong></td>
      <td align="left"><code>unsloth/Qwen3-8B-unsloth-bnb-4bit</code></td>
      <td align="left">4-bit NF4 + FP16 compute (<code>sdpa</code>)</td>
      <td align="left"><strong>GPU</strong></td>
      <td align="left">Streaming answers, query rewriting, grounded RAG synthesis</td>
    </tr>
    <tr>
      <td align="left"><strong>Dense Embeddings</strong></td>
      <td align="left"><code>BAAI/bge-m3</code></td>
      <td align="left">FP16 (1024-dim vectors)</td>
      <td align="left"><strong>GPU</strong></td>
      <td align="left">Semantic similarity retrieval in Qdrant</td>
    </tr>
    <tr>
      <td align="left"><strong>Cross-Encoder Reranker</strong></td>
      <td align="left"><code>BAAI/bge-reranker-v2-m3</code></td>
      <td align="left">FP16 (sigmoid scoring)</td>
      <td align="left"><strong>GPU</strong></td>
      <td align="left">Deep query-chunk relevance re-scoring &amp; hallucination gating</td>
    </tr>
    <tr>
      <td align="left"><strong>Vision Language Model</strong></td>
      <td align="left"><code>HuggingFaceTB/SmolVLM-500M-Instruct</code></td>
      <td align="left">FP16 (on-demand load/offload)</td>
      <td align="left"><strong>GPU -&gt; CPU</strong></td>
      <td align="left">Visual understanding of charts, photos &amp; scanned pages</td>
    </tr>
    <tr>
      <td align="left"><strong>Prompt Injection Guard</strong></td>
      <td align="left"><code>protectai/deberta-v3-base-prompt-injection-v2</code></td>
      <td align="left">Sequence Classification</td>
      <td align="left"><strong>CPU</strong></td>
      <td align="left">Detects adversarial jailbreaks &amp; indirect document injections</td>
    </tr>
    <tr>
      <td align="left"><strong>OCR &amp; PDF Layout</strong></td>
      <td align="left"><code>Docling</code> + <code>RapidOCR</code> (ONNX)</td>
      <td align="left">CPU / ONNXRuntime</td>
      <td align="left"><strong>CPU</strong></td>
      <td align="left">Table structure extraction &amp; scanned image/PDF text OCR</td>
    </tr>
    <tr>
      <td align="left"><strong>PII Engine</strong></td>
      <td align="left"><code>Microsoft Presidio</code> + <code>en_core_web_sm</code></td>
      <td align="left">NLP + Regex</td>
      <td align="left"><strong>CPU</strong></td>
      <td align="left">Masks emails, phones, API keys, Aadhaar, PAN, SSN, cards</td>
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
      <td align="left"><strong>API &amp; Streaming Server</strong></td>
      <td align="left"><code>FastAPI</code>, <code>Uvicorn</code>, <code>Pydantic</code>, Async <code>asyncio.Queue</code> SSE Token Coalescer</td>
    </tr>
    <tr>
      <td align="left"><strong>Workflow &amp; State</strong></td>
      <td align="left"><code>LangGraph</code> (<code>StateGraph</code> 10-node CRAG graph), <code>SessionStore</code> (cached JSON)</td>
    </tr>
    <tr>
      <td align="left"><strong>Vector &amp; Lexical Search</strong></td>
      <td align="left"><code>Qdrant</code> (local persistent COSINE index), <code>rank-bm25</code> (<code>BM25Okapi</code>), Reciprocal Rank Fusion</td>
    </tr>
    <tr>
      <td align="left"><strong>Document Parsing</strong></td>
      <td align="left"><code>Docling</code>, <code>RapidOCR</code>, <code>pdfplumber</code>, <code>python-docx</code>, <code>python-pptx</code>, <code>pandas</code>, <code>openpyxl</code>, <code>BeautifulSoup4</code>, <code>Pillow</code></td>
    </tr>
    <tr>
      <td align="left"><strong>AI &amp; Quantization</strong></td>
      <td align="left"><code>PyTorch</code>, <code>Transformers</code>, <code>bitsandbytes</code>, <code>SentenceTransformers</code></td>
    </tr>
    <tr>
      <td align="left"><strong>Security &amp; Guardrails</strong></td>
      <td align="left"><code>Presidio Analyzer/Anonymizer</code>, <code>spaCy</code>, <code>DeBERTa-v3</code>, Custom Regex Guards</td>
    </tr>
    <tr>
      <td align="left"><strong>Frontend UI</strong></td>
      <td align="left">Single-file <code>HTML5</code>, <code>Tailwind CSS</code>, <code>marked.js</code>, <code>highlight.js</code> (zero build step)</td>
    </tr>
    <tr>
      <td align="left"><strong>Colab Control Panel</strong></td>
      <td align="left"><code>ipywidgets</code>, Google Colab Proxy &amp; Google Drive persistence</td>
    </tr>
    <tr>
      <td align="left"><strong>Testing</strong></td>
      <td align="left"><code>pytest</code>, FastAPI <code>TestClient</code>, built-in RAG evaluation suite</td>
    </tr>
  </tbody>
</table>

---

## 🚀 Quick Start (Google Colab)

You can run **DocuSpace AI** completely free on Google Colab (**T4 GPU**) in two simple steps — no external API keys, tokens, or manual terminal setup required.

### 📓 Option A: One-Click Self-Contained Colab Notebook (Recommended)
1. Click to open directly in Colab: [![Open In Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/dipzz0/DocuSpace-AI/blob/main/DocuSpace%20AI%20Google%20Colab%20Setup/DocuSpace_AI_Colab.ipynb)
2. Switch runtime to GPU: **Runtime -> Change runtime type -> T4 GPU**.
3. Run **Step 1 (`📦 One-Click Workspace Setup & Complete Source Code`)** — writes the complete standalone codebase locally, mounts Google Drive, installs packages, and caches open-source models *(click **Show code** anytime to read the full source code)*.
4. Run **Step 2 (`🚀 Launch DocuSpace AI Control Panel`)** — opens the interactive 5-button dashboard with the clickable **`Open DocuSpace AI UI`** link.

### ⚡ Option B: Git Clone Launch (Colab or Local Python)
If you prefer syncing future repository commits via **`Refresh & Update`** or running locally on your own Linux/GPU machine:

```bash
git clone https://github.com/dipzz0/DocuSpace-AI.git
cd "DocuSpace-AI/DocuSpace AI Google Colab Setup"
pip install -r requirements.txt
uvicorn app.server:app --host 0.0.0.0 --port 8000
```

> **Persistence & Cache Note:** Initial Colab model caching downloads weights once into `/content/hf_cache` (~3–4 min). Subsequent restarts inside the runtime boot directly from local cache with zero Hugging Face network fetches, while uploaded documents, Qdrant vectors, BM25 indexes, and chat sessions remain saved in Google Drive (`MyDrive/DocuSpace_AI`).

---

## 🎯 Colab Control Panel Buttons

Running `colab_dashboard.show_dashboard()` displays an interactive widget dashboard right inside Colab without blocking the cell:

<table>
  <thead>
    <tr>
      <th align="center">Control Button</th>
      <th align="center">Action</th>
      <th align="center">When to Use</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td align="left"><strong>Launch / Start</strong></td>
      <td align="left">Mounts Google Drive, ensures packages &amp; model cache, stops stale processes, starts <code>uvicorn</code> in background, and displays the clickable <strong><code>Open DocuSpace AI UI</code></strong> link.</td>
      <td align="left">Starting your workspace in a fresh or stopped session.</td>
    </tr>
    <tr>
      <td align="left"><strong>Refresh &amp; Update</strong></td>
      <td align="left">Pulls latest commits from GitHub (or reloads standalone files). Hot-reloads UI if only HTML changed; restarts backend cleanly if Python changed.</td>
      <td align="left">Getting the latest UI/backend updates cleanly.</td>
    </tr>
    <tr>
      <td align="left"><strong>Fix GPU &amp; Locks</strong></td>
      <td align="left">Kills zombie port <code>8000</code> / GPU processes, clears stale <code>qdrant_db/.lock</code>, checks <code>nvidia-smi</code> free VRAM, verifies cache, and restarts cleanly.</td>
      <td align="left">Fixing CUDA OOM errors or locked database states in 1 click.</td>
    </tr>
    <tr>
      <td align="left"><strong>Run Tests</strong></td>
      <td align="left">Runs <code>pytest -q tests/test_pipeline.py</code> and displays pass/fail logs inside the dashboard.</td>
      <td align="left">Verifying ingestion, retrieval, CRUD, trash &amp; security guards.</td>
    </tr>
    <tr>
      <td align="left"><strong>Stop Server</strong></td>
      <td align="left">Terminates the server and releases all GPU VRAM cleanly.</td>
      <td align="left">Freeing GPU memory without restarting the Colab runtime.</td>
    </tr>
  </tbody>
</table>

---

## 💻 DocuSpace AI Interface & Features

### 💬 Top Bar & Chat Workspace
- **Mode Switch (`Chat with files` pill):** Toggle between **General Chat** (pure LLM conversation, isolated from file history) and **Chat with files** (strictly document-grounded RAG). Switching back from file chat to General Chat isolates history automatically so the assistant never gets stuck in prior document context.
- **Document Picker (`All files` dropdown):** Select one or multiple specific documents to scope retrieval, or query across all active files.
- **Smart Upload & Drag-and-Drop:** Drop files anywhere on the window (or click `+` / `+ Add`). Uploading files in General Chat automatically switches **`Chat with files` ON** and selects your newly uploaded file(s). Closing or clicking `Cancel` mid-upload opens a **`Cancel Upload?` (`Continue` vs `Cancel Upload`)** confirmation prompt.
- **Interactive Citations (`[1]`, `[2]`) & Sources Drawer:** Click any inline citation badge to inspect the exact retrieved source snippet and section metadata in the right Evidence Drawer.
- **Auto-Refresh Sync:** When the backend/UI updates, focusing your open DocuSpace browser tab automatically reloads to the latest version when idle.

### 📂 Sidebar Management (`Chats`, `Files`, `Recently Deleted`)
Every sidebar section supports full management with clean in-app confirmation modals before any deletion:

<table>
  <thead>
    <tr>
      <th align="center">Section</th>
      <th align="center">Single-Item Actions</th>
      <th align="center">Bulk &amp; Safety Controls</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td align="left"><strong>Chats</strong></td>
      <td align="left">Open, <strong>Rename</strong>, <strong>Delete</strong> (with confirmation)</td>
      <td align="left"><strong>Select</strong> (multi-checkbox), <strong>All</strong>, <strong>Delete (N)</strong>, <strong>Delete All</strong></td>
    </tr>
    <tr>
      <td align="left"><strong>Files</strong></td>
      <td align="left"><strong>View</strong> (Original + AI Text), <strong>Download</strong>, <strong>Rename</strong>, <strong>Delete</strong> (soft-delete), <strong>Select for chat</strong></td>
      <td align="left"><strong>Select</strong> (multi-checkbox), <strong>All</strong>, <strong>Delete (N)</strong>, <strong>Delete All</strong></td>
    </tr>
    <tr>
      <td align="left"><strong>Recently Deleted</strong></td>
      <td align="left"><strong>View</strong> (Original + AI Text), <strong>Download</strong>, <strong>Rename</strong>, <strong>Recover</strong> (restores to Qdrant + BM25), <strong>Delete Forever</strong></td>
      <td align="left">Collapsible count badge, <strong>Select</strong>, <strong>All</strong>, <strong>Recover (N)</strong>, <strong>Delete (N)</strong>, <strong>Delete All</strong></td>
    </tr>
  </tbody>
</table>

### 📄 Original File Preview Viewer (`Original` | `AI Text`)
Clicking **View** on any active or deleted file opens the rich preview modal:
- **Images (`.png`, `.jpg`, `.jpeg`, `.webp`, `.bmp`, `.tiff`):** Displays the actual uploaded image inline via `/api/documents/{doc_id}/raw`.
- **PDF & HTML:** Renders directly inside an embedded frame (HTML preview runs inside a sandboxed `<iframe>`).
- **Word (`.docx`), PowerPoint (`.pptx`), Excel/CSV:** Server-side HTML renderer displays headings, bold/italic formatting, slides, speaker notes, tables, and embedded images cleanly.
- **Code & Markdown:** Syntax-highlighted via `highlight.js` and rendered via `marked.js`.
- **`AI Text` Tab:** Switch tabs anytime to inspect extracted OCR text, SmolVLM visual descriptions, and indexed chunks.

---

## 🔒 Security, Privacy & Guardrails

DocuSpace AI enforces a **5-layer defense-in-depth architecture** ([app/security.py](app/security.py)):

1. **PII & Secret Redaction (`PIIRedactor`):** Masks API keys (`sk-`, `ghp_`, `AKIA`, `AIza`), Bearer tokens, Aadhaar, PAN, SSN, credit cards, emails, and phone numbers via Microsoft Presidio + regex before indexing, logging, or outputting.
2. **Prompt Injection Guard (`PromptInjectionGuard`):** Scans user prompts and ingested chunks using both regex heuristics and `protectai/deberta-v3-base-prompt-injection-v2`.
3. **RBAC & Tenant Pre-Filtering:** Enforces `allowed_roles` (`admin`, `hr`, `engineering`, `finance`, `public`) and `tenant_id` filters directly inside Qdrant and BM25 queries *before* ranking or LLM generation.
4. **Prompt Sandboxing & Abstention Gate:** Retrieved evidence is wrapped inside `<untrusted_context>` delimiters; queries below `rerank_min_score` (`0.06`) safely abstain rather than hallucinating.
5. **Audit Logging & Output Sanitizer:** Strips internal delimiters, validates inline `[N]` citation IDs, redacts accidental secrets, and writes SHA-256 query hashes + latency traces to `logs/audit_logs.jsonl`.

---

## 📁 Project Structure

```text
DocuSpace AI Google Colab Setup/
├── app/
│   ├── __init__.py          # Package initializer
│   ├── config.py            # Settings, allowed extensions, RBAC hierarchy & RAG_* env vars
│   ├── ingestion.py         # Multimodal parsers, table detection & Parent-Child chunking
│   ├── retrieval.py         # Qdrant (BGE-M3), BM25, RRF fusion, Reranker, File/Trash lifecycle
│   ├── llm.py               # 4-bit Qwen3-8B engine, smooth streaming & grounded prompts
│   ├── graph.py             # LangGraph 10-node CRAG workflow & overview query router
│   ├── security.py          # Presidio PII redaction, DeBERTa guard, RBAC & audit logger
│   ├── evals.py             # Built-in end-to-end RAG evaluation harness
│   ├── server.py            # FastAPI app, SSE streaming, cached SessionStore & CRUD endpoints
│   └── static/
│       └── index.html       # Minimalist SaaS Chat + Original Viewer + Trash management UI
├── tests/
│   └── test_pipeline.py     # Pytest suite (PII, RBAC, SSRF, RRF, tables, CRUD, trash, shield)
├── colab_dashboard.py       # Interactive ipywidgets Colab Control Panel (5 action buttons)
├── launch_colab.py          # CLI/one-click Colab server bootstrapper & process cleanup
├── DocuSpace_AI_Colab.ipynb # Self-contained Colab notebook (Step 1 Setup + Step 2 Control Panel)
├── requirements.txt         # Python package requirements
├── LICENSE                  # MIT License
└── README.md                # Documentation
```

---

## ⚡ Configuration & Tuning

All parameters in [app/config.py](app/config.py) can be overridden via environment variables:

<table>
  <thead>
    <tr>
      <th align="center">Environment Variable</th>
      <th align="center">Default</th>
      <th align="center">Description</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td align="left"><code>RAG_BASE_DIR</code></td>
      <td align="left">Drive / <code>./rag_workspace</code></td>
      <td align="left">Directory storing <code>docs/</code>, <code>qdrant_db/</code>, <code>bm25_index/</code>, <code>chats/</code>, <code>logs/</code></td>
    </tr>
    <tr>
      <td align="left"><code>RAG_LLM_MODEL</code></td>
      <td align="left"><code>unsloth/Qwen3-8B-unsloth-bnb-4bit</code></td>
      <td align="left">Hugging Face 4-bit causal LLM ID</td>
    </tr>
    <tr>
      <td align="left"><code>RAG_EMBED_MODEL</code></td>
      <td align="left"><code>BAAI/bge-m3</code></td>
      <td align="left">Dense embedding model ID</td>
    </tr>
    <tr>
      <td align="left"><code>RAG_RERANK_MODEL</code></td>
      <td align="left"><code>BAAI/bge-reranker-v2-m3</code></td>
      <td align="left">Cross-encoder reranker model ID</td>
    </tr>
    <tr>
      <td align="left"><code>RAG_VLM_MODEL</code></td>
      <td align="left"><code>HuggingFaceTB/SmolVLM-500M-Instruct</code></td>
      <td align="left">Vision model for image analysis</td>
    </tr>
    <tr>
      <td align="left"><code>RAG_DENSE_TOP_K</code></td>
      <td align="left"><code>18</code></td>
      <td align="left">Top semantic matches fetched from Qdrant</td>
    </tr>
    <tr>
      <td align="left"><code>RAG_BM25_TOP_K</code></td>
      <td align="left"><code>18</code></td>
      <td align="left">Top keyword matches fetched from BM25</td>
    </tr>
    <tr>
      <td align="left"><code>RAG_RRF_TOP_K</code></td>
      <td align="left"><code>15</code></td>
      <td align="left">Candidates kept after RRF fusion before reranking</td>
    </tr>
    <tr>
      <td align="left"><code>RAG_RERANK_TOP_K</code></td>
      <td align="left"><code>5</code></td>
      <td align="left">Final chunks passed to generation on focused queries</td>
    </tr>
    <tr>
      <td align="left"><code>RAG_RERANK_MIN_SCORE</code></td>
      <td align="left"><code>0.06</code></td>
      <td align="left">Minimum normalized reranker confidence before abstaining</td>
    </tr>
    <tr>
      <td align="left"><code>RAG_MAX_CONTEXT_CHARS</code></td>
      <td align="left"><code>10500</code></td>
      <td align="left">Maximum context budget (used in full for overview/table queries)</td>
    </tr>
    <tr>
      <td align="left"><code>RAG_MAX_NEW_TOKENS</code></td>
      <td align="left"><code>512</code></td>
      <td align="left">Maximum tokens generated per response</td>
    </tr>
    <tr>
      <td align="left"><code>RAG_MOCK_MODE</code></td>
      <td align="left"><code>0</code></td>
      <td align="left">Set to <code>1</code> to run UI/API/tests on CPU without downloading GPU models</td>
    </tr>
  </tbody>
</table>

---

## 🧪 Running Tests

DocuSpace AI includes an offline deterministic mock mode (`RAG_MOCK_MODE=1`) so all retrieval, security, ingestion, viewer, and trash workflows can be tested rapidly on CPU:

```bash
pytest -q tests/test_pipeline.py
```

Or click **`Run Tests`** directly inside the Colab Control Panel.

---

## 🔧 Troubleshooting & FAQ

- **`CUDA out of memory` when restarting server:** Click **`Fix GPU & Locks`** in the Colab Control Panel (it terminates lingering `app.server:app` / port `8000` processes and frees GPU VRAM). If another notebook cell holds GPU memory, do **Runtime -> Restart session** once and re-run Step 1 & Step 2 (`/content/hf_cache` remains intact).
- **Why does initial Colab startup take ~3–4 minutes?** Google Colab assigns fresh ephemeral VMs after idle disconnects, so dependencies and model weights (~12–14 GB) must be cached once per new VM. Re-launching inside an active runtime skips downloads completely and boots from local cache.
- **How do I re-index an existing PDF after upgrading table/overview chunking?** Open the file menu in the sidebar -> **Delete** -> **Delete Forever** in Recently Deleted, then re-upload the file once so it indexes with the updated `Document Overview` structure.
- **Can I test the UI and security features without a GPU?** Yes — set `RAG_MOCK_MODE=1` and launch `uvicorn app.server:app --port 8000` to test all upload, viewer, trash, and guard features on CPU.

---

## 📜 License

This project is released under the [MIT License](LICENSE) — Copyright © 2026 **dipzz0**.
