import React, { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api";

function formatCompactCount(n) {
  const num = Number(n || 0);
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(num);
}

function cleanModelTitle(m, fallbackId) {
  const raw = (m?.name || fallbackId || "Select model").trim();
  const withoutFree = raw.replace(/\s*\(free\)\s*$/i, "").trim();
  const colonIdx = withoutFree.indexOf(":");
  if (colonIdx > 0 && colonIdx < 16) {
    return withoutFree.slice(colonIdx + 1).trim();
  }
  return withoutFree.replace(/:free$/i, "");
}

function formatRelativeTime(epochSec) {
  if (!epochSec) return "Not used yet";
  const diff = Math.max(0, Math.floor(Date.now() / 1000 - epochSec));
  if (diff < 60) return "Just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

function formatDailyQuota(val) {
  if (val == null) return "—";
  if (typeof val === "object") {
    const used = val.used ?? 0;
    const limit = val.limit ?? "?";
    const rem = val.remaining != null ? ` · ${val.remaining} left` : "";
    return `${used} / ${limit}${rem}`;
  }
  return String(val);
}

function ApiKeyProviderDropdown({ providers, value, isOpen, onToggle, onSelect, onClose }) {
  const wrapRef = useRef(null);
  const selected = providers.find((p) => p.id === value);

  useEffect(() => {
    if (!isOpen) return;
    const onDocClick = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) onClose();
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [isOpen, onClose]);

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={onToggle}
        className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#262626] border text-left transition ${
          isOpen ? "border-emerald-500/70" : "border-white/10 hover:border-white/25"
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${selected?.configured ? "bg-emerald-400" : "bg-neutral-600"}`} />
          <span className="text-xs font-medium text-white truncate">{selected?.name || value}</span>
          {selected?.badge && (
            <span className="px-1.5 py-0.5 rounded text-[9px] font-medium bg-emerald-500/15 text-emerald-300">
              {selected.badge}
            </span>
          )}
        </div>
        <svg
          className={`w-3.5 h-3.5 text-neutral-400 transition-transform duration-150 shrink-0 ${isOpen ? "rotate-180" : ""}`}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          viewBox="0 0 24 24"
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {isOpen && (
        <div className="absolute left-0 right-0 mt-1.5 rounded-xl bg-[#1e1e1e] border border-white/15 shadow-2xl z-30 overflow-hidden">
          <div className="max-h-60 overflow-y-auto p-1.5 space-y-0.5">
            {providers.map((p, idx) => {
              const active = p.id === value;
              return (
                <React.Fragment key={p.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onSelect(p.id);
                      onClose();
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left transition ${
                      active ? "bg-emerald-500/15 text-white" : "text-neutral-300 hover:bg-white/[0.06] hover:text-white"
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${p.configured ? "bg-emerald-400" : "bg-neutral-600"}`} />
                      <span className="text-xs font-medium truncate">{p.name}</span>
                      {p.badge && (
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-medium bg-emerald-500/15 text-emerald-300">
                          {p.badge}
                        </span>
                      )}
                    </div>
                    {active && (
                      <svg className="w-3.5 h-3.5 text-emerald-400 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.4" viewBox="0 0 24 24">
                        <path d="M20 6L9 17l-5-5" />
                      </svg>
                    )}
                  </button>
                  {idx === 0 && <div className="my-1 border-b border-white/[0.08]" />}
                </React.Fragment>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export function SettingsDrawer({ open, settings, focusProvider, onClose, onSaved, onRequestConfirm, onNotify }) {
  const providers = settings?.providers || [];
  const keyProviders = providers.filter((p) => p.id !== "without_api");
  const activeTextProvider = settings?.text_provider || "without_api";
  const activeTextModel = settings?.text_model || "";

  const [keyProvider, setKeyProvider] = useState("openrouter");
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [showInputKey, setShowInputKey] = useState(false);
  const [editingKey, setEditingKey] = useState(false);

  const [revealedKey, setRevealedKey] = useState("");
  const [viewKeyOpen, setViewKeyOpen] = useState(false);
  const [loadingReveal, setLoadingReveal] = useState(false);
  const [deletingKey, setDeletingKey] = useState(false);
  const [savingKey, setSavingKey] = useState(false);
  const [provMenuOpen, setProvMenuOpen] = useState(false);

  const [usageLoading, setUsageLoading] = useState(false);
  const [usageError, setUsageError] = useState("");
  const [usageData, setUsageData] = useState(null);
  const [error, setError] = useState("");

  const wasOpenRef = useRef(false);
  const keyProviderObj = keyProviders.find((p) => p.id === keyProvider) || keyProviders[0];

  const activeProvObj = providers.find((p) => p.id === activeTextProvider);
  const activeModelObj = (activeProvObj?.models || settings?.text_models || []).find((m) => m.id === activeTextModel);
  const activeModelTitle =
    activeTextProvider === "without_api"
      ? "DocuSpace AI"
      : activeTextProvider === "openrouter"
      ? cleanModelTitle(activeModelObj, activeTextModel)
      : activeProvObj?.name || activeTextProvider;

  const loadUsage = useCallback(
    async (force = false) => {
      if (!activeTextModel) return;
      setUsageLoading(true);
      setUsageError("");
      try {
        const res = await api.getUsage(activeTextModel, force, activeTextProvider);
        setUsageData(res);
      } catch (err) {
        setUsageError(err.message || "Could not load usage");
      } finally {
        setUsageLoading(false);
      }
    },
    [activeTextModel, activeTextProvider]
  );

  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (!justOpened) return;

    const rawFocus = focusProvider || settings?.text_provider || "openrouter";
    const initKeyProv = rawFocus === "without_api" ? "openrouter" : rawFocus;
    const initKeyObj = (settings?.providers || []).find((p) => p.id === initKeyProv);
    setKeyProvider(initKeyProv);
    setApiKeyInput("");
    setShowInputKey(false);
    setEditingKey(!initKeyObj?.configured);
    setRevealedKey("");
    setViewKeyOpen(false);
    setProvMenuOpen(false);
    setError("");
    loadUsage(false);
  }, [open, settings, focusProvider, loadUsage]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        if (provMenuOpen) setProvMenuOpen(false);
        else onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, provMenuOpen, onClose]);

  const handleSelectKeyProvider = async (pid) => {
    const obj = providers.find((p) => p.id === pid);
    setKeyProvider(pid);
    setApiKeyInput("");
    setShowInputKey(false);
    setRevealedKey("");
    setViewKeyOpen(false);
    setEditingKey(!obj?.configured);
    setError("");
    // If this provider already has an active API key, switch active model to it too so top & bottom stay synced!
    if (obj?.configured && pid !== activeTextProvider && obj.models?.length > 0) {
      try {
        const updated = await api.updateSettings({
          text_provider: pid,
          text_model: obj.models[0].id,
        });
        onSaved(updated);
      } catch {
        // ignore passive sync errors
      }
    }
  };

  const handleSaveKey = async (closeAfter = false) => {
    const clean = apiKeyInput.trim();
    if (!clean) {
      if (closeAfter) onClose();
      return;
    }
    setSavingKey(true);
    setError("");
    try {
      const targetModel =
        keyProvider === activeTextProvider
          ? activeTextModel
          : keyProviderObj?.models?.[0]?.id || undefined;
      const payload = {
        provider: keyProvider,
        api_key: clean,
        text_provider: keyProvider,
      };
      if (targetModel) payload.text_model = targetModel;
      const updated = await api.updateSettings(payload);
      onSaved(updated);
      setRevealedKey(clean);
      setApiKeyInput("");
      setEditingKey(false);
      setViewKeyOpen(false);
      onNotify?.(`${keyProviderObj?.name || keyProvider} API key saved & activated`);
      if (closeAfter) onClose();
    } catch (err) {
      setError(err.message || "Failed to save API key");
    } finally {
      setSavingKey(false);
    }
  };

  const handleToggleViewKey = async () => {
    if (viewKeyOpen) {
      setViewKeyOpen(false);
      return;
    }
    if (revealedKey) {
      setViewKeyOpen(true);
      return;
    }
    setLoadingReveal(true);
    setError("");
    try {
      const res = await api.revealApiKey(keyProvider);
      setRevealedKey(res.api_key || "");
      setViewKeyOpen(true);
    } catch (err) {
      setError(err.message || "Could not load API key");
    } finally {
      setLoadingReveal(false);
    }
  };

  const handleDeleteKey = async () => {
    const pname = keyProviderObj?.name || keyProvider;
    if (onRequestConfirm) {
      const ok = await onRequestConfirm({
        title: `Delete ${pname} API Key?`,
        message: `Are you sure you want to remove the saved ${pname} API key?`,
        confirmLabel: "Delete Key",
        cancelLabel: "Cancel",
        danger: true,
      });
      if (!ok) return;
    }

    setDeletingKey(true);
    setError("");
    try {
      const updated = await api.deleteApiKey(keyProvider);
      onSaved(updated);
      setRevealedKey("");
      setViewKeyOpen(false);
      setApiKeyInput("");
      setEditingKey(true);
      onNotify?.(`${pname} API key deleted`);
    } catch (err) {
      setError(err.message || "Failed to delete API key");
    } finally {
      setDeletingKey(false);
    }
  };

  const hasSavedKey = Boolean(keyProviderObj?.configured);

  return (
    <>
      {open && (
        <div
          onClick={onClose}
          className="fixed inset-0 z-40 bg-black/45 backdrop-blur-[1px] transition-opacity"
        />
      )}

      <aside
        aria-hidden={!open}
        className={`fixed inset-y-0 right-0 z-50 w-full sm:w-96 bg-[#171717] border-l border-white/[0.08] shadow-2xl flex flex-col transform transition-transform duration-200 ease-out ${
          open ? "translate-x-0" : "translate-x-full pointer-events-none"
        }`}
      >
        <div className="h-14 px-4 border-b border-white/[0.08] flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-sm font-semibold text-white">Settings</h2>
            <p className="text-[11px] text-neutral-400">API key & active model usage</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg hover:bg-white/[0.08] text-neutral-400 hover:text-white flex items-center justify-center text-lg leading-none transition"
            title="Close settings"
          >
            &times;
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {/* Top Section: Active Provider API Key */}
          <div className="rounded-2xl bg-[#1e1e1e] border border-white/[0.08] p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-white">API Key</span>
              {keyProviderObj?.docs_url && (
                <a
                  href={keyProviderObj.docs_url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[11px] text-emerald-400 hover:underline"
                >
                  Get {keyProviderObj.name} Key ↗
                </a>
              )}
            </div>

            <ApiKeyProviderDropdown
              providers={keyProviders}
              value={keyProvider}
              isOpen={provMenuOpen}
              onToggle={() => setProvMenuOpen((o) => !o)}
              onSelect={handleSelectKeyProvider}
              onClose={() => setProvMenuOpen(false)}
            />

            {hasSavedKey && !editingKey ? (
              <div className="rounded-xl bg-[#161616] border border-white/[0.07] p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-400">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    Active
                  </span>
                  <span className="text-[11px] font-mono text-neutral-300 truncate max-w-[185px]">
                    {viewKeyOpen && revealedKey ? revealedKey : keyProviderObj?.api_key_preview || "Configured"}
                  </span>
                </div>

                {viewKeyOpen && revealedKey && (
                  <div className="rounded-lg bg-[#202020] border border-white/[0.08] px-2.5 py-2 text-[11px] font-mono text-neutral-200 break-all select-all">
                    {revealedKey}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleToggleViewKey}
                    disabled={loadingReveal}
                    className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-white/[0.07] hover:bg-white/[0.14] text-neutral-200 transition disabled:opacity-50"
                  >
                    {loadingReveal ? "Loading..." : viewKeyOpen ? "Hide" : "Show"}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setEditingKey(true);
                      setApiKeyInput("");
                      setShowInputKey(false);
                    }}
                    className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-white/[0.07] hover:bg-white/[0.14] text-neutral-200 transition"
                  >
                    Add New
                  </button>

                  <button
                    type="button"
                    onClick={handleDeleteKey}
                    disabled={deletingKey}
                    className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 transition ml-auto disabled:opacity-50"
                  >
                    {deletingKey ? "Deleting..." : "Delete"}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="relative">
                  <input
                    type={showInputKey ? "text" : "password"}
                    value={apiKeyInput}
                    onChange={(e) => setApiKeyInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleSaveKey(false);
                      }
                    }}
                    placeholder={`Paste ${keyProviderObj?.name || "provider"} API key`}
                    className="w-full pr-14 pl-3 py-2 rounded-xl bg-[#262626] border border-white/10 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowInputKey((s) => !s)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-neutral-400 hover:text-white"
                  >
                    {showInputKey ? "Hide" : "Show"}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2">
                  {hasSavedKey ? (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingKey(false);
                        setApiKeyInput("");
                      }}
                      className="text-[11px] text-neutral-400 hover:text-neutral-200 transition"
                    >
                      &larr; Cancel
                    </button>
                  ) : (
                    <span className="text-[10px] text-neutral-500">Saved in browser storage</span>
                  )}

                  <button
                    type="button"
                    onClick={() => handleSaveKey(false)}
                    disabled={savingKey || !apiKeyInput.trim()}
                    className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-[11px] font-medium text-white transition"
                  >
                    {savingKey ? "Saving..." : "Save Key"}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Second Section: Selected Model & Its Usage Only */}
          <div className="rounded-2xl bg-[#1e1e1e] border border-white/[0.08] p-3.5 space-y-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-white">Active Model</span>
              <button
                type="button"
                onClick={() => loadUsage(true)}
                disabled={usageLoading}
                title="Refresh usage"
                className="p-1.5 rounded-lg hover:bg-white/[0.08] text-neutral-400 hover:text-white transition disabled:opacity-40"
              >
                <svg
                  className={`w-3.5 h-3.5 ${usageLoading ? "animate-spin" : ""}`}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                >
                  <path d="M23 4v6h-6M1 20v-6h6" />
                  <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
                </svg>
              </button>
            </div>

            <div className="rounded-xl bg-[#161616] border border-white/[0.07] p-3 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      activeProvObj?.configured ? "bg-emerald-400" : "bg-amber-400"
                    }`}
                  />
                  <span className="text-xs font-semibold text-white truncate">{activeModelTitle}</span>
                </div>
                <div className="text-[10px] font-mono text-neutral-500 truncate mt-1">{activeTextModel}</div>
              </div>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-white/[0.08] text-neutral-200 border border-white/10 shrink-0">
                {activeTextProvider === "without_api" ? "Built-in" : activeProvObj?.name || activeTextProvider}
              </span>
            </div>

            {!activeProvObj?.configured && !settings?.mock_mode && keyProvider !== activeTextProvider && (
              <button
                type="button"
                onClick={() => handleSelectKeyProvider(activeTextProvider === "without_api" ? "openrouter" : activeTextProvider)}
                className="w-full px-3 py-2 rounded-xl bg-amber-500/10 hover:bg-amber-500/15 border border-amber-500/25 text-[11px] text-amber-200 text-left transition"
              >
                {activeTextProvider === "without_api"
                  ? "Built-in AI is not configured on this server. Click here to add your own OpenRouter Free key above."
                  : `${activeProvObj?.name} API key is not set. Click here to add it above.`}
              </button>
            )}

            {usageLoading && !usageData ? (
              <div className="py-5 text-center text-xs text-neutral-400">Loading usage stats...</div>
            ) : usageError ? (
              <div className="py-2 text-xs text-rose-400">{usageError}</div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-xl bg-[#252525] border border-white/[0.07] p-2.5">
                    <div className="text-[10px] text-neutral-400">Requests</div>
                    <div className="text-sm font-semibold text-white mt-0.5">
                      {usageData?.model_usage?.requests ?? 0}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#252525] border border-white/[0.07] p-2.5">
                    <div className="text-[10px] text-neutral-400">Tokens Used</div>
                    <div className="text-sm font-semibold text-white mt-0.5">
                      {formatCompactCount(usageData?.model_usage?.total_tokens ?? 0)}
                    </div>
                    <div className="text-[10px] text-neutral-500 mt-0.5 truncate">
                      In {formatCompactCount(usageData?.model_usage?.prompt_tokens ?? 0)} / Out{" "}
                      {formatCompactCount(usageData?.model_usage?.completion_tokens ?? 0)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#252525] border border-white/[0.07] p-2.5">
                    <div className="text-[10px] text-neutral-400">Avg Speed</div>
                    <div className="text-sm font-semibold text-white mt-0.5">
                      {(usageData?.model_usage?.avg_latency_ms || 0) > 0
                        ? `${(usageData.model_usage.avg_latency_ms / 1000).toFixed(2)}s`
                        : "—"}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#252525] border border-white/[0.07] p-2.5">
                    <div className="text-[10px] text-neutral-400">Rate Limits (429)</div>
                    <div className="text-sm font-semibold text-white mt-0.5">
                      {usageData?.model_usage?.rate_limits_429 ?? 0}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl bg-[#161616] border border-white/[0.07] px-3 py-2 text-[11px] text-neutral-400 space-y-1">
                  <div className="flex items-center justify-between">
                    <span>Last used</span>
                    <span className="text-neutral-200">{formatRelativeTime(usageData?.model_usage?.last_used_at)}</span>
                  </div>
                  {usageData?.model_info?.context_length > 0 && (
                    <div className="flex items-center justify-between">
                      <span>Context window</span>
                      <span className="text-neutral-200">{formatCompactCount(usageData.model_info.context_length)} tokens</span>
                    </div>
                  )}
                  {usageData?.account_usage?.available && usageData.account_usage.free_model_daily_requests != null && (
                    <div className="flex items-center justify-between">
                      <span>Daily free quota</span>
                      <span className="text-emerald-300 font-medium">
                        {formatDailyQuota(usageData.account_usage.free_model_daily_requests)}
                      </span>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          {error && <div className="text-xs text-rose-400">{error}</div>}
        </div>

        <div className="p-4 border-t border-white/[0.08] flex items-center justify-end shrink-0 bg-[#171717]">
          <button
            type="button"
            disabled={savingKey}
            onClick={() => handleSaveKey(true)}
            className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-medium text-white transition disabled:opacity-50"
          >
            {savingKey ? "Saving..." : "Done"}
          </button>
        </div>
      </aside>
    </>
  );
}
