import React, { useRef, useState } from "react";

export function UploadModal({
  open,
  uploading,
  progressPct,
  progressLabel,
  statusRows,
  uploadDone,
  onFilesPicked,
  onClose,
}) {
  const inputRef = useRef(null);
  const [zoneOver, setZoneOver] = useState(false);

  if (!open) return null;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md bg-[#212121] border border-white/15 rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
          <h2 className="text-base font-semibold text-white">Upload Files</h2>
          <button onClick={onClose} className="text-neutral-400 hover:text-white text-xl leading-none">
            &times;
          </button>
        </div>

        <div className="p-5 space-y-4">
          <label
            onDragEnter={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setZoneOver(true);
            }}
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setZoneOver(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setZoneOver(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setZoneOver(false);
              if (e.dataTransfer?.files?.length) onFilesPicked(e.dataTransfer.files);
            }}
            className={`block border-2 border-dashed rounded-2xl p-7 text-center cursor-pointer transition ${
              zoneOver
                ? "border-emerald-400 bg-emerald-500/10"
                : "border-white/15 hover:border-emerald-500/60 bg-white/[0.02]"
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) onFilesPicked(e.target.files);
                e.target.value = "";
              }}
            />
            <svg className="w-8 h-8 mx-auto text-neutral-400 mb-2" fill="none" stroke="currentColor" strokeWidth="1.6" viewBox="0 0 24 24">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12" />
            </svg>
            <div className="text-sm font-medium text-white">Drag &amp; drop files here, or click to choose</div>
            <div className="text-xs text-neutral-400 mt-1">PDF, Word, PowerPoint, Excel, CSV, Text, Images, Code</div>
          </label>

          {(uploading || uploadDone) && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-emerald-400 font-medium">{progressLabel}</span>
                <div className="flex items-center gap-2.5">
                  <span className="text-neutral-400">{progressPct}%</span>
                  {uploading && (
                    <button
                      type="button"
                      onClick={onClose}
                      className="text-[11px] font-medium text-rose-400 hover:text-rose-300 transition"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
              <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-500 transition-all duration-200"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          )}

          {statusRows.length > 0 && (
            <div className="text-xs text-neutral-300 space-y-1 max-h-36 overflow-y-auto">
              {statusRows.map((row, idx) => (
                <div key={idx} className={row.error ? "text-rose-400" : row.muted ? "text-neutral-400" : "text-emerald-400"}>
                  {row.text}
                </div>
              ))}
            </div>
          )}

          {uploadDone && !uploading && (
            <div className="pt-1 flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white transition"
              >
                Done
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
