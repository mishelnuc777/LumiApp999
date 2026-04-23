import { db } from '../lib/firebase';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';

export interface Report {
  id: string;
  postId: string;
  reporterId: string;
  reason: string;
  createdAt: any;
}

export async function submitReport(postId: string, reporterId: string, reason: string): Promise<void> {
  try {
    const reportsCollection = collection(db, 'reports');
    await addDoc(reportsCollection, {
      postId,
      reporterId,
      reason,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    console.error('Error submitting report:', error);
    throw error;
  }
}

export function useReports() {
  return {
    submitReport,
  };
}
