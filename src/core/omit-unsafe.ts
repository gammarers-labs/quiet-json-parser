import { QuietJsonParserOptionsError, QuietJsonParserUnsafeKeyError } from './errors';

// JSON keys used in prototype-pollution payloads. Handled during parse/stringify.
const PROTO_KEY = '__proto__';
const PROTOTYPE_KEY = 'prototype';
const CONSTRUCTOR_KEY = 'constructor';

/**
 * Action taken when an unsafe key is found.
 */
export const UNSAFE_KEY_ACTION = Object.freeze({
  ERROR: 'error',
  OMIT: 'omit',
  IGNORE: 'ignore',
} as const);

/**
 * Allowed values for `protoAction` and `constructorAction`.
 */
export type QuietJsonUnsafeKeyAction =
  (typeof UNSAFE_KEY_ACTION)[keyof typeof UNSAFE_KEY_ACTION];

/**
 * Caller-supplied unsafe-key actions. Typed as `unknown` so a bad runtime value can be rejected.
 */
export interface QuietJsonUnsafeKeyActionOptions {
  readonly protoAction?: unknown;
  readonly constructorAction?: unknown;
}

/**
 * Unsafe-key actions after defaults and validation.
 */
export interface ResolvedUnsafeKeyActions {
  readonly protoAction: QuietJsonUnsafeKeyAction;
  readonly constructorAction: QuietJsonUnsafeKeyAction;
}

const DEFAULT_UNSAFE_KEY_ACTIONS: ResolvedUnsafeKeyActions = Object.freeze({
  protoAction: UNSAFE_KEY_ACTION.OMIT,
  constructorAction: UNSAFE_KEY_ACTION.OMIT,
});

const INVALID_PROTO_ACTION = 'protoAction must be error, omit, or ignore';
const INVALID_CONSTRUCTOR_ACTION = 'constructorAction must be error, omit, or ignore';

type InvalidUnsafeKeyActionField = 'protoAction' | 'constructorAction';

const INVALID_UNSAFE_KEY_ACTION_REASON: Record<InvalidUnsafeKeyActionField, string> = {
  protoAction: INVALID_PROTO_ACTION,
  constructorAction: INVALID_CONSTRUCTOR_ACTION,
};

/**
 * True when the value is a non-null object that is not an array.
 *
 * @param value - Candidate JSON value
 * @returns Whether the value is a plain object
 */
const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
};

/**
 * True when a `constructor` value is the dangerous `{ prototype: ... }` shape.
 *
 * @param value - Candidate `constructor` property value
 * @returns Whether the value is a plain object with an own `prototype` key
 */
const isUnsafeConstructorValue = (value: unknown): boolean => {
  if (!isPlainObject(value)) {
    return false;
  }
  return Object.prototype.hasOwnProperty.call(value, PROTOTYPE_KEY);
};

/**
 * True when an action is omitted or is `error`, `omit`, or `ignore`.
 *
 * @param value - Raw `protoAction` or `constructorAction`
 * @returns Whether the option may be applied
 */
const isOptionalUnsafeKeyAction = (value: unknown): boolean => {
  if (value === undefined) {
    return true;
  }
  return value === UNSAFE_KEY_ACTION.ERROR
    || value === UNSAFE_KEY_ACTION.OMIT
    || value === UNSAFE_KEY_ACTION.IGNORE;
};

/**
 * Name only the actions that are present and invalid.
 * Callers pass one or more fields. An empty list is not used.
 *
 * @param fields - Invalid action names, `protoAction` before `constructorAction`
 * @returns Error message for {@link QuietJsonParserOptionsError}
 */
const invalidUnsafeKeyActionsMessage = (
  fields: readonly InvalidUnsafeKeyActionField[],
): string => {
  const reasons = fields.map((field) => INVALID_UNSAFE_KEY_ACTION_REASON[field]);
  return `Invalid unsafe key actions: ${reasons.join(', ')}.`;
};

/**
 * Resolve omitted actions to `omit` and reject any other value.
 *
 * @param options - `protoAction` and `constructorAction` from the caller
 * @returns Actions with defaults filled in
 * @throws {@link QuietJsonParserOptionsError} when a set action is not `error`, `omit`, or `ignore`
 */
export const resolveUnsafeKeyActions = (
  options: QuietJsonUnsafeKeyActionOptions,
): ResolvedUnsafeKeyActions => {
  const fields: InvalidUnsafeKeyActionField[] = [];
  if (!isOptionalUnsafeKeyAction(options.protoAction)) {
    fields.push('protoAction');
  }
  if (!isOptionalUnsafeKeyAction(options.constructorAction)) {
    fields.push('constructorAction');
  }

  // A bad action is a caller bug. Swallowing it as a parse or stringify failure would hide a disabled guard.
  if (fields.length > 0) {
    throw new QuietJsonParserOptionsError(invalidUnsafeKeyActionsMessage(fields));
  }

  return {
    protoAction: options.protoAction === undefined
      ? DEFAULT_UNSAFE_KEY_ACTIONS.protoAction
      : options.protoAction as QuietJsonUnsafeKeyAction,
    constructorAction: options.constructorAction === undefined
      ? DEFAULT_UNSAFE_KEY_ACTIONS.constructorAction
      : options.constructorAction as QuietJsonUnsafeKeyAction,
  };
};

/**
 * Action for a property, or `undefined` when the property is safe.
 *
 * @param key - Property name
 * @param value - Property value (used to detect `constructor.prototype`)
 * @param actions - Resolved `protoAction` and `constructorAction`
 * @returns The action to apply, or `undefined` when the key is safe
 */
const actionForUnsafeKey = (
  key: string,
  value: unknown,
  actions: ResolvedUnsafeKeyActions,
): QuietJsonUnsafeKeyAction | undefined => {
  if (key === PROTO_KEY || key === PROTOTYPE_KEY) {
    return actions.protoAction;
  }
  if (key !== CONSTRUCTOR_KEY) {
    return undefined;
  }
  if (!isUnsafeConstructorValue(value)) {
    return undefined;
  }
  return actions.constructorAction;
};

/**
 * Apply `protoAction` or `constructorAction` to one property.
 *
 * @param key - Property name
 * @param value - Property value
 * @param actions - Resolved unsafe-key actions
 * @returns The original value, or `undefined` to omit the property
 * @throws {@link QuietJsonParserUnsafeKeyError} when the matching action is `error`
 */
export const applyUnsafeKeyAction = (
  key: string,
  value: unknown,
  actions: ResolvedUnsafeKeyActions = DEFAULT_UNSAFE_KEY_ACTIONS,
): unknown => {
  const action = actionForUnsafeKey(key, value, actions);
  if (action === undefined) {
    return value;
  }
  if (action === UNSAFE_KEY_ACTION.IGNORE) {
    return value;
  }
  if (action === UNSAFE_KEY_ACTION.OMIT) {
    return undefined;
  }
  throw new QuietJsonParserUnsafeKeyError(key);
};

/**
 * True when the matching action is `omit`.
 *
 * @param key - Property name
 * @param value - Property value
 * @param actions - Resolved unsafe-key actions
 * @returns Whether the property should be dropped
 */
export const omitsUnsafeKey = (
  key: string,
  value: unknown,
  actions: ResolvedUnsafeKeyActions,
): boolean => {
  return actionForUnsafeKey(key, value, actions) === UNSAFE_KEY_ACTION.OMIT;
};

/**
 * JSON.stringify replacer that applies the default `omit` actions.
 *
 * @param key - Property name visited by JSON.stringify
 * @param value - Property value visited by JSON.stringify
 * @returns The original value, or `undefined` to omit the property
 */
export const omitUnsafeKey = (key: string, value: unknown): unknown => {
  return applyUnsafeKeyAction(key, value);
};

/**
 * Copy a property onto a sanitized object.
 * `defineProperty` keeps an own `__proto__` key instead of changing the prototype.
 *
 * @param target - Object that receives the sanitized property
 * @param key - Property name
 * @param value - Sanitized property value
 */
const setSanitizedProperty = (
  target: Record<string, unknown>,
  key: string,
  value: unknown,
): void => {
  Object.defineProperty(target, key, {
    value,
    enumerable: true,
    writable: true,
    configurable: true,
  });
};

/**
 * Applies unsafe-key actions to a parsed JSON value.
 * Inspects each object before recursing so `constructor.prototype` is still
 * visible (JSON.parse revivers run inside-out and would strip `prototype` first).
 *
 * @param value - Parsed JSON value
 * @param actions - Resolved unsafe-key actions. Omit for the default `omit` behavior
 * @returns A copy with the configured actions applied
 * @throws {@link QuietJsonParserUnsafeKeyError} when an action is `error` and a matching key is found
 */
export const omitUnsafeDeep = (
  value: unknown,
  actions: ResolvedUnsafeKeyActions = DEFAULT_UNSAFE_KEY_ACTIONS,
): unknown => {
  if (Array.isArray(value)) {
    return value.map((item) => omitUnsafeDeep(item, actions));
  }
  if (!isPlainObject(value)) {
    return value;
  }

  const result: Record<string, unknown> = {};
  for (const key of Object.keys(value)) {
    const nested = value[key];
    applyUnsafeKeyAction(key, nested, actions);
    if (omitsUnsafeKey(key, nested, actions)) {
      continue;
    }
    setSanitizedProperty(result, key, omitUnsafeDeep(nested, actions));
  }
  return result;
};
