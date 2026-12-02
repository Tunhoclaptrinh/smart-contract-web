/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { visualizer } from "rollup-plugin-visualizer";
import { readFileSync } from "node:fs";
import { fileURLToPath, URL } from "node:url";

const apiTarget = process.env.VITE_API_PROXY ?? "http://127.0.0.1:3000";
/** The remote signing service (apps/signer), reached by devices through this gateway path. */
const signerTarget = process.env.VITE_SIGNER_PROXY ?? "http://127.0.0.1:3200";
const proxy = {
  "/api": apiTarget,
  "/signer-api": {
    target: signerTarget,
    rewrite: (path: string) => path.replace(/^\/signer-api/, ""),
  },
};
const { version } = JSON.parse(
  readFileSync(new URL("./package.json", import.meta.url), "utf8"),
) as { version: string };

/** Preload primary Latin and Vietnamese Plus Jakarta Sans woff2 faces to avoid font-discovery delay on LCP. */
function preloadFontsPlugin(): Plugin {
  return {
    name: "preload-primary-fonts",
    enforce: "post",
    transformIndexHtml(html, ctx) {
      if (!ctx.bundle) return html;
      const links = Object.keys(ctx.bundle)
        .filter((file) =>
          /assets\/plus-jakarta-sans-(latin|vietnamese)-wght-normal-.*\.woff2$/.test(
            file,
          ),
        )
        .sort()
        .map(
          (file) =>
            `    <link rel="preload" href="/${file}" as="font" type="font/woff2" crossorigin />`,
        );
      return links.length
        ? html.replace("</head>", `${links.join("\n")}\n  </head>`)
        : html;
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    preloadFontsPlugin(),
    ...(process.env.ANALYZE === "1"
      ? [
          visualizer({
            filename: "docs/hieu-nang/bundle-visualizer.html",
            gzipSize: true,
            open: false,
          }),
        ]
      : []),
  ],
  define: { __APP_VERSION__: JSON.stringify(version) },
  resolve: {
    // Share singleton contexts across workspace packages and their pnpm peer variants.
    dedupe: [
      "react",
      "react-dom",
      "i18next",
      "react-i18next",
      "@tanstack/react-query",
    ],
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    // Component and hook tests run in a browser-like DOM; pure helpers need none.
    environment: "jsdom",
    testTimeout: 15_000,
    // A lazy route chunk can finish loading after its test and the environment are gone; the
    // import then fails with a teardown error that no test can handle. Every other error counts.
    onUnhandledError(error) {
      if (error.name === "EnvironmentTeardownError") return false;
    },
    include: ["src/**/*.test.{ts,tsx}"],
    setupFiles: ["src/test/setup.ts"],
    coverage: {
      provider: "v8",
      // The logic the team writes: state, auth, helpers and feature logic. Ported UI kit
      // components and page markup are covered by the screens' interaction tests instead.
      include: [
        "src/shared/state/**",
        "src/shared/auth/Can.tsx",
        "src/shared/lib/**",
        "src/features/*/lib/**",
        "src/features/*/hooks/**",
      ],
      exclude: ["**/*.test.*"],
      thresholds: { lines: 50, statements: 50, functions: 50, branches: 50 },
    },
  },
  server: {
    port: 5173,
    proxy,
    // Allow external hosts (Cloudflare Tunnel, ngrok…) during development.
    // This only affects the Vite dev server, never the production nginx build.
    allowedHosts: true,
  },
  preview: { port: 4173, proxy },
  build: {
    // Ant Design is one shared, long-cached chunk (~365 kB gzip); everything else stays well below.
    chunkSizeWarningLimit: 1300,
    rolldownOptions: {
      output: {
        // Long-lived vendor chunks cache across releases; feature pages stay lazy per route.
        codeSplitting: {
          groups: [
            {
              name: "vendor-react",
              test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/,
              priority: 40,
            },
            {
              name: "vendor-icons",
              test: /node_modules[\\/]@ant-design[\\/]icons/,
              priority: 35,
            },
            {
              name: "vendor-tanstack",
              test: /node_modules[\\/]@tanstack[\\/]/,
              priority: 30,
            },
            {
              name: "vendor-state",
              test: /node_modules[\\/](@reduxjs[\\/]toolkit|react-redux)[\\/]/,
              priority: 28,
            },
            {
              name: "vendor-i18n",
              test: /node_modules[\\/](i18next|react-i18next|i18next-browser-languagedetector)[\\/]/,
              priority: 26,
            },
            {
              name: "scw-ui",
              test: /packages[\\/]ui[\\/]src[\\/]/,
              priority: 15,
            },
            {
              name: "scw-contracts",
              test: /packages[\\/]contracts[\\/]src[\\/]/,
              priority: 15,
            },
            {
              name: "vendor-antd",
              test: /node_modules[\\/](antd|@ant-design|@rc-component|rc-[^\\/]+|@emotion|dayjs)[\\/]/,
              priority: 20,
            },
            {
              name: "vendor",
              test: /node_modules[\\/]/,
              priority: 10,
            },
          ],
        },
      },
    },
  },
});
