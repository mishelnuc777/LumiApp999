import { useState, useEffect } from 'react';
import { collection, addDoc, onSnapshot, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';

export interface Community {
  id: string;
  name: string;
  description: string;
  creatorId: string;
  createdAt: any;
  memberCount?: number;
}

export function useCommunities() {
  const [communities, setCommunities] = useState<Community[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onSnapshot(
      collection(db, 'communities'),
      (snapshot) => {
        const communitiesData = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        })) as Community[];
        setCommunities(communitiesData);
        setLoading(false);
      },
      (error) => {
        console.error('Error fetching communities:', error);
        setLoading(false);
      }
    );

    return unsubscribe;
  }, []);

  return { communities, loading };
}

export async function createCommunity(name: string, description: string, creatorId: string) {
  if (!name.trim()) {
    throw new Error('El nombre de la comunidad es requerido');
  }
  if (!description.trim()) {
    throw new Error('La descripción de la comunidad es requerida');
  }

  try {
    const docRef = await addDoc(collection(db, 'communities'), {
      name: name.trim(),
      description: description.trim(),
      creatorId,
      createdAt: serverTimestamp(),
      memberCount: 1 // Creator counts as first member
    });
    return docRef.id;
  } catch (error) {
    console.error('Error creating community:', error);
    throw new Error('No se pudo crear la comunidad. Inténtalo de nuevo.');
  }
}
