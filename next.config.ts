import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  serverExternalPackages: ["sql.js"],
  experimental: { useTypeScriptCli: false },
  outputFileTracingExcludes: { "/*": ["./data/local-documents/**/*", "./.desktop-build/**/*", "./dist/**/*", "./.git/**/*", "./recovery/**/*", "./translations/**/*", "./tmp/**/*", "./output/**/*"] },
  outputFileTracingIncludes: {
    "/api/papers/**/*": ["./node_modules/sql.js/package.json", "./node_modules/sql.js/dist/sql-wasm.js", "./node_modules/sql.js/dist/sql-wasm.wasm"],
    "/api/pdf-worker": ["./node_modules/pdfjs-dist/build/pdf.worker.min.mjs"],
    "/papers/**/*": ["./data/citation-maps/**/*.json"],
    "/topics/**/*": ["./data/citation-maps/**/*.json"],
  },
  cacheComponents: true,
  partialPrefetching: true,
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  devIndicators: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
