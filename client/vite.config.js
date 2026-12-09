import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import fs from "fs";
import path from "path";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const https =
    env.VITE_HTTPS_KEY && env.VITE_HTTPS_CERT
      ? {
          key: fs.readFileSync(env.VITE_HTTPS_KEY),
          cert: fs.readFileSync(env.VITE_HTTPS_CERT),
          ...(env.VITE_HTTPS_CA ? { ca: fs.readFileSync(env.VITE_HTTPS_CA) } : {}),
        }
      : false;

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
        "@talentscout/shared": path.resolve(
          __dirname,
          "../packages/shared/src/index.ts"
        ),
      },
    },
    server: {
      port: 5000,
      strictPort: false,
      host: "0.0.0.0",
      allowedHosts: true,
      https,
      proxy: {
        "/api": {
          target: env.VITE_API_PROXY_TARGET || "http://localhost:3000",
          changeOrigin: true,
          configure: (proxy) => {
            proxy.on("error", (_err, _req, res) => {
              if (!res.headersSent) {
                res.writeHead(503, { "Content-Type": "application/json" });
                res.end(JSON.stringify({ message: "Backend server is not reachable" }));
              }
            });
          },
        },
        "/uploads": {
          target: env.VITE_API_PROXY_TARGET || "http://localhost:3000",
          changeOrigin: true,
          configure: (proxy) => {
            proxy.on("error", (_err, _req, res) => {
              if (!res.headersSent) {
                res.writeHead(503, { "Content-Type": "application/json" });
                res.end(JSON.stringify({ message: "Backend server is not reachable." }));
              }
            });
          },
        },
      },
      headers: {
        "X-Frame-Options": "DENY",
        "X-Content-Type-Options": "nosniff",
        "X-XSS-Protection": "1; mode=block",
      },
    },
  };
});
