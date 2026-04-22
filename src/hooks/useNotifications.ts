import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import { db, markNotificationRead, type LumiNotification } from '../lib/firebase';
import { useAuth } from '../lib/AuthContext';

/**
 * Subscribes to notifications for the signed-in user.
 * Firestore docs must use field `userId` (recipient / inbox owner) matching Firebase Auth UID.
 */
export function useNotifications() {
  const { user } = useAuth();
  const currentUserId = user?.uid;
  const [notifications, setNotifications] = useState<LumiNotification[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!currentUserId) {
      setNotifications([]);
      setLoading(false);
      return;
    }

    const q = query(
      collection(db, 'notifications'),
      where('userId', '==', currentUserId),
      orderBy('createdAt', 'desc'),
      limit(50),
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        console.log('[useNotifications] snapshot', {
          currentUserId,
          size: snap.size,
          empty: snap.empty,
          docs: snap.docs.map((d) => ({ id: d.id, ...d.data() })),
        });
        const next = snap.docs.map((d) => ({ id: d.id, ...d.data() })) as LumiNotification[];
        setNotifications(next);
        setLoading(false);
      },
      (err) => {
        console.error('[useNotifications] onSnapshot error', err);
        setLoading(false);
      },
    );

    return unsub;
  }, [currentUserId]);

  const unreadCount = useMemo(() => notifications.filter((n) => !n.read).length, [notifications]);

  const markAsRead = useCallback(async (notificationId: string) => {
    await markNotificationRead(notificationId);
  }, []);

  return useMemo(
    () => ({ notifications, unreadCount, loading, markAsRead }),
    [notifications, unreadCount, loading, markAsRead],
  );
}

export function useFollowStatus(followerId: string | undefined, followingId: string | undefined) {
  const [following, setFollowing] = useState(false);

  useEffect(() => {
    if (!followerId || !followingId || followerId === followingId) {
      setFollowing(false);
      return;
    }
    const ref = doc(db, 'follows', `${followerId}_${followingId}`);
    return onSnapshot(ref, (snap) => setFollowing(snap.exists()));
  }, [followerId, followingId]);

  return following;
}
