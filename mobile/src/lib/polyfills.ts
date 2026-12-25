// Safe runtime polyfill for Hermes environments where structuredClone may be absent.
if (typeof globalThis.structuredClone !== 'function') {
  globalThis.structuredClone = function structuredClonePolyfill<T>(value: T): T {
    if (value === undefined || value === null) return value;
    return JSON.parse(JSON.stringify(value)) as T;
  };
}
