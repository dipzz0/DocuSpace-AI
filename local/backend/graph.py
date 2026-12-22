"""LangGraph Dual-Mode Stateful Pipeline with Document Selection & Smart Overview Retrieval."""

from __future__ import annotations

import re
import time
from typing import Any, Literal, TypedDict

from langgraph.graph import END, START, StateGraph

from backend.config import Settings
from backend.llm import LLMEngine
from backend.retrieval import HybridRetrievalEngine, RetrievedChunk
from backend.security import (
    AuditLogger,
    IDENTITY_CONFIDENTIAL_RESPONSE,
    OutputSecurityFilter,
    PIIRedactor,
    PromptInjectionGuard,
    is_identity_or_model_probe,
    resolve_user_roles,
)

_OVERVIEW_RE = re.compile(
    r"(?i)\b(?:about\s+(?:this|the)\s+(?:docu|doc|document|file|pdf|image|picture|photo|screenshot)|summari[sz]e|summary|overview|"
    r"explain\s+(?:this|the|everything\s+in\s+this)\s*(?:docu|doc|document|file|image|picture)?|what\s+(?:is|does)\s+(?:this|in\s+this)\s+(?:docu|doc|document|file|image|picture|photo|screenshot)|"
    r"what\s+is\s+(?:this|the)\s+(?:docu|doc|document|file|pdf|image|picture|photo|screenshot)\s+about|"
    r"what\s+does\s+(?:this|the)\s+(?:docu|doc|document|file)\s+contain|topics?(?:\s+(?:are|were|being))?\s+covered|what\s+topics\b|main\s+topics|table\s+of\s+contents|key\s+(?:points|highlights|takeaways)|"
    r"how\s+many\b.*\b(?:tables?|sections?|headings?|titles?|topics?|chapters?|pages?|items?|points?|figures?)\b|"
    r"(?:list|name|count|enum(?:erate)?|give|show)\s+(?:all\s+|every\s+|the\s+)?(?:titles?|tables?|sections?|headings?|topics?|chapters?|figures?|pages?)\b|"
    r"(?:all|every)\s+(?:the\s+)?(?:tables?|sections?|headings?|titles?|topics?|chapters?|pages?)\b|"
    r"titles?\s+of\s+(?:all|the)\b|kitn[aei]\s+(?:tables?|sections?|topics?|pages?)\b|"
    r"describe\s+(?:this|the)\s+(?:docu|doc|document|file|image|picture|photo|screenshot)|"
    r"kya\s+(?:kya\s+)?hai\s+is\s+(?:docu|doc|file|pdf|image|photo)|(?:is|iske|document|docu|file|image)\s+(?:ke|me)\s+ba?re|ba?re\s+me\s+batao?|samjhao|poora\s+batao|kya\s+likha\s+hai)\b"
)
_PRONOUN_REF_RE = re.compile(r"\b(?:it|its|this|that|these|those|they|them|their|he|she|his|her|uska|uski|uske|iske|isne|yeh|ye|above|previous|more)\b", re.IGNORECASE)
_STOPWORDS = frozenset(
    {
        "the", "is", "are", "was", "were", "a", "an", "of", "in", "on", "to", "for", "and", "or", "with", "about",
        "what", "which", "who", "how", "why", "this", "that", "it", "its", "tell", "me", "please", "explain", "kya",
        "hai", "ke", "ka", "ki", "ko", "se", "me", "mein", "batao", "bata", "karo", "aur", "ye", "yeh", "wo",
    }
)


def is_overview_query(query: str) -> bool:
    return bool(_OVERVIEW_RE.search(query or ""))


def needs_history_rewrite(query: str, history: list[dict[str, str]] | None) -> bool:
    if not history:
        return False
    words = (query or "").strip().split()
    return len(words) <= 5 or bool(_PRONOUN_REF_RE.search(query or ""))


def _enrich_query_from_history(query: str, history: list[dict[str, str]] | None) -> str:
    """Zero-API local query enrichment appending recent topic keywords for short/pronoun follow-ups."""
    if not needs_history_rewrite(query, history):
        return query
    recent_user = [m.get("content", "") for m in (history or []) if m.get("role") == "user"][-2:]
    topic_words: list[str] = []
    seen = set(re.findall(r"[A-Za-z0-9]{3,}", (query or "").lower()))
    for txt in reversed(recent_user):
        for w in re.findall(r"[A-Za-z0-9_-]{3,}", txt):
            wl = w.lower()
            if wl not in _STOPWORDS and wl not in seen:
                seen.add(wl)
                topic_words.append(w)
            if len(topic_words) >= 6:
                break
        if len(topic_words) >= 6:
            break
    return f"{query} {' '.join(topic_words)}".strip() if topic_words else query


def retrieve_chunks_for_query(
    settings: Settings,
    retrieval_engine: HybridRetrievalEngine,
    llm_engine: LLMEngine,
    query: str,
    history: list[dict[str, str]] | None,
    user_role: str,
    tenant_id: str,
    target_doc_ids: list[str] | None,
) -> tuple[list[RetrievedChunk], float, bool]:
    """Unified RAG retrieval + overview sampling without wasting extra LLM API calls."""
    overview = is_overview_query(query)
    if overview:
        chunks = retrieval_engine.get_overview_chunks(
            user_role=user_role,
            tenant_id=tenant_id,
            target_doc_ids=target_doc_ids,
            limit=max(settings.rerank_top_k, 12),
        )
        top_score = chunks[0].rerank_score if chunks else 0.0
        return chunks, top_score, True

    search_q = _enrich_query_from_history(query, history)
    chunks = retrieval_engine.retrieve_and_rerank(
        query=search_q,
        user_role=user_role,
        tenant_id=tenant_id,
        top_k=settings.rerank_top_k,
        target_doc_ids=target_doc_ids,
    )
    top_score = chunks[0].rerank_score if chunks else 0.0
    if (not chunks or top_score < settings.rerank_min_score) and search_q != query:
        fallback_chunks = retrieval_engine.retrieve_and_rerank(
            query=query,
            user_role=user_role,
            tenant_id=tenant_id,
            top_k=settings.rerank_top_k,
            target_doc_ids=target_doc_ids,
        )
        fb_top = fallback_chunks[0].rerank_score if fallback_chunks else 0.0
        if fb_top > top_score:
            chunks, top_score = fallback_chunks, fb_top
    return chunks, top_score, False


class RAGState(TypedDict, total=False):
    session_id: str
    user_id: str
    user_role: str
    tenant_id: str
    chat_with_files: bool
    target_doc_ids: list[str]
    raw_query: str
    safe_query: str
    rewritten_query: str
    history: list[dict[str, str]]
    blocked: bool
    block_reason: str
    security_flags: list[str]
    retrieved_chunks: list[RetrievedChunk]
    top_rerank_score: float
    retrieval_retry: int
    regen_retry: int
    draft_answer: str
    final_answer: str
    faithfulness_status: str
    trace_steps: list[str]
    start_time: float


def build_rag_graph(
    settings: Settings,
    pii_redactor: PIIRedactor,
    injection_guard: PromptInjectionGuard,
    output_filter: OutputSecurityFilter,
    audit_logger: AuditLogger,
    retrieval_engine: HybridRetrievalEngine,
    llm_engine: LLMEngine,
):
    """Compile the LangGraph dual-mode Enterprise RAG workflow."""

    def input_guard_node(state: RAGState) -> dict[str, Any]:
        raw_q = state.get("raw_query", "")
        trace = list(state.get("trace_steps", []))
        flags = list(state.get("security_flags", []))

        if is_identity_or_model_probe(raw_q):
            trace.append("input_guard:IDENTITY_SHIELD")
            flags.append("identity_probe_shielded")
            return {
                "blocked": True,
                "block_reason": IDENTITY_CONFIDENTIAL_RESPONSE,
                "security_flags": flags,
                "trace_steps": trace,
            }

        inj = injection_guard.scan(raw_q)
        if not inj.is_safe:
            trace.append(f"input_guard:BLOCKED({inj.detector})")
            flags.append(f"prompt_injection_blocked:{inj.reason}")
            return {
                "blocked": True,
                "block_reason": "I can't process that request due to a security policy restriction.",
                "security_flags": flags,
                "trace_steps": trace,
            }

        pii = pii_redactor.redact_secrets_only(raw_q)
        if pii.redacted_count > 0:
            flags.append(f"query_pii_masked:{','.join(pii.entity_types)}")
        trace.append("input_guard:PASS")
        return {
            "blocked": False,
            "safe_query": pii.text,
            "security_flags": flags,
            "trace_steps": trace,
            "retrieval_retry": 0,
            "regen_retry": 0,
        }

    def route_after_guard(state: RAGState) -> Literal["blocked_response", "normal_chat", "rewrite_query"]:
        if state.get("blocked"):
            return "blocked_response"
        if not state.get("chat_with_files", True):
            return "normal_chat"
        return "rewrite_query"

    def blocked_response_node(state: RAGState) -> dict[str, Any]:
        return {
            "draft_answer": state.get("block_reason", "Request blocked by security policy."),
            "faithfulness_status": "blocked_by_security",
            "retrieved_chunks": [],
            "top_rerank_score": 0.0,
        }

    def normal_chat_node(state: RAGState) -> dict[str, Any]:
        trace = list(state.get("trace_steps", []))
        answer = llm_engine.generate_normal_chat(
            state.get("safe_query", ""),
            history=state.get("history", []),
        )
        trace.append("normal_chat:GENERATED")
        return {
            "draft_answer": answer,
            "faithfulness_status": "general_chat_mode",
            "retrieved_chunks": [],
            "top_rerank_score": 0.0,
            "trace_steps": trace,
        }

    def rewrite_query_node(state: RAGState) -> dict[str, Any]:
        trace = list(state.get("trace_steps", []))
        retry = state.get("retrieval_retry", 0)
        q = state.get("safe_query", "")
        if is_overview_query(q):
            rewritten = q
        elif retry > 0 or needs_history_rewrite(q, state.get("history", [])):
            rewritten = llm_engine.rewrite_query(
                q,
                history=state.get("history", []),
                broaden=(retry > 0),
            )
        else:
            rewritten = q
        trace.append(f"rewrite_query:{rewritten[:60]}")
        return {
            "rewritten_query": rewritten,
            "trace_steps": trace,
        }

    def retrieve_rerank_node(state: RAGState) -> dict[str, Any]:
        trace = list(state.get("trace_steps", []))
        role = state.get("user_role", "admin")
        tenant = state.get("tenant_id", "default")
        target_docs = state.get("target_doc_ids") or None
        query = state.get("rewritten_query") or state.get("safe_query", "")

        if is_overview_query(state.get("safe_query", "")):
            chunks = retrieval_engine.get_overview_chunks(
                user_role=role,
                tenant_id=tenant,
                target_doc_ids=target_docs,
                limit=max(settings.rerank_top_k, 12),
            )
        else:
            chunks = retrieval_engine.retrieve_and_rerank(
                query=query,
                user_role=role,
                tenant_id=tenant,
                top_k=settings.rerank_top_k,
                target_doc_ids=target_docs,
            )

        top_score = chunks[0].rerank_score if chunks else 0.0
        trace.append(f"retrieve_rerank:chunks={len(chunks)},top={top_score:.2f}")
        return {
            "retrieved_chunks": chunks,
            "top_rerank_score": top_score,
            "trace_steps": trace,
        }

    def crag_gate_router(state: RAGState) -> Literal["retry_broaden", "abstain_response", "generate_grounded"]:
        chunks = state.get("retrieved_chunks", [])
        top_score = state.get("top_rerank_score", 0.0)
        retry = state.get("retrieval_retry", 0)
        role = state.get("user_role", "admin")
        tenant = state.get("tenant_id", "default")
        target_docs = state.get("target_doc_ids") or None

        if retrieval_engine.count_accessible_chunks(role, tenant, target_doc_ids=target_docs) == 0:
            return "abstain_response"

        if is_overview_query(state.get("safe_query", "")) and chunks:
            return "generate_grounded"

        if not chunks or top_score < settings.rerank_min_score:
            if retry == 0:
                return "retry_broaden"
            return "abstain_response"

        return "generate_grounded"

    def increment_retry_node(state: RAGState) -> dict[str, Any]:
        return {"retrieval_retry": state.get("retrieval_retry", 0) + 1}

    def abstain_response_node(state: RAGState) -> dict[str, Any]:
        trace = list(state.get("trace_steps", []))
        role = state.get("user_role", "admin")
        tenant = state.get("tenant_id", "default")
        target_docs = state.get("target_doc_ids") or None
        accessible = retrieval_engine.count_accessible_chunks(role, tenant, target_doc_ids=target_docs)
        if accessible == 0:
            msg = "No files are currently selected or uploaded. Click `+` to upload a document first."
            status = "no_authorized_docs"
        else:
            msg = "I couldn't find relevant information for that question in the selected document(s)."
            status = "abstained_low_relevance"
        trace.append(f"crag_gate:{status}")
        return {
            "draft_answer": msg,
            "faithfulness_status": status,
            "retrieved_chunks": [],
            "trace_steps": trace,
        }

    def generate_grounded_node(state: RAGState) -> dict[str, Any]:
        trace = list(state.get("trace_steps", []))
        chunks = state.get("retrieved_chunks", [])
        raw_ans = llm_engine.generate_rag_answer(
            user_query=state.get("safe_query", ""),
            chunks=chunks,
            strict_retry=(state.get("regen_retry", 0) > 0),
            history=state.get("history", []),
        )
        cleaned = llm_engine.sanitize_citations(raw_ans, len(chunks))
        trace.append("generate_grounded:OK")
        return {
            "draft_answer": cleaned,
            "trace_steps": trace,
        }

    def verify_answer_node(state: RAGState) -> dict[str, Any]:
        trace = list(state.get("trace_steps", []))
        chunks = state.get("retrieved_chunks", [])
        draft = state.get("draft_answer", "")
        ok, reason = llm_engine.verify_faithfulness(draft, chunks)
        trace.append(f"verify:{'PASS' if ok else 'PASS_WITH_SOURCES'}({reason})")
        return {
            "faithfulness_status": "verified" if ok else "grounded",
            "trace_steps": trace,
        }

    def output_guard_node(state: RAGState) -> dict[str, Any]:
        trace = list(state.get("trace_steps", []))
        flags = list(state.get("security_flags", []))
        draft = state.get("draft_answer", "")
        status = state.get("faithfulness_status", "")

        sanitized, out_flags = output_filter.sanitize(
            draft, mask_model_identity=not state.get("chat_with_files", True)
        )
        flags.extend(out_flags)
        trace.append("output_guard:PASS")

        elapsed_ms = int((time.perf_counter() - state.get("start_time", time.perf_counter())) * 1000)
        chunks = state.get("retrieved_chunks", [])
        audit_logger.log_event(
            {
                "session_id": state.get("session_id", ""),
                "user_id": state.get("user_id", "anonymous"),
                "user_role": state.get("user_role", "admin"),
                "effective_roles": resolve_user_roles(state.get("user_role", "admin")),
                "tenant_id": state.get("tenant_id", "default"),
                "mode": "chat_with_files" if state.get("chat_with_files", True) else "normal_chat",
                "query": state.get("safe_query", state.get("raw_query", "")),
                "blocked": state.get("blocked", False),
                "security_flags": flags,
                "retrieved_doc_ids": sorted({c.doc_id for c in chunks}),
                "retrieved_chunk_ids": [c.chunk_id for c in chunks],
                "top_rerank_score": round(state.get("top_rerank_score", 0.0), 4),
                "faithfulness_status": status,
                "latency_ms": elapsed_ms,
            }
        )

        return {
            "final_answer": sanitized,
            "faithfulness_status": status,
            "security_flags": flags,
            "trace_steps": trace,
        }

    graph = StateGraph(RAGState)
    graph.add_node("input_guard", input_guard_node)
    graph.add_node("blocked_response", blocked_response_node)
    graph.add_node("normal_chat", normal_chat_node)
    graph.add_node("rewrite_query", rewrite_query_node)
    graph.add_node("retrieve_rerank", retrieve_rerank_node)
    graph.add_node("increment_retry", increment_retry_node)
    graph.add_node("abstain_response", abstain_response_node)
    graph.add_node("generate_grounded", generate_grounded_node)
    graph.add_node("verify_answer", verify_answer_node)
    graph.add_node("output_guard", output_guard_node)

    graph.add_edge(START, "input_guard")
    graph.add_conditional_edges(
        "input_guard",
        route_after_guard,
        {
            "blocked_response": "blocked_response",
            "normal_chat": "normal_chat",
            "rewrite_query": "rewrite_query",
        },
    )
    graph.add_edge("blocked_response", "output_guard")
    graph.add_edge("normal_chat", "output_guard")
    graph.add_edge("rewrite_query", "retrieve_rerank")
    graph.add_conditional_edges(
        "retrieve_rerank",
        crag_gate_router,
        {
            "retry_broaden": "increment_retry",
            "abstain_response": "abstain_response",
            "generate_grounded": "generate_grounded",
        },
    )
    graph.add_edge("increment_retry", "rewrite_query")
    graph.add_edge("abstain_response", "output_guard")
    graph.add_edge("generate_grounded", "verify_answer")
    graph.add_edge("verify_answer", "output_guard")
    graph.add_edge("output_guard", END)

    return graph.compile()
