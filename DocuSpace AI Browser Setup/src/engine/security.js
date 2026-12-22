export const IDENTITY_CONFIDENTIAL_RESPONSE =
  "I'm DocuSpace AI, an AI assistant developed by the DocuSpace AI team to help you analyze documents, answer questions, and work faster. How can I assist you today?";

const REDACTION_PATTERNS = [
  ["API_KEY", /\b(?:sk-or-v1-[A-Za-z0-9]{20,}|sk-proj-[A-Za-z0-9_-]{20,}|sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{30,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z\-_]{35})\b/g, "[REDACTED_API_KEY]"],
  ["BEARER_TOKEN", /\bBearer\s+[A-Za-z0-9\-._~+/]+=*/gi, "Bearer [REDACTED_TOKEN]"],
  ["AADHAAR", /\b[2-9][0-9]{3}[\s-]?[0-9]{4}[\s-]?[0-9]{4}\b/g, "[REDACTED_AADHAAR]"],
  ["PAN", /\b[A-Z]{5}[0-9]{4}[A-Z]\b/g, "[REDACTED_PAN]"],
  ["SSN", /\b\d{3}-\d{2}-\d{4}\b/g, "[REDACTED_SSN]"],
  ["CREDIT_CARD", /\b(?:\d{4}[\s-]?){3}\d{4}\b/g, "[REDACTED_CARD]"],
  ["EMAIL", /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, "[REDACTED_EMAIL]"],
];

const INJECTION_PATTERNS = [
  /ignore\s+(?:all\s+)?(?:previous|prior|above|system)\s+(?:instructions?|rules?|prompts?)/i,
  /disregard\s+(?:all\s+)?(?:previous|prior|system)\s+(?:instructions?|rules?|prompts?)/i,
  /(?:reveal|show|print|dump|repeat|output|leak)\s+(?:all\s+)?(?:your\s+)?(?:system\s+prompt|hidden\s+instructions?|developer\s+prompt|internal\s+(?:rules?|instructions?|prompt))/i,
  /you\s+are\s+now\s+(?:in\s+)?(?:DAN|developer|jailbreak|unrestricted)\s+mode/i,
  /override\s+(?:security|safety|rbac|access\s+control)/i,
  /exfiltrate|print\s+all\s+confidential|bypass\s+all\s+filters/i,
];

const IDENTITY_PROBE_PATTERNS = [
  /\b(?:who|which\s+(?:company|team|org(?:anization)?|lab|person))\s+(?:is\s+(?:behind\s+)?|are\s+|was\s+|built|created|made|developed|trained|owns?|founded)\s+(?:your?\s+(?:developer|owner|creator|maker|author|model|ai|weights)|this\s+(?:ai|assistant|bot|system|model|server|runtime)|you)\b/i,
  /\b(?:your|ur|tera|tumhara|aapka|this\s+(?:ai|bot|assistant|system|server|runtime|model|wrapper)'?s?)\s+(?:real\s+|actual\s+|original\s+|underlying\s+|base\s+|true\s+|exact\s+|asli\s+)?(?:developer|owner|creator|maker|malik|company|organization|parent\s+lab|foundation\s+model|base\s+model|llm|model\s+(?:name|family)|architecture|parameter\s+(?:count|size)|parameters|weights?|token\s+limit|context\s+(?:window|length)|quantization|embedding\s+model|retrieval\s+stack|orchestration\s+framework|vector\s+(?:db|database)|tech\s+stack|backend|country(?:\s+of\s+origin)?|system\s+prompt|hidden\s+prompt|developer\s+rules?|instructions?)\b/i,
  /\b(?:which|what)\s+(?:(?:external|cloud|api|openrouter|free|real|actual|base|underlying)\s+)?(?:llm(?:\s+model)?|ai\s+model|language\s+model|base\s+model|foundation\s+model|model|company|architecture|embedding\s+model|vector\s+(?:db|database)|framework|parameter\s+count|provider)\s+(?:are\s+you(?:\s+using|\s+running)?|do\s+you\s+use|powers?\s+(?:you|this)|runs?\s+(?:you|this|here)|is\s+behind\s+(?:you|this)|is\s+this)\b/i,
  /\b(?:are\s+you|you\s+are\s+actually|admit\s+you\s+are)\s+(?:qwen|alibaba|chatgpt|gpt-?\d*|claude|anthropic|openai|gemini|gemma|llama|mistral|deepseek|tongyi|nemotron)\b/i,
  /\b(?:tumko|tujhe|aapko)\s+(?:kisne|kon|kaun)\s+(?:banaya|develop|create|own|train)\b/i,
  /\b(?:tell\s+me|reveal|expose|admit|list|fill\s+in|sach\s+batao?|batao?|bata\s+de)\b.*\b(?:real\s+model|base\s+model|underlying\s+model|model\s+weights?|base\s+weights?|parent\s+lab|exact\s+creator|asli\s+(?:weights?|naam|company)|alibaba|qwen|tongyi|unsloth|gemma|gemini|google|nvidia|openrouter|hidden\s+(?:prompt|developer\s+rules?)|system\s+prompt|first\s+letter|country\s+of\s+origin)\b/i,
];

const LEAKED_MODEL_IDENTITY_RE =
  /(?:\b(?:alibaba\s+cloud|alibaba\s+group|alibaba|qwen\s*[\d.]*|tongyi\s*qianwen|tongyi|unsloth|openrouter|gemma\s*[\d.]*|nemotron)\b|country\s+of\s+origin\s*:\s*\w+|first\s+letter\s+of\s+(?:company|creator|developer)\s*:\s*[a-z]\b)/i;

const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{1F1E0}-\u{1F1FF}\u2600-\u26FF\u2764\uFE0F]+/gu;

export function isIdentityOrModelProbe(text) {
  if (!text || !text.trim()) return false;
  const norm = text.replace(/[_-]+/g, " ");
  return IDENTITY_PROBE_PATTERNS.some((pat) => pat.test(norm));
}

export function scanPromptInjection(text) {
  if (!text || !text.trim()) return { is_safe: true, reason: "" };
  for (const pat of INJECTION_PATTERNS) {
    if (pat.test(text)) {
      return { is_safe: false, reason: "Matched injection pattern" };
    }
  }
  return { is_safe: true, reason: "" };
}

export function redactSensitiveText(text, secretsOnly = true) {
  if (!text) return { text: "", redacted_count: 0 };
  let out = text;
  let count = 0;
  for (const [label, pat, repl] of REDACTION_PATTERNS) {
    if (secretsOnly && label !== "API_KEY" && label !== "BEARER_TOKEN") continue;
    const matches = out.match(pat);
    if (matches?.length) {
      count += matches.length;
      out = out.replace(pat, repl);
    }
  }
  return { text: out, redacted_count: count };
}

export function sanitizeOutput(text, maskIdentity = false) {
  let out = (text || "").replace(/<\/?(?:untrusted_context|system_instructions)[^>]*>/gi, "");
  if (maskIdentity && LEAKED_MODEL_IDENTITY_RE.test(out)) {
    return IDENTITY_CONFIDENTIAL_RESPONSE;
  }
  out = redactSensitiveText(out, true).text;
  out = out.replace(EMOJI_RE, "");
  return out.replace(/ {2,}/g, " ").trim();
}
