import { useCallback, useState } from "react";

interface Codec<T> {
  /** Plain JSON of the value (dates as strings, …). */
  write: (value: T) => unknown;
  /** The value back, or undefined when the stored data no longer fits. */
  read: (stored: unknown) => T | undefined;
}

/** Values that are JSON already; one object, so the callbacks below stay stable. */
const plain: Codec<unknown> = {
  write: (value) => value,
  read: (stored) => stored,
};

/**
 * Unsaved form input kept in this browser under `key`, so a reload or a closed tab does not lose
 * it. Only what the user typed before the service accepted it: once saved, the service holds the
 * truth and the draft is cleared. Storage may be unavailable (private window, quota); the form
 * then simply works without it.
 */
export function usePersistentDraft<T>(
  key: string,
  codec: Codec<T> = plain as Codec<T>,
) {
  const [draft, setDraft] = useState<T | undefined>(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? undefined : codec.read(JSON.parse(raw));
    } catch {
      return undefined;
    }
  });

  // `draft` is what this visit opened with; saving only writes, so typing does not re-render.
  const save = useCallback(
    (value: T) => {
      try {
        localStorage.setItem(key, JSON.stringify(codec.write(value)));
      } catch {
        // Not kept across reloads; the form still holds the value.
      }
    },
    [key, codec],
  );

  const clear = useCallback(() => {
    setDraft(undefined);
    try {
      localStorage.removeItem(key);
    } catch {
      // Nothing was stored.
    }
  }, [key]);

  return { draft, save, clear };
}
