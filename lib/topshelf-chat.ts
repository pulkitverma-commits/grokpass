export const TOPSHELF_CHAT_PATH = '/chat/topshelf';
export const TOPSHELF_PENDING_INVITE = 'onepeek:topshelf-pending-invite';
export const TOPSHELF_AUTH_ERROR = 'onepeek:topshelf-auth-error';

export function isTopShelfAgent(userAgent: string) {
  return /(?:^|\s)TopShelfChat\/1(?:\.\d+)*(?:\s|$)/.test(userAgent);
}

export function opensTopShelfSignIn(userAgent: string) {
  return /(?:^|\s)TopShelfChat\/1\.[1-9]\d*(?:\.\d+)*(?:\s|$)/.test(userAgent);
}

export function topShelfAuthLink(code: string | null) {
  return code && /^[A-Za-z0-9_-]{16,128}$/.test(code) ? `topshelf://chat/confirm#${code}` : null;
}
