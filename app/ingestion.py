"""Multi-format layout-aware document ingestion, smart Parent-Child chunking, and security scanning."""

from __future__ import annotations

import hashlib
import ipaddress
import json
import logging
import re
import socket
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

from app.config import ALLOWED_EXTENSIONS, BLOCKED_DANGEROUS_EXTENSIONS, Settings
from app.security import PIIRedactor, PromptInjectionGuard, normalize_allowed_roles

logger = logging.getLogger(__name__)

_CODE_EXTENSIONS = {
    ".py", ".js", ".ts", ".tsx", ".jsx", ".java", ".cpp", ".c", ".go", ".rs", ".sql", ".yaml", ".yml", ".sh"
}
_IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tiff"}
_TABULAR_EXTENSIONS = {".xlsx", ".xls", ".csv"}
_DOCLING_EXTENSIONS = {".pdf"}


@dataclass
class ChunkRecord:
    chunk_id: str
    doc_id: str
    filename: str
    file_ext: str
    section: str
    child_text: str
    parent_text: str
    contextual_child_text: str
    chunk_index: int
    tenant_id: str
    allowed_roles: list[str]
    pii_redacted_count: int = 0
    injection_flagged: bool = False


@dataclass
class IngestedDocument:
    doc_id: str
    filename: str
    file_ext: str
    tenant_id: str
    allowed_roles: list[str]
    chunk_count: int
    pii_redacted_count: int
    injection_flagged_chunks: int
    parser_used: str
    created_at: str
    chunks: list[ChunkRecord] = field(default_factory=list)


def validate_upload_file(filename: str, size_bytes: int, settings: Settings) -> tuple[str, str]:
    safe_name = Path(filename or "upload.txt").name.strip()
    safe_name = re.sub(r"[^A-Za-z0-9._\-\s]", "_", safe_name) or "document.txt"
    ext = Path(safe_name).suffix.lower()

    if ext in BLOCKED_DANGEROUS_EXTENSIONS:
        raise ValueError(f"Blocked potentially unsafe file type: {ext}")
    if ext not in ALLOWED_EXTENSIONS:
        raise ValueError(f"Unsupported file extension '{ext}'.")

    max_bytes = settings.max_file_size_mb * 1024 * 1024
    if size_bytes <= 0:
        raise ValueError("Uploaded file is empty.")
    if size_bytes > max_bytes:
        raise ValueError(f"File exceeds max limit of {settings.max_file_size_mb} MB.")

    return safe_name, ext


def validate_safe_url(url: str) -> str:
    parsed = urlparse(url.strip())
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        raise ValueError("Only valid http:// or https:// URLs are allowed.")

    hostname = parsed.hostname
    if not hostname:
        raise ValueError("Invalid URL hostname.")
    if hostname.lower() in {"localhost", "localhost.localdomain"}:
        raise ValueError("Localhost URLs are blocked for security.")

    try:
        resolved = socket.getaddrinfo(hostname, None)
        for item in resolved:
            ip_str = item[4][0]
            ip_obj = ipaddress.ip_address(ip_str)
            if ip_obj.is_private or ip_obj.is_loopback or ip_obj.is_link_local or ip_obj.is_reserved:
                raise ValueError(f"Blocked private/internal network address: {ip_str}")
    except socket.gaierror as exc:
        raise ValueError(f"Could not resolve URL hostname: {hostname}") from exc

    return parsed.geturl()


class MultiFormatParser:
    """Parses PDF, Office, Images (OCR), Excel/CSV, Code, JSON, Markdown, and Web URLs."""

    def __init__(self, vlm_model_id: str = "HuggingFaceTB/SmolVLM-500M-Instruct", mock_mode: bool = False) -> None:
        self._docling_converter = None
        self._rapid_ocr = None
        self._vlm_model_id = vlm_model_id
        self._mock_mode = mock_mode
        self._vlm_processor = None
        self._vlm_model = None

    def _ocr_pil_image(self, img: Any) -> list[str]:
        try:
            import numpy as np
            from PIL import Image, ImageOps

            rgb = ImageOps.exif_transpose(img).convert("RGB")
            # Upscale low-res screenshots/documents for significantly sharper OCR
            if rgb.width < 1000:
                scale = min(2.0, 1200.0 / max(rgb.width, 1))
                rgb = rgb.resize((int(rgb.width * scale), int(rgb.height * scale)), Image.Resampling.LANCZOS)

            ocr = self._get_rapid_ocr()
            raw = ocr(np.array(rgb))
            lines: list[str] = []
            if hasattr(raw, "txts") and raw.txts:
                lines = [str(t).strip() for t in raw.txts if str(t).strip()]
            elif isinstance(raw, tuple) and raw[0]:
                lines = [str(item[1]).strip() for item in raw[0] if len(item) >= 2 and item[1]]
            elif isinstance(raw, list):
                lines = [str(item[1]).strip() for item in raw if len(item) >= 2 and item[1]]
            return lines
        except Exception as exc:
            logger.warning("RapidOCR skipped (%s).", exc)
            return []

    def _describe_pil_with_vlm(self, img: Any, label: str = "image") -> str:
        if self._mock_mode or not self._vlm_model_id:
            return ""
        try:
            import gc
            import torch
            from transformers import AutoModelForImageTextToText, AutoProcessor

            if self._vlm_processor is None or self._vlm_model is None:
                logger.info("Loading lightweight Vision model (%s)...", self._vlm_model_id)
                self._vlm_processor = AutoProcessor.from_pretrained(self._vlm_model_id)
                self._vlm_model = AutoModelForImageTextToText.from_pretrained(
                    self._vlm_model_id,
                    dtype=torch.float16 if torch.cuda.is_available() else torch.float32,
                    low_cpu_mem_usage=True,
                )
                self._vlm_model.eval()

            rgb = img.convert("RGB")
            rgb.thumbnail((1024, 1024))

            device = "cuda" if torch.cuda.is_available() else "cpu"
            self._vlm_model.to(device)

            messages = [
                {
                    "role": "user",
                    "content": [
                        {"type": "image"},
                        {
                            "type": "text",
                            "text": (
                                "Analyze this image thoroughly. Describe all visible objects, subjects, scenes, "
                                "diagrams, UI elements, charts, colors, layout, and transcribe any visible text or labels accurately."
                            ),
                        },
                    ],
                }
            ]
            prompt = self._vlm_processor.apply_chat_template(
                messages, tokenize=False, add_generation_prompt=True
            )
            inputs = self._vlm_processor(text=[prompt], images=[rgb], return_tensors="pt").to(device)
            input_len = inputs["input_ids"].shape[1]

            with torch.no_grad():
                generated_ids = self._vlm_model.generate(
                    **inputs,
                    max_new_tokens=320,
                    do_sample=False,
                )

            out_tokens = generated_ids[:, input_len:]
            caption = self._vlm_processor.batch_decode(
                out_tokens, skip_special_tokens=True, clean_up_tokenization_spaces=False
            )[0].strip()

            if device == "cuda":
                self._vlm_model.to("cpu")
                torch.cuda.empty_cache()
            gc.collect()
            return caption
        except Exception as exc:
            logger.warning("Vision captioning skipped on %s (%s)", label, exc)
            return ""

    def _describe_image_with_vlm(self, file_path: Path) -> str:
        if self._mock_mode or not self._vlm_model_id:
            return ""
        try:
            from PIL import Image, ImageOps

            with Image.open(file_path) as im:
                return self._describe_pil_with_vlm(ImageOps.exif_transpose(im), label=file_path.name)
        except Exception as exc:
            logger.warning("Could not open image %s for VLM (%s)", file_path.name, exc)
            return ""

    def _get_docling_converter(self) -> Any:
        if self._docling_converter is not None:
            return self._docling_converter
        import os
        from docling.datamodel.accelerator_options import AcceleratorDevice, AcceleratorOptions
        from docling.datamodel.base_models import InputFormat
        from docling.datamodel.pipeline_options import PdfPipelineOptions, RapidOcrOptions
        from docling.document_converter import DocumentConverter, PdfFormatOption

        artifacts = os.getenv("DOCLING_ARTIFACTS_PATH")
        if artifacts and Path(artifacts).exists():
            pipeline_options = PdfPipelineOptions(artifacts_path=artifacts)
        else:
            pipeline_options = PdfPipelineOptions()
        pipeline_options.accelerator_options = AcceleratorOptions(
            num_threads=4,
            device=AcceleratorDevice.CPU,
        )
        pipeline_options.do_ocr = True
        pipeline_options.do_table_structure = True
        pipeline_options.ocr_options = RapidOcrOptions()

        self._docling_converter = DocumentConverter(
            format_options={
                InputFormat.PDF: PdfFormatOption(pipeline_options=pipeline_options)
            }
        )
        return self._docling_converter

    def _get_rapid_ocr(self) -> Any:
        if self._rapid_ocr is None:
            try:
                from rapidocr import RapidOCR
                self._rapid_ocr = RapidOCR()
            except ImportError:
                from rapidocr_onnxruntime import RapidOCR
                self._rapid_ocr = RapidOCR()
        return self._rapid_ocr

    def parse_file(self, file_path: Path) -> tuple[str, str]:
        ext = file_path.suffix.lower()

        if ext in _TABULAR_EXTENSIONS:
            return self._parse_tabular(file_path, ext), "pandas_table_md"

        if ext in _IMAGE_EXTENSIONS:
            return self._parse_image(file_path)

        if ext in _DOCLING_EXTENSIONS:
            try:
                converter = self._get_docling_converter()
                result = converter.convert(str(file_path))
                md = result.document.export_to_markdown()
                if md and md.strip():
                    return md, "docling"
            except Exception as exc:
                logger.warning("Docling failed on %s (%s); using fallback parser.", file_path.name, exc)
            return self._parse_office_fallback(file_path, ext)

        if ext == ".json":
            return self._parse_json(file_path), "json_formatter"

        if ext in _CODE_EXTENSIONS:
            raw = file_path.read_text(encoding="utf-8", errors="replace")
            lang = ext.lstrip(".")
            return f"## Code File: {file_path.name}\n```{lang}\n{raw}\n```", "code_loader"

        text = file_path.read_text(encoding="utf-8", errors="replace")
        return text, "text_loader"

    def parse_url(self, url: str) -> tuple[str, str, str]:
        import httpx
        from bs4 import BeautifulSoup

        safe_url = validate_safe_url(url)
        with httpx.Client(timeout=20.0, follow_redirects=True) as client:
            resp = client.get(safe_url, headers={"User-Agent": "EnterpriseRAGBot/1.0"})
            resp.raise_for_status()
            html = resp.text

        soup = BeautifulSoup(html, "lxml")
        title = soup.title.string.strip() if soup.title and soup.title.string else urlparse(safe_url).netloc
        for tag in soup(["script", "style", "noscript", "nav", "footer", "aside"]):
            tag.decompose()

        lines: list[str] = [f"# {title}", f"Source URL: {safe_url}", ""]
        for el in soup.find_all(["h1", "h2", "h3", "p", "li", "pre", "table"]):
            txt = el.get_text(" ", strip=True)
            if not txt:
                continue
            if el.name == "h1":
                lines.append(f"\n# {txt}")
            elif el.name == "h2":
                lines.append(f"\n## {txt}")
            elif el.name == "h3":
                lines.append(f"\n### {txt}")
            elif el.name == "li":
                lines.append(f"- {txt}")
            else:
                lines.append(txt)

        safe_title = re.sub(r"[^A-Za-z0-9._\-]", "_", title)[:60] or "webpage"
        return "\n".join(lines), f"{safe_title}.html", "web_bs4"

    def _parse_image(self, file_path: Path) -> tuple[str, str]:
        img_info = ""
        ocr_lines: list[str] = []
        vlm_caption = ""
        try:
            from PIL import Image, ImageOps

            with Image.open(file_path) as raw_im:
                im = ImageOps.exif_transpose(raw_im)
                img_info = f"{im.width}x{im.height} px, {raw_im.format or file_path.suffix.lstrip('.').upper()}"
                ocr_lines = self._ocr_pil_image(im)
                vlm_caption = self._describe_pil_with_vlm(im, label=file_path.name)
        except Exception as exc:
            logger.warning("Image parse warning on %s (%s).", file_path.name, exc)

        sections: list[str] = []
        header = f"## Image File: {file_path.name}" + (f" ({img_info})" if img_info else "")
        sections.append(header)

        if vlm_caption:
            sections.append(f"### Visual Description\n{vlm_caption}")
        if ocr_lines:
            sections.append("### Extracted Text (OCR)\n" + "\n".join(ocr_lines))

        if not vlm_caption and not ocr_lines:
            try:
                converter = self._get_docling_converter()
                result = converter.convert(str(file_path))
                md = (result.document.export_to_markdown() or "").strip()
                if md:
                    sections.append(f"### Document OCR\n{md}")
            except Exception as exc:
                logger.warning("Docling image fallback skipped on %s (%s).", file_path.name, exc)

        if len(sections) == 1:
            sections.append(f"Uploaded image file ({img_info or 'image'}), no embedded text detected.")

        parser_name = "smolvlm+rapidocr" if (vlm_caption and ocr_lines) else ("smolvlm" if vlm_caption else ("rapidocr" if ocr_lines else "image_metadata"))
        return "\n\n".join(sections), parser_name

    def _parse_tabular(self, file_path: Path, ext: str) -> str:
        import pandas as pd

        sections: list[str] = []
        if ext == ".csv":
            sheets = {"CSV_Data": pd.read_csv(file_path)}
        else:
            xl = pd.ExcelFile(file_path)
            sheets = {name: xl.parse(name) for name in xl.sheet_names}

        for sheet_name, df in sheets.items():
            if df.empty:
                continue
            df = df.fillna("")
            headers = [str(col).strip() for col in df.columns]
            header_row = "| " + " | ".join(headers) + " |"
            sep_row = "| " + " | ".join("---" for _ in headers) + " |"

            batch_size = 20
            for start in range(0, len(df), batch_size):
                batch = df.iloc[start : start + batch_size]
                rows_md = []
                for _, row in batch.iterrows():
                    vals = [str(v).replace("\n", " ").replace("|", "/") for v in row.tolist()]
                    rows_md.append("| " + " | ".join(vals) + " |")
                sections.append(
                    f"## Sheet: {sheet_name} (Rows {start + 1}-{start + len(batch)})\n"
                    + "\n".join([header_row, sep_row, *rows_md])
                )

        return "\n\n".join(sections) if sections else f"Empty tabular file: {file_path.name}"

    def _parse_json(self, file_path: Path) -> str:
        raw = file_path.read_text(encoding="utf-8", errors="replace")
        try:
            obj = json.loads(raw)
            pretty = json.dumps(obj, indent=2, ensure_ascii=False)
            return f"## JSON Document: {file_path.name}\n```json\n{pretty}\n```"
        except json.JSONDecodeError:
            return raw

    def _parse_office_fallback(self, file_path: Path, ext: str) -> tuple[str, str]:
        if ext == ".pdf":
            import pdfplumber

            pages: list[str] = []
            ocr_pages = 0
            with pdfplumber.open(file_path) as pdf:
                for idx, page in enumerate(pdf.pages, start=1):
                    text = (page.extract_text() or "").strip()
                    tables = page.extract_tables() or []
                    table_mds = []
                    for tbl in tables:
                        if not tbl or not tbl[0]:
                            continue
                        hdr = "| " + " | ".join(str(c or "") for c in tbl[0]) + " |"
                        sep = "| " + " | ".join("---" for _ in tbl[0]) + " |"
                        body = "\n".join(
                            "| " + " | ".join(str(c or "").replace("\n", " ") for c in r) + " |"
                            for r in tbl[1:]
                        )
                        table_mds.append(f"{hdr}\n{sep}\n{body}")

                    ocr_extra = ""
                    vlm_extra = ""
                    # Per-page OCR fallback for scanned PDFs or image-rich pages
                    if len(text) < 40 or getattr(page, "images", None):
                        try:
                            rendered = page.to_image(resolution=180).original
                            ocr_lines = self._ocr_pil_image(rendered)
                            if ocr_lines:
                                ocr_pages += 1
                                joined_ocr = "\n".join(ocr_lines)
                                if len(text) < 40:
                                    text = joined_ocr
                                elif joined_ocr[:60] not in text:
                                    ocr_extra = f"\n\n### Page {idx} Image OCR\n{joined_ocr}"
                            elif len(text) < 25 and not self._mock_mode:
                                cap = self._describe_pil_with_vlm(rendered, label=f"{file_path.name}#p{idx}")
                                if cap:
                                    ocr_pages += 1
                                    vlm_extra = f"\n\n### Page {idx} Visual Analysis\n{cap}"
                        except Exception as exc:
                            logger.warning("PDF page %d OCR fallback skipped (%s)", idx, exc)

                    combined = f"## Page {idx}\n{text}\n" + "\n\n".join(table_mds) + ocr_extra + vlm_extra
                    if combined.strip():
                        pages.append(combined.strip())
            parser_tag = "pdfplumber+ocr" if ocr_pages else "pdfplumber_fallback"
            return "\n\n".join(pages), parser_tag

        if ext == ".docx":
            import io
            from PIL import Image
            from docx import Document
            from docx.oxml.table import CT_Tbl
            from docx.oxml.text.paragraph import CT_P
            from docx.table import Table
            from docx.text.paragraph import Paragraph

            doc = Document(str(file_path))
            parts: list[str] = []

            # Preserve exact reading order of paragraphs and tables
            for child in doc.element.body.iterchildren():
                if isinstance(child, CT_P):
                    p = Paragraph(child, doc)
                    txt = p.text.strip()
                    if not txt:
                        continue
                    style = (p.style.name or "").lower() if p.style else ""
                    if "heading 1" in style or style == "title":
                        parts.append(f"# {txt}")
                    elif "heading 2" in style:
                        parts.append(f"## {txt}")
                    elif "heading" in style or "subtitle" in style:
                        parts.append(f"### {txt}")
                    else:
                        parts.append(txt)
                elif isinstance(child, CT_Tbl):
                    tbl = Table(child, doc)
                    rows = [[c.text.strip().replace("\n", " ") for c in row.cells] for row in tbl.rows]
                    if rows:
                        hdr = "| " + " | ".join(rows[0]) + " |"
                        sep = "| " + " | ".join("---" for _ in rows[0]) + " |"
                        body = "\n".join("| " + " | ".join(r) + " |" for r in rows[1:])
                        parts.append(f"{hdr}\n{sep}\n{body}" if body else f"{hdr}\n{sep}")

            # Extract text inside Word Text Boxes (w:txbxContent) often used in resumes & templates
            seen_texts = set(parts)
            txbx_lines: list[str] = []
            w_ns = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
            for txbx in doc.element.body.findall(f".//{w_ns}txbxContent"):
                for p_el in txbx.findall(f".//{w_ns}p"):
                    txt = "".join((t.text or "") for t in p_el.findall(f".//{w_ns}t")).strip()
                    if txt and txt not in seen_texts:
                        seen_texts.add(txt)
                        txbx_lines.append(txt)
            if txbx_lines:
                parts.append("### Additional Text Box Content\n" + "\n".join(txbx_lines))

            # Extract embedded DOCX images (screenshots/diagrams) up to 5 meaningful images
            img_idx = 0
            for rel in doc.part.related_parts.values():
                ct = getattr(rel, "content_type", "") or ""
                if ct.startswith("image/") and len(getattr(rel, "blob", b"") or b"") > 4096:
                    img_idx += 1
                    if img_idx > 5:
                        break
                    try:
                        pil_img = Image.open(io.BytesIO(rel.blob))
                        lines = self._ocr_pil_image(pil_img)
                        if lines:
                            parts.append(f"### Embedded Image {img_idx} (OCR)\n" + "\n".join(lines))
                        elif not self._mock_mode:
                            cap = self._describe_pil_with_vlm(pil_img, label=f"{file_path.name}#img{img_idx}")
                            if cap:
                                parts.append(f"### Embedded Image {img_idx} (Visual)\n{cap}")
                    except Exception:
                        continue

            return "\n\n".join(parts), "python_docx_ordered"

        if ext == ".pptx":
            import io
            from PIL import Image
            from pptx import Presentation
            from pptx.enum.shapes import MSO_SHAPE_TYPE

            prs = Presentation(str(file_path))
            slides_md: list[str] = []
            vlm_img_count = 0
            for idx, slide in enumerate(prs.slides, start=1):
                lines = [f"## Slide {idx}"]
                for shape in slide.shapes:
                    if hasattr(shape, "text") and shape.text.strip():
                        lines.append(shape.text.strip())
                    if getattr(shape, "has_table", False):
                        rows = [[c.text.strip().replace("\n", " ") for c in row.cells] for row in shape.table.rows]
                        if rows:
                            hdr = "| " + " | ".join(rows[0]) + " |"
                            sep = "| " + " | ".join("---" for _ in rows[0]) + " |"
                            body = "\n".join("| " + " | ".join(r) + " |" for r in rows[1:])
                            lines.append(f"{hdr}\n{sep}\n{body}" if body else f"{hdr}\n{sep}")
                    if shape.shape_type == MSO_SHAPE_TYPE.PICTURE and len(getattr(shape.image, "blob", b"") or b"") > 4096:
                        try:
                            pil_img = Image.open(io.BytesIO(shape.image.blob))
                            ocr_lines = self._ocr_pil_image(pil_img)
                            if ocr_lines:
                                lines.append("### Slide Image OCR\n" + "\n".join(ocr_lines))
                            elif not self._mock_mode and vlm_img_count < 4:
                                vlm_img_count += 1
                                cap = self._describe_pil_with_vlm(pil_img, label=f"{file_path.name}#s{idx}")
                                if cap:
                                    lines.append(f"### Slide Image Visual\n{cap}")
                        except Exception:
                            pass
                if slide.has_notes_slide and slide.notes_slide.notes_text_frame:
                    notes = slide.notes_slide.notes_text_frame.text.strip()
                    if notes:
                        lines.append(f"**Speaker Notes:** {notes}")
                slides_md.append("\n\n".join(lines))
            return "\n\n".join(slides_md), "python_pptx_rich"

        if ext in {".html", ".htm"}:
            from bs4 import BeautifulSoup

            raw_html = file_path.read_text(encoding="utf-8", errors="replace")
            soup = BeautifulSoup(raw_html, "lxml")
            for tag in soup(["script", "style", "noscript", "nav", "footer"]):
                tag.decompose()
            parts: list[str] = []
            for el in soup.find_all(["h1", "h2", "h3", "p", "li", "pre", "table"]):
                if el.name == "table":
                    rows = []
                    for tr in el.find_all("tr"):
                        cells = [td.get_text(" ", strip=True).replace("|", "/") for td in tr.find_all(["th", "td"])]
                        if cells:
                            rows.append(cells)
                    if rows:
                        ncols = max(len(r) for r in rows)
                        hdr = rows[0] + [""] * (ncols - len(rows[0]))
                        parts.append("| " + " | ".join(hdr) + " |")
                        parts.append("| " + " | ".join("---" for _ in hdr) + " |")
                        for r in rows[1:]:
                            padded = r + [""] * (ncols - len(r))
                            parts.append("| " + " | ".join(padded) + " |")
                    continue
                txt = el.get_text(" ", strip=True)
                if not txt:
                    continue
                if el.name == "h1":
                    parts.append(f"\n# {txt}")
                elif el.name == "h2":
                    parts.append(f"\n## {txt}")
                elif el.name == "h3":
                    parts.append(f"\n### {txt}")
                elif el.name == "li":
                    parts.append(f"- {txt}")
                else:
                    parts.append(txt)
            return "\n".join(parts) or soup.get_text("\n", strip=True), "bs4_rich"

        return file_path.read_text(encoding="utf-8", errors="replace"), "raw_text_fallback"


def extract_table_titles(text: str) -> list[str]:
    """Detect Markdown tables across the document and pair each with its nearest preceding title."""
    lines = (text or "").splitlines()
    titles: list[str] = []
    sep_re = re.compile(r"^\s*\|?(?:\s*:?-{3,}:?\s*\|)+\s*:?-{0,}:?\s*$")
    clean_prefix_re = re.compile(r"^[#*\-\s`]+")
    last_heading = ""
    i = 0
    n = len(lines)

    while i < n:
        line = lines[i].strip()
        is_table_start = (
            i + 1 < n
            and "|" in line
            and "|" in lines[i + 1]
            and bool(sep_re.match(lines[i + 1].strip()))
        )
        if is_table_start:
            # Consume entire contiguous table block
            hdr_cells = [c.strip() for c in line.strip("|").split("|") if c.strip()]
            fallback = " / ".join(hdr_cells[:3]) if hdr_cells else f"Table {len(titles) + 1}"
            titles.append(last_heading or fallback)
            i += 2
            while i < n and lines[i].strip().startswith("|"):
                i += 1
            continue

        if line and not line.startswith("|") and not line.startswith("```"):
            candidate = clean_prefix_re.sub("", line).rstrip("*` ").strip()
            is_md_heading = line.startswith("#")
            is_numbered_heading = bool(re.match(r"^\d{1,2}[\.\)]\s+\S+", candidate))
            is_short_caption = len(candidate) <= 110 and not candidate.endswith(".")
            if candidate and (is_md_heading or is_numbered_heading or is_short_caption):
                last_heading = candidate[:120]
        i += 1

    return titles


def split_markdown_sections(text: str, min_section_chars: int = 350, max_merge_chars: int = 1200) -> list[tuple[str, str]]:
    lines = text.splitlines()
    raw_sections: list[tuple[str, str]] = []
    current_title = "General"
    current_lines: list[str] = []

    md_heading_re = re.compile(r"^(#{1,4})\s+(.+)$")
    num_heading_re = re.compile(r"^(?:\*\*)?(\d{1,2}\.\s+[A-Z0-9][^\n|]{2,110})(?:\*\*)?$")
    numbered_title_re = re.compile(r"^\d{1,2}[\.\)]\s+")

    for line in lines:
        stripped = line.strip()
        m_md = md_heading_re.match(stripped)
        m_num = None if m_md else num_heading_re.match(stripped)
        if m_md or m_num:
            body_txt = "\n".join(current_lines).strip()
            if body_txt:
                raw_sections.append((current_title, body_txt))
            raw_title = m_md.group(2) if m_md else m_num.group(1)
            current_title = raw_title.strip("*` ").strip()[:120]
            current_lines = [line]
        else:
            current_lines.append(line)

    tail_txt = "\n".join(current_lines).strip()
    if tail_txt:
        raw_sections.append((current_title, tail_txt))

    if not raw_sections and text.strip():
        return [("General", text.strip())]

    # Merge tiny consecutive non-numbered sections so short bullets keep context,
    # while keeping distinct numbered sections/tables separate.
    merged: list[tuple[str, str]] = []
    for title, body in raw_sections:
        prev_is_num = bool(merged and numbered_title_re.match(merged[-1][0]))
        curr_is_num = bool(numbered_title_re.match(title))
        if (
            merged
            and not (prev_is_num and curr_is_num)
            and (len(merged[-1][1]) < min_section_chars or len(body) < min_section_chars)
            and (len(merged[-1][1]) + len(body) + 2 <= max_merge_chars)
        ):
            prev_title, prev_body = merged[-1]
            combined_title = prev_title if title in prev_title else f"{prev_title} / {title}"[:120]
            merged[-1] = (combined_title, f"{prev_body}\n\n{body}")
        else:
            merged.append((title, body))
    return merged


def _find_active_md_table_header(text: str, pos: int) -> str:
    """If splitting mid-Markdown table, find its 2-line '| col |' + '| --- |' header to repeat."""
    prefix = text[:pos]
    lines = prefix.splitlines()
    for i in range(len(lines) - 1, 0, -1):
        line_s = lines[i].strip()
        if not line_s.startswith("|"):
            # Reached above current table without finding a header
            return ""
        if re.match(r"^\|\s*:?-{2,}", line_s) and i - 1 >= 0 and lines[i - 1].strip().startswith("|"):
            return f"{lines[i - 1].strip()}\n{line_s}"
    return ""


def sliding_window_split(text: str, max_chars: int, overlap: int) -> list[str]:
    cleaned = text.strip()
    if not cleaned:
        return []
    if len(cleaned) <= max_chars:
        return [cleaned]

    chunks: list[str] = []
    start = 0
    text_len = len(cleaned)
    pending_table_hdr = ""

    while start < text_len:
        end = min(start + max_chars, text_len)
        if end < text_len:
            for sep in ("\n\n", "\n", ". ", " "):
                split_pos = cleaned.rfind(sep, start + max_chars // 2, end)
                if split_pos != -1:
                    end = split_pos + len(sep)
                    break

        piece = cleaned[start:end].strip()
        if piece:
            if pending_table_hdr and piece.startswith("|") and not piece.startswith(pending_table_hdr):
                piece = f"{pending_table_hdr}\n{piece}"
            chunks.append(piece)

        if end >= text_len:
            break

        next_start = max(start + 1, end - overlap)
        # Re-align continuation start onto a clean line boundary if inside a Markdown table
        if next_start < text_len and cleaned[next_start] != "\n":
            nl = cleaned.find("\n", next_start, end)
            if nl != -1 and nl + 1 < text_len and cleaned[nl + 1 :].lstrip().startswith("|"):
                next_start = nl + 1
        pending_table_hdr = _find_active_md_table_header(cleaned, next_start)
        start = next_start

    return chunks


_CHUNK_GUARD_TRIGGER_RE = re.compile(
    r"(?i)\b(?:ignore|disregard|override|bypass|system\s+prompt|developer\s+prompt|hidden\s+instructions?|jailbreak|exfiltrate|unrestricted)\b"
)


class IngestionPipeline:
    """Orchestrates validation, parsing, PII redaction, injection scanning, and Parent-Child chunking."""

    def __init__(
        self,
        settings: Settings,
        pii_redactor: PIIRedactor,
        injection_guard: PromptInjectionGuard,
    ) -> None:
        self._settings = settings
        self._pii_redactor = pii_redactor
        self._injection_guard = injection_guard
        self._parser = MultiFormatParser(
            vlm_model_id=settings.vlm_model_id,
            mock_mode=settings.mock_mode,
        )

    def process_file(
        self,
        file_path: Path,
        filename: str,
        allowed_roles: list[str] | str | None = None,
        tenant_id: str = "default",
    ) -> IngestedDocument:
        raw_text, parser_used = self._parser.parse_file(file_path)
        return self._build_chunks(
            raw_text=raw_text,
            filename=filename,
            file_ext=Path(filename).suffix.lower() or ".txt",
            parser_used=parser_used,
            allowed_roles=allowed_roles,
            tenant_id=tenant_id,
        )

    def process_url(
        self,
        url: str,
        allowed_roles: list[str] | str | None = None,
        tenant_id: str = "default",
    ) -> IngestedDocument:
        raw_text, filename, parser_used = self._parser.parse_url(url)
        return self._build_chunks(
            raw_text=raw_text,
            filename=filename,
            file_ext=".html",
            parser_used=parser_used,
            allowed_roles=allowed_roles,
            tenant_id=tenant_id,
        )

    def _build_chunks(
        self,
        raw_text: str,
        filename: str,
        file_ext: str,
        parser_used: str,
        allowed_roles: list[str] | str | None,
        tenant_id: str,
    ) -> IngestedDocument:
        if not raw_text or not raw_text.strip():
            raise ValueError(f"No readable text could be extracted from {filename}.")

        roles = normalize_allowed_roles(allowed_roles)
        doc_id = f"doc_{uuid.uuid4().hex[:12]}"
        sections = split_markdown_sections(raw_text)

        chunk_records: list[ChunkRecord] = []
        total_pii = 0
        flagged_count = 0
        idx = 1

        # Add a structured Document Overview chunk (chunk_index=0) when multi-section/long doc
        if len(raw_text) > 800 or len(sections) > 2:
            table_titles = extract_table_titles(raw_text)
            section_lines = "\n".join(f"- {s_title}" for s_title, _ in sections[:30])
            table_summary = (
                f"Total Tables Detected in File: {len(table_titles)}\n"
                + "\n".join(f"Table {t_i}: {t_title}" for t_i, t_title in enumerate(table_titles, start=1))
                if table_titles
                else "Total Tables Detected in File: 0"
            )
            prose_lines = [
                ln.strip()
                for ln in raw_text.splitlines()
                if ln.strip() and not ln.strip().startswith("|")
            ]
            prose_preview = " ".join(prose_lines)[:420].strip()
            overview_body = (
                f"Document Structure & Summary for {filename}\n"
                f"[Navigation summary only — not a table or content section itself.]\n\n"
                f"{table_summary}\n\n"
                f"Total Sections ({len(sections)}):\n{section_lines}\n\n"
                f"Opening Prose Excerpt: {prose_preview}"
            )
            ov_safe = self._pii_redactor.redact(overview_body).text
            ov_child = ov_safe[: self._settings.child_chunk_chars]
            ov_hash = hashlib.sha1(f"{doc_id}:0:overview".encode("utf-8")).hexdigest()[:16]
            chunk_records.append(
                ChunkRecord(
                    chunk_id=ov_hash,
                    doc_id=doc_id,
                    filename=filename,
                    file_ext=file_ext,
                    section="Document Overview",
                    child_text=ov_child,
                    parent_text=ov_safe,
                    contextual_child_text=f"[Document: {filename} | Section: Document Overview]\n{ov_child}",
                    chunk_index=0,
                    tenant_id=tenant_id,
                    allowed_roles=roles,
                    pii_redacted_count=0,
                    injection_flagged=False,
                )
            )

        for section_title, section_body in sections:
            parent_pieces = sliding_window_split(
                section_body,
                self._settings.parent_chunk_chars,
                self._settings.parent_overlap_chars,
            )
            for parent_raw in parent_pieces:
                pii_parent = self._pii_redactor.redact(parent_raw)
                total_pii += pii_parent.redacted_count
                parent_safe = pii_parent.text

                inj_check = (
                    self._injection_guard.scan(parent_safe)
                    if _CHUNK_GUARD_TRIGGER_RE.search(parent_safe)
                    else None
                )
                is_inj_flagged = bool(inj_check and not inj_check.is_safe)
                if is_inj_flagged:
                    flagged_count += 1

                child_pieces = sliding_window_split(
                    parent_safe,
                    self._settings.child_chunk_chars,
                    self._settings.child_overlap_chars,
                )
                for child_text in child_pieces:
                    contextual_header = f"[Document: {filename} | Section: {section_title}]"
                    contextual_child = f"{contextual_header}\n{child_text}"
                    chunk_hash = hashlib.sha1(f"{doc_id}:{idx}:{child_text}".encode("utf-8")).hexdigest()[:16]
                    chunk_records.append(
                        ChunkRecord(
                            chunk_id=chunk_hash,
                            doc_id=doc_id,
                            filename=filename,
                            file_ext=file_ext,
                            section=section_title,
                            child_text=child_text,
                            parent_text=parent_safe,
                            contextual_child_text=contextual_child,
                            chunk_index=idx,
                            tenant_id=tenant_id,
                            allowed_roles=roles,
                            pii_redacted_count=pii_parent.redacted_count,
                            injection_flagged=is_inj_flagged,
                        )
                    )
                    idx += 1

        return IngestedDocument(
            doc_id=doc_id,
            filename=filename,
            file_ext=file_ext,
            tenant_id=tenant_id,
            allowed_roles=roles,
            chunk_count=len(chunk_records),
            pii_redacted_count=total_pii,
            injection_flagged_chunks=flagged_count,
            parser_used=parser_used,
            created_at=datetime.now(timezone.utc).isoformat(),
            chunks=chunk_records,
        )
