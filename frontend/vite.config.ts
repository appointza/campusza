import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import { componentTagger } from "lovable-tagger";

function stripSlash(url: string): string {
  return String(url || "").replace(/\/+$/, "");
}

function readUrls(filePath: string): { backendListen: string; frontendApiBaseUrl: string } | null {
  if (!fs.existsSync(filePath)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
    return {
      backendListen: String(parsed.backendListen || "").trim().replace(/\/+$/, ""),
      frontendApiBaseUrl: String(parsed.frontendApiBaseUrl || "").trim().replace(/\/+$/, ""),
    };
  } catch {
    return null;
  }
}

const buildRoot = stripSlash(process.env.CAMPUSZA_BUILD_OUT || "").replace(/\\/g, "/");
const wwwrootOutDir = buildRoot
  ? path.resolve(`${buildRoot}/wwwroot`)
  : path.resolve(__dirname, "dist");
const urlsBuildPath = buildRoot ? path.resolve(buildRoot, "campusza-urls.json") : "";
const urlsPublicPath = path.resolve(__dirname, "public/campusza-urls.json");
const urls =
  (urlsBuildPath ? readUrls(urlsBuildPath) : null) ||
  readUrls(urlsPublicPath) ||
  { backendListen: "http://0.0.0.0:5052", frontendApiBaseUrl: "" };

export default defineConfig(({ mode }) => ({
  base: "/",
  build: {
    outDir: wwwrootOutDir,
    assetsDir: "assets",
    emptyOutDir: true,
    sourcemap: mode === "development",
    chunkSizeWarningLimit: 1200,
  },
  server: {
    host: "::",
    // Quick tunnels use a new hostname each time. Allow them so a remote browser can open the dev server.
    allowedHosts: [".trycloudflare.com"],
    port: Number(process.env.PORT) || 8087,
    hmr: {
      overlay: false,
      // 443 so the browser's https tunnel can open the hot-reload socket.
      clientPort: 443,
    },
    proxy: {
      "/api": { target: "http://localhost:5052", changeOrigin: true },
      // Do not proxy — serve `public/campusza-urls.json` when the API is offline (avoids 500 on boot).
    },
  },
  plugins: [
    react(),
    mode === "development" && componentTagger(),
    buildRoot && {
      name: "campusza-urls-single-file",
      closeBundle() {
        fs.rmSync(path.join(wwwrootOutDir, "campusza-urls.json"), { force: true });
        if (urlsBuildPath && !fs.existsSync(urlsBuildPath) && fs.existsSync(urlsPublicPath)) {
          fs.mkdirSync(path.dirname(urlsBuildPath), { recursive: true });
          fs.copyFileSync(urlsPublicPath, urlsBuildPath);
        }
        if (urlsBuildPath) {
          console.log(`[campusza] URL config: ${urlsBuildPath}`);
        }
      },
    },
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
