import { defineConfig } from "vite";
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

function localApiProxyPlugin() {
  return {
    name: "docuspace-local-api-proxy",
    configureServer(server) {
      server.middlewares.use("/api/proxy", async (req, res) => {
        try {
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

export default defineConfig({
  plugins: [react(), tailwindcss(), localApiProxyPlugin()],
  build: {
    target: "esnext",
  },
  server: {
    port: 5173,
  },
});
