/** The local dependency preview is only available in an explicitly configured Vite dev server. */
export const tv4DependencyFixtures =
  import.meta.env.DEV && import.meta.env.VITE_TV4_DEPENDENCY_FIXTURES === "1";
