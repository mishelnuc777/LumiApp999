import { collection, addDoc, serverTimestamp, query, where, getDocs, doc } from 'firebase/firestore';
import { db } from '../lib/firebase';

export const createNotification = async (notification: {
  userId: string;
  type: 'like' | 'comment' | 'report';
  message: string;
  postId?: string;
}) => {
  try {
    await addDoc(collection(db, 'notifications'), {
      userId: notification.userId,
      type: notification.type,
      message: notification.message,
      postId: notification.postId || null,
      createdAt: serverTimestamp(),
      read: false
    });
  } catch (error) {
    console.error('Error creating notification:', error);
  }
};

export const createLikeNotification = async (postAuthorId: string, postId: string, likerName?: string) => {
  await createNotification({
    userId: postAuthorId,
    type: 'like',
    message: likerName ? `${likerName} liked your post` : 'Someone liked your post',
    postId
  });
};

export const createCommentNotification = async (postAuthorId: string, postId: string, commenterName?: string) => {
  await createNotification({
    userId: postAuthorId,
    type: 'comment',
    message: commenterName ? `${commenterName} commented on your post` : 'Someone commented on your post',
    postId
  });
};

export const createReportNotifications = async () => {
  try {
    // Get all moderators
    const moderatorsQuery = query(
      collection(db, 'users'),
      where('role', 'in', ['moderator', 'admin'])
    );
    const moderatorDocs = await getDocs(moderatorsQuery);
    
    // Create notification for each moderator
    const notificationPromises = moderatorDocs.docs.map(async (moderatorDoc) => {
      await createNotification({
        userId: moderatorDoc.id,
        type: 'report',
        message: 'New report needs review'
      });
    });
    
    await Promise.all(notificationPromises);
  } catch (error) {
    console.error('Error creating report notifications:', error);
  }
};
