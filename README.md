<div align="center">

# DocuSpace AI

**Multi-Edition, Multimodal Enterprise RAG & Multi-Provider AI Workspace**

[![Browser Edition](https://img.shields.io/badge/Edition-Browser%20(Vercel)-10b981)](./DocuSpace%20AI%20Browser%20Setup/README.md)
[![Desktop Edition](https://img.shields.io/badge/Edition-Desktop%20(Windows)-3B82F6)](./DocuSpace%20AI%20Desktop%20Setup/README.md)
[![Open In Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/dipzz0/DocuSpace-AI/blob/main/DocuSpace%20AI%20Google%20Colab%20Setup/DocuSpace_AI_Colab.ipynb)
![LangGraph](https://img.shields.io/badge/Orchestration-LangGraph-1C3C3C)
![Multimodal RAG](https://img.shields.io/badge/Multimodal%20RAG-PDF%20%E2%80%A2%20DOCX%20%E2%80%A2%20Vision-0EA5E9)
![Hybrid Search](https://img.shields.io/badge/Hybrid%20Search-Dense%20%2B%20BM25%20%2B%20RRF-F59E0B)
![Providers](https://img.shields.io/badge/AI%20Providers-11%20%2B%20Built--in-8B5CF6)
![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)

</div>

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
      <td align="left">Unified multi-edition architecture, dual-mode chat &amp; multimodal RAG</td>
      <td align="left"><a href="#-project-overview">Go ↗</a></td>
    </tr>
    <tr>
      <td align="left">2</td>
      <td align="left"><strong>Ecosystem Diagram</strong></td>
      <td align="left">How Browser, Desktop, and Google Colab editions branch from DocuSpace AI</td>
      <td align="left"><a href="#-ecosystem-diagram">Go ↗</a></td>
    </tr>
    <tr>
      <td align="left">3</td>
      <td align="left"><strong>Choose Your Edition</strong></td>
      <td align="left">Direct intros &amp; GitHub links for Browser, Desktop, and Google Colab</td>
      <td align="left"><a href="#-choose-your-edition">Go ↗</a></td>
    </tr>
    <tr>
      <td align="left">4</td>
      <td align="left"><strong>AI &amp; Models</strong></td>
      <td align="left">Complete model breakdown across cloud APIs, browser WASM, CPU &amp; T4 GPU</td>
      <td align="left"><a href="#-ai--models">Go ↗</a></td>
    </tr>
    <tr>
      <td align="left">5</td>
      <td align="left"><strong>Complete Tech Stack</strong></td>
      <td align="left">UI, backend/proxy, vector &amp; lexical search, parsers &amp; launchers</td>
      <td align="left"><a href="#-complete-tech-stack">Go ↗</a></td>
    </tr>
    <tr>
      <td align="left">6</td>
      <td align="left"><strong>Key Advantages</strong></td>
      <td align="left">Why DocuSpace AI runs everywhere with zero-hallucination guarantees</td>
      <td align="left"><a href="#-key-advantages">Go ↗</a></td>
    </tr>
    <tr>
      <td align="left">7</td>
      <td align="left"><strong>Security &amp; Privacy</strong></td>
      <td align="left">Defense-in-depth guards, PII redaction, server proxy isolation &amp; RBAC</td>
      <td align="left"><a href="#-security--privacy">Go ↗</a></td>
    </tr>
    <tr>
      <td align="left">8</td>
      <td align="left"><strong>License</strong></td>
      <td align="left">Open-source MIT license</td>
      <td align="left"><a href="#-license">Go ↗</a></td>
    </tr>
  </tbody>
</table>

---

## ✨ Project Overview

<p align="justify">
  <strong>DocuSpace AI</strong> is an end-to-end, privacy-focused <strong>Dual-Mode AI &amp; Enterprise Document Workspace</strong> engineered to deliver the exact same sleek dark SaaS experience across <strong>three specialized environments</strong> — <strong>Browser</strong>, <strong>Desktop</strong>, and <strong>Google Colab</strong>. It unifies free conversational AI and strict document-grounded RAG into one clean interface:
</p>

- **Dual-Mode Intelligence (`General Chat` + `Chat with files`):** Chat freely with long-turn memory or toggle **`Chat with files`** for strictly document-grounded answers with clickable `[1]` source citations and an interactive Evidence Drawer.
- **Hybrid Retrieval + Anti-Hallucination Gate:** Pairs dense semantic embeddings with sparse lexical **BM25** using **Reciprocal Rank Fusion (RRF)**, structure-aware whole-document indexing (handling English and Hinglish counting/overview queries), cross-encoder reranking, and safe abstention when evidence is missing.
- **Multimodal Document & Vision Understanding:** Supports PDFs (including scanned OCR), Word `.docx`, Excel/CSV spreadsheets, PowerPoint `.pptx`, HTML, Markdown, Source Code, and Images — complete with an **Original | AI Text** preview modal and **Recently Deleted** recovery trash.

---

## 🌐 Ecosystem Diagram

```mermaid
%%{init: {'flowchart': {'curve': 'basis'}}}%%
flowchart TD
    Core(["DocuSpace AI — Unified Dual-Mode RAG Platform"])

    Core --> Browser["DocuSpace AI Browser Setup"]
    Core --> Desktop["DocuSpace AI Desktop Setup"]
    Core --> Colab["DocuSpace AI Google Colab Setup"]

    Browser --> B_Info["Zero Backend • Vercel Ready • IndexedDB + Transformers.js • Built-in AI + 11 Providers"]
    Desktop --> D_Info["Windows PC • Control Panel • CPU BGE + Qdrant + Docling • 11 Providers"]
    Colab --> C_Info["Free T4 GPU • 5-Button Colab Panel • Qwen3-8B 4-bit + BGE-M3 + SmolVLM"]
```

---

## 🚀 Choose Your Edition

### 🌐 DocuSpace AI — Browser Edition
<p align="justify">
  A <strong>100% browser-native</strong> edition with zero Python backend required. It runs client-side <strong>Hybrid RAG</strong> using <strong>IndexedDB</strong>, <strong>Transformers.js</strong>, <strong>PDF.js</strong>, <strong>Mammoth</strong>, <strong>SheetJS</strong>, and <strong>JSZip</strong>, includes a built-in <strong><code>DocuSpace AI</code></strong> mode powered by a zero-secret <strong>Vercel Edge Proxy (<code>/api/proxy</code>)</strong>, supports direct multimodal Vision chat on uploaded images, and integrates 11 personal API providers (<strong>OpenRouter <code>:free</code></strong>, <strong>ChatGPT</strong>, <strong>Gemini</strong>, <strong>Claude</strong>, <strong>Grok</strong>, and more).
</p>

- **GitHub Folder:** [**`DocuSpace AI Browser Setup/`**](./DocuSpace%20AI%20Browser%20Setup/)
- **Full Documentation & Vercel Guide:** [**Read Browser Edition README &rarr;**](./DocuSpace%20AI%20Browser%20Setup/README.md)

### 💻 DocuSpace AI — Desktop Edition
<p align="justify">
  A <strong>self-contained Windows PC workspace</strong> with a High-DPI Tkinter <strong>Control Panel (<code>start_docuspace.bat</code>)</strong> for one-click Launch, Health Check, and Port/Lock recovery. Heavy embedding (<code>BAAI/bge-base-en-v1.5</code>), cross-encoder reranking (<code>BAAI/bge-reranker-base</code>), prompt injection detection (<code>DeBERTa-v3</code>), and OCR (<code>Docling + RapidOCR</code>) run locally on CPU while streaming fast answers from OpenRouter <code>:free</code> or 10 official cloud APIs.
</p>

- **GitHub Folder:** [**`DocuSpace AI Desktop Setup/`**](./DocuSpace%20AI%20Desktop%20Setup/)
- **Full Documentation & Windows Setup:** [**Read Desktop Edition README &rarr;**](./DocuSpace%20AI%20Desktop%20Setup/README.md)

### ☁️ DocuSpace AI — Google Colab Edition
<p align="justify">
  A <strong>fully local, open-weight T4 GPU workspace</strong> launched directly from a self-contained Jupyter notebook with a 5-button <strong><code>ipywidgets</code> Control Panel</strong>. Runs <strong>Qwen3-8B (4-bit)</strong>, <strong>BGE-M3</strong>, <strong>BGE-Reranker-v2-M3</strong>, and <strong>SmolVLM-500M</strong> inside Google Colab's free 16 GB T4 GPU with Google Drive persistence — zero external API keys required.
</p>

- **GitHub Folder:** [**`DocuSpace AI Google Colab Setup/`**](./DocuSpace%20AI%20Google%20Colab%20Setup/)
- **Full Documentation & Colab Notebook:** [**Read Colab Edition README &rarr;**](./DocuSpace%20AI%20Google%20Colab%20Setup/README.md) · [![Open In Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/dipzz0/DocuSpace-AI/blob/main/DocuSpace%20AI%20Google%20Colab%20Setup/DocuSpace_AI_Colab.ipynb)

---

## 🤖 AI & Models

<table>
  <thead>
    <tr>
      <th align="center">Capability</th>
      <th align="center">Browser Edition</th>
      <th align="center">Desktop Edition (CPU + Cloud)</th>
      <th align="center">Google Colab Edition (T4 GPU)</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td align="left"><strong>Chat &amp; Synthesis LLM</strong></td>
      <td align="left">Built-in <strong>DocuSpace AI</strong> (<code>:free</code> pool) + 11 User APIs</td>
      <td align="left"><strong>OpenRouter</strong> (<code>:free</code> pool) + 10 Direct APIs</td>
      <td align="left"><code>unsloth/Qwen3-8B-unsloth-bnb-4bit</code> (Local GPU)</td>
    </tr>
    <tr>
      <td align="left"><strong>Dense Embeddings</strong></td>
      <td align="left"><code>Xenova/all-MiniLM-L6-v2</code> (Transformers.js WASM)</td>
      <td align="left"><code>BAAI/bge-base-en-v1.5</code> (Local CPU)</td>
      <td align="left"><code>BAAI/bge-m3</code> (1024-dim GPU)</td>
    </tr>
    <tr>
      <td align="left"><strong>Reranker</strong></td>
      <td align="left">RRF (<code>k=60</code>) + Lexical Coverage &amp; Phrase Scoring</td>
      <td align="left"><code>BAAI/bge-reranker-base</code> (Local CPU)</td>
      <td align="left"><code>BAAI/bge-reranker-v2-m3</code> (Local GPU)</td>
    </tr>
    <tr>
      <td align="left"><strong>Vision &amp; Multimodal</strong></td>
      <td align="left"><code>gemma-4-31b-it:free</code>, <code>gemma-4-26b</code>, <code>nemotron-3.5-super-vl:free</code> + Direct Image Chat</td>
      <td align="left">Multi-Provider Vision APIs + <code>RapidOCR</code></td>
      <td align="left"><code>HuggingFaceTB/SmolVLM-500M-Instruct</code> + <code>RapidOCR</code></td>
    </tr>
    <tr>
      <td align="left"><strong>Injection &amp; PII Guard</strong></td>
      <td align="left">Heuristic Injection Shield + Secret/PII Regex Redactor</td>
      <td align="left"><code>protectai/deberta-v3-base-prompt-injection-v2</code> + <code>Microsoft Presidio</code></td>
      <td align="left"><code>protectai/deberta-v3-base-prompt-injection-v2</code> + <code>Microsoft Presidio</code></td>
    </tr>
  </tbody>
</table>

---

## 🧰 Complete Tech Stack

<table>
  <thead>
    <tr>
      <th align="center">Layer</th>
      <th align="center">Technologies Used Across DocuSpace AI</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td align="left"><strong>Frontend &amp; Styling</strong></td>
      <td align="left"><code>React 18</code>, <code>Vite 6</code>, <code>Tailwind CSS 4</code>, <code>Lucide Icons</code>, <code>marked.js</code>, <code>highlight.js</code></td>
    </tr>
    <tr>
      <td align="left"><strong>API, Proxy &amp; Workflow</strong></td>
      <td align="left"><code>FastAPI</code>, <code>Uvicorn</code>, <code>LangGraph</code> (10-Node CRAG Graph), <code>Vercel Edge Functions</code> (<code>api/proxy.js</code>)</td>
    </tr>
    <tr>
      <td align="left"><strong>Retrieval &amp; Storage</strong></td>
      <td align="left"><code>Qdrant</code> (Local Persistent Vector DB), <code>BM25Okapi</code>, Reciprocal Rank Fusion (RRF), Browser <code>IndexedDB</code>, Google Drive Sync</td>
    </tr>
    <tr>
      <td align="left"><strong>Multimodal Parsing</strong></td>
      <td align="left"><code>Docling</code>, <code>RapidOCR</code>, <code>pdfjs-dist</code>, <code>pdfplumber</code>, <code>Mammoth</code>, <code>python-docx</code>, <code>SheetJS (xlsx)</code>, <code>pandas</code>, <code>JSZip</code>, <code>python-pptx</code></td>
    </tr>
    <tr>
      <td align="left"><strong>Control Panels &amp; Testing</strong></td>
      <td align="left">Windows <code>Tkinter</code> Control Panel (<code>dashboard.py</code>), Colab <code>ipywidgets</code> Dashboard, <code>pytest</code>, Node Test Suite</td>
    </tr>
  </tbody>
</table>

---

## ⚡ Key Advantages

- **Run Anywhere Architecture:** Deploy globally with zero server maintenance on **Vercel** (Browser), run privately on a **Windows CPU laptop** (Desktop), or run **100% open-source weights free on T4 GPU** (Google Colab).
- **Zero-Key Instant Onboarding + Bring Your Own Key:** Browser visitors can chat immediately with built-in **`DocuSpace AI`** mode (`OPENROUTER_API_KEY` on Vercel Edge) or switch seamlessly to **11 personal API providers** (`OpenRouter :free`, `ChatGPT`, `Gemini`, `Claude`, `Grok`, `Qwen`, `Kimi`, `Perplexity`, `Minimax`, `Mistral AI`, `GLM`).
- **True Anti-Hallucination Grounding:** Combines Hybrid Search, Structure/Topic Indexing (English & Hinglish counting/summary queries), strict `<untrusted_context>` boundaries, verifiable `[1]` citations, and safe abstention when answers are absent.
- **Zero-CLI Usability & Full File Lifecycle:** Interactive Launchers/Control Panels, drag-and-drop uploads, **Original | AI Text** modal previews, **Recently Deleted** recovery trash, and per-model usage telemetry.

---

## 🔒 Security & Privacy

- **Server-Side Key Protection (Browser):** Optional hosted `OPENROUTER_API_KEY` remains strictly inside Vercel Edge Environment Variables — never leaked to client JavaScript, with `/api/v1/key` and disallowed origins blocked (`HTTP 403`).
- **Local Key & Data Isolation:** Browser files/keys stay inside your own **IndexedDB**; Desktop API keys live locally in `.env`; Colab workspaces persist in your private Google Drive.
- **Defense-in-Depth Guardrails:** Multi-layer prompt injection detection (`DeBERTa-v3` + heuristics), Microsoft Presidio + regex PII/secret redaction (`sk-`, `ghp_`, `Aadhaar`, `PAN`, `SSN`, cards, emails), RBAC/tenant pre-filtering, strict `:free` OpenRouter validation, and identity-confidentiality shielding.

---

## 📜 License

This project is released under the [MIT License](LICENSE) — Copyright © 2026 [**dipzz0**](https://github.com/dipzz0).
