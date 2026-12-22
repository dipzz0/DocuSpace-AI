"""Hybrid Retrieval Engine: Qdrant (BGE-M3) + BM25 + RRF + Doc/RBAC Pre-Filtering + BGE-Reranker-v2-M3."""

from __future__ import annotations

import base64
import html
import json
import logging
import math
import pickle
import re
import uuid
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from backend.config import ALLOWED_EXTENSIONS, BLOCKED_DANGEROUS_EXTENSIONS, Settings
from backend.ingestion import IngestedDocument
from backend.security import resolve_user_roles

logger = logging.getLogger(__name__)

_TOKEN_RE = re.compile(r"[A-Za-z0-9_]+")
_IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tiff"}
_TABULAR_EXTS = {".xlsx", ".xls", ".csv"}
_CODE_EXTS = {".py", ".js", ".ts", ".tsx", ".jsx", ".java", ".cpp", ".c", ".go", ".rs", ".sql", ".yaml", ".yml", ".sh", ".json"}


def _render_docx_original_html(file_path: Path) -> str:
    from docx import Document
    from docx.oxml.table import CT_Tbl
    from docx.oxml.text.paragraph import CT_P
    from docx.table import Table
    from docx.text.paragraph import Paragraph

    doc = Document(str(file_path))
    parts: list[str] = []

    for child in doc.element.body.iterchildren():
        if isinstance(child, CT_P):
            p = Paragraph(child, doc)
            if not p.text.strip():
                continue
            style = (p.style.name or "").lower() if p.style else ""
            runs_html: list[str] = []
            for run in p.runs:
                txt = html.escape(run.text or "")
                if not txt:
                    continue
                if run.bold:
                    txt = f"<strong>{txt}</strong>"
                if run.italic:
                    txt = f"<em>{txt}</em>"
                runs_html.append(txt)
            inner = "".join(runs_html) if runs_html else html.escape(p.text.strip())
            if "heading 1" in style or style == "title":
                parts.append(f'<h1 class="text-xl font-bold text-white mt-4 mb-2">{inner}</h1>')
            elif "heading 2" in style:
                parts.append(f'<h2 class="text-lg font-semibold text-white mt-3.5 mb-1.5">{inner}</h2>')
            elif "heading" in style or "subtitle" in style:
                parts.append(f'<h3 class="text-base font-semibold text-neutral-100 mt-3 mb-1">{inner}</h3>')
            elif "list" in style:
                parts.append(f'<div class="pl-4 text-neutral-200 my-1">• {inner}</div>')
            else:
                parts.append(f'<p class="text-neutral-200 my-2 leading-relaxed">{inner}</p>')
        elif isinstance(child, CT_Tbl):
            tbl = Table(child, doc)
            rows = [[html.escape(c.text.strip()).replace("\n", "<br/>") for c in row.cells] for row in tbl.rows]
            if rows:
                ths = "".join(f'<th class="border border-white/15 bg-white/[0.06] px-3 py-1.5 text-left text-xs font-semibold text-white">{c}</th>' for c in rows[0])
                trs = "".join(
                    "<tr>" + "".join(f'<td class="border border-white/10 px-3 py-1.5 text-xs text-neutral-200">{c}</td>' for c in r) + "</tr>"
                    for r in rows[1:]
                )
                parts.append(f'<div class="overflow-x-auto my-3"><table class="w-full border-collapse"><thead><tr>{ths}</tr></thead><tbody>{trs}</tbody></table></div>')

    # Render embedded DOCX images cleanly
    w_ns = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
    txbx_items: list[str] = []
    for txbx in doc.element.body.findall(f".//{w_ns}txbxContent"):
        for p_el in txbx.findall(f".//{w_ns}p"):
            txt = "".join((t.text or "") for t in p_el.findall(f".//{w_ns}t")).strip()
            if txt:
                txbx_items.append(f'<div class="text-xs text-neutral-300">{html.escape(txt)}</div>')
    if txbx_items:
        parts.append(f'<div class="my-3 p-3 rounded-xl bg-white/[0.04] border border-white/10 space-y-1">{"".join(txbx_items)}</div>')

    img_tags: list[str] = []
    for rel in doc.part.related_parts.values():
        ct = getattr(rel, "content_type", "") or ""
        blob = getattr(rel, "blob", b"") or b""
        if ct.startswith("image/") and len(blob) > 2048:
            b64 = base64.b64encode(blob).decode("ascii")
            img_tags.append(f'<img src="data:{html.escape(ct)};base64,{b64}" class="max-w-full rounded-xl border border-white/10 my-2" />')
    if img_tags:
        parts.append(f'<div class="my-3 space-y-2">{"".join(img_tags)}</div>')

    return "".join(parts) or '<p class="text-neutral-400">Empty Word document.</p>'


def _render_pptx_original_html(file_path: Path) -> str:
    from pptx import Presentation
    from pptx.enum.shapes import MSO_SHAPE_TYPE

    prs = Presentation(str(file_path))
    slides_html: list[str] = []
    for idx, slide in enumerate(prs.slides, start=1):
        blocks: list[str] = []
        for shape in slide.shapes:
            if hasattr(shape, "text") and shape.text.strip():
                blocks.append(f'<p class="text-sm text-neutral-200 whitespace-pre-wrap">{html.escape(shape.text.strip())}</p>')
            if getattr(shape, "has_table", False):
                rows = [[html.escape(c.text.strip()).replace("\n", "<br/>") for c in row.cells] for row in shape.table.rows]
                if rows:
                    ths = "".join(f'<th class="border border-white/15 bg-white/[0.06] px-2.5 py-1 text-left text-xs text-white">{c}</th>' for c in rows[0])
                    trs = "".join("<tr>" + "".join(f'<td class="border border-white/10 px-2.5 py-1 text-xs text-neutral-200">{c}</td>' for c in r) + "</tr>" for r in rows[1:])
                    blocks.append(f'<div class="overflow-x-auto"><table class="w-full border-collapse"><thead><tr>{ths}</tr></thead><tbody>{trs}</tbody></table></div>')
            if shape.shape_type == MSO_SHAPE_TYPE.PICTURE:
                blob = getattr(shape.image, "blob", b"") or b""
                ct = getattr(shape.image, "content_type", "image/png") or "image/png"
                if blob:
                    b64 = base64.b64encode(blob).decode("ascii")
                    blocks.append(f'<img src="data:{html.escape(ct)};base64,{b64}" class="max-w-full rounded-lg border border-white/10" />')
        if slide.has_notes_slide and slide.notes_slide.notes_text_frame:
            notes = slide.notes_slide.notes_text_frame.text.strip()
            if notes:
                blocks.append(f'<div class="text-xs text-neutral-400 italic border-t border-white/10 pt-2">Notes: {html.escape(notes)}</div>')
        slides_html.append(
            f'<div class="p-4 rounded-xl bg-white/[0.03] border border-white/10 space-y-2.5">'
            f'<div class="text-xs font-semibold uppercase tracking-wider text-emerald-400">Slide {idx}</div>'
            f'{"".join(blocks)}</div>'
        )
    return f'<div class="space-y-4">{"".join(slides_html)}</div>' if slides_html else '<p class="text-neutral-400">Empty presentation.</p>'


def _render_tabular_original_html(file_path: Path, ext: str) -> str:
    import pandas as pd

    sheets = {"CSV": pd.read_csv(file_path)} if ext == ".csv" else {n: pd.ExcelFile(file_path).parse(n) for n in pd.ExcelFile(file_path).sheet_names}
    sections: list[str] = []
    for name, df in sheets.items():
        if df.empty:
            continue
        truncated = len(df) > 200
        sub = df.head(200).fillna("")
        ths = "".join(f'<th class="border border-white/15 bg-white/[0.06] px-2.5 py-1.5 text-left text-xs font-semibold text-white whitespace-nowrap">{html.escape(str(c))}</th>' for c in sub.columns)
        trs = "".join(
            "<tr>" + "".join(f'<td class="border border-white/10 px-2.5 py-1 text-xs text-neutral-200 whitespace-nowrap">{html.escape(str(v))}</td>' for v in row) + "</tr>"
            for row in sub.itertuples(index=False, name=None)
        )
        note = f'<div class="text-[11px] text-neutral-400 mt-1">Showing first 200 of {len(df)} rows (download file for full dataset).</div>' if truncated else ""
        sections.append(
            f'<div class="space-y-2"><div class="text-xs font-semibold text-emerald-400">{html.escape(str(name))} ({len(df)} rows)</div>'
            f'<div class="overflow-x-auto border border-white/10 rounded-xl"><table class="w-full border-collapse"><thead><tr>{ths}</tr></thead><tbody>{trs}</tbody></table></div>{note}</div>'
        )
    return f'<div class="space-y-5">{"".join(sections)}</div>' if sections else '<p class="text-neutral-400">Empty spreadsheet.</p>'


def tokenize_for_bm25(text: str) -> list[str]:
    return _TOKEN_RE.findall((text or "").lower())


def reciprocal_rank_fusion(
    ranked_lists: list[list[str]],
    k: int = 60,
) -> list[tuple[str, float]]:
    scores: dict[str, float] = {}
    for lst in ranked_lists:
        for rank, item_id in enumerate(lst, start=1):
            scores[item_id] = scores.get(item_id, 0.0) + 1.0 / (k + rank)
    return sorted(scores.items(), key=lambda x: x[1], reverse=True)


def _sigmoid(x: float) -> float:
    if x >= 0:
        return 1.0 / (1.0 + math.exp(-x))
    z = math.exp(x)
    return z / (1.0 + z)


@dataclass
class RetrievedChunk:
    chunk_id: str
    doc_id: str
    filename: str
    section: str
    child_text: str
    parent_text: str
    allowed_roles: list[str]
    tenant_id: str
    rrf_score: float
    rerank_score: float
    injection_flagged: bool = False


class HybridRetrievalEngine:
    """Manages persistent Qdrant + BM25 indices, BGE-M3 embeddings, and BGE-Reranker-v2-M3."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        self._embedder = None
        self._reranker = None
        self._qdrant = None
        self._vector_size = 768
        self._bm25_docs: list[dict[str, Any]] = []
        self._bm25_index = None
        self._doc_registry: dict[str, dict[str, Any]] = {}
        self._trash_registry: dict[str, dict[str, Any]] = {}

        self._bm25_store_path = settings.bm25_dir / "bm25_chunks.pkl"
        self._registry_path = settings.bm25_dir / "doc_registry.json"
        self._trash_registry_path = settings.bm25_dir / "trash_registry.json"

        self._load_models()
        self._init_qdrant()
        self._load_bm25_and_registry()

    def _load_models(self) -> None:
        if self._settings.mock_mode:
            self._vector_size = 32
            logger.info("RetrievalEngine running in RAG_MOCK_MODE.")
            return

        import torch
        from sentence_transformers import CrossEncoder, SentenceTransformer

        device = "cuda" if torch.cuda.is_available() else "cpu"
        dtype_kwargs = {"torch_dtype": torch.float16} if device == "cuda" else {}

        logger.info("Loading embedding model %s on %s...", self._settings.embedding_model_id, device)
        self._embedder = SentenceTransformer(
            self._settings.embedding_model_id,
            device=device,
            model_kwargs=dtype_kwargs,
        )
        dim_fn = getattr(self._embedder, "get_embedding_dimension", None) or self._embedder.get_sentence_embedding_dimension
        self._vector_size = int(dim_fn() or 1024)

        logger.info("Loading cross-encoder reranker %s on %s...", self._settings.reranker_model_id, device)
        self._reranker = CrossEncoder(
            self._settings.reranker_model_id,
            device=device,
            model_kwargs=dtype_kwargs,
        )

    def _init_qdrant(self) -> None:
        from qdrant_client import QdrantClient, models

        if self._settings.mock_mode:
            self._qdrant = QdrantClient(":memory:")
        else:
            self._qdrant = QdrantClient(path=str(self._settings.qdrant_dir))

        collections = [c.name for c in self._qdrant.get_collections().collections]
        if self._settings.collection_name not in collections:
            self._qdrant.create_collection(
                collection_name=self._settings.collection_name,
                vectors_config=models.VectorParams(
                    size=self._vector_size,
                    distance=models.Distance.COSINE,
                ),
            )
            logger.info("Created Qdrant collection '%s' (dim=%d).", self._settings.collection_name, self._vector_size)

    def _load_bm25_and_registry(self) -> None:
        if self._registry_path.exists():
            try:
                self._doc_registry = json.loads(self._registry_path.read_text(encoding="utf-8"))
            except Exception as exc:
                logger.warning("Could not read doc registry (%s); starting fresh.", exc)
                self._doc_registry = {}

        if self._trash_registry_path.exists():
            try:
                self._trash_registry = json.loads(self._trash_registry_path.read_text(encoding="utf-8"))
            except Exception as exc:
                logger.warning("Could not read trash registry (%s); starting fresh.", exc)
                self._trash_registry = {}

        if self._bm25_store_path.exists():
            try:
                with self._bm25_store_path.open("rb") as fh:
                    self._bm25_docs = pickle.load(fh)
            except Exception as exc:
                logger.warning("Could not load BM25 store (%s); starting fresh.", exc)
                self._bm25_docs = []

        self._rebuild_bm25_index()

    def _save_bm25_and_registry(self) -> None:
        self._settings.bm25_dir.mkdir(parents=True, exist_ok=True)
        self._registry_path.write_text(
            json.dumps(self._doc_registry, indent=2, ensure_ascii=False, default=str),
            encoding="utf-8",
        )
        self._trash_registry_path.write_text(
            json.dumps(self._trash_registry, indent=2, ensure_ascii=False, default=str),
            encoding="utf-8",
        )
        with self._bm25_store_path.open("wb") as fh:
            pickle.dump(self._bm25_docs, fh)

    def _trash_chunks_path(self, doc_id: str) -> Path:
        self._settings.bm25_dir.mkdir(parents=True, exist_ok=True)
        safe_id = "".join(c for c in doc_id if c.isalnum() or c in "-_")
        return self._settings.bm25_dir / f"trash_chunks_{safe_id}.pkl"

    def _rebuild_bm25_index(self) -> None:
        if not self._bm25_docs:
            self._bm25_index = None
            return
        try:
            from rank_bm25 import BM25Okapi

            corpus_tokens = [
                tokenize_for_bm25(
                    str(
                        item.get("contextual_child_text")
                        or item.get("child_text")
                        or item.get("parent_text")
                        or ""
                    )
                )
                or ["_"]
                for item in self._bm25_docs
            ]
            self._bm25_index = BM25Okapi(corpus_tokens)
        except Exception as exc:
            logger.warning("BM25 rebuild warning (%s); disabling BM25 temporarily.", exc)
            self._bm25_index = None

    def _embed_texts(self, texts: list[str]) -> list[list[float]]:
        if self._settings.mock_mode:
            vectors: list[list[float]] = []
            for text in texts:
                vec = [0.0] * self._vector_size
                for tok in tokenize_for_bm25(text):
                    idx = hash(tok) % self._vector_size
                    vec[idx] += 1.0
                norm = math.sqrt(sum(v * v for v in vec)) or 1.0
                vectors.append([v / norm for v in vec])
            return vectors

        embs = self._embedder.encode(
            texts,
            batch_size=32,
            normalize_embeddings=True,
            show_progress_bar=False,
        )
        return embs.tolist()

    def index_document(self, doc: IngestedDocument, file_path: str | None = None) -> None:
        self.index_documents_batch([(doc, file_path)])

    def index_documents_batch(self, docs_and_paths: list[tuple[IngestedDocument, str | None]]) -> None:
        from qdrant_client import models

        valid_pairs = [(doc, fp) for doc, fp in docs_and_paths if doc.chunks]
        if not valid_pairs:
            return

        # Replace duplicate filenames in active library before indexing batch
        dup_ids: list[str] = []
        for doc, _ in valid_pairs:
            for did, meta in self._doc_registry.items():
                if meta.get("filename") == doc.filename and meta.get("tenant_id", "default") == doc.tenant_id:
                    dup_ids.append(did)
        if dup_ids:
            self.delete_documents_bulk(dup_ids, docs_dir=self._settings.docs_dir, permanent=True, _skip_rebuild=True)

        all_chunks: list[Any] = []
        for doc, _ in valid_pairs:
            all_chunks.extend(doc.chunks)

        vectors = self._embed_texts([c.contextual_child_text for c in all_chunks])

        points: list[models.PointStruct] = []
        for chunk, vec in zip(all_chunks, vectors):
            payload = {
                "chunk_id": chunk.chunk_id,
                "doc_id": chunk.doc_id,
                "filename": chunk.filename,
                "file_ext": chunk.file_ext,
                "section": chunk.section,
                "child_text": chunk.child_text,
                "parent_text": chunk.parent_text,
                "contextual_child_text": chunk.contextual_child_text,
                "chunk_index": chunk.chunk_index,
                "tenant_id": chunk.tenant_id,
                "allowed_roles": chunk.allowed_roles,
                "injection_flagged": chunk.injection_flagged,
            }
            point_uuid = str(uuid.uuid5(uuid.NAMESPACE_DNS, chunk.chunk_id))
            points.append(models.PointStruct(id=point_uuid, vector=vec, payload=payload))
            self._bm25_docs.append(payload)

        batch_size = 64
        for start in range(0, len(points), batch_size):
            self._qdrant.upsert(
                collection_name=self._settings.collection_name,
                points=points[start : start + batch_size],
            )

        for doc, file_path in valid_pairs:
            self._doc_registry[doc.doc_id] = {
                "doc_id": doc.doc_id,
                "filename": doc.filename,
                "original_filename": doc.filename,
                "file_ext": doc.file_ext,
                "file_path": file_path or "",
                "tenant_id": doc.tenant_id,
                "allowed_roles": doc.allowed_roles,
                "chunk_count": doc.chunk_count,
                "pii_redacted_count": doc.pii_redacted_count,
                "injection_flagged_chunks": doc.injection_flagged_chunks,
                "parser_used": doc.parser_used,
                "created_at": doc.created_at,
            }
        self._rebuild_bm25_index()
        self._save_bm25_and_registry()

    def list_documents(self, user_role: str = "admin", tenant_id: str = "default") -> list[dict[str, Any]]:
        effective_roles = set(resolve_user_roles(user_role))
        docs = [
            meta
            for meta in self._doc_registry.values()
            if meta.get("tenant_id", "default") == tenant_id
            and bool(effective_roles & set(meta.get("allowed_roles", ["public"])))
        ]
        return sorted(docs, key=lambda d: d.get("created_at", ""), reverse=True)

    def list_trashed_documents(self, user_role: str = "admin", tenant_id: str = "default") -> list[dict[str, Any]]:
        effective_roles = set(resolve_user_roles(user_role))
        docs = [
            meta
            for meta in self._trash_registry.values()
            if meta.get("tenant_id", "default") == tenant_id
            and bool(effective_roles & set(meta.get("allowed_roles", ["public"])))
        ]
        return sorted(docs, key=lambda d: d.get("deleted_at", d.get("created_at", "")), reverse=True)

    def get_document_file(
        self,
        doc_id: str,
        docs_dir: Path | None = None,
        include_trash: bool = False,
    ) -> tuple[Path | None, str]:
        meta = self._doc_registry.get(doc_id)
        if not meta and include_trash:
            meta = self._trash_registry.get(doc_id)
        if not meta:
            return None, ""
        current_name = meta.get("filename", "document.txt")

        stored = meta.get("file_path")
        if stored:
            p = Path(stored)
            if p.exists() and p.is_file():
                return p, current_name

        search_dir = docs_dir or self._settings.docs_dir
        if search_dir.exists():
            candidates = [c for c in {meta.get("original_filename", ""), current_name} if c]
            for candidate_name in candidates:
                suffix = f"_{candidate_name}"
                matches = [m for m in search_dir.iterdir() if m.is_file() and m.name.endswith(suffix)]
                if matches:
                    latest = max(matches, key=lambda m: m.stat().st_mtime)
                    meta["file_path"] = str(latest)
                    return latest, current_name

        return None, current_name

    def get_document_view(
        self,
        doc_id: str,
        user_role: str = "admin",
        tenant_id: str = "default",
        include_trash: bool = False,
    ) -> dict[str, Any] | None:
        is_trashed = False
        meta = self._doc_registry.get(doc_id)
        if not meta and include_trash:
            meta = self._trash_registry.get(doc_id)
            is_trashed = bool(meta)
        if not meta or meta.get("tenant_id", "default") != tenant_id:
            return None
        effective_roles = set(resolve_user_roles(user_role))
        if not (effective_roles & set(meta.get("allowed_roles", ["public"]))):
            return None

        if is_trashed:
            tpath = self._trash_chunks_path(doc_id)
            if tpath.exists():
                try:
                    with tpath.open("rb") as fh:
                        items = pickle.load(fh)
                except Exception:
                    items = []
            else:
                items = []
        else:
            items = [c for c in self._bm25_docs if c.get("doc_id") == doc_id]

        items.sort(key=lambda c: int(c.get("chunk_index", 0)))

        seen_parents: set[str] = set()
        blocks: list[str] = []
        last_section: str | None = None

        for item in items:
            if item.get("section") == "Document Overview" and len(items) > 1:
                continue
            parent = (item.get("parent_text") or "").strip()
            if not parent or parent in seen_parents:
                continue
            seen_parents.add(parent)
            section = (item.get("section") or "General").strip()
            if section and section != "General" and section != last_section:
                blocks.append(f"## {section}\n\n{parent}")
                last_section = section
            else:
                blocks.append(parent)

        indexed_text = "\n\n---\n\n".join(blocks) if blocks else "No readable text found in this document."
        file_path, current_name = self.get_document_file(doc_id, docs_dir=self._settings.docs_dir, include_trash=include_trash)
        ext = (meta.get("file_ext") or Path(current_name).suffix).lower()
        has_raw = bool(file_path and file_path.exists())

        preview_kind = "indexed"
        preview_html = ""
        raw_text = ""

        if has_raw and file_path is not None:
            try:
                if ext in _IMAGE_EXTS:
                    preview_kind = "image"
                elif ext == ".pdf":
                    preview_kind = "pdf"
                elif ext in {".html", ".htm"}:
                    preview_kind = "html"
                elif ext == ".docx":
                    preview_kind = "rich_html"
                    preview_html = _render_docx_original_html(file_path)
                elif ext == ".pptx":
                    preview_kind = "rich_html"
                    preview_html = _render_pptx_original_html(file_path)
                elif ext in _TABULAR_EXTS:
                    preview_kind = "rich_html"
                    preview_html = _render_tabular_original_html(file_path, ext)
                elif ext == ".md":
                    preview_kind = "markdown"
                    raw_text = file_path.read_text(encoding="utf-8", errors="replace")
                elif ext in _CODE_EXTS:
                    preview_kind = "code"
                    raw_text = file_path.read_text(encoding="utf-8", errors="replace")
                else:
                    preview_kind = "text"
                    raw_text = file_path.read_text(encoding="utf-8", errors="replace")
            except Exception as exc:
                logger.warning("Original file preview failed for %s (%s); using indexed view.", current_name, exc)
                preview_kind = "indexed"

        return {
            "doc_id": doc_id,
            "filename": current_name,
            "file_ext": ext,
            "parser_used": meta.get("parser_used", ""),
            "chunk_count": meta.get("chunk_count", 0),
            "created_at": meta.get("created_at", ""),
            "deleted_at": meta.get("deleted_at", ""),
            "is_trashed": is_trashed,
            "has_raw_file": has_raw,
            "preview_kind": preview_kind,
            "preview_html": preview_html,
            "raw_text": raw_text,
            "content": indexed_text,
        }

    def rename_document(self, doc_id: str, new_filename: str) -> dict[str, Any] | None:
        from qdrant_client import models

        is_trashed = False
        meta = self._doc_registry.get(doc_id)
        if not meta:
            meta = self._trash_registry.get(doc_id)
            is_trashed = bool(meta)
        if not meta:
            return None

        raw_name = Path((new_filename or "").strip()).name
        cleaned = re.sub(r"[^A-Za-z0-9._\-\s]", "_", raw_name).strip()
        if not cleaned:
            raise ValueError("Filename cannot be empty.")

        orig_ext = meta.get("file_ext") or Path(meta.get("filename", "")).suffix.lower() or ".txt"
        if not Path(cleaned).suffix:
            cleaned = f"{cleaned}{orig_ext}"
        ext = Path(cleaned).suffix.lower()

        if ext in BLOCKED_DANGEROUS_EXTENSIONS:
            raise ValueError(f"Blocked file extension: {ext}")
        if ext not in ALLOWED_EXTENSIONS:
            raise ValueError(f"Unsupported file extension '{ext}'.")

        tenant = meta.get("tenant_id", "default")
        target_reg = self._trash_registry if is_trashed else self._doc_registry
        for other_id, other_meta in target_reg.items():
            if other_id != doc_id and other_meta.get("tenant_id", "default") == tenant:
                if (other_meta.get("filename") or "").lower() == cleaned.lower():
                    raise ValueError(f"A file named '{cleaned}' already exists.")

        if "original_filename" not in meta:
            meta["original_filename"] = meta.get("filename", cleaned)
        meta["filename"] = cleaned
        meta["file_ext"] = ext

        if is_trashed:
            tpath = self._trash_chunks_path(doc_id)
            if tpath.exists():
                try:
                    with tpath.open("rb") as fh:
                        tchunks = pickle.load(fh)
                    for item in tchunks:
                        item["filename"] = cleaned
                        item["file_ext"] = ext
                        section = item.get("section", "General")
                        item["contextual_child_text"] = f"[Document: {cleaned} | Section: {section}]\n{item.get('child_text', '')}"
                    with tpath.open("wb") as fh:
                        pickle.dump(tchunks, fh)
                except Exception:
                    pass
            self._save_bm25_and_registry()
            return meta

        for item in self._bm25_docs:
            if item.get("doc_id") == doc_id:
                item["filename"] = cleaned
                item["file_ext"] = ext
                section = item.get("section", "General")
                item["contextual_child_text"] = f"[Document: {cleaned} | Section: {section}]\n{item.get('child_text', '')}"

        self._qdrant.set_payload(
            collection_name=self._settings.collection_name,
            payload={"filename": cleaned, "file_ext": ext},
            points=models.FilterSelector(
                filter=models.Filter(
                    must=[models.FieldCondition(key="doc_id", match=models.MatchValue(value=doc_id))]
                )
            ),
            wait=True,
        )
        self._rebuild_bm25_index()
        self._save_bm25_and_registry()
        return meta

    def delete_document(
        self,
        doc_id: str,
        docs_dir: Path | None = None,
        permanent: bool = False,
        _skip_rebuild: bool = False,
    ) -> bool:
        from qdrant_client import models

        # Case 1: Deleting from Recently Deleted (always permanent)
        if doc_id in self._trash_registry:
            file_path, _ = self.get_document_file(doc_id, docs_dir=docs_dir or self._settings.docs_dir, include_trash=True)
            if file_path and file_path.exists():
                try:
                    file_path.unlink()
                except Exception as exc:
                    logger.warning("Could not delete file on disk (%s): %s", file_path, exc)
            tpath = self._trash_chunks_path(doc_id)
            if tpath.exists():
                try:
                    tpath.unlink()
                except Exception:
                    pass
            del self._trash_registry[doc_id]
            if not _skip_rebuild:
                self._save_bm25_and_registry()
            return True

        if doc_id not in self._doc_registry:
            return False

        # Resolve physical file before moving/deleting
        file_path, _ = self.get_document_file(doc_id, docs_dir=docs_dir or self._settings.docs_dir, include_trash=False)
        meta = dict(self._doc_registry[doc_id])
        if file_path:
            meta["file_path"] = str(file_path)

        # Remove active search points from Qdrant + BM25 in both soft & permanent delete
        try:
            self._qdrant.delete(
                collection_name=self._settings.collection_name,
                points_selector=models.FilterSelector(
                    filter=models.Filter(
                        must=[models.FieldCondition(key="doc_id", match=models.MatchValue(value=doc_id))]
                    )
                ),
            )
        except Exception as exc:
            logger.warning("Qdrant point delete warning for %s (%s); continuing registry cleanup.", doc_id, exc)

        doc_chunks = [c for c in self._bm25_docs if c.get("doc_id") == doc_id]
        self._bm25_docs = [c for c in self._bm25_docs if c.get("doc_id") != doc_id]
        del self._doc_registry[doc_id]

        if permanent:
            if file_path and file_path.exists():
                try:
                    file_path.unlink()
                except Exception as exc:
                    logger.warning("Could not delete file on disk (%s): %s", file_path, exc)
        else:
            # Soft delete -> store metadata + chunks in Recently Deleted for instant recovery
            meta["deleted_at"] = datetime.now(timezone.utc).isoformat()
            self._trash_registry[doc_id] = meta
            try:
                with self._trash_chunks_path(doc_id).open("wb") as fh:
                    pickle.dump(doc_chunks, fh)
            except Exception as exc:
                logger.warning("Could not cache trashed chunks for %s (%s)", doc_id, exc)

        if not _skip_rebuild:
            self._rebuild_bm25_index()
            self._save_bm25_and_registry()
        return True

    def delete_documents_bulk(
        self,
        doc_ids: list[str],
        docs_dir: Path | None = None,
        permanent: bool = False,
        _skip_rebuild: bool = False,
    ) -> int:
        count = 0
        for did in list(dict.fromkeys(doc_ids)):
            if self.delete_document(did, docs_dir=docs_dir, permanent=permanent, _skip_rebuild=True):
                count += 1
        if count and not _skip_rebuild:
            self._rebuild_bm25_index()
            self._save_bm25_and_registry()
        return count

    def delete_all_active(self, docs_dir: Path | None = None, permanent: bool = False) -> int:
        return self.delete_documents_bulk(list(self._doc_registry.keys()), docs_dir=docs_dir, permanent=permanent)

    def empty_trash(self, docs_dir: Path | None = None) -> int:
        """Permanently delete every document currently inside Recently Deleted."""
        return self.delete_documents_bulk(list(self._trash_registry.keys()), docs_dir=docs_dir, permanent=True)

    def recover_documents_bulk(self, doc_ids: list[str]) -> int:
        count = 0
        for did in list(dict.fromkeys(doc_ids)):
            if self.recover_document(did):
                count += 1
        return count

    def recover_document(self, doc_id: str) -> dict[str, Any] | None:
        from qdrant_client import models

        meta = self._trash_registry.get(doc_id)
        if not meta:
            return None

        meta = dict(meta)
        meta.pop("deleted_at", None)
        tenant = meta.get("tenant_id", "default")

        # Handle filename conflict if another file with the same name was uploaded while in Trash
        active_names = {
            (m.get("filename") or "").lower()
            for m in self._doc_registry.values()
            if m.get("tenant_id", "default") == tenant
        }
        cur_name = meta.get("filename", "recovered.txt")
        if cur_name.lower() in active_names:
            p = Path(cur_name)
            cur_name = f"{p.stem} (recovered){p.suffix}"
            meta["filename"] = cur_name

        tpath = self._trash_chunks_path(doc_id)
        doc_chunks: list[dict[str, Any]] = []
        if tpath.exists():
            try:
                with tpath.open("rb") as fh:
                    doc_chunks = pickle.load(fh)
            except Exception as exc:
                logger.warning("Failed reading trash chunks for %s: %s", doc_id, exc)

        if doc_chunks:
            for item in doc_chunks:
                item["filename"] = cur_name
                section = item.get("section", "General")
                item["contextual_child_text"] = f"[Document: {cur_name} | Section: {section}]\n{item.get('child_text', '')}"
            texts = [c["contextual_child_text"] for c in doc_chunks]
            vectors = self._embed_texts(texts)
            points = [
                models.PointStruct(
                    id=str(uuid.uuid5(uuid.NAMESPACE_DNS, chunk["chunk_id"])),
                    vector=vec,
                    payload=chunk,
                )
                for chunk, vec in zip(doc_chunks, vectors)
            ]
            batch_size = 64
            for start in range(0, len(points), batch_size):
                self._qdrant.upsert(
                    collection_name=self._settings.collection_name,
                    points=points[start : start + batch_size],
                )
            self._bm25_docs.extend(doc_chunks)

        self._doc_registry[doc_id] = meta
        del self._trash_registry[doc_id]
        if tpath.exists():
            try:
                tpath.unlink()
            except Exception:
                pass

        self._rebuild_bm25_index()
        self._save_bm25_and_registry()
        return meta

    def count_accessible_chunks(
        self,
        user_role: str,
        tenant_id: str = "default",
        target_doc_ids: list[str] | None = None,
    ) -> int:
        effective_roles = set(resolve_user_roles(user_role))
        doc_filter = set(target_doc_ids) if target_doc_ids else None
        return sum(
            1
            for item in self._bm25_docs
            if item.get("tenant_id", "default") == tenant_id
            and bool(effective_roles & set(item.get("allowed_roles", ["public"])))
            and (doc_filter is None or item.get("doc_id") in doc_filter)
        )

    def get_overview_chunks(
        self,
        user_role: str = "public",
        tenant_id: str = "default",
        target_doc_ids: list[str] | None = None,
        limit: int = 5,
    ) -> list[RetrievedChunk]:
        """Sample representative chunks across start, middle, and end of each selected document."""
        effective_roles = set(resolve_user_roles(user_role))
        doc_filter = set(target_doc_ids) if target_doc_ids else None

        by_doc: dict[str, list[dict[str, Any]]] = {}
        for item in self._bm25_docs:
            if item.get("tenant_id", "default") != tenant_id:
                continue
            if not (effective_roles & set(item.get("allowed_roles", ["public"]))):
                continue
            if doc_filter is not None and item.get("doc_id") not in doc_filter:
                continue
            by_doc.setdefault(item["doc_id"], []).append(item)

        if not by_doc:
            return []

        per_doc_budget = max(4, limit // max(1, len(by_doc)))
        per_doc_samples: list[list[dict[str, Any]]] = []
        for did in sorted(by_doc.keys()):
            items = sorted(by_doc[did], key=lambda x: int(x.get("chunk_index", 0)))
            dedup_items: list[dict[str, Any]] = []
            seen_p: set[int] = set()
            for it in items:
                h = hash(it.get("parent_text", ""))
                if h not in seen_p:
                    seen_p.add(h)
                    dedup_items.append(it)
            n = len(dedup_items)
            if n <= per_doc_budget:
                per_doc_samples.append(dedup_items)
            else:
                idxs = sorted({round(k * (n - 1) / (per_doc_budget - 1)) for k in range(per_doc_budget)})
                per_doc_samples.append([dedup_items[i] for i in idxs])

        # Round-robin across documents so multi-file queries cover every selected file completely
        max_out = max(limit, min(24, len(per_doc_samples) * per_doc_budget))
        out: list[RetrievedChunk] = []
        round_idx = 0
        while len(out) < max_out:
            added = False
            for doc_list in per_doc_samples:
                if round_idx < len(doc_list):
                    item = doc_list[round_idx]
                    out.append(
                        RetrievedChunk(
                            chunk_id=item["chunk_id"],
                            doc_id=item["doc_id"],
                            filename=item["filename"],
                            section=item["section"],
                            child_text=item["child_text"],
                            parent_text=item["parent_text"],
                            allowed_roles=item.get("allowed_roles", ["public"]),
                            tenant_id=item.get("tenant_id", "default"),
                            rrf_score=1.0,
                            rerank_score=0.9,
                            injection_flagged=item.get("injection_flagged", False),
                        )
                    )
                    added = True
                    if len(out) >= max_out:
                        break
            if not added:
                break
            round_idx += 1
        return out

    def _rerank_scores(self, query: str, texts: list[str]) -> list[float]:
        if not texts:
            return []
        if self._settings.mock_mode:
            q_tokens = set(tokenize_for_bm25(query))
            scores: list[float] = []
            for txt in texts:
                t_tokens = set(tokenize_for_bm25(txt))
                overlap = len(q_tokens & t_tokens)
                denom = max(len(q_tokens), 1)
                scores.append(min(1.0, overlap / denom))
            return scores

        pairs = [[query, txt] for txt in texts]
        raw_scores = self._reranker.predict(pairs, batch_size=16, show_progress_bar=False)
        return [_sigmoid(float(s)) for s in raw_scores]

    def retrieve_and_rerank(
        self,
        query: str,
        user_role: str = "public",
        tenant_id: str = "default",
        top_k: int | None = None,
        target_doc_ids: list[str] | None = None,
    ) -> list[RetrievedChunk]:
        from qdrant_client import models

        effective_roles = resolve_user_roles(user_role)
        effective_set = set(effective_roles)
        doc_filter = set(target_doc_ids) if target_doc_ids else None
        final_k = top_k or self._settings.rerank_top_k

        if not self._bm25_docs:
            return []

        query_vec = self._embed_texts([query])[0]
        must_conditions: list[Any] = [
            models.FieldCondition(key="tenant_id", match=models.MatchValue(value=tenant_id)),
            models.FieldCondition(key="allowed_roles", match=models.MatchAny(any=effective_roles)),
        ]
        if target_doc_ids:
            must_conditions.append(
                models.FieldCondition(key="doc_id", match=models.MatchAny(any=list(target_doc_ids)))
            )

        qdrant_res = self._qdrant.query_points(
            collection_name=self._settings.collection_name,
            query=query_vec,
            query_filter=models.Filter(must=must_conditions),
            limit=self._settings.dense_top_k,
            with_payload=True,
        )

        candidates_by_id: dict[str, dict[str, Any]] = {}
        dense_rank_ids: list[str] = []
        for hit in qdrant_res.points:
            payload = dict(hit.payload or {})
            cid = payload.get("chunk_id")
            if cid:
                candidates_by_id[cid] = payload
                dense_rank_ids.append(cid)

        bm25_rank_ids: list[str] = []
        if self._bm25_index is not None:
            q_tokens = tokenize_for_bm25(query)
            if q_tokens:
                all_scores = self._bm25_index.get_scores(q_tokens)
                scored_indices: list[tuple[int, float]] = []
                for idx, score in enumerate(all_scores):
                    if score <= 0:
                        continue
                    item = self._bm25_docs[idx]
                    if item.get("tenant_id", "default") != tenant_id:
                        continue
                    if not (effective_set & set(item.get("allowed_roles", ["public"]))):
                        continue
                    if doc_filter is not None and item.get("doc_id") not in doc_filter:
                        continue
                    scored_indices.append((idx, float(score)))
                scored_indices.sort(key=lambda x: x[1], reverse=True)
                for idx, _ in scored_indices[: self._settings.bm25_top_k]:
                    item = self._bm25_docs[idx]
                    cid = item["chunk_id"]
                    candidates_by_id[cid] = item
                    bm25_rank_ids.append(cid)

        if not dense_rank_ids and not bm25_rank_ids:
            return []

        fused = reciprocal_rank_fusion([dense_rank_ids, bm25_rank_ids], k=60)[: self._settings.rrf_top_k]
        fused_candidates = [(cid, rrf_score, candidates_by_id[cid]) for cid, rrf_score in fused if cid in candidates_by_id]

        # Deduplicate parent candidates BEFORE cross-encoder reranking and score on rich parent_text!
        unique_candidates: list[tuple[str, float, dict[str, Any]]] = []
        seen_parent_keys: set[str] = set()
        for cid, rrf_score, item in fused_candidates:
            pkey = f"{item['doc_id']}:{hash(item['parent_text'])}"
            if pkey in seen_parent_keys:
                continue
            seen_parent_keys.add(pkey)
            unique_candidates.append((cid, rrf_score, item))

        rerank_inputs = [
            f"[Document: {item['filename']} | Section: {item['section']}]\n{item['parent_text'][:1200]}"
            for _, _, item in unique_candidates
        ]
        rerank_scores = self._rerank_scores(query, rerank_inputs)

        ranked: list[RetrievedChunk] = []
        for (cid, rrf_score, item), r_score in zip(unique_candidates, rerank_scores):
            ranked.append(
                RetrievedChunk(
                    chunk_id=cid,
                    doc_id=item["doc_id"],
                    filename=item["filename"],
                    section=item["section"],
                    child_text=item["child_text"],
                    parent_text=item["parent_text"],
                    allowed_roles=item.get("allowed_roles", ["public"]),
                    tenant_id=item.get("tenant_id", "default"),
                    rrf_score=rrf_score,
                    rerank_score=r_score,
                    injection_flagged=item.get("injection_flagged", False),
                )
            )

        ranked.sort(key=lambda c: c.rerank_score, reverse=True)
        if not ranked:
            return []

        # Multi-document diversity: guarantee relevant hits across multiple docs when close in score
        selected: list[RetrievedChunk] = []
        seen_cids: set[str] = set()
        seen_docs: set[str] = set()
        min_div_score = max(0.05, ranked[0].rerank_score * 0.45)

        for chunk in ranked:
            if chunk.doc_id in seen_docs or chunk.rerank_score < min_div_score:
                continue
            selected.append(chunk)
            seen_cids.add(chunk.chunk_id)
            seen_docs.add(chunk.doc_id)
            if len(selected) >= final_k:
                break

        for chunk in ranked:
            if len(selected) >= final_k:
                break
            if chunk.chunk_id not in seen_cids:
                selected.append(chunk)
                seen_cids.add(chunk.chunk_id)

        # Neighbor chunk expansion: stitch adjacent parent context within the same doc/section if short
        doc_chunks_by_idx: dict[tuple[str, int], str] = {}
        for item in self._bm25_docs:
            did = item.get("doc_id")
            if did in seen_docs and item.get("section") != "Document Overview":
                doc_chunks_by_idx[(did, int(item.get("chunk_index", 0)))] = item.get("parent_text", "")

        enriched: list[RetrievedChunk] = []
        for idx, ch in enumerate(selected):
            parent_text = ch.parent_text
            if idx < 3 and len(parent_text) < 1100 and ch.section != "Document Overview":
                c_idx = int(candidates_by_id.get(ch.chunk_id, {}).get("chunk_index", 0))
                for n_idx in (c_idx - 1, c_idx + 1):
                    neigh = doc_chunks_by_idx.get((ch.doc_id, n_idx), "")
                    if neigh and neigh != ch.parent_text and neigh[:80] not in parent_text:
                        if len(parent_text) + len(neigh) + 2 <= 1850:
                            parent_text = f"{neigh}\n\n{parent_text}" if n_idx < c_idx else f"{parent_text}\n\n{neigh}"
            enriched.append(
                RetrievedChunk(
                    chunk_id=ch.chunk_id,
                    doc_id=ch.doc_id,
                    filename=ch.filename,
                    section=ch.section,
                    child_text=ch.child_text,
                    parent_text=parent_text,
                    allowed_roles=ch.allowed_roles,
                    tenant_id=ch.tenant_id,
                    rrf_score=ch.rrf_score,
                    rerank_score=ch.rerank_score,
                    injection_flagged=ch.injection_flagged,
                )
            )
        return enriched

    def close(self) -> None:
        if self._qdrant is not None:
            try:
                self._qdrant.close()
            except Exception:
                pass
