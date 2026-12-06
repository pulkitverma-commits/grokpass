export const TOPSHELF_CHAT_PATH = '/chat/topshelf';
export const TOPSHELF_PENDING_INVITE = 'onepeek:topshelf-pending-invite';

export function isTopShelfAgent(userAgent: string) {
  return /(?:^|\s)TopShelfChat\/1(?:\.\d+)*(?:\s|$)/.test(userAgent);
}
