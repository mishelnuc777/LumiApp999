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
import { getFirestore, doc, setDoc, getDoc, getDocFromServer, updateDoc, arrayUnion, arrayRemove } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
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
    return docSnap.data() as UserProfile;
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
