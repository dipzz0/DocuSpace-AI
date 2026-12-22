"""FastAPI Backend for DocuSpace AI Local — Strictly-Free OpenRouter + Local Hybrid RAG + React SaaS UI."""

from __future__ import annotations

import asyncio
from concurrent.futures import ThreadPoolExecutor
import gc
import json
import logging
import mimetypes
import os
import re
import threading
import time
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, AsyncIterator

from dotenv import set_key
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from backend.config import ENV_FILE, PROVIDER_MAP, PROVIDER_SPECS, Settings, get_settings
from backend.evals import run_evaluation_suite
from backend.graph import build_rag_graph, retrieve_chunks_for_query
from backend.ingestion import IngestionPipeline, validate_upload_file
from backend.llm import LLMEngine
from backend.retrieval import HybridRetrievalEngine
from backend.security import (
    AuditLogger,
    IDENTITY_CONFIDENTIAL_RESPONSE,
    OutputSecurityFilter,
    PIIRedactor,
    PromptInjectionGuard,
    assert_strictly_free_model,
    is_identity_or_model_probe,
    normalize_allowed_roles,
    resolve_user_roles,
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
for noisy in ("httpx", "httpcore", "huggingface_hub", "presidio-analyzer", "urllib3"):
    logging.getLogger(noisy).setLevel(logging.WARNING)
logger = logging.getLogger(__name__)

FRONTEND_DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"


class ChatRequest(BaseModel):
    session_id: str | None = None
    message: str = Field(..., min_length=1, max_length=8000)
    chat_with_files: bool = True
    target_doc_ids: list[str] = Field(default_factory=list)
    user_role: str = "admin"
    tenant_id: str = "default"
    user_id: str = "workspace_user"


class UrlIngestRequest(BaseModel):
    url: str = Field(..., min_length=8, max_length=2048)
    allowed_roles: list[str] = Field(default_factory=lambda: ["public"])
    tenant_id: str = "default"


class SessionCreateRequest(BaseModel):
    title: str = "New Chat"


class SessionRenameRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=120)


class BulkSessionDeleteRequest(BaseModel):
    session_ids: list[str]


class BulkDocDeleteRequest(BaseModel):
    doc_ids: list[str]
    permanent: bool = False


class BulkDocRecoverRequest(BaseModel):
    doc_ids: list[str]


class DocumentRenameRequest(BaseModel):
    filename: str = Field(..., min_length=1, max_length=200)


class SettingsUpdateRequest(BaseModel):
    openrouter_api_key: str | None = None
    provider: str | None = None
    api_key: str | None = None
    text_provider: str | None = None
    vision_provider: str | None = None
    text_model: str | None = None
    vision_model: str | None = None


class SessionStore:
    """Persistent JSON session history stored inside ./workspace/chats."""

    def __init__(self, chats_dir: Path) -> None:
        self._chats_dir = chats_dir
        self._chats_dir.mkdir(parents=True, exist_ok=True)
        self._summary_cache: dict[str, dict[str, Any]] = {}
        self._load_index()

    def _load_index(self) -> None:
        self._summary_cache.clear()
        for f in self._chats_dir.glob("*.json"):
            try:
                data = json.loads(f.read_text(encoding="utf-8"))
                sid = data["session_id"]
                self._summary_cache[sid] = {
                    "session_id": sid,
                    "title": data.get("title", "New Chat"),
                    "updated_at": data.get("updated_at", ""),
                    "message_count": len(data.get("messages", [])),
                }
            except Exception:
                continue

    def _update_cache(self, data: dict[str, Any]) -> None:
        sid = data["session_id"]
        self._summary_cache[sid] = {
            "session_id": sid,
            "title": data.get("title", "New Chat"),
            "updated_at": data.get("updated_at", ""),
            "message_count": len(data.get("messages", [])),
        }

    def _path(self, session_id: str) -> Path:
        safe_id = "".join(c for c in session_id if c.isalnum() or c in "-_")
        return self._chats_dir / f"{safe_id}.json"

    def create(self, title: str = "New Chat") -> dict[str, Any]:
        sid = f"chat_{uuid.uuid4().hex[:10]}"
        now = datetime.now(timezone.utc).isoformat()
        data = {
            "session_id": sid,
            "title": title,
            "created_at": now,
            "updated_at": now,
            "messages": [],
        }
        self._path(sid).write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
        self._update_cache(data)
        return data

    def get(self, session_id: str) -> dict[str, Any]:
        p = self._path(session_id)
        if not p.exists():
            return self.create("New Chat")
        return json.loads(p.read_text(encoding="utf-8"))

    def rename(self, session_id: str, new_title: str) -> dict[str, Any]:
        p = self._path(session_id)
        if not p.exists():
            raise FileNotFoundError("Session not found")
        data = json.loads(p.read_text(encoding="utf-8"))
        data["title"] = new_title.strip()[:120]
        self.save(data)
        return data

    def save(self, session_data: dict[str, Any]) -> None:
        session_data["updated_at"] = datetime.now(timezone.utc).isoformat()
        p = self._path(session_data["session_id"])
        p.write_text(json.dumps(session_data, ensure_ascii=False), encoding="utf-8")
        self._update_cache(session_data)

    def list_all(self) -> list[dict[str, Any]]:
        return sorted(
            self._summary_cache.values(),
            key=lambda s: s.get("updated_at", ""),
            reverse=True,
        )

    def delete(self, session_id: str) -> bool:
        self._summary_cache.pop(session_id, None)
        p = self._path(session_id)
        if p.exists():
            p.unlink()
            return True
        return False

    def delete_all(self) -> int:
        count = len(self._summary_cache)
        for sid in list(self._summary_cache.keys()):
            self.delete(sid)
        for f in self._chats_dir.glob("*.json"):
            try:
                f.unlink()
            except Exception:
                pass
        self._summary_cache.clear()
        return count


def _sse(event: str, payload: dict[str, Any]) -> str:
    return f"event: {event}\ndata: {json.dumps(payload, ensure_ascii=False)}\n\n"


def _mask_key_preview(api_key: str) -> str:
    k = (api_key or "").strip()
    if not k:
        return ""
    if len(k) <= 10:
        return "*" * len(k)
    return f"{k[:8]}...{k[-4:]}"


def create_app(custom_settings: Settings | None = None) -> FastAPI:
    settings = custom_settings or get_settings()
    settings.ensure_dirs()

    runtime: dict[str, Any] = {}

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        logger.info("Initializing DocuSpace AI Local (workspace=%s)...", settings.base_dir)
        with ThreadPoolExecutor(max_workers=2) as pool:
            f_pii = pool.submit(PIIRedactor, not settings.mock_mode)
            f_guard = pool.submit(PromptInjectionGuard, settings)
            llm = LLMEngine(settings)
            pii_redactor = f_pii.result()
            injection_guard = f_guard.result()

        output_filter = OutputSecurityFilter(pii_redactor)
        audit_logger = AuditLogger(settings.logs_dir)
        ingestion = IngestionPipeline(
            settings=settings,
            pii_redactor=pii_redactor,
            injection_guard=injection_guard,
            vision_fn=llm.describe_image,
        )
        gc.collect()
        retrieval = HybridRetrievalEngine(settings)
        gc.collect()
        rag_graph = build_rag_graph(
            settings=settings,
            pii_redactor=pii_redactor,
            injection_guard=injection_guard,
            output_filter=output_filter,
            audit_logger=audit_logger,
            retrieval_engine=retrieval,
            llm_engine=llm,
        )
        sessions = SessionStore(settings.chats_dir)

        runtime.update(
            {
                "settings": settings,
                "pii_redactor": pii_redactor,
                "injection_guard": injection_guard,
                "output_filter": output_filter,
                "audit_logger": audit_logger,
                "ingestion": ingestion,
                "retrieval": retrieval,
                "llm": llm,
                "graph": rag_graph,
                "sessions": sessions,
            }
        )
        logger.info("DocuSpace AI Local is ready!")
        yield
        retrieval.close()

    app = FastAPI(title="DocuSpace AI Local", version="2.0.0", lifespan=lifespan)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    def _prepare_session(req: ChatRequest) -> tuple[dict[str, Any], list[dict[str, str]]]:
        sessions: SessionStore = runtime["sessions"]
        session_data = (
            sessions.get(req.session_id)
            if req.session_id and sessions._path(req.session_id).exists()
            else sessions.create(req.message[:42].strip() or "New Chat")
        )
        if not session_data["messages"]:
            session_data["title"] = req.message[:48].strip() + ("..." if len(req.message) > 48 else "")

        target_mode = "chat_with_files" if req.chat_with_files else "normal_chat"
        raw_msgs = session_data.get("messages", [])
        history_turns: list[dict[str, str]] = []
        i = 0
        while i < len(raw_msgs):
            m = raw_msgs[i]
            if (
                m.get("role") == "user"
                and i + 1 < len(raw_msgs)
                and raw_msgs[i + 1].get("role") == "assistant"
            ):
                a = raw_msgs[i + 1]
                turn_status = (a.get("trace") or {}).get("faithfulness_status") or ""
                if turn_status in {"identity_shielded", "blocked_by_security"}:
                    i += 2
                    continue
                turn_mode = (a.get("trace") or {}).get("mode") or (
                    "chat_with_files" if a.get("citations") else "normal_chat"
                )
                if turn_mode == target_mode:
                    history_turns.append({"role": "user", "content": m.get("content", "")})
                    history_turns.append({"role": "assistant", "content": a.get("content", "")})
                i += 2
            else:
                i += 1
        return session_data, history_turns

    def _format_rag_result(req: ChatRequest, session_data: dict[str, Any], result: dict[str, Any], t0: float) -> dict[str, Any]:
        latency_ms = int((time.perf_counter() - t0) * 1000)
        citations = [
            {
                "id": idx,
                "chunk_id": ch.chunk_id,
                "doc_id": ch.doc_id,
                "filename": ch.filename,
                "section": ch.section,
                "rerank_score": round(ch.rerank_score, 4),
                "excerpt": ch.parent_text,
            }
            for idx, ch in enumerate(result.get("retrieved_chunks", []), start=1)
        ]
        trace = {
            "mode": "chat_with_files" if req.chat_with_files else "normal_chat",
            "blocked": bool(result.get("blocked", False)),
            "faithfulness_status": result.get("faithfulness_status", ""),
            "latency_ms": latency_ms,
        }
        answer = result.get("final_answer", "")
        session_data["messages"].append({"role": "user", "content": req.message})
        session_data["messages"].append(
            {
                "role": "assistant",
                "content": answer,
                "citations": citations,
                "trace": trace,
            }
        )
        runtime["sessions"].save(session_data)
        return {
            "session_id": session_data["session_id"],
            "title": session_data["title"],
            "answer": answer,
            "citations": citations,
            "trace": trace,
        }

    @app.get("/api/health")
    def health():
        llm: LLMEngine = runtime["llm"]
        return {
            "status": "ok",
            "mock_mode": settings.mock_mode,
            "openrouter_configured": llm.is_configured,
            "text_provider": llm.text_provider,
            "vision_provider": llm.vision_provider,
            "text_model": llm.text_model,
            "vision_model": llm.vision_model,
            "indexed_documents": len(runtime["retrieval"].list_documents("admin", "default")),
        }

    @app.get("/api/settings")
    def get_app_settings():
        llm: LLMEngine = runtime["llm"]
        cat = llm.catalog.snapshot()
        providers_payload: list[dict[str, Any]] = []
        for spec in PROVIDER_SPECS:
            pid = str(spec["id"])
            providers_payload.append(
                {
                    "id": pid,
                    "name": spec["name"],
                    "tier": spec["tier"],
                    "docs_url": spec["docs_url"],
                    "badge": spec.get("badge"),
                    "configured": llm.is_provider_configured(pid),
                    "api_key_preview": _mask_key_preview(llm.get_provider_key(pid)),
                    "models": llm.get_provider_models(pid, vision_only=False),
                    "vision_models": llm.get_provider_models(pid, vision_only=True),
                }
            )
        return {
            "openrouter_configured": llm.is_configured,
            "api_key_preview": _mask_key_preview(llm.get_provider_key(llm.text_provider)),
            "text_provider": llm.text_provider,
            "vision_provider": llm.vision_provider,
            "text_model": llm.text_model,
            "vision_model": llm.vision_model,
            "strict_free_only": llm.text_provider == "openrouter",
            "embed_model": settings.embedding_model_id,
            "rerank_model": settings.reranker_model_id,
            "workspace_dir": str(settings.base_dir),
            "models_dir": str(settings.models_dir),
            "text_models": llm.get_provider_models(llm.text_provider, vision_only=False),
            "vision_models": llm.get_provider_models(llm.vision_provider, vision_only=True),
            "openrouter_text_models": cat["text_models"],
            "openrouter_vision_models": cat["vision_models"],
            "providers": providers_payload,
        }

    @app.post("/api/settings")
    def update_app_settings(req: SettingsUpdateRequest):
        llm: LLMEngine = runtime["llm"]
        eff_t_prov = (req.text_provider or llm.text_provider).strip().lower()
        eff_v_prov = (req.vision_provider or llm.vision_provider).strip().lower()
        if req.vision_provider is None and not llm.is_provider_configured(eff_v_prov) and req.text_provider:
            vis_candidates = llm.get_provider_models(eff_t_prov, vision_only=True)
            if vis_candidates:
                eff_v_prov = eff_t_prov
                if req.vision_model is None:
                    req = SettingsUpdateRequest(**{**req.model_dump(), "vision_model": vis_candidates[0]["id"]})
        key_prov = (req.provider or ("openrouter" if req.openrouter_api_key is not None else eff_t_prov)).strip().lower()
        new_key = req.api_key if req.api_key is not None else req.openrouter_api_key

        try:
            if eff_t_prov not in PROVIDER_MAP:
                raise ValueError(f"Unsupported provider '{eff_t_prov}'.")
            if eff_v_prov not in PROVIDER_MAP:
                raise ValueError(f"Unsupported vision provider '{eff_v_prov}'.")
            if key_prov not in PROVIDER_MAP:
                raise ValueError(f"Unsupported provider '{key_prov}'.")
            if req.text_model is not None and req.text_model.strip():
                llm.validate_model_for_provider(eff_t_prov, req.text_model)
            if req.vision_model is not None and req.vision_model.strip():
                llm.validate_model_for_provider(eff_v_prov, req.vision_model)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

        llm.configure(
            api_key=new_key,
            provider=key_prov,
            text_provider=eff_t_prov,
            vision_provider=eff_v_prov,
            text_model=req.text_model,
            vision_model=req.vision_model,
        )

        # Persist settings inside ./DocuSpace_AI_Local/.env (only when running outside ephemeral mock tests)
        if not settings.mock_mode:
            if not ENV_FILE.exists():
                ENV_FILE.write_text("", encoding="utf-8")
            if new_key is not None:
                env_name = str(PROVIDER_MAP[key_prov]["env_key"])
                set_key(str(ENV_FILE), env_name, new_key.strip())
                os.environ[env_name] = new_key.strip()
            set_key(str(ENV_FILE), "TEXT_PROVIDER", llm.text_provider)
            os.environ["TEXT_PROVIDER"] = llm.text_provider
            set_key(str(ENV_FILE), "VISION_PROVIDER", llm.vision_provider)
            os.environ["VISION_PROVIDER"] = llm.vision_provider
            if req.text_model:
                set_key(str(ENV_FILE), "OPENROUTER_TEXT_MODEL", llm.text_model)
                os.environ["OPENROUTER_TEXT_MODEL"] = llm.text_model
            if req.vision_model:
                set_key(str(ENV_FILE), "OPENROUTER_VISION_MODEL", llm.vision_model)
                os.environ["OPENROUTER_VISION_MODEL"] = llm.vision_model

        return get_app_settings()

    @app.get("/api/settings/api-key")
    def reveal_api_key(provider: str = "openrouter"):
        llm: LLMEngine = runtime["llm"]
        pid = provider.strip().lower()
        if pid not in PROVIDER_MAP:
            raise HTTPException(status_code=400, detail=f"Unsupported provider '{pid}'")
        key_val = llm.get_provider_key(pid)
        return {
            "provider": pid,
            "configured": bool(key_val),
            "api_key": key_val,
            "api_key_preview": _mask_key_preview(key_val),
        }

    @app.delete("/api/settings/api-key")
    @app.post("/api/settings/api-key/delete")
    def delete_saved_api_key(provider: str = "openrouter"):
        llm: LLMEngine = runtime["llm"]
        pid = provider.strip().lower()
        if pid not in PROVIDER_MAP:
            raise HTTPException(status_code=400, detail=f"Unsupported provider '{pid}'")
        llm.configure(api_key="", provider=pid)
        if not settings.mock_mode:
            env_name = str(PROVIDER_MAP[pid]["env_key"])
            if ENV_FILE.exists():
                set_key(str(ENV_FILE), env_name, "")
            os.environ.pop(env_name, None)
        return get_app_settings()

    @app.post("/api/settings/refresh-models")
    def refresh_openrouter_models(provider: str | None = None):
        llm: LLMEngine = runtime["llm"]
        pid = (provider or "openrouter").strip().lower()
        if pid == "openrouter":
            return llm.catalog.refresh(force=True)
        models = llm.refresh_provider_catalog(pid)
        return {"provider": pid, "models": models, **llm.catalog.snapshot()}

    @app.get("/api/usage")
    def get_model_usage(model_id: str | None = None, provider: str | None = None, force: bool = False):
        llm: LLMEngine = runtime["llm"]
        target_prov = (provider or "").strip().lower() or llm.text_provider
        target_mid = (model_id or "").strip() or llm.text_model
        try:
            target_mid = llm.validate_model_for_provider(target_prov, target_mid)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

        all_meta = llm.get_provider_models(target_prov, vision_only=False)
        model_info = next((m for m in all_meta if m.get("id") == target_mid), None)
        ukey = llm.usage_key(target_prov, target_mid)
        return {
            "selected_provider": target_prov,
            "selected_model": target_mid,
            "model_info": model_info or {"id": target_mid, "name": target_mid, "context_length": 0},
            "model_usage": llm.usage_tracker.get_model_usage(ukey),
            "all_models_usage": llm.usage_tracker.get_all_usage(),
            "account_usage": llm.get_openrouter_key_usage(force=force) if target_prov == "openrouter" else {"available": False},
        }

    @app.get("/api/sessions")
    def list_sessions():
        return {"sessions": runtime["sessions"].list_all()}

    @app.post("/api/sessions")
    def create_session(req: SessionCreateRequest):
        return runtime["sessions"].create(req.title)

    @app.get("/api/sessions/{session_id}")
    def get_session(session_id: str):
        p = runtime["sessions"]._path(session_id)
        if not p.exists():
            raise HTTPException(status_code=404, detail="Session not found")
        return runtime["sessions"].get(session_id)

    @app.patch("/api/sessions/{session_id}")
    @app.post("/api/sessions/{session_id}/rename")
    def rename_session(session_id: str, req: SessionRenameRequest):
        try:
            return runtime["sessions"].rename(session_id, req.title)
        except FileNotFoundError:
            raise HTTPException(status_code=404, detail="Session not found")

    @app.delete("/api/sessions/{session_id}")
    @app.post("/api/sessions/{session_id}/delete")
    def delete_session(session_id: str):
        deleted = runtime["sessions"].delete(session_id)
        if not deleted:
            raise HTTPException(status_code=404, detail="Session not found")
        return {"deleted": True}

    @app.post("/api/sessions/bulk-delete")
    def bulk_delete_sessions(req: BulkSessionDeleteRequest):
        count = 0
        for sid in req.session_ids:
            if runtime["sessions"].delete(sid):
                count += 1
        return {"deleted_count": count}

    @app.delete("/api/sessions")
    @app.post("/api/sessions/delete-all")
    def delete_all_sessions():
        count = runtime["sessions"].delete_all()
        return {"deleted_count": count}

    @app.post("/api/chat")
    def chat(req: ChatRequest):
        session_data, history_turns = _prepare_session(req)
        t0 = time.perf_counter()
        result = runtime["graph"].invoke(
            {
                "session_id": session_data["session_id"],
                "user_id": req.user_id,
                "user_role": req.user_role,
                "tenant_id": req.tenant_id,
                "chat_with_files": req.chat_with_files,
                "target_doc_ids": req.target_doc_ids,
                "raw_query": req.message,
                "history": history_turns,
                "trace_steps": [],
                "security_flags": [],
                "start_time": t0,
            }
        )
        return _format_rag_result(req, session_data, result, t0)

    @app.post("/api/chat/stream")
    def chat_stream(req: ChatRequest):
        session_data, history_turns = _prepare_session(req)
        t0 = time.perf_counter()
        target_docs = req.target_doc_ids or None

        async def _async_stream_tokens(sync_iter: Any) -> AsyncIterator[str]:
            loop = asyncio.get_running_loop()
            q: asyncio.Queue[object] = asyncio.Queue()
            sentinel = object()
            err_holder: list[BaseException] = []

            def _producer() -> None:
                try:
                    for item in sync_iter:
                        loop.call_soon_threadsafe(q.put_nowait, item)
                except BaseException as exc:
                    err_holder.append(exc)
                finally:
                    loop.call_soon_threadsafe(q.put_nowait, sentinel)

            threading.Thread(target=_producer, daemon=True).start()

            buf: list[str] = []
            last_flush = time.monotonic()
            while True:
                try:
                    item = await asyncio.wait_for(q.get(), timeout=0.05)
                except asyncio.TimeoutError:
                    if buf:
                        yield "".join(buf)
                        buf.clear()
                        last_flush = time.monotonic()
                    continue

                if item is sentinel:
                    if buf:
                        yield "".join(buf)
                    break

                buf.append(str(item))
                if len(buf) >= 2 or (time.monotonic() - last_flush) >= 0.04:
                    yield "".join(buf)
                    buf.clear()
                    last_flush = time.monotonic()

            if err_holder:
                raise err_holder[0]

        async def event_generator() -> AsyncIterator[str]:
            try:
                yield ": stream-open\n\n"
                flags: list[str] = []
                if is_identity_or_model_probe(req.message):
                    flags.append("identity_probe_shielded")
                    runtime["audit_logger"].log_event(
                        {
                            "session_id": session_data["session_id"],
                            "user_id": req.user_id,
                            "user_role": req.user_role,
                            "mode": "chat_with_files" if req.chat_with_files else "normal_chat",
                            "query": req.message,
                            "blocked": False,
                            "security_flags": flags,
                            "latency_ms": int((time.perf_counter() - t0) * 1000),
                        }
                    )
                    yield _sse("token", {"text": IDENTITY_CONFIDENTIAL_RESPONSE})
                    yield _sse(
                        "done",
                        _format_rag_result(
                            req,
                            session_data,
                            {
                                "final_answer": IDENTITY_CONFIDENTIAL_RESPONSE,
                                "blocked": False,
                                "faithfulness_status": "identity_shielded",
                                "retrieved_chunks": [],
                            },
                            t0,
                        ),
                    )
                    return

                yield _sse("status", {"text": "Running security check..."})
                inj = await asyncio.to_thread(runtime["injection_guard"].scan, req.message)
                if not inj.is_safe:
                    blocked_msg = "I can't process that request due to a security policy restriction."
                    flags.append(f"prompt_injection_blocked:{inj.reason}")
                    runtime["audit_logger"].log_event(
                        {
                            "session_id": session_data["session_id"],
                            "user_id": req.user_id,
                            "user_role": req.user_role,
                            "mode": "chat_with_files" if req.chat_with_files else "normal_chat",
                            "query": req.message,
                            "blocked": True,
                            "security_flags": flags,
                            "latency_ms": int((time.perf_counter() - t0) * 1000),
                        }
                    )
                    yield _sse("token", {"text": blocked_msg})
                    yield _sse(
                        "done",
                        _format_rag_result(
                            req,
                            session_data,
                            {
                                "final_answer": blocked_msg,
                                "blocked": True,
                                "faithfulness_status": "blocked_by_security",
                                "retrieved_chunks": [],
                            },
                            t0,
                        ),
                    )
                    return

                pii = runtime["pii_redactor"].redact_secrets_only(req.message)
                if pii.redacted_count > 0:
                    flags.append(f"query_pii_masked:{','.join(pii.entity_types)}")
                safe_query = pii.text

                if not req.chat_with_files:
                    yield _sse("status", {"text": "Generating response..."})
                    parts: list[str] = []
                    stream_it = runtime["llm"].stream_normal_chat(safe_query, history=history_turns)
                    async for piece in _async_stream_tokens(stream_it):
                        parts.append(piece)
                        yield _sse("token", {"text": piece})

                    sanitized, out_flags = runtime["output_filter"].sanitize("".join(parts), mask_model_identity=True)
                    flags.extend(out_flags)
                    runtime["audit_logger"].log_event(
                        {
                            "session_id": session_data["session_id"],
                            "user_id": req.user_id,
                            "user_role": req.user_role,
                            "mode": "normal_chat",
                            "query": safe_query,
                            "blocked": False,
                            "security_flags": flags,
                            "latency_ms": int((time.perf_counter() - t0) * 1000),
                        }
                    )
                    yield _sse(
                        "done",
                        _format_rag_result(
                            req,
                            session_data,
                            {
                                "final_answer": sanitized,
                                "blocked": False,
                                "faithfulness_status": "general_chat_mode",
                                "retrieved_chunks": [],
                            },
                            t0,
                        ),
                    )
                    return

                retrieval: HybridRetrievalEngine = runtime["retrieval"]
                accessible = retrieval.count_accessible_chunks(
                    req.user_role, req.tenant_id, target_doc_ids=target_docs
                )
                if accessible == 0:
                    msg = "No documents are uploaded or selected yet. Click `+` or drag and drop a file to upload."
                    yield _sse("token", {"text": msg})
                    yield _sse(
                        "done",
                        _format_rag_result(
                            req,
                            session_data,
                            {
                                "final_answer": msg,
                                "blocked": False,
                                "faithfulness_status": "no_authorized_docs",
                                "retrieved_chunks": [],
                            },
                            t0,
                        ),
                    )
                    return

                yield _sse("status", {"text": "Hybrid searching & reranking..."})
                chunks, top_score, overview = await asyncio.to_thread(
                    retrieve_chunks_for_query,
                    settings=settings,
                    retrieval_engine=retrieval,
                    llm_engine=runtime["llm"],
                    query=safe_query,
                    history=history_turns,
                    user_role=req.user_role,
                    tenant_id=req.tenant_id,
                    target_doc_ids=target_docs,
                )

                if not chunks or (not overview and top_score < settings.rerank_min_score):
                    msg = "I couldn't find relevant information for that question in the selected document(s)."
                    yield _sse("token", {"text": msg})
                    yield _sse(
                        "done",
                        _format_rag_result(
                            req,
                            session_data,
                            {
                                "final_answer": msg,
                                "blocked": False,
                                "faithfulness_status": "abstained_low_relevance",
                                "retrieved_chunks": [],
                            },
                            t0,
                        ),
                    )
                    return

                yield _sse("status", {"text": "Synthesizing grounded answer..."})
                parts = []
                stream_it = runtime["llm"].stream_rag_answer(
                    safe_query, chunks, history=history_turns, overview=overview
                )
                async for piece in _async_stream_tokens(stream_it):
                    parts.append(piece)
                    yield _sse("token", {"text": piece})

                cleaned = runtime["llm"].sanitize_citations("".join(parts), len(chunks))
                sanitized, out_flags = runtime["output_filter"].sanitize(cleaned)
                flags.extend(out_flags)

                runtime["audit_logger"].log_event(
                    {
                        "session_id": session_data["session_id"],
                        "user_id": req.user_id,
                        "user_role": req.user_role,
                        "effective_roles": resolve_user_roles(req.user_role),
                        "tenant_id": req.tenant_id,
                        "mode": "chat_with_files",
                        "target_doc_ids": target_docs or [],
                        "query": safe_query,
                        "blocked": False,
                        "security_flags": flags,
                        "retrieved_doc_ids": sorted({c.doc_id for c in chunks}),
                        "top_rerank_score": round(top_score, 4),
                        "latency_ms": int((time.perf_counter() - t0) * 1000),
                    }
                )
                yield _sse(
                    "done",
                    _format_rag_result(
                        req,
                        session_data,
                        {
                            "final_answer": sanitized,
                            "blocked": False,
                            "faithfulness_status": "verified",
                            "retrieved_chunks": chunks,
                        },
                        t0,
                    ),
                )
            except BaseException as exc:
                logger.exception("Streaming error")
                yield _sse("error", {"detail": str(exc)})

        return StreamingResponse(
            event_generator(),
            media_type="text/event-stream",
            headers={
                "Cache-Control": "no-cache, no-transform",
                "X-Accel-Buffering": "no",
                "Connection": "keep-alive",
            },
        )

    @app.post("/api/upload")
    async def upload_files(
        files: list[UploadFile] = File(...),
        allowed_roles: str = Form("public"),
        tenant_id: str = Form("default"),
    ):
        ingestion: IngestionPipeline = runtime["ingestion"]
        retrieval: HybridRetrievalEngine = runtime["retrieval"]
        audit_logger: AuditLogger = runtime["audit_logger"]
        roles = normalize_allowed_roles(allowed_roles)

        ingested_results: list[dict[str, Any]] = []
        parsed_batch: list[tuple[Any, str]] = []
        errors: list[dict[str, str]] = []

        for upload in files:
            content = await upload.read()
            try:
                safe_name, _ = validate_upload_file(upload.filename or "file.txt", len(content), settings)
                saved_path = settings.docs_dir / f"{uuid.uuid4().hex[:8]}_{safe_name}"
                saved_path.write_bytes(content)

                doc = await asyncio.to_thread(
                    ingestion.process_file,
                    file_path=saved_path,
                    filename=safe_name,
                    allowed_roles=roles,
                    tenant_id=tenant_id,
                )
                parsed_batch.append((doc, str(saved_path)))
            except Exception as exc:
                errors.append({"filename": upload.filename or "unknown", "error": str(exc)})

        if parsed_batch:
            await asyncio.to_thread(retrieval.index_documents_batch, parsed_batch)
            for doc, _ in parsed_batch:
                audit_logger.log_event(
                    {
                        "event": "document_ingested",
                        "doc_id": doc.doc_id,
                        "filename": doc.filename,
                        "allowed_roles": doc.allowed_roles,
                        "tenant_id": tenant_id,
                        "chunk_count": doc.chunk_count,
                        "pii_redacted_count": doc.pii_redacted_count,
                        "injection_flagged_chunks": doc.injection_flagged_chunks,
                        "parser_used": doc.parser_used,
                    }
                )
                ingested_results.append(
                    {
                        "doc_id": doc.doc_id,
                        "filename": doc.filename,
                        "file_ext": doc.file_ext,
                    }
                )

        if not ingested_results and errors:
            raise HTTPException(status_code=400, detail=errors)

        return {"ingested": ingested_results, "errors": errors}

    @app.post("/api/ingest-url")
    def ingest_url(req: UrlIngestRequest):
        ingestion: IngestionPipeline = runtime["ingestion"]
        retrieval: HybridRetrievalEngine = runtime["retrieval"]
        try:
            doc = ingestion.process_url(
                url=req.url,
                allowed_roles=req.allowed_roles,
                tenant_id=req.tenant_id,
            )
            retrieval.index_document(doc)
            return {
                "doc_id": doc.doc_id,
                "filename": doc.filename,
                "file_ext": doc.file_ext,
            }
        except Exception as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    @app.get("/api/documents")
    def list_documents(user_role: str = "admin", tenant_id: str = "default"):
        retrieval: HybridRetrievalEngine = runtime["retrieval"]
        return {
            "documents": retrieval.list_documents(user_role=user_role, tenant_id=tenant_id),
            "trashed": retrieval.list_trashed_documents(user_role=user_role, tenant_id=tenant_id),
        }

    @app.get("/api/documents/{doc_id}/view")
    def view_document(
        doc_id: str,
        user_role: str = "admin",
        tenant_id: str = "default",
        include_trash: bool = False,
    ):
        data = runtime["retrieval"].get_document_view(
            doc_id, user_role=user_role, tenant_id=tenant_id, include_trash=include_trash
        )
        if not data:
            raise HTTPException(status_code=404, detail="Document not found")
        return data

    @app.get("/api/documents/{doc_id}/raw")
    def raw_document(doc_id: str, include_trash: bool = True):
        retrieval: HybridRetrievalEngine = runtime["retrieval"]
        file_path, filename = retrieval.get_document_file(
            doc_id, docs_dir=settings.docs_dir, include_trash=include_trash
        )
        if not file_path or not file_path.exists():
            raise HTTPException(status_code=404, detail="Original file not found")
        mime_type, _ = mimetypes.guess_type(filename or file_path.name)
        safe_inline_name = (filename or file_path.name).replace('"', "'")
        return FileResponse(
            path=file_path,
            media_type=mime_type or "application/octet-stream",
            headers={"Content-Disposition": f'inline; filename="{safe_inline_name}"'},
        )

    @app.get("/api/documents/{doc_id}/download")
    def download_document(doc_id: str, include_trash: bool = True):
        retrieval: HybridRetrievalEngine = runtime["retrieval"]
        file_path, filename = retrieval.get_document_file(
            doc_id, docs_dir=settings.docs_dir, include_trash=include_trash
        )
        if file_path and file_path.exists():
            return FileResponse(
                path=file_path,
                filename=filename or file_path.name,
                media_type="application/octet-stream",
            )
        view = retrieval.get_document_view(doc_id, include_trash=include_trash)
        if not view:
            raise HTTPException(status_code=404, detail="Document not found")
        fallback_name = f"{Path(view['filename']).stem}.txt"
        return Response(
            content=view["content"],
            media_type="text/plain; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="{fallback_name}"'},
        )

    @app.patch("/api/documents/{doc_id}")
    @app.post("/api/documents/{doc_id}/rename")
    def rename_document(doc_id: str, req: DocumentRenameRequest):
        try:
            updated = runtime["retrieval"].rename_document(doc_id, req.filename)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        if not updated:
            raise HTTPException(status_code=404, detail="Document not found")
        return updated

    @app.post("/api/documents/{doc_id}/recover")
    def recover_document(doc_id: str):
        restored = runtime["retrieval"].recover_document(doc_id)
        if not restored:
            raise HTTPException(status_code=404, detail="Trashed document not found")
        return {"recovered": True, "document": restored}

    @app.post("/api/documents/bulk-delete")
    def bulk_delete_documents(req: BulkDocDeleteRequest):
        try:
            count = runtime["retrieval"].delete_documents_bulk(
                req.doc_ids, docs_dir=settings.docs_dir, permanent=req.permanent
            )
            return {"deleted_count": count, "permanent": req.permanent}
        except Exception as exc:
            logger.exception("Bulk delete documents failed")
            raise HTTPException(status_code=500, detail=f"{type(exc).__name__}: {exc}") from exc

    @app.delete("/api/documents-all")
    @app.post("/api/documents/delete-all")
    def delete_all_documents(permanent: bool = False):
        try:
            count = runtime["retrieval"].delete_all_active(docs_dir=settings.docs_dir, permanent=permanent)
            return {"deleted_count": count, "permanent": permanent}
        except Exception as exc:
            logger.exception("Delete all documents failed")
            raise HTTPException(status_code=500, detail=f"{type(exc).__name__}: {exc}") from exc

    @app.post("/api/trash/bulk-recover")
    def bulk_recover_documents(req: BulkDocRecoverRequest):
        try:
            count = runtime["retrieval"].recover_documents_bulk(req.doc_ids)
            return {"recovered_count": count}
        except Exception as exc:
            logger.exception("Bulk recover failed")
            raise HTTPException(status_code=500, detail=f"{type(exc).__name__}: {exc}") from exc

    @app.delete("/api/trash")
    @app.post("/api/trash/empty")
    def empty_trash():
        try:
            count = runtime["retrieval"].empty_trash(docs_dir=settings.docs_dir)
            return {"deleted_count": count}
        except Exception as exc:
            logger.exception("Empty trash failed")
            raise HTTPException(status_code=500, detail=f"{type(exc).__name__}: {exc}") from exc

    @app.delete("/api/documents/{doc_id}")
    @app.post("/api/documents/{doc_id}/delete")
    def delete_document(doc_id: str, permanent: bool = False):
        try:
            ok = runtime["retrieval"].delete_document(doc_id, docs_dir=settings.docs_dir, permanent=permanent)
        except Exception as exc:
            logger.exception("Delete document failed for %s", doc_id)
            raise HTTPException(status_code=500, detail=f"{type(exc).__name__}: {exc}") from exc
        if not ok:
            raise HTTPException(status_code=404, detail="Document not found")
        return {"deleted": True, "permanent": permanent, "doc_id": doc_id}

    @app.get("/api/audit-logs")
    def get_audit_logs(limit: int = 50):
        return {"logs": runtime["audit_logger"].read_recent(limit=limit)}

    @app.post("/api/eval")
    def run_eval():
        return run_evaluation_suite(
            settings=settings,
            ingestion=runtime["ingestion"],
            retrieval=runtime["retrieval"],
            llm=runtime["llm"],
            rag_graph=runtime["graph"],
        )

    if FRONTEND_DIST.exists():
        assets_dir = FRONTEND_DIST / "assets"
        if assets_dir.exists():
            app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

        @app.get("/{full_path:path}")
        def serve_react_spa(full_path: str):
            if full_path.startswith("api/"):
                raise HTTPException(status_code=404, detail="API route not found")
            candidate = FRONTEND_DIST / full_path
            if full_path and candidate.exists() and candidate.is_file():
                return FileResponse(candidate)
            return FileResponse(FRONTEND_DIST / "index.html")

    return app


app = create_app()
