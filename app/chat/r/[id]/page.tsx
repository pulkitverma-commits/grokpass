'use client';

import { useParams, useSearchParams } from 'next/navigation';
import ConversationPane from '../../ConversationPane';

export default function ConversationPage() {
  const { id } = useParams<{ id: string }>();
  const search = useSearchParams();
  return <ConversationPane roomId={id} openInvite={search.get('invite') === '1'} />;
}
