import {
  QuietJsonParserOptionsError,
  QuietJsonParserUnsafeKeyError,
  quietParse,
} from '../src';

const unsafeJson = [
  '{',
  '"keep":true,',
  '"__proto__":{"polluted":true},',
  '"prototype":{"x":1},',
  '"constructor":{"prototype":{"y":2}}',
  '}',
].join('');

describe('quietParse unsafe key actions', () => {
  it('should omit unsafe keys when actions are omitted', () => {
    expect(quietParse(unsafeJson, { fallback: null })).toEqual({ keep: true });
  });

  it('should keep unsafe keys when protoAction and constructorAction are ignore', () => {
    const parsed = quietParse<Record<string, unknown>>(unsafeJson, {
      fallback: {},
      protoAction: 'ignore',
      constructorAction: 'ignore',
    });

    expect(parsed.keep).toBe(true);
    expect(Object.prototype.hasOwnProperty.call(parsed, '__proto__')).toBe(true);
    expect(parsed.prototype).toEqual({ x: 1 });
    expect(parsed.constructor).toEqual({ prototype: { y: 2 } });
    expect(Object.getPrototypeOf(parsed)).toBe(Object.prototype);
  });

  it('should throw QuietJsonParserUnsafeKeyError and skip onError when protoAction is error', () => {
    const onError = jest.fn();

    expect(() => quietParse(unsafeJson, {
      fallback: { ok: false },
      protoAction: 'error',
      onError,
    })).toThrow(QuietJsonParserUnsafeKeyError);
    expect(onError).not.toHaveBeenCalled();
  });

  it('should throw QuietJsonParserUnsafeKeyError when constructorAction is error', () => {
    expect(() => quietParse('{"constructor":{"prototype":{"y":2}}}', {
      fallback: null,
      constructorAction: 'error',
    })).toThrow(QuietJsonParserUnsafeKeyError);
  });

  it('should keep a safe constructor when constructorAction is error', () => {
    expect(quietParse('{"constructor":"Engineer"}', {
      fallback: null,
      constructorAction: 'error',
    })).toEqual({ constructor: 'Engineer' });
  });

  it('should apply protoAction ignore and constructorAction omit together', () => {
    const parsed = quietParse<Record<string, unknown>>(unsafeJson, {
      fallback: {},
      protoAction: 'ignore',
      constructorAction: 'omit',
    });

    expect(parsed.keep).toBe(true);
    expect(Object.prototype.hasOwnProperty.call(parsed, '__proto__')).toBe(true);
    expect(parsed.prototype).toEqual({ x: 1 });
    expect(Object.prototype.hasOwnProperty.call(parsed, 'constructor')).toBe(false);
  });

  it('should accept unsafe key actions on the positional extra options', () => {
    expect(quietParse(unsafeJson, null, {
      protoAction: 'ignore',
      constructorAction: 'ignore',
    })).toEqual(JSON.parse(unsafeJson));
  });

  it('should throw QuietJsonParserOptionsError for an invalid action even when input is empty', () => {
    const onError = jest.fn();

    // QuietJsonUnsafeKeyAction accepts only 'error' | 'omit' | 'ignore'.
    // 'remove' is outside that type and is passed to lock the runtime rejection.
    expect(() => quietParse('', {
      fallback: null,
      protoAction: 'remove' as 'omit',
      onError,
    })).toThrow(QuietJsonParserOptionsError);
    expect(onError).not.toHaveBeenCalled();
  });
});

describe('QuietJsonParserUnsafeKeyError', () => {
  it('should name the unsafe key and omit its value', () => {
    const error = new QuietJsonParserUnsafeKeyError('__proto__');

    expect(error).toBeInstanceOf(QuietJsonParserUnsafeKeyError);
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('QuietJsonParserUnsafeKeyError');
    expect(error.message).toBe('JSON contains unsafe key "__proto__".');
    expect(error).not.toHaveProperty('value');
  });
});
