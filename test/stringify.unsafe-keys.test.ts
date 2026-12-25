import {
  QuietJsonParserOptionsError,
  QuietJsonParserUnsafeKeyError,
  quietStringify,
} from '../src';

const withUnsafeKeys = (): Record<string, unknown> => {
  const value: Record<string, unknown> = {
    keep: true,
    prototype: { x: 1 },
    constructor: { prototype: { y: 2 } },
  };
  Object.defineProperty(value, '__proto__', {
    value: { polluted: true },
    enumerable: true,
    configurable: true,
  });
  return value;
};

describe('quietStringify unsafe key actions', () => {
  it('should omit unsafe keys when actions are omitted', () => {
    expect(JSON.parse(quietStringify(withUnsafeKeys(), { fallback: 'null' }))).toEqual({
      keep: true,
    });
  });

  it('should keep unsafe keys when protoAction and constructorAction are ignore', () => {
    const json = quietStringify(withUnsafeKeys(), {
      fallback: 'null',
      protoAction: 'ignore',
      constructorAction: 'ignore',
    });
    const parsed = JSON.parse(json) as Record<string, unknown>;

    expect(parsed.keep).toBe(true);
    expect(Object.prototype.hasOwnProperty.call(parsed, '__proto__')).toBe(true);
    expect(parsed.prototype).toEqual({ x: 1 });
    expect(parsed.constructor).toEqual({ prototype: { y: 2 } });
  });

  it('should throw QuietJsonParserUnsafeKeyError and skip onError when protoAction is error', () => {
    const onError = jest.fn();

    expect(() => quietStringify(withUnsafeKeys(), {
      fallback: 'null',
      protoAction: 'error',
      onError,
    })).toThrow(QuietJsonParserUnsafeKeyError);
    expect(onError).not.toHaveBeenCalled();
  });

  it('should throw QuietJsonParserUnsafeKeyError when constructorAction is error', () => {
    expect(() => quietStringify({ constructor: { prototype: { y: 2 } } }, {
      fallback: 'null',
      constructorAction: 'error',
    })).toThrow(QuietJsonParserUnsafeKeyError);
  });

  it('should keep a safe constructor when constructorAction is error', () => {
    expect(quietStringify({ constructor: 'Engineer' }, {
      fallback: 'null',
      constructorAction: 'error',
    })).toBe('{"constructor":"Engineer"}');
  });

  it('should call the user replacer for ignored unsafe keys', () => {
    const keys: string[] = [];

    quietStringify(withUnsafeKeys(), {
      fallback: 'null',
      protoAction: 'ignore',
      constructorAction: 'ignore',
      replacer: (key, value) => {
        keys.push(key);
        return value;
      },
    });

    expect(keys).toContain('__proto__');
    expect(keys).toContain('prototype');
    expect(keys).toContain('constructor');
  });

  it('should accept unsafe key actions on the positional extra options', () => {
    expect(JSON.parse(quietStringify(withUnsafeKeys(), 'null', {
      protoAction: 'ignore',
      constructorAction: 'ignore',
    }))).toEqual(JSON.parse(JSON.stringify(withUnsafeKeys())));
  });

  it('should throw QuietJsonParserOptionsError for an invalid action', () => {
    const onError = jest.fn();

    // QuietJsonUnsafeKeyAction accepts only 'error' | 'omit' | 'ignore'.
    // 'remove' is outside that type and is passed to lock the runtime rejection.
    expect(() => quietStringify({ keep: true }, {
      fallback: 'null',
      constructorAction: 'remove' as 'omit',
      onError,
    })).toThrow(QuietJsonParserOptionsError);
    expect(onError).not.toHaveBeenCalled();
  });
});
