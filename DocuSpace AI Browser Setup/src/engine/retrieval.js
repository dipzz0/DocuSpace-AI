import { pipeline, env } from "@huggingface/transformers";

// Configure Transformers.js safely for browser cache & zero local server dependency
env.allowLocalModels = false;
env.useBrowserCache = true;

let embedderPromise = null;
let embedderFailed = false;

async function getEmbedder() {
  if (embedderFailed) return null;
  if (!embedderPromise) {
    embedderPromise = pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2", {
      dtype: "q8",
    }).catch(() => {
      embedderFailed = true;
      return null;
    });
  }
  return embedderPromise;
}

export async function computeEmbedding(text) {
  const clean = (text || "").trim();
  if (!clean) return null;
  try {
    const extractor = await Promise.race([
      getEmbedder(),
      new Promise((res) => setTimeout(() => res(null), 6000)),
    ]);
    if (!extractor) return null;
    const out = await extractor(clean.slice(0, 1200), { pooling: "mean", normalize: true });
    return Array.from(out.data || []);
  } catch {
    return null;
  }
}

export async function embedChunksBestEffort(chunks) {
  try {
    const extractor = await Promise.race([
      getEmbedder(),
      new Promise((res) => setTimeout(() => res(null), 5000)),
    ]);
    if (!extractor) return chunks;
    for (const ch of chunks) {
      if (!ch.embedding && ch.parent_text) {
        const out = await extractor(ch.parent_text.slice(0, 1200), { pooling: "mean", normalize: true });
        ch.embedding = Array.from(out.data || []);
      }
    }
  } catch {
    // Graceful fallback to BM25 + lexical scoring
  }
  return chunks;
}

function cosineSimilarity(a, b) {
  if (!a || !b || a.length !== b.length) return 0;
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  return dot;
}

const OVERVIEW_RE =
  /\b(?:about\s+(?:this|the)\s+(?:docu|doc|document|file|pdf|image|picture|photo|screenshot)|summari[sz]e|summary|overview|explain\s+(?:this|the|everything\s+in\s+this)\s*(?:docu|doc|document|file|image|picture)?|what\s+(?:is|does)\s+(?:this|in\s+this)\s+(?:docu|doc|document|file|image|picture|photo|screenshot)|what\s+is\s+(?:this|the)\s+(?:docu|doc|document|file|pdf|image|picture|photo|screenshot)\s+about|what\s+does\s+(?:this|the)\s+(?:docu|doc|document|file)\s+contain|topics?(?:\s+(?:are|were|being))?\s+covered|what\s+topics\b|main\s+topics|table\s+of\s+contents|key\s+(?:points|highlights|takeaways)|how\s+many\b.*\b(?:tables?|sections?|headings?|titles?|topics?|chapters?|pages?|items?|points?|figures?|questions?|q&a|answers?)\b|(?:list|name|count|enum(?:erate)?|give|show|tell)\s+(?:me\s+)?(?:all\s+|every\s+|the\s+|total\s+)?(?:titles?|tables?|sections?|headings?|topics?|chapters?|figures?|pages?|questions?|points?)\b|(?:total|kitne|kitni|kya\s+kya)\s+(?:questions?|que|topics?|chapters?|headings?|sections?|pages?|points?|tables?|answers?|sawal)\b|(?:questions?|topics?|chapters?|sections?)\s+(?:kitne|kitni|hain|hai|batao)\b|describe\s+(?:this|the)\s+(?:docu|doc|document|file|image|picture|photo|screenshot)|kya\s+(?:kya\s+)?hai\s+is\s+(?:docu|doc|file|pdf|image|photo)|(?:is|iske|isme|document|docu|file|image)\s+(?:ke|me)\s+(?:ba?re|total|kitne)|ba?re\s+me\s+batao?|samjhao|poora\s+batao|kya\s+likha\s+hai)\b/i;

const PRONOUN_REF_RE = /\b(?:it|its|this|that|these|those|they|them|their|he|she|his|her|uska|uski|uske|iske|isne|yeh|ye|above|previous|more)\b/i;
const STOPWORDS = new Set([
  "the", "is", "are", "was", "were", "a", "an", "of", "in", "on", "to", "for", "and", "or", "with", "about",
  "what", "which", "who", "how", "why", "this", "that", "it", "its", "tell", "me", "please", "explain", "kya",
  "hai", "ke", "ka", "ki", "ko", "se", "me", "mein", "batao", "bata", "karo", "aur", "ye", "yeh", "wo",
]);

export function isOverviewQuery(query) {
  return OVERVIEW_RE.test(query || "");
}

function tokenize(text) {
  return (text || "").toLowerCase().match(/[a-z0-9\u0900-\u097f]+/g) || [];
}

export function enrichQueryFromHistory(query, history = []) {
  const words = (query || "").trim().split(/\s+/);
  if (!history.length || (words.length > 5 && !PRONOUN_REF_RE.test(query || ""))) {
    return query;
  }
  const recentUsers = history.filter((m) => m.role === "user").slice(-2).reverse();
  const qTokens = new Set(tokenize(query));
  const extra = [];
  for (const m of recentUsers) {
    for (const w of tokenize(m.content)) {
      if (w.length >= 3 && !STOPWORDS.has(w) && !qTokens.has(w)) {
        qTokens.add(w);
        extra.push(w);
      }
      if (extra.length >= 6) break;
    }
    if (extra.length >= 6) break;
  }
  return extra.length ? `${query} ${extra.join(" ")}` : query;
}

function computeBm25Scores(queryTokens, chunks) {
  const N = chunks.length;
  if (!N || !queryTokens.length) return new Array(N).fill(0);
  const docTokens = chunks.map((c) => tokenize(`${c.filename} ${c.section} ${c.parent_text}`));
  const avgLen = docTokens.reduce((acc, t) => acc + t.length, 0) / N || 1;
  const k1 = 1.5;
  const b = 0.75;

  const df = new Map();
  for (const q of new Set(queryTokens)) {
    let cnt = 0;
    for (const dt of docTokens) {
      if (dt.includes(q)) cnt += 1;
    }
    df.set(q, cnt);
  }

  return docTokens.map((dt) => {
    const tfMap = new Map();
    for (const w of dt) tfMap.set(w, (tfMap.get(w) || 0) + 1);
    let score = 0;
    for (const q of queryTokens) {
      const f = tfMap.get(q) || 0;
      if (!f) continue;
      const n = df.get(q) || 0;
      const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
      score += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + b * (dt.length / avgLen))));
    }
    return score;
  });
}

export function analyzeDocumentStructure(doc) {
  const chunks = (doc?.chunks || []).filter((c) => c.section !== "Document Overview");
  const fullText = (doc?.raw_text || doc?.content || chunks.map((c) => c.parent_text).join("\n") || "").trim();
  const lines = fullText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  const sectionTitles = [];
  const seenSec = new Set();
  for (const ch of chunks) {
    const s = (ch.section || "").replace(/^#+\s*/, "").trim();
    if (s && s !== "Body" && !seenSec.has(s)) {
      seenSec.add(s);
      sectionTitles.push(s);
    }
  }

  const questions = [];
  const seenQ = new Set();
  const topicHeadings = [];
  const seenT = new Set(seenSec);

  for (const line of lines) {
    const cleanLine = line.replace(/^#+\s*/, "").trim();
    const isExplicitQ =
      /^(?:Q\.?\s*\d+|Question\s*\d+|Que\.?\s*\d+|Prashna\s*\d+)\b/i.test(cleanLine) ||
      (/^\d+[\).]\s+\S+/.test(cleanLine) && /\?$/.test(cleanLine));
    if (isExplicitQ) {
      const key = cleanLine.slice(0, 60).toLowerCase();
      if (!seenQ.has(key)) {
        seenQ.add(key);
        questions.push(cleanLine.slice(0, 140));
      }
      continue;
    }

    if (
      /^#{1,4}\s+/.test(line) ||
      /^(?:Chapter|Unit|Topic|Module|Lesson|Part|Section)\s+[\dIVX]+/i.test(cleanLine)
    ) {
      if (cleanLine.length <= 100 && !seenT.has(cleanLine)) {
        seenT.add(cleanLine);
        topicHeadings.push(cleanLine);
      }
    }
  }

  const allTopics = [...sectionTitles, ...topicHeadings];
  const wordCount = fullText ? fullText.split(/\s+/).length : 0;
  const parts = [
    `Document Structure Summary (${doc?.filename || "file"}):`,
    `- Content Chunks: ${chunks.length} | Approx. Words: ${wordCount}`,
    `- Distinct Sections / Topics Detected (${allTopics.length}): ${
      allTopics.length ? allTopics.slice(0, 40).join(" | ") : "None explicitly titled"
    }`,
  ];
  if (questions.length > 0) {
    parts.push(
      `- Explicitly Numbered / Formatted Questions Found (${questions.length}): ${questions
        .slice(0, 45)
        .join(" ; ")}`
    );
  }
  return parts.join("\n");
}

export async function retrieveChunksForQuery({ documents, query, history = [], targetDocIds = [], topK = 6 }) {
  const activeDocs = documents.filter(
    (d) => !d.is_trashed && (!targetDocIds.length || targetDocIds.includes(d.doc_id))
  );
  const allChunks = activeDocs.flatMap((d) => d.chunks || []);
  if (!allChunks.length) {
    return { chunks: [], topScore: 0, overview: false, accessibleChunks: 0 };
  }

  if (isOverviewQuery(query)) {
    const picked = activeDocs.map((d, idx) => ({
      chunk_id: `${d.doc_id}_struct_${idx}`,
      doc_id: d.doc_id,
      filename: d.filename,
      section: "Document Structure Index",
      parent_text: analyzeDocumentStructure(d),
      rerank_score: 0.99,
    }));

    const contentChunks = allChunks.filter((c) => c.section !== "Document Overview");
    const pool = contentChunks.length ? contentChunks : allChunks;
    const maxSample = Math.max(14, topK * 2);
    const step = Math.max(1, Math.floor(pool.length / maxSample));
    for (let i = 0; i < pool.length && picked.length < maxSample + activeDocs.length; i += step) {
      picked.push({ ...pool[i], rerank_score: 0.9 });
    }
    // Also ensure the last chunk is included so end-of-doc questions/topics are visible
    if (pool.length > 1) {
      const last = pool[pool.length - 1];
      if (!picked.some((p) => p.chunk_id === last.chunk_id)) {
        picked.push({ ...last, rerank_score: 0.88 });
      }
    }
    return { chunks: picked, topScore: 0.95, overview: true, accessibleChunks: allChunks.length };
  }

  const enriched = enrichQueryFromHistory(query, history);
  const qTokens = tokenize(enriched).filter((w) => !STOPWORDS.has(w));
  const bm25Raw = computeBm25Scores(qTokens.length ? qTokens : tokenize(enriched), allChunks);

  // Semantic dense scores if embeddings exist
  const hasEmbeddings = allChunks.some((c) => Array.isArray(c.embedding) && c.embedding.length > 0);
  const qEmb = hasEmbeddings ? await computeEmbedding(enriched) : null;
  const denseRaw = allChunks.map((c) => (qEmb && c.embedding ? Math.max(0, cosineSimilarity(qEmb, c.embedding)) : 0));

  // Reciprocal Rank Fusion (RRF) + exact substring rerank boost
  const bm25Order = allChunks
    .map((_, i) => i)
    .sort((a, b) => bm25Raw[b] - bm25Raw[a]);
  const denseOrder = allChunks
    .map((_, i) => i)
    .sort((a, b) => denseRaw[b] - denseRaw[a]);

  const bm25Rank = new Map(bm25Order.map((idx, r) => [idx, r + 1]));
  const denseRank = new Map(denseOrder.map((idx, r) => [idx, r + 1]));

  const qLower = (query || "").toLowerCase().trim();
  const scored = allChunks.map((c, idx) => {
    const bScore = bm25Raw[idx];
    const dScore = denseRaw[idx];
    let rrf = bScore > 0 ? 1 / (60 + bm25Rank.get(idx)) : 0;
    if (dScore > 0.15) rrf += 1 / (60 + denseRank.get(idx));

    const txtLower = `${c.section} ${c.parent_text}`.toLowerCase();
    const tokenHits = qTokens.filter((w) => txtLower.includes(w)).length;
    const coverage = qTokens.length ? tokenHits / qTokens.length : 0;
    const phraseBoost = qLower.length >= 4 && txtLower.includes(qLower) ? 0.25 : 0;

    // Exclude pure overview-only index chunks unless needed, slightly prefer actual content
    const contentBoost = c.section === "Document Overview" ? 0.85 : 1.0;
    const finalScore = (rrf * 18 + coverage * 0.45 + dScore * 0.4 + phraseBoost) * contentBoost;
    return { ...c, rerank_score: finalScore };
  });

  scored.sort((a, b) => b.rerank_score - a.rerank_score);
  const filtered = scored.filter((c) => c.rerank_score >= 0.08).slice(0, topK);
  const topScore = filtered[0]?.rerank_score || 0;
  return { chunks: filtered, topScore, overview: false, accessibleChunks: allChunks.length };
}
