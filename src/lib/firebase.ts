import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  getDocFromServer,
  updateDoc,
  arrayUnion,
  arrayRemove,
  collection,
  addDoc,
  serverTimestamp,
  increment,
  runTransaction,
  query,
  where,
  orderBy,
  limit,
  getDocs,
} from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const storage = getStorage(app);
export const googleProvider = new GoogleAuthProvider();

const getAuthErrorMessage = (error: any) => {
  const code = error?.code as string | undefined;
  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'El inicio con Google se canceló antes de completarse.';
    case 'auth/popup-blocked':
      return 'El navegador bloqueó la ventana emergente de Google. Permite popups e inténtalo de nuevo.';
    case 'auth/unauthorized-domain':
      return 'Este dominio no está autorizado en Firebase Authentication.';
    case 'auth/operation-not-allowed':
      return 'Este método de inicio de sesión no está habilitado en Firebase Authentication.';
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
    case 'auth/wrong-password':
      return 'Las credenciales son inválidas.';
    case 'auth/invalid-email':
      return 'El correo electrónico no es válido.';
    case 'auth/email-already-in-use':
      return 'Este correo ya está registrado.';
    case 'auth/weak-password':
      return 'La contraseña es demasiado débil (mínimo 6 caracteres).';
    default:
      return error?.message || 'No se pudo completar la autenticación.';
  }
};

export const signInWithGoogle = async () => {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (error) {
    console.error("Error signing in with Google", error);
    throw new Error(getAuthErrorMessage(error));
  }
};

export const signInWithEmail = async (email: string, password: string) => {
  try {
    const result = await signInWithEmailAndPassword(auth, email.trim(), password);
    return result.user;
  } catch (error) {
    console.error('Error signing in with email/password', error);
    throw new Error(getAuthErrorMessage(error));
  }
};

export const registerWithEmail = async (email: string, password: string) => {
  try {
    const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
    return result.user;
  } catch (error) {
    console.error('Error creating account with email/password', error);
    throw new Error(getAuthErrorMessage(error));
  }
};

export const resetPassword = async (email: string) => {
  try {
    await sendPasswordResetEmail(auth, email.trim());
  } catch (error) {
    console.error('Error sending password reset email', error);
    throw new Error(getAuthErrorMessage(error));
  }
};

export const logout = () => signOut(auth);

// Connection test
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error: any) {
    if (error?.message?.includes('the client is offline')) {
      console.error("Please check your Firebase configuration.");
    }
  }
}
testConnection();

export interface UserProfile {
  userId: string;
  pseudonym: string;
  displayName: string;
  avatarUrl: string;
  bio: string;
  photoURL: string;
  coverURL: string;
  isVerifiedNurse: boolean;
  createdAt: any;
  followersCount: number;
  followingCount: number;
  karma: number; // Reddit-style trust system
  savedPosts: string[];
}

export const generatePseudonym = () => {
  const adjectives = ['Veloz', 'Atento', 'Sereno', 'Ágil', 'Capaz', 'Fiel', 'Noble', 'Clínico', 'Vital', 'Sutil'];
  const nouns = ['Enfermero', 'Sanitario', 'Héroe', 'Mentor', 'Guía', 'Experto', 'Aliado', 'Técnico', 'Auxiliar', 'Residente'];
  const num = Math.floor(Math.random() * 9000) + 1000;
  return `${adjectives[Math.floor(Math.random() * adjectives.length)]}${nouns[Math.floor(Math.random() * nouns.length)]}${num}`;
};

export const getUserProfile = async (userId: string): Promise<UserProfile | null> => {
  const docRef = doc(db, "users", userId);
  const docSnap = await getDoc(docRef);
  if (docSnap.exists()) {
    const data = docSnap.data() as Partial<UserProfile>;
    return {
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
    } as UserProfile;
  }
  return null;
};

export const createUserProfile = async (userId: string, data: Partial<UserProfile>) => {
  const docRef = doc(db, "users", userId);
  const existingSnap = await getDoc(docRef);
  if (existingSnap.exists()) {
    // Preserve existing identity/profile fields for returning users.
    return existingSnap.data() as UserProfile;
  }

  const pseudonym = data.pseudonym || generatePseudonym();
  const profilePayload: UserProfile = {
    userId,
    pseudonym,
    displayName: data.displayName || '',
    avatarUrl: data.avatarUrl || `https://api.dicebear.com/7.x/bottts-neutral/svg?seed=${pseudonym}`,
    bio: data.bio || '',
    photoURL: data.photoURL || '',
    coverURL: data.coverURL || '',
    isVerifiedNurse: false,
    createdAt: new Date().toISOString(),
    followersCount: 0,
    followingCount: 0,
    karma: 100, // Initial trust
    savedPosts: [],
  };

  await setDoc(docRef, profilePayload);
  return profilePayload;
};

export const updateUserBio = async (userId: string, bio: string) => {
  // Validate auth state and userId before Firestore operations
  if (!auth.currentUser) {
    throw new Error('User not authenticated');
  }
  if (!userId || typeof userId !== 'string' || userId.trim().length === 0) {
    throw new Error('Invalid userId provided');
  }
  if (typeof bio !== 'string') {
    throw new Error('Invalid bio provided');
  }
  
  try {
    const docRef = doc(db, 'users', userId.trim());
    const userDoc = await getDoc(docRef);
    
    if (!userDoc.exists()) {
      throw new Error('User not found');
    }
    
    const userData = userDoc.data();
    const trimmedBio = bio.trim();
    
    // Update the bio
    await updateDoc(docRef, { bio: trimmedBio });
    
    // Only create bio post if bio is not empty and different from previous bio
    if (trimmedBio && userData.bio !== trimmedBio) {
      // Check if user has posted a bio update in the last 24 hours
      const lastBioPostQuery = query(
        collection(db, 'posts'),
        where('authorId', '==', userId),
        where('type', '==', 'bio'),
        orderBy('createdAt', 'desc'),
        limit(1)
      );
      
      const lastBioPostSnapshot = await getDocs(lastBioPostQuery);
      const now = new Date();
      let shouldCreatePost = true;
      
      if (!lastBioPostSnapshot.empty) {
        const lastPost = lastBioPostSnapshot.docs[0].data();
        const lastPostDate = lastPost.createdAt?.toDate ? lastPost.createdAt.toDate() : new Date(lastPost.createdAt);
        const hoursSinceLastPost = (now.getTime() - lastPostDate.getTime()) / (1000 * 60 * 60);
        
        // Only allow bio post every 24 hours
        if (hoursSinceLastPost < 24) {
          shouldCreatePost = false;
        }
      }
      
      if (shouldCreatePost) {
        // Create a bio post
        await addDoc(collection(db, 'posts'), {
          authorId: userId,
          authorPseudonym: userData.pseudonym || 'Anonymous',
          authorAvatar: userData.avatarUrl || userData.photoURL || '',
          title: 'Bio Update',
          content: `🧠 Updated my bio:\n\n"${trimmedBio}"`,
          imageUrl: null,
          communityId: 'all',
          communityName: 'Enfermería Global',
          upvotes: 0,
          downvotes: 0,
          score: 0,
          commentCount: 0,
          createdAt: serverTimestamp(),
          medicalFlag: false,
          isAnonymous: false,
          hashtags: [],
          type: 'bio'
        });
      }
    }
  } catch (error: any) {
    console.error('Error updating user bio:', error);
    throw new Error(`Failed to update bio: ${error?.message || 'Unknown error'}`);
  }
};

export const updateUserPhotoURL = async (userId: string, photoURL: string) => {
  // Validate auth state and userId before Firestore operations
  if (!auth.currentUser) {
    throw new Error('User not authenticated');
  }
  if (!userId || typeof userId !== 'string' || userId.trim().length === 0) {
    throw new Error('Invalid userId provided');
  }
  if (!photoURL || typeof photoURL !== 'string' || photoURL.trim().length === 0) {
    throw new Error('Invalid photoURL provided');
  }
  
  try {
    const docRef = doc(db, 'users', userId.trim());
    // Keep legacy avatar consumers in sync.
    await updateDoc(docRef, { photoURL: photoURL.trim(), avatarUrl: photoURL.trim() });
  } catch (error: any) {
    console.error('Error updating user photo URL:', error);
    throw new Error(`Failed to update profile photo: ${error?.message || 'Unknown error'}`);
  }
};

export const updateUserCoverURL = async (userId: string, coverURL: string) => {
  // Validate auth state and userId before Firestore operations
  if (!auth.currentUser) {
    throw new Error('User not authenticated');
  }
  if (!userId || typeof userId !== 'string' || userId.trim().length === 0) {
    throw new Error('Invalid userId provided');
  }
  if (!coverURL || typeof coverURL !== 'string' || coverURL.trim().length === 0) {
    throw new Error('Invalid coverURL provided');
  }
  
  try {
    const docRef = doc(db, 'users', userId.trim());
    await updateDoc(docRef, { coverURL: coverURL.trim() });
  } catch (error: any) {
    console.error('Error updating user cover URL:', error);
    throw new Error(`Failed to update cover photo: ${error?.message || 'Unknown error'}`);
  }
};

export const savePost = async (userId: string, postId: string) => {
  const docRef = doc(db, "users", userId);
  await updateDoc(docRef, {
    savedPosts: arrayUnion(postId)
  });
};

export const unsavePost = async (userId: string, postId: string) => {
  const docRef = doc(db, "users", userId);
  await updateDoc(docRef, {
    savedPosts: arrayRemove(postId)
  });
};

// --- Notifications (collection: notifications) ---

export type NotificationType = 'comment' | 'vote' | 'follow';

export type LumiNotification = {
  id: string;
  /** Recipient inbox owner — must match Firebase Auth UID (Firestore field `userId`). */
  userId: string;
  actorId: string;
  actorPseudonym: string;
  actorAvatarUrl: string;
  type: NotificationType;
  read: boolean;
  createdAt: unknown;
  postId?: string | null;
  postTitle?: string | null;
  commentId?: string | null;
  voteValue?: 1 | -1 | null;
};

/**
 * Inbox owner (recipient) is always `userId`. The acting user is always `actorId`.
 * Do not use or store `recipientId` — that name is not part of this API.
 */
export type CreateNotificationInput = {
  userId: string;
  actorId: string;
  actorPseudonym: string;
  actorAvatarUrl: string;
  type: NotificationType;
  postId?: string | null;
  postTitle?: string | null;
  commentId?: string | null;
  voteValue?: 1 | -1 | null;
};

/** Persists `userId` (inbox) and `actorId` (doer) plus `...rest` (type, postId, postTitle, etc.). */
export async function createNotification(input: CreateNotificationInput): Promise<void> {
  const { userId, actorId, ...rest } = input;
  if (userId === actorId) return;
  await addDoc(collection(db, 'notifications'), {
    userId,
    actorId,
    ...rest,
    read: false,
    createdAt: serverTimestamp(),
  });
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  await updateDoc(doc(db, 'notifications', notificationId), { read: true });
}

// --- Follows (collection: follows, doc id followerId_followingId) ---

export async function followUser(
  followerId: string,
  followingId: string,
  actorDisplay: { pseudonym: string; avatarUrl: string },
): Promise<void> {
  if (followerId === followingId) return;
  const followRef = doc(db, 'follows', `${followerId}_${followingId}`);
  const followerUserRef = doc(db, 'users', followerId);
  const followingUserRef = doc(db, 'users', followingId);

  const created = await runTransaction(db, async (tx) => {
    const snap = await tx.get(followRef);
    if (snap.exists()) return false;

    tx.set(followRef, {
      followerId,
      followingId,
      createdAt: serverTimestamp(),
    });
    // Keep profile counters in sync and race-safe.
    tx.update(followerUserRef, { followingCount: increment(1) });
    tx.update(followingUserRef, { followersCount: increment(1) });
    return true;
  });

  // Trigger notification only when a new follow edge is created.
  if (created) {
    await createNotification({
      userId: followingId,
      actorId: followerId,
      actorPseudonym: actorDisplay.pseudonym,
      actorAvatarUrl: actorDisplay.avatarUrl,
      type: 'follow',
    });
  }
}

export async function unfollowUser(followerId: string, followingId: string): Promise<void> {
  if (followerId === followingId) return;
  const followRef = doc(db, 'follows', `${followerId}_${followingId}`);
  const followerUserRef = doc(db, 'users', followerId);
  const followingUserRef = doc(db, 'users', followingId);

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(followRef);
    if (!snap.exists()) return;

    tx.delete(followRef);
    tx.update(followerUserRef, { followingCount: increment(-1) });
    tx.update(followingUserRef, { followersCount: increment(-1) });
  });
}
