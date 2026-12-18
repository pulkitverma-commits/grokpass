export const TOPSHELF_CHAT_PATH = '/chat/topshelf';
export const TOPSHELF_COMMUNITY_SETTINGS_PATH = '/chat/community/settings';
export const TOPSHELF_COMMUNITY_RETURN_PATH = '/chat/community/return-to-mac';
export const TOPSHELF_PENDING_INVITE = 'onepeek:topshelf-pending-invite';
export const TOPSHELF_AUTH_ERROR = 'onepeek:topshelf-auth-error';

export function isTopShelfAgent(userAgent: string) {
  return /(?:^|\s)TopShelfChat\/1(?:\.\d+)*(?:\s|$)/.test(userAgent);
}

export function opensTopShelfSignIn(userAgent: string) {
  return /(?:^|\s)TopShelfChat\/1\.[1-9]\d*(?:\.\d+)*(?:\s|$)/.test(userAgent);
}

export function topShelfAuthLink(code: string | null, next = TOPSHELF_CHAT_PATH) {
  if (!code || !/^[A-Za-z0-9_-]{16,128}$/.test(code)) return null;
  if (next === TOPSHELF_COMMUNITY_RETURN_PATH) return `topshelf://chat/community-confirm#${code}`;
  return next === TOPSHELF_CHAT_PATH ? `topshelf://chat/confirm#${code}` : null;
}
