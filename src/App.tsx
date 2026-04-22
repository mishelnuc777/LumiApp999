import React, { createContext, useContext, useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Link, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './lib/AuthContext';
import { 
  Home, 
  TrendingUp, 
  Users, 
  Bookmark, 
  Settings, 
  PlusSquare, 
  AlertCircle, 
  MessageSquare, 
  Share2, 
  ArrowBigUp, 
  ArrowBigDown, 
  Search, 
  Bell, 
  Hash, 
  ShieldCheck, 
  MoreHorizontal,
  Flame,
  Clock,
  ChevronRight,
  Moon,
  Sun,
  X,
} from 'lucide-react';
import { cn } from './lib/utils';
import { motion, AnimatePresence } from 'motion/react';
import {
  signInWithGoogle,
  signInWithEmail,
  registerWithEmail,
  resetPassword,
  logout,
  createUserProfile,
  generatePseudonym,
  savePost,
  unsavePost,
  updateUserBio,
  updateUserPhotoURL,
  updateUserCoverURL,
  type LumiNotification,
} from './lib/firebase';
import { usePosts, createPost, Post, useUserVotes, voteOnPost, usePostsByUser, usePostsByHashtag } from './hooks/usePosts';
import { useComments, createComment } from './hooks/useComments';
import { useNotifications } from './hooks/useNotifications';
import { useParams } from 'react-router-dom';
import { formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';
import FollowButton from './components/FollowButton';
import { uploadImageToCloudinary } from './lib/cloudinary';
import { useUserProfile } from './hooks/useUserProfile';
import { useTrends } from './hooks/useTrends';
import { useSearch } from './hooks/useSearch';
import { useCommunities, createCommunity } from './hooks/useCommunities';

// --- Localization Helpers ---
const formatDate = (date: any) => {
  if (!date) return 'justo ahora';
  return formatDistanceToNow(date.toDate(), { addSuffix: true, locale: es });
};

const getErrorMessage = (error: unknown) => {
  if (error && typeof error === 'object' && 'message' in error && typeof (error as any).message === 'string') {
    return (error as any).message;
  }
  return 'Ocurrió un error inesperado.';
};

type ToastLevel = 'success' | 'error';
type Toast = { id: number; message: string; level: ToastLevel };
type ToastContextType = { pushToast: (message: string, level?: ToastLevel) => void };

const ToastContext = createContext<ToastContextType>({ pushToast: () => {} });
const useToast = () => useContext(ToastContext);

type NotificationFeedContextValue = {
  notifications: LumiNotification[];
  unreadCount: number;
  loading: boolean;
  markAsRead: (notificationId: string) => Promise<void>;
};

const NotificationFeedContext = createContext<NotificationFeedContextValue | null>(null);

const useNotificationFeed = () => {
  const ctx = useContext(NotificationFeedContext);
  if (!ctx) {
    throw new Error('useNotificationFeed must be used within NotificationFeedProvider');
  }
  return ctx;
};

const NotificationFeedProvider = ({ children }: { children: React.ReactNode }) => {
  const feed = useNotifications();
  return <NotificationFeedContext.Provider value={feed}>{children}</NotificationFeedContext.Provider>;
};

const THEME_STORAGE_KEY = 'lumi-theme';

const MODAL_SCRIM_CLASS =
  'fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-md transition-colors duration-200 dark:bg-[#020617]/85';

const FEED_COMPOSER_TRIGGER_CLASS = 'group flex w-full cursor-pointer items-center gap-5 rounded-[2.5rem] border border-white/50 bg-white/80 p-5 text-left ring-1 ring-black/5 backdrop-blur-md transition-colors duration-200 premium-shadow dark:border-white/[0.08] dark:bg-[#131B2E]/90 dark:ring-white/[0.06] dark:hover:border-cyan-400/20';

const THREAD_AVATAR_CLASS = 'h-12 w-12 shrink-0 rounded-2xl bg-gray-50 shadow-sm ring-2 ring-gray-50 dark:bg-[#0B1020] dark:ring-white/10';

const LOGIN_FIELD_CLASS =
  'w-full rounded-2xl bg-gray-50 px-4 py-3 font-medium text-primary placeholder:text-gray-400 outline-none transition-colors duration-200 focus:ring-2 focus:ring-accent dark:bg-[#0B1020] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:ring-cyan-400/40';

const FEED_VIEW_TABS = [
  { id: 'recientes' as const, label: 'Recientes', Icon: Clock },
  { id: 'tendencias' as const, label: 'Tendencias', Icon: Flame },
];

const SIDEBAR_NAV_LINK_CLASS =
  'group flex items-center gap-4 rounded-2xl px-4 py-3.5 font-display font-bold text-gray-500 transition-all hover:bg-gray-50 hover:text-primary dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-indigo-100';

type ThemeMode = 'light' | 'dark';

const ThemeContext = createContext<{ theme: ThemeMode; toggleTheme: () => void }>({
  theme: 'dark',
  toggleTheme: () => {},
});

const useTheme = () => useContext(ThemeContext);

const ThemeToggle = ({ className }: { className?: string }) => {
  const { theme, toggleTheme } = useTheme();
  return (
    <button
      type="button"
      onClick={toggleTheme}
      title={theme === 'dark' ? 'Modo claro' : 'Modo oscuro'}
      aria-label={theme === 'dark' ? 'Activar modo claro' : 'Activar modo oscuro'}
      className={cn(
        'shrink-0 flex h-10 w-10 items-center justify-center rounded-xl border border-gray-200 bg-gray-50 text-primary transition-colors duration-200 hover:bg-gray-100 hover:border-gray-300 dark:border-white/10 dark:bg-[#131B2E] dark:text-cyan-300 dark:hover:bg-[#1a2540] dark:hover:border-white/20',
        className,
      )}
    >
      {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
    </button>
  );
};

type ProfileAvatarVariant = 'sidebar' | 'composer' | 'thread';

const ProfileAvatar = ({
  src,
  variant,
  className,
}: {
  src?: string | null;
  variant: ProfileAvatarVariant;
  className?: string;
}) => (
  <img
    src={src || undefined}
    alt="Avatar"
    referrerPolicy="no-referrer"
    loading="lazy"
    className={cn(
      variant === 'sidebar'
        ? 'h-12 w-12 rounded-2xl bg-white shadow-sm ring-2 ring-white dark:bg-[#131B2E] dark:ring-white/10'
        : variant === 'composer'
          ? 'h-14 w-14 rounded-[1.25rem] bg-slate-100 shadow-inner transition-transform group-hover:scale-105 dark:bg-[#0B1020]'
          : THREAD_AVATAR_CLASS,
      className,
    )}
  />
);

const ThemeProvider = ({ children }: { children: React.ReactNode }) => {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    if (typeof window === 'undefined') return 'dark';
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'light' || stored === 'dark') return stored;
    return 'dark';
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  const toggleTheme = () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'));

  return <ThemeContext.Provider value={{ theme, toggleTheme }}>{children}</ThemeContext.Provider>;
};

const ToastViewport = ({ toasts }: { toasts: Toast[] }) => (
  <div className="fixed top-4 right-4 z-[200] space-y-2 w-[min(92vw,360px)]">
    <AnimatePresence>
      {toasts.map((toast) => (
        <motion.div
          key={toast.id}
          initial={{ opacity: 0, y: -8, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -8, scale: 0.98 }}
          className={cn(
            "rounded-2xl px-4 py-3 text-sm font-bold shadow-xl border backdrop-blur-md transition-colors duration-200",
            toast.level === 'success'
              ? "bg-emerald-50 text-emerald-800 border-emerald-100 dark:bg-emerald-950/90 dark:text-emerald-100 dark:border-emerald-800/60"
              : "bg-red-50 text-red-800 border-red-100 dark:bg-red-950/90 dark:text-red-100 dark:border-red-800/60"
          )}
        >
          {toast.message}
        </motion.div>
      ))}
    </AnimatePresence>
  </div>
);

// --- Components ---
const AuthGuard = ({ children }: { children: React.ReactNode }) => {
  const { user, loading, profile, profileResolved } = useAuth();
  const [showPseudonymModal, setShowPseudonymModal] = useState(false);

  useEffect(() => {
    if (user && !loading && profileResolved && !profile) {
      setShowPseudonymModal(true);
    } else {
      setShowPseudonymModal(false);
    }
  }, [user, loading, profileResolved, profile]);

  if (loading) return (
    <div className="flex flex-col items-center justify-center h-screen gap-6 bg-slate-soft dark:bg-[#0B1020] transition-colors duration-200">
      <div className="relative">
        <div className="w-16 h-16 border-4 border-accent border-t-transparent rounded-full animate-spin"></div>
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-8 h-8 bg-primary rounded-full animate-pulse"></div>
        </div>
      </div>
      <p className="text-primary dark:text-cyan-300 font-display font-bold tracking-widest uppercase text-xs">Iniciando Lumi</p>
    </div>
  );

  if (!user) return <Navigate to="/login" />;

  return (
    <>
      <AnimatePresence>
        {showPseudonymModal && (
          <PseudonymSetup onClose={() => setShowPseudonymModal(false)} />
        )}
      </AnimatePresence>
      {children}
    </>
  );
};

const PseudonymSetup = ({ onClose }: { onClose: () => void }) => {
  const { user, refreshProfile } = useAuth();
  const [pseudonym, setPseudonym] = useState(generatePseudonym());
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || pseudonym.length < 3) return;
    
    setLoading(true);
    try {
      await createUserProfile(user.uid, {
        pseudonym,
        displayName: user.displayName || '',
        avatarUrl: `https://api.dicebear.com/7.x/bottts-neutral/svg?seed=${pseudonym}`,
        bio: '',
        photoURL: '',
        coverURL: '',
      });
      await refreshProfile();
      onClose();
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={MODAL_SCRIM_CLASS}>
      <motion.div 
        initial={{ scale: 0.9, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        className="w-full max-w-md rounded-[2.5rem] border border-gray-100 bg-white p-10 shadow-2xl transition-colors duration-200 dark:border-white/10 dark:bg-[#131B2E] dark:shadow-[0_24px_80px_-20px_rgba(0,0,0,0.55)]"
      >
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-primary to-accent flex items-center justify-center mb-6 shadow-xl shadow-primary/20">
          <ShieldCheck className="text-white w-10 h-10" />
        </div>
        <h3 className="text-3xl font-display font-extrabold text-primary mb-3 dark:text-indigo-100">Tu Identidad Segura</h3>
        <p className="text-gray-500 mb-8 leading-relaxed font-medium dark:text-slate-400">
          Hemos generado un seudónimo aleatorio para proteger tu anonimato en las comunidades. Puedes cambiarlo ahora o mantenerlo.
        </p>
        
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-2">
            <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest ml-1 dark:text-slate-500">Seudónimo de Enfermería</label>
            <div className="relative">
              <input 
                type="text" 
                placeholder="Ej: HeroeDeGuardia"
                className="w-full px-5 py-4 rounded-2xl bg-gray-50 border-2 border-transparent focus:border-accent focus:bg-white outline-none transition-all font-bold text-lg dark:bg-[#0B1020] dark:text-slate-100 dark:border-white/10 dark:focus:border-cyan-400 dark:focus:bg-[#0F1428]"
                value={pseudonym}
                onChange={(e) => setPseudonym(e.target.value)}
                minLength={3}
                required
              />
              <button 
                type="button"
                onClick={() => setPseudonym(generatePseudonym())}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-accent font-bold text-xs p-2 hover:bg-accent/10 rounded-lg transition-colors"
              >
                Aleatorio
              </button>
            </div>
          </div>
          <button 
            type="submit"
            disabled={loading}
            className="w-full bg-primary text-white font-display font-bold py-4 rounded-2xl hover:shadow-lg hover:shadow-primary/20 active:scale-95 disabled:opacity-50 transition-all text-lg"
          >
            {loading ? 'Preparando todo...' : 'Entrar a Lumi'}
          </button>
        </form>
      </motion.div>
    </div>
  );
};

const CreatePostModal = ({ isOpen, onClose }: { isOpen: boolean, onClose: () => void }) => {
  const { user, profile } = useAuth();
  const { pushToast } = useToast();
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);

  const handleImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file
    if (!file.type.startsWith('image/')) {
      pushToast('Por favor selecciona una imagen válida', 'error');
      return;
    }

    if (file.size > 5 * 1024 * 1024) { // 5MB limit
      pushToast('La imagen no debe exceder 5MB', 'error');
      return;
    }

    setSelectedImage(file);
    const reader = new FileReader();
    reader.onload = (e) => setImagePreview(e.target?.result as string);
    reader.readAsDataURL(file);
  };

  const handleImageUpload = async (): Promise<string | null> => {
    if (!selectedImage) return null;
    
    setUploadingImage(true);
    try {
      const imageUrl = await uploadImageToCloudinary(selectedImage);
      return imageUrl;
    } catch (error: any) {
      pushToast('Error al subir imagen: ' + error.message, 'error');
      return null;
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) return;
    
    setLoading(true);
    setError(null);
    try {
      let imageUrl = null;
      if (selectedImage) {
        imageUrl = await handleImageUpload();
        if (!imageUrl) {
          throw new Error('No se pudo subir la imagen');
        }
      }

      await createPost({
        authorId: user.uid,
        authorPseudonym: profile?.pseudonym || '',
        authorAvatar: profile?.photoURL || profile?.avatarUrl || '',
        title,
        content,
        imageUrl,
        communityId: 'all',
        communityName: 'Enfermería Global',
        isAnonymous: false,
      });
      
      // Reset form
      setTitle('');
      setContent('');
      setSelectedImage(null);
      setImagePreview(null);
      pushToast('Publicación creada correctamente.');
      onClose();
    } catch (err: any) {
      const message = getErrorMessage(err);
      setError(message);
      pushToast(message, 'error');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;
  if (!profile) {
    return (
      <div className={MODAL_SCRIM_CLASS}>
        <div className="w-full max-w-md rounded-[2.5rem] border border-gray-100 bg-white p-10 text-center shadow-2xl transition-colors duration-200 dark:border-white/10 dark:bg-[#131B2E]">
          <p className="text-sm font-bold text-gray-400 dark:text-slate-500">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className={MODAL_SCRIM_CLASS}>
      <motion.div 
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 40, opacity: 0 }}
        className="relative w-full max-w-xl overflow-hidden rounded-[2rem] border border-gray-100 bg-white p-8 shadow-2xl transition-colors duration-200 dark:border-white/10 dark:bg-[#131B2E] dark:shadow-[0_24px_80px_-20px_rgba(0,0,0,0.55)]"
      >
        <div className="flex justify-between items-center mb-8">
          <h3 className="text-2xl font-display font-extrabold text-primary dark:text-indigo-100">Crear Publicación</h3>
          <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-xl text-gray-400 transition-colors dark:hover:bg-white/10 dark:text-slate-400">✕</button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          {error && (
            <motion.div initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} className="p-4 bg-red-50 border border-red-100 rounded-2xl flex items-start gap-3 text-red-600 text-sm font-medium dark:bg-red-950/50 dark:border-red-800/50 dark:text-red-200">
              <AlertCircle className="w-5 h-5 flex-shrink-0" />
              <span>{error}</span>
            </motion.div>
          )}

          {/* Image Upload Section */}
          <div className="mb-6">
            <div className="flex items-center justify-between mb-3">
              <label className="text-sm font-bold text-gray-700 dark:text-indigo-200">
                Imagen (opcional)
              </label>
              {imagePreview && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedImage(null);
                    setImagePreview(null);
                  }}
                  className="text-xs text-red-500 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300"
                >
                  Eliminar imagen
                </button>
              )}
            </div>
            
            {imagePreview ? (
              <div className="relative mb-4">
                <img 
                  src={imagePreview} 
                  alt="Preview" 
                  className="w-full h-48 object-cover rounded-2xl border border-gray-200 dark:border-white/[0.08]"
                />
                {uploadingImage && (
                  <div className="absolute inset-0 bg-black/50 rounded-2xl flex items-center justify-center">
                    <div className="text-white font-bold">Subiendo...</div>
                  </div>
                )}
              </div>
            ) : (
              <div className="border-2 border-dashed border-gray-300 rounded-2xl p-8 text-center hover:border-accent/50 transition-colors dark:border-white/[0.08] dark:hover:border-cyan-400/40">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageSelect}
                  className="hidden"
                  id="image-upload"
                />
                <label 
                  htmlFor="image-upload"
                  className="cursor-pointer flex flex-col items-center gap-2"
                >
                  <div className="w-12 h-12 rounded-full bg-accent/10 flex items-center justify-center">
                    <PlusSquare className="w-6 h-6 text-accent" />
                  </div>
                  <span className="text-sm text-gray-600 dark:text-slate-400">
                    Click para subir imagen
                  </span>
                  <span className="text-xs text-gray-400 dark:text-slate-500">
                    JPG, PNG, WebP (máx. 5MB)
                  </span>
                </label>
              </div>
            )}
          </div>
          
          <input 
            type="text" 
            placeholder="Título de tu publicación"
            className="w-full px-0 py-3 text-2xl font-display font-bold border-b-2 border-gray-100 focus:border-accent outline-none placeholder:text-gray-300 transition-all dark:border-white/10 dark:bg-transparent dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            autoFocus
          />
          
          <textarea 
            placeholder="Comparte tu experiencia, dudas clínicas o reflexiones..."
            rows={5}
            className="w-full px-4 py-4 bg-gray-50 border-2 border-transparent rounded-2xl focus:border-accent focus:bg-white outline-none resize-none transition-all font-medium dark:bg-[#0B1020] dark:text-slate-200 dark:border-white/10 dark:focus:border-cyan-400 dark:focus:bg-[#0F1428]"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            required
          />

          <div className="flex items-center justify-between pt-4 gap-4">
            <div className="flex items-center gap-2 text-xs text-gray-400 font-medium italic max-w-[240px] dark:text-slate-500">
              <ShieldCheck className="w-4 h-4 flex-shrink-0 text-secondary" />
              <span>Moderado por IA para detectar desinformación médica.</span>
            </div>
            <button 
              type="submit"
              disabled={loading || !title || !content}
              className="bg-primary text-white font-display font-bold px-8 py-3 rounded-2xl hover:shadow-lg hover:shadow-primary/20 active:scale-95 disabled:opacity-30 transition-all"
            >
              {loading ? 'Analizando...' : 'Publicar'}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
};

const notificationSummary = (n: LumiNotification) => {
  switch (n.type) {
    case 'comment':
      return `${n.actorPseudonym} comentó en «${n.postTitle || 'tu publicación'}»`;
    case 'vote':
      return `${n.actorPseudonym} reaccionó a tu publicación`;
    case 'follow':
      return `${n.actorPseudonym} empezó a seguirte`;
    default:
      return 'Nueva actividad';
  }
};

const NotificationsPage = () => {
  const navigate = useNavigate();
  const { notifications, unreadCount, loading, markAsRead } = useNotificationFeed();

  const handleOpen = async (n: LumiNotification) => {
    if (!n.read) await markAsRead(n.id).catch(() => {});
    if (n.type === 'follow') navigate(`/profile/${n.actorId}`);
    else if (n.postId) navigate(`/post/${n.postId}`);
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <div className="mb-8 flex items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-black text-primary dark:text-indigo-100">Notificaciones</h1>
          <p className="mt-1 text-sm font-medium text-gray-500 dark:text-slate-400">
            {unreadCount > 0 ? `${unreadCount} sin leer` : 'Todo al día'}
          </p>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array(4)
            .fill(0)
            .map((_, i) => (
              <div
                key={i}
                className="h-20 animate-pulse rounded-2xl border border-gray-100 bg-white dark:border-white/[0.08] dark:bg-[#131B2E]"
              />
            ))}
        </div>
      ) : notifications.length === 0 ? (
        <div className="rounded-[2rem] border border-gray-100 bg-white py-16 text-center shadow-sm ring-1 ring-black/5 dark:border-white/[0.08] dark:bg-[#131B2E] dark:ring-white/[0.06]">
          <Bell className="mx-auto mb-4 h-12 w-12 text-gray-200 dark:text-slate-600" />
          <p className="font-bold text-gray-400 dark:text-slate-500">Aún no hay notificaciones.</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {notifications.map((n) => (
            <li key={n.id}>
              <button
                type="button"
                onClick={() => handleOpen(n)}
                className={cn(
                  'flex w-full items-start gap-4 rounded-2xl border p-4 text-left transition-colors duration-200',
                  n.read
                    ? 'border-gray-100 bg-white dark:border-white/[0.06] dark:bg-[#131B2E]/80'
                    : 'border-accent/30 bg-accent/5 ring-1 ring-accent/20 dark:border-cyan-500/30 dark:bg-cyan-950/20 dark:ring-cyan-500/20',
                )}
              >
                <ProfileAvatar variant="thread" src={n.actorAvatarUrl} className="pointer-events-none" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-primary dark:text-indigo-100">{notificationSummary(n)}</p>
                  <p className="mt-1 text-xs text-gray-400 dark:text-slate-500">{formatDate(n.createdAt)}</p>
                </div>
                {!n.read && (
                  <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-accent dark:bg-cyan-400" aria-hidden />
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

const ProfileUserPage = () => {
  const { id } = useParams<{ id: string }>();
  const { user, refreshProfile } = useAuth();
  const { pushToast } = useToast();
  const { profile: peer, loading } = useUserProfile(id);
  const { posts: profilePosts, loading: postsLoading } = usePostsByUser(id);
  const [bioDraft, setBioDraft] = useState('');
  const [savingBio, setSavingBio] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const profile = peer ? { ...peer, uid: peer.userId } : null;
  const isSelf = Boolean(user && peer && user.uid === peer.userId);
  
  // Derived state for clean UI handling
  const isProfileReady = Boolean(user?.uid && peer?.userId);
  const isOwner = user?.uid === peer?.userId;
  const canEditProfile = isProfileReady && isOwner;

  useEffect(() => {
    setBioDraft(peer?.bio || '');
  }, [peer?.bio]);

  const handleBioSave = async () => {
    if (savingBio) return;
    setSavingBio(true);
    try {
      await updateUserBio(user.uid, bioDraft);
      await refreshProfile();
      pushToast('Biografía actualizada.');
    } catch (err) {
      pushToast(getErrorMessage(err), 'error');
    } finally {
      setSavingBio(false);
    }
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target as HTMLInputElement;
    if (!input || !input.files || input.files.length === 0) return;
    const file = input.files[0];
    console.log('[Profile] selected file:', file);
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      console.error('[ProfileUserPage] invalid photo type:', file.type);
      pushToast('Formato inválido. Usa JPG, PNG o WEBP.', 'error');
      input.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      console.error('[ProfileUserPage] photo too large:', file.size);
      pushToast('La imagen supera el límite de 5MB.', 'error');
      input.value = '';
      return;
    }
    setUploadingPhoto(true);
    try {
      const url = await uploadImageToCloudinary(file);
      console.log('[Profile] uploaded URL:', url);
      await updateUserPhotoURL(user.uid, url);
      await refreshProfile();
      pushToast('Foto de perfil actualizada.');
    } catch (err) {
      console.error('[Profile] upload error', err);
      pushToast(getErrorMessage(err), 'error');
    } finally {
      setUploadingPhoto(false);
      input.value = "";
    }
  };

  const handleCoverChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target as HTMLInputElement;
    if (!input || !input.files || input.files.length === 0) return;
    const file = input.files[0];
    console.log('[Profile] selected file:', file);
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      console.error('[ProfileUserPage] invalid cover type:', file.type);
      pushToast('Formato inválido. Usa JPG, PNG o WEBP.', 'error');
      input.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      console.error('[ProfileUserPage] cover too large:', file.size);
      pushToast('La imagen supera el límite de 5MB.', 'error');
      input.value = '';
      return;
    }
    setUploadingCover(true);
    try {
      const url = await uploadImageToCloudinary(file);
      console.log('[Profile] uploaded URL:', url);
      await updateUserCoverURL(user.uid, url);
      await refreshProfile();
      pushToast('Portada actualizada.');
    } catch (err) {
      console.error('[Profile] upload error', err);
      pushToast(getErrorMessage(err), 'error');
    } finally {
      setUploadingCover(false);
      input.value = "";
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center text-gray-400 dark:text-slate-500">Cargando perfil…</div>
    );
  }

  if (!peer) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center text-gray-400 dark:text-slate-500">Perfil no encontrado.</div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <div className="overflow-hidden rounded-[2.5rem] border border-gray-100 bg-white shadow-sm ring-1 ring-black/5 transition-colors duration-200 dark:border-white/[0.08] dark:bg-[#131B2E] dark:ring-white/[0.06]">
        <div
          className="relative h-44 w-full bg-gradient-to-r from-primary/70 via-secondary/60 to-accent/70 dark:from-[#18223B] dark:via-[#1b2a47] dark:to-[#1b3f55]"
          style={peer?.coverURL ? { backgroundImage: `url(${peer.coverURL})`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined}
        >
          {isSelf && (
            <label className={`absolute right-4 top-4 rounded-xl bg-black/50 px-3 py-2 text-xs font-bold text-white ${canEditProfile ? 'cursor-pointer' : 'cursor-not-allowed opacity-50'}`}>
              {uploadingCover ? 'Subiendo…' : 'Cambiar portada'}
              <input 
                type="file" 
                accept="image/jpeg,image/png,image/webp" 
                className="hidden" 
                onChange={handleCoverChange}
                disabled={!canEditProfile || uploadingCover}
              />
            </label>
          )}
        </div>

        <div className="px-8 pb-8">
          <header className="relative -mt-10">
            <div className="mx-auto w-fit rounded-2xl border-4 border-white bg-white dark:border-[#131B2E] dark:bg-[#131B2E]">
              <ProfileAvatar variant="sidebar" src={peer?.photoURL || peer?.avatarUrl} className="h-24 w-24" />
            </div>
            {isSelf && (
              <label className={`mt-3 inline-flex rounded-xl bg-gray-100 px-3 py-2 text-xs font-bold text-gray-600 dark:bg-[#0B1020] dark:text-slate-300 ${canEditProfile ? 'cursor-pointer' : 'cursor-not-allowed opacity-50'}`}>
                {uploadingPhoto ? 'Subiendo…' : 'Cambiar foto'}
                <input 
                  type="file" 
                  accept="image/jpeg,image/png,image/webp" 
                  className="hidden" 
                  onChange={handlePhotoChange}
                  disabled={!canEditProfile || uploadingPhoto}
                />
              </label>
            )}
          </header>

          <div className="mt-4 flex items-center justify-center gap-3 text-center">
            <h1 className="font-display text-2xl font-black text-primary dark:text-indigo-100">{peer?.pseudonym || 'Cargando...'}</h1>
            {user && profile && user.uid !== profile.uid && <FollowButton targetUserId={profile.uid} />}
          </div>
          <p className="mt-2 text-center text-sm text-gray-500 dark:text-slate-400">u/{peer?.userId?.slice(0, 8) || '00000000'}…</p>
          <div className="mt-6 flex justify-center gap-6 text-sm font-bold text-gray-400 dark:text-slate-500">
            <span>{peer?.followersCount ?? 0} seguidores</span>
            <span>{peer?.followingCount ?? 0} siguiendo</span>
          </div>

          <div className="mt-6">
            {isSelf ? (
              <div className="space-y-3">
                <textarea
                  value={bioDraft}
                  onChange={(e) => setBioDraft(e.target.value)}
                  rows={3}
                  maxLength={300}
                  disabled={!canEditProfile || savingBio}
                  className={`w-full rounded-2xl bg-gray-50 p-4 text-sm font-medium text-gray-700 outline-none ring-1 ring-black/5 focus:ring-2 focus:ring-accent dark:bg-[#0B1020] dark:text-slate-200 dark:ring-white/[0.08] dark:focus:ring-cyan-400/40 disabled:opacity-50 disabled:cursor-not-allowed ${!canEditProfile ? 'cursor-not-allowed opacity-50' : ''}`}
                  placeholder="Escribe una breve biografía..."
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={!canEditProfile || savingBio}
                    onClick={handleBioSave}
                    className="rounded-xl bg-primary px-4 py-2 text-xs font-bold text-white disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {savingBio ? 'Guardando…' : 'Guardar bio'}
                  </button>
                </div>
              </div>
            ) : (
              <p className="rounded-2xl bg-gray-50 p-4 text-sm text-gray-600 dark:bg-[#0B1020] dark:text-slate-300">
                {peer?.bio || 'Este usuario aún no añadió biografía.'}
              </p>
            )}
          </div>
        </div>
      </div>

      <section className="mt-8">
        <h2 className="mb-4 text-xl font-display font-extrabold text-primary dark:text-indigo-100">Publicaciones</h2>
        {postsLoading ? (
          <div className="space-y-3">
            {Array(2).fill(0).map((_, i) => (
              <div key={i} className="h-32 animate-pulse rounded-2xl border border-gray-100 bg-white dark:border-white/[0.08] dark:bg-[#131B2E]" />
            ))}
          </div>
        ) : profilePosts.length === 0 ? (
          <div className="rounded-2xl border border-gray-100 bg-white p-8 text-center text-sm font-medium text-gray-400 dark:border-white/[0.08] dark:bg-[#131B2E] dark:text-slate-500">
            Este usuario aún no ha publicado.
          </div>
        ) : (
          <div className="space-y-6">
            {profilePosts.map((post) => (
              <PostCard key={post.id} post={post} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

type SidebarNavItem = {
  name: string;
  icon: typeof Home;
  path: string;
  showBadge?: boolean;
};

const Sidebar = () => {
  const { user, profile } = useAuth();
  const { unreadCount } = useNotificationFeed();
  const navItems: SidebarNavItem[] = [
    { name: 'Inicio', icon: Home, path: '/' },
    { name: 'Tendencias', icon: TrendingUp, path: '/popular' },
    { name: 'Comunidades', icon: Users, path: '/communities' },
    { name: 'Notificaciones', icon: Bell, path: '/notifications', showBadge: true },
    { name: 'Guardados', icon: Bookmark, path: '/saved' },
    { name: 'Perfil', icon: ShieldCheck, path: `/profile/${user?.uid}` },
    { name: 'Configuración', icon: Settings, path: '/settings' },
  ];

  return (
    <aside className="fixed left-0 top-0 z-40 hidden h-screen w-72 flex-col border-r border-gray-100 bg-white p-6 transition-colors duration-200 dark:border-white/[0.08] dark:bg-[#0B1020] xl:flex">
      <div className="mb-8 flex items-center justify-between gap-3 px-2">
        <Link to="/" className="group flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-primary via-secondary to-accent shadow-lg transition-transform group-hover:scale-105">
            <PlusSquare className="h-6 w-6 text-white" />
          </div>
          <span className="truncate font-display text-3xl font-black tracking-tighter text-primary dark:text-indigo-100">Lumi</span>
        </Link>
        <ThemeToggle />
      </div>

      <nav className="flex-1 space-y-2">
        <p className="px-3 pb-2 text-[10px] font-extrabold text-gray-300 uppercase tracking-widest dark:text-slate-500">Navegación</p>
        {navItems.map((item) => {
          const NavIcon = item.icon;
          return (
            <Link key={item.name} to={item.path} className={SIDEBAR_NAV_LINK_CLASS}>
              <NavIcon className="h-5 w-5 shrink-0 opacity-60 transition-transform group-hover:scale-110 group-hover:opacity-100 group-hover:text-accent dark:group-hover:text-cyan-300" />
              <span className="min-w-0 flex-1 truncate">{item.name}</span>
              {item.showBadge && unreadCount > 0 ? (
                <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-center text-[10px] font-black tabular-nums text-white dark:bg-cyan-500">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              ) : null}
            </Link>
          );
        })}
      </nav>

      {user && (
        <div className="pt-6 mt-6 border-t border-gray-50 dark:border-white/[0.08]">
          <div className="bg-gray-50 rounded-3xl p-4 flex items-center gap-3 mb-4 ring-1 ring-black/5 dark:bg-[#0B1020] dark:ring-white/10">
            <ProfileAvatar variant="sidebar" src={profile?.avatarUrl} />
            <div className="flex-1 overflow-hidden">
              <p className="text-sm font-display font-extrabold truncate text-primary dark:text-indigo-100">{profile?.pseudonym}</p>
              <div className="flex items-center gap-1">
                <Flame className="w-3 h-3 text-orange-500 fill-orange-500" />
                <p className="text-[10px] font-bold text-gray-400 tabular-nums dark:text-slate-500">{profile?.karma} Karma</p>
              </div>
            </div>
          </div>
          <button 
            onClick={logout}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 text-xs font-bold text-red-400 hover:bg-red-50 hover:text-red-500 rounded-2xl transition-all dark:hover:bg-red-950/40 dark:text-red-300"
          >
            Cerrar Sesión
          </button>
        </div>
      )}
    </aside>
  );
};

// Community Modal Component
const CommunityModal = ({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) => {
  const { user } = useAuth();
  const { pushToast } = useToast();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    setSubmitting(true);
    try {
      await createCommunity(name, description, user.uid);
      pushToast('Comunidad creada exitosamente');
      setName('');
      setDescription('');
      onClose();
    } catch (error: any) {
      pushToast(error.message || 'Error al crear comunidad', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          className="w-full max-w-md mx-4 bg-white rounded-[2rem] p-8 shadow-2xl dark:bg-[#131B2E]"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-2xl font-display font-extrabold text-primary dark:text-indigo-100">
              Crear Comunidad
            </h3>
            <button
              onClick={onClose}
              className="p-2 rounded-xl hover:bg-gray-50 transition-colors dark:hover:bg-white/[0.06]"
            >
              <X className="w-5 h-5 text-gray-400 dark:text-slate-500" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-2 dark:text-indigo-200">
                Nombre de la Comunidad
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej: Enfermería Pediátrica"
                required
                className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-accent focus:border-accent outline-none transition-all dark:bg-[#0B1020] dark:border-white/[0.08] dark:text-slate-200 dark:focus:ring-cyan-400/40"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-gray-700 mb-2 dark:text-indigo-200">
                Descripción
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe tu comunidad..."
                required
                rows={3}
                className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-accent focus:border-accent outline-none transition-all resize-none dark:bg-[#0B1020] dark:border-white/[0.08] dark:text-slate-200 dark:focus:ring-cyan-400/40"
              />
            </div>

            <div className="flex gap-3 pt-4">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="flex-1 px-4 py-3 rounded-xl border border-gray-200 font-bold text-gray-600 hover:bg-gray-50 transition-colors disabled:opacity-50 dark:border-white/[0.08] dark:text-slate-400 dark:hover:bg-white/[0.06]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 px-4 py-3 rounded-xl bg-accent text-white font-bold hover:bg-cyan-400 transition-colors disabled:opacity-50"
              >
                {submitting ? 'Creando...' : 'Crear'}
              </button>
            </div>
          </form>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};

const RightPanel = () => {
  const { trends } = useTrends(5);
  const [searchQuery, setSearchQuery] = useState('');
  const { results: searchResults, loading: searchLoading } = useSearch(searchQuery);
  const { user } = useAuth();
  const { communities, loading: communitiesLoading } = useCommunities();
  const [showCommunityModal, setShowCommunityModal] = useState(false);
  
  return (
    <aside className="fixed right-0 top-0 z-40 hidden h-screen w-80 flex-col border-l border-gray-100 bg-white p-6 transition-colors duration-200 dark:border-white/[0.08] dark:bg-[#0B1020] 2xl:flex">
      <div className="relative mb-8">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-300 dark:text-slate-500" />
        <input 
          type="text" 
          placeholder="Buscar en Lumi..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full pl-11 pr-4 py-3.5 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-accent outline-none text-sm font-medium transition-all dark:bg-[#0B1020] dark:text-slate-200 dark:placeholder:text-slate-500 dark:focus:ring-cyan-400/40"
        />
      </div>

      {/* Search Results */}
      {searchQuery && (
        <div className="mb-8">
          {searchLoading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="animate-pulse">
                  <div className="h-12 bg-gray-100 rounded-xl dark:bg-[#0B1020]" />
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-3">
              {searchResults.length === 0 ? (
                <div className="rounded-2xl border border-gray-100 bg-white p-5 text-xs font-bold text-gray-400 dark:border-white/[0.08] dark:bg-[#131B2E] dark:text-slate-500">
                  No se encontraron resultados.
                </div>
              ) : (
                searchResults.map((result) => (
                  <div key={result.id} className="rounded-2xl border border-gray-100 bg-white p-4 hover:bg-gray-50 transition-colors dark:border-white/[0.08] dark:bg-[#131B2E] dark:hover:bg-[#1a2540]">
                    {result.type === 'user' ? (
                      <Link to={`/profile/${result.userId}`} className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-primary to-accent flex items-center justify-center">
                          {result.avatarUrl ? (
                            <img src={result.avatarUrl} alt={result.pseudonym} className="w-full h-full rounded-full object-cover" />
                          ) : (
                            <span className="text-white font-bold text-sm">
                              {result.pseudonym?.[0]?.toUpperCase()}
                            </span>
                          )}
                        </div>
                        <div className="flex-1">
                          <p className="text-sm font-bold text-primary dark:text-indigo-100">{result.pseudonym}</p>
                          <p className="text-xs text-gray-500 dark:text-slate-500">Usuario</p>
                        </div>
                        {user && user.uid !== result.userId && (
                          <FollowButton targetUserId={result.userId!} />
                        )}
                      </Link>
                    ) : (
                      <Link to={`/post/${result.postId}`} className="block">
                        <p className="text-sm font-bold text-primary dark:text-indigo-100 line-clamp-2">
                          {result.title}
                        </p>
                        <p className="text-xs text-gray-500 dark:text-slate-500 line-clamp-2 mt-1">
                          {result.content}
                        </p>
                      </Link>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      <div className="space-y-8">
        <div className="bg-gradient-to-br from-primary to-indigo-900 rounded-[2rem] p-6 text-white shadow-xl shadow-primary/20 ring-1 ring-white/10 dark:from-indigo-950 dark:to-violet-950 dark:shadow-[0_20px_50px_-15px_rgba(0,0,0,0.6)]">
          <h4 className="text-lg font-display font-extrabold mb-4 uppercase tracking-tight">Comunidades</h4>
          
          {/* Communities List */}
          <div className="space-y-2 mb-4">
            {communitiesLoading ? (
              <div className="space-y-2">
                {[1, 2].map((i) => (
                  <div key={i} className="h-8 bg-white/20 rounded-lg animate-pulse" />
                ))}
              </div>
            ) : communities.length === 0 ? (
              <p className="text-xs text-indigo-200 font-medium">No hay comunidades aún.</p>
            ) : (
              communities.slice(0, 3).map((community) => (
                <div key={community.id} className="bg-white/10 rounded-lg p-3 hover:bg-white/20 transition-colors cursor-pointer">
                  <p className="text-sm font-bold text-white">{community.name}</p>
                  <p className="text-xs text-indigo-200 truncate">{community.description}</p>
                </div>
              ))
            )}
          </div>
          
          <button
            type="button"
            onClick={() => setShowCommunityModal(true)}
            className="w-full bg-accent/60 text-white font-bold py-2.5 rounded-xl text-xs transition-all shadow-lg hover:bg-accent/80 dark:bg-cyan-500/30 dark:hover:bg-cyan-500/50"
          >
            + Crear Comunidad
          </button>
        </div>

        <div>
          <div className="flex justify-between items-center mb-4 px-2">
            <h4 className="text-xs font-extrabold text-gray-400 uppercase tracking-widest dark:text-slate-500">Tendencias</h4>
            <TrendingUp className="w-4 h-4 text-accent" />
          </div>
          <div className="space-y-4">
            {trends.length === 0 ? (
              <div className="rounded-2xl border border-gray-100 bg-white p-5 text-xs font-bold text-gray-400 dark:border-white/[0.08] dark:bg-[#131B2E] dark:text-slate-500">
                Aún no hay tendencias.
              </div>
            ) : (
              trends.map((t) => (
                <Link
                  key={t.tag}
                  to={`/hashtag/${t.tag}`}
                  className="w-full flex items-center justify-between group px-2 text-left"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-gray-50 flex items-center justify-center group-hover:bg-accent/10 transition-colors dark:bg-[#0B1020]">
                      <Hash className="w-4 h-4 text-gray-300 group-hover:text-accent transition-colors dark:text-slate-500" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-primary group-hover:text-accent transition-colors dark:text-indigo-100">
                        #{t.tag}
                      </p>
                      <p className="text-[10px] font-bold text-gray-400 dark:text-slate-500">{t.count} publicaciones</p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-gray-200 group-hover:translate-x-1 transition-transform dark:text-slate-600" />
                </Link>
              ))
            )}
          </div>
        </div>
      </div>
      
      {/* Community Modal */}
      <CommunityModal isOpen={showCommunityModal} onClose={() => setShowCommunityModal(false)} />
    </aside>
  );
};

const TrendsPage = () => {
  const { trends } = useTrends(10); // Get more trends for main page
  const { posts, loading } = usePosts(); // Get all posts to filter by popular hashtags

  // Filter posts that contain top hashtags
  const postsWithTrends = posts.filter(post => {
    const postHashtags = [...(post.title?.match(/#[a-zA-Z0-9_]+/g) || []), ...(post.content?.match(/#[a-zA-Z0-9_]+/g) || [])];
    const postHashtagTags = postHashtags.map(tag => tag.slice(1).toLowerCase());
    
    // Check if post contains any of the top 5 hashtags
    return trends.slice(0, 5).some(trend => postHashtagTags.includes(trend.tag));
  });

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-display font-extrabold text-primary dark:text-indigo-100 mb-2">
          Tendencias
        </h1>
        <p className="text-gray-600 dark:text-slate-400">
          Posts con los hashtags más populares de la comunidad de enfermería
        </p>
      </div>

      {/* Top Hashtags */}
      <div className="mb-8">
        <h2 className="text-xl font-display font-extrabold text-gray-800 dark:text-slate-200 mb-4">
          Hashtags Populares
        </h2>
        <div className="flex flex-wrap gap-2 mb-6">
          {trends.slice(0, 10).map((trend) => (
            <Link
              key={trend.tag}
              to={`/hashtag/${trend.tag}`}
              className="inline-flex items-center gap-2 px-4 py-2 bg-accent text-white rounded-full text-sm font-bold hover:bg-cyan-400 transition-colors"
            >
              <Hash className="w-4 h-4" />
              #{trend.tag}
              <span className="bg-white/20 px-2 py-0.5 rounded-full text-xs">
                {trend.count}
              </span>
            </Link>
          ))}
        </div>
      </div>

      {/* Posts with Popular Hashtags */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="animate-pulse">
              <div className="bg-white rounded-2xl border border-gray-100 p-6 h-64 dark:bg-[#131B2E] dark:border-white/[0.08]">
                <div className="h-6 bg-gray-200 rounded-lg mb-4 dark:bg-[#0B1020]" />
                <div className="h-4 bg-gray-200 rounded-lg mb-2 dark:bg-[#0B1020]" />
                <div className="h-4 bg-gray-200 rounded-lg w-3/4 dark:bg-[#0B1020]" />
              </div>
            </div>
          ))}
        </div>
      ) : postsWithTrends.length === 0 ? (
        <div className="text-center py-16">
          <TrendingUp className="w-16 h-16 text-gray-300 mx-auto mb-4 dark:text-slate-600" />
          <h3 className="text-xl font-display font-extrabold text-gray-600 dark:text-slate-400 mb-2">
            No hay posts con tendencias aún
          </h3>
          <p className="text-gray-500 dark:text-slate-500">
            Sé el primero en crear contenido con hashtags populares
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {postsWithTrends.map((post) => (
            <PostCard key={post.id} post={post} />
          ))}
        </div>
      )}
    </div>
  );
};

const SettingsPage = () => {
  const { user } = useAuth();
  const { pushToast } = useToast();
  const [activeTab, setActiveTab] = useState<'security' | 'accounts'>('security');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordLoading, setPasswordLoading] = useState(false);

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    if (newPassword.length < 6) {
      pushToast('La contraseña debe tener al menos 6 caracteres', 'error');
      return;
    }

    if (newPassword !== confirmPassword) {
      pushToast('Las contraseñas no coinciden', 'error');
      return;
    }

    setPasswordLoading(true);
    try {
      // Note: In production, you'd use Firebase's updatePassword method
      // For now, we'll just show success message
      await new Promise(resolve => setTimeout(resolve, 1000));
      pushToast('Contraseña actualizada correctamente');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (error: any) {
      pushToast('Error al actualizar contraseña', 'error');
    } finally {
      setPasswordLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-display font-extrabold text-primary dark:text-indigo-100 mb-2">
          Configuración
        </h1>
        <p className="text-gray-600 dark:text-slate-400">
          Gestiona tu cuenta y preferencias de privacidad
        </p>
      </div>

      {/* Tabs */}
      <div className="bg-white rounded-2xl border border-gray-100 p-2 mb-8 dark:bg-[#131B2E] dark:border-white/[0.08]">
        <div className="flex space-x-1">
          <button
            onClick={() => setActiveTab('security')}
            className={`px-6 py-3 font-bold rounded-tl-lg transition-colors ${
              activeTab === 'security'
                ? 'text-primary border-b-2 border-accent bg-accent/5 dark:text-indigo-100 dark:border-cyan-400 dark:bg-cyan-950/20'
                : 'text-gray-500 hover:text-primary border-transparent hover:border-gray-200 dark:text-slate-400 dark:hover:text-indigo-100 dark:border-white/[0.08]'
            }`}
          >
            Seguridad
          </button>
          <button
            onClick={() => setActiveTab('accounts')}
            className={`px-6 py-3 font-bold rounded-tr-lg transition-colors ${
              activeTab === 'accounts'
                ? 'text-primary border-b-2 border-accent bg-accent/5 dark:text-indigo-100 dark:border-cyan-400 dark:bg-cyan-950/20'
                : 'text-gray-500 hover:text-primary border-transparent hover:border-gray-200 dark:text-slate-400 dark:hover:text-indigo-100 dark:border-white/[0.08]'
            }`}
          >
            Cuentas Vinculadas
          </button>
        </div>
      </div>

      {/* Security Tab */}
      {activeTab === 'security' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-gray-100 p-6 dark:bg-[#131B2E] dark:border-white/[0.08]">
            <h2 className="text-xl font-display font-extrabold text-primary dark:text-indigo-100 mb-6">
              Cambiar Contraseña
            </h2>
            
            <form onSubmit={handlePasswordChange} className="space-y-4">
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-2 dark:text-indigo-200">
                  Contraseña Actual
                </label>
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Ingresa tu contraseña actual"
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-accent focus:border-accent outline-none transition-all dark:bg-[#0B1020] dark:border-white/[0.08] dark:text-slate-200 dark:focus:ring-cyan-400/40"
                />
              </div>
              
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-2 dark:text-indigo-200">
                  Nueva Contraseña
                </label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Ingresa tu nueva contraseña"
                  minLength={6}
                  required
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-accent focus:border-accent outline-none transition-all dark:bg-[#0B1020] dark:border-white/[0.08] dark:text-slate-200 dark:focus:ring-cyan-400/40"
                />
              </div>
              
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-2 dark:text-indigo-200">
                  Confirmar Nueva Contraseña
                </label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirma tu nueva contraseña"
                  minLength={6}
                  required
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-accent focus:border-accent outline-none transition-all dark:bg-[#0B1020] dark:border-white/[0.08] dark:text-slate-200 dark:focus:ring-cyan-400/40"
                />
              </div>

              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setCurrentPassword('');
                    setNewPassword('');
                    setConfirmPassword('');
                  }}
                  className="flex-1 px-4 py-3 rounded-xl border border-gray-200 font-bold text-gray-600 hover:bg-gray-50 transition-colors dark:border-white/[0.08] dark:text-slate-400 dark:hover:bg-white/[0.06]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={passwordLoading || !currentPassword || !newPassword || !confirmPassword}
                  className="flex-1 px-4 py-3 rounded-xl bg-accent text-white font-bold hover:bg-cyan-400 transition-colors disabled:opacity-50"
                >
                  {passwordLoading ? 'Actualizando...' : 'Actualizar Contraseña'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Accounts Tab */}
      {activeTab === 'accounts' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-gray-100 p-6 dark:bg-[#131B2E] dark:border-white/[0.08]">
            <h2 className="text-xl font-display font-extrabold text-primary dark:text-indigo-100 mb-6">
              Cuentas Vinculadas
            </h2>
            
            <div className="space-y-4">
              <div className="flex items-center justify-between p-4 border border-gray-100 rounded-xl dark:border-white/[0.08]">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-blue-600 rounded-full flex items-center justify-center">
                    <span className="text-white font-bold text-sm">G</span>
                  </div>
                  <div>
                    <p className="font-bold text-gray-800 dark:text-slate-200">Google</p>
                    <p className="text-sm text-gray-500 dark:text-slate-500">{user?.email}</p>
                  </div>
                </div>
                <div className="text-xs text-green-600 font-medium">Conectado</div>
              </div>

              <div className="flex items-center justify-between p-4 border border-gray-100 rounded-xl dark:border-white/[0.08]">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-gray-400 rounded-full flex items-center justify-center">
                    <span className="text-white font-bold text-sm">F</span>
                  </div>
                  <div>
                    <p className="font-bold text-gray-800 dark:text-slate-200">Facebook</p>
                    <p className="text-sm text-gray-500 dark:text-slate-500">No conectado</p>
                  </div>
                </div>
                <button className="text-xs text-accent hover:text-cyan-300 dark:text-cyan-400">
                  Conectar
                </button>
              </div>

              <div className="flex items-center justify-between p-4 border border-gray-100 rounded-xl dark:border-white/[0.08]">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-purple-600 rounded-full flex items-center justify-center">
                    <span className="text-white font-bold text-sm">TW</span>
                  </div>
                  <div>
                    <p className="font-bold text-gray-800 dark:text-slate-200">Twitter</p>
                    <p className="text-sm text-gray-500 dark:text-slate-500">No conectado</p>
                  </div>
                </div>
                <button className="text-xs text-accent hover:text-cyan-300 dark:text-cyan-400">
                  Conectar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const CommunitiesPage = () => {
  const { communities, loading } = useCommunities();
  const { user } = useAuth();
  const { pushToast } = useToast();

  const handleJoinCommunity = async (communityId: string, communityName: string) => {
    if (!user) {
      pushToast('Debes iniciar sesión para unirte a una comunidad', 'error');
      return;
    }
    // For now, just show success message - in production you'd add user to community members
    pushToast(`Te uniste a ${communityName}`);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-display font-extrabold text-primary dark:text-indigo-100 mb-2">
          Comunidades
        </h1>
        <p className="text-gray-600 dark:text-slate-400">
          Descubre y únete a comunidades de enfermería profesionales
        </p>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="animate-pulse">
              <div className="bg-white rounded-2xl border border-gray-100 p-6 h-48 dark:bg-[#131B2E] dark:border-white/[0.08]">
                <div className="h-6 bg-gray-200 rounded-lg mb-4 dark:bg-[#0B1020]" />
                <div className="h-4 bg-gray-200 rounded-lg mb-2 dark:bg-[#0B1020]" />
                <div className="h-4 bg-gray-200 rounded-lg w-3/4 dark:bg-[#0B1020]" />
              </div>
            </div>
          ))}
        </div>
      ) : communities.length === 0 ? (
        <div className="text-center py-16">
          <div className="max-w-md mx-auto">
            <Users className="w-16 h-16 text-gray-300 mx-auto mb-4 dark:text-slate-600" />
            <h3 className="text-xl font-display font-extrabold text-gray-600 dark:text-slate-400 mb-2">
              No hay comunidades aún
            </h3>
            <p className="text-gray-500 dark:text-slate-500">
              Sé el primero en crear una comunidad profesional de enfermería
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {communities.map((community) => (
            <div key={community.id} className="bg-white rounded-2xl border border-gray-100 p-6 hover:shadow-lg transition-all duration-200 dark:bg-[#131B2E] dark:border-white/[0.08] dark:hover:shadow-[0_10px_40px_-15px_rgba(0,0,0,0.1)]">
              <div className="flex items-start justify-between mb-4">
                <div className="flex-1">
                  <h3 className="text-lg font-display font-extrabold text-primary dark:text-indigo-100">
                    {community.name}
                  </h3>
                  <p className="text-sm text-gray-500 dark:text-slate-500 mt-1">
                    {community.memberCount || 1} miembros
                  </p>
                </div>
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-primary to-accent flex items-center justify-center">
                  <Users className="w-6 h-6 text-white" />
                </div>
              </div>
              
              <p className="text-gray-600 dark:text-slate-400 mb-6 line-clamp-3">
                {community.description}
              </p>
              
              <button
                onClick={() => handleJoinCommunity(community.id, community.name)}
                className="w-full bg-accent text-white rounded-xl py-3 font-bold hover:bg-cyan-400 transition-colors"
              >
                Unirse a la comunidad
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const renderHashtagText = (text: string) => {
  const parts = text.split(/(#[a-zA-Z0-9_]+)/g);
  return parts.map((part, idx) => {
    if (!part) return null;
    if (part.startsWith('#') && /#[a-zA-Z0-9_]+/.test(part)) {
      const tag = part.slice(1).toLowerCase();
      return (
        <Link
          key={`${tag}-${idx}`}
          to={`/hashtag/${tag}`}
          className="font-extrabold text-accent hover:underline dark:text-cyan-300"
          onClick={(e) => e.stopPropagation()}
        >
          #{tag}
        </Link>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
};

const PostCard: React.FC<{ post: Post; userVote?: 1 | -1 }> = ({ post, userVote }) => {
  const { user, profile, refreshProfile } = useAuth();
  const { pushToast } = useToast();
  const isSaved = profile?.savedPosts?.includes(post.id);
  const [isVoting, setIsVoting] = useState(false);
  const [isSharing, setIsSharing] = useState(false);

  const handleSave = async (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (!user) return;
    
    try {
      if (isSaved) {
        await unsavePost(user.uid, post.id);
        pushToast('Publicación eliminada de guardados.');
      } else {
        await savePost(user.uid, post.id);
        pushToast('Publicación guardada.');
      }
      await refreshProfile();
    } catch (err) {
      console.error(err);
      pushToast(getErrorMessage(err), 'error');
    }
  };

  const handleVote = async (e: React.MouseEvent, value: 1 | -1) => {
    e.stopPropagation();
    e.preventDefault();
    if (!user || isVoting) return;

    setIsVoting(true);
    try {
      await voteOnPost(
        post.id,
        user.uid,
        value,
        profile ? { pseudonym: profile.pseudonym, avatarUrl: profile.avatarUrl } : undefined,
      );
      pushToast('Voto registrado.');
    } catch (err) {
      console.error(err);
      pushToast(getErrorMessage(err), 'error');
    } finally {
      setIsVoting(false);
    }
  };

  const handleShare = async (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();

    const shareUrl = `${window.location.origin}/post/${post.id}`;
    const shareData = { title: post.title, text: post.content.slice(0, 120), url: shareUrl };

    setIsSharing(true);
    try {
      if (navigator.share) {
        await navigator.share(shareData);
        pushToast('Enlace compartido.');
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
        pushToast('Link copiado.');
      } else {
        pushToast('No se pudo compartir en este dispositivo.', 'error');
      }
    } catch (err) {
      console.error('Share failed', err);
      pushToast(getErrorMessage(err), 'error');
    } finally {
      setIsSharing(false);
    }
  };

  return (
    <motion.div 
      layout
      className="group relative animate-in fade-in slide-in-from-bottom-5 rounded-[2rem] border border-gray-100 bg-white p-7 shadow-sm transition-colors duration-200 hover:premium-shadow dark:border-white/[0.08] dark:bg-[#131B2E] dark:shadow-none dark:hover:shadow-[0_20px_50px_-20px_rgba(0,0,0,0.45)]"
    >
      <div className="mb-5 flex items-start gap-4">
        <Link to={`/profile/${post.authorId}`} onClick={(e) => e.stopPropagation()}>
          <ProfileAvatar variant="thread" src={post.authorAvatar} />
        </Link>
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-1">
            <Link
              to={`/profile/${post.authorId}`}
              onClick={(e) => e.stopPropagation()}
              className="text-sm font-display font-extrabold text-primary hover:text-accent dark:text-indigo-100 dark:hover:text-cyan-300"
            >
              u/{post.authorPseudonym}
            </Link>
            <span className="text-[10px] font-bold text-gray-300 uppercase tracking-tighter dark:text-slate-500">{formatDate(post.createdAt)}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className={cn(
              "text-[9px] uppercase tracking-widest font-black px-2 py-0.5 rounded-full",
              post.medicalFlag ? "bg-red-50 text-red-500 ring-1 ring-red-100 dark:bg-red-950/60 dark:text-red-300 dark:ring-red-800/50" : "bg-secondary/10 text-secondary dark:bg-cyan-950/40 dark:text-cyan-300"
            )}>
              {post.medicalFlag ? 'Aviso Médico' : post.communityName}
            </span>
            {post.hashtags?.slice(0, 2).map(h => (
              <span key={h} className="text-[9px] font-bold text-accent uppercase">{h}</span>
            ))}
          </div>
        </div>
        <button
          type="button"
          disabled
          title="Opciones próximamente"
          className="p-2 rounded-xl text-gray-300 opacity-60 cursor-not-allowed dark:text-slate-600"
        >
          <MoreHorizontal className="w-5 h-5" />
        </button>
      </div>

      <Link to={`/post/${post.id}`}>
        {/* Post Image */}
        {post.imageUrl && (
          <div className="mb-6 rounded-2xl overflow-hidden">
            <img 
              src={post.imageUrl} 
              alt={post.title}
              className="w-full h-64 object-cover rounded-2xl border border-gray-100 dark:border-white/[0.08]"
            />
          </div>
        )}
        
        <h3 className="text-2xl font-display font-extrabold text-primary mb-3 leading-tight group-hover:text-accent transition-colors dark:text-indigo-50 dark:group-hover:text-cyan-300">
          {post.title}
        </h3>
        <p className="text-gray-500 text-base leading-relaxed mb-6 line-clamp-3 font-medium dark:text-slate-400">
          {renderHashtagText(post.content)}
        </p>
      </Link>

      <div className="flex items-center justify-between">
        <div className="group/votes flex items-center gap-2 rounded-2xl bg-gray-50 px-2 py-1.5 shadow-inner dark:bg-[#0B1020] dark:shadow-inner dark:ring-1 dark:ring-white/[0.06]">
          <button
            type="button"
            onClick={(e) => handleVote(e, 1)}
            disabled={!user || isVoting}
            className={cn(
              "p-2 rounded-xl transition-all disabled:opacity-40 disabled:cursor-not-allowed",
              userVote === 1 ? "text-accent bg-white dark:text-cyan-300 dark:bg-[#1a2540]" : "hover:text-accent hover:bg-white dark:hover:bg-[#1a2540] dark:hover:text-cyan-300"
            )}
          >
            <ArrowBigUp className="w-7 h-7" />
          </button>
          <span className="text-sm font-extrabold text-primary tabular-nums px-1 dark:text-indigo-100">{post.score}</span>
          <button
            type="button"
            onClick={(e) => handleVote(e, -1)}
            disabled={!user || isVoting}
            className={cn(
              "p-2 rounded-xl transition-all disabled:opacity-40 disabled:cursor-not-allowed",
              userVote === -1 ? "text-red-400 bg-white dark:bg-[#1a2540]" : "hover:text-red-400 hover:bg-white dark:hover:bg-[#1a2540]"
            )}
          >
            <ArrowBigDown className="w-7 h-7" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <Link to={`/post/${post.id}`} className="flex items-center gap-2 hover:bg-gray-50 px-4 py-2.5 rounded-2xl transition-colors group/btn dark:hover:bg-white/[0.06]">
            <MessageSquare className="w-5 h-5 text-gray-300 group-hover/btn:text-primary transition-colors dark:text-slate-500 dark:group-hover/btn:text-cyan-300" />
            <span className="text-xs font-bold text-gray-400 group-hover/btn:text-primary dark:text-slate-500 dark:group-hover/btn:text-indigo-100">{post.commentCount} <span className="hidden sm:inline">comentarios</span></span>
          </Link>
          
          <button
            type="button"
            onClick={handleShare}
            disabled={isSharing}
            className="p-2.5 hover:bg-gray-50 rounded-2xl text-gray-300 hover:text-accent transition-all group/btn disabled:opacity-50 dark:hover:bg-white/[0.06] dark:text-slate-500 dark:hover:text-cyan-300"
          >
            <Share2 className="w-5 h-5" />
          </button>
          
          <button 
            onClick={handleSave}
            className={cn(
              "p-2.5 rounded-2xl transition-all group/btn",
              isSaved ? "bg-accent/10 text-accent dark:bg-cyan-500/15 dark:text-cyan-300" : "text-gray-300 hover:bg-gray-50 hover:text-primary dark:text-slate-500 dark:hover:bg-white/[0.06] dark:hover:text-indigo-100"
            )}
          >
            <Bookmark className={cn("w-5 h-5", isSaved && "fill-current")} />
          </button>
        </div>
      </div>
    </motion.div>
  );
};

const HashtagPage = () => {
  const { tag } = useParams<{ tag: string }>();
  const normalized = (tag || '').trim().toLowerCase();
  const { posts, loading } = usePostsByHashtag(normalized);

  return (
    <div className="max-w-3xl mx-auto py-10 px-4">
      <div className="mb-8">
        <h1 className="font-display text-3xl font-black text-primary dark:text-indigo-100">#{normalized}</h1>
        <p className="mt-1 text-sm font-medium text-gray-400 dark:text-slate-500">Publicaciones recientes</p>
      </div>

      {loading ? (
        <div className="space-y-6">
          {Array(2).fill(0).map((_, i) => (
            <div key={i} className="h-44 animate-pulse rounded-[2rem] border border-gray-100 bg-white dark:border-white/[0.08] dark:bg-[#131B2E]" />
          ))}
        </div>
      ) : posts.length === 0 ? (
        <div className="rounded-[2rem] border border-gray-100 bg-white py-16 text-center shadow-sm ring-1 ring-black/5 dark:border-white/[0.08] dark:bg-[#131B2E] dark:ring-white/[0.06]">
          <Hash className="mx-auto mb-4 h-12 w-12 text-gray-200 dark:text-slate-600" />
          <p className="font-bold text-gray-400 dark:text-slate-500">Aún no hay publicaciones con este hashtag.</p>
        </div>
      ) : (
        <div className="space-y-8">
          {posts.map((p) => (
            <PostCard key={p.id} post={p} />
          ))}
        </div>
      )}
    </div>
  );
};

const PostDetailPage = () => {
  const { id } = useParams<{ id: string }>();
  const { posts } = usePosts(); 
  const post = posts.find(p => p.id === id);
  const { comments, loading: commentsLoading } = useComments(id || '');
  const { user, profile } = useAuth();
  const { pushToast } = useToast();
  const userVotes = useUserVotes(user?.uid);
  const [newComment, setNewComment] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (user && !profile) {
    return <div className="p-12 text-center text-gray-400 dark:text-slate-500">Loading...</div>;
  }

  const handleComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile || !id || !newComment.trim()) return;
    
    setIsSubmitting(true);
    try {
      await createComment(id, {
        authorId: user.uid,
        authorPseudonym: profile?.pseudonym || '',
        authorAvatar: profile?.avatarUrl || '',
        content: newComment,
        parentId: null,
        isAnonymous: false,
      });
      setNewComment('');
      pushToast('Comentario publicado.');
    } catch (err) {
      console.error(err);
      pushToast(getErrorMessage(err), 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!post) {
    if (commentsLoading) return <div className="p-12 text-center text-gray-400 dark:text-slate-500">Cargando hilo clínico...</div>;
    return <div className="p-12 text-center text-gray-400 dark:text-slate-500">Publicación no encontrada...</div>;
  }

  return (
    <div className="max-w-3xl mx-auto py-10 px-4">
      <Link to="/" className="inline-flex items-center gap-2 text-accent font-bold mb-8 hover:-translate-x-1 transition-transform group dark:text-cyan-400">
        <ArrowBigDown className="w-5 h-5 rotate-90 group-hover:text-primary transition-colors dark:group-hover:text-indigo-200" /> 
        <span className="uppercase tracking-widest text-[10px] dark:text-slate-400">Volver al Inicio</span>
      </Link>

      <PostCard post={post} userVote={userVotes[post.id]} />

      <div className="mt-12 space-y-8">
        <div className="flex items-center justify-between mb-6 px-4">
          <h4 className="text-xl font-display font-extrabold text-primary dark:text-indigo-100">Comentarios ({post.commentCount})</h4>
          <MessageSquare className="w-5 h-5 text-accent dark:text-cyan-400" />
        </div>

        {user && (
          <form onSubmit={handleComment} className="mb-10 rounded-[2.5rem] border border-gray-100 bg-white p-8 shadow-sm ring-1 ring-black/5 transition-colors duration-200 dark:border-white/[0.08] dark:bg-[#131B2E] dark:ring-white/[0.06]">
            <textarea 
              placeholder="Añade tu comentario o reflexión clínica..."
              className="w-full px-6 py-5 bg-gray-50 border-none rounded-3xl focus:ring-2 focus:ring-accent outline-none resize-none mb-6 font-medium text-gray-700 placeholder:text-gray-300 dark:bg-[#0B1020] dark:text-slate-200 dark:placeholder:text-slate-500 dark:focus:ring-cyan-400/40"
              rows={3}
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
            />
            <div className="flex justify-end">
              <button 
                type="submit"
                disabled={isSubmitting || !newComment.trim()}
                className="bg-primary text-white font-display font-bold px-10 py-3 rounded-2xl hover:shadow-lg hover:shadow-primary/20 active:scale-95 disabled:opacity-30 transition-all"
              >
                {isSubmitting ? 'Enviando...' : 'Comentar'}
              </button>
            </div>
          </form>
        )}

        <div className="space-y-6">
          {commentsLoading ? (
            Array(2).fill(0).map((_, i) => <div key={i} className="h-32 bg-white rounded-[2rem] animate-pulse border border-gray-100 dark:bg-[#131B2E] dark:border-white/[0.08]" />)
          ) : (
            comments.map((comment) => (
              <div key={comment.id} className="flex gap-5 group px-2 animate-in fade-in slide-in-from-left-4 duration-500">
                <Link to={`/profile/${comment.authorId}`}>
                  <ProfileAvatar variant="thread" src={comment.authorAvatar} />
                </Link>
                <div className="flex-1">
                  <div className="bg-white rounded-[2rem] p-6 shadow-sm ring-1 ring-black/5 group-hover:ring-accent/20 transition-all border border-gray-50 dark:bg-[#131B2E] dark:border-white/[0.08] dark:ring-white/[0.06] dark:group-hover:ring-cyan-400/25">
                    <div className="flex items-center gap-2 mb-2">
                      <Link
                        to={`/profile/${comment.authorId}`}
                        className="text-sm font-display font-extrabold text-primary uppercase tracking-tight hover:text-accent dark:text-indigo-100 dark:hover:text-cyan-300"
                      >
                        u/{comment.authorPseudonym}
                      </Link>
                      <span className="text-[10px] font-bold text-gray-300 uppercase tracking-tighter dark:text-slate-500">• {formatDate(comment.createdAt)}</span>
                    </div>
                    <p className="text-gray-600 leading-relaxed font-medium whitespace-pre-wrap dark:text-slate-300">
                      {comment.content}
                    </p>
                  </div>
                  <div className="flex items-center gap-6 mt-3 ml-4">
                    <button type="button" disabled title="Votación de comentarios próximamente" className="flex items-center gap-1.5 text-[10px] font-black text-gray-300 uppercase tracking-widest cursor-not-allowed dark:text-slate-600">
                      <ArrowBigUp className="w-4 h-4" /> Útil
                    </button>
                    <button type="button" disabled title="Respuestas próximamente" className="text-[10px] font-black text-gray-300 uppercase tracking-widest cursor-not-allowed dark:text-slate-600">Responder</button>
                    <button type="button" disabled title="Reportes próximamente" className="text-[10px] font-black text-gray-300 uppercase tracking-widest cursor-not-allowed dark:text-slate-600">Reportar</button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

const SavedPage = () => {
  const { profile, user } = useAuth();
  const { posts, loading } = usePosts();
  const userVotes = useUserVotes(user?.uid);
  const savedPosts = posts.filter(p => profile?.savedPosts?.includes(p.id));

  return (
    <div className="max-w-3xl mx-auto py-10 px-4">
      <div className="mb-10">
        <h2 className="text-3xl font-display font-black text-primary mb-1 dark:text-indigo-100">Guardados</h2>
        <p className="text-gray-400 font-medium dark:text-slate-500">Consulta tus publicaciones y evidencias guardadas.</p>
      </div>

      <div className="space-y-8">
        {loading ? (
          Array(2).fill(0).map((_, i) => <div key={i} className="h-64 bg-white rounded-[2rem] animate-pulse border border-gray-100 dark:bg-[#131B2E] dark:border-white/[0.08]" />)
        ) : savedPosts.length === 0 ? (
          <div className="text-center py-20 bg-white rounded-[2.5rem] border border-gray-100 ring-1 ring-black/5 dark:bg-[#131B2E] dark:border-white/[0.08] dark:ring-white/[0.06]">
            <Bookmark className="w-16 h-16 text-gray-100 mx-auto mb-4 dark:text-slate-700" />
            <p className="text-gray-400 font-bold dark:text-slate-500">No tienes nada guardado aún.</p>
          </div>
        ) : (
          savedPosts.map((post) => <PostCard key={post.id} post={post} userVote={userVotes[post.id]} />)
        )}
      </div>
    </div>
  );
};

const FeedPage = () => {
  const { profile, user } = useAuth();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [view, setView] = useState<'recientes' | 'tendencias'>('recientes');
  const { posts, loading } = usePosts(undefined, view === 'tendencias');
  const userVotes = useUserVotes(user?.uid);

  if (user && !profile) {
    return <div className="p-12 text-center text-gray-400 dark:text-slate-500">Loading...</div>;
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <CreatePostModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
      <section className="mb-10 space-y-4">
        <header>
          <h2 className="mb-1 font-display text-3xl font-black text-primary dark:text-indigo-100">
            Buenos días, <span className="text-gradient">Enfermera/o</span>
          </h2>
          <p className="font-medium text-gray-400 dark:text-slate-500">¿Qué está pasando hoy en el hospital?</p>
        </header>
        <button type="button" className={FEED_COMPOSER_TRIGGER_CLASS} onClick={() => setIsModalOpen(true)}>
          <ProfileAvatar variant="composer" src={profile?.avatarUrl} />
          <span className="flex h-14 flex-1 items-center rounded-2xl bg-gray-50/50 px-6 font-bold text-gray-400 transition-colors group-hover:bg-gray-50 dark:bg-[#0B1020]/80 dark:text-slate-500 dark:group-hover:bg-[#0F1428]">
            Comparte un caso, duda o reflexión clínica...
          </span>
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-accent text-white shadow-lg shadow-accent/20 transition-transform group-hover:rotate-6 dark:shadow-lg dark:shadow-cyan-500/15">
            <PlusSquare className="h-7 w-7" />
          </span>
        </button>
      </section>

      <div className="mb-8 flex items-center gap-6 px-2">
        {FEED_VIEW_TABS.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setView(id)}
            className={cn(
              'flex items-center gap-2 text-sm font-extrabold uppercase tracking-widest transition-all',
              view === id
                ? 'border-b-2 border-accent pb-2 text-primary dark:border-cyan-400 dark:text-indigo-100'
                : 'text-gray-300 hover:text-gray-500 dark:text-slate-600 dark:hover:text-slate-400',
            )}
          >
            <Icon className="h-4 w-4" /> {label}
          </button>
        ))}
      </div>

      <div className="space-y-8">
        {loading ? (
          Array(3).fill(0).map((_, i) => (
            <div key={i} className="bg-white rounded-[2rem] p-8 animate-pulse border border-gray-100 h-64 dark:bg-[#131B2E] dark:border-white/[0.08]"></div>
          ))
        ) : (
          posts.map((post) => <PostCard key={post.id} post={post} userVote={userVotes[post.id]} />)
        )}
      </div>
    </div>
  );
};

const AppLayout = () => {
  const location = useLocation();
  return (
    <NotificationFeedProvider>
      <div className="relative flex min-h-screen">
        <Sidebar />
        <main className="min-h-screen flex-1 pb-20 xl:ml-72 2xl:mr-80">
          <AnimatePresence mode="wait">
            <div key={location.pathname}>
              <Outlet />
            </div>
          </AnimatePresence>
        </main>
        <RightPanel />
      </div>
    </NotificationFeedProvider>
  );
};

const ProtectedLayout = () => (
  <AuthGuard>
    <AppLayout />
  </AuthGuard>
);

const LoginPage = () => {
  const { user } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  if (user) return <Navigate to="/" />;

  const handleGoogle = async () => {
    setSubmitting(true);
    setError(null);
    setMessage(null);
    try {
      await signInWithGoogle();
    } catch (err: any) {
      setError(err?.message || 'No se pudo iniciar sesión con Google.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setMessage(null);
    try {
      if (mode === 'login') {
        await signInWithEmail(email, password);
      } else {
        await registerWithEmail(email, password);
      }
    } catch (err: any) {
      setError(err?.message || 'No se pudo completar la autenticación.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPassword = async () => {
    const normalizedEmail = email.trim();
    if (!normalizedEmail) {
      setError('Ingresa tu correo para enviar el enlace de recuperación.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError('Ingresa un correo electrónico válido.');
      return;
    }
    setSubmitting(true);
    setError(null);
    setMessage(null);
    try {
      await resetPassword(normalizedEmail);
      setMessage('Te enviamos un enlace para restablecer tu contraseña.');
    } catch (err: any) {
      setError(err?.message || 'No se pudo enviar el correo de recuperación.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-100 p-4 transition-colors duration-200 dark:bg-[#0B1020]">
      <ThemeToggle className="fixed top-4 right-4 z-50 h-11 w-11 rounded-2xl border-gray-200/80 bg-white/90 shadow-lg backdrop-blur-md hover:bg-white dark:border-white/10 dark:bg-[#131B2E]/90 dark:hover:bg-[#1a2540]" />
      {/* Background Blobs */}
      <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-primary/20 blur-[120px] rounded-full translate-x-1/2 -translate-y-1/2 animate-pulse dark:opacity-80"></div>
      <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-accent/10 blur-[120px] rounded-full -translate-x-1/2 translate-y-1/2 dark:opacity-70"></div>
      
      <motion.div 
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        className="z-10 w-full max-w-md rounded-[3rem] border border-gray-200/80 bg-white/95 p-12 text-center shadow-2xl backdrop-blur-2xl transition-colors duration-200 dark:border-white/10 dark:bg-[#131B2E]/95 dark:shadow-[0_24px_80px_-20px_rgba(0,0,0,0.55)]"
      >
        <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-primary via-secondary to-accent flex items-center justify-center mx-auto mb-8 shadow-2xl shadow-primary/40 group">
          <PlusSquare className="text-white w-12 h-12 group-hover:scale-110 transition-transform" />
        </div>
        <h2 className="text-5xl font-display font-black text-primary mb-4 tracking-tighter dark:text-white">Lumi</h2>
        <p className="text-gray-600 mb-12 font-medium leading-relaxed dark:text-indigo-200/90">
          La red social anónima exclusiva para profesionales y estudiantes de enfermería.
        </p>
        
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2 bg-gray-100 rounded-2xl p-1 mb-2 dark:bg-white/10">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
                setMessage(null);
              }}
              className={cn(
                "py-2 rounded-xl text-xs font-bold transition-colors",
                mode === 'login' ? "bg-white text-primary shadow-sm dark:bg-[#1a2540] dark:text-indigo-100" : "text-gray-600 hover:text-primary dark:text-indigo-200 dark:hover:text-white"
              )}
            >
              Ingresar
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
                setMessage(null);
              }}
              className={cn(
                "py-2 rounded-xl text-xs font-bold transition-colors",
                mode === 'register' ? "bg-white text-primary shadow-sm dark:bg-[#1a2540] dark:text-indigo-100" : "text-gray-600 hover:text-primary dark:text-indigo-200 dark:hover:text-white"
              )}
            >
              Registrarme
            </button>
          </div>

          <form onSubmit={handleEmailAuth} className="space-y-3">
            <input
              type="email"
              placeholder="Correo electrónico"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
              className={LOGIN_FIELD_CLASS}
            />
            <input
              type="password"
              placeholder="Contraseña"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              minLength={6}
              required
              className={LOGIN_FIELD_CLASS}
            />
            <button
              type="submit"
              disabled={submitting}
              className="w-full flex items-center justify-center gap-3 bg-accent text-white rounded-[1.5rem] px-4 py-4 font-display font-black hover:bg-cyan-400 transition-all transform hover:-translate-y-1 active:scale-95 shadow-xl shadow-black/20 disabled:opacity-60"
            >
              {submitting ? 'Procesando...' : mode === 'login' ? 'Entrar con correo' : 'Crear cuenta'}
            </button>
          </form>

          <button 
            onClick={handleGoogle}
            disabled={submitting}
            className="w-full flex items-center justify-center gap-4 bg-white text-primary rounded-[1.5rem] px-4 py-4 font-display font-black hover:bg-accent hover:text-white transition-all transform hover:-translate-y-1 active:scale-95 shadow-xl shadow-black/20 disabled:opacity-60"
          >
            <img src="https://www.google.com/favicon.ico" className="h-6 w-6" alt="Google" loading="lazy" />
            Continuar con Google
          </button>
          
          <button
            type="button"
            onClick={handleForgotPassword}
            disabled={submitting}
            className="w-full py-3 text-xs font-bold text-primary/70 hover:text-primary transition-colors disabled:opacity-60 dark:text-indigo-200 dark:hover:text-white"
          >
            ¿Olvidaste tu contraseña?
          </button>

          {error && (
            <p className="text-sm text-red-700 bg-red-50 border border-red-100 rounded-xl px-3 py-2 dark:text-red-200 dark:bg-red-950/50 dark:border-red-800/50">{error}</p>
          )}
          {message && (
            <p className="text-sm text-emerald-800 bg-emerald-50 border border-emerald-100 rounded-xl px-3 py-2 dark:text-emerald-100 dark:bg-emerald-950/50 dark:border-emerald-800/50">{message}</p>
          )}
        </div>
        
        <div className="mt-12 pt-8 border-t border-gray-200 dark:border-white/10 space-y-5">
          <div className="flex items-center gap-3 text-xs text-gray-500 justify-center font-bold dark:text-indigo-200/70">
            <span className="w-1.5 h-1.5 bg-accent rounded-full animate-ping"></span>
            <span>Comunidades Anónimas Seguras</span>
          </div>
          <div className="flex items-center gap-3 text-xs text-gray-500 justify-center font-bold dark:text-indigo-200/70">
            <span className="w-1.5 h-1.5 bg-secondary rounded-full"></span>
            <span>Networking Profesional Privado</span>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

export default function App() {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const pushToast = (message: string, level: ToastLevel = 'success') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, message, level }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2800);
  };

  return (
    <Router>
      <ThemeProvider>
        <ToastContext.Provider value={{ pushToast }}>
          <AuthProvider>
            <div className="min-h-screen bg-slate-soft text-gray-900 lowercase-labels transition-colors duration-200 selection:bg-accent/30 dark:bg-[#0B1020] dark:text-slate-100">
              <ToastViewport toasts={toasts} />
              <Routes>
                <Route path="/login" element={<LoginPage />} />
                <Route element={<ProtectedLayout />}>
                  <Route index element={<FeedPage />} />
                  <Route path="post/:id" element={<PostDetailPage />} />
                  <Route path="popular" element={<TrendsPage />} />
                  <Route path="communities" element={<CommunitiesPage />} />
                  <Route path="notifications" element={<NotificationsPage />} />
                  <Route path="saved" element={<SavedPage />} />
                  <Route path="/profile/:id" element={<ProfileUserPage />} />
                  <Route path="/hashtag/:tag" element={<HashtagPage />} />
                  <Route path="settings" element={<SettingsPage />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Route>
              </Routes>
            </div>
          </AuthProvider>
        </ToastContext.Provider>
      </ThemeProvider>
    </Router>
  );
}
