# DocuSpace AI Desktop Setup

A self-contained **Dual-Mode Hybrid RAG & Multi-Provider AI Workspace** built with **FastAPI**, **LangGraph**, **Qdrant**, **BGE-Base-v1.5**, **BGE-Reranker-Base**, **DeBERTa-v3**, **Docling + RapidOCR**, **Microsoft Presidio**, and a **React + Vite + Tailwind CSS** UI — paired with a High-DPI Windows Control Panel (`dashboard.py`).

> Looking for the Google Colab GPU version? See [`dipzz0/DocuSpace-AI`](https://github.com/dipzz0/DocuSpace-AI).

## Key Features

- **Dual-Mode Chat:** Switch seamlessly between **Chat with Files** (strict document-grounded RAG with inline clickable citations `[1]` + source evidence drawer) and **General Chat** (long-turn conversational memory).
- **Multi-Provider Support:**
  - **OpenRouter (`:free` strict):** Enforces `$0.00` `:free` models with automatic rate-limit fallback & daily quota tracking.
  - **Direct Official APIs:** **ChatGPT** (`OpenAI`), **Gemini** (`Google AI Studio`), **Claude** (`Anthropic`), **Grok** (`xAI`), plus **Qwen**, **Kimi**, **Perplexity**, **Minimax**, **Mistral AI**, and **GLM** via `More`.
- **Hybrid Retrieval & Reranking:** Qdrant dense vectors + BM25 sparse keyword search merged via Reciprocal Rank Fusion (RRF) and cross-encoder reranking.
- **Security & Privacy:** Direct/indirect prompt-injection guard, PII/secret redaction, role-based access filtering, and `.env`-isolated key storage (`View`, `Add New`, `Delete` with confirmation).
- **Zero-CLI Control Panel:** Double-click `start_docuspace.bat` for one-click Launch, Health Check, Port/Lock recovery, and Stop Server.

## Setup (From Clone)

1. **Create virtual environment & install Python packages:**
   ```bash
   python -m venv venv
   venv\Scripts\activate
   pip install -r requirements.txt
   ```
2. **Build the React frontend:**
   ```bash
   cd frontend
   npm install
   npm run build
   cd ..
   ```
3. **Configure environment (optional — keys can also be added from Settings UI):**
   ```bash
   copy .env.example .env
   ```
4. **Launch DocuSpace AI:**
   Double-click **`start_docuspace.bat`** (or run `python dashboard.py`) and click **`Launch / Start DocuSpace AI`** (`http://127.0.0.1:8000`).

## Folder Structure

```text
DocuSpace AI Desktop Setup/
├── start_docuspace.bat   # 1-click Windows launcher
├── dashboard.py          # High-DPI Tkinter Control Panel
├── .env.example          # Environment template (copy to .env)
├── backend/              # FastAPI + LangGraph + Hybrid RAG + Multi-Provider LLM + Security
├── frontend/             # React + Vite + Tailwind CSS SaaS UI
├── tests/                # Automated pytest verification suite
└── requirements.txt      # Python dependencies
```

## License

MIT License — Copyright (c) 2026 [dipzz0](https://github.com/dipzz0)
