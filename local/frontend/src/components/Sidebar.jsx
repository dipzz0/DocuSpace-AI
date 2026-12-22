import React, { useEffect, useState } from "react";

export function Sidebar({
  desktopOpen,
  mobileOpen,
  onCloseMobile,
  sessions,
  currentSessionId,
  documents,
  trashedDocs,
  selectedDocIds,
  uploadBannerText,
  onCreateNewChat,
  onOpenUploadModal,
  onSelectSession,
  onRenameSessionSubmit,
  onDeleteSession,
  onBulkDeleteSessions,
  onDeleteAllSessions,
  onToggleDocSelection,
  onViewDocument,
  onDownloadDocument,
  onRenameDocumentSubmit,
  onDeleteDocument,
  onBulkDeleteDocuments,
  onDeleteAllActiveFiles,
  onRecoverDocument,
  onBulkRecoverTrash,
  onEmptyTrash,
  trashSectionOpen,
  onToggleTrashSection,
}) {
  const [sessionSelectMode, setSessionSelectMode] = useState(false);
  const [checkedSessionIds, setCheckedSessionIds] = useState([]);
  const [renamingSessionId, setRenamingSessionId] = useState(null);
  const [renameSessionVal, setRenameSessionVal] = useState("");

  const [fileSelectMode, setFileSelectMode] = useState(false);
  const [checkedFileIds, setCheckedFileIds] = useState([]);

  const [trashSelectMode, setTrashSelectMode] = useState(false);
  const [checkedTrashIds, setCheckedTrashIds] = useState([]);

  const [activeFileMenuId, setActiveFileMenuId] = useState(null);
  const [renamingDocId, setRenamingDocId] = useState(null);
  const [renameDocVal, setRenameDocVal] = useState("");

  useEffect(() => {
    const closeMenu = (e) => {
      if (activeFileMenuId && !e.target.closest("[data-doc-item]")) {
        setActiveFileMenuId(null);
      }
    };
    document.addEventListener("click", closeMenu);
    return () => document.removeEventListener("click", closeMenu);
  }, [activeFileMenuId]);

  useEffect(() => {
    if (!sessions.length) setSessionSelectMode(false);
    setCheckedSessionIds((prev) => prev.filter((id) => sessions.some((s) => s.session_id === id)));
  }, [sessions]);

  useEffect(() => {
    if (!documents.length) setFileSelectMode(false);
    setCheckedFileIds((prev) => prev.filter((id) => documents.some((d) => d.doc_id === id)));
  }, [documents]);

  useEffect(() => {
    if (!trashedDocs.length) setTrashSelectMode(false);
    setCheckedTrashIds((prev) => prev.filter((id) => trashedDocs.some((d) => d.doc_id === id)));
  }, [trashedDocs]);

  const toggleId = (list, setList, id) => {
    setList(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const commitSessionRename = async (sess) => {
    const id = sess.session_id;
    setRenamingSessionId(null);
    const val = renameSessionVal.trim();
    if (val && val !== sess.title) {
      await onRenameSessionSubmit(id, val);
    }
  };

  const commitDocRename = async (doc) => {
    const id = doc.doc_id;
    setRenamingDocId(null);
    const val = renameDocVal.trim();
    if (val && val !== doc.filename) {
      await onRenameDocumentSubmit(id, val);
    }
  };

  return (
    <>
      {mobileOpen && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 z-30 bg-black/60 md:hidden"
        />
      )}

      <aside
        className={`${
          desktopOpen ? "md:flex" : "md:hidden"
        } fixed md:static inset-y-0 left-0 z-40 w-72 bg-[#171717] border-r border-white/[0.08] flex flex-col shrink-0 transform transition-transform duration-200 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
        }`}
      >
        {/* Top Actions */}
        <div className="p-3 flex items-center gap-2 border-b border-white/[0.08]">
          <button
            onClick={onCreateNewChat}
            className="flex-1 flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-sm font-medium text-neutral-100 transition"
          >
            <svg className="w-4 h-4 text-neutral-300" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path d="M12 5v14M5 12h14" />
            </svg>
            <span>New chat</span>
          </button>
          <button
            onClick={onOpenUploadModal}
            title="Upload files"
            className="p-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-neutral-300 transition"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12" />
            </svg>
          </button>
          <button onClick={onCloseMobile} className="md:hidden p-2 rounded-lg hover:bg-white/10 text-neutral-400">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Scrollable Chats + Files + Recently Deleted */}
        <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-5">
          {/* CHATS */}
          <div>
            <div className="px-2 pb-1.5 flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium uppercase tracking-wider text-neutral-500">Chats</span>
              {sessions.length > 0 && (
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      setSessionSelectMode(!sessionSelectMode);
                      setCheckedSessionIds([]);
                    }}
                    className="text-[11px] text-neutral-400 hover:text-white font-medium transition"
                  >
                    {sessionSelectMode ? "Cancel" : "Select"}
                  </button>
                  {!sessionSelectMode && (
                    <button
                      onClick={onDeleteAllSessions}
                      className="text-[11px] text-rose-400 hover:text-rose-300 font-medium transition"
                    >
                      Delete All
                    </button>
                  )}
                </div>
              )}
            </div>

            {sessionSelectMode && sessions.length > 0 && (
              <div className="mx-1 mb-1.5 px-2 py-1.5 rounded-lg bg-white/[0.04] border border-white/10 flex items-center justify-between gap-1.5 text-[11px]">
                <label className="flex items-center gap-1.5 text-neutral-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sessions.length > 0 && checkedSessionIds.length === sessions.length}
                    onChange={(e) => setCheckedSessionIds(e.target.checked ? sessions.map((s) => s.session_id) : [])}
                    className="accent-emerald-500 rounded"
                  />
                  <span>All</span>
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    disabled={checkedSessionIds.length === 0}
                    onClick={() =>
                      onBulkDeleteSessions(checkedSessionIds, () => {
                        setSessionSelectMode(false);
                        setCheckedSessionIds([]);
                      })
                    }
                    className="px-2 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500/35 text-rose-300 font-medium disabled:opacity-40 transition"
                  >
                    Delete ({checkedSessionIds.length})
                  </button>
                  <button
                    onClick={() => {
                      setSessionSelectMode(false);
                      setCheckedSessionIds([]);
                    }}
                    className="px-1.5 py-0.5 rounded bg-white/[0.06] hover:bg-white/15 text-neutral-300 transition"
                  >
                    Done
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-0.5">
              {sessions.length === 0 ? (
                <div className="px-2 py-1 text-xs text-neutral-500">No chats yet</div>
              ) : (
                sessions.map((s) => {
                  const isChecked = checkedSessionIds.includes(s.session_id);
                  const isActive = s.session_id === currentSessionId;
                  const isRenaming = renamingSessionId === s.session_id;
                  return (
                    <div
                      key={s.session_id}
                      onClick={() => {
                        if (isRenaming) return;
                        if (sessionSelectMode) toggleId(checkedSessionIds, setCheckedSessionIds, s.session_id);
                        else onSelectSession(s.session_id);
                      }}
                      className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs cursor-pointer transition ${
                        sessionSelectMode
                          ? isChecked
                            ? "bg-rose-500/15 text-rose-200"
                            : "text-neutral-300 hover:bg-white/[0.05]"
                          : isActive
                          ? "bg-white/[0.1] text-white"
                          : "text-neutral-300 hover:bg-white/[0.05]"
                      }`}
                    >
                      {isRenaming ? (
                        <input
                          autoFocus
                          type="text"
                          value={renameSessionVal}
                          onChange={(e) => setRenameSessionVal(e.target.value)}
                          onClick={(e) => e.stopPropagation()}
                          onBlur={() => commitSessionRename(s)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              commitSessionRename(s);
                            } else if (e.key === "Escape") {
                              setRenamingSessionId(null);
                            }
                          }}
                          className="w-full bg-[#2a2a2a] text-white text-xs px-2 py-1 rounded border border-emerald-500 focus:outline-none"
                        />
                      ) : (
                        <>
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            {sessionSelectMode && (
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => toggleId(checkedSessionIds, setCheckedSessionIds, s.session_id)}
                                onClick={(e) => e.stopPropagation()}
                                className="accent-rose-500 rounded shrink-0"
                              />
                            )}
                            <span className="truncate flex-1">{s.title}</span>
                          </div>
                          {!sessionSelectMode && (
                            <div className="flex items-center gap-1 opacity-70 sm:opacity-0 group-hover:opacity-100 shrink-0">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setRenamingSessionId(s.session_id);
                                  setRenameSessionVal(s.title);
                                }}
                                title="Rename"
                                className="p-1 rounded hover:bg-white/10 text-neutral-400 hover:text-white"
                              >
                                <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                                  <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" />
                                </svg>
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onDeleteSession(s);
                                }}
                                title="Delete"
                                className="p-1 rounded hover:bg-white/10 text-neutral-400 hover:text-rose-400"
                              >
                                <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                                  <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" />
                                </svg>
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* FILES */}
          <div className="pt-3 border-t border-white/[0.08]">
            <div className="px-2 pb-1.5 flex items-center justify-between gap-1.5">
              <span className="text-[11px] font-medium uppercase tracking-wider text-neutral-500">Files</span>
              <div className="flex items-center gap-2">
                {documents.length > 0 && (
                  <button
                    onClick={() => {
                      setFileSelectMode(!fileSelectMode);
                      setCheckedFileIds([]);
                      setActiveFileMenuId(null);
                    }}
                    className="text-[11px] text-neutral-400 hover:text-white font-medium transition"
                  >
                    {fileSelectMode ? "Cancel" : "Select"}
                  </button>
                )}
                {documents.length > 0 && !fileSelectMode && (
                  <button
                    onClick={onDeleteAllActiveFiles}
                    className="text-[11px] text-rose-400 hover:text-rose-300 font-medium transition"
                  >
                    Delete All
                  </button>
                )}
                <button onClick={onOpenUploadModal} className="text-[11px] text-emerald-400 hover:text-emerald-300 font-medium">
                  + Add
                </button>
              </div>
            </div>

            {fileSelectMode && documents.length > 0 && (
              <div className="mx-1 mb-1.5 px-2 py-1.5 rounded-lg bg-white/[0.04] border border-white/10 flex items-center justify-between gap-1.5 text-[11px]">
                <label className="flex items-center gap-1.5 text-neutral-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={documents.length > 0 && checkedFileIds.length === documents.length}
                    onChange={(e) => setCheckedFileIds(e.target.checked ? documents.map((d) => d.doc_id) : [])}
                    className="accent-emerald-500 rounded"
                  />
                  <span>All</span>
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    disabled={checkedFileIds.length === 0}
                    onClick={() =>
                      onBulkDeleteDocuments(checkedFileIds, false, () => {
                        setFileSelectMode(false);
                        setCheckedFileIds([]);
                      })
                    }
                    className="px-2 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500/35 text-rose-300 font-medium disabled:opacity-40 transition"
                  >
                    Delete ({checkedFileIds.length})
                  </button>
                  <button
                    onClick={() => {
                      setFileSelectMode(false);
                      setCheckedFileIds([]);
                    }}
                    className="px-1.5 py-0.5 rounded bg-white/[0.06] hover:bg-white/15 text-neutral-300 transition"
                  >
                    Done
                  </button>
                </div>
              </div>
            )}

            {uploadBannerText && (
              <div className="mx-1 mb-2 px-2.5 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-[11px] text-emerald-300 flex items-center gap-2">
                <span className="w-3 h-3 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin shrink-0" />
                <span className="truncate">{uploadBannerText}</span>
              </div>
            )}

            <div className="space-y-1">
              {documents.length === 0 ? (
                <div className="px-2 py-1 text-xs text-neutral-500">No files uploaded</div>
              ) : (
                documents.map((d) => {
                  const isSelected = selectedDocIds.includes(d.doc_id);
                  const isChecked = checkedFileIds.includes(d.doc_id);
                  const menuOpen = !fileSelectMode && activeFileMenuId === d.doc_id;
                  const isRenaming = renamingDocId === d.doc_id;
                  return (
                    <div
                      key={d.doc_id}
                      data-doc-item="1"
                      className={`rounded-xl transition ${menuOpen ? "bg-[#222222] border border-white/10" : ""}`}
                    >
                      <div
                        onClick={(e) => {
                          e.stopPropagation();
                          if (isRenaming) return;
                          if (fileSelectMode) toggleId(checkedFileIds, setCheckedFileIds, d.doc_id);
                          else setActiveFileMenuId(menuOpen ? null : d.doc_id);
                        }}
                        className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs cursor-pointer transition ${
                          fileSelectMode
                            ? isChecked
                              ? "bg-rose-500/15 text-rose-200"
                              : "text-neutral-300 hover:bg-white/[0.06]"
                            : isSelected && !menuOpen
                            ? "bg-emerald-500/15 text-emerald-300"
                            : "text-neutral-300 hover:bg-white/[0.06]"
                        }`}
                      >
                        {isRenaming ? (
                          <input
                            autoFocus
                            type="text"
                            value={renameDocVal}
                            onChange={(e) => setRenameDocVal(e.target.value)}
                            onClick={(e) => e.stopPropagation()}
                            onBlur={() => commitDocRename(d)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                commitDocRename(d);
                              } else if (e.key === "Escape") {
                                setRenamingDocId(null);
                              }
                            }}
                            className="w-full bg-[#2a2a2a] text-white text-xs px-2 py-1 rounded border border-emerald-500 focus:outline-none"
                          />
                        ) : (
                          <>
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              {fileSelectMode ? (
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => toggleId(checkedFileIds, setCheckedFileIds, d.doc_id)}
                                  onClick={(e) => e.stopPropagation()}
                                  className="accent-rose-500 rounded shrink-0"
                                />
                              ) : (
                                <svg
                                  className={`w-3.5 h-3.5 shrink-0 ${isSelected ? "text-emerald-400" : "text-neutral-400"}`}
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2"
                                  viewBox="0 0 24 24"
                                >
                                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                                  <polyline points="14 2 14 8 20 8" />
                                </svg>
                              )}
                              <span className="truncate">{d.filename}</span>
                            </div>
                            {!fileSelectMode && (
                              <div className="flex items-center gap-1 shrink-0">
                                {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" title="Selected for chat" />}
                                <svg className="w-3.5 h-3.5 text-neutral-500 group-hover:text-neutral-200" fill="currentColor" viewBox="0 0 24 24">
                                  <circle cx="5" cy="12" r="1.7" />
                                  <circle cx="12" cy="12" r="1.7" />
                                  <circle cx="19" cy="12" r="1.7" />
                                </svg>
                              </div>
                            )}
                          </>
                        )}
                      </div>

                      {menuOpen && !isRenaming && (
                        <div className="px-2 pb-2 pt-1 space-y-1 border-t border-white/[0.06]">
                          <div className="grid grid-cols-2 gap-1">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveFileMenuId(null);
                                onViewDocument(d.doc_id, false);
                              }}
                              className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] text-neutral-200 hover:bg-white/10 transition"
                            >
                              <svg className="w-3.5 h-3.5 text-neutral-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                                <circle cx="12" cy="12" r="3" />
                              </svg>
                              <span>View</span>
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveFileMenuId(null);
                                onDownloadDocument(d.doc_id, false);
                              }}
                              className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] text-neutral-200 hover:bg-white/10 transition"
                            >
                              <svg className="w-3.5 h-3.5 text-neutral-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" />
                              </svg>
                              <span>Download</span>
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveFileMenuId(null);
                                setRenamingDocId(d.doc_id);
                                setRenameDocVal(d.filename);
                              }}
                              className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] text-neutral-200 hover:bg-white/10 transition"
                            >
                              <svg className="w-3.5 h-3.5 text-neutral-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                                <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" />
                              </svg>
                              <span>Rename</span>
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveFileMenuId(null);
                                onDeleteDocument(d, false);
                              }}
                              className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] text-rose-400 hover:bg-rose-500/15 transition"
                            >
                              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                                <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" />
                              </svg>
                              <span>Delete</span>
                            </button>
                          </div>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleDocSelection(d.doc_id);
                            }}
                            className={`w-full flex items-center justify-center gap-1.5 px-2 py-1 rounded-lg text-[11px] font-medium ${
                              isSelected ? "bg-emerald-500/20 text-emerald-300" : "bg-white/[0.05] text-neutral-300 hover:bg-white/10"
                            } transition`}
                          >
                            <span>{isSelected ? "✓ Active in chat" : "Select for chat"}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* RECENTLY DELETED */}
          <div className="pt-3 border-t border-white/[0.08]">
            <div className="px-2 pb-1.5 flex items-center justify-between gap-1.5">
              <button onClick={onToggleTrashSection} className="flex items-center gap-1.5 text-left group min-w-0">
                <svg className="w-3.5 h-3.5 text-neutral-500 group-hover:text-neutral-300 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" />
                </svg>
                <span className="text-[11px] font-medium uppercase tracking-wider text-neutral-500 group-hover:text-neutral-300 truncate transition">
                  Recently Deleted
                </span>
                <span className="px-1.5 py-0.2 rounded-full bg-white/[0.06] text-[10px] text-neutral-400 shrink-0">
                  {trashedDocs.length}
                </span>
                <svg
                  className="w-3.5 h-3.5 text-neutral-500 transition-transform duration-150 shrink-0"
                  style={{ transform: trashSectionOpen ? "rotate(180deg)" : "rotate(0deg)" }}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                >
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>

              {trashedDocs.length > 0 && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      const next = !trashSelectMode;
                      setTrashSelectMode(next);
                      setCheckedTrashIds([]);
                      if (next && !trashSectionOpen) onToggleTrashSection();
                      if (next) setActiveFileMenuId(null);
                    }}
                    className="text-[11px] text-neutral-400 hover:text-white font-medium transition"
                  >
                    {trashSelectMode ? "Cancel" : "Select"}
                  </button>
                  {!trashSelectMode && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onEmptyTrash();
                      }}
                      className="text-[11px] text-rose-400 hover:text-rose-300 font-medium transition"
                    >
                      Delete All
                    </button>
                  )}
                </div>
              )}
            </div>

            {trashSelectMode && trashedDocs.length > 0 && (
              <div className="mx-1 mb-1.5 px-2 py-1.5 rounded-lg bg-white/[0.04] border border-white/10 flex items-center justify-between gap-1 text-[11px]">
                <label className="flex items-center gap-1 text-neutral-300 cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={trashedDocs.length > 0 && checkedTrashIds.length === trashedDocs.length}
                    onChange={(e) => setCheckedTrashIds(e.target.checked ? trashedDocs.map((d) => d.doc_id) : [])}
                    className="accent-emerald-500 rounded"
                  />
                  <span>All</span>
                </label>
                <div className="flex items-center gap-1 flex-wrap justify-end">
                  <button
                    disabled={checkedTrashIds.length === 0}
                    onClick={() =>
                      onBulkRecoverTrash(checkedTrashIds, () => {
                        setTrashSelectMode(false);
                        setCheckedTrashIds([]);
                      })
                    }
                    className="px-1.5 py-0.5 rounded bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-300 font-medium disabled:opacity-40 transition"
                  >
                    Recover ({checkedTrashIds.length})
                  </button>
                  <button
                    disabled={checkedTrashIds.length === 0}
                    onClick={() =>
                      onBulkDeleteDocuments(checkedTrashIds, true, () => {
                        setTrashSelectMode(false);
                        setCheckedTrashIds([]);
                      })
                    }
                    className="px-1.5 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500/35 text-rose-300 font-medium disabled:opacity-40 transition"
                  >
                    Delete ({checkedTrashIds.length})
                  </button>
                  <button
                    onClick={() => {
                      setTrashSelectMode(false);
                      setCheckedTrashIds([]);
                    }}
                    className="px-1.5 py-0.5 rounded bg-white/[0.06] hover:bg-white/15 text-neutral-300 transition"
                  >
                    Done
                  </button>
                </div>
              </div>
            )}

            {trashSectionOpen && (
              <div className="space-y-1 mt-1">
                {trashedDocs.length === 0 ? (
                  <div className="px-2 py-1.5 text-[11px] text-neutral-500">No deleted files</div>
                ) : (
                  trashedDocs.map((d) => {
                    const isChecked = checkedTrashIds.includes(d.doc_id);
                    const menuOpen = !trashSelectMode && activeFileMenuId === d.doc_id;
                    const isRenaming = renamingDocId === d.doc_id;
                    return (
                      <div
                        key={d.doc_id}
                        data-doc-item="1"
                        className={`rounded-xl transition ${menuOpen ? "bg-[#222222] border border-white/10" : ""}`}
                      >
                        <div
                          onClick={(e) => {
                            e.stopPropagation();
                            if (isRenaming) return;
                            if (trashSelectMode) toggleId(checkedTrashIds, setCheckedTrashIds, d.doc_id);
                            else setActiveFileMenuId(menuOpen ? null : d.doc_id);
                          }}
                          className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs cursor-pointer transition ${
                            isChecked && trashSelectMode
                              ? "bg-rose-500/15 text-rose-200"
                              : "text-neutral-400 hover:bg-white/[0.06] hover:text-neutral-200"
                          }`}
                        >
                          {isRenaming ? (
                            <input
                              autoFocus
                              type="text"
                              value={renameDocVal}
                              onChange={(e) => setRenameDocVal(e.target.value)}
                              onClick={(e) => e.stopPropagation()}
                              onBlur={() => commitDocRename(d)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  commitDocRename(d);
                                } else if (e.key === "Escape") {
                                  setRenamingDocId(null);
                                }
                              }}
                              className="w-full bg-[#2a2a2a] text-white text-xs px-2 py-1 rounded border border-emerald-500 focus:outline-none"
                            />
                          ) : (
                            <>
                              <div className="flex items-center gap-2 min-w-0 flex-1">
                                {trashSelectMode ? (
                                  <input
                                    type="checkbox"
                                    checked={isChecked}
                                    onChange={() => toggleId(checkedTrashIds, setCheckedTrashIds, d.doc_id)}
                                    onClick={(e) => e.stopPropagation()}
                                    className="accent-rose-500 rounded shrink-0"
                                  />
                                ) : (
                                  <svg className="w-3.5 h-3.5 shrink-0 text-neutral-500" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                                    <polyline points="14 2 14 8 20 8" />
                                  </svg>
                                )}
                                <span className="truncate">{d.filename}</span>
                              </div>
                              {!trashSelectMode && (
                                <svg className="w-3.5 h-3.5 text-neutral-500 group-hover:text-neutral-200 shrink-0" fill="currentColor" viewBox="0 0 24 24">
                                  <circle cx="5" cy="12" r="1.7" />
                                  <circle cx="12" cy="12" r="1.7" />
                                  <circle cx="19" cy="12" r="1.7" />
                                </svg>
                              )}
                            </>
                          )}
                        </div>

                        {menuOpen && !isRenaming && (
                          <div className="px-2 pb-2 pt-1 space-y-1 border-t border-white/[0.06]">
                            <div className="grid grid-cols-2 gap-1">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setActiveFileMenuId(null);
                                  onViewDocument(d.doc_id, true);
                                }}
                                className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] text-neutral-200 hover:bg-white/10 transition"
                              >
                                <svg className="w-3.5 h-3.5 text-neutral-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                                  <circle cx="12" cy="12" r="3" />
                                </svg>
                                <span>View</span>
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setActiveFileMenuId(null);
                                  onDownloadDocument(d.doc_id, true);
                                }}
                                className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] text-neutral-200 hover:bg-white/10 transition"
                              >
                                <svg className="w-3.5 h-3.5 text-neutral-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" />
                                </svg>
                                <span>Download</span>
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setActiveFileMenuId(null);
                                  setRenamingDocId(d.doc_id);
                                  setRenameDocVal(d.filename);
                                }}
                                className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] text-neutral-200 hover:bg-white/10 transition"
                              >
                                <svg className="w-3.5 h-3.5 text-neutral-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                                  <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" />
                                </svg>
                                <span>Rename</span>
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setActiveFileMenuId(null);
                                  onRecoverDocument(d.doc_id);
                                }}
                                className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] text-emerald-300 hover:bg-emerald-500/15 transition"
                              >
                                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                                  <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                                  <path d="M3 3v5h5" />
                                </svg>
                                <span>Recover</span>
                              </button>
                            </div>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveFileMenuId(null);
                                onDeleteDocument(d, true);
                              }}
                              className="w-full flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] font-medium text-rose-400 bg-rose-500/10 hover:bg-rose-500/20 transition"
                            >
                              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                                <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" />
                              </svg>
                              <span>Delete Forever</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
