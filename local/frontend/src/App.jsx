import React, { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";
import { Sidebar } from "./components/Sidebar";
import { ChatWorkspace } from "./components/ChatWorkspace";
import { EvidenceDrawer } from "./components/EvidenceDrawer";
import { FilePreviewModal } from "./components/FilePreviewModal";
import { UploadModal } from "./components/UploadModal";
import { SettingsDrawer } from "./components/SettingsDrawer";
import { ConfirmModal } from "./components/ConfirmModal";

export default function App() {
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const [settings, setSettings] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsFocusProvider, setSettingsFocusProvider] = useState("openrouter");

  const [sessions, setSessions] = useState([]);
  const [activeSession, setActiveSession] = useState(null);

  const [documents, setDocuments] = useState([]);
  const [trashedDocs, setTrashedDocs] = useState([]);
  const [trashSectionOpen, setTrashSectionOpen] = useState(false);
  const [chatWithFiles, setChatWithFiles] = useState(true);
  const [selectedDocIds, setSelectedDocIds] = useState([]);

  const [streaming, setStreaming] = useState(false);
  const [streamStatus, setStreamStatus] = useState("");
  const [streamText, setStreamText] = useState("");

  // Upload modal & progress state
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgressPct, setUploadProgressPct] = useState(0);
  const [uploadProgressLabel, setUploadProgressLabel] = useState("Uploading...");
  const [uploadStatusRows, setUploadStatusRows] = useState([]);
  const [uploadDone, setUploadDone] = useState(false);
  const [sidebarUploadText, setSidebarUploadText] = useState("");
  const uploadAbortRef = useRef(null);

  // Global drag overlay
  const [globalDropVisible, setGlobalDropVisible] = useState(false);
  const dragDepthRef = useRef(0);

  // Evidence drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTitle, setDrawerTitle] = useState("Sources");
  const [drawerItems, setDrawerItems] = useState([]);

  // Document viewer
  const [viewerOpen, setViewerOpen] = useState(false);
  const [viewerLoading, setViewerLoading] = useState(false);
  const [viewerData, setViewerData] = useState(null);
  const [viewerError, setViewerError] = useState("");
  const [viewerMetaFallback, setViewerMetaFallback] = useState(null);

  // Confirmation modal & toast
  const [confirmState, setConfirmState] = useState({ open: false });
  const confirmResolveRef = useRef(null);
  const [toast, setToast] = useState({ visible: false, text: "", isError: false });
  const toastTimerRef = useRef(null);

  const showToast = useCallback((text, isError = false) => {
    setToast({ visible: true, text, isError });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToast((prev) => ({ ...prev, visible: false }));
    }, 3200);
  }, []);

  const requestConfirm = useCallback((opts) => {
    return new Promise((resolve) => {
      confirmResolveRef.current = resolve;
      setConfirmState({ open: true, ...opts });
    });
  }, []);

  const resolveConfirm = useCallback((accepted) => {
    setConfirmState({ open: false });
    if (confirmResolveRef.current) {
      const fn = confirmResolveRef.current;
      confirmResolveRef.current = null;
      fn(Boolean(accepted));
    }
  }, []);

  const loadSessions = useCallback(async () => {
    const res = await api.listSessions();
    setSessions(res.sessions || []);
  }, []);

  const loadDocuments = useCallback(async () => {
    const res = await api.listDocuments();
    const docs = res.documents || [];
    const trashed = res.trashed || [];
    setDocuments(docs);
    setTrashedDocs(trashed);
    setSelectedDocIds((prev) => prev.filter((id) => docs.some((d) => d.doc_id === id)));
  }, []);

  useEffect(() => {
    Promise.all([api.getSettings().then(setSettings), loadSessions(), loadDocuments()]).catch((err) =>
      console.error("Init error:", err)
    );
  }, [loadSessions, loadDocuments]);

  const handleFilesPicked = useCallback(
    async (fileList) => {
      const files = Array.from(fileList || []);
      if (!files.length) return;

      const ctrl = new AbortController();
      uploadAbortRef.current = ctrl;
      setUploading(true);
      setUploadDone(false);
      setUploadStatusRows([]);
      setUploadProgressPct(5);
      const label = `Uploading ${files.length} file(s)...`;
      setUploadProgressLabel(label);
      setSidebarUploadText(label);

      try {
        const data = await api.uploadFilesWithProgress(files, {
          signal: ctrl.signal,
          onProgress: (pct) => {
            setUploadProgressPct(pct);
            setUploadProgressLabel(label);
            setSidebarUploadText(label);
          },
        });

        setUploadProgressPct(100);
        setUploadProgressLabel("Upload complete!");
        const ingested = data.ingested || [];
        const rows = [
          ...ingested.map((d) => ({ text: `✓ ${d.filename} ready`, error: false })),
          ...(data.errors || []).map((e) => ({ text: `✗ ${e.filename}: ${e.error}`, error: true })),
        ];
        setUploadStatusRows(rows);
        setUploadDone(true);

        if (ingested.length > 0) {
          setChatWithFiles((prevWasFiles) => {
            if (!prevWasFiles) {
              setSelectedDocIds(ingested.map((d) => d.doc_id));
            } else {
              setSelectedDocIds((prev) => (prev.length > 0 ? [...prev, ...ingested.map((d) => d.doc_id)] : prev));
            }
            return true;
          });
        }
        await loadDocuments();
      } catch (err) {
        if (err.name === "AbortError") {
          setUploadStatusRows([{ text: "Upload cancelled.", muted: true }]);
        } else {
          setUploadStatusRows([{ text: `Upload failed: ${err.message}`, error: true }]);
          setUploadDone(true);
        }
      } finally {
        uploadAbortRef.current = null;
        setUploading(false);
        setSidebarUploadText("");
      }
    },
    [loadDocuments]
  );

  const openUploadModal = useCallback(() => {
    if (!uploadAbortRef.current) {
      setUploadStatusRows([]);
      setUploadDone(false);
      setUploadProgressPct(0);
    }
    setUploadModalOpen(true);
  }, []);

  const closeUploadModal = useCallback(async () => {
    if (uploadAbortRef.current) {
      const ok = await requestConfirm({
        title: "Cancel Upload?",
        message: "Your file upload is still in progress. Do you want to cancel uploading or continue?",
        confirmLabel: "Cancel Upload",
        cancelLabel: "Continue",
        danger: true,
      });
      if (!ok) return;
      uploadAbortRef.current?.abort();
      uploadAbortRef.current = null;
      setUploading(false);
      setSidebarUploadText("");
    }
    setUploadModalOpen(false);
  }, [requestConfirm]);

  // Global window drag & drop matching Colab UI
  useEffect(() => {
    const hasFiles = (e) => e.dataTransfer && Array.from(e.dataTransfer.types || []).includes("Files");

    const onDragEnter = (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current += 1;
      if (!uploadModalOpen) setGlobalDropVisible(true);
    };
    const onDragOver = (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
    };
    const onDragLeave = (e) => {
      if (!hasFiles(e)) return;
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) setGlobalDropVisible(false);
    };
    const onDrop = (e) => {
      dragDepthRef.current = 0;
      setGlobalDropVisible(false);
      if (!hasFiles(e)) return;
      e.preventDefault();
      const files = e.dataTransfer?.files;
      if (files?.length) {
        if (!uploadModalOpen) setUploadModalOpen(true);
        handleFilesPicked(files);
      }
    };

    window.addEventListener("dragenter", onDragEnter);
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("dragleave", onDragLeave);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragenter", onDragEnter);
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("dragleave", onDragLeave);
      window.removeEventListener("drop", onDrop);
    };
  }, [uploadModalOpen, handleFilesPicked]);

  // Escape key handling
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      if (confirmState.open) resolveConfirm(false);
      else if (uploadModalOpen) closeUploadModal();
      else if (viewerOpen) setViewerOpen(false);
      else if (settingsOpen) setSettingsOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [confirmState.open, uploadModalOpen, viewerOpen, settingsOpen, resolveConfirm, closeUploadModal]);

  const handleSendMessage = async (text) => {
    if (streaming) return;
    const prevSess = activeSession;
    const optimistic = {
      ...(prevSess || { session_id: null, title: text.slice(0, 42), messages: [] }),
      messages: [...(prevSess?.messages || []), { role: "user", content: text }],
    };
    setActiveSession(optimistic);
    setStreaming(true);
    setStreamStatus("Thinking...");
    setStreamText("");

    try {
      await api.streamChat(
        {
          session_id: prevSess?.session_id || null,
          message: text,
          chat_with_files: chatWithFiles,
          target_doc_ids: chatWithFiles ? selectedDocIds : [],
          user_role: "admin",
          tenant_id: "default",
        },
        {
          onStatus: (st) => setStreamStatus(st || "Working..."),
          onToken: (tok) => setStreamText((p) => p + tok),
          onDone: async (payload) => {
            setStreaming(false);
            setStreamStatus("");
            setStreamText("");
            const finalAns = payload.answer || "";
            const citations = payload.citations || [];
            setActiveSession((curr) => ({
              ...(curr || {}),
              session_id: payload.session_id,
              title: payload.title || curr?.title,
              messages: [
                ...(curr?.messages || []),
                { role: "assistant", content: finalAns, citations, trace: payload.trace },
              ],
            }));
            loadSessions();
          },
          onError: (detail) => {
            setStreaming(false);
            setStreamStatus("");
            setStreamText("");
            setActiveSession((curr) => ({
              ...(curr || {}),
              messages: [
                ...(curr?.messages || []),
                { role: "assistant", content: `Something went wrong: ${detail}`, citations: [] },
              ],
            }));
          },
        }
      );
    } catch (err) {
      setStreaming(false);
      setStreamStatus("");
      setStreamText("");
      setActiveSession((curr) => ({
        ...(curr || {}),
        messages: [
          ...(curr?.messages || []),
          { role: "assistant", content: `Connection error: ${err.message}`, citations: [] },
        ],
      }));
    }
  };

  const handleViewDocument = async (docId, isTrashed = false) => {
    const meta =
      (isTrashed ? trashedDocs : documents).find((d) => d.doc_id === docId) ||
      [...documents, ...trashedDocs].find((d) => d.doc_id === docId);
    const inTrash = Boolean(isTrashed || trashedDocs.some((d) => d.doc_id === docId));
    setViewerMetaFallback({ doc_id: docId, filename: meta?.filename || "Document", is_trashed: inTrash });
    setViewerData(null);
    setViewerError("");
    setViewerLoading(true);
    setViewerOpen(true);

    try {
      const data = await api.viewDocument(docId, inTrash);
      setViewerData(data);
    } catch (err) {
      setViewerError(`Error: ${err.message}`);
    } finally {
      setViewerLoading(false);
    }
  };

  const handleDownloadDocument = (docId, isTrashed = false) => {
    const inTrash = Boolean(isTrashed || trashedDocs.some((d) => d.doc_id === docId));
    const meta = [...documents, ...trashedDocs].find((d) => d.doc_id === docId);
    const a = document.createElement("a");
    a.href = `/api/documents/${docId}/download${inTrash ? "?include_trash=true" : ""}`;
    a.download = meta ? meta.filename : "document";
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleSelectTextModel = useCallback(
    async (modelId, providerId = null) => {
      try {
        const payload = { text_model: modelId };
        if (providerId) payload.text_provider = providerId;
        const updated = await api.updateSettings(payload);
        setSettings(updated);
      } catch (err) {
        showToast(err.message || "Could not switch model", true);
      }
    },
    [showToast]
  );

  const handleRefreshModels = useCallback(
    async (providerId = "openrouter") => {
      try {
        await api.refreshFreeModels(providerId);
        const latest = await api.getSettings();
        setSettings(latest);
      } catch (err) {
        showToast(err.message || "Failed to refresh models", true);
      }
    },
    [showToast]
  );

  return (
    <div className="flex h-[100dvh] w-screen overflow-hidden relative bg-[#212121] text-[#ececec]">
      <Sidebar
        desktopOpen={desktopSidebarOpen}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        sessions={sessions}
        currentSessionId={activeSession?.session_id}
        documents={documents}
        trashedDocs={trashedDocs}
        selectedDocIds={selectedDocIds}
        uploadBannerText={sidebarUploadText}
        trashSectionOpen={trashSectionOpen}
        onToggleTrashSection={() => setTrashSectionOpen((o) => !o)}
        onCreateNewChat={() => {
          setActiveSession(null);
          setMobileSidebarOpen(false);
        }}
        onOpenUploadModal={openUploadModal}
        onSelectSession={async (sid) => {
          const data = await api.getSession(sid);
          setActiveSession(data);
          setMobileSidebarOpen(false);
        }}
        onRenameSessionSubmit={async (sid, val) => {
          try {
            await api.renameSession(sid, val);
            if (activeSession?.session_id === sid) setActiveSession((p) => ({ ...p, title: val }));
            await loadSessions();
          } catch (err) {
            showToast(err.message || "Rename failed", true);
          }
        }}
        onDeleteSession={async (s) => {
          const ok = await requestConfirm({
            title: "Delete Chat?",
            message: `Are you sure you want to delete "${s.title}"?`,
            confirmLabel: "Delete",
            danger: true,
          });
          if (!ok) return;
          try {
            await api.deleteSession(s.session_id);
            if (activeSession?.session_id === s.session_id) setActiveSession(null);
            await loadSessions();
            showToast("Chat deleted");
          } catch (err) {
            showToast(err.message || "Could not delete chat", true);
          }
        }}
        onBulkDeleteSessions={async (ids, doneCb) => {
          const ok = await requestConfirm({
            title: `Delete ${ids.length} Selected Chat(s)?`,
            message: `Are you sure you want to delete ${ids.length} selected conversation(s)?`,
            confirmLabel: "Delete Selected",
            danger: true,
          });
          if (!ok) return;
          try {
            await api.bulkDeleteSessions(ids);
            if (activeSession?.session_id && ids.includes(activeSession.session_id)) setActiveSession(null);
            doneCb?.();
            await loadSessions();
            showToast(`${ids.length} chat(s) deleted`);
          } catch (err) {
            showToast(err.message || "Could not delete selected chats", true);
          }
        }}
        onDeleteAllSessions={async () => {
          if (!sessions.length) return;
          const ok = await requestConfirm({
            title: "Delete All Chats?",
            message: `Are you sure you want to delete all ${sessions.length} chat conversation(s)?`,
            confirmLabel: "Delete All",
            danger: true,
          });
          if (!ok) return;
          try {
            await api.deleteAllSessions();
            setActiveSession(null);
            await loadSessions();
            showToast("All chats deleted");
          } catch (err) {
            showToast(err.message || "Could not delete chats", true);
          }
        }}
        onToggleDocSelection={(docId) =>
          setSelectedDocIds((prev) => (prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]))
        }
        onViewDocument={handleViewDocument}
        onDownloadDocument={handleDownloadDocument}
        onRenameDocumentSubmit={async (docId, val) => {
          try {
            await api.renameDocument(docId, val);
            await loadDocuments();
          } catch (err) {
            showToast(err.message || "Rename failed", true);
          }
        }}
        onDeleteDocument={async (doc, isTrashed = false) => {
          const inTrash = Boolean(isTrashed || trashedDocs.some((d) => d.doc_id === doc.doc_id));
          const ok = await requestConfirm({
            title: inTrash ? "Delete Permanently?" : "Move to Recently Deleted?",
            message: inTrash
              ? `Are you sure you want to permanently delete "${doc.filename}"? This cannot be undone.`
              : `Delete "${doc.filename}"? It will be moved to Recently Deleted where you can still view, download, rename, or recover it.`,
            confirmLabel: inTrash ? "Delete Forever" : "Delete",
            danger: true,
          });
          if (!ok) return;
          try {
            await api.deleteDocument(doc.doc_id, inTrash);
            setSelectedDocIds((p) => p.filter((id) => id !== doc.doc_id));
            if (viewerMetaFallback?.doc_id === doc.doc_id) setViewerOpen(false);
            if (!inTrash) setTrashSectionOpen(true);
            await loadDocuments();
            showToast(inTrash ? "File permanently deleted" : "Moved to Recently Deleted");
          } catch (err) {
            showToast(err.message || "Delete failed", true);
          }
        }}
        onBulkDeleteDocuments={async (ids, permanent, doneCb) => {
          const ok = await requestConfirm({
            title: permanent ? `Delete ${ids.length} File(s) Permanently?` : `Delete ${ids.length} Selected File(s)?`,
            message: permanent
              ? `Permanently delete ${ids.length} selected file(s) from Recently Deleted? This cannot be undone.`
              : `Move ${ids.length} selected file(s) to Recently Deleted?`,
            confirmLabel: permanent ? "Delete Forever" : "Delete Selected",
            danger: true,
          });
          if (!ok) return;
          try {
            await api.bulkDeleteDocuments(ids, permanent);
            setSelectedDocIds((p) => p.filter((id) => !ids.includes(id)));
            if (viewerMetaFallback?.doc_id && ids.includes(viewerMetaFallback.doc_id)) setViewerOpen(false);
            if (!permanent) setTrashSectionOpen(true);
            doneCb?.();
            await loadDocuments();
            showToast(permanent ? `${ids.length} file(s) permanently deleted` : `${ids.length} file(s) moved to Recently Deleted`);
          } catch (err) {
            showToast(err.message || "Could not delete selected files", true);
          }
        }}
        onDeleteAllActiveFiles={async () => {
          if (!documents.length) return;
          const ok = await requestConfirm({
            title: "Delete All Files?",
            message: `Move all ${documents.length} file(s) to Recently Deleted?`,
            confirmLabel: "Delete All",
            danger: true,
          });
          if (!ok) return;
          try {
            await api.deleteAllDocuments(false);
            setSelectedDocIds([]);
            setViewerOpen(false);
            setTrashSectionOpen(true);
            await loadDocuments();
            showToast("All files moved to Recently Deleted");
          } catch (err) {
            showToast(err.message || "Could not delete files", true);
          }
        }}
        onRecoverDocument={async (docId) => {
          try {
            await api.recoverDocument(docId);
            await loadDocuments();
            showToast("File recovered");
          } catch (err) {
            showToast(err.message || "Could not recover file", true);
          }
        }}
        onBulkRecoverTrash={async (ids, doneCb) => {
          try {
            await api.bulkRecoverTrash(ids);
            doneCb?.();
            await loadDocuments();
            showToast(`${ids.length} file(s) recovered`);
          } catch (err) {
            showToast(err.message || "Could not recover selected files", true);
          }
        }}
        onEmptyTrash={async () => {
          if (!trashedDocs.length) return;
          const ok = await requestConfirm({
            title: "Delete All Trashed Files?",
            message: `Are you sure you want to permanently delete all ${trashedDocs.length} file(s) from Recently Deleted? This cannot be undone.`,
            confirmLabel: "Delete All",
            danger: true,
          });
          if (!ok) return;
          try {
            await api.emptyTrash();
            await loadDocuments();
            showToast("Recently Deleted cleared");
          } catch (err) {
            showToast(err.message || "Could not empty Recently Deleted", true);
          }
        }}
      />

      <ChatWorkspace
        session={activeSession}
        documents={documents}
        chatWithFiles={chatWithFiles}
        onSetChatWithFiles={setChatWithFiles}
        selectedDocIds={selectedDocIds}
        onToggleDocSelection={(docId) =>
          setSelectedDocIds((prev) => (prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]))
        }
        onSelectAllDocs={() => setSelectedDocIds([])}
        streaming={streaming}
        streamStatus={streamStatus}
        streamText={streamText}
        settings={settings}
        onSelectModel={handleSelectTextModel}
        onRefreshModels={handleRefreshModels}
        onToggleSidebar={() => {
          if (window.innerWidth < 768) setMobileSidebarOpen((o) => !o);
          else setDesktopSidebarOpen((o) => !o);
        }}
        onOpenUploadModal={openUploadModal}
        onOpenSettings={(provId) => {
          if (typeof provId === "string" && provId) {
            setSettingsFocusProvider(provId);
            setSettingsOpen(true);
          } else {
            setSettingsOpen((o) => !o);
          }
        }}
        onSendMessage={handleSendMessage}
        onShowCitation={(list, id) => {
          const item = list.find((c) => c.id === id);
          if (!item) return;
          setDrawerTitle(`Source [${item.id}]`);
          setDrawerItems([item]);
          setDrawerOpen(true);
        }}
        onShowAllCitations={(list) => {
          setDrawerTitle(`Sources (${list.length})`);
          setDrawerItems(list);
          setDrawerOpen(true);
        }}
      />

      <EvidenceDrawer open={drawerOpen} title={drawerTitle} items={drawerItems} onClose={() => setDrawerOpen(false)} />

      {/* Global Drag Overlay */}
      {globalDropVisible && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-6 pointer-events-none">
          <div className="border-2 border-dashed border-emerald-400 bg-[#1e1e1e]/95 rounded-3xl px-10 py-12 text-center shadow-2xl max-w-sm w-full">
            <svg className="w-10 h-10 mx-auto text-emerald-400 mb-3" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12" />
            </svg>
            <div className="text-base font-semibold text-white">Drop files to upload</div>
            <div className="text-xs text-neutral-400 mt-1">PDF, Word, PowerPoint, Excel, Images, Code, Text</div>
          </div>
        </div>
      )}

      <UploadModal
        open={uploadModalOpen}
        uploading={uploading}
        progressPct={uploadProgressPct}
        progressLabel={uploadProgressLabel}
        statusRows={uploadStatusRows}
        uploadDone={uploadDone}
        onFilesPicked={handleFilesPicked}
        onClose={closeUploadModal}
      />

      <FilePreviewModal
        open={viewerOpen}
        docView={viewerData}
        loading={viewerLoading}
        error={viewerError}
        metaFallback={viewerMetaFallback}
        onClose={() => setViewerOpen(false)}
        onAskAI={(docId) => {
          setSelectedDocIds([docId]);
          setChatWithFiles(true);
          setViewerOpen(false);
          setMobileSidebarOpen(false);
        }}
        onRecover={async (docId) => {
          await api.recoverDocument(docId);
          await loadDocuments();
          setViewerOpen(false);
          showToast("File recovered");
        }}
      />

      <SettingsDrawer
        open={settingsOpen}
        settings={settings}
        focusProvider={settingsFocusProvider}
        onClose={() => setSettingsOpen(false)}
        onSaved={setSettings}
        onRequestConfirm={requestConfirm}
        onNotify={showToast}
      />

      <ConfirmModal
        {...confirmState}
        onConfirm={() => resolveConfirm(true)}
        onCancel={() => resolveConfirm(false)}
      />

      {toast.visible && (
        <div
          style={{ zIndex: 9999 }}
          className={
            toast.isError
              ? "fixed bottom-5 right-5 px-4 py-2.5 rounded-xl bg-rose-950/95 border border-rose-500/40 shadow-2xl text-xs font-medium text-rose-200 max-w-sm"
              : "fixed bottom-5 right-5 px-4 py-2.5 rounded-xl bg-[#1f1f1f] border border-emerald-500/35 shadow-2xl text-xs font-medium text-emerald-200 max-w-sm"
          }
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
