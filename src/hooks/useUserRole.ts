import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from './useAuth';

type UserRole = 'user' | 'moderator' | 'admin';

interface UserRoleHook {
  role: UserRole;
  isModerator: boolean;
  isAdmin: boolean;
  loading: boolean;
}

export const useUserRole = (): UserRoleHook => {
  const { user } = useAuth();
  const [role, setRole] = useState<UserRole>('user');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setRole('user');
      setLoading(false);
      return;
    }

    const unsubscribe = onSnapshot(
      doc(db, 'users', user.uid),
      (docSnapshot) => {
        if (docSnapshot.exists()) {
          const userData = docSnapshot.data();
          const userRole = userData.role || 'user';
          setRole(userRole as UserRole);
        } else {
          setRole('user');
        }
        setLoading(false);
      },
      (error) => {
        console.error('Error fetching user role:', error);
        setRole('user');
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [user]);

  const isModerator = role === 'moderator' || role === 'admin';
  const isAdmin = role === 'admin';

  return {
    role,
    isModerator,
    isAdmin,
    loading,
  };
};
