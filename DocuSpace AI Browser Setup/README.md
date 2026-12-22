# DocuSpace AI Browser Setup

100% **Browser-Native Dual-Mode Hybrid RAG & Multi-Provider AI Workspace** built with **React**, **Vite**, **Tailwind CSS**, **IndexedDB**, **PDF.js**, **Mammoth**, **SheetJS**, **JSZip**, and **Transformers.js**, with a zero-secret **Vercel Edge Proxy (`/api/proxy`)** for full 11-provider support.

## Key Features

- **Exact Same SaaS UI & Controls:** Identical layout, colors, dual-mode toggle (`Chat with files`), **`DocuSpace AI` (Built-in Free AI)** + nested model selector (`OpenRouter`, `ChatGPT`, `Gemini`, `Claude`, `Grok`, `More`), right-side Settings & Usage drawer, Evidence Drawer, Original File Preview modal, and Recently Deleted trash.
- **Zero Python Backend Required:** Runs entirely in your browser using **IndexedDB** (`documents`, `sessions`, `settings`, `model_usage`) + client-side **BM25 + RRF + Transformers.js** hybrid search.
- **Multimodal Document Parsing:** Supports PDFs (`pdfjs-dist` + Vision OCR fallback for scanned pages), Word `.docx` (`mammoth`), Excel/CSV (`xlsx`), PowerPoint `.pptx` (`jszip`), HTML, Markdown, Code, and Images.
- **Vercel-Ready (`vercel.json` + `api/proxy.js`):** One-click Vercel deploy (`Root Directory: DocuSpace AI Browser Setup`). Add an optional **`OPENROUTER_API_KEY`** environment variable in Vercel so visitors can chat immediately in **`DocuSpace AI`** built-in mode — and still add their own personal API keys in Settings anytime.

## Run Locally

```bash
npm install
npm run dev
```

## Deploy to Vercel

1. Import **`dipzz0/DocuSpace-AI`** on [Vercel](https://vercel.com/new).
2. Set **Root Directory** to **`DocuSpace AI Browser Setup`**.
3. Framework Preset: **Vite** -> Build Command: `npm run build` -> Output Directory: `dist`.
4. *(Optional for built-in `DocuSpace AI` mode)* In **Environment Variables**, add `OPENROUTER_API_KEY` (stored strictly server-side on Vercel Edge, never exposed to client JS).
5. Click **Deploy**.

## License

MIT License — Copyright (c) 2026 [dipzz0](https://github.com/dipzz0)
