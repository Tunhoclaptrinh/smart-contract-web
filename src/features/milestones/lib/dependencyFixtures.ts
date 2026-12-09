/** The local dependency preview is only available in an explicitly configured Vite dev server. */
export const tv4DependencyFixtures =
  import.meta.env.DEV && import.meta.env.VITE_TV4_DEPENDENCY_FIXTURES === "1";

// A development server uses the live workflow unless the demo is requested.
export const tv4WorkflowDemo =
  import.meta.env.DEV &&
  !tv4DependencyFixtures &&
  import.meta.env.VITE_TV4_WORKFLOW_DEMO === "1";
