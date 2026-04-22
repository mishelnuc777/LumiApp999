import { useMemo, useState } from 'react';
import { UserPlus } from 'lucide-react';
import { cn } from '../lib/utils';
import { useAuth } from '../lib/AuthContext';
import { followUser, unfollowUser } from '../lib/firebase';
import { useFollowStatus } from '../hooks/useNotifications';

type FollowButtonProps = {
  targetUserId: string;
};

export default function FollowButton({ targetUserId }: FollowButtonProps) {
  const { user, profile } = useAuth();
  const [loading, setLoading] = useState(false);
  const [optimisticFollowing, setOptimisticFollowing] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const following = useFollowStatus(user?.uid, targetUserId);
  const isFollowing = optimisticFollowing ?? following;
  const label = useMemo(() => {
    if (loading) return 'Actualizando…';
    if (isFollowing) return 'Siguiendo';
    return 'Seguir';
  }, [loading, isFollowing]);

  const handleFollowToggle = async () => {
    if (!user || !profile || !targetUserId || user.uid === targetUserId) return;
    if (loading) return;

    console.log('[FollowButton] clicked', { targetUserId, userId: user.uid, isFollowing });
    setError(null);
    setLoading(true);

    const next = !isFollowing;
    // Optimistic UI so the button never feels stuck waiting for snapshots.
    setOptimisticFollowing(next);
    try {
      if (isFollowing) {
        await unfollowUser(user.uid, targetUserId);
      } else {
        await followUser(user.uid, targetUserId, {
          pseudonym: profile.pseudonym,
          avatarUrl: profile.photoURL || profile.avatarUrl,
        });
      }
    } catch (e) {
      console.error('[FollowButton] follow error', e);
      setOptimisticFollowing(null); // fall back to realtime state
      setError('No se pudo actualizar el seguimiento. Intenta de nuevo.');
    } finally {
      setLoading(false);
      // Allow the realtime listener to become the source of truth again.
      setTimeout(() => setOptimisticFollowing(null), 0);
    }
  };

  return (
    <div className="inline-flex flex-col items-center gap-2">
      <button
        type="button"
        disabled={loading}
        onClick={handleFollowToggle}
        className={cn(
          'inline-flex items-center justify-center gap-2 rounded-2xl px-6 py-2.5 font-display text-sm font-black transition-colors duration-200 disabled:opacity-70',
          isFollowing
            ? 'border border-gray-200 bg-gray-50 text-primary hover:bg-gray-100 dark:border-white/10 dark:bg-[#0B1020] dark:text-indigo-100 dark:hover:bg-[#1a2540]'
            : 'bg-accent text-white shadow-lg shadow-accent/25 hover:bg-cyan-400 dark:shadow-cyan-500/20',
        )}
      >
        <UserPlus className="h-4 w-4" />
        {label}
      </button>
      {error ? <p className="text-[11px] font-bold text-red-400">{error}</p> : null}
    </div>
  );
}
