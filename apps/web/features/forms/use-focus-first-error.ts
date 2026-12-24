import { useEffect, useRef } from "react";

/**
 * After a refused submit, moves focus to the first field marked invalid, so a
 * keyboard or screen-reader user lands on what needs fixing.
 */
export function useFocusFirstError<Element extends HTMLElement>(
  errorCount: number,
  attempt: number,
) {
  const container = useRef<Element>(null);
  useEffect(() => {
    if (errorCount === 0) return;
    container.current
      ?.querySelector<HTMLElement>('[aria-invalid="true"]')
      ?.focus();
  }, [errorCount, attempt]);
  return container;
}
