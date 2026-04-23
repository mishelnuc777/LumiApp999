import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from './useAuth';
import { KARMA_RULES } from '../utils/karma';

interface KarmaHook {
  karma: number;
  dailyKarma: number;
  dailyKarmaRemaining: number;
  commentKarmaToday: number;
  loading: boolean;
}

export const useKarma = (): KarmaHook => {
  const { user } = useAuth();
  const [karma, setKarma] = useState(0);
  const [dailyKarma, setDailyKarma] = useState(0);
  const [commentKarmaToday, setCommentKarmaToday] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setKarma(0);
      setDailyKarma(0);
      setCommentKarmaToday(0);
      setLoading(false);
      return;
    }

    const unsubscribe = onSnapshot(
      doc(db, 'users', user?.uid),
      (docSnapshot) => {
        if (docSnapshot.exists()) {
          const userData = docSnapshot.data();
          const userKarma = userData.karma || 0;
          const userDailyKarma = userData.dailyKarma || 0;
          const userCommentKarmaToday = userData.commentKarmaToday || 0;
          
          setKarma(userKarma);
          setDailyKarma(userDailyKarma);
          setCommentKarmaToday(userCommentKarmaToday);
        } else {
          setKarma(0);
          setDailyKarma(0);
          setCommentKarmaToday(0);
        }
        setLoading(false);
      },
      (error) => {
        console.error('Error fetching karma:', error);
        setKarma(0);
        setDailyKarma(0);
        setCommentKarmaToday(0);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [user]);

  const dailyKarmaRemaining = Math.max(0, KARMA_RULES.DAILY_LIMIT - dailyKarma);
  const commentKarmaRemaining = Math.max(0, KARMA_RULES.MAX_COMMENT_KARMA_PER_DAY - commentKarmaToday);

  return {
    karma,
    dailyKarma,
    dailyKarmaRemaining,
    commentKarmaToday,
    loading,
  };
};
