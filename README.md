# Quiet Json Parser

[![npm version](https://img.shields.io/npm/v/quiet-json-parser?style=flat-square)](https://www.npmjs.com/package/quiet-json-parser)
[![license](https://img.shields.io/npm/l/quiet-json-parser?style=flat-square)](https://www.npmjs.com/package/quiet-json-parser)
[![Node.js](https://img.shields.io/node/v/quiet-json-parser?style=flat-square)](https://www.npmjs.com/package/quiet-json-parser)
[![build](https://img.shields.io/github/actions/workflow/status/gammarers-labs/quiet-json-parser/build.yml?label=build&style=flat-square)](https://github.com/gammarers-labs/quiet-json-parser/actions/workflows/build.yml)

A small helper to parse and stringify JSON safely by handling keys commonly used for prototype pollution. Invalid input and serialization failures return a fallback, and parse results can be checked at runtime with an optional type guard.

## Features

- Parse JSON while handling `__proto__` and `prototype` keys, and `constructor` only when its value is an object that contains `prototype`
- Choose `error`, `omit`, or `ignore` with `protoAction` and `constructorAction`; omitted actions drop the matching keys
- Stringify values with a replacer that applies the same actions, with optional `space` and a custom `replacer` applied after those actions
- Return a fallback value for nullish, empty, or invalid JSON input, and for stringify failures
- Optional `maxBytes` and `maxDepth` checks before parse, so oversized or deeply nested input returns `fallback` without parsing
- Options objects (`QuietParseOptions` / `QuietStringifyOptions`) as the preferred API, with room to grow
- Optional `onError` callback for limit failures, parse failures, and stringify failures
- Optional `reviver` for `quietParse`, passed to `JSON.parse`; unsafe-key actions run on the value it returns
- Optional `validate` for `quietParse` (type guard or predicate); mismatch returns `fallback`
- TypeScript generics; runtime shape is checked only when `validate` is provided
- Positional `(value, fallback, onErrorOrOptions?)` overloads remain available for compatibility

## Installation

### npm

```bash
npm install quiet-json-parser
```

### yarn

```bash
yarn add quiet-json-parser
```

### pnpm

```bash
pnpm add quiet-json-parser
```

## Usage

```ts
import { quietParse, quietStringify } from 'quiet-json-parser';

interface Config {
  name: string;
  enabled: boolean;
}

const fallback: Config = { name: 'default', enabled: false };

const config = quietParse('{"name":"ada","enabled":true}', { fallback });

const json = quietStringify(config, { fallback: '{}' });
```

Invalid or missing input returns the fallback. Pass `onError` to observe parse or stringify failures:

```ts
const fromMissing = quietParse(undefined, { fallback });

const fromInvalid = quietParse('{', {
  fallback,
  onError: (error) => {
    console.error('failed to parse config', error);
  },
});

const circular: Record<string, unknown> = { name: 'ada' };
circular.self = circular;
const fromCircular = quietStringify(circular, {
  fallback: '{}',
  onError: (error) => {
    console.error('failed to stringify config', error);
  },
});
```

For untrusted input, set `maxBytes` and `maxDepth`. Text over either limit is not parsed:

```ts
import {
  QuietJsonParserMaxBytesError,
  QuietJsonParserMaxDepthError,
  quietParse,
} from 'quiet-json-parser';

const untrustedJson = '{"name":"ada","enabled":true}';

const fromUntrusted = quietParse(untrustedJson, {
  fallback,
  maxBytes: 65536,
  maxDepth: 20,
  onError: (error) => {
    if (error instanceof QuietJsonParserMaxBytesError) {
      console.error('config payload is too large');
      return;
    }
    if (error instanceof QuietJsonParserMaxDepthError) {
      console.error('config nesting is too deep');
      return;
    }
    console.error('failed to parse config', error);
  },
});
```

Pass `validate` to check the sanitized parse result at runtime. On mismatch, `quietParse` returns `fallback` and calls `onError` with `QuietJsonParserValidateError`:

```ts
import { QuietJsonParserValidateError, quietParse } from 'quiet-json-parser';

const isConfig = (value: unknown): value is Config => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  if (!('name' in value) || !('enabled' in value)) {
    return false;
  }
  return typeof value.name === 'string' && typeof value.enabled === 'boolean';
};

const fromValidated = quietParse('{"name":"ada"}', {
  fallback,
  validate: isConfig,
  onError: (error) => {
    if (error instanceof QuietJsonParserValidateError) {
      console.error('config shape mismatch');
      return;
    }
    console.error('failed to parse config', error);
  },
});
```

`space` and `replacer` follow `JSON.stringify` after unsafe-key actions run. `toJSON` runs before `replacer`, so a `Date` is already an ISO string. Convert a `BigInt` in the replacer:

```ts
const pretty = quietStringify({ name: 'ada', n: 1n }, {
  fallback: '{}',
  space: 2,
  replacer: (_key, value) => (typeof value === 'bigint' ? value.toString() : value),
});
```

`protoAction` and `constructorAction` choose how unsafe keys are handled. `error` throws `QuietJsonParserUnsafeKeyError` and does not return `fallback`:

```ts
import { QuietJsonParserUnsafeKeyError, quietParse } from 'quiet-json-parser';

try {
  quietParse('{"name":"ada","enabled":true,"__proto__":{"polluted":true}}', {
    fallback,
    protoAction: 'error',
    constructorAction: 'error',
  });
} catch (error) {
  if (error instanceof QuietJsonParserUnsafeKeyError) {
    console.error('unsafe key in config', error);
  }
}
```

`reviver` is passed to `JSON.parse`. Unsafe-key actions run on the value it returns, before `validate`:

```ts
const revived = quietParse('{"n":"1"}', {
  fallback: null,
  reviver: (key, value) => (key === 'n' ? Number(value) : value),
});
```

Positional arguments still work:

```ts
quietParse('{', fallback, (error) => {
  console.error(error);
});
quietStringify(circular, '{}', (error) => {
  console.error(error);
});
```

## Options

`quietParse(jsonString, options)` (preferred)

| Parameter | Type | Description |
| --- | --- | --- |
| `jsonString` | `string \| undefined \| null` | JSON text to parse. Nullish or empty values skip parsing and return `fallback`. |
| `options` | `QuietParseOptions<T>` | Parse settings. `fallback` is required. |

`QuietParseOptions<T>`

| Option | Type | Description |
| --- | --- | --- |
| `fallback` | `T` | Value returned when input is missing/empty, a limit is exceeded, parsing fails, `validate` rejects the value, or `onError` throws. |
| `maxBytes` | `number` (optional) | Maximum UTF-8 byte length of `jsonString`. Checked before `JSON.parse`. When the text is larger, parsing is skipped, `onError` receives `QuietJsonParserMaxBytesError`, and the function returns `fallback`. Omit for no size limit. Not applied to nullish or empty input. |
| `maxDepth` | `number` (optional) | Maximum nesting of objects and arrays. A primitive is depth 0. `{}` and `[]` are depth 1. Braces inside strings do not count. Checked before `JSON.parse`. When nesting is deeper, parsing is skipped, `onError` receives `QuietJsonParserMaxDepthError`, and the function returns `fallback`. The reported depth is the first level past the limit. Omit for no depth limit. Not applied to nullish or empty input. |
| `reviver` | `QuietParseReviver` (optional) | Passed to `JSON.parse`. Return `undefined` to drop a property. `this` is the holder. Unsafe-key actions run after the reviver returns, so the reviver may see those keys. A throw is passed to `onError` and the function returns `fallback`. |
| `protoAction` | `QuietJsonUnsafeKeyAction` (optional) | Action for `__proto__` and `prototype`. `omit` drops the key. `ignore` keeps it. `error` throws `QuietJsonParserUnsafeKeyError` and does not call `onError`. Omit to drop the key. |
| `constructorAction` | `QuietJsonUnsafeKeyAction` (optional) | Action for `constructor` when its value is an object that contains `prototype`. `omit` drops the key. `ignore` keeps it. `error` throws `QuietJsonParserUnsafeKeyError` and does not call `onError`. A `constructor` value that is not that shape is kept. Omit to drop the matching key. |
| `validate` | `QuietParseValidate<T>` (optional) | Type guard or predicate run on the sanitized parse result. Schema libraries can wrap `safeParse`. On `false`, `onError` receives `QuietJsonParserValidateError` and the function returns `fallback`. If the function throws, the thrown value is passed to `onError`. Not called for nullish/empty input, `JSON.parse` or `reviver` failures, limit failures, or when an unsafe-key action throws. |
| `onError` | `QuietJsonParserOnError` (optional) | Called with `QuietJsonParserMaxBytesError` or `QuietJsonParserMaxDepthError` when a limit is exceeded, when `JSON.parse` or `reviver` throws, when `validate` throws, or with `QuietJsonParserValidateError` when `validate` returns `false`. Not called for nullish or empty input. Not called when `quietParse` throws `QuietJsonParserOptionsError` or `QuietJsonParserUnsafeKeyError`. If this callback throws, the throw is swallowed and `fallback` is still returned. |

`quietParse(jsonString, fallback, onErrorOrOptions?)` remains supported. The third argument may be an `onError` callback or `{ validate?, onError?, maxDepth?, maxBytes?, reviver?, protoAction?, constructorAction? }` (`QuietParseExtraOptions`).

`maxDepth` and `maxBytes` must be non-negative integers when set. `protoAction` and `constructorAction` must be `error`, `omit`, or `ignore` when set. Otherwise `quietParse` throws `QuietJsonParserOptionsError` and does not call `onError`.

Returns the parsed value as `T`, or `fallback`. Runtime shape is checked only when `validate` is provided. When inspecting `onError`, check `QuietJsonParserMaxBytesError`, `QuietJsonParserMaxDepthError`, and `QuietJsonParserValidateError` before `QuietJsonParserError`.

`quietStringify(value, options)` (preferred)

| Parameter | Type | Description |
| --- | --- | --- |
| `value` | `unknown` | Value to serialize. |
| `options` | `QuietStringifyOptions` | Stringify settings. `fallback` is required. |

`QuietStringifyOptions`

| Option | Type | Description |
| --- | --- | --- |
| `fallback` | `string` | Value returned when serialization throws, yields a non-string (`undefined`, functions, symbols), or `onError` throws. |
| `space` | `number \| string` (optional) | Indent passed through to `JSON.stringify`. A number is that many spaces. A string is the indent text. At most 10 characters are kept. Omit for one line. |
| `replacer` | `QuietStringifyReplacer` (optional) | Function or key array applied after unsafe-key actions run. A function is called with `this` set to the holder, after `toJSON`, so a `Date` is already an ISO string and a `BigInt` can be converted here. An array keeps those keys on objects, in the object's own order. Array elements are kept. Omitted unsafe keys stay dropped even if the function would return them or the array lists them. |
| `protoAction` | `QuietJsonUnsafeKeyAction` (optional) | Action for `__proto__` and `prototype`. `omit` drops the key. `ignore` keeps it. `error` throws `QuietJsonParserUnsafeKeyError` and does not call `onError`. Omit to drop the key. |
| `constructorAction` | `QuietJsonUnsafeKeyAction` (optional) | Action for `constructor` when its value is an object that contains `prototype`. `omit` drops the key. `ignore` keeps it. `error` throws `QuietJsonParserUnsafeKeyError` and does not call `onError`. A `constructor` value that is not that shape is kept. Omit to drop the matching key. |
| `onError` | `QuietJsonParserOnError` (optional) | Called with the caught error when `JSON.stringify` throws, including a throwing `replacer` or `toJSON`. Not called when the result is not a string. Not called when `quietStringify` throws `QuietJsonParserOptionsError` or `QuietJsonParserUnsafeKeyError`. If this callback throws, the throw is swallowed and `fallback` is still returned. |

`quietStringify(value, fallback, onErrorOrOptions?)` remains supported. The third argument may be an `onError` callback or `{ space?, replacer?, protoAction?, constructorAction?, onError? }` (`QuietStringifyExtraOptions`).

`protoAction` and `constructorAction` must be `error`, `omit`, or `ignore` when set. Otherwise `quietStringify` throws `QuietJsonParserOptionsError` and does not call `onError`.

Returns the JSON string, or `fallback`. With the default actions, `__proto__` and `prototype` keys are omitted. A `constructor` key is omitted only when its value is an object that contains `prototype`.

## Requirements

- Node.js `>= 20.0.0`

## License

This project is licensed under the Apache-2.0 License.
