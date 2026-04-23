import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from './useAuth';

type UserStatus = 'active' | 'banned' | 'suspended';

interface UserStatusHook {
  status: UserStatus;
  isBanned: boolean;
  isSuspended: boolean;
  loading: boolean;
}

export const useUserStatus = (): UserStatusHook => {
  const { user } = useAuth();
  const [status, setStatus] = useState<UserStatus>('active');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setStatus('active');
      setLoading(false);
      return;
    }

    const unsubscribe = onSnapshot(
      doc(db, 'users', user.uid),
      (docSnapshot) => {
        if (docSnapshot.exists()) {
          const userData = docSnapshot.data();
          const userStatus = userData.status || 'active';
          setStatus(userStatus as UserStatus);
        } else {
          setStatus('active');
        }
        setLoading(false);
      },
      (error) => {
        console.error('Error fetching user status:', error);
        setStatus('active');
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [user]);

  const isBanned = status === 'banned';
  const isSuspended = status === 'suspended';

  return {
    status,
    isBanned,
    isSuspended,
    loading,
  };
};
