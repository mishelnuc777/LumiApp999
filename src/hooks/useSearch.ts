import { useState, useEffect, useMemo } from 'react';
import { collection, query, where, orderBy, limit, getDocs, doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';

export interface SearchResult {
  id: string;
  type: 'user' | 'post';
  title?: string;
  content?: string;
  pseudonym?: string;
  avatarUrl?: string;
  userId?: string;
  postId?: string;
  authorId?: string;
  createdAt?: any;
}

export function useSearch(searchQuery: string) {
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!searchQuery || searchQuery.trim().length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }

    const searchTimer = setTimeout(async () => {
      setLoading(true);
      const query = searchQuery.trim().toLowerCase();
      const searchResults: SearchResult[] = [];

      try {
        // Search users by pseudonym
        const usersQuery = query(
          collection(db, 'users'),
          where('pseudonym', '>=', query),
          where('pseudonym', '<=', query + '\uf8ff'),
          limit(5)
        );
        
        const userSnapshot = await getDocs(usersQuery);
        userSnapshot.forEach((doc) => {
          const userData = doc.data();
          searchResults.push({
            id: doc.id,
            type: 'user',
            pseudonym: userData.pseudonym,
            avatarUrl: userData.photoURL || userData.avatarUrl,
            userId: doc.id,
          });
        });

        // Search posts by title and content (simple client-side search)
        // For now, we'll do a basic search - in production you'd want a more sophisticated solution
        const postsQuery = query(
          collection(db, 'posts'),
          orderBy('createdAt', 'desc'),
          limit(50) // Get recent posts to search through
        );
        
        const postSnapshot = await getDocs(postsQuery);
        postSnapshot.forEach((doc) => {
          const postData = doc.data();
          const title = (postData.title || '').toLowerCase();
          const content = (postData.content || '').toLowerCase();
          
          if (title.includes(query) || content.includes(query)) {
            searchResults.push({
              id: doc.id,
              type: 'post',
              title: postData.title,
              content: postData.content,
              authorId: postData.authorId,
              postId: doc.id,
              createdAt: postData.createdAt,
            });
          }
        });

        // Limit total results and sort by relevance
        const limitedResults = searchResults.slice(0, 8);
        setResults(limitedResults);
      } catch (error) {
        console.error('Search error:', error);
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 300); // Debounce search

    return () => clearTimeout(searchTimer);
  }, [searchQuery]);

  return { results, loading };
}
