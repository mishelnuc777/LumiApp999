import { doc, updateDoc, increment, getDoc, query, collection, where, getDocs, orderBy, limit } from 'firebase/firestore';
import { db } from '../lib/firebase';

// Karma rules (balanced values)
export const KARMA_RULES = {
  CREATE_POST: 5,
  COMMENT: 2,
  RECEIVE_LIKE: 1,
  CREATE_APPOINTMENT: 8,
  DAILY_LOGIN: 3,
  DAILY_LIMIT: 20,
  MAX_COMMENT_KARMA_PER_DAY: 5, // First 5 comments only
  PREMIUM_COST: 120,
  PREMIUM_DURATION_DAYS: 30
} as const;

export const addKarma = async (userId: string, amount: number) => {
  try {
    const userRef = doc(db, 'users', userId);
    const userDoc = await getDoc(userRef);
    
    if (!userDoc.exists()) {
      throw new Error('User not found');
    }

    const userData = userDoc.data();
    const today = new Date().toISOString().split('T')[0]; // YYYY-MM-DD format
    const lastKarmaDate = userData.lastKarmaDate;
    let dailyKarma = userData.dailyKarma || 0;

    // Reset daily karma if it's a new day
    if (lastKarmaDate !== today) {
      dailyKarma = 0;
      await updateDoc(userRef, {
        lastKarmaDate: today,
        dailyKarma: 0
      });
    }

    // Check daily limit
    if (dailyKarma >= KARMA_RULES.DAILY_LIMIT) {
      throw new Error('Daily karma limit reached');
    }

    // Add karma with daily tracking
    await updateDoc(userRef, {
      karma: increment(amount),
      dailyKarma: increment(amount)
    });

    return { success: true, dailyKarmaRemaining: KARMA_RULES.DAILY_LIMIT - (dailyKarma + amount) };
  } catch (error) {
    console.error('Error adding karma:', error);
    throw error;
  }
};

export const addCommentKarma = async (userId: string) => {
  try {
    const userRef = doc(db, 'users', userId);
    const userDoc = await getDoc(userRef);
    
    if (!userDoc.exists()) {
      throw new Error('User not found');
    }

    const userData = userDoc.data();
    const today = new Date().toISOString().split('T')[0];
    const lastKarmaDate = userData.lastKarmaDate;
    let commentKarmaToday = userData.commentKarmaToday || 0;

    // Reset daily comment karma if it's a new day
    if (lastKarmaDate !== today) {
      commentKarmaToday = 0;
      await updateDoc(userRef, {
        lastKarmaDate: today,
        commentKarmaToday: 0
      });
    }

    // Check comment karma limit (first 5 comments only)
    if (commentKarmaToday >= KARMA_RULES.MAX_COMMENT_KARMA_PER_DAY) {
      return { success: false, reason: 'Daily comment karma limit reached' };
    }

    // Add comment karma
    await updateDoc(userRef, {
      karma: increment(KARMA_RULES.COMMENT),
      dailyKarma: increment(KARMA_RULES.COMMENT),
      commentKarmaToday: increment(1)
    });

    return { success: true, commentKarmaRemaining: KARMA_RULES.MAX_COMMENT_KARMA_PER_DAY - (commentKarmaToday + 1) };
  } catch (error) {
    console.error('Error adding comment karma:', error);
    throw error;
  }
};

export const addDailyLoginKarma = async (userId: string) => {
  try {
    const userRef = doc(db, 'users', userId);
    const userDoc = await getDoc(userRef);
    
    if (!userDoc.exists()) {
      throw new Error('User not found');
    }

    const userData = userDoc.data();
    const today = new Date().toISOString().split('T')[0];
    const lastLoginDate = userData.lastLoginDate;

    // Check if already logged in today
    if (lastLoginDate === today) {
      return { success: false, reason: 'Already received daily login karma' };
    }

    // Add daily login karma
    await updateDoc(userRef, {
      karma: increment(KARMA_RULES.DAILY_LOGIN),
      dailyKarma: increment(KARMA_RULES.DAILY_LOGIN),
      lastLoginDate: today,
      lastKarmaDate: today // Also update lastKarmaDate
    });

    return { success: true, karma: KARMA_RULES.DAILY_LOGIN };
  } catch (error) {
    console.error('Error adding daily login karma:', error);
    throw error;
  }
};

export const purchasePremium = async (userId: string, currentKarma: number) => {
  if (currentKarma < KARMA_RULES.PREMIUM_COST) {
    throw new Error(`Not enough karma. Need ${KARMA_RULES.PREMIUM_COST} karma to purchase premium`);
  }

  try {
    const premiumExpiresAt = new Date();
    premiumExpiresAt.setDate(premiumExpiresAt.getDate() + KARMA_RULES.PREMIUM_DURATION_DAYS);

    await updateDoc(doc(db, 'users', userId), {
      premium: true,
      karma: increment(-KARMA_RULES.PREMIUM_COST),
      premiumExpiresAt: premiumExpiresAt
    });
  } catch (error) {
    console.error('Error purchasing premium:', error);
    throw error;
  }
};

export const checkPremiumExpiration = async (userId: string) => {
  // This would typically be called when user data is loaded
  // The actual check will be handled in the usePremium hook
};
