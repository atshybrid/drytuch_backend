/** Unwrap nested controller + TransformInterceptor responses */
export function unwrapData<T>(payload: unknown): T {
  if (payload === null || payload === undefined) {
    return payload as T;
  }
  if (typeof payload === 'object' && payload !== null && 'data' in payload) {
    return unwrapData<T>((payload as { data: unknown }).data);
  }
  return payload as T;
}
