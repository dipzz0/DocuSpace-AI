import React, { useCallback, useEffect, useRef, useState } from "react";
import { marked } from "marked";
import hljs from "highlight.js";
import { api } from "../api";

function formatModelLabel(modelEntry, fallbackId) {
  const rawName = (modelEntry?.name || fallbackId || "Select Model").trim();
  const withoutFree = rawName.replace(/\s*\(free\)\s*$/i, "").trim();
  // Strip verbose "Provider: " prefix only when long, keeping label crisp
  const colonIdx = withoutFree.indexOf(":");
  if (colonIdx > 0 && colonIdx < 16) {
    return withoutFree.slice(colonIdx + 1).trim();
  }
  return withoutFree.replace(/:free$/i, "");
}

function formatCompactCount(n) {
  const num = Number(n || 0);
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(num);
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

function renderMarkdownWithCitations(text, citations) {
  let html = marked.parse(text || "", { gfm: true });
  if (citations && citations.length) {
    html = html.replace(/\[(\d+)\]/g, (match, num) => {
      const idx = parseInt(num, 10);
      const found = citations.find((c) => c.id === idx);
      if (!found) return match;
      return `<button type="button" class="citation-chip" data-cite-id="${idx}">${idx}</button>`;
    });
  }
  return html;
}

function AssistantMessage({ msg, onShowCitation, onShowAllCitations, onOpenSettings }) {
  const wrapRef = useRef(null);
  const citations = msg.citations || [];
  const bodyHtml = renderMarkdownWithCitations(msg.content || "", citations);

  useEffect(() => {
    if (wrapRef.current) {
      wrapRef.current.querySelectorAll("pre code").forEach((el) => {
        try {
          hljs.highlightElement(el);
        } catch {
          // ignore
        }
      });
    }
  }, [bodyHtml]);

  const handleClick = (e) => {
    const chip = e.target.closest("[data-cite-id]");
    if (chip) {
      const id = parseInt(chip.getAttribute("data-cite-id"), 10);
      onShowCitation(citations, id);
    }
  };

  return (
    <div className="w-full" ref={wrapRef}>
      <div className="text-[15px] text-neutral-100 prose-chat" onClick={handleClick}>
        <div dangerouslySetInnerHTML={{ __html: bodyHtml }} />
        {citations.length > 0 && (
          <div className="mt-3">
            <button
              type="button"
              onClick={() => onShowAllCitations(citations)}
              className="inline-flex items-center gap-1.5 text-xs text-emerald-400 hover:text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 px-2.5 py-1 rounded-full transition"
            >
              <span>Sources ({citations.length})</span>
            </button>
          </div>
        )}
        {msg.suggestApiKey && onOpenSettings && (
          <div className="mt-3">
            <button
              type="button"
              onClick={() => onOpenSettings("openrouter")}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300 hover:text-white bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 px-3 py-1.5 rounded-full transition"
            >
              <span>Add Your Own API Key &rarr;</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export function ChatWorkspace({
  session,
  documents,
  chatWithFiles,
  onSetChatWithFiles,
  selectedDocIds,
  onToggleDocSelection,
  onSelectAllDocs,
  streaming,
  streamStatus,
  streamText,
  settings,
  onSelectModel,
  onRefreshModels,
  onToggleSidebar,
  onOpenUploadModal,
  onOpenSettings,
  onSendMessage,
  onShowCitation,
  onShowAllCitations,
}) {
  const [input, setInput] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [modelPopoverTab, setModelPopoverTab] = useState("providers");
  const [browseProviderId, setBrowseProviderId] = useState("openrouter");
  const [refreshingModels, setRefreshingModels] = useState(false);
  const [switchingModelId, setSwitchingModelId] = useState("");
  const [usageLoading, setUsageLoading] = useState(false);
  const [usageError, setUsageError] = useState("");
  const [usageData, setUsageData] = useState(null);

  const textareaRef = useRef(null);
  const scrollRef = useRef(null);
  const pickerWrapRef = useRef(null);
  const pickerBtnRef = useRef(null);
  const modelWrapRef = useRef(null);
  const modelBtnRef = useRef(null);

  const messages = session?.messages || [];
  const providers = settings?.providers || [];
  const primaryProviders = providers.filter((p) => p.tier === "primary");
  const moreProviders = providers.filter((p) => p.tier === "more");
  const activeProviderId = settings?.text_provider || "without_api";
  const activeProviderObj = providers.find((p) => p.id === activeProviderId);
  const activeProviderName = activeProviderObj?.name || "DocuSpace AI";

  const textModels = activeProviderObj?.models || settings?.text_models || [];
  const activeModelId = settings?.text_model || "";
  const activeModelEntry = textModels.find((m) => m.id === activeModelId);
  const activeModelLabel =
    activeProviderId === "without_api"
      ? "DocuSpace AI"
      : activeProviderId === "openrouter"
      ? formatModelLabel(activeModelEntry, activeModelId)
      : activeProviderName;

  const browseProviderObj = providers.find((p) => p.id === browseProviderId) || activeProviderObj;
  const browseModels = browseProviderObj?.models || textModels;

  const handleSelectDirectProvider = async (provObj) => {
    if (!onSelectModel || !provObj) return;
    const defaultModel = provObj.models?.[0]?.id;
    if (!defaultModel) return;
    if (activeProviderId === provObj.id && activeModelId === defaultModel) {
      setModelMenuOpen(false);
      return;
    }
    setSwitchingModelId(provObj.id);
    await onSelectModel(defaultModel, provObj.id);
    setSwitchingModelId("");
    setModelMenuOpen(false);
  };

  const loadUsage = useCallback(
    async (force = false) => {
      setUsageLoading(true);
      setUsageError("");
      try {
        const res = await api.getUsage(activeModelId, force, activeProviderId);
        setUsageData(res);
      } catch (err) {
        setUsageError(err.message || "Could not load usage");
      } finally {
        setUsageLoading(false);
      }
    },
    [activeModelId, activeProviderId]
  );

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length, streamText, streamStatus]);

  useEffect(() => {
    const closePopover = (e) => {
      if (
        pickerOpen &&
        pickerWrapRef.current &&
        !pickerWrapRef.current.contains(e.target) &&
        pickerBtnRef.current &&
        !pickerBtnRef.current.contains(e.target)
      ) {
        setPickerOpen(false);
      }
      if (
        modelMenuOpen &&
        modelWrapRef.current &&
        !modelWrapRef.current.contains(e.target) &&
        modelBtnRef.current &&
        !modelBtnRef.current.contains(e.target)
      ) {
        setModelMenuOpen(false);
      }
    };
    document.addEventListener("click", closePopover);
    return () => document.removeEventListener("click", closePopover);
  }, [pickerOpen, modelMenuOpen]);

  const autoResize = (el) => {
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 176) + "px";
  };

  const submit = () => {
    const txt = input.trim();
    if (!txt || streaming) return;
    setInput("");
    if (textareaRef.current) textareaRef.current.style.height = "auto";
    onSendMessage(txt);
  };

  const pickerLabel =
    documents.length === 0
      ? "No files"
      : selectedDocIds.length === 0
      ? `All files (${documents.length})`
      : selectedDocIds.length === 1
      ? documents.find((d) => d.doc_id === selectedDocIds[0])?.filename || "1 file"
      : `${selectedDocIds.length} files selected`;

  return (
    <main className="flex-1 flex flex-col min-w-0 relative bg-[#212121]">
      {/* Minimal SaaS Top Bar */}
      <header className="h-14 px-3 sm:px-5 border-b border-white/[0.06] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <button
            onClick={onToggleSidebar}
            className="p-2 rounded-lg hover:bg-white/[0.07] text-neutral-300 transition"
            title="Toggle sidebar"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.9" viewBox="0 0 24 24">
              <path d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          <div className="flex items-center gap-2">
            <img src="/logo.png" alt="DocuSpace AI" className="w-7 h-7 rounded-lg object-cover shrink-0" />
            <span className="font-semibold text-[15px] tracking-tight text-white">DocuSpace AI</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {activeProviderId === "without_api" ? (
            <button
              onClick={() => onOpenSettings("openrouter")}
              className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition ${
                settings?.hosted_available
                  ? "bg-white/[0.06] hover:bg-white/[0.12] border-white/15 text-neutral-200"
                  : "bg-white/10 hover:bg-white/20 border-white/30 text-white"
              }`}
            >
              {settings?.hosted_available ? "Use Own Key" : "Add Free API Key"}
            </button>
          ) : (
            !settings?.openrouter_configured &&
            !settings?.mock_mode && (
              <button
                onClick={() => onOpenSettings(activeProviderId)}
                className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-white/10 hover:bg-white/20 border border-white/30 text-white transition"
              >
                {activeProviderId === "openrouter" ? "Add Free API Key" : `Add ${activeProviderName} Key`}
              </button>
            )
          )}
          <button
            onClick={() => onOpenSettings(activeProviderId)}
            title="Models & API Key Settings"
            className="p-2 rounded-lg hover:bg-white/[0.07] text-neutral-400 hover:text-white transition"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.9" viewBox="0 0 24 24">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
          </button>
        </div>
      </header>

      {/* Chat Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-3 sm:px-6 py-6">
        <div className="max-w-3xl mx-auto space-y-6">
          {messages.length === 0 && !streaming ? (
            <div className="py-16 sm:py-24 text-center space-y-6 px-2">
              <h1 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight">What can I help with?</h1>
              <p className="text-sm text-neutral-400 max-w-md mx-auto">
                Chat freely or turn on <span className="text-emerald-400 font-medium">Chat with files</span> to ask questions directly from your uploaded documents.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-xl mx-auto text-left pt-2">
                <button
                  onClick={() => {
                    onSetChatWithFiles(true);
                    textareaRef.current?.focus();
                  }}
                  className="p-4 rounded-2xl bg-[#2a2a2a]/80 hover:bg-[#323232] border border-white/[0.08] transition"
                >
                  <div className="text-xs font-semibold text-emerald-400 mb-1">Chat with Files</div>
                  <div className="text-xs text-neutral-300 leading-relaxed">
                    Ask questions grounded strictly in your uploaded documents.
                  </div>
                </button>
                <button
                  onClick={() => {
                    onSetChatWithFiles(false);
                    textareaRef.current?.focus();
                  }}
                  className="p-4 rounded-2xl bg-[#2a2a2a]/80 hover:bg-[#323232] border border-white/[0.08] transition"
                >
                  <div className="text-xs font-semibold text-neutral-200 mb-1">General Chat</div>
                  <div className="text-xs text-neutral-400 leading-relaxed">
                    Switch to free-flowing general AI conversation.
                  </div>
                </button>
              </div>
            </div>
          ) : (
            <>
              {messages.map((m, idx) =>
                m.role === "user" ? (
                  <div key={idx} className="flex justify-end">
                    <div className="max-w-[85%] sm:max-w-[78%] bg-[#2f2f2f] text-white px-4 py-2.5 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap">
                      {m.content}
                    </div>
                  </div>
                ) : (
                  <AssistantMessage
                    key={idx}
                    msg={m}
                    onShowCitation={onShowCitation}
                    onShowAllCitations={onShowAllCitations}
                    onOpenSettings={onOpenSettings}
                  />
                )
              )}

              {streaming && (
                <div className="w-full">
                  <div className="text-[15px] text-neutral-100 prose-chat">
                    {!streamText && (
                      <div className="flex items-center gap-2 text-xs text-neutral-400 mb-2">
                        <span className="typing-dot" />
                        <span className="typing-dot" />
                        <span className="typing-dot" />
                        <span>{streamStatus || "Thinking..."}</span>
                      </div>
                    )}
                    {streamText && (
                      <div dangerouslySetInnerHTML={{ __html: marked.parse(streamText, { gfm: true }) }} />
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Bottom ChatGPT-Style Composer */}
      <div className="px-3 sm:px-6 pb-4 pt-2 shrink-0">
        <div className="max-w-3xl mx-auto relative">
          {/* Document Picker Popover (opens upward) */}
          {pickerOpen && chatWithFiles && (
            <div
              ref={pickerWrapRef}
              className="absolute bottom-full mb-2 left-2 w-72 sm:w-80 bg-[#282828] border border-white/15 rounded-2xl shadow-2xl p-3 z-30"
            >
              <div className="flex items-center justify-between pb-2 mb-2 border-b border-white/10">
                <span className="text-xs font-semibold text-white">Select documents to chat with</span>
                <button onClick={onSelectAllDocs} className="text-[11px] text-emerald-400 hover:underline">
                  Use all
                </button>
              </div>
              <div className="space-y-1 max-h-48 overflow-y-auto text-xs">
                {documents.length === 0 ? (
                  <div className="text-neutral-500 py-2 text-center">Upload a file first using +</div>
                ) : (
                  documents.map((d) => (
                    <label
                      key={d.doc_id}
                      className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg hover:bg-white/[0.06] cursor-pointer text-neutral-200"
                    >
                      <input
                        type="checkbox"
                        checked={selectedDocIds.includes(d.doc_id)}
                        onChange={() => onToggleDocSelection(d.doc_id)}
                        className="accent-emerald-500 rounded"
                      />
                      <span className="truncate">{d.filename}</span>
                    </label>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Model Selector & Usage Popover (opens upward) */}
          {modelMenuOpen && (
            <div
              ref={modelWrapRef}
              onClick={(e) => e.stopPropagation()}
              className="absolute bottom-full mb-2 left-2 sm:left-11 w-72 sm:w-80 bg-[#232323] border border-white/15 rounded-2xl shadow-2xl overflow-hidden z-30"
            >
              {modelPopoverTab === "providers" ? (
                <>
                  <div className="px-3.5 py-2.5 border-b border-white/10 flex items-center justify-between">
                    <span className="text-xs font-semibold text-neutral-200">Providers</span>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!onRefreshModels) return;
                        setRefreshingModels(true);
                        await onRefreshModels(activeProviderId);
                        setRefreshingModels(false);
                      }}
                      disabled={refreshingModels}
                      title="Refresh model list"
                      className="p-1 rounded-lg hover:bg-white/[0.08] text-neutral-400 hover:text-white transition disabled:opacity-40"
                    >
                      <svg
                        className={`w-3.5 h-3.5 ${refreshingModels ? "animate-spin" : ""}`}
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

                  <div className="p-1.5 space-y-0.5">
                    {primaryProviders.map((p, idx) => {
                      const isCurrent = p.id === activeProviderId;
                      const isOpenRouter = p.id === "openrouter";
                      return (
                        <React.Fragment key={p.id}>
                          <button
                            type="button"
                            disabled={Boolean(switchingModelId)}
                            onClick={() => {
                              if (isOpenRouter) {
                                setBrowseProviderId("openrouter");
                                setModelPopoverTab("provider_models");
                              } else {
                                handleSelectDirectProvider(p);
                              }
                            }}
                            className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left transition ${
                              isCurrent
                                ? "bg-white/[0.1] text-white"
                                : "text-neutral-200 hover:bg-white/[0.06] hover:text-white"
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                  p.configured ? "bg-emerald-400" : "bg-neutral-600"
                                }`}
                              />
                              <span className="text-xs font-medium truncate">{p.name}</span>
                              {p.badge && (
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/25">
                                  {p.badge}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {isOpenRouter ? (
                                <svg className="w-3.5 h-3.5 text-neutral-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                                  <path d="M9 18l6-6-6-6" />
                                </svg>
                              ) : (
                                isCurrent && (
                                  <svg className="w-3.5 h-3.5 text-emerald-400" fill="none" stroke="currentColor" strokeWidth="2.4" viewBox="0 0 24 24">
                                    <path d="M20 6L9 17l-5-5" />
                                  </svg>
                                )
                              )}
                            </div>
                          </button>
                          {isOpenRouter && <div className="my-1 border-b border-white/[0.08]" />}
                        </React.Fragment>
                      );
                    })}

                    {moreProviders.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setModelPopoverTab("more")}
                        className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left text-neutral-300 hover:bg-white/[0.06] hover:text-white transition"
                      >
                        <span className="text-xs font-medium pl-3.5">More</span>
                        <svg className="w-3.5 h-3.5 text-neutral-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                          <path d="M9 18l6-6-6-6" />
                        </svg>
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setModelPopoverTab("usage");
                      loadUsage(false);
                    }}
                    className="w-full px-3.5 py-2.5 border-t border-white/10 flex items-center justify-between text-xs text-neutral-200 hover:bg-white/[0.06] transition"
                  >
                    <span className="flex items-center gap-2">
                      <svg className="w-3.5 h-3.5 text-neutral-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                        <path d="M12 14l4-4" />
                        <path d="M3.34 19a10 10 0 1 1 17.32 0" />
                      </svg>
                      <span className="font-medium">View Usage</span>
                    </span>
                    <svg className="w-3.5 h-3.5 text-neutral-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <path d="M9 18l6-6-6-6" />
                    </svg>
                  </button>
                </>
              ) : modelPopoverTab === "more" ? (
                <>
                  <div className="px-3 py-2.5 border-b border-white/10 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setModelPopoverTab("providers")}
                      className="flex items-center gap-1.5 text-xs font-semibold text-neutral-200 hover:text-white transition"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
                        <path d="M15 18l-6-6 6-6" />
                      </svg>
                      <span>More Models</span>
                    </button>
                  </div>

                  <div className="p-1.5 max-h-64 overflow-y-auto space-y-0.5">
                    {moreProviders.map((p) => {
                      const isCurrent = p.id === activeProviderId;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          disabled={Boolean(switchingModelId)}
                          onClick={() => handleSelectDirectProvider(p)}
                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left transition ${
                            isCurrent
                              ? "bg-white/[0.1] text-white"
                              : "text-neutral-200 hover:bg-white/[0.06] hover:text-white"
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                p.configured ? "bg-emerald-400" : "bg-neutral-600"
                              }`}
                            />
                            <span className="text-xs font-medium truncate">{p.name}</span>
                          </div>
                          {isCurrent && (
                            <svg className="w-3.5 h-3.5 text-emerald-400 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.4" viewBox="0 0 24 24">
                              <path d="M20 6L9 17l-5-5" />
                            </svg>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : modelPopoverTab === "provider_models" ? (
                <>
                  <div className="px-3 py-2.5 border-b border-white/10 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setModelPopoverTab(browseProviderObj?.tier === "more" ? "more" : "providers")}
                      className="flex items-center gap-1.5 text-xs font-semibold text-neutral-200 hover:text-white transition"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
                        <path d="M15 18l-6-6 6-6" />
                      </svg>
                      <span>{browseProviderObj?.name || "Models"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!onRefreshModels) return;
                        setRefreshingModels(true);
                        await onRefreshModels(browseProviderId);
                        setRefreshingModels(false);
                      }}
                      disabled={refreshingModels}
                      title="Refresh model list"
                      className="p-1 rounded-lg hover:bg-white/[0.08] text-neutral-400 hover:text-white transition disabled:opacity-40"
                    >
                      <svg
                        className={`w-3.5 h-3.5 ${refreshingModels ? "animate-spin" : ""}`}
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

                  {!browseProviderObj?.configured && !settings?.mock_mode && (
                    <button
                      type="button"
                      onClick={() => {
                        setModelMenuOpen(false);
                        onOpenSettings(browseProviderId);
                      }}
                      className="w-full px-3.5 py-2 bg-white/[0.05] hover:bg-white/[0.1] border-b border-white/10 text-left text-[11px] text-neutral-200 flex items-center justify-between transition"
                    >
                      <span>Add {browseProviderObj?.name} API key</span>
                      <span className="text-emerald-400 font-medium">Settings &rarr;</span>
                    </button>
                  )}

                  <div className="p-1.5 max-h-60 overflow-y-auto space-y-0.5">
                    {browseModels.length === 0 ? (
                      <div className="text-xs text-neutral-500 py-4 text-center">No models loaded yet</div>
                    ) : (
                      browseModels.map((m) => {
                        const isSelected = activeProviderId === browseProviderId && m.id === activeModelId;
                        const label = formatModelLabel(m, m.id);
                        return (
                          <button
                            key={m.id}
                            type="button"
                            disabled={Boolean(switchingModelId)}
                            onClick={async () => {
                              if (!onSelectModel || isSelected) {
                                setModelMenuOpen(false);
                                return;
                              }
                              setSwitchingModelId(m.id);
                              await onSelectModel(m.id, browseProviderId);
                              setSwitchingModelId("");
                              setModelMenuOpen(false);
                            }}
                            className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left transition ${
                              isSelected
                                ? "bg-white/[0.1] text-white"
                                : "text-neutral-300 hover:bg-white/[0.06] hover:text-white"
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-xs font-medium truncate">{label}</span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {m.context_length > 0 && (
                                <span className="text-[10px] text-neutral-500">
                                  {formatCompactCount(m.context_length)}
                                </span>
                              )}
                              {isSelected && (
                                <svg className="w-3.5 h-3.5 text-emerald-400" fill="none" stroke="currentColor" strokeWidth="2.4" viewBox="0 0 24 24">
                                  <path d="M20 6L9 17l-5-5" />
                                </svg>
                              )}
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setModelPopoverTab("usage");
                      loadUsage(false);
                    }}
                    className="w-full px-3.5 py-2.5 border-t border-white/10 flex items-center justify-between text-xs text-neutral-200 hover:bg-white/[0.06] transition"
                  >
                    <span className="flex items-center gap-2">
                      <svg className="w-3.5 h-3.5 text-neutral-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                        <path d="M12 14l4-4" />
                        <path d="M3.34 19a10 10 0 1 1 17.32 0" />
                      </svg>
                      <span className="font-medium">View Usage</span>
                    </span>
                    <svg className="w-3.5 h-3.5 text-neutral-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <path d="M9 18l6-6-6-6" />
                    </svg>
                  </button>
                </>
              ) : (
                <>
                  <div className="px-3 py-2.5 border-b border-white/10 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setModelPopoverTab("providers")}
                      className="flex items-center gap-1.5 text-xs font-semibold text-neutral-200 hover:text-white transition"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
                        <path d="M15 18l-6-6 6-6" />
                      </svg>
                      <span>Model Usage</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => loadUsage(true)}
                      disabled={usageLoading}
                      title="Refresh usage"
                      className="p-1 rounded-lg hover:bg-white/[0.08] text-neutral-400 hover:text-white transition disabled:opacity-40"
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

                  <div className="p-3.5 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold text-white truncate">{activeModelLabel}</span>
                        </div>
                        <div className="text-[10px] font-mono text-neutral-500 truncate mt-0.5">{activeModelId}</div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shrink-0">
                        {activeProviderName}
                      </span>
                    </div>

                    {usageLoading && !usageData ? (
                      <div className="py-5 text-center text-xs text-neutral-400">Loading usage stats...</div>
                    ) : usageError ? (
                      <div className="py-3 text-xs text-rose-400">{usageError}</div>
                    ) : (
                      <>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="rounded-xl bg-[#2a2a2a]/85 border border-white/[0.07] p-2.5">
                            <div className="text-[10px] text-neutral-400">Requests</div>
                            <div className="text-sm font-semibold text-white mt-0.5">
                              {usageData?.model_usage?.requests ?? 0}
                            </div>
                          </div>
                          <div className="rounded-xl bg-[#2a2a2a]/85 border border-white/[0.07] p-2.5">
                            <div className="text-[10px] text-neutral-400">Total Tokens</div>
                            <div className="text-sm font-semibold text-white mt-0.5">
                              {formatCompactCount(usageData?.model_usage?.total_tokens ?? 0)}
                            </div>
                            <div className="text-[10px] text-neutral-500 mt-0.5 truncate">
                              In {formatCompactCount(usageData?.model_usage?.prompt_tokens ?? 0)} / Out{" "}
                              {formatCompactCount(usageData?.model_usage?.completion_tokens ?? 0)}
                            </div>
                          </div>
                          <div className="rounded-xl bg-[#2a2a2a]/85 border border-white/[0.07] p-2.5">
                            <div className="text-[10px] text-neutral-400">Avg Latency</div>
                            <div className="text-sm font-semibold text-white mt-0.5">
                              {(usageData?.model_usage?.avg_latency_ms || 0) > 0
                                ? `${(usageData.model_usage.avg_latency_ms / 1000).toFixed(2)}s`
                                : "—"}
                            </div>
                          </div>
                          <div className="rounded-xl bg-[#2a2a2a]/85 border border-white/[0.07] p-2.5">
                            <div className="text-[10px] text-neutral-400">Rate Limits (429)</div>
                            <div className="text-sm font-semibold text-white mt-0.5">
                              {usageData?.model_usage?.rate_limits_429 ?? 0}
                            </div>
                          </div>
                        </div>

                        <div className="rounded-xl bg-[#1b1b1b] border border-white/[0.07] px-3 py-2 text-[11px] text-neutral-400 space-y-1">
                          <div className="flex items-center justify-between">
                            <span>Last used</span>
                            <span className="text-neutral-200">
                              {formatRelativeTime(usageData?.model_usage?.last_used_at)}
                            </span>
                          </div>
                          {usageData?.model_info?.context_length > 0 && (
                            <div className="flex items-center justify-between">
                              <span>Context window</span>
                              <span className="text-neutral-200">
                                {formatCompactCount(usageData.model_info.context_length)} tokens
                              </span>
                            </div>
                          )}
                          {usageData?.account_usage?.available &&
                            usageData.account_usage.free_model_daily_requests != null && (
                              <div className="flex items-center justify-between">
                                <span>Daily free requests</span>
                                <span className="text-emerald-300 font-medium">
                                  {formatDailyQuota(usageData.account_usage.free_model_daily_requests)}
                                </span>
                              </div>
                            )}
                        </div>
                      </>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          <div className="bg-[#2f2f2f] border border-white/[0.12] rounded-3xl px-3 py-2.5 shadow-2xl">
            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                autoResize(e.target);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  submit();
                }
              }}
              placeholder={chatWithFiles ? "Ask anything about your files..." : "Message DocuSpace AI..."}
              className="w-full bg-transparent text-sm text-white placeholder-neutral-400 resize-none focus:outline-none px-2 py-1 max-h-44 overflow-y-auto"
            />

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 px-1">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onOpenUploadModal}
                  title="Upload documents"
                  className="w-8 h-8 rounded-full bg-white/[0.08] hover:bg-white/[0.16] flex items-center justify-center text-neutral-200 transition"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                </button>

                <button
                  ref={modelBtnRef}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPickerOpen(false);
                    setModelPopoverTab("providers");
                    setModelMenuOpen((o) => !o);
                  }}
                  title={`${activeProviderName}: ${activeModelId || "Select model"}`}
                  className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-medium text-neutral-200 hover:text-white hover:bg-white/[0.06] transition max-w-[210px] sm:max-w-[260px]"
                >
                  <span className="truncate">{activeModelLabel}</span>
                  <svg className="w-3 h-3 shrink-0 text-neutral-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <path d="M6 9l6 6 6-6" />
                  </svg>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const next = !chatWithFiles;
                    onSetChatWithFiles(next);
                    if (!next) setPickerOpen(false);
                  }}
                  className={
                    chatWithFiles
                      ? "flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition bg-emerald-500/15 text-emerald-300 border-emerald-500/45"
                      : "flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition bg-white/[0.04] text-neutral-400 border-white/10 hover:text-neutral-200"
                  }
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                  </svg>
                  <span>Chat with files</span>
                </button>

                {chatWithFiles && (
                  <button
                    ref={pickerBtnRef}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setModelMenuOpen(false);
                      setPickerOpen((o) => !o);
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-neutral-200 transition max-w-[160px] sm:max-w-[210px]"
                  >
                    <span className="truncate">{pickerLabel}</span>
                    <svg className="w-3 h-3 shrink-0 text-neutral-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <path d="M6 9l6 6 6-6" />
                    </svg>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={submit}
                disabled={streaming}
                className="w-8 h-8 rounded-full bg-white text-black hover:bg-neutral-200 disabled:opacity-35 flex items-center justify-center transition ml-auto"
                title="Send message"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.4" viewBox="0 0 24 24">
                  <path d="M12 19V5M5 12l7-7 7 7" />
                </svg>
              </button>
            </div>
          </div>
          <p className="text-[11px] text-neutral-500 text-center mt-2 select-none">
            DocuSpace is an AI and can make mistakes. Please double-check important information.
          </p>
        </div>
      </div>
    </main>
  );
}
