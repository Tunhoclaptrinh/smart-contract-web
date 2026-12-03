/** The local dependency preview is only available in an explicitly configured Vite dev server. */
export const tv4DependencyFixtures =
  import.meta.env.DEV && import.meta.env.VITE_TV4_DEPENDENCY_FIXTURES === "1";

// The live-stack demo is intentionally scoped to the local Vite server.
export const tv4WorkflowDemo =
  import.meta.env.DEV &&
  !tv4DependencyFixtures &&
  typeof window !== "undefined" &&
  (window.location.hostname === "127.0.0.1" ||
    window.location.hostname === "localhost") &&
  window.location.port === "5183";
