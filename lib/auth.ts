/**
 * Auth redirect helpers shared by the login page and the browser callback.
 * Keep post-login destinations same-origin paths only; this value is user-controlled.
 */
export function safeNextPath(value: string | null | undefined) {
  if (value && /^\/(?!\/)[A-Za-z0-9/_-]*$/.test(value)) return value;
  return '/dashboard';
}

export function authCallbackUrl(origin: string, next: string | null | undefined) {
  const url = new URL('/auth/callback', origin);
  url.searchParams.set('next', safeNextPath(next));
  return url.toString();
}
