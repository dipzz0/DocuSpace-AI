<h1 align="center">DocuSpace AI — Browser Edition</h1>

<p align="center">
  <strong>100% Browser-Native, Dual-Mode Hybrid RAG &amp; Multi-Provider AI Workspace</strong> built with <strong>React</strong>, <strong>Vite</strong>, <strong>Tailwind CSS</strong>, <strong>IndexedDB</strong>, <strong>PDF.js</strong>, <strong>Mammoth</strong>, <strong>SheetJS</strong>, <strong>JSZip</strong>, and <strong>Transformers.js</strong> — paired with a zero-secret <strong>Vercel Edge Proxy (<code>/api/proxy</code>)</strong> and a built-in <strong><code>DocuSpace AI</code></strong> mode.
</p>

<p align="center">
  <a href="../README.md"><img src="https://img.shields.io/badge/%E2%86%90%20DocuSpace%20AI%20Hub-All%20Editions-10b981" alt="Back to Hub" /></a>
  <img src="https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black" alt="React" />
  <img src="https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white" alt="Vite" />
  <img src="https://img.shields.io/badge/Embeddings-Transformers.js-FF6F00" alt="Transformers.js" />
  <img src="https://img.shields.io/badge/Storage-IndexedDB-3B82F6" alt="IndexedDB" />
  <img src="https://img.shields.io/badge/Deploy-Vercel%20Ready-000000?logo=vercel&logoColor=white" alt="Vercel" />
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
      <td align="left">Browser-native architecture, built-in <code>DocuSpace AI</code> mode &amp; dual-mode chat</td>
      <td align="left"><a href="#-project-overview">Go ↗</a></td>
    </tr>
    <tr>
      <td align="left">2</td>
      <td align="left"><strong>How It Works (Workflow Diagrams)</strong></td>
      <td align="left">Client-side ingestion, direct Vision chat &amp; Edge CORS proxy routing</td>
      <td align="left"><a href="#-how-it-works-workflow-diagrams">Go ↗</a></td>
    </tr>
    <tr>
      <td align="left">3</td>
      <td align="left"><strong>AI Models &amp; Providers</strong></td>
      <td align="left">Built-in free pool, client-side WASM embeddings &amp; 11 supported providers</td>
      <td align="left"><a href="#-ai-models--providers">Go ↗</a></td>
    </tr>
    <tr>
      <td align="left">4</td>
      <td align="left"><strong>Complete Tech Stack</strong></td>
      <td align="left">Frontend frameworks, client parsers, vector/BM25 search &amp; Edge runtime</td>
      <td align="left"><a href="#-complete-tech-stack">Go ↗</a></td>
    </tr>
    <tr>
      <td align="left">5</td>
      <td align="left"><strong>Quick Start (Local &amp; Vercel Deploy)</strong></td>
      <td align="left">1-click Vercel deploy, optional server key &amp; local Vite dev server</td>
      <td align="left"><a href="#-quick-start-local--vercel-deploy">Go ↗</a></td>
    </tr>
    <tr>
      <td align="left">6</td>
      <td align="left"><strong>Work Interface &amp; Features</strong></td>
      <td align="left">Composer, model switcher, Settings drawer, file viewer &amp; trash lifecycle</td>
      <td align="left"><a href="#-work-interface--features">Go ↗</a></td>
    </tr>
    <tr>
      <td align="left">7</td>
      <td align="left"><strong>Project Structure</strong></td>
      <td align="left">Exact directory tree and file responsibilities</td>
      <td align="left"><a href="#-project-structure">Go ↗</a></td>
    </tr>
    <tr>
      <td align="left">8</td>
      <td align="left"><strong>Security &amp; Privacy</strong></td>
      <td align="left">Server-side key isolation, allowlisted proxy, injection &amp; PII guards</td>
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

**DocuSpace AI Browser Edition** runs **without any Python backend or external database**. All document parsing, local embeddings, hybrid BM25 + dense retrieval, chat history, and personal API keys stay inside your own browser (**IndexedDB**):

- **Built-in `DocuSpace AI` Mode (Zero User Key Needed):** When deployed on Vercel with an optional server-side `OPENROUTER_API_KEY`, visitors can start chatting and analyzing documents immediately in **`DocuSpace AI`** mode — with automatic fallback guidance (`Add Your Own API Key →`) if the shared quota is busy.
- **11 Bring-Your-Own-Key AI Providers:** Switch anytime to your own **`OpenRouter` (`:free` strict)**, **`ChatGPT`**, **`Gemini`**, **`Claude`**, **`Grok`**, **`Qwen`**, **`Kimi`**, **`Perplexity`**, **`Minimax`**, **`Mistral AI`**, or **`GLM`** key right from Settings.
- **Client-Side Hybrid RAG + Structure Awareness:** Combines lexical **BM25** and quantized **Transformers.js** embeddings (`Xenova/all-MiniLM-L6-v2`) using **Reciprocal Rank Fusion (RRF)**, plus live document-structure indexing for counting/topic queries (English & Hinglish).
- **Multimodal Document & Direct Vision Chat:** Parses PDFs (`pdfjs-dist` + scanned page Vision OCR), Word `.docx` (`mammoth` heading & rich HTML extraction), Excel/CSV (`xlsx`), PowerPoint `.pptx` (`jszip`), HTML, Markdown, Code, and Images — and attaches selected images directly to multimodal Vision models during chat.
- **Identical SaaS Dark UI:** Matches the Desktop SaaS workspace pixel-for-pixel, including `Chat with files` toggle, clickable `[1]` citations, Evidence Drawer, Original File Preview modal, and **Recently Deleted** recovery.

---

## 🔄 How It Works (Workflow Diagrams)

### 📥 Client-Side Multimodal Ingestion & IndexedDB Lifecycle

```mermaid
flowchart TD
    Upload["User Upload / Drag & Drop"] --> Validate["Extension Allow/Block & Size (≤ 50 MB) Check"]

    Validate -->|".pdf"| PDF["pdfjs-dist Text Extractor + Canvas Vision OCR (Scanned Pages)"]
    Validate -->|".docx"| DOCX["Mammoth HTML Headings + Rich Preview"]
    Validate -->|".xlsx / .xls / .csv"| XLS["SheetJS Multi-Sheet Markdown & HTML Tables"]
    Validate -->|".pptx"| PPTX["JSZip XML Slide Text & Notes Extractor"]
    Validate -->|".png / .jpg / .webp / .gif"| IMG["JPEG Resize (896px) + Multi-Model Vision Description"]
    Validate -->|"HTML / MD / Code / TXT"| TXT["DOMParser / Plain Text & Code Loader"]

    PDF --> Redact["Secret & Sensitive Pattern Redactor"]
    DOCX --> Redact
    XLS --> Redact
    PPTX --> Redact
    IMG --> Redact
    TXT --> Redact

    Redact --> Chunks["Overview Index + Overlapping Content Chunks (1100 / 180 chars)"]
    Chunks --> Embed["Transformers.js (Xenova/all-MiniLM-L6-v2 q8) Best-Effort Embeddings"]
    Embed --> IDB[("Browser IndexedDB (documents Store + Raw File ArrayBuffer)")]

    IDB --> Active["Active Files (Preview Original, Download, Rename, Chat Scope)"]
    Active -->|"Soft Delete"| Trash["Recently Deleted (View, Download, Recover, Delete Forever)"]
```

### 🔁 Dual-Mode Query, Hybrid Retrieval & Edge Proxy Flow

```mermaid
flowchart TD
    Query["User Message + Mode Toggle + Target Docs"] --> Guard["Input Guard (Prompt Injection Scan & Identity Shield)"]
    Guard -->|"Blocked / Identity Probe"| SafeReply["Safe Deflection Reply"]
    Guard -->|"Chat with files: OFF"| General["Normal Chat Stream (24-Turn Memory)"]
    Guard -->|"Chat with files: ON"| CheckImg{"Selected Image Files?"}

    CheckImg -->|"Yes"| AttachImg["Attach 896px JPEG + Retry Vision Caption if Missing"]
    CheckImg -->|"No"| RouteRAG
    AttachImg --> RouteRAG{"Overview / Counting / Topic Query?"}

    RouteRAG -->|"Yes"| Struct["analyzeDocumentStructure() + Even Whole-Doc Sampling"]
    RouteRAG -->|"No"| Hybrid["BM25 + Dense Cosine Embeddings -> RRF (k=60) + Phrase Boost"]

    Struct --> Gate{"Evidence or Direct Image Available?"}
    Hybrid --> Gate
    Gate -->|"No"| Abstain["Grounded Abstention (No Hallucination)"]
    Gate -->|"Yes"| ProviderRoute{"Selected Provider CORS Support?"}

    ProviderRoute -->|"Direct CORS (OpenRouter, OpenAI, Gemini)"| DirectFetch["Direct Browser Fetch to Provider API"]
    ProviderRoute -->|"Built-in DocuSpace AI or Non-CORS"| Proxy["Vercel Edge / Vite Proxy (/api/proxy)"]
    Proxy -->|"x-use-hosted-key: 1 (OpenRouter Only)"| Inject["Server Injects OPENROUTER_API_KEY Safely"]

    DirectFetch --> Out["Output Sanitizer (Citations + Secret Masking) -> SSE UI"]
    Inject --> Out
```

---

## 🤖 AI Models & Providers

<table>
  <thead>
    <tr>
      <th align="center">Category</th>
      <th align="center">Provider / Engine</th>
      <th align="center">Models Supported</th>
      <th align="center">Execution</th>
      <th align="center">Notes</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td align="left"><strong>Built-in AI</strong></td>
      <td align="left"><strong>DocuSpace AI</strong></td>
      <td align="left"><code>nvidia/nemotron-3.5-super-vl:free</code>, <code>google/gemma-4-31b-it:free</code>, <code>google/gemma-4-26b-a4b-it:free</code>, <code>nvidia/nemotron-3.5-lightning:free</code>, <code>nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free</code>, <code>z-ai/glm-5.3:free</code></td>
      <td align="left">Vercel Edge Proxy (<code>OPENROUTER_API_KEY</code>)</td>
      <td align="left">Works out-of-the-box with zero user API key</td>
    </tr>
    <tr>
      <td align="left"><strong>Browser Embeddings</strong></td>
      <td align="left"><strong>Transformers.js</strong></td>
      <td align="left"><code>Xenova/all-MiniLM-L6-v2</code> (<code>q8</code> quantized)</td>
      <td align="left">In-Browser WASM + Cache</td>
      <td align="left">Semantic similarity fused with BM25 via RRF</td>
    </tr>
    <tr>
      <td align="left"><strong>Free BYO Key</strong></td>
      <td align="left"><strong>OpenRouter</strong></td>
      <td align="left">Strictly enforced <code>:free</code> models ($0 prompt / $0 completion)</td>
      <td align="left">Direct Browser CORS</td>
      <td align="left">Live model refresh + auto-fallback on <code>429</code>/<code>503</code></td>
    </tr>
    <tr>
      <td align="left"><strong>Primary Providers</strong></td>
      <td align="left"><strong>ChatGPT</strong>, <strong>Gemini</strong>, <strong>Claude</strong>, <strong>Grok</strong></td>
      <td align="left"><code>gpt-4o</code>, <code>gpt-4.1</code>, <code>gemini-2.5-pro/flash</code>, <code>claude-sonnet-4/3.7</code>, <code>grok-3</code>, <code>grok-2-vision</code></td>
      <td align="left">Direct CORS / Edge Proxy</td>
      <td align="left">1-click switching from composer popover</td>
    </tr>
    <tr>
      <td align="left"><strong>More Providers</strong></td>
      <td align="left"><strong>Qwen</strong>, <strong>Kimi</strong>, <strong>Perplexity</strong>, <strong>Minimax</strong>, <strong>Mistral AI</strong>, <strong>GLM</strong></td>
      <td align="left"><code>qwen-max/vl-max</code>, <code>moonshot-v1-128k</code>, <code>sonar-pro</code>, <code>MiniMax-Text-01</code>, <code>mistral-large</code>, <code>glm-4-plus/4v</code></td>
      <td align="left">Vercel Edge / Vite Proxy</td>
      <td align="left">Accessible under <code>More &gt;</code> in model menu</td>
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
      <td align="left"><strong>Frontend &amp; Styling</strong></td>
      <td align="left"><code>React 18</code>, <code>Vite 6</code>, <code>Tailwind CSS 4</code>, <code>Lucide React</code>, <code>marked</code>, <code>highlight.js</code></td>
    </tr>
    <tr>
      <td align="left"><strong>Client Persistence</strong></td>
      <td align="left"><code>IndexedDB</code> (<code>docuspace_ai_browser_v1</code> — documents, binary raw blobs, sessions, settings, model usage)</td>
    </tr>
    <tr>
      <td align="left"><strong>Browser Search &amp; AI</strong></td>
      <td align="left"><code>@huggingface/transformers</code> (ONNX WASM), Custom <code>BM25</code>, Reciprocal Rank Fusion (RRF), <code>analyzeDocumentStructure</code></td>
    </tr>
    <tr>
      <td align="left"><strong>Document Parsing</strong></td>
      <td align="left"><code>pdfjs-dist</code> (bundled worker), <code>mammoth</code>, <code>xlsx</code> (SheetJS), <code>jszip</code>, Browser Canvas + <code>DOMParser</code></td>
    </tr>
    <tr>
      <td align="left"><strong>Edge Proxy &amp; Hosting</strong></td>
      <td align="left"><code>Vercel Edge Functions</code> (<code>api/proxy.js</code>), <code>vercel.json</code> SPA rewrites, Vite Dev Proxy Middleware</td>
    </tr>
  </tbody>
</table>

---

## 🚀 Quick Start (Local & Vercel Deploy)

### ☁️ Option A: 1-Step Deploy to Vercel (Recommended)
1. Open [**vercel.com/new**](https://vercel.com/new) and import **`dipzz0/DocuSpace-AI`**.
2. Set **Root Directory** to **`DocuSpace AI Browser Setup`**.
3. Verify **Application Preset** is **`Vite`** (`npm run build` → output `dist`).
4. *(Optional for built-in `DocuSpace AI` mode)* Under **Environment Variables**, add **`OPENROUTER_API_KEY`** with your OpenRouter key (`sk-or-v1-...`).
5. Click **Deploy** — live in under 60 seconds with zero database setup.

### 💻 Option B: Run Locally (Vite Dev Server)
```bash
cd "DocuSpace AI Browser Setup"
npm install
npm run dev
```
Open **`http://localhost:5173/`**. *(To test built-in `DocuSpace AI` mode locally, create a `.env.local` file with `OPENROUTER_API_KEY=sk-or-v1-...` before starting `npm run dev`.)*

---

## 💻 Work Interface & Features

- **Top Bar:** Sidebar toggle, **`DocuSpace AI`** title, smart **`Use Own Key` / `Add Free API Key`** quick button, and **Settings** gear icon.
- **Composer & Nested Model Menu:**
  - Click **`DocuSpace AI v`** to choose **`DocuSpace AI`** (`Built-in`), browse **`OpenRouter >`** strictly free models, pick **`ChatGPT`**, **`Gemini`**, **`Claude`**, **`Grok`**, open **`More >`**, or inspect **`View Usage`**.
  - Toggle **`Chat with files`** on/off anytime and scope queries using the file dropdown pill (`All files` / selected file).
  - Fallback button (**`Add Your Own API Key →`**) renders automatically inside chat if the built-in server key is unconfigured or rate-limited.
- **Right-Side Settings Drawer:**
  - **API Key Section:** Dropdown for all personal providers with `Show`, `Add New`, and confirmation-protected `Delete`, plus direct key signup links.
  - **Active Model Section:** Shows active provider, model ID, local IndexedDB request count, token totals, average latency, and `429` count.
- **Sidebar (`Chats`, `Files`, `Recently Deleted`):** Multi-select bulk actions, `View` modal (`Original` blob render + `AI Text` chunks), `Download`, `Rename`, `Recover`, and `Delete Forever`.

---

## 📁 Project Structure

```text
DocuSpace AI Browser Setup/
├── api/
│   └── proxy.js                    # Vercel Edge CORS proxy & server-side OPENROUTER_API_KEY injector
├── src/
│   ├── engine/
│   │   ├── llm.js                  # Multi-provider streaming, Vision fallback, usage tracking & prompts
│   │   ├── parsers.js              # PDF.js, Mammoth, SheetJS, JSZip, Canvas JPEG resize & chunking
│   │   ├── providers.js            # 12 provider specs (DocuSpace AI built-in + 11 BYO-key providers)
│   │   ├── retrieval.js            # BM25 + Transformers.js RRF + structure index & Hinglish/EN router
│   │   ├── security.js             # Prompt injection scan, identity shield, PII/secret redaction
│   │   └── storage.js              # IndexedDB persistence wrapper (documents, sessions, kv)
│   ├── components/
│   │   ├── ChatWorkspace.jsx       # Header, welcome cards, chat stream, composer & model popover
│   │   ├── ConfirmModal.jsx        # In-app confirmation dialogs
│   │   ├── EvidenceDrawer.jsx      # Clickable citation & source snippet inspector
│   │   ├── FilePreviewModal.jsx    # Original file preview (PDF/Image/HTML/DOCX/XLSX/Code) + AI Text
│   │   ├── SettingsDrawer.jsx      # API Key manager & Active Model usage metrics
│   │   ├── Sidebar.jsx             # Chats, Files & Recently Deleted management with bulk actions
│   │   └── UploadModal.jsx         # Drag-and-drop multi-file ingestion progress modal
│   ├── api.js                      # Browser-native API layer + on-the-fly multimodal image Vision chat
│   ├── App.jsx                     # Root app state, upload/chat handlers & toast/confirm wiring
│   ├── index.css                   # Dark SaaS theme & Markdown prose styling
│   └── main.jsx                    # React entry point
├── index.html                      # HTML entry shell
├── package.json                    # Dependencies & Vite scripts
├── package-lock.json               # Locked dependency graph
├── vercel.json                     # Vercel SPA rewrite rules (/((?!api/).*) -> /index.html)
├── vite.config.js                  # Vite build config & local /api/proxy dev middleware
└── README.md                       # Browser Edition documentation
```

---

## 🔒 Security & Privacy

- **Server-Side Key Isolation ([api/proxy.js](api/proxy.js)):** `OPENROUTER_API_KEY` stays strictly in Vercel Environment Variables and is injected only server-side when `x-use-hosted-key: 1` targets `https://openrouter.ai`. Hosted access to `/api/v1/key` and all non-OpenRouter origins is blocked (`HTTP 403`).
- **Allowlisted Edge Proxy:** Only the 11 documented AI provider origins are permitted in `ALLOWED_ORIGINS` (prevents open-proxy / SSRF abuse).
- **100% Client-Side Data Ownership:** Uploaded documents, chunks, chat histories, and personal API keys are stored strictly in your own browser's **IndexedDB**.
- **Prompt & Output Guardrails ([src/engine/security.js](src/engine/security.js)):** Blocks jailbreak attempts, wraps document excerpts inside `<untrusted_context>`, enforces identity confidentiality, and masks accidental API keys / PII (`Aadhaar`, `PAN`, `SSN`, cards, emails) before indexing and display.

---

## 📜 License

Released under the [MIT License](../LICENSE) — Copyright © 2026 [**dipzz0**](https://github.com/dipzz0).
