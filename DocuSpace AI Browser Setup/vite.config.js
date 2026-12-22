import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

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

function localApiProxyPlugin(getHostedKey) {
  return {
    name: "docuspace-local-api-proxy",
    configureServer(server) {
      server.middlewares.use("/api/proxy", async (req, res) => {
        try {
          const hostedKey = (getHostedKey() || "").trim();
          const reqUrl = new URL(req.url || "/", "http://localhost");
          if (req.method === "GET" && reqUrl.searchParams.get("action") === "status") {
            res.statusCode = 200;
            res.setHeader("Content-Type", "application/json");
            res.setHeader("Cache-Control", "no-store");
            res.end(JSON.stringify({ hosted_available: Boolean(hostedKey) }));
            return;
          }

          const target = req.headers["x-target-url"];
          const parsed = new URL(String(target || ""));
          if (!ALLOWED_ORIGINS.has(parsed.origin)) {
            res.statusCode = 403;
            res.end(JSON.stringify({ error: { message: "Disallowed target origin" } }));
            return;
          }

          const chunks = [];
          for await (const chunk of req) chunks.push(chunk);
          const bodyBuf = chunks.length ? Buffer.concat(chunks) : undefined;

          const headers = {};
          for (const h of ["content-type", "authorization", "x-api-key", "anthropic-version", "http-referer", "x-title", "accept"]) {
            if (req.headers[h]) headers[h] = req.headers[h];
          }

          if (req.headers["x-use-hosted-key"] === "1") {
            if (parsed.origin !== "https://openrouter.ai" || parsed.pathname.startsWith("/api/v1/key")) {
              res.statusCode = 403;
              res.setHeader("Content-Type", "application/json");
              res.end(JSON.stringify({ error: { message: "Hosted key is restricted to OpenRouter chat endpoints." } }));
              return;
            }
            if (!hostedKey) {
              res.statusCode = 503;
              res.setHeader("Content-Type", "application/json");
              res.end(
                JSON.stringify({
                  error: {
                    code: "NO_HOSTED_KEY",
                    message: "Built-in AI server key is not configured. Please add your own API key in Settings.",
                  },
                })
              );
              return;
            }
            headers.authorization = `Bearer ${hostedKey}`;
          }

          const upstream = await fetch(parsed.toString(), {
            method: req.method,
            headers,
            body: req.method === "GET" || req.method === "HEAD" ? undefined : bodyBuf,
          });

          res.statusCode = upstream.status;
          const ct = upstream.headers.get("content-type");
          if (ct) res.setHeader("Content-Type", ct);

          if (!upstream.body) {
            res.end();
            return;
          }
          const reader = upstream.body.getReader();
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            res.write(Buffer.from(value));
          }
          res.end();
        } catch (err) {
          res.statusCode = 502;
          res.end(JSON.stringify({ error: { message: err?.message || "Proxy error" } }));
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const getHostedKey = () => env.OPENROUTER_API_KEY || process.env.OPENROUTER_API_KEY || "";
  return {
    plugins: [react(), tailwindcss(), localApiProxyPlugin(getHostedKey)],
    build: {
      target: "esnext",
    },
    server: {
      port: 5173,
    },
  };
});
