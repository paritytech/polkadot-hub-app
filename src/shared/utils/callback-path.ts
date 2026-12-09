export const safeCallbackPath = (value: unknown, origin: string): string => {
  if (typeof value !== 'string' || !value) return '/'
  try {
    const url = new URL(value, origin)
    if (url.origin !== new URL(origin).origin) return '/'
    return url.pathname + url.search + url.hash
  } catch {
    return '/'
  }
}
