import { useEffect, useState } from 'react';
import { doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from './useAuth';

interface PremiumHook {
  isPremium: boolean;
  loading: boolean;
}

export const usePremium = (): PremiumHook => {
  const { user } = useAuth();
  const [isPremium, setIsPremium] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setIsPremium(false);
      setLoading(false);
      return;
    }

    const unsubscribe = onSnapshot(
      doc(db, 'users', user.uid),
      async (docSnapshot) => {
        if (docSnapshot.exists()) {
          const userData = docSnapshot.data();
          let premium = userData.premium || false;
          
          // Check if premium has expired
          if (premium && userData.premiumExpiresAt) {
            const expirationDate = userData.premiumExpiresAt.toDate ? 
              userData.premiumExpiresAt.toDate() : 
              new Date(userData.premiumExpiresAt);
            
            if (expirationDate < new Date()) {
              // Premium expired, update user document
              premium = false;
              await updateDoc(doc(db, 'users', user.uid), {
                premium: false,
                premiumExpiresAt: null
              });
            }
          }
          
          setIsPremium(premium);
        } else {
          setIsPremium(false);
        }
        setLoading(false);
      },
      (error) => {
        console.error('Error fetching premium status:', error);
        setIsPremium(false);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [user]);

  return {
    isPremium,
    loading,
  };
};
