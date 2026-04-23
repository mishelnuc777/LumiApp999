import { useEffect } from 'react';
import { useAuth } from './useAuth';
import { addDailyLoginKarma } from '../utils/karma';

export const useDailyLogin = () => {
  const { user } = useAuth();

  useEffect(() => {
    if (!user) return;

    // Award daily login karma when user logs in
    const awardDailyKarma = async () => {
      try {
        const result = await addDailyLoginKarma(user?.uid);
        if (result.success) {
          console.log(`Daily login karma awarded: +${result.karma}`);
        }
      } catch (error) {
        console.error('Error awarding daily login karma:', error);
      }
    };

    // Small delay to ensure user data is loaded
    const timer = setTimeout(awardDailyKarma, 1000);

    return () => clearTimeout(timer);
  }, [user]);
};
