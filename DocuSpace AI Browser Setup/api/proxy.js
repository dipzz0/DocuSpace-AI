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
  const hostedKey = (typeof process !== "undefined" && process.env?.OPENROUTER_API_KEY ? String(process.env.OPENROUTER_API_KEY) : "").trim();

  if (req.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization, x-api-key, anthropic-version, x-target-url, x-use-hosted-key, HTTP-Referer, X-Title",
      },
    });
  }

  try {
    const reqUrl = new URL(req.url);
    if (req.method === "GET" && reqUrl.searchParams.get("action") === "status") {
      return new Response(JSON.stringify({ hosted_available: Boolean(hostedKey) }), {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
          "Access-Control-Allow-Origin": "*",
        },
      });
    }
  } catch {
    // continue to proxy flow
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

  const useHosted = req.headers.get("x-use-hosted-key") === "1";
  const forwardHeaders = new Headers();
  for (const name of ["content-type", "authorization", "x-api-key", "anthropic-version", "http-referer", "x-title", "accept"]) {
    const val = req.headers.get(name);
    if (val) forwardHeaders.set(name, val);
  }

  if (useHosted) {
    if (parsed.origin !== "https://openrouter.ai" || parsed.pathname.startsWith("/api/v1/key")) {
      return new Response(JSON.stringify({ error: { message: "Hosted key is restricted to OpenRouter chat endpoints." } }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (!hostedKey) {
      return new Response(
        JSON.stringify({
          error: {
            code: "NO_HOSTED_KEY",
            message: "Built-in AI server key is not configured. Please add your own API key in Settings.",
          },
        }),
        { status: 503, headers: { "Content-Type": "application/json" } }
      );
    }
    forwardHeaders.set("authorization", `Bearer ${hostedKey}`);
  }

  try {
    const bodyBuf = req.method === "GET" || req.method === "HEAD" ? undefined : await req.arrayBuffer();
    const upstream = await fetch(parsed.toString(), {
      method: req.method,
      headers: forwardHeaders,
      body: bodyBuf && bodyBuf.byteLength > 0 ? bodyBuf : undefined,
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
  } catch (err) {
    return new Response(
      JSON.stringify({ error: { message: err?.message || "Upstream proxy fetch failed" } }),
      {
        status: 502,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
      }
    );
  }
}
