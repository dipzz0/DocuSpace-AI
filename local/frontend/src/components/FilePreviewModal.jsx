import React, { useEffect, useMemo, useState } from "react";
import { marked } from "marked";
import hljs from "highlight.js";

export function FilePreviewModal({
  open,
  docView,
  loading,
  error,
  metaFallback,
  onClose,
  onAskAI,
  onRecover,
}) {
  const [tab, setTab] = useState("original");

  useEffect(() => {
    if (open) setTab("original");
  }, [open, docView?.doc_id]);

  const aiHtml = useMemo(() => {
    if (!docView?.content) return "";
    return marked.parse(docView.content, { gfm: true });
  }, [docView]);

  const mdHtml = useMemo(() => {
    if (docView?.preview_kind !== "markdown") return "";
    const txt = docView.raw_text || docView.content || "";
    return marked.parse(txt, { gfm: true });
  }, [docView]);

  const codeHtml = useMemo(() => {
    if (docView?.preview_kind !== "code") return "";
    const txt = docView.raw_text || docView.content || "";
    try {
      const lang = (docView.file_ext || "").replace(".", "");
      if (lang && hljs.getLanguage(lang)) {
        return hljs.highlight(txt, { language: lang }).value;
      }
      return hljs.highlightAuto(txt).value;
    } catch {
      return "";
    }
  }, [docView]);

  if (!open) return null;

  const isTrashed = Boolean(docView?.is_trashed ?? metaFallback?.is_trashed);
  const trashParam = isTrashed ? "?include_trash=true" : "";
  const docId = docView?.doc_id || metaFallback?.doc_id;
  const rawUrl = docId ? `/api/documents/${docId}/raw${trashParam}` : "";
  const downloadUrl = docId ? `/api/documents/${docId}/download${trashParam}` : "";
  const filename = docView?.filename || metaFallback?.filename || "Document";

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6">
      <div className="w-full max-w-5xl max-h-[88dvh] bg-[#1e1e1e] border border-white/15 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-white/10 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h2 className="text-sm sm:text-base font-semibold text-white truncate">{filename}</h2>
              {isTrashed && (
                <span className="px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-500/30 text-[10px] font-medium text-rose-300 shrink-0">
                  Deleted
                </span>
              )}
            </div>
            <div className="text-[11px] text-neutral-400 mt-0.5">
              {loading
                ? "Loading original file..."
                : `${docView?.file_ext || ""} • ${docView?.chunk_count || 0} indexed chunks${
                    isTrashed ? " • Recently Deleted" : ""
                  }`}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <div className="flex items-center bg-white/[0.05] p-0.5 rounded-lg border border-white/10">
              <button
                type="button"
                onClick={() => setTab("original")}
                className={
                  tab === "original"
                    ? "px-2.5 py-1 rounded-md text-xs font-medium bg-white/15 text-white transition"
                    : "px-2.5 py-1 rounded-md text-xs font-medium text-neutral-400 hover:text-neutral-200 transition"
                }
              >
                Original
              </button>
              <button
                type="button"
                onClick={() => setTab("indexed")}
                className={
                  tab === "indexed"
                    ? "px-2.5 py-1 rounded-md text-xs font-medium bg-white/15 text-white transition"
                    : "px-2.5 py-1 rounded-md text-xs font-medium text-neutral-400 hover:text-neutral-200 transition"
                }
              >
                AI Text
              </button>
            </div>

            {!isTrashed && docId && (
              <button
                type="button"
                onClick={() => onAskAI(docId)}
                className="px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-xs font-medium text-emerald-300 transition"
              >
                Ask AI
              </button>
            )}

            {isTrashed && docId && (
              <button
                type="button"
                onClick={() => onRecover(docId)}
                className="px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-xs font-medium text-emerald-300 transition"
              >
                Recover
              </button>
            )}

            {docId && (
              <a
                href={downloadUrl}
                download={filename}
                className="px-3 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-xs font-medium text-neutral-200 transition"
              >
                Download
              </a>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-white/10 text-neutral-400 hover:text-white text-lg leading-none"
            >
              &times;
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 text-sm text-neutral-200 prose-chat leading-relaxed">
          {loading ? (
            <div className="text-neutral-400 text-xs">Loading document...</div>
          ) : error ? (
            <div className="text-rose-400">{error}</div>
          ) : !docView ? (
            <div className="text-rose-400">Could not load document preview.</div>
          ) : tab === "indexed" ? (
            aiHtml ? (
              <div dangerouslySetInnerHTML={{ __html: aiHtml }} />
            ) : (
              <div className="text-neutral-400 text-xs">No indexed text available.</div>
            )
          ) : docView.preview_kind === "image" && docView.has_raw_file ? (
            <div className="flex flex-col items-center justify-center min-h-[260px] bg-[#141414] border border-white/10 rounded-xl p-4">
              <img
                src={rawUrl}
                alt={docView.filename || "Image"}
                className="max-w-full max-h-[64dvh] object-contain rounded-lg shadow-xl"
              />
            </div>
          ) : docView.preview_kind === "pdf" && docView.has_raw_file ? (
            <iframe
              src={rawUrl}
              title={docView.filename || "PDF"}
              className="w-full h-[66dvh] rounded-xl border border-white/10 bg-neutral-900"
            />
          ) : docView.preview_kind === "html" && docView.has_raw_file ? (
            <iframe
              src={rawUrl}
              sandbox=""
              title={docView.filename || "HTML"}
              className="w-full h-[66dvh] rounded-xl border border-white/10 bg-white"
            />
          ) : docView.preview_kind === "rich_html" && docView.preview_html ? (
            <div
              className="bg-[#161616] border border-white/10 rounded-xl p-4 sm:p-6"
              dangerouslySetInnerHTML={{ __html: docView.preview_html }}
            />
          ) : docView.preview_kind === "markdown" ? (
            <div dangerouslySetInnerHTML={{ __html: mdHtml }} />
          ) : docView.preview_kind === "code" ? (
            <pre className="bg-[#141414] border border-white/10 rounded-xl p-4 overflow-x-auto text-xs">
              {codeHtml ? (
                <code className="hljs" dangerouslySetInnerHTML={{ __html: codeHtml }} />
              ) : (
                <code>{docView.raw_text || docView.content || ""}</code>
              )}
            </pre>
          ) : (
            <pre className="whitespace-pre-wrap font-sans text-sm text-neutral-200 leading-relaxed">
              {docView.raw_text || docView.content || ""}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
}
