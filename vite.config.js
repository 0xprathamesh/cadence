import { platform } from "./server/platform/index.js";

import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");

  async function install(server) {
    const hire = await platform({ ...process.env, ...env }, server.httpServer);
    server.middlewares.use("/api", hire);
  }
  return {
    server: {
      host: "127.0.0.1",
      fs: {
        deny: [
          "**/.env*",
          "**/.git/**",
          "**/.cadence/**",
          "**/*.db*",
          "**/*.{crt,pem}",
        ],
      },
      strictPort: true,
      cors: false,
    },
    plugins: [
      {
        name: "cadence",
        configureServer: install,
        configurePreviewServer: install,
      },
    ],
  };
});
