import * as pdfjsLib from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import mammoth from "mammoth";
import * as XLSX from "xlsx";
import JSZip from "jszip";
import { redactSensitiveText } from "./security";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const CODE_EXTS = new Set([
  ".py", ".js", ".ts", ".tsx", ".jsx", ".java", ".cpp", ".c", ".go", ".rs", ".sql", ".yaml", ".yml", ".sh", ".json", ".css",
]);
const IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp", ".bmp", ".gif"]);
const TEXT_EXTS = new Set([".txt", ".md", ".html", ".htm", ...CODE_EXTS]);
const ALLOWED_EXTS = new Set([
  ".pdf", ".docx", ".pptx", ".xlsx", ".xls", ".csv", ...IMAGE_EXTS, ...TEXT_EXTS,
]);
const BLOCKED_EXTS = new Set([".exe", ".bat", ".cmd", ".msi", ".ps1", ".vbs", ".docm", ".xlsm", ".pptm", ".dll", ".so"]);

export function getExtension(filename = "") {
  const idx = filename.lastIndexOf(".");
  return idx >= 0 ? filename.slice(idx).toLowerCase() : "";
}

export function validateUploadFile(file, maxSizeMb = 50) {
  const ext = getExtension(file.name);
  if (BLOCKED_EXTS.has(ext)) {
    throw new Error(`Blocked file type '${ext}' for security reasons.`);
  }
  if (!ALLOWED_EXTS.has(ext)) {
    throw new Error(`Unsupported file type '${ext}'.`);
  }
  if (file.size > maxSizeMb * 1024 * 1024) {
    throw new Error(`File exceeds ${maxSizeMb} MB limit.`);
  }
  return ext;
}

function escapeHtml(s = "") {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function chunkSectionText(docId, filename, section, text, startIndex = 0, chunkChars = 1100, overlap = 180) {
  const clean = redactSensitiveText((text || "").trim(), false).text;
  if (!clean) return [];
  const chunks = [];
  let pos = 0;
  let idx = startIndex;
  while (pos < clean.length) {
    let end = Math.min(clean.length, pos + chunkChars);
    if (end < clean.length) {
      const nl = clean.lastIndexOf("\n", end);
      const sp = clean.lastIndexOf(" ", end);
      if (nl > pos + 350) end = nl;
      else if (sp > pos + 350) end = sp;
    }
    const piece = clean.slice(pos, end).trim();
    if (piece) {
      chunks.push({
        chunk_id: `${docId}_c${idx}`,
        doc_id: docId,
        filename,
        section: section || "Body",
        parent_text: piece,
        embedding: null,
      });
      idx += 1;
    }
    if (end >= clean.length) break;
    pos = Math.max(pos + 1, end - overlap);
  }
  return chunks;
}

export async function fileToResizedJpegDataUrl(blob, maxDim = 896) {
  try {
    const bmp = await createImageBitmap(blob);
    const scale = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * scale));
    const h = Math.max(1, Math.round(bmp.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close?.();
    return canvas.toDataURL("image/jpeg", 0.82);
  } catch {
    return await new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        try {
          const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
          const w = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
          const h = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          canvas.getContext("2d").drawImage(img, 0, 0, w, h);
          URL.revokeObjectURL(url);
          resolve(canvas.toDataURL("image/jpeg", 0.82));
        } catch (err) {
          URL.revokeObjectURL(url);
          reject(err);
        }
      };
      img.onerror = (err) => {
        URL.revokeObjectURL(url);
        reject(err);
      };
      img.src = url;
    });
  }
}

export function buildChunksFromSections(docId, filename, ext, sections) {
  const overviewLines = [
    `Document Title: ${filename}`,
    `File Type: ${ext} | Sections Detected: ${sections.length}`,
    "Section Highlights:",
    ...sections.slice(0, 12).map((s) => `- ${s.section}: ${s.text.slice(0, 160).replace(/\s+/g, " ")}`),
  ];
  const chunks = [
    {
      chunk_id: `${docId}_overview`,
      doc_id: docId,
      filename,
      section: "Document Overview",
      parent_text: overviewLines.join("\n"),
      embedding: null,
    },
  ];
  let nextIdx = 1;
  for (const s of sections) {
    const built = chunkSectionText(docId, filename, s.section, s.text, nextIdx);
    chunks.push(...built);
    nextIdx += built.length;
  }
  const fullContent = sections.map((s) => `### ${s.section}\n${s.text}`).join("\n\n");
  return { chunks, fullContent };
}

async function parsePdf(arrayBuffer, filename, visionFn) {
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer.slice(0)) }).promise;
  const sections = [];
  let emptyPages = 0;

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const tc = await page.getTextContent();
    const lines = [];
    let lastY = null;
    let curLine = [];
    for (const item of tc.items || []) {
      const str = item.str || "";
      const y = item.transform?.[5];
      if (lastY !== null && y !== undefined && Math.abs(y - lastY) > 6 && curLine.length) {
        lines.push(curLine.join(" ").trim());
        curLine = [];
      }
      if (str.trim()) curLine.push(str.trim());
      if (y !== undefined) lastY = y;
    }
    if (curLine.length) lines.push(curLine.join(" ").trim());
    const pageText = lines.filter(Boolean).join("\n").trim();

    if (pageText.length >= 25) {
      sections.push({ section: `Page ${p}`, text: pageText });
    } else {
      emptyPages += 1;
      // Optional Vision OCR on scanned pages (up to first 4 scanned pages)
      if (visionFn && emptyPages <= 4) {
        try {
          const vp = page.getViewport({ scale: 1.5 });
          const canvas = document.createElement("canvas");
          canvas.width = Math.round(vp.width);
          canvas.height = Math.round(vp.height);
          await page.render({ canvasContext: canvas.getContext("2d"), viewport: vp }).promise;
          const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
          const cap = await visionFn(dataUrl, `${filename} (Page ${p})`);
          if (cap) sections.push({ section: `Page ${p} (Scanned)`, text: cap });
        } catch {
          // ignore scanned page failure
        }
      }
    }
  }

  return {
    preview_kind: "pdf",
    raw_text: "",
    preview_html: "",
    sections: sections.length ? sections : [{ section: "Page 1", text: `[PDF file: ${filename} (${pdf.numPages} pages) — no selectable text found.]` }],
    parser_used: "pdfjs",
  };
}

async function parseDocx(arrayBuffer, filename) {
  const [rawRes, htmlRes] = await Promise.all([
    mammoth.extractRawText({ arrayBuffer: arrayBuffer.slice(0) }),
    mammoth.convertToHtml({ arrayBuffer: arrayBuffer.slice(0) }),
  ]);
  const text = (rawRes.value || "").trim();
  const sections = [];

  if (htmlRes.value && typeof DOMParser !== "undefined") {
    const dom = new DOMParser().parseFromString(htmlRes.value, "text/html");
    let curTitle = "Document";
    let buf = [];
    const blocks = dom.body ? Array.from(dom.body.children) : [];
    for (const el of blocks) {
      const tag = el.tagName?.toUpperCase() || "";
      const txt = (el.textContent || "").trim();
      if (!txt) continue;
      const isHeadingTag = /^H[1-6]$/.test(tag);
      const onlyStrong =
        tag === "P" &&
        txt.length <= 90 &&
        el.children.length === 1 &&
        el.firstElementChild?.tagName?.toUpperCase() === "STRONG" &&
        !txt.endsWith(".");
      if ((isHeadingTag || onlyStrong) && (buf.length > 0 || curTitle === "Document")) {
        if (buf.length) sections.push({ section: curTitle, text: buf.join("\n").trim() });
        curTitle = txt.replace(/^#+\s*/, "");
        buf = [];
      } else {
        buf.push(txt);
      }
    }
    if (buf.length) sections.push({ section: curTitle, text: buf.join("\n").trim() });
  }

  if (sections.length <= 1) {
    sections.length = 0;
    const lines = text.split(/\r?\n/);
    let curTitle = "Document";
    let buf = [];
    for (const line of lines) {
      const t = line.trim();
      if (t.length > 0 && t.length <= 75 && !t.endsWith(".") && /^[A-Z0-9#]/.test(t) && buf.length >= 2) {
        sections.push({ section: curTitle, text: buf.join("\n").trim() });
        curTitle = t.replace(/^#+\s*/, "");
        buf = [];
      } else if (t) {
        buf.push(t);
      }
    }
    if (buf.length) sections.push({ section: curTitle, text: buf.join("\n").trim() });
  }

  return {
    preview_kind: "rich_html",
    raw_text: text,
    preview_html: `<div class="space-y-2">${htmlRes.value || `<p>${escapeHtml(text)}</p>`}</div>`,
    sections: sections.length ? sections : [{ section: "Document", text: text || `[Word file: ${filename}]` }],
    parser_used: "mammoth",
  };
}

function parseSpreadsheet(arrayBuffer, filename) {
  const wb = XLSX.read(new Uint8Array(arrayBuffer.slice(0)), { type: "array" });
  const sections = [];
  const htmlParts = [];

  for (const name of wb.SheetNames || []) {
    const sheet = wb.Sheets[name];
    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "" });
    const nonEmpty = rows.filter((r) => Array.isArray(r) && r.some((cell) => String(cell).trim() !== ""));
    if (!nonEmpty.length) continue;

    const header = nonEmpty[0].map((c) => String(c || "").replace(/\|/g, "\\|").trim() || "Col");
    const mdLines = [
      `| ${header.join(" | ")} |`,
      `| ${header.map(() => "---").join(" | ")} |`,
    ];
    for (const r of nonEmpty.slice(1)) {
      const padded = header.map((_, i) => String(r[i] ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ").trim());
      mdLines.push(`| ${padded.join(" | ")} |`);
    }
    sections.push({ section: `Sheet: ${name}`, text: mdLines.join("\n") });

    const sheetHtml = XLSX.utils.sheet_to_html(sheet);
    htmlParts.push(`<div class="mb-6"><h3 class="text-emerald-400 font-semibold mb-2">${escapeHtml(name)}</h3><div class="overflow-x-auto">${sheetHtml}</div></div>`);
  }

  return {
    preview_kind: "rich_html",
    raw_text: sections.map((s) => `## ${s.section}\n${s.text}`).join("\n\n"),
    preview_html: htmlParts.join("") || "<p>Empty spreadsheet</p>",
    sections: sections.length ? sections : [{ section: "Sheet 1", text: `[Empty spreadsheet: ${filename}]` }],
    parser_used: "xlsx",
  };
}

async function parsePptx(arrayBuffer, filename) {
  const zip = await JSZip.loadAsync(arrayBuffer.slice(0));
  const slidePaths = Object.keys(zip.files)
    .filter((k) => /^ppt\/slides\/slide\d+\.xml$/i.test(k))
    .sort((a, b) => {
      const na = parseInt(a.match(/slide(\d+)\.xml/i)?.[1] || "0", 10);
      const nb = parseInt(b.match(/slide(\d+)\.xml/i)?.[1] || "0", 10);
      return na - nb;
    });

  const sections = [];
  const parser = new DOMParser();
  const htmlSlides = [];

  for (let i = 0; i < slidePaths.length; i++) {
    const xmlStr = await zip.files[slidePaths[i]].async("text");
    const doc = parser.parseFromString(xmlStr, "application/xml");
    const runs = Array.from(doc.getElementsByTagName("a:t")).map((n) => (n.textContent || "").trim()).filter(Boolean);
    const slideTxt = runs.join(" ").trim();
    if (slideTxt) {
      sections.push({ section: `Slide ${i + 1}`, text: slideTxt });
      htmlSlides.push(`<div class="mb-4 p-3 rounded-lg border border-white/10 bg-black/20"><div class="text-xs font-semibold text-emerald-400 mb-1">Slide ${i + 1}</div><p>${escapeHtml(slideTxt)}</p></div>`);
    }
  }

  return {
    preview_kind: "rich_html",
    raw_text: sections.map((s) => `## ${s.section}\n${s.text}`).join("\n\n"),
    preview_html: htmlSlides.join("") || `<p>${escapeHtml(filename)}</p>`,
    sections: sections.length ? sections : [{ section: "Slides", text: `[Presentation: ${filename}]` }],
    parser_used: "jszip_pptx",
  };
}

async function parseTextLike(arrayBuffer, ext, filename) {
  const raw = new TextDecoder("utf-8", { fatal: false }).decode(arrayBuffer);
  if (ext === ".html" || ext === ".htm") {
    const doc = new DOMParser().parseFromString(raw, "text/html");
    doc.querySelectorAll("script, style").forEach((el) => el.remove());
    const clean = (doc.body?.textContent || "").replace(/\s+\n/g, "\n").trim();
    return {
      preview_kind: "html",
      raw_text: raw,
      preview_html: "",
      sections: [{ section: "Page Content", text: clean || raw }],
      parser_used: "dom_html",
    };
  }
  if (ext === ".md") {
    return {
      preview_kind: "markdown",
      raw_text: raw,
      preview_html: "",
      sections: [{ section: "Markdown", text: raw }],
      parser_used: "markdown",
    };
  }
  if (CODE_EXTS.has(ext)) {
    return {
      preview_kind: "code",
      raw_text: raw,
      preview_html: "",
      sections: [{ section: `Code (${filename})`, text: raw }],
      parser_used: "code_text",
    };
  }
  return {
    preview_kind: "text",
    raw_text: raw,
    preview_html: "",
    sections: [{ section: "Text", text: raw }],
    parser_used: "plain_text",
  };
}

export async function parseBrowserFile(file, docId, visionFn) {
  const ext = validateUploadFile(file);
  const arrayBuffer = await file.arrayBuffer();
  const mimeType = file.type || "application/octet-stream";

  let parsed;
  if (ext === ".pdf") {
    parsed = await parsePdf(arrayBuffer, file.name, visionFn);
  } else if (ext === ".docx") {
    parsed = await parseDocx(arrayBuffer, file.name);
  } else if (ext === ".xlsx" || ext === ".xls" || ext === ".csv") {
    parsed = parseSpreadsheet(arrayBuffer, file.name);
  } else if (ext === ".pptx") {
    parsed = await parsePptx(arrayBuffer, file.name);
  } else if (IMAGE_EXTS.has(ext)) {
    let caption = "";
    try {
      const dataUrl = await fileToResizedJpegDataUrl(new Blob([arrayBuffer], { type: mimeType }));
      if (visionFn) caption = await visionFn(dataUrl, file.name);
    } catch {
      caption = "";
    }
    const text =
      caption ||
      `[Uploaded image: ${file.name}. Visual analysis could not complete right now — ask a question to retry automatically, or add your own API key in Settings.]`;
    parsed = {
      preview_kind: "image",
      raw_text: text,
      preview_html: "",
      sections: [{ section: "Visual Analysis", text }],
      parser_used: caption ? "vision_llm" : "image_blob",
    };
  } else {
    parsed = await parseTextLike(arrayBuffer, ext, file.name);
  }

  const { chunks, fullContent } = buildChunksFromSections(docId, file.name, ext, parsed.sections);

  return {
    doc_id: docId,
    filename: file.name,
    file_ext: ext,
    mime_type: mimeType,
    size_bytes: file.size,
    uploaded_at: new Date().toISOString(),
    is_trashed: false,
    preview_kind: parsed.preview_kind,
    preview_html: parsed.preview_html,
    raw_text: parsed.raw_text,
    content: fullContent,
    parser_used: parsed.parser_used,
    chunk_count: chunks.length,
    chunks,
    raw_buffer: arrayBuffer,
  };
}
