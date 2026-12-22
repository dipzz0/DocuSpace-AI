import React from "react";

export function ConfirmModal({
  open,
  title = "Confirm Action",
  message = "Are you sure?",
  confirmLabel = "Delete",
  cancelLabel = "Cancel",
  danger = true,
  onConfirm,
  onCancel,
}) {
  if (!open) return null;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
      style={{ zIndex: 9999 }}
      className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-sm bg-[#1f1f1f] border border-white/15 rounded-2xl shadow-2xl overflow-hidden">
        <div className="p-5 space-y-2.5">
          <h3 className="text-base font-semibold text-white">{title}</h3>
          <p className="text-xs sm:text-sm text-neutral-300 leading-relaxed whitespace-pre-line">{message}</p>
        </div>
        <div className="px-5 py-3.5 bg-white/[0.03] border-t border-white/10 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-xl bg-white/[0.07] hover:bg-white/[0.13] text-xs font-medium text-neutral-200 transition"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={
              danger
                ? "px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white transition"
                : "px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white transition"
            }
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
