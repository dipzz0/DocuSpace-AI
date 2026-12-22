async function request(url, options = {}) {
  const res = await fetch(url, options);
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (typeof data.detail === "string") msg = data.detail;
      else if (Array.isArray(data.detail)) {
        msg = data.detail.map((d) => `${d.filename || "File"}: ${d.error || d.msg || d}`).join("; ");
      }
    } catch {
      // ignore json parse failure
    }
    throw new Error(msg);
  }
  return res.json();
}

export const api = {
  health: () => request("/api/health"),

  // Settings & OpenRouter Free Catalog
  getSettings: () => request("/api/settings"),
  updateSettings: (payload) =>
    request("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  revealApiKey: (provider = "openrouter") =>
    request(`/api/settings/api-key?provider=${encodeURIComponent(provider)}`),
  deleteApiKey: (provider = "openrouter") =>
    request(`/api/settings/api-key/delete?provider=${encodeURIComponent(provider)}`, { method: "POST" }),
  refreshFreeModels: (provider = "openrouter") =>
    request(`/api/settings/refresh-models?provider=${encodeURIComponent(provider)}`, { method: "POST" }),
  getUsage: (modelId, force = false, provider = "") => {
    const params = new URLSearchParams();
    if (modelId) params.set("model_id", modelId);
    if (provider) params.set("provider", provider);
    if (force) params.set("force", "1");
    const qs = params.toString();
    return request(`/api/usage${qs ? `?${qs}` : ""}`);
  },

  // Sessions
  listSessions: () => request("/api/sessions"),
  createSession: (title = "New Chat") =>
    request("/api/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title }),
    }),
  getSession: (id) => request(`/api/sessions/${id}`),
  renameSession: (id, title) =>
    request(`/api/sessions/${id}/rename`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title }),
    }),
  deleteSession: (id) => request(`/api/sessions/${id}/delete`, { method: "POST" }),
  bulkDeleteSessions: (session_ids) =>
    request("/api/sessions/bulk-delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ session_ids }),
    }),
  deleteAllSessions: () => request("/api/sessions/delete-all", { method: "POST" }),

  // Documents & Trash
  listDocuments: () => request("/api/documents?user_role=admin"),
  viewDocument: (docId, includeTrash = false) =>
    request(`/api/documents/${docId}/view?user_role=admin&include_trash=${includeTrash ? "true" : "false"}`),
  renameDocument: (docId, filename) =>
    request(`/api/documents/${docId}/rename`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ filename }),
    }),
  deleteDocument: (docId, permanent = false) =>
    request(`/api/documents/${docId}/delete${permanent ? "?permanent=true" : ""}`, { method: "POST" }),
  bulkDeleteDocuments: (doc_ids, permanent = false) =>
    request("/api/documents/bulk-delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ doc_ids, permanent }),
    }),
  deleteAllDocuments: (permanent = false) =>
    request(`/api/documents/delete-all?permanent=${permanent ? "true" : "false"}`, { method: "POST" }),
  recoverDocument: (docId) => request(`/api/documents/${docId}/recover`, { method: "POST" }),
  bulkRecoverTrash: (doc_ids) =>
    request("/api/trash/bulk-recover", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ doc_ids }),
    }),
  emptyTrash: () => request("/api/trash/empty", { method: "POST" }),

  uploadFilesWithProgress: (files, { onProgress, signal }) =>
    new Promise((resolve, reject) => {
      const fd = new FormData();
      for (const f of files) fd.append("files", f);
      fd.append("allowed_roles", "public");
      fd.append("tenant_id", "default");

      const xhr = new XMLHttpRequest();
      xhr.open("POST", "/api/upload", true);

      if (signal) {
        if (signal.aborted) {
          xhr.abort();
          reject(Object.assign(new Error("Upload cancelled"), { name: "AbortError" }));
          return;
        }
        signal.addEventListener("abort", () => xhr.abort(), { once: true });
      }

      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && onProgress) {
          const pct = Math.min(92, Math.max(10, Math.round((ev.loaded / ev.total) * 90)));
          onProgress(pct);
        }
      };

      xhr.onload = () => {
        try {
          const data = JSON.parse(xhr.responseText);
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(data);
          } else {
            reject(
              new Error(
                typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail || `Upload failed (${xhr.status})`)
              )
            );
          }
        } catch {
          reject(new Error(`Upload failed (${xhr.status}).`));
        }
      };

      xhr.onerror = () => reject(new Error("Network error during upload."));
      xhr.onabort = () => reject(Object.assign(new Error("Upload cancelled"), { name: "AbortError" }));
      xhr.send(fd);
    }),

  async streamChat(payload, { onStatus, onToken, onDone, onError, signal }) {
    const res = await fetch("/api/chat/stream", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal,
    });
    if (!res.ok) {
      let msg = `Request failed (${res.status}). Please try again.`;
      try {
        const d = await res.json();
        if (d.detail) msg = d.detail;
      } catch {
        // ignore
      }
      throw new Error(msg);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    const dispatchBlock = (block) => {
      const lines = block.split(/\r?\n/);
      let eventName = "message";
      const dataLines = [];
      for (const line of lines) {
        if (line.startsWith("event:")) eventName = line.slice(6).trim();
        else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
      }
      if (!dataLines.length) return;
      try {
        const parsed = JSON.parse(dataLines.join("\n"));
        if (eventName === "status" && onStatus) onStatus(parsed.text || "");
        else if (eventName === "token" && onToken) onToken(parsed.text || "");
        else if (eventName === "done" && onDone) onDone(parsed);
        else if (eventName === "error" && onError) onError(parsed.detail || "Unknown error");
      } catch {
        // ignore malformed sse chunk
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() || "";
      for (const blk of blocks) {
        if (blk.trim() && !blk.startsWith(":")) dispatchBlock(blk);
      }
    }
    if (buffer.trim() && !buffer.startsWith(":")) dispatchBlock(buffer);
  },
};
