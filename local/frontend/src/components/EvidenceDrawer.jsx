import React from "react";

export function EvidenceDrawer({ open, title = "Sources", items = [], onClose }) {
  if (!open) return null;

  return (
    <aside className="fixed md:static inset-y-0 right-0 z-40 w-full sm:w-96 bg-[#171717] border-l border-white/[0.08] flex flex-col shrink-0">
      <div className="h-14 px-4 border-b border-white/[0.08] flex items-center justify-between">
        <span className="text-sm font-semibold text-white">{title}</span>
        <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/10 text-neutral-400">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <path d="M18 6L6 18M6 6l12 12" />
          </svg>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs text-neutral-300">
        {items.map((c) => (
          <div key={`${c.id}-${c.chunk_id}`} className="p-3 rounded-xl bg-[#242424] border border-white/10 space-y-2">
            <div className="font-semibold text-emerald-400">
              [{c.id}] {c.filename}
            </div>
            <div className="text-[11px] text-neutral-400">Section: {c.section}</div>
            <pre className="whitespace-pre-wrap font-sans text-xs text-neutral-200 bg-black/30 p-2.5 rounded-lg border border-white/5">
              {c.excerpt}
            </pre>
          </div>
        ))}
      </div>
    </aside>
  );
}
