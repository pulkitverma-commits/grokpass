import type { Metadata } from 'next';
import { headers } from 'next/headers';
import './chat.css';
import ChatShell from './ChatShell';
import { isTopShelfAgent } from '@/lib/topshelf-chat';

export const metadata: Metadata = {
  title: 'OnePeek Chat',
  description: 'Private, end-to-end encrypted chats that disappear.',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default function ChatLayout({ children }: { children: React.ReactNode }) {
  // Reading request headers renders /chat per request, so each response gets a fresh CSP nonce.
  const embedded = isTopShelfAgent(headers().get('user-agent') ?? '');
  return <ChatShell embedded={embedded}>{children}</ChatShell>;
}
