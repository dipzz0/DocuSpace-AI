const ALLOWED_ORIGINS = new Set([
  "https://openrouter.ai",
  "https://api.openai.com",
  "https://generativelanguage.googleapis.com",
  "https://api.anthropic.com",
  "https://api.x.ai",
  "https://dashscope-intl.aliyuncs.com",
  "https://api.moonshot.ai",
  "https://api.perplexity.ai",
  "https://api.minimax.io",
  "https://api.mistral.ai",
  "https://open.bigmodel.cn",
]);

export const config = {
  runtime: "edge",
};

export default async function handler(req) {
  if (req.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization, x-api-key, anthropic-version, x-target-url, HTTP-Referer, X-Title",
      },
    });
  }

  const target = req.headers.get("x-target-url") || "";
  let parsed;
  try {
    parsed = new URL(target);
  } catch {
    return new Response(JSON.stringify({ error: { message: "Invalid x-target-url header" } }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (!ALLOWED_ORIGINS.has(parsed.origin)) {
    return new Response(JSON.stringify({ error: { message: "Disallowed target origin" } }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    });
  }

  const forwardHeaders = new Headers();
  for (const name of ["content-type", "authorization", "x-api-key", "anthropic-version", "http-referer", "x-title", "accept"]) {
    const val = req.headers.get(name);
    if (val) forwardHeaders.set(name, val);
  }

  const upstream = await fetch(parsed.toString(), {
    method: req.method,
    headers: forwardHeaders,
    body: req.method === "GET" || req.method === "HEAD" ? undefined : req.body,
  });

  const respHeaders = new Headers(upstream.headers);
  respHeaders.set("Access-Control-Allow-Origin", "*");
  respHeaders.delete("content-encoding");
  respHeaders.delete("content-length");

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: respHeaders,
  });
}
