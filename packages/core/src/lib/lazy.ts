/**
 * An object that is created on first use instead of at import.
 *
 * `next build` imports every route module to collect its configuration, so anything a module
 * does at load time runs during the build, where runtime secrets (DATABASE_URL, the auth
 * secret) don't exist. Server singletons that need them (env, db, auth) are wrapped in this so
 * importing them is free and the first real use creates them. If `create` throws, nothing is
 * cached and every later use throws again, so a misconfigured deploy keeps failing loudly.
 *
 * Methods are bound to the real object, so `const { select } = db` style calls keep working.
 */
export function lazyObject<T extends object>(create: () => T): T {
  let instance: T | undefined;
  return proxyTo(() => (instance ??= create()));
}

/**
 * An object that forwards every use to whatever `resolve` returns at that moment. For the auth
 * instance, which depends on the current request's surface (packages/core/src/server/surface.ts).
 */
export function perCallObject<T extends object>(resolve: () => T): T {
  return proxyTo(resolve);
}

function proxyTo<T extends object>(real: () => T): T {
  return new Proxy({} as T, {
    get(_, prop) {
      const target = real();
      const value: unknown = Reflect.get(target, prop, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
    set: (_, prop, value) => Reflect.set(real(), prop, value),
    has: (_, prop) => Reflect.has(real(), prop),
    ownKeys: () => Reflect.ownKeys(real()),
    getOwnPropertyDescriptor(_, prop) {
      const descriptor = Reflect.getOwnPropertyDescriptor(real(), prop);
      // The proxy target is an empty extensible object, so every reported property must be configurable.
      return descriptor && { ...descriptor, configurable: true };
    },
    getPrototypeOf: () => Reflect.getPrototypeOf(real()),
  });
}
