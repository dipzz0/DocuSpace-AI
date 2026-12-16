# DocuSpace AI

**A Dual-Mode, Zero-Trust Multimodal Enterprise RAG & Document Workspace** built with **LangGraph**, **Qdrant**, **BGE-M3**, **BGE-Reranker-v2-M3**, **SmolVLM-500M**, **DeBERTa-v3**, and **Qwen3-8B (4-bit)** — wrapped in a minimalist dark SaaS interface and a one-click Google Colab Control Panel.

[![Open In Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/dipzz0/DocuSpace-AI/blob/main/DocuSpace_AI_Colab.ipynb)
![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115%2B-009688?logo=fastapi&logoColor=white)
![LangGraph](https://img.shields.io/badge/Orchestration-LangGraph-1C3C3C)
![Qdrant](https://img.shields.io/badge/Vector%20DB-Qdrant-DC244C)
![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)

---

## 📋 Table of Contents

| No. | Section | What You'll Learn | Quick Jump |
| :-: | :--- | :--- | :---: |
| 1 | ✨ **Project Overview** | Core capabilities, dual-mode design, and key highlights | [Go ↗](#-project-overview) |
| 2 | ⚙️ **How It Works (Flow Diagrams)** | Multimodal ingestion pipeline & CRAG query lifecycle | [Go ↗](#-how-it-works-flow-diagrams) |
| 3 | 🧠 **AI Models & Hardware Placement** | Complete breakdown of all models, precision & GPU/CPU allocation | [Go ↗](#-ai-models--hardware-placement) |
| 4 | 🛠️ **Complete Tech Stack** | Frameworks, parsers, search engines, security & frontend libraries | [Go ↗](#-complete-tech-stack) |
| 5 | 🚀 **Quick Start (Google Colab)** | Zero-token one-click setup on free Colab T4 GPU | [Go ↗](#-quick-start-google-colab) |
| 6 | 🎛️ **Colab Control Panel Buttons** | Guide to all interactive launcher, update & recovery controls | [Go ↗](#-colab-control-panel-buttons) |
| 7 | 🖥️ **DocuSpace AI Interface & Features** | Complete guide to chat modes, viewer, bulk select & Recently Deleted | [Go ↗](#-docuspace-ai-interface--features) |
| 8 | 🛡️ **Security, Privacy & Guardrails** | 5-layer defense-in-depth, PII redaction & anti-hallucination gates | [Go ↗](#-security-privacy--guardrails) |
| 9 | 📁 **Project Structure** | Repository directory layout and module responsibilities | [Go ↗](#-project-structure) |
| 10 | ⚡ **Configuration & Tuning** | Customizable `RAG_*` environment variables | [Go ↗](#-configuration--tuning) |
| 11 | 🧪 **Running Tests** | Automated unit, ingestion, security & API test suite | [Go ↗](#-running-tests) |
| 12 | 🔧 **Troubleshooting & FAQ** | Common Colab GPU, lock, cache, and upload fixes | [Go ↗](#-troubleshooting--faq) |
| 13 | 📜 **License** | Open-source MIT license | [Go ↗](#-license) |

---

## ✨ Project Overview

**DocuSpace AI** is a self-hosted, privacy-first AI workspace that seamlessly switches between **General AI Chat** and **Document-Grounded Enterprise RAG** inside a single conversation thread:

- **Dual-Mode Intelligence:** Chat freely in *General Chat* mode or toggle **`Chat with files`** (auto-enabled whenever you upload or drag-and-drop files) for strictly grounded answers with interactive `[1]` source citations.
- **True Hybrid Retrieval + Cross-Encoder Reranking:** Combines dense semantic search (**Qdrant + `BAAI/bge-m3`**) and sparse lexical search (**`BM25Okapi`**) using **Reciprocal Rank Fusion (RRF)**, followed by **`BAAI/bge-reranker-v2-m3`** scoring and parent-child context expansion.
- **Full-Document & Multi-Table Awareness:** Detects document sections and Markdown tables during ingestion (`Document Overview` index) and uses sequential whole-document sampling (`get_overview_chunks`) for summaries, topic lists, and table-counting queries so middle pages are never skipped.
- **Multimodal Document & Image Understanding:** Parses PDFs (`Docling` + `RapidOCR`), ordered Word `.docx` (paragraphs, tables, textboxes, embedded images), PowerPoint `.pptx`, Excel/CSV spreadsheets, HTML, source code, and standalone images (`SmolVLM-500M` + `RapidOCR`).
- **Original File Preview + Full File Lifecycle:** View original uploaded images, PDFs, Word docs, slides, spreadsheets, and code directly inside the modal (`Original` | `AI Text` tabs), plus soft-delete to **Recently Deleted** (`View`, `Download`, `Rename`, `Recover`, `Delete Forever`, `Delete All`) with in-app confirmation prompts.
- **Zero-Trust Security Layer:** Microsoft Presidio + regex PII redaction, DeBERTa-v3 + heuristic Prompt Injection Guard, RBAC & multi-tenant pre-filtering, and `<untrusted_context>` isolation.

---

## ⚙️ How It Works (Flow Diagrams)

### 📥 Multimodal Document Ingestion Flow

```mermaid
flowchart LR
    Upload["Upload / Drag & Drop"] --> Validate["Extension & Size Check"]
    Validate -->|.pdf| PDF["Docling + RapidOCR + VLM Fallback"]
    Validate -->|.docx / .pptx / .html| Office["Ordered XML / Rich Slide & Table Parser"]
    Validate -->|.xlsx / .xls / .csv| Tabular["Pandas Markdown Table Slicer"]
    Validate -->|.png / .jpg / .webp| Image["SmolVLM-500M Vision + RapidOCR"]
    Validate -->|Code / MD / JSON / TXT| Text["Structured Loader"]

    PDF & Office & Tabular & Image & Text --> Overview["Build Document Overview & Table Index"]
    Overview --> Split["Parent-Child Chunker (1400 / 480 chars)"]
    Split --> Clean["PII Redaction & Triggered Injection Scan"]
    Clean --> Batch["Batched BGE-M3 Embeddings -> Qdrant + BM25"]
```

### 🔄 Query Routing & Document Lifecycle

```mermaid
stateDiagram-v2
    [*] --> ActiveFiles: Upload / Drop File
    ActiveFiles --> QuestionAnswering: Indexed in Qdrant + BM25
    ActiveFiles --> RecentlyDeleted: Soft Delete (Confirm Modal)
    RecentlyDeleted --> ActiveFiles: Recover (Re-indexes Qdrant + BM25)
    RecentlyDeleted --> [*]: Delete Forever / Delete All (Confirm Modal)
```

---

## 🧠 AI Models & Hardware Placement

DocuSpace AI is engineered to fit comfortably inside a single **16 GB T4 GPU** (~7.3–9.5 GB VRAM allocated) by offloading non-generation security/layout models to CPU and moving the Vision model on-demand:

| Component | Model ID | Precision / Runtime | Device | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| **Chat & RAG LLM** | `unsloth/Qwen3-8B-unsloth-bnb-4bit` | 4-bit NF4 + FP16 compute (`sdpa`) | **GPU** | Streaming answers, query rewriting, grounded RAG synthesis |
| **Dense Embeddings** | `BAAI/bge-m3` | FP16 (1024-dim vectors) | **GPU** | Semantic similarity retrieval in Qdrant |
| **Cross-Encoder Reranker** | `BAAI/bge-reranker-v2-m3` | FP16 (sigmoid scoring) | **GPU** | Deep query-chunk relevance re-scoring & hallucination gating |
| **Vision Language Model** | `HuggingFaceTB/SmolVLM-500M-Instruct` | FP16 (on-demand load/offload) | **GPU -> CPU** | Visual understanding of charts, photos & scanned pages |
| **Prompt Injection Guard** | `protectai/deberta-v3-base-prompt-injection-v2` | Sequence Classification | **CPU** | Detects adversarial jailbreaks & indirect document injections |
| **OCR & PDF Layout** | `Docling` + `RapidOCR` (ONNX) | CPU / ONNXRuntime | **CPU** | Table structure extraction & scanned image/PDF text OCR |
| **PII Engine** | `Microsoft Presidio` + `en_core_web_sm` | NLP + Regex | **CPU** | Masks emails, phones, API keys, Aadhaar, PAN, SSN, cards |

---

## 🛠️ Complete Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **API & Streaming Server** | `FastAPI`, `Uvicorn`, `Pydantic`, Async `asyncio.Queue` SSE Token Coalescer |
| **Workflow & State** | `LangGraph` (`StateGraph` 10-node CRAG graph), `SessionStore` (cached JSON) |
| **Vector & Lexical Search** | `Qdrant` (local persistent COSINE index), `rank-bm25` (`BM25Okapi`), Reciprocal Rank Fusion |
| **Document Parsing** | `Docling`, `RapidOCR`, `pdfplumber`, `python-docx`, `python-pptx`, `pandas`, `openpyxl`, `BeautifulSoup4`, `Pillow` |
| **AI & Quantization** | `PyTorch`, `Transformers`, `bitsandbytes`, `SentenceTransformers` |
| **Security & Guardrails** | `Presidio Analyzer/Anonymizer`, `spaCy`, `DeBERTa-v3`, Custom Regex Guards |
| **Frontend UI** | Single-file `HTML5`, `Tailwind CSS`, `marked.js`, `highlight.js` (zero build step) |
| **Colab Control Panel** | `ipywidgets`, Google Colab Proxy & Google Drive persistence |
| **Testing** | `pytest`, FastAPI `TestClient`, built-in RAG evaluation suite |

---

## 🚀 Quick Start (Google Colab)

You can run **DocuSpace AI** completely free on Google Colab (**T4 GPU**) in one click — no external API keys required.

### 📓 Option A: Open Notebook Directly
1. Click the badge at the top: [![Open In Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/dipzz0/DocuSpace-AI/blob/main/DocuSpace_AI_Colab.ipynb)
2. Go to **Runtime -> Change runtime type -> T4 GPU**.
3. Run **Step 1** (complete standalone setup — click **Show code** anytime to view the full codebase) and then run **Step 2** to open the **Colab Control Panel**.

### ⚡ Option B: Paste One-Click Launcher into Any Colab Cell

```python
import subprocess, sys
from pathlib import Path

repo_url = "https://github.com/dipzz0/DocuSpace-AI.git"
repo = Path("/content/DocuSpace_AI_repo")

if (repo / ".git").exists():
    subprocess.run(["git", "-C", str(repo), "remote", "set-url", "origin", repo_url], check=True)
    subprocess.run(["git", "-C", str(repo), "pull", "--ff-only"], check=True)
else:
    subprocess.run(["git", "clone", repo_url, str(repo)], check=True)

if str(repo) not in sys.path:
    sys.path.insert(0, str(repo))

import importlib, colab_dashboard
importlib.reload(colab_dashboard)
colab_dashboard.show_dashboard()
```

> **Note:** On a brand-new Colab runtime, clicking **Launch / Start** installs dependencies and caches the open-source models into `/content/hf_cache` once (~3–4 min). Subsequent launches within the session load strictly from local cache without Hugging Face network requests. Your uploaded files, Qdrant database, BM25 index, and chats persist in Google Drive (`MyDrive/DocuSpace_AI`).

---

## 🎛️ Colab Control Panel Buttons

Running `colab_dashboard.show_dashboard()` displays an interactive widget dashboard right inside Colab without blocking the cell:

| Control Button | Action | When to Use |
| :--- | :--- | :--- |
| **Launch / Start** | Mounts Google Drive, ensures packages & model cache, stops stale processes, starts `uvicorn` in background, and displays the clickable **`Open DocuSpace AI UI`** link. | Starting your workspace in a fresh or stopped session. |
| **Refresh & Update** | Pulls latest commits from GitHub. Hot-reloads if only UI changed; restarts backend cleanly if Python code changed. Your open UI tab auto-refreshes when focused. | Getting the latest UI/backend updates cleanly. |
| **Fix GPU & Locks** | Kills zombie port `8000` / GPU processes, clears stale `qdrant_db/.lock`, checks `nvidia-smi` free VRAM, verifies cache, and restarts cleanly. | Fixing CUDA OOM errors or locked database states in 1 click. |
| **Run Tests** | Runs `pytest -q tests/test_pipeline.py` and displays pass/fail logs inside the dashboard. | Verifying ingestion, retrieval, CRUD, trash & security guards. |
| **Stop Server** | Terminates the server and releases all GPU VRAM cleanly. | Freeing GPU memory without restarting the Colab runtime. |

---

## 🖥️ DocuSpace AI Interface & Features

### 💬 Top Bar & Chat Workspace
- **Mode Switch (`Chat with files` pill):** Toggle between **General Chat** (pure LLM conversation, isolated from file history) and **Chat with files** (strictly document-grounded RAG). Switching back from file chat to General Chat isolates history automatically so the assistant never gets stuck in prior document context.
- **Document Picker (`All files` dropdown):** Select one or multiple specific documents to scope retrieval, or query across all active files.
- **Smart Upload & Drag-and-Drop:** Drop files anywhere on the window (or click `+` / `+ Add`). Uploading files in General Chat automatically switches **`Chat with files` ON** and selects your newly uploaded file(s). Closing or clicking `Cancel` mid-upload opens a **`Cancel Upload?` (`Continue` vs `Cancel Upload`)** confirmation prompt.
- **Interactive Citations (`[1]`, `[2]`) & Sources Drawer:** Click any inline citation badge to inspect the exact retrieved source snippet and section metadata in the right Evidence Drawer.
- **Auto-Refresh Sync:** When the backend/UI updates, focusing your open DocuSpace browser tab automatically reloads to the latest version when idle.

### 📂 Sidebar Management (`Chats`, `Files`, `Recently Deleted`)
Every sidebar section supports full management with clean in-app confirmation modals before any deletion:

| Section | Single-Item Actions | Bulk & Safety Controls |
| :--- | :--- | :--- |
| **Chats** | Open, **Rename**, **Delete** (with confirmation) | **Select** (multi-checkbox), **All**, **Delete (N)**, **Delete All** |
| **Files** | **View** (Original + AI Text), **Download**, **Rename**, **Delete** (soft-delete), **Select for chat** | **Select** (multi-checkbox), **All**, **Delete (N)**, **Delete All** |
| **Recently Deleted** | **View** (Original + AI Text), **Download**, **Rename**, **Recover** (restores to Qdrant + BM25), **Delete Forever** | Collapsible count badge, **Select**, **All**, **Recover (N)**, **Delete (N)**, **Delete All** |

### 🖼️ Original File Preview Viewer (`Original` | `AI Text`)
Clicking **View** on any active or deleted file opens the rich preview modal:
- **Images (`.png`, `.jpg`, `.jpeg`, `.webp`, `.bmp`, `.tiff`):** Displays the actual uploaded image inline via `/api/documents/{doc_id}/raw`.
- **PDF & HTML:** Renders directly inside an embedded frame (HTML preview runs inside a sandboxed `<iframe>`).
- **Word (`.docx`), PowerPoint (`.pptx`), Excel/CSV:** Server-side HTML renderer displays headings, bold/italic formatting, slides, speaker notes, tables, and embedded images cleanly.
- **Code & Markdown:** Syntax-highlighted via `highlight.js` and rendered via `marked.js`.
- **`AI Text` Tab:** Switch tabs anytime to inspect extracted OCR text, SmolVLM visual descriptions, and indexed chunks.

---

## 🛡️ Security, Privacy & Guardrails

DocuSpace AI enforces a **5-layer defense-in-depth architecture** ([app/security.py](app/security.py)):

1. **PII & Secret Redaction (`PIIRedactor`):** Masks API keys (`sk-`, `ghp_`, `AKIA`, `AIza`), Bearer tokens, Aadhaar, PAN, SSN, credit cards, emails, and phone numbers via Microsoft Presidio + regex before indexing, logging, or outputting.
2. **Prompt Injection Guard (`PromptInjectionGuard`):** Scans user prompts and ingested chunks using both regex heuristics and `protectai/deberta-v3-base-prompt-injection-v2`.
3. **RBAC & Tenant Pre-Filtering:** Enforces `allowed_roles` (`admin`, `hr`, `engineering`, `finance`, `public`) and `tenant_id` filters directly inside Qdrant and BM25 queries *before* ranking or LLM generation.
4. **Prompt Sandboxing & Abstention Gate:** Retrieved evidence is wrapped inside `<untrusted_context>` delimiters; queries below `rerank_min_score` (`0.06`) safely abstain rather than hallucinating.
5. **Audit Logging & Output Sanitizer:** Strips internal delimiters, validates inline `[N]` citation IDs, redacts accidental secrets, and writes SHA-256 query hashes + latency traces to `logs/audit_logs.jsonl`.

---

## 📁 Project Structure

```text
DocuSpace-AI/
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
├── DocuSpace_AI_Colab.ipynb # Ready-to-run Colab notebook with one-click launcher cell
├── requirements.txt         # Python package requirements
├── LICENSE                  # MIT License
└── README.md                # Documentation
```

---

## ⚡ Configuration & Tuning

All parameters in [app/config.py](app/config.py) can be overridden via environment variables:

| Environment Variable | Default | Description |
| :--- | :--- | :--- |
| `RAG_BASE_DIR` | Drive / `./rag_workspace` | Directory storing `docs/`, `qdrant_db/`, `bm25_index/`, `chats/`, `logs/` |
| `RAG_LLM_MODEL` | `unsloth/Qwen3-8B-unsloth-bnb-4bit` | Hugging Face 4-bit causal LLM ID |
| `RAG_EMBED_MODEL` | `BAAI/bge-m3` | Dense embedding model ID |
| `RAG_RERANK_MODEL` | `BAAI/bge-reranker-v2-m3` | Cross-encoder reranker model ID |
| `RAG_VLM_MODEL` | `HuggingFaceTB/SmolVLM-500M-Instruct` | Vision model for image analysis |
| `RAG_DENSE_TOP_K` | `18` | Top semantic matches fetched from Qdrant |
| `RAG_BM25_TOP_K` | `18` | Top keyword matches fetched from BM25 |
| `RAG_RRF_TOP_K` | `15` | Candidates kept after RRF fusion before reranking |
| `RAG_RERANK_TOP_K` | `5` | Final chunks passed to generation on focused queries |
| `RAG_RERANK_MIN_SCORE` | `0.06` | Minimum normalized reranker confidence before abstaining |
| `RAG_MAX_CONTEXT_CHARS` | `10500` | Maximum context budget (used in full for overview/table queries) |
| `RAG_MAX_NEW_TOKENS` | `512` | Maximum tokens generated per response |
| `RAG_MOCK_MODE` | `0` | Set to `1` to run UI/API/tests on CPU without downloading GPU models |

---

## 🧪 Running Tests

DocuSpace AI includes an offline deterministic mock mode (`RAG_MOCK_MODE=1`) so all retrieval, security, ingestion, viewer, and trash workflows can be tested rapidly on CPU:

```bash
pytest -q tests/test_pipeline.py
```

Or click **`Run Tests`** directly inside the Colab Control Panel.

---

## 🔧 Troubleshooting & FAQ

- **`CUDA out of memory` when restarting server:** Click **`Fix GPU & Locks`** in the Colab Control Panel (it terminates lingering `app.server:app` / port `8000` processes and frees GPU VRAM). If another notebook cell holds GPU memory, do **Runtime -> Restart session** once and run the launcher cell again (`/content/hf_cache` remains intact).
- **Why does initial Colab startup take ~3–4 minutes?** Google Colab assigns fresh ephemeral VMs after idle disconnects, so dependencies and model weights (~12–14 GB) must be cached once per new VM. Re-launching inside an active runtime skips downloads completely and boots from local cache.
- **How do I re-index an existing PDF after upgrading table/overview chunking?** Open the file menu in the sidebar -> **Delete** -> **Delete Forever** in Recently Deleted, then re-upload the file once so it indexes with the updated `Document Overview` structure.
- **Can I test the UI and security features without a GPU?** Yes — set `RAG_MOCK_MODE=1` and launch `uvicorn app.server:app --port 8000` to test all upload, viewer, trash, and guard features on CPU.

---

## 📜 License

This project is released under the [MIT License](LICENSE).
