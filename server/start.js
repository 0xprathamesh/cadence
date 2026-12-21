import { platform } from "./platform/index.js";
import { routeOf } from "../src/routes.js";

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";

const mime = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".jpg": "image/jpeg",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".woff2": "font/woff2",
};
const port = Number(process.env.PORT || 4173);
const server = createServer(
  { requestTimeout: 15000, headersTimeout: 8000 },
  async (req, res) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader(
      "Permissions-Policy",
      "camera=(self), microphone=(self), geolocation=()",
    );
    res.setHeader(
      "Content-Security-Policy",
      `default-src 'self'; img-src 'self' data:; worker-src 'self' blob:; connect-src 'self' ws://127.0.0.1:${port} ws://localhost:${port}; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'`,
    );
    if (req.url.startsWith("/api/")) {
      req.url = req.url.slice(4);
      return hire(req, res);
    }
    const pathname = req.url.split("?")[0];
    const path = routeOf(pathname) !== "missing" ? "/index.html" : pathname;
    if (
      !["GET", "HEAD"].includes(req.method) ||
      !/^\/(index\.html|capture\.js|assets\/[\w.-]+\.(js|mjs|css|woff2|jpg))$/.test(
        path,
      )
    ) {
      res.writeHead(404);
      return res.end();
    }
    try {
      const data = await readFile(
        new URL(
          (process.env.CADENCE_PREVIEW === "1"
            ? "../dist-preview"
            : "../dist") + path,
          import.meta.url,
        ),
      );
      res.writeHead(200, {
        "Content-Type": mime[extname(path)],
        "Cache-Control": path.startsWith("/assets/")
          ? "public,max-age=31536000,immutable"
          : "no-cache",
      });
      res.end(data);
    } catch {
      res.writeHead(404);
      res.end();
    }
  },
);
const hire = await platform(process.env, server);
server.listen(port, "127.0.0.1", () =>
  console.log("Cadence listening on http://127.0.0.1:" + port),
);
for (const signal of ["SIGTERM", "SIGINT"])
  process.once(signal, () => {
    server.close();
    setTimeout(() => process.exit(0), 4000).unref();
  });
