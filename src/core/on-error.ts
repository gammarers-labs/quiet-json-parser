/**
 * Callback invoked when a parse limit is exceeded, or when parse, validate, or stringify fails.
 *
 * @param error - The caught error, a limit error, or a {@link ./errors.QuietJsonParserValidateError} on shape mismatch
 */
export type QuietJsonParserOnError = (error: unknown) => void;

/**
 * Calls `onError` when it is set. A throw from the callback is swallowed so the
 * caller still receives `fallback`.
 *
 * @param onError - Optional observer
 * @param error - Failure passed to the observer
 */
export const invokeOnError = (
  onError: QuietJsonParserOnError | undefined,
  error: unknown,
): void => {
  if (!onError) {
    return;
  }
  try {
    onError(error);
  } catch {
    // quietParse / quietStringify still return fallback after a throwing observer.
  }
};
