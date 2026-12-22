import React, { useEffect, useState } from "react";
import { api } from "../api";

export function SettingsModal({ open, settings, onClose, onSaved }) {
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [textModel, setTextModel] = useState("");
  const [visionModel, setVisionModel] = useState("");
  const [textModels, setTextModels] = useState([]);
  const [visionModels, setVisionModels] = useState([]);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [savedMsg, setSavedMsg] = useState("");

  useEffect(() => {
    if (!open || !settings) return;
    setApiKey("");
    setTextModel(settings.text_model || "");
    setVisionModel(settings.vision_model || "");
    setTextModels(settings.text_models || []);
    setVisionModels(settings.vision_models || []);
    setError("");
    setSavedMsg("");
  }, [open, settings]);

  if (!open) return null;

  const handleRefresh = async () => {
    setRefreshing(true);
    setError("");
    try {
      const res = await api.refreshFreeModels();
      setTextModels(res.text_models || []);
      setVisionModels(res.vision_models || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setRefreshing(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    setSavedMsg("");
    try {
      const payload = { text_model: textModel, vision_model: visionModel };
      if (apiKey.trim()) payload.openrouter_api_key = apiKey.trim();
      const updated = await api.updateSettings(payload);
      onSaved(updated);
      setSavedMsg("Saved locally inside .env");
      setTimeout(() => onClose(), 550);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-lg bg-[#212121] border border-white/15 rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-white">OpenRouter Settings (Strictly Free)</h2>
            <p className="text-[11px] text-neutral-400 mt-0.5">Only verified :free ($0.00) models are permitted</p>
          </div>
          <button onClick={onClose} className="text-neutral-400 hover:text-white text-xl leading-none">
            &times;
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-4 max-h-[80dvh] overflow-y-auto">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-neutral-300">OpenRouter API Key</label>
              {settings?.openrouter_configured ? (
                <span className="text-[11px] text-emerald-400">Saved ({settings.api_key_preview})</span>
              ) : (
                <a
                  href="https://openrouter.ai/keys"
                  target="_blank"
                  rel="noreferrer"
                  className="text-[11px] text-emerald-400 hover:underline"
                >
                  Get Free Key ↗
                </a>
              )}
            </div>
            <div className="relative">
              <input
                type={showKey ? "text" : "password"}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={
                  settings?.openrouter_configured
                    ? "Leave blank to keep existing key, or paste new sk-or-v1-..."
                    : "Paste your OpenRouter API key (sk-or-v1-...)"
                }
                className="w-full pr-14 pl-3.5 py-2.5 rounded-xl bg-[#2a2a2a] border border-white/15 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-emerald-500"
              />
              <button
                type="button"
                onClick={() => setShowKey((s) => !s)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-neutral-400 hover:text-white"
              >
                {showKey ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-neutral-300">Free Models (:free)</span>
              <button
                type="button"
                onClick={handleRefresh}
                disabled={refreshing}
                className="px-2.5 py-1 rounded-lg text-[11px] bg-white/[0.07] hover:bg-white/[0.13] text-neutral-200 transition disabled:opacity-50"
              >
                {refreshing ? "Refreshing..." : "Refresh Live List"}
              </button>
            </div>

            <div>
              <label className="block text-[11px] text-neutral-400 mb-1">Chat & RAG Text Model</label>
              <select
                value={textModel}
                onChange={(e) => setTextModel(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#2a2a2a] border border-white/15 text-xs text-white focus:outline-none focus:border-emerald-500"
              >
                {textModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.id})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] text-neutral-400 mb-1">Image & Vision Model</label>
              <select
                value={visionModel}
                onChange={(e) => setVisionModel(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#2a2a2a] border border-white/15 text-xs text-white focus:outline-none focus:border-emerald-500"
              >
                {visionModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.id})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="rounded-xl bg-[#171717] border border-white/10 p-3 text-[11px] text-neutral-400 space-y-1">
            <div>
              <strong className="text-neutral-200">Local CPU RAG:</strong> {settings?.embed_model} + {settings?.rerank_model}
            </div>
            <div className="truncate">
              <strong className="text-neutral-200">Folder:</strong> {settings?.workspace_dir}
            </div>
          </div>

          {error && <div className="text-xs text-rose-400">{error}</div>}
          {savedMsg && <div className="text-xs text-emerald-400">{savedMsg}</div>}

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-white/10">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-white/[0.07] hover:bg-white/[0.13] text-xs font-medium text-neutral-200 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white transition disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
