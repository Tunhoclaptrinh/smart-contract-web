import { useCallback } from "react";
import { useSearchParams } from "react-router-dom";

/**
 * Whether a value is one of the choices given: narrows a string read from outside (the URL, a
 * stored setting) to the union of the choices.
 */
export function isOneOf<T extends string>(
  choices: readonly T[],
  value: string | null | undefined,
): value is T {
  return value != null && (choices as readonly string[]).includes(value);
}

/**
 * One choice kept in the URL's query (`?tab=signing`), so a link or a reload opens the same view.
 * A value that is not one of the choices reads as the fallback, and choosing the fallback removes
 * the parameter, so the plain address stays the default view. The history is replaced, not
 * pushed: switching tabs does not fill the Back button.
 */
export function useUrlChoice<T extends string>(
  key: string,
  choices: readonly T[],
  fallback: T,
): [T, (next: T) => void] {
  const [search, setSearch] = useSearchParams();
  const requested = search.get(key);
  const value = isOneOf(choices, requested) ? requested : fallback;
  const choose = useCallback(
    (next: T) =>
      setSearch(
        (current) => {
          const params = new URLSearchParams(current);
          if (next === fallback) params.delete(key);
          else params.set(key, next);
          return params;
        },
        { replace: true },
      ),
    [fallback, key, setSearch],
  );
  return [value, choose];
}
