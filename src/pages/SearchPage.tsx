import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { collection, query, orderBy, startAt, endAt, getDocs, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { usePosts } from '../hooks/usePosts';
import { useCommunities } from '../hooks/useCommunities';
import { User, MessageSquare, Hash, Users } from 'lucide-react';
import { motion } from 'motion/react';

interface SearchResult {
  type: 'user' | 'post' | 'community' | 'hashtag';
  data: any;
}

const SearchPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { posts } = usePosts();
  const { communities } = useCommunities();
  const [searchQuery, setSearchQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  // Parse query from URL
  useEffect(() => {
    const query = new URLSearchParams(location.search).get('q');
    if (query) {
      setSearchQuery(query);
      performSearch(query);
    }
  }, [location.search]);

  const performSearch = async (query: string) => {
    if (!query.trim()) return;

    setLoading(true);
    setHasSearched(true);
    const searchResults: SearchResult[] = [];

    try {
      const searchTerm = query.toLowerCase().trim();
      
      // Search for hashtags
      if (searchTerm.startsWith('#')) {
        const hashtagQuery = searchTerm.substring(1);
        
        // Search posts with this hashtag
        const hashtagPosts = posts.filter(post => 
          post.hashtags && post.hashtags.includes(hashtagQuery)
        );
        
        hashtagPosts.forEach(post => {
          searchResults.push({ type: 'hashtag', data: { ...post, hashtag: searchTerm } });
        });
      } else {
        // Search Users
        const usersQuery = query(
          collection(db, 'users'),
          orderBy('pseudonym'),
          startAt(searchTerm),
          endAt(searchTerm + '\uf8ff')
        );
        const usersSnapshot = await getDocs(usersQuery);
        usersSnapshot.forEach(doc => {
          searchResults.push({ type: 'user', data: { id: doc.id, ...doc.data() } });
        });

        // Search Communities
        const communitiesQuery = query(
          collection(db, 'communities'),
          orderBy('name'),
          startAt(searchTerm),
          endAt(searchTerm + '\uf8ff')
        );
        const communitiesSnapshot = await getDocs(communitiesQuery);
        communitiesSnapshot.forEach(doc => {
          searchResults.push({ type: 'community', data: { id: doc.id, ...doc.data() } });
        });

        // Search Posts (frontend filtering)
        const matchingPosts = posts.filter(post => 
          post.content.toLowerCase().includes(searchTerm) ||
          post.title.toLowerCase().includes(searchTerm)
        );
        
        matchingPosts.forEach(post => {
          searchResults.push({ type: 'post', data: post });
        });
      }

      setResults(searchResults);
    } catch (error) {
      console.error('Search error:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/search?q=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  const highlightHashtags = (content: string) => {
    return content.split(/(\s+)/).map((part, index) => {
      if (part.startsWith('#')) {
        return (
          <span key={index} className="text-cyan-400 hover:text-cyan-300 cursor-pointer">
            {part}
          </span>
        );
      }
      return part;
    });
  };

  const renderResult = (result: SearchResult) => {
    const { type, data } = result;

    switch (type) {
      case 'user':
        return (
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 hover:border-zinc-700 transition-colors">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-zinc-800 rounded-full flex items-center justify-center">
                <User className="w-5 h-5 text-zinc-400" />
              </div>
              <div className="flex-1">
                <h3 className="text-white font-bold">u/{data.pseudonym}</h3>
                <p className="text-zinc-400 text-sm">User</p>
              </div>
              <button
                onClick={() => navigate(`/profile/${data.id}`)}
                className="px-3 py-1 bg-cyan-600 text-white text-sm rounded-lg hover:bg-cyan-700 transition-colors"
              >
                View
              </button>
            </div>
          </div>
        );

      case 'post':
        return (
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 hover:border-zinc-700 transition-colors">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 bg-zinc-800 rounded-full flex items-center justify-center flex-shrink-0">
                <MessageSquare className="w-5 h-5 text-zinc-400" />
              </div>
              <div className="flex-1">
                <h3 className="text-white font-bold mb-2">{data.title}</h3>
                <p className="text-zinc-300 text-sm mb-2">
                  {highlightHashtags(data.content.substring(0, 200))}
                  {data.content.length > 200 && '...'}
                </p>
                <div className="flex items-center gap-4 text-zinc-500 text-xs">
                  <span>u/{data.authorPseudonym}</span>
                  <span>{new Date(data.createdAt?.toDate?.() || data.createdAt).toLocaleDateString()}</span>
                </div>
                <button
                  onClick={() => navigate(`/post/${data.id}`)}
                  className="mt-3 px-3 py-1 bg-cyan-600 text-white text-sm rounded-lg hover:bg-cyan-700 transition-colors"
                >
                  View Post
                </button>
              </div>
            </div>
          </div>
        );

      case 'community':
        return (
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 hover:border-zinc-700 transition-colors">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-zinc-800 rounded-full flex items-center justify-center">
                <Users className="w-5 h-5 text-zinc-400" />
              </div>
              <div className="flex-1">
                <h3 className="text-white font-bold">{data.name}</h3>
                <p className="text-zinc-400 text-sm">{data.description || 'Community'}</p>
              </div>
              <button
                onClick={() => navigate(`/communities/${data.id}`)}
                className="px-3 py-1 bg-cyan-600 text-white text-sm rounded-lg hover:bg-cyan-700 transition-colors"
              >
                View
              </button>
            </div>
          </div>
        );

      case 'hashtag':
        return (
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 hover:border-zinc-700 transition-colors">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-zinc-800 rounded-full flex items-center justify-center">
                <Hash className="w-5 h-5 text-cyan-400" />
              </div>
              <div className="flex-1">
                <h3 className="text-cyan-400 font-bold">{data.hashtag}</h3>
                <p className="text-zinc-400 text-sm">Hashtag</p>
              </div>
              <button
                onClick={() => navigate(`/post/${data.id}`)}
                className="px-3 py-1 bg-cyan-600 text-white text-sm rounded-lg hover:bg-cyan-700 transition-colors"
              >
                View Post
              </button>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  const groupedResults = results.reduce((acc, result) => {
    if (!acc[result.type]) {
      acc[result.type] = [];
    }
    acc[result.type].push(result);
    return acc;
  }, {} as Record<string, SearchResult[]>);

  return (
    <div className="min-h-screen bg-zinc-900">
      <div className="max-w-4xl mx-auto px-4 py-8">
        {/* Search Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-display font-extrabold text-white mb-4">Search</h1>
          
          <form onSubmit={handleSearch} className="flex gap-2">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search users, posts, communities, or hashtags..."
              className="flex-1 px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-xl text-white placeholder-zinc-400 focus:outline-none focus:border-cyan-500 transition-colors"
            />
            <button
              type="submit"
              disabled={!searchQuery.trim()}
              className="px-6 py-3 bg-cyan-600 text-white rounded-xl font-bold hover:bg-cyan-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              Search
            </button>
          </form>
        </div>

        {/* Loading State */}
        {loading && (
          <div className="text-center py-12">
            <div className="text-zinc-400">Searching...</div>
          </div>
        )}

        {/* Empty State */}
        {!loading && hasSearched && results.length === 0 && (
          <div className="text-center py-12">
            <div className="w-20 h-20 bg-zinc-800 rounded-full flex items-center justify-center mx-auto mb-6">
              <Hash className="w-10 h-10 text-zinc-600" />
            </div>
            <h3 className="text-xl font-bold text-zinc-400 mb-2">No results found</h3>
            <p className="text-zinc-500">Try searching for different keywords</p>
          </div>
        )}

        {/* Search Results */}
        {!loading && results.length > 0 && (
          <div className="space-y-8">
            {/* Users Section */}
            {groupedResults.user && groupedResults.user.length > 0 && (
              <div>
                <h2 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
                  <User className="w-5 h-5" />
                  Users ({groupedResults.user.length})
                </h2>
                <div className="space-y-3">
                  {groupedResults.user.map((result, index) => (
                    <motion.div
                      key={`user-${index}`}
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: index * 0.1 }}
                    >
                      {renderResult(result)}
                    </motion.div>
                  ))}
                </div>
              </div>
            )}

            {/* Posts Section */}
            {groupedResults.post && groupedResults.post.length > 0 && (
              <div>
                <h2 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
                  <MessageSquare className="w-5 h-5" />
                  Posts ({groupedResults.post.length})
                </h2>
                <div className="space-y-3">
                  {groupedResults.post.map((result, index) => (
                    <motion.div
                      key={`post-${index}`}
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: index * 0.1 }}
                    >
                      {renderResult(result)}
                    </motion.div>
                  ))}
                </div>
              </div>
            )}

            {/* Communities Section */}
            {groupedResults.community && groupedResults.community.length > 0 && (
              <div>
                <h2 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
                  <Users className="w-5 h-5" />
                  Communities ({groupedResults.community.length})
                </h2>
                <div className="space-y-3">
                  {groupedResults.community.map((result, index) => (
                    <motion.div
                      key={`community-${index}`}
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: index * 0.1 }}
                    >
                      {renderResult(result)}
                    </motion.div>
                  ))}
                </div>
              </div>
            )}

            {/* Hashtags Section */}
            {groupedResults.hashtag && groupedResults.hashtag.length > 0 && (
              <div>
                <h2 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
                  <Hash className="w-5 h-5" />
                  Hashtags ({groupedResults.hashtag.length})
                </h2>
                <div className="space-y-3">
                  {groupedResults.hashtag.map((result, index) => (
                    <motion.div
                      key={`hashtag-${index}`}
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: index * 0.1 }}
                    >
                      {renderResult(result)}
                    </motion.div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default SearchPage;
