import { composeReplacer, type QuietStringifyReplacer } from './core/compose-replacer';
import { QuietJsonParserUnsafeKeyError } from './core/errors';
import {
  resolveUnsafeKeyActions,
  type QuietJsonUnsafeKeyAction,
} from './core/omit-unsafe';
import { invokeOnError, type QuietJsonParserOnError } from './core/on-error';

export type { QuietStringifyReplacer };

/**
 * Settings for `quietStringify`. Prefer this object form so future options
 * (omit keys and similar) can be added without new positional args.
 */
export interface QuietStringifyOptions {
  /**
   * Value returned when serialization throws, yields a non-string, or `onError` throws.
   */
  readonly fallback: string;
  /**
   * Indent passed through to `JSON.stringify`.
   * A number is that many spaces. A string is the indent text. `JSON.stringify` keeps at most 10 characters.
   * Omit for a single line.
   */
  readonly space?: number | string;
  /**
   * Called after unsafe-key actions run.
   * A function matches `JSON.stringify`: `this` is the holder, and `toJSON` runs first,
   * so a `Date` is already an ISO string. A `BigInt` can be converted here.
   * An array lists object keys to keep. Array elements are still serialized.
   * Omitted unsafe keys stay dropped even when the function returns them or the array lists them.
   * Object key order stays the object's own order.
   */
  readonly replacer?: QuietStringifyReplacer;
  /**
   * Action for `__proto__` and `prototype`.
   * `omit` drops the key. `ignore` keeps it. `error` throws {@link QuietJsonParserUnsafeKeyError}.
   */
  readonly protoAction?: QuietJsonUnsafeKeyAction;
  /**
   * Action for `constructor` when its value is an object that contains `prototype`.
   * `omit` drops the key. `ignore` keeps it. `error` throws {@link QuietJsonParserUnsafeKeyError}.
   * A `constructor` value that is not that shape is kept.
   */
  readonly constructorAction?: QuietJsonUnsafeKeyAction;
  /**
   * Called with the caught error when `JSON.stringify` throws, including a throwing `replacer` or `toJSON`.
   * Not called when the result is not a string.
   * Not called when `protoAction` or `constructorAction` is invalid, or when an unsafe-key action throws.
   * A throw from this callback is swallowed, and `fallback` is still returned.
   * See {@link QuietJsonParserOnError}.
   */
  readonly onError?: QuietJsonParserOnError;
}

/**
 * Options for the positional third argument (without `fallback`).
 */
export type QuietStringifyExtraOptions = Omit<QuietStringifyOptions, 'fallback'>;

/**
 * Resolve positional or options-object arguments into {@link QuietStringifyOptions}.
 *
 * @param fallbackOrOptions - Fallback string, or a full options object
 * @param onErrorOrOptions - Legacy `onError` callback, or extra options without `fallback`
 * @returns Normalized options including `fallback`
 */
const toStringifyOptions = (
  fallbackOrOptions: string | QuietStringifyOptions,
  onErrorOrOptions?: QuietJsonParserOnError | QuietStringifyExtraOptions,
): QuietStringifyOptions => {
  if (typeof fallbackOrOptions !== 'string') {
    return fallbackOrOptions;
  }
  if (typeof onErrorOrOptions === 'function') {
    return { fallback: fallbackOrOptions, onError: onErrorOrOptions };
  }
  return { fallback: fallbackOrOptions, ...onErrorOrOptions };
};

type QuietStringifyOverload = {
  /**
   * Stringifies a value using an options object (`fallback` required).
   *
   * @param value - Value to serialize
   * @param options - Stringify options including `fallback`
   * @returns The JSON string, or `fallback`
   * @throws {@link ./core/errors.QuietJsonParserOptionsError} when `protoAction` or `constructorAction` is invalid
   * @throws {@link QuietJsonParserUnsafeKeyError} when `protoAction` or `constructorAction` is `error` and a matching key is found
   */
  (value: unknown, options: QuietStringifyOptions): string;
  /**
   * Stringifies a value with a positional `fallback` (and optional `onError` or extra options).
   *
   * @param value - Value to serialize
   * @param fallback - Value returned when serialization fails, yields a non-string, or `onError` throws
   * @param onErrorOrOptions - Optional `onError` callback, or options with `space`, `replacer`, unsafe-key actions, and `onError`
   * @returns The JSON string, or `fallback`
   * @throws {@link ./core/errors.QuietJsonParserOptionsError} when `protoAction` or `constructorAction` is invalid
   * @throws {@link QuietJsonParserUnsafeKeyError} when `protoAction` or `constructorAction` is `error` and a matching key is found
   */
  (
    value: unknown,
    fallback: string,
    onErrorOrOptions?: QuietJsonParserOnError | QuietStringifyExtraOptions,
  ): string;
};

/**
 * Stringifies a value while handling prototype-pollution-prone keys
 * (`__proto__`, `prototype`, and `constructor` only when it contains `prototype`).
 * `protoAction` and `constructorAction` choose `error`, `omit`, or `ignore`. The default is `omit`.
 * `space` and `replacer` are applied with `JSON.stringify` after those actions run.
 * Returns `fallback` when the value cannot be serialized (circular refs, BigInt,
 * throwing `toJSON`, a throwing `replacer`, or a result that is not a string such as `undefined`).
 * A non-string result does not call `onError`. A throw from `onError` is swallowed.
 *
 * Prefer {@link QuietStringifyOptions} so the API can grow without new positional parameters.
 * The positional `(value, fallback, onErrorOrOptions?)` form remains supported.
 *
 * @throws {@link ./core/errors.QuietJsonParserOptionsError} when `protoAction` or `constructorAction` is invalid
 * @throws {@link QuietJsonParserUnsafeKeyError} when `protoAction` or `constructorAction` is `error` and a matching key is found
 */
export const quietStringify: QuietStringifyOverload = (
  value: unknown,
  fallbackOrOptions: string | QuietStringifyOptions,
  onErrorOrOptions?: QuietJsonParserOnError | QuietStringifyExtraOptions,
): string => {
  const {
    fallback,
    onError: reportError,
    space,
    replacer,
    protoAction,
    constructorAction,
  } = toStringifyOptions(
    fallbackOrOptions,
    onErrorOrOptions,
  );
  const unsafeKeyActions = resolveUnsafeKeyActions({ protoAction, constructorAction });

  try {
    const json: unknown = JSON.stringify(
      value,
      composeReplacer(replacer, unsafeKeyActions),
      space,
    );
    if (typeof json !== 'string') {
      return fallback;
    }
    return json;
  } catch (error) {
    // `error` is an opted-in detection. Do not hide it behind fallback or onError.
    if (error instanceof QuietJsonParserUnsafeKeyError) {
      throw error;
    }
    invokeOnError(reportError, error);
    return fallback;
  }
};
