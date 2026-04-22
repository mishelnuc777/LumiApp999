import { useEffect, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { parseHashtags } from '../lib/hashtags';
import { usePosts } from './usePosts';

export type Trend = { tag: string; count: number };

export function useTrends(topN: number = 5) {
  const [trends, setTrends] = useState<Trend[]>([]);
  const [loading, setLoading] = useState(true);
  const { posts } = usePosts(); // Get existing posts from the main feed

  useEffect(() => {
    // Extract hashtags from existing posts
    const hashtagCounts = new Map<string, number>();
    
    posts.forEach(post => {
      // Extract hashtags from both title and content
      const titleHashtags = parseHashtags(post.title || '');
      const contentHashtags = parseHashtags(post.content || '');
      const allHashtags = [...titleHashtags, ...contentHashtags];
      
      // Count occurrences
      allHashtags.forEach(hashtag => {
        hashtagCounts.set(hashtag, (hashtagCounts.get(hashtag) || 0) + 1);
      });
    });

    // Convert to array, sort by count (descending), and take top N
    const sortedTrends = Array.from(hashtagCounts.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, topN);

    setTrends(sortedTrends);
    setLoading(false);
  }, [posts, topN]);

  return { trends, loading };
}
