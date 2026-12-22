export const DEFAULT_FREE_TEXT_MODEL = "nvidia/nemotron-3.5-super-vl:free";
export const DEFAULT_FREE_VISION_MODEL = "nvidia/nemotron-3.5-super-vl:free";

export const CURATED_FREE_TEXT_MODELS = [
  { id: "nvidia/nemotron-3.5-super-vl:free", name: "NVIDIA: Nemotron 3.5 Super VL", context_length: 1000000, supports_vision: true },
  { id: "nvidia/nemotron-3.5-lightning:free", name: "NVIDIA: Nemotron 3.5 Lightning", context_length: 128000, supports_vision: false },
  { id: "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free", name: "NVIDIA: Nemotron 3 Nano Omni", context_length: 128000, supports_vision: true },
  { id: "google/gemma-4-31b-it:free", name: "Google: Gemma 4 31B", context_length: 262144, supports_vision: true },
  { id: "google/gemma-4-26b-a4b-it:free", name: "Google: Gemma 4 26B A4B", context_length: 262144, supports_vision: true },
  { id: "z-ai/glm-5.3:free", name: "Z.ai: GLM 5.3", context_length: 128000, supports_vision: false },
];

export const PROVIDER_SPECS = [
  {
    id: "without_api",
    name: "DocuSpace AI",
    tier: "primary",
    base_url: "https://openrouter.ai/api/v1",
    protocol: "openai",
    cors_direct: false,
    hosted: true,
    docs_url: "https://openrouter.ai/keys",
    badge: "Built-in",
    models: CURATED_FREE_TEXT_MODELS,
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    tier: "primary",
    base_url: "https://openrouter.ai/api/v1",
    protocol: "openrouter",
    cors_direct: true,
    docs_url: "https://openrouter.ai/keys",
    badge: "Free",
    models: CURATED_FREE_TEXT_MODELS,
  },
  {
    id: "openai",
    name: "ChatGPT",
    tier: "primary",
    base_url: "https://api.openai.com/v1",
    protocol: "openai",
    cors_direct: true,
    docs_url: "https://platform.openai.com/api-keys",
    models: [
      { id: "gpt-4o", name: "ChatGPT", context_length: 128000, supports_vision: true },
      { id: "gpt-4.1", name: "GPT-4.1", context_length: 1000000, supports_vision: true },
      { id: "gpt-4o-mini", name: "GPT-4o Mini", context_length: 128000, supports_vision: true },
    ],
  },
  {
    id: "gemini",
    name: "Gemini",
    tier: "primary",
    base_url: "https://generativelanguage.googleapis.com/v1beta/openai",
    protocol: "openai",
    cors_direct: true,
    docs_url: "https://aistudio.google.com/apikey",
    models: [
      { id: "gemini-2.5-flash", name: "Gemini 2.5 Flash", context_length: 1000000, supports_vision: true },
      { id: "gemini-2.5-pro", name: "Gemini 2.5 Pro", context_length: 1000000, supports_vision: true },
      { id: "gemini-2.0-flash", name: "Gemini 2.0 Flash", context_length: 1000000, supports_vision: true },
    ],
  },
  {
    id: "anthropic",
    name: "Claude",
    tier: "primary",
    base_url: "https://api.anthropic.com/v1",
    protocol: "anthropic",
    cors_direct: false,
    docs_url: "https://console.anthropic.com/settings/keys",
    models: [
      { id: "claude-sonnet-4-20250514", name: "Claude Sonnet 4", context_length: 200000, supports_vision: true },
      { id: "claude-3-7-sonnet-latest", name: "Claude 3.7 Sonnet", context_length: 200000, supports_vision: true },
      { id: "claude-3-5-haiku-latest", name: "Claude 3.5 Haiku", context_length: 200000, supports_vision: true },
    ],
  },
  {
    id: "xai",
    name: "Grok",
    tier: "primary",
    base_url: "https://api.x.ai/v1",
    protocol: "openai",
    cors_direct: false,
    docs_url: "https://console.x.ai",
    models: [
      { id: "grok-3", name: "Grok 3", context_length: 131072, supports_vision: false },
      { id: "grok-3-mini", name: "Grok 3 Mini", context_length: 131072, supports_vision: false },
      { id: "grok-2-vision-1212", name: "Grok 2 Vision", context_length: 32768, supports_vision: true },
    ],
  },
  {
    id: "qwen",
    name: "Qwen",
    tier: "more",
    base_url: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
    protocol: "openai",
    cors_direct: false,
    docs_url: "https://bailian.console.alibabacloud.com",
    models: [
      { id: "qwen-max", name: "Qwen Max", context_length: 131072, supports_vision: false },
      { id: "qwen-plus", name: "Qwen Plus", context_length: 131072, supports_vision: false },
      { id: "qwen-turbo", name: "Qwen Turbo", context_length: 1000000, supports_vision: false },
      { id: "qwen-vl-max", name: "Qwen VL Max", context_length: 32768, supports_vision: true },
    ],
  },
  {
    id: "kimi",
    name: "Kimi",
    tier: "more",
    base_url: "https://api.moonshot.ai/v1",
    protocol: "openai",
    cors_direct: false,
    docs_url: "https://platform.moonshot.ai/console/api-keys",
    models: [
      { id: "moonshot-v1-128k", name: "Kimi 128k", context_length: 128000, supports_vision: false },
      { id: "moonshot-v1-32k", name: "Kimi 32k", context_length: 32000, supports_vision: false },
      { id: "moonshot-v1-8k", name: "Kimi 8k", context_length: 8000, supports_vision: false },
    ],
  },
  {
    id: "perplexity",
    name: "Perplexity",
    tier: "more",
    base_url: "https://api.perplexity.ai",
    protocol: "openai",
    cors_direct: false,
    docs_url: "https://www.perplexity.ai/settings/api",
    models: [
      { id: "sonar-pro", name: "Sonar Pro", context_length: 200000, supports_vision: false },
      { id: "sonar", name: "Sonar", context_length: 128000, supports_vision: false },
      { id: "sonar-reasoning-pro", name: "Sonar Reasoning Pro", context_length: 128000, supports_vision: false },
    ],
  },
  {
    id: "minimax",
    name: "Minimax",
    tier: "more",
    base_url: "https://api.minimax.io/v1",
    protocol: "openai",
    cors_direct: false,
    docs_url: "https://platform.minimax.io",
    models: [
      { id: "MiniMax-Text-01", name: "MiniMax Text 01", context_length: 1000000, supports_vision: false },
      { id: "MiniMax-M1", name: "MiniMax M1", context_length: 1000000, supports_vision: false },
    ],
  },
  {
    id: "mistral",
    name: "Mistral AI",
    tier: "more",
    base_url: "https://api.mistral.ai/v1",
    protocol: "openai",
    cors_direct: false,
    docs_url: "https://console.mistral.ai/api-keys",
    models: [
      { id: "mistral-large-latest", name: "Mistral Large", context_length: 128000, supports_vision: false },
      { id: "mistral-small-latest", name: "Mistral Small", context_length: 128000, supports_vision: false },
      { id: "pixtral-large-latest", name: "Pixtral Large Vision", context_length: 128000, supports_vision: true },
    ],
  },
  {
    id: "glm",
    name: "GLM",
    tier: "more",
    base_url: "https://open.bigmodel.cn/api/paas/v4",
    protocol: "openai",
    cors_direct: false,
    docs_url: "https://open.bigmodel.cn/usercenter/apikeys",
    models: [
      { id: "glm-4-plus", name: "GLM-4 Plus", context_length: 128000, supports_vision: false },
      { id: "glm-4-flash", name: "GLM-4 Flash", context_length: 128000, supports_vision: false },
      { id: "glm-4v-plus", name: "GLM-4V Plus Vision", context_length: 32768, supports_vision: true },
    ],
  },
];

export const PROVIDER_MAP = Object.fromEntries(PROVIDER_SPECS.map((p) => [p.id, p]));

export function assertStrictlyFreeModel(modelId) {
  const clean = (modelId || "").trim();
  if (!clean || !clean.endsWith(":free")) {
    throw new Error(`Blocked non-free model '${modelId}'. Only strictly ':free' OpenRouter models are permitted.`);
  }
  return clean;
}

export function maskKeyPreview(key) {
  const clean = (key || "").trim();
  if (!clean) return "";
  if (clean.length <= 12) return `${clean.slice(0, 4)}...`;
  return `${clean.slice(0, 8)}...${clean.slice(-4)}`;
}
