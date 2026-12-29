import { useMemo } from 'react';
import { useData } from '../../context/dataStore';
import { useCurrentUser } from '../../hooks/useApp';

export function useMyNotifications() {
  const all = useData((s) => s.notifications);
  const user = useCurrentUser();
  return useMemo(() => all.filter((n) => n.userId === user.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [all, user.id]);
}

export function useUnread() {
  const mine = useMyNotifications();
  return useMemo(() => mine.filter((n) => !n.read), [mine]);
}
