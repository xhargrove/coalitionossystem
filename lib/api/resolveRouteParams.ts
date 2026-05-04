/**
 * Next.js 15+ may pass dynamic route `params` as a Promise; earlier versions pass a plain object.
 * `Promise.resolve` normalizes both so handlers can always `await`.
 */
export function resolveRouteParams<T extends Record<string, string>>(
  params: T | Promise<T>
): Promise<T> {
  return Promise.resolve(params);
}
