import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db, type UserProfile } from '../lib/firebase';

export function useUserProfile(userId?: string) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!userId) {
      setProfile(null);
      setLoading(false);
      return;
    }

    const ref = doc(db, 'users', userId);
    const unsubscribe = onSnapshot(
      ref,
      (snap) => {
        if (!snap.exists()) {
          setProfile(null);
          setLoading(false);
          return;
        }
        const data = snap.data() as Partial<UserProfile>;
        setProfile({
          userId,
          pseudonym: data.pseudonym || '',
          displayName: data.displayName || '',
          avatarUrl: data.avatarUrl || data.photoURL || '',
          bio: data.bio || '',
          photoURL: data.photoURL || data.avatarUrl || '',
          coverURL: data.coverURL || '',
          isVerifiedNurse: Boolean(data.isVerifiedNurse),
          createdAt: data.createdAt ?? null,
          followersCount: data.followersCount ?? 0,
          followingCount: data.followingCount ?? 0,
          karma: data.karma ?? 0,
          savedPosts: data.savedPosts ?? [],
        });
        setLoading(false);
      },
      () => setLoading(false),
    );

    return unsubscribe;
  }, [userId]);

  return { profile, loading };
}
