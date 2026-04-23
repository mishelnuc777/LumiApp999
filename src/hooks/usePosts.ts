import { useState, useEffect } from 'react';
import { db } from '../lib/firebase';
import {
  collection,
  query,
  orderBy,
  onSnapshot,
  limit,
  where,
  addDoc,
  serverTimestamp,
  doc,
  updateDoc,
  increment,
  getDoc,
  deleteDoc,
  runTransaction,
  setDoc,
} from 'firebase/firestore';
import { moderateContent } from '../services/aiModeration';
import { createNotification } from '../lib/firebase';
import { parseHashtags } from '../lib/hashtags';

export interface Post {
  id: string;
  userId?: string;
  authorId: string;
  authorPseudonym: string;
  authorAvatar: string;
  title: string;
  content: string;
  imageUrl?: string;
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
  type?: 'bio'; // Optional type for special posts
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

export function usePostsByUser(profileId?: string) {
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!profileId) {
      setPosts([]);
      setLoading(false);
      return;
    }

    const q = query(
      collection(db, 'posts'),
      where('authorId', '==', profileId),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const postsData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
      })) as Post[];
      setPosts(postsData);
      setLoading(false);
    }, (error) => {
      console.error('Error fetching user posts:', error);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [profileId]);

  return { posts, loading };
}

export function useTrendingPosts() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Get posts from last 24 hours
    const last24Hours = new Date();
    last24Hours.setHours(last24Hours.getHours() - 24);

    const q = query(
      collection(db, 'posts'),
      where('createdAt', '>=', last24Hours),
      orderBy('score', 'desc'),
      limit(10)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const postsData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
      })) as Post[];
      setPosts(postsData);
      setLoading(false);
    }, (error) => {
      console.error('Error fetching trending posts:', error);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  return { posts, loading };
}

export function usePostsByHashtag(tag?: string) {
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const normalized = (tag || '').trim().toLowerCase();
    if (!normalized) {
      setPosts([]);
      setLoading(false);
      return;
    }

    const q = query(
      collection(db, 'posts'),
      where('hashtags', 'array-contains', normalized),
      orderBy('createdAt', 'desc'),
      limit(50),
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const next = snapshot.docs.map((d) => ({ id: d.id, ...d.data() })) as Post[];
        setPosts(next);
        setLoading(false);
      },
      () => setLoading(false),
    );

    return unsubscribe;
  }, [tag]);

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

export type VoteActorMeta = { pseudonym: string; avatarUrl: string };

export async function voteOnPost(
  postId: string,
  userId: string,
  value: VoteType,
  actor?: VoteActorMeta,
) {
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

  if (!actor) return;

  const [upSnap, downSnap, postSnap] = await Promise.all([
    getDoc(upvoteRef),
    getDoc(downvoteRef),
    getDoc(postRef),
  ]);
  const activeVote: VoteType | 0 = upSnap.exists() ? 1 : downSnap.exists() ? -1 : 0;
  if (activeVote === 0) return;

  const authorId = postSnap.data()?.authorId as string | undefined;
  const postTitle = (postSnap.data()?.title as string | undefined) ?? null;
  if (!authorId || authorId === userId) return;

  try {
    await createNotification({
      userId: authorId,
      actorId: userId,
      actorPseudonym: actor.pseudonym,
      actorAvatarUrl: actor.avatarUrl,
      type: 'vote',
      postId,
      postTitle,
      voteValue: activeVote,
    });
  } catch {
    // Non-blocking if rules/index are not ready.
  }
}

export async function deletePost(postId: string) {
  const postRef = doc(db, 'posts', postId);
  await deleteDoc(postRef);
}

export async function updatePost(postId: string, data: Partial<Post>) {
  const postRef = doc(db, 'posts', postId);
  const updateData = {
    ...data,
    updatedAt: serverTimestamp(),
  };
  await updateDoc(postRef, updateData);
}

export async function createPost(data: Partial<Post>) {
  // Extract hashtags (normalized, de-duped).
  const hashtags = parseHashtags(`${data.title || ''}\n${data.content || ''}`);

  // AI Moderation before saving
  const modResult = await moderateContent((data.content || "") + " " + (data.title || ""));
  
  if (!modResult.isSafe) {
    throw new Error(`Contenido rechazado: ${modResult.reason}`);
  }

  const postData = {
    ...data,
    userId: data.authorId,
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

  // Lightweight trends: increment count per hashtag (best-effort, non-blocking).
  try {
    await Promise.all(
      hashtags.map((tag) =>
        setDoc(
          doc(db, 'trends', tag),
          { tag, count: increment(1) },
          { merge: true },
        ),
      ),
    );
  } catch {
    // Non-blocking: rules/index may not be configured for trends yet.
  }

  return docRef.id;
}
