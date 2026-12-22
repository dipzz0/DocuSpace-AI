import {
  CURATED_FREE_TEXT_MODELS,
  DEFAULT_FREE_TEXT_MODEL,
  DEFAULT_FREE_VISION_MODEL,
  PROVIDER_MAP,
  PROVIDER_SPECS,
  assertStrictlyFreeModel,
  maskKeyPreview,
} from "./engine/providers";
import { dbStore } from "./engine/storage";
import { buildChunksFromSections, fileToResizedJpegDataUrl, parseBrowserFile } from "./engine/parsers";
import { embedChunksBestEffort, retrieveChunksForQuery } from "./engine/retrieval";
import {
  IDENTITY_CONFIDENTIAL_RESPONSE,
  isIdentityOrModelProbe,
  redactSensitiveText,
  sanitizeOutput,
  scanPromptInjection,
} from "./engine/security";
import {
  checkHostedAvailability,
  describeImageWithVision,
  fetchLiveOpenRouterFreeModels,
  fetchOpenRouterKeyUsage,
  getFormattedUsage,
  sanitizeCitations,
  streamLLMResponse,
} from "./engine/llm";

const DEFAULT_SETTINGS_STATE = {
  text_provider: "without_api",
  vision_provider: "without_api",
  text_model: DEFAULT_FREE_TEXT_MODEL,
  vision_model: DEFAULT_FREE_VISION_MODEL,
  keys: {},
  openrouter_models: CURATED_FREE_TEXT_MODELS,
};

let rawUrlCache = new Map();

function makeId(prefix) {
  const bytes = new Uint8Array(5);
  crypto.getRandomValues(bytes);
  return `${prefix}_${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

async function getRawSettingsState() {
  const saved = await dbStore.getKV("settings", null);
  return {
    ...DEFAULT_SETTINGS_STATE,
    ...(saved || {}),
    keys: { ...((saved && saved.keys) || {}) },
    openrouter_models: (saved && saved.openrouter_models?.length ? saved.openrouter_models : CURATED_FREE_TEXT_MODELS),
  };
}

function buildPublicSettings(st, hostedAvailable = false) {
  const orModels = st.openrouter_models || CURATED_FREE_TEXT_MODELS;
  const providers = PROVIDER_SPECS.map((spec) => {
    const isOrPool = spec.id === "openrouter" || spec.id === "without_api";
    const models = isOrPool ? orModels : spec.models;
    const vis = models.filter((m) => m.supports_vision);
    const keyVal = spec.id === "without_api" ? "" : st.keys?.[spec.id] || "";
    const configured = spec.id === "without_api" ? Boolean(hostedAvailable) : Boolean(keyVal);
    return {
      id: spec.id,
      name: spec.name,
      tier: spec.tier,
      docs_url: spec.docs_url,
      badge: spec.badge || null,
      hosted: Boolean(spec.hosted),
      configured,
      api_key_preview: maskKeyPreview(keyVal),
      models,
      vision_models: vis.length ? vis : models,
    };
  });

  const activeKey = st.text_provider === "without_api" ? "" : st.keys?.[st.text_provider] || "";
  const activeConfigured = st.text_provider === "without_api" ? Boolean(hostedAvailable) : Boolean(activeKey);
  const activeProv = providers.find((p) => p.id === st.text_provider);
  const visionProv = providers.find((p) => p.id === st.vision_provider);

  return {
    hosted_available: Boolean(hostedAvailable),
    openrouter_configured: activeConfigured,
    api_key_preview: maskKeyPreview(activeKey),
    text_provider: st.text_provider,
    vision_provider: st.vision_provider,
    text_model: st.text_model,
    vision_model: st.vision_model,
    strict_free_only: st.text_provider === "openrouter" || st.text_provider === "without_api",
    workspace_dir: "Browser IndexedDB (Persistent Local Storage)",
    text_models: activeProv?.models || orModels,
    vision_models: visionProv?.vision_models || orModels,
    providers,
  };
}

function toDocSummary(doc) {
  return {
    doc_id: doc.doc_id,
    filename: doc.filename,
    file_ext: doc.file_ext,
    size_bytes: doc.size_bytes,
    uploaded_at: doc.uploaded_at,
    is_trashed: Boolean(doc.is_trashed),
    chunk_count: doc.chunk_count || doc.chunks?.length || 0,
  };
}

function extractHistoryForMode(session, chatWithFiles) {
  const targetMode = chatWithFiles ? "chat_with_files" : "normal_chat";
  const raw = session?.messages || [];
  const turns = [];
  for (let i = 0; i < raw.length; ) {
    const u = raw[i];
    const a = raw[i + 1];
    if (u?.role === "user" && a?.role === "assistant") {
      const status = a.trace?.faithfulness_status || "";
      if (status !== "identity_shielded" && status !== "blocked_by_security") {
        const mode = a.trace?.mode || (a.citations?.length ? "chat_with_files" : "normal_chat");
        if (mode === targetMode) {
          turns.push({ role: "user", content: u.content || "" });
          turns.push({ role: "assistant", content: a.content || "" });
        }
      }
      i += 2;
    } else {
      i += 1;
    }
  }
  return turns;
}

export const api = {
  getDefaultSettingsSync() {
    return buildPublicSettings(DEFAULT_SETTINGS_STATE);
  },

  async health() {
    const [st, hosted] = await Promise.all([getRawSettingsState(), checkHostedAvailability()]);
    const docs = (await dbStore.listDocuments()).filter((d) => !d.is_trashed);
    return {
      status: "ok",
      mock_mode: false,
      hosted_available: hosted,
      openrouter_configured: st.text_provider === "without_api" ? hosted : Boolean(st.keys?.[st.text_provider]),
      text_provider: st.text_provider,
      vision_provider: st.vision_provider,
      text_model: st.text_model,
      vision_model: st.vision_model,
      indexed_documents: docs.length,
    };
  },

  async getSettings() {
    const [st, hosted] = await Promise.all([getRawSettingsState(), checkHostedAvailability()]);
    return buildPublicSettings(st, hosted);
  },

  async updateSettings(payload) {
    const st = await getRawSettingsState();
    const nextTProv = (payload.text_provider || st.text_provider || "without_api").trim().toLowerCase();
    let nextVProv = (payload.vision_provider || st.vision_provider || "without_api").trim().toLowerCase();

    if (!PROVIDER_MAP[nextTProv]) throw new Error(`Unsupported provider '${nextTProv}'.`);
    if (!PROVIDER_MAP[nextVProv]) throw new Error(`Unsupported vision provider '${nextVProv}'.`);

    const keyProv = (payload.provider || (payload.openrouter_api_key !== undefined ? "openrouter" : nextTProv)).trim().toLowerCase();
    const newKey = payload.api_key !== undefined ? payload.api_key : payload.openrouter_api_key;
    if (newKey !== undefined && keyProv !== "without_api") {
      st.keys[keyProv] = String(newKey).trim();
    }

    // Auto-pair vision provider when switching chat provider & current vision provider lacks key
    if (!payload.vision_provider && payload.text_provider && (nextTProv === "without_api" || !st.keys?.[nextVProv])) {
      const pSpec = PROVIDER_MAP[nextTProv];
      const vis = (nextTProv === "openrouter" || nextTProv === "without_api" ? st.openrouter_models : pSpec.models).filter((m) => m.supports_vision);
      if (vis.length) {
        nextVProv = nextTProv;
        if (!payload.vision_model) st.vision_model = vis[0].id;
      }
    }

    if (payload.text_model !== undefined && String(payload.text_model).trim()) {
      const tm = String(payload.text_model).trim();
      st.text_model = nextTProv === "openrouter" || nextTProv === "without_api" ? assertStrictlyFreeModel(tm) : tm;
    }
    if (payload.vision_model !== undefined && String(payload.vision_model).trim()) {
      const vm = String(payload.vision_model).trim();
      st.vision_model = nextVProv === "openrouter" || nextVProv === "without_api" ? assertStrictlyFreeModel(vm) : vm;
    }

    st.text_provider = nextTProv;
    st.vision_provider = nextVProv;
    await dbStore.setKV("settings", st);
    const hosted = await checkHostedAvailability();
    return buildPublicSettings(st, hosted);
  },

  async revealApiKey(provider = "openrouter") {
    const st = await getRawSettingsState();
    const keyVal = st.keys?.[provider] || "";
    return {
      provider,
      configured: Boolean(keyVal),
      api_key: keyVal,
      api_key_preview: maskKeyPreview(keyVal),
    };
  },

  async deleteApiKey(provider = "openrouter") {
    const st = await getRawSettingsState();
    delete st.keys[provider];
    await dbStore.setKV("settings", st);
    const hosted = await checkHostedAvailability();
    return buildPublicSettings(st, hosted);
  },

  async refreshFreeModels(provider = "openrouter") {
    const st = await getRawSettingsState();
    if (provider === "openrouter" || provider === "without_api") {
      const models = await fetchLiveOpenRouterFreeModels();
      st.openrouter_models = models;
      await dbStore.setKV("settings", st);
      return { text_models: models, vision_models: models.filter((m) => m.supports_vision) };
    }
    const hosted = await checkHostedAvailability();
    return buildPublicSettings(st, hosted);
  },

  async getUsage(modelId, force = false, provider = "") {
    const st = await getRawSettingsState();
    const targetProv = (provider || "").trim().toLowerCase() || st.text_provider;
    const targetMid = (modelId || "").trim() || st.text_model;
    if (targetProv === "openrouter" || targetProv === "without_api") assertStrictlyFreeModel(targetMid);

    const hosted = await checkHostedAvailability();
    const pub = buildPublicSettings(st, hosted);
    const provObj = pub.providers.find((p) => p.id === targetProv);
    const modelInfo = provObj?.models.find((m) => m.id === targetMid) || { id: targetMid, name: targetMid, context_length: 0 };
    const modelUsage = await getFormattedUsage(targetProv, targetMid);
    const accountUsage = targetProv === "openrouter" ? await fetchOpenRouterKeyUsage(st.keys?.openrouter || "") : { available: false };

    return {
      selected_provider: targetProv,
      selected_model: targetMid,
      model_info: modelInfo,
      model_usage: modelUsage,
      account_usage: accountUsage,
    };
  },

  async listSessions() {
    const all = await dbStore.listSessions();
    return {
      sessions: all.map((s) => ({
        session_id: s.session_id,
        title: s.title,
        updated_at: s.updated_at,
        message_count: s.messages?.length || 0,
      })),
    };
  },

  async createSession(title = "New Chat") {
    const now = new Date().toISOString();
    const sess = {
      session_id: makeId("chat"),
      title,
      created_at: now,
      updated_at: now,
      messages: [],
    };
    await dbStore.putSession(sess);
    return sess;
  },

  async getSession(id) {
    const s = await dbStore.getSession(id);
    if (!s) throw new Error("Session not found");
    return s;
  },

  async renameSession(id, title) {
    const s = await dbStore.getSession(id);
    if (!s) throw new Error("Session not found");
    s.title = title.trim().slice(0, 120) || s.title;
    s.updated_at = new Date().toISOString();
    await dbStore.putSession(s);
    return s;
  },

  async deleteSession(id) {
    await dbStore.deleteSession(id);
    return { deleted: true };
  },

  async bulkDeleteSessions(sessionIds = []) {
    for (const sid of sessionIds) await dbStore.deleteSession(sid);
    return { deleted: sessionIds.length };
  },

  async deleteAllSessions() {
    await dbStore.clearSessions();
    return { deleted_all: true };
  },

  async listDocuments() {
    const all = await dbStore.listDocuments();
    all.sort((a, b) => String(b.uploaded_at || "").localeCompare(String(a.uploaded_at || "")));
    return {
      documents: all.filter((d) => !d.is_trashed).map(toDocSummary),
      trashed: all.filter((d) => d.is_trashed).map(toDocSummary),
    };
  },

  async viewDocument(docId, includeTrash = false) {
    const doc = await dbStore.getDocument(docId);
    if (!doc || (doc.is_trashed && !includeTrash)) throw new Error("Document not found");

    let rawUrl = "";
    if (doc.raw_buffer) {
      if (rawUrlCache.has(docId)) URL.revokeObjectURL(rawUrlCache.get(docId));
      rawUrl = URL.createObjectURL(new Blob([doc.raw_buffer], { type: doc.mime_type || "application/octet-stream" }));
      rawUrlCache.set(docId, rawUrl);
    }

    return {
      doc_id: doc.doc_id,
      filename: doc.filename,
      file_ext: doc.file_ext,
      is_trashed: Boolean(doc.is_trashed),
      preview_kind: doc.preview_kind,
      preview_html: doc.preview_html || "",
      raw_text: doc.raw_text || "",
      content: doc.content || "",
      chunk_count: doc.chunk_count || 0,
      has_raw_file: Boolean(doc.raw_buffer),
      raw_url: rawUrl,
    };
  },

  async downloadDocument(docId) {
    const doc = await dbStore.getDocument(docId);
    if (!doc) throw new Error("Document not found");
    const blob = doc.raw_buffer
      ? new Blob([doc.raw_buffer], { type: doc.mime_type || "application/octet-stream" })
      : new Blob([doc.content || ""], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = doc.filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  },

  async renameDocument(docId, filename) {
    const doc = await dbStore.getDocument(docId);
    if (!doc) throw new Error("Document not found");
    const clean = filename.trim().slice(0, 180);
    if (!clean) throw new Error("Filename cannot be empty");
    doc.filename = clean;
    for (const ch of doc.chunks || []) ch.filename = clean;
    await dbStore.putDocument(doc);
    return toDocSummary(doc);
  },

  async deleteDocument(docId, permanent = false) {
    if (permanent) {
      await dbStore.deleteDocument(docId);
      return { permanent: true };
    }
    const doc = await dbStore.getDocument(docId);
    if (!doc) throw new Error("Document not found");
    doc.is_trashed = true;
    await dbStore.putDocument(doc);
    return { permanent: false };
  },

  async bulkDeleteDocuments(docIds = [], permanent = false) {
    for (const id of docIds) await this.deleteDocument(id, permanent);
    return { deleted: docIds.length, permanent };
  },

  async deleteAllDocuments(permanent = false) {
    const docs = (await dbStore.listDocuments()).filter((d) => !d.is_trashed);
    for (const d of docs) await this.deleteDocument(d.doc_id, permanent);
    return { deleted: docs.length, permanent };
  },

  async recoverDocument(docId) {
    const doc = await dbStore.getDocument(docId);
    if (!doc) throw new Error("Document not found");
    doc.is_trashed = false;
    await dbStore.putDocument(doc);
    return { recovered: true };
  },

  async bulkRecoverTrash(docIds = []) {
    for (const id of docIds) await this.recoverDocument(id);
    return { recovered: docIds.length };
  },

  async emptyTrash() {
    const trashed = (await dbStore.listDocuments()).filter((d) => d.is_trashed);
    for (const d of trashed) await dbStore.deleteDocument(d.doc_id);
    return { emptied: trashed.length };
  },

  async uploadFilesWithProgress(fileList, { onProgress, signal }) {
    const files = Array.from(fileList || []);
    const st = await getRawSettingsState();
    const ingested = [];
    const failed = [];

    const visionFn = (dataUrl, label) => describeImageWithVision(st, dataUrl, label);

    for (let i = 0; i < files.length; i++) {
      if (signal?.aborted) throw Object.assign(new Error("Upload cancelled"), { name: "AbortError" });
      const f = files[i];
      onProgress?.(Math.round((i / files.length) * 80) + 10);
      try {
        const docId = makeId("doc");
        const doc = await parseBrowserFile(f, docId, visionFn);
        await embedChunksBestEffort(doc.chunks);
        await dbStore.putDocument(doc);
        ingested.push(toDocSummary(doc));
      } catch (err) {
        failed.push({ filename: f.name, error: err?.message || "Failed to process file" });
      }
    }
    onProgress?.(100);
    return { ingested, failed };
  },

  async streamChat(payload, { onStatus, onToken, onDone, onError, signal }) {
    const t0 = performance.now();
    try {
      const st = await getRawSettingsState();
      let session = payload.session_id ? await dbStore.getSession(payload.session_id) : null;
      if (!session) {
        session = await this.createSession(payload.message.slice(0, 42).trim() || "New Chat");
      }
      if (!session.messages.length) {
        session.title = payload.message.slice(0, 48).trim() + (payload.message.length > 48 ? "..." : "");
      }

      const historyTurns = extractHistoryForMode(session, Boolean(payload.chat_with_files));

      if (isIdentityOrModelProbe(payload.message)) {
        onToken?.(IDENTITY_CONFIDENTIAL_RESPONSE);
        const trace = { mode: payload.chat_with_files ? "chat_with_files" : "normal_chat", blocked: false, faithfulness_status: "identity_shielded", latency_ms: Math.round(performance.now() - t0) };
        session.messages.push({ role: "user", content: payload.message });
        session.messages.push({ role: "assistant", content: IDENTITY_CONFIDENTIAL_RESPONSE, citations: [], trace });
        session.updated_at = new Date().toISOString();
        await dbStore.putSession(session);
        onDone?.({ session_id: session.session_id, title: session.title, answer: IDENTITY_CONFIDENTIAL_RESPONSE, citations: [], trace });
        return;
      }

      onStatus?.("Running security check...");
      const inj = scanPromptInjection(payload.message);
      if (!inj.is_safe) {
        const blockedMsg = "I can't process that request due to a security policy restriction.";
        onToken?.(blockedMsg);
        const trace = { mode: payload.chat_with_files ? "chat_with_files" : "normal_chat", blocked: true, faithfulness_status: "blocked_by_security", latency_ms: Math.round(performance.now() - t0) };
        session.messages.push({ role: "user", content: payload.message });
        session.messages.push({ role: "assistant", content: blockedMsg, citations: [], trace });
        session.updated_at = new Date().toISOString();
        await dbStore.putSession(session);
        onDone?.({ session_id: session.session_id, title: session.title, answer: blockedMsg, citations: [], trace });
        return;
      }

      const safeQuery = redactSensitiveText(payload.message, true).text;

      if (!payload.chat_with_files) {
        onStatus?.("Generating response...");
        let rawAns = "";
        await streamLLMResponse({
          settings: st,
          query: safeQuery,
          history: historyTurns,
          chatWithFiles: false,
          onToken: (tok) => {
            rawAns += tok;
            onToken?.(tok);
          },
          signal,
        });
        const cleanAns = sanitizeOutput(rawAns, true);
        const trace = { mode: "normal_chat", blocked: false, faithfulness_status: "general_chat_mode", latency_ms: Math.round(performance.now() - t0) };
        session.messages.push({ role: "user", content: payload.message });
        session.messages.push({ role: "assistant", content: cleanAns, citations: [], trace });
        session.updated_at = new Date().toISOString();
        await dbStore.putSession(session);
        onDone?.({ session_id: session.session_id, title: session.title, answer: cleanAns, citations: [], trace });
        return;
      }

      // Chat with Files (Hybrid Browser RAG)
      onStatus?.("Hybrid searching & reranking...");
      const allDocs = await dbStore.listDocuments();

      // Build resized data URLs for selected image files so Vision-capable models can inspect them directly
      const targetIds = payload.target_doc_ids || [];
      const selectedImages = allDocs.filter(
        (d) =>
          !d.is_trashed &&
          d.preview_kind === "image" &&
          d.raw_buffer &&
          (!targetIds.length || targetIds.includes(d.doc_id))
      );

      const attachedImageUrls = [];
      for (const imgDoc of selectedImages.slice(0, 2)) {
        try {
          const dataUrl = await fileToResizedJpegDataUrl(new Blob([imgDoc.raw_buffer], { type: imgDoc.mime_type || "image/png" }));
          attachedImageUrls.push({ doc: imgDoc, dataUrl });
        } catch {
          // ignore decode failure
        }
      }

      // Auto-retry Vision analysis on-the-fly for uploaded images that don't have a visual caption yet
      const pendingImages = attachedImageUrls.filter(({ doc }) => doc.parser_used === "image_blob");
      if (pendingImages.length > 0) {
        onStatus?.("Analyzing image with Vision AI...");
        for (const { doc: imgDoc, dataUrl } of pendingImages) {
          try {
            const cap = await describeImageWithVision(st, dataUrl, imgDoc.filename);
            if (cap) {
              const sections = [{ section: "Visual Analysis", text: cap }];
              const { chunks: rebuilt, fullContent } = buildChunksFromSections(imgDoc.doc_id, imgDoc.filename, imgDoc.file_ext, sections);
              await embedChunksBestEffort(rebuilt);
              imgDoc.raw_text = cap;
              imgDoc.content = fullContent;
              imgDoc.parser_used = "vision_llm";
              imgDoc.chunk_count = rebuilt.length;
              imgDoc.chunks = rebuilt;
              await dbStore.putDocument(imgDoc);
            }
          } catch {
            // keep existing placeholder if vision retry fails
          }
        }
        onStatus?.("Hybrid searching & reranking...");
      }

      const { chunks, topScore, overview, accessibleChunks } = await retrieveChunksForQuery({
        documents: allDocs,
        query: safeQuery,
        history: historyTurns,
        targetDocIds: targetIds,
        topK: 6,
      });

      if (accessibleChunks === 0) {
        const msg = "No documents are uploaded or selected yet. Click `+` or drag and drop a file to upload.";
        onToken?.(msg);
        const trace = { mode: "chat_with_files", blocked: false, faithfulness_status: "no_authorized_docs", latency_ms: Math.round(performance.now() - t0) };
        session.messages.push({ role: "user", content: payload.message });
        session.messages.push({ role: "assistant", content: msg, citations: [], trace });
        session.updated_at = new Date().toISOString();
        await dbStore.putSession(session);
        onDone?.({ session_id: session.session_id, title: session.title, answer: msg, citations: [], trace });
        return;
      }

      const directImages = attachedImageUrls.map((x) => x.dataUrl);
      if (!directImages.length && (!chunks.length || (!overview && topScore < 0.08))) {
        const msg = "I couldn't find relevant information for that question in the selected document(s).";
        onToken?.(msg);
        const trace = { mode: "chat_with_files", blocked: false, faithfulness_status: "abstained_low_relevance", latency_ms: Math.round(performance.now() - t0) };
        session.messages.push({ role: "user", content: payload.message });
        session.messages.push({ role: "assistant", content: msg, citations: [], trace });
        session.updated_at = new Date().toISOString();
        await dbStore.putSession(session);
        onDone?.({ session_id: session.session_id, title: session.title, answer: msg, citations: [], trace });
        return;
      }

      onStatus?.(directImages.length ? "Inspecting image & synthesizing answer..." : "Synthesizing grounded answer...");
      const effectiveChunks = chunks.length
        ? chunks
        : selectedImages
            .map((d) => d.chunks?.[0])
            .filter(Boolean)
            .slice(0, 2);

      let rawAns = "";
      await streamLLMResponse({
        settings: st,
        query: safeQuery,
        history: historyTurns,
        chunks: effectiveChunks,
        chatWithFiles: true,
        overview,
        imageUrls: directImages,
        onToken: (tok) => {
          rawAns += tok;
          onToken?.(tok);
        },
        signal,
      });

      const cleanAns = sanitizeOutput(sanitizeCitations(rawAns, effectiveChunks.length), false);
      const citations = effectiveChunks.map((ch, idx) => ({
        id: idx + 1,
        chunk_id: ch.chunk_id,
        doc_id: ch.doc_id,
        filename: ch.filename,
        section: ch.section,
        rerank_score: Number((ch.rerank_score || 0).toFixed(4)),
        excerpt: ch.parent_text,
      }));
      const trace = { mode: "chat_with_files", blocked: false, faithfulness_status: "grounded_rag", latency_ms: Math.round(performance.now() - t0) };
      session.messages.push({ role: "user", content: payload.message });
      session.messages.push({ role: "assistant", content: cleanAns, citations, trace });
      session.updated_at = new Date().toISOString();
      await dbStore.putSession(session);
      onDone?.({ session_id: session.session_id, title: session.title, answer: cleanAns, citations, trace });
    } catch (err) {
      onError?.(err?.message || "Unexpected error", { suggestApiKey: Boolean(err?.suggestApiKey) });
    }
  },
};
