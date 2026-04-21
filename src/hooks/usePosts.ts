import { useState, useEffect } from 'react';
import { db } from '../lib/firebase';
import {
  collection,
  query,
  orderBy,
  limit,
  onSnapshot,
  where,
  addDoc,
  serverTimestamp,
  doc,
  increment,
  runTransaction,
} from 'firebase/firestore';
import { moderateContent } from '../services/aiModeration';

export interface Post {
  id: string;
  authorId: string;
  authorPseudonym: string;
  authorAvatar: string;
  title: string;
  content: string;
  communityId: string;
  communityName: string;
  upvotes: number;
  downvotes: number;
  score: number;
  commentCount: number;
  createdAt: any;
  medicalFlag: boolean;
  isAnonymous: boolean;
  hashtags: string[];
}

export type VoteType = 1 | -1;
export type VoteMap = Record<string, VoteType>;

export function usePosts(communityId?: string, trending?: boolean) {
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let q = query(collection(db, "posts"), orderBy("createdAt", "desc"), limit(50));
    
    if (trending) {
      q = query(collection(db, "posts"), orderBy("score", "desc"), limit(20));
    } else if (communityId && communityId !== 'all') {
      q = query(collection(db, "posts"), where("communityId", "==", communityId), orderBy("createdAt", "desc"), limit(50));
    }

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const newPosts = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Post[];
      setPosts(newPosts);
      setLoading(false);
    });

    return unsubscribe;
  }, [communityId, trending]);

  return { posts, loading };
}

export function useUserVotes(userId?: string) {
  const [votes, setVotes] = useState<VoteMap>({});

  useEffect(() => {
    if (!userId) {
      setVotes({});
      return;
    }

    const q = query(collection(db, "votes"), where("userId", "==", userId));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const nextVotes: VoteMap = {};
      snapshot.docs.forEach((voteDoc) => {
        const data = voteDoc.data() as { postId?: string; value?: number };
        if (data.postId && (data.value === 1 || data.value === -1)) {
          nextVotes[data.postId] = data.value;
        }
      });
      setVotes(nextVotes);
    });

    return unsubscribe;
  }, [userId]);

  return votes;
}

export async function voteOnPost(postId: string, userId: string, value: VoteType) {
  const upvoteRef = doc(db, "votes", `${userId}_${postId}_up`);
  const downvoteRef = doc(db, "votes", `${userId}_${postId}_down`);
  const postRef = doc(db, "posts", postId);

  await runTransaction(db, async (transaction) => {
    const [upvoteSnap, downvoteSnap, postSnap] = await Promise.all([
      transaction.get(upvoteRef),
      transaction.get(downvoteRef),
      transaction.get(postRef),
    ]);

    if (!postSnap.exists()) {
      throw new Error('La publicación no existe.');
    }

    const currentValue: VoteType | 0 = upvoteSnap.exists() ? 1 : downvoteSnap.exists() ? -1 : 0;

    if (currentValue === value) {
      // Toggle off current vote.
      transaction.update(postRef, {
        upvotes: increment(currentValue === 1 ? -1 : 0),
        downvotes: increment(currentValue === -1 ? -1 : 0),
        score: increment(-currentValue),
      });
      if (currentValue === 1) transaction.delete(upvoteRef);
      if (currentValue === -1) transaction.delete(downvoteRef);
      return;
    }

    const upvoteDelta = (currentValue === 1 ? -1 : 0) + (value === 1 ? 1 : 0);
    const downvoteDelta = (currentValue === -1 ? -1 : 0) + (value === -1 ? 1 : 0);

    transaction.update(postRef, {
      upvotes: increment(upvoteDelta),
      downvotes: increment(downvoteDelta),
      score: increment(value - currentValue),
    });

    if (currentValue === 1) transaction.delete(upvoteRef);
    if (currentValue === -1) transaction.delete(downvoteRef);

    transaction.set(value === 1 ? upvoteRef : downvoteRef, {
      userId,
      postId,
      value,
      updatedAt: serverTimestamp(),
    });
  });
}

export async function createPost(data: Partial<Post>) {
  // Extract hashtags
  const hashtags = data.content?.match(/#[a-z0-9_]+/gi) || [];

  // AI Moderation before saving
  const modResult = await moderateContent((data.content || "") + " " + (data.title || ""));
  
  if (!modResult.isSafe) {
    throw new Error(`Contenido rechazado: ${modResult.reason}`);
  }

  const postData = {
    ...data,
    hashtags,
    upvotes: 1,
    downvotes: 0,
    score: 1,
    commentCount: 0,
    medicalFlag: modResult.medicalFlag,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const docRef = await addDoc(collection(db, "posts"), postData);
  return docRef.id;
}
