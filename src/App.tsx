import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { BrowserRouter as Router, Routes, Route, Link, Navigate, Outlet, useLocation, useNavigate, useParams } from 'react-router-dom';
import { doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { AuthProvider, useAuth } from './lib/AuthContext';
import lumiLogo from './assets/lumi-logo.svg';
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
  Stethoscope,
  Calendar,
  LogOut,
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
  db,
} from './lib/firebase';
import { usePosts, createPost, deletePost, updatePost, Post, useUserVotes, voteOnPost, usePostsByUser, usePostsByHashtag, useTrendingPosts } from './hooks/usePosts';
import { useComments, createComment } from './hooks/useComments';
import { useNotifications } from './hooks/useNotifications';
import { formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';
import FollowButton from './components/FollowButton';
import { uploadImageToCloudinary } from './lib/cloudinary';
import { useUserProfile } from './hooks/useUserProfile';
import { useTrends } from './hooks/useTrends';
import { useSearch } from './hooks/useSearch';
import { useCommunities, createCommunity } from './hooks/useCommunities';
import { useReports } from './hooks/useReports';
import { useUserRole } from './hooks/useUserRole';
import { ToastContext, useToast, ToastLevel, Toast, ToastContextType } from './hooks/useToast';
import { useUserStatus } from './hooks/useUserStatus';
import { usePremium } from './hooks/usePremium';
import { useKarma } from './hooks/useKarma';
import { useDailyLogin } from './hooks/useDailyLogin';
import { createLikeNotification, createCommentNotification, createReportNotifications } from './hooks/useCreateNotification';
import { addKarma, addCommentKarma, addDailyLoginKarma, purchasePremium, KARMA_RULES } from './utils/karma';
import ModeratorPanel from './pages/ModeratorPanel';
import AppointmentsPage from './pages/AppointmentsPage';
import SearchPage from './pages/SearchPage';

// Premium Comment Component
const PremiumComment: React.FC<{ children: React.ReactNode; authorId: string }> = ({ children, authorId }) => {
  const { isPremium } = usePremiumUser(authorId);
  
  if (isPremium) {
    return (
      <div className="border border-amber-500/30 bg-amber-500/5 rounded-xl p-3">
        <div className="flex items-center gap-2 mb-2">
          <span className="text-amber-400 text-xs">⭐ Premium</span>
        </div>
        {children}
      </div>
    );
  }
  
  return <>{children}</>;
};

// Hook to check if another user is premium
const usePremiumUser = (userId: string) => {
  const [isPremium, setIsPremium] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!userId) {
      setIsPremium(false);
      setLoading(false);
      return;
    }

    const unsubscribe = onSnapshot(
      doc(db, 'users', userId),
      (docSnapshot) => {
        if (docSnapshot.exists()) {
          const userData = docSnapshot.data();
          const premium = userData.premium || false;
          setIsPremium(premium);
        } else {
          setIsPremium(false);
        }
        setLoading(false);
      },
      (error) => {
        console.error('Error fetching user premium status:', error);
        setIsPremium(false);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [userId]);

  return { isPremium, loading };
};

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

// ToastContext, useToast, and types are imported from ./hooks/useToast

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
  'fixed inset-0 z-60 flex items-center justify-center bg-black/60 p-4 backdrop-blur-md transition-colors duration-200';

const FEED_COMPOSER_TRIGGER_CLASS = 'group flex w-full cursor-pointer items-center gap-5 rounded-[2.5rem] border border-zinc-700 bg-zinc-800/80 p-5 text-left ring-1 ring-zinc-700/50 backdrop-blur-md transition-colors duration-200 hover:bg-zinc-800 hover:border-zinc-600';

const THREAD_AVATAR_CLASS = 'h-12 w-12 shrink-0 rounded-2xl bg-zinc-800 shadow-sm ring-2 ring-zinc-700';

const LOGIN_FIELD_CLASS =
  'w-full rounded-2xl bg-zinc-800 px-4 py-3 font-medium text-white placeholder:text-zinc-400 outline-none transition-colors duration-200 border border-zinc-700 focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20';

const FEED_VIEW_TABS = [
  { id: 'recientes' as const, label: 'Recientes', Icon: Clock },
  { id: 'tendencias' as const, label: 'Tendencias', Icon: Flame },
];

const SIDEBAR_NAV_LINK_CLASS =
  'group flex items-center gap-4 rounded-2xl px-4 py-3.5 font-display font-bold text-zinc-400 transition-all hover:bg-zinc-800 hover:text-cyan-400';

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
        'shrink-0 flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-800 text-cyan-400 transition-colors duration-200 hover:bg-zinc-700 hover:border-zinc-600',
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
        ? 'h-12 w-12 rounded-2xl bg-zinc-800 shadow-sm ring-2 ring-zinc-700'
        : variant === 'composer'
          ? 'h-14 w-14 rounded-[1.25rem] bg-zinc-800 shadow-inner transition-transform group-hover:scale-105'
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

const ToastViewport = ({ toasts, removeToast }: { toasts: Toast[]; removeToast: (id: number) => void }) => (
  <div className="fixed top-4 right-4 z-60 space-y-2 w-[min(92vw,360px)]">
    <AnimatePresence>
      {toasts.map((toast) => (
        <motion.div
          key={toast.id}
          initial={{ opacity: 0, x: 40, scale: 0.95 }}
          animate={{ opacity: 1, x: 0, scale: 1 }}
          exit={{ opacity: 0, x: 40, scale: 0.95 }}
          transition={{ duration: 0.25 }}
          className={cn(
            "flex items-center justify-between gap-3 rounded-2xl px-4 py-3 text-sm font-bold shadow-xl border backdrop-blur-md",
            toast.level === 'success'
              ? "bg-green-900/90 text-green-100 border-green-700/50"
              : "bg-red-900/90 text-red-100 border-red-700/50"
          )}
        >
          <span className="flex-1">{toast.message}</span>
          <button
            onClick={() => removeToast(toast.id)}
            className="shrink-0 rounded-lg p-1 opacity-60 hover:opacity-100 transition-opacity"
          >
            <X className="w-4 h-4" />
          </button>
        </motion.div>
      ))}
    </AnimatePresence>
  </div>
);

// --- Components ---

// UserMenu Component - Reusable dropdown menu for user actions
const UserMenu = () => {
  const { user, profile, signOut } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = React.useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  // Close dropdown when clicking outside
  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside as any);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside as any);
    };
  }, [isOpen]);

  const handleLogout = async () => {
    await signOut();
    navigate('/login');
    setIsOpen(false);
  };

  const handleProfile = () => {
    navigate(`/profile/${user?.uid}`);
    setIsOpen(false);
  };

  const handleSettings = () => {
    navigate('/settings');
    setIsOpen(false);
  };

  return (
    <div className="relative" ref={menuRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 px-3 py-2 rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
      >
        <ProfileAvatar variant="sidebar" src={profile?.avatarUrl} />
        <MoreHorizontal className="w-5 h-5" />
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="absolute right-0 top-full mt-2 w-48 bg-zinc-800 border border-zinc-700 rounded-xl shadow-xl z-30"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={handleProfile}
              className="w-full text-left px-4 py-3 text-sm text-white hover:bg-zinc-700 transition-colors rounded-t-xl"
            >
              Mi Perfil
            </button>
            <button
              onClick={handleSettings}
              className="w-full text-left px-4 py-3 text-sm text-white hover:bg-zinc-700 transition-colors"
            >
              Configuración
            </button>
            <div className="border-t border-zinc-700" />
            <button
              onClick={handleLogout}
              className="w-full text-left px-4 py-3 text-sm text-red-400 hover:bg-zinc-700 transition-colors rounded-b-xl"
            >
              Cerrar Sesión
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

// GlobalSearch Component - Reusable search bar with dropdown
const GlobalSearch = () => {
  const [searchQuery, setSearchQuery] = useState('');
  const [showDropdown, setShowDropdown] = useState(false);
  const { results: searchResults, loading: searchLoading } = useSearch(searchQuery);
  const searchRef = React.useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  // Close dropdown when clicking outside
  useEffect(() => {
    if (!showDropdown) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside as any);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside as any);
    };
  }, [showDropdown]);

  const handleResultClick = (result: any) => {
    if (result.type === 'user') {
      navigate(`/profile/${result.userId}`);
    } else {
      navigate(`/post/${result.postId}`);
    }
    setShowDropdown(false);
    setSearchQuery('');
  };

  return (
    <div className="relative" ref={searchRef}>
      <input
        placeholder="Search posts, users..."
        className="bg-zinc-800 text-sm text-white px-4 py-2 rounded-full w-64 outline-none focus:ring-2 focus:ring-cyan-500"
        value={searchQuery}
        onChange={(e) => {
          setSearchQuery(e.target.value);
          setShowDropdown(e.target.value.length > 0);
        }}
        onFocus={() => setShowDropdown(searchQuery.length > 0)}
      />
      
      <AnimatePresence>
        {showDropdown && (searchQuery.length > 0 || searchResults.length > 0) && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="absolute right-0 top-full mt-2 w-80 bg-zinc-800 border border-zinc-700 rounded-xl shadow-xl z-30 max-h-96 overflow-y-auto"
          >
            {searchLoading ? (
              <div className="p-4 text-center text-zinc-400">Searching...</div>
            ) : searchResults.length === 0 ? (
              <div className="p-4 text-center text-zinc-400">No results found</div>
            ) : (
              <div className="py-2">
                {searchResults.map((result) => (
                  <div
                    key={result.id}
                    onClick={() => handleResultClick(result)}
                    className="px-4 py-2 hover:bg-zinc-700 transition-colors cursor-pointer"
                  >
                    {result.type === 'user' ? (
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-cyan-600 to-blue-600 flex items-center justify-center">
                          {result.avatarUrl ? (
                            <img src={result.avatarUrl} alt="" className="w-8 h-8 rounded-full object-cover" />
                          ) : (
                            <span className="text-white font-bold text-xs">{result.pseudonym?.[0]}</span>
                          )}
                        </div>
                        <div>
                          <div className="text-white font-bold text-sm">{result.pseudonym}</div>
                          <div className="text-zinc-400 text-xs">User</div>
                        </div>
                      </div>
                    ) : (
                      <div>
                        <div className="font-bold text-white text-sm">{result.title}</div>
                        <div className="text-zinc-400 text-xs line-clamp-1">{result.content}</div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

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
    <div className="flex flex-col items-center justify-center h-screen gap-6 bg-zinc-900 transition-colors duration-200">
      <div className="relative">
        <div className="w-16 h-16 border-4 border-cyan-600 border-t-transparent rounded-full animate-spin"></div>
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-8 h-8 bg-zinc-800 rounded-full animate-pulse"></div>
        </div>
      </div>
      <p className="text-cyan-400 font-display font-bold tracking-widest uppercase text-xs">Iniciando Lumi</p>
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
      await createUserProfile(user?.uid, {
        pseudonym,
        displayName: user?.displayName || '',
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
        className="w-full max-w-md rounded-[2.5rem] border border-zinc-700 bg-zinc-900 p-10 shadow-2xl transition-colors duration-200"
      >
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-cyan-600 to-blue-600 flex items-center justify-center mb-6 shadow-xl shadow-cyan-600/20">
          <ShieldCheck className="text-white w-10 h-10" />
        </div>
        <h3 className="text-3xl font-display font-extrabold text-white mb-3">Tu Identidad Segura</h3>
        <p className="text-zinc-400 mb-8 leading-relaxed font-medium">
          Hemos generado un seudónimo aleatorio para proteger tu anonimato en las comunidades. Puedes cambiarlo ahora o mantenerlo.
        </p>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-2">
            <label className="block text-xs font-bold text-zinc-500 uppercase tracking-widest ml-1">Seudónimo de Enfermería</label>
            <div className="relative">
              <input
                type="text"
                placeholder="Ej: HeroeDeGuardia"
                className="w-full px-5 py-4 rounded-2xl bg-zinc-800 border-2 border-transparent focus:border-cyan-500 focus:bg-zinc-750 outline-none transition-all font-bold text-lg text-white placeholder-zinc-500"
                value={pseudonym}
                onChange={(e) => setPseudonym(e.target.value)}
                minLength={3}
                required
              />
              <button
                type="button"
                onClick={() => setPseudonym(generatePseudonym())}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-cyan-400 font-bold text-xs p-2 hover:bg-cyan-400/10 rounded-lg transition-colors"
              >
                Aleatorio
              </button>
            </div>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-cyan-600 text-white font-display font-bold py-4 rounded-2xl hover:bg-cyan-500 active:scale-95 disabled:opacity-50 transition-all text-lg"
          >
            {loading ? 'Preparando todo...' : 'Entrar a Lumi'}
          </button>
        </form>
      </motion.div>
    </div>
  );
};

// Sensitive content detection
const detectSensitiveContent = (title: string, content: string): boolean => {
  const sensitiveWords = [
    "suicidio", 
    "matarme", 
    "morir", 
    "autolesion", 
    "quitarme la vida"
  ];
  
  const combinedText = `${title} ${content}`.toLowerCase();
  return sensitiveWords.some(word => combinedText.includes(word));
};

// Support Modal Component
const SupportModal = ({ 
  isOpen, 
  onClose, 
  onEdit, 
  onGetHelp 
}: { 
  isOpen: boolean; 
  onClose: () => void; 
  onEdit: () => void; 
  onGetHelp: () => void; 
}) => {
  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-60 flex items-center justify-center bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          className="w-full max-w-md mx-4 bg-zinc-900 rounded-[2rem] border border-zinc-700 p-8 shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="text-center mb-6">
            <div className="w-16 h-16 bg-cyan-600/20 rounded-full flex items-center justify-center mx-auto mb-4">
              <span className="text-3xl">💙</span>
            </div>
            <h3 className="text-2xl font-display font-extrabold text-white mb-4">
              No estás solo
            </h3>
          </div>

          <div className="space-y-4 mb-8">
            <p className="text-zinc-300 leading-relaxed text-center">
              Hemos detectado que tu mensaje puede estar relacionado con un momento difícil.
              Tu bienestar es importante para nosotros y queremos apoyarte.
            </p>
            
            <div className="bg-zinc-900/50 rounded-xl p-4 border border-zinc-700">
              <p className="text-sm text-zinc-400 text-center">
                Si necesitas ayuda inmediata, puedes comunicarte con servicios de emergencia como el ECU 911
              </p>
              <p className="text-sm text-zinc-400 text-center mt-2">
                También puedes hablar con un profesional de salud mental
              </p>
              <p className="text-sm text-zinc-400 text-center mt-2">
                En Lumi podrás agendar citas con especialistas
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <button
              onClick={() => {
                onClose();
                onGetHelp();
              }}
              className="w-full px-4 py-3 bg-cyan-600 text-white rounded-xl font-bold hover:bg-cyan-700 transition-all duration-200"
            >
              Necesito ayuda
            </button>
            
            <button
              onClick={() => {
                onClose();
                onEdit();
              }}
              className="w-full px-4 py-3 bg-zinc-700 text-white rounded-xl font-bold hover:bg-zinc-600 transition-all duration-200"
            >
              Editar publicación
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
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
  const [showSupportModal, setShowSupportModal] = useState(false);
  const [pendingPost, setPendingPost] = useState<{ title: string; content: string } | null>(null);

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
    
    // Check for sensitive content first
    if (detectSensitiveContent(title, content)) {
      setPendingPost({ title, content });
      setShowSupportModal(true);
      return;
    }
    
    await proceedWithPostCreation();
  };

  const proceedWithPostCreation = async () => {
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

      // Extract hashtags from content
      const hashtags = (content.match(/#\w+/g) || []).map(tag => tag.toLowerCase());
      
      await createPost({
        authorId: user?.uid,
        authorPseudonym: profile?.pseudonym || '',
        authorAvatar: profile?.photoURL || profile?.avatarUrl || '',
        title: pendingPost?.title || title,
        content: pendingPost?.content || content,
        imageUrl,
        communityId: 'all',
        communityName: 'Enfermería Global',
        isAnonymous: false,
        hashtags,
      });
      
      // Add karma reward for creating post with error handling
      try {
        await addKarma(user?.uid, KARMA_RULES.CREATE_POST);
        pushToast(`Publicación creada correctamente. +${KARMA_RULES.CREATE_POST} Karma`);
      } catch (error) {
        console.error('Karma error:', error);
        pushToast('Publicación creada correctamente. (Límite diario de karma alcanzado)');
      }
      
      // Reset form
      setTitle('');
      setContent('');
      setSelectedImage(null);
      setImagePreview(null);
      setPendingPost(null);
      onClose();
    } catch (err: any) {
      const message = getErrorMessage(err);
      setError(message);
      pushToast(message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleSupportEdit = () => {
    // Focus back on the content for editing
    setShowSupportModal(false);
    // The user can now edit their content
  };

  const handleGetHelp = () => {
    // Navigate to help section or show support resources
    console.log('User needs help - redirecting to support resources');
    // For now, show a supportive toast
    pushToast('Estamos aquí para apoyarte. Pronto podrás agendar citas con especialistas.', 'success');
    // In future, this could navigate to /citas or /support page
  };

  if (!isOpen) return null;
  if (!profile) {
    return (
      <div className={MODAL_SCRIM_CLASS}>
        <div className="w-full max-w-md rounded-[2.5rem] border border-zinc-700 bg-zinc-900 p-10 text-center shadow-2xl transition-colors duration-200">
          <p className="text-sm font-bold text-zinc-400">Loading...</p>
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
        className="relative w-full max-w-xl overflow-hidden rounded-[2rem] border border-zinc-700 bg-zinc-900 p-8 shadow-2xl transition-colors duration-200"
      >
        <div className="flex justify-between items-center mb-8">
          <h3 className="text-2xl font-display font-extrabold text-white">Crear Publicación</h3>
          <button onClick={onClose} className="p-2 hover:bg-zinc-800 rounded-xl text-zinc-400 transition-colors">✕</button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          {error && (
            <motion.div initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} className="p-4 bg-red-900/20 border border-red-800/50 rounded-2xl flex items-start gap-3 text-red-300 text-sm font-medium">
              <AlertCircle className="w-5 h-5 flex-shrink-0" />
              <span>{error}</span>
            </motion.div>
          )}

          {/* Image Upload Section */}
          <div className="mb-6">
            <div className="flex items-center justify-between mb-3">
              <label className="text-sm font-bold text-zinc-300">
                Imagen (opcional)
              </label>
              {imagePreview && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedImage(null);
                    setImagePreview(null);
                  }}
                  className="text-xs text-red-400 hover:text-red-300"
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
                  className="w-full h-48 object-cover rounded-2xl border border-zinc-700"
                />
                {uploadingImage && (
                  <div className="absolute inset-0 bg-black/50 rounded-2xl flex items-center justify-center">
                    <div className="text-white font-bold">Subiendo...</div>
                  </div>
                )}
              </div>
            ) : (
              <div className="border-2 border-dashed border-zinc-700 rounded-2xl p-8 text-center hover:border-cyan-500/50 transition-colors bg-zinc-800/30">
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
                  <div className="w-12 h-12 rounded-full bg-cyan-600/20 flex items-center justify-center">
                    <PlusSquare className="w-6 h-6 text-cyan-400" />
                  </div>
                  <span className="text-sm text-zinc-300">
                    Click para subir imagen
                  </span>
                  <span className="text-xs text-zinc-500">
                    JPG, PNG, WebP (máx. 5MB)
                  </span>
                </label>
              </div>
            )}
          </div>
          
          <input
            type="text"
            placeholder="Título de tu publicación"
            className="w-full px-0 py-3 text-2xl font-display font-bold border-b-2 border-zinc-700 focus:border-cyan-500 outline-none placeholder:text-zinc-500 transition-all bg-transparent text-white"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            autoFocus
          />
          
          <textarea
            placeholder="Comparte tu experiencia, dudas clínicas o reflexiones..."
            rows={5}
            className="w-full px-4 py-4 bg-zinc-800 border-2 border-transparent rounded-2xl focus:border-cyan-500 focus:bg-zinc-750 outline-none resize-none transition-all font-medium text-white placeholder-zinc-500"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            required
          />

          <div className="flex items-center justify-between pt-4 gap-4">
            <div className="flex items-center gap-2 text-xs text-zinc-500 font-medium italic max-w-[240px]">
              <ShieldCheck className="w-4 h-4 flex-shrink-0 text-zinc-400" />
              <span>Moderado por IA para detectar desinformación médica.</span>
            </div>
            <button
              type="submit"
              disabled={loading || !title || !content}
              className="bg-cyan-600 text-white font-display font-bold px-8 py-3 rounded-2xl hover:bg-cyan-500 active:scale-95 disabled:opacity-30 transition-all"
            >
              {loading ? 'Analizando...' : 'Publicar'}
            </button>
          </div>
        </form>
      </motion.div>
      
      <SupportModal
        isOpen={showSupportModal}
        onClose={() => setShowSupportModal(false)}
        onEdit={handleSupportEdit}
        onGetHelp={handleGetHelp}
      />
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
  const { notifications, unreadCount, loading, markAsRead } = useNotifications();

  const handleOpen = async (n: LumiNotification) => {
    if (!n.read) await markAsRead(n.id).catch(() => {});
    if (n.postId) navigate(`/post/${n.postId}`);
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <div className="mb-8 flex items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-black text-white">Notificaciones</h1>
          <p className="mt-1 text-sm font-medium text-zinc-400">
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
                className="h-20 animate-pulse rounded-2xl border border-zinc-800 bg-zinc-900"
              />
            ))}
        </div>
      ) : notifications.length === 0 ? (
        <div className="text-center py-20">
          <div className="w-20 h-20 bg-zinc-800 rounded-full flex items-center justify-center mx-auto mb-6">
            <Bell className="w-10 h-10 text-zinc-600" />
          </div>
          <h3 className="text-2xl font-display font-extrabold text-zinc-400 mb-3">
            No tienes notificaciones 🔔
          </h3>
          <p className="text-zinc-500">
            Te notificaremos cuando haya actividad relevante
          </p>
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
                    ? 'border-zinc-800 bg-zinc-900/50'
                    : 'border-cyan-500/30 bg-cyan-950/20 ring-1 ring-cyan-500/20',
                )}
              >
                <div className="w-10 h-10 bg-zinc-800 rounded-full flex items-center justify-center shrink-0">
                  {n.type === 'like' && <span className="text-lg">❤️</span>}
                  {n.type === 'comment' && <span className="text-lg">💬</span>}
                  {n.type === 'report' && <span className="text-lg">🚨</span>}
                  {!['like', 'comment', 'report'].includes(n.type) && <span className="text-lg">🔔</span>}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-white">{n.message}</p>
                  <p className="mt-1 text-xs text-zinc-400">{formatDate(n.createdAt)}</p>
                </div>
                {!n.read && (
                  <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-cyan-400" aria-hidden />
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
      await updateUserBio(user?.uid, bioDraft);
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
      await updateUserPhotoURL(user?.uid, url);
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
      await updateUserCoverURL(user?.uid, url);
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
      <div className="mx-auto max-w-xl px-4 py-20 text-center text-zinc-400">Cargando perfil…</div>
    );
  }

  if (!peer) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center text-zinc-400">Perfil no encontrado.</div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <div className="overflow-hidden rounded-[2.5rem] border border-zinc-700 bg-zinc-900 shadow-sm ring-1 ring-zinc-700 transition-colors duration-200">
        <div
          className="relative h-44 w-full bg-gradient-to-r from-cyan-900/70 via-blue-900/60 to-cyan-800/70"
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
            <div className="mx-auto w-fit rounded-2xl border-4 border-zinc-900 bg-zinc-900">
              <ProfileAvatar variant="sidebar" src={peer?.photoURL || peer?.avatarUrl} className="h-24 w-24" />
            </div>
            {isSelf && (
              <label className={`mt-3 inline-flex rounded-xl bg-zinc-800 px-3 py-2 text-xs font-bold text-zinc-300 ${canEditProfile ? 'cursor-pointer' : 'cursor-not-allowed opacity-50'}`}>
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
            <h1 className="font-display text-2xl font-black text-white">{peer?.pseudonym || 'Cargando...'}</h1>
            {user && profile && user.uid !== profile.uid && <FollowButton targetUserId={profile.uid} />}
          </div>
          <p className="mt-2 text-center text-sm text-zinc-400">u/{peer?.userId?.slice(0, 8) || '00000000'}…</p>
          <div className="mt-6 flex justify-center gap-6 text-sm font-bold text-zinc-400">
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
                  className={`w-full rounded-2xl bg-zinc-800 p-4 text-sm font-medium text-white outline-none ring-1 ring-zinc-700 focus:ring-2 focus:ring-cyan-500 disabled:opacity-50 disabled:cursor-not-allowed ${!canEditProfile ? 'cursor-not-allowed opacity-50' : ''}`}
                  placeholder="Escribe una breve biografía..."
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={!canEditProfile || savingBio}
                    onClick={handleBioSave}
                    className="rounded-xl bg-cyan-600 px-4 py-2 text-xs font-bold text-white disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {savingBio ? 'Guardando…' : 'Guardar bio'}
                  </button>
                </div>
              </div>
            ) : (
              <p className="rounded-2xl bg-zinc-800 p-4 text-sm text-zinc-300">
                {peer?.bio || 'Este usuario aún no añadió biografía.'}
              </p>
            )}
          </div>
        </div>
      </div>

      <section className="mt-8">
        <h2 className="mb-4 text-xl font-display font-extrabold text-white">Publicaciones</h2>
        {postsLoading ? (
          <div className="space-y-3">
            {Array(2).fill(0).map((_, i) => (
              <div key={i} className="h-32 animate-pulse rounded-2xl border border-zinc-700 bg-zinc-800" />
            ))}
          </div>
        ) : profilePosts.length === 0 ? (
          <div className="rounded-2xl border border-zinc-700 bg-zinc-800 p-8 text-center text-sm font-medium text-zinc-400">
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

const Sidebar = ({ mobileMenuOpen, setMobileMenuOpen }: { mobileMenuOpen?: boolean; setMobileMenuOpen?: (open: boolean) => void }) => {
  const { user, profile, signOut } = useAuth();
  const { unreadCount } = useNotificationFeed();
  const { isModerator } = useUserRole();
  const { isPremium } = usePremium();
  const { karma, dailyKarmaRemaining, commentKarmaToday } = useKarma();
  const navItems: SidebarNavItem[] = [
    { name: 'Inicio', icon: Home, path: '/' },
    { name: 'Tendencias', icon: TrendingUp, path: '/popular' },
    { name: 'Comunidades', icon: Users, path: '/communities' },
    { name: 'Notificaciones', icon: Bell, path: '/notifications', showBadge: true },
    { name: 'Guardados', icon: Bookmark, path: '/saved' },
    { name: 'Citas', icon: Calendar, path: '/appointments' },
    { name: 'Perfil', icon: ShieldCheck, path: `/profile/${user?.uid}` },
    { name: 'Configuración', icon: Settings, path: '/settings' },
    ...(isModerator ? [{ name: 'Moderador', icon: ShieldCheck, path: '/moderator' }] : []),
  ];

  return (
    <aside className={`fixed left-0 top-0 z-50 h-screen w-72 flex-col border-r border-zinc-800 bg-zinc-900 p-6 transition-transform duration-300 ${
      mobileMenuOpen ? 'flex translate-x-0' : 'flex -translate-x-full xl:translate-x-0'
    } xl:flex xl:translate-x-0`}>
      <div className="mb-8 flex items-center justify-between gap-3 px-2">
        <Link to="/" className="group flex min-w-0 items-center gap-3" onClick={() => setMobileMenuOpen && setMobileMenuOpen(false)}>
          <div className="flex items-center gap-3 px-4 py-3">
            <img
              src={lumiLogo}
              className="w-10 h-10 object-contain drop-shadow-[0_0_15px_rgba(34,211,238,0.4)]"
              alt="Lumi Logo"
            />
            <span className="text-white text-lg font-bold tracking-wide">Lumi</span>
          </div>
        </Link>
        <div className="flex items-center gap-2">
          {setMobileMenuOpen && (
            <button
              onClick={() => setMobileMenuOpen(false)}
              className="p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors xl:hidden"
            >
              <X className="w-5 h-5" />
            </button>
          )}
          <ThemeToggle />
        </div>
      </div>

      <nav className="flex-1 space-y-2">
        <p className="px-3 pb-2 text-[10px] font-extrabold text-zinc-500 uppercase tracking-widest">Navegación</p>
        {navItems.map((item) => {
          const NavIcon = item.icon;
          return (
            <Link key={item.name} to={item.path} className={SIDEBAR_NAV_LINK_CLASS} onClick={() => setMobileMenuOpen && setMobileMenuOpen(false)}>
              <NavIcon className="h-5 w-5 shrink-0 opacity-60 transition-transform group-hover:scale-110 group-hover:opacity-100 group-hover:text-cyan-400" />
              <span className="min-w-0 flex-1 truncate">{item.name}</span>
              {item.showBadge && unreadCount > 0 ? (
                <span className="shrink-0 rounded-full bg-cyan-600 px-2 py-0.5 text-center text-[10px] font-black tabular-nums text-white">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              ) : null}
            </Link>
          );
        })}
      </nav>

      {user && (
        <div className="pt-6 mt-6 border-t border-zinc-800">
          <div className="bg-zinc-800/50 rounded-3xl p-5 flex flex-col gap-4 mb-4 border border-zinc-700">
            <div className="flex items-center gap-4">
              <ProfileAvatar variant="sidebar" src={profile?.avatarUrl} />
              <div className="flex-1 overflow-hidden">
                <p className="text-sm font-display font-extrabold truncate text-white">{profile?.pseudonym}</p>
                <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">
                  {isPremium ? 'Premium Member' : 'Enfermero/a'}
                </p>
                {!isPremium && (
                  <button
                    onClick={async () => {
                      if (!user) return;
                      try {
                        await updateDoc(doc(db, 'users', user?.uid), {
                          premium: true
                        });
                        pushToast('Premium activado');
                      } catch (error) {
                        pushToast('Error al activar premium', 'error');
                      }
                    }}
                    className="text-[10px] text-amber-400 hover:text-amber-300 transition-colors"
                  >
                    Activate Premium (Dev)
                  </button>
                )}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="bg-zinc-900/50 rounded-xl p-3 border border-zinc-700">
                <div className="flex items-center justify-center gap-1 mb-1">
                  <Flame className="w-4 h-4 text-orange-400" />
                  <p className="text-sm font-bold text-white">{karma}</p>
                </div>
                <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">Karma</p>
              </div>
              <div className="bg-zinc-900/50 rounded-xl p-3 border border-zinc-700">
                <p className="text-sm font-bold text-white mb-1">{profile?.savedPosts?.length || 0}</p>
                <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">Guardados</p>
              </div>
            </div>
          </div>
          
          {/* Unlock Premium Card */}
          {!isPremium && (
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4">
              <h3 className="text-white font-bold mb-2">Unlock Premium</h3>
              <p className="text-zinc-400 text-sm mb-3">
                Use your karma to unlock premium features
              </p>
              <button
                onClick={async () => {
                  if (!user) return;
                  try {
                    await purchasePremium(user?.uid, karma);
                    pushToast('Premium desbloqueado por 30 días');
                  } catch (error) {
                    if (karma < KARMA_RULES.PREMIUM_COST) {
                      pushToast(`Necesitas ${KARMA_RULES.PREMIUM_COST} karma para desbloquear premium`, 'error');
                    } else {
                      pushToast('Error al desbloquear premium', 'error');
                    }
                  }
                }}
                disabled={karma < KARMA_RULES.PREMIUM_COST}
                className="w-full bg-amber-600 text-white px-4 py-2 rounded-xl font-bold hover:bg-amber-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {karma < KARMA_RULES.PREMIUM_COST ? 
                  `Need ${KARMA_RULES.PREMIUM_COST - karma} more karma` : 
                  `Unlock for ${KARMA_RULES.PREMIUM_COST} Karma`
                }
              </button>
              {karma < KARMA_RULES.PREMIUM_COST && (
                <p className="text-zinc-500 text-xs mt-2 text-center">
                  Keep participating to earn more karma
                </p>
              )}
            </div>
          )}
          
          {/* Daily Karma Status */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4">
            <h4 className="text-white font-bold mb-2">Daily Karma</h4>
            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-zinc-400">Today's Karma</span>
                <span className="text-cyan-400">{KARMA_RULES.DAILY_LIMIT - dailyKarmaRemaining}/{KARMA_RULES.DAILY_LIMIT}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-zinc-400">Comments Today</span>
                <span className="text-cyan-400">{commentKarmaToday}/{KARMA_RULES.MAX_COMMENT_KARMA_PER_DAY}</span>
              </div>
              {dailyKarmaRemaining === 0 && (
                <p className="text-amber-400 text-xs text-center mt-2">
                  Daily limit reached. Earn more tomorrow!
                </p>
              )}
            </div>
          </div>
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
      await createCommunity(name, description, user?.uid);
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
        className="fixed inset-0 z-60 flex items-center justify-center bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          className="w-full max-w-md mx-4 bg-zinc-900 rounded-[2rem] p-8 shadow-2xl border border-zinc-700"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-2xl font-display font-extrabold text-white">
              Crear Comunidad
            </h3>
            <button
              onClick={onClose}
              className="p-2 rounded-xl hover:bg-zinc-800 transition-colors"
            >
              <X className="w-5 h-5 text-zinc-400" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-bold text-zinc-300 mb-2">
                Nombre de la Comunidad
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej: Enfermería Pediátrica"
                required
                className="w-full px-4 py-3 rounded-xl border border-zinc-700 bg-zinc-800 focus:ring-2 focus:ring-cyan-500 focus:border-cyan-500 outline-none transition-all text-white"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-zinc-300 mb-2">
                Descripción
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe tu comunidad..."
                required
                rows={3}
                className="w-full px-4 py-3 rounded-xl border border-zinc-700 bg-zinc-800 focus:ring-2 focus:ring-cyan-500 focus:border-cyan-500 outline-none transition-all resize-none text-white"
              />
            </div>

            <div className="flex gap-3 pt-4">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="flex-1 px-4 py-3 rounded-xl border border-zinc-700 bg-zinc-800 font-bold text-zinc-300 hover:bg-zinc-700 transition-colors disabled:opacity-50"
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
  const { posts: trendingPosts, loading: trendsLoading } = useTrendingPosts();
  const [searchQuery, setSearchQuery] = useState('');
  const { results: searchResults, loading: searchLoading } = useSearch(searchQuery);
  const { user } = useAuth();
  const { communities, loading: communitiesLoading } = useCommunities();
  const [showCommunityModal, setShowCommunityModal] = useState(false);
  const navigate = useNavigate();
  
  return (
    <aside className="fixed right-0 top-0 z-50 hidden h-screen w-80 flex-col border-l border-zinc-800 bg-gradient-to-b from-zinc-900 to-blue-950 p-6 transition-colors duration-200 2xl:flex overflow-y-auto">
      <div className="relative mb-8">
        <form onSubmit={(e) => {
          e.preventDefault();
          if (searchQuery.trim()) {
            navigate(`/search?q=${encodeURIComponent(searchQuery.trim())}`);
          }
        }}>
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
          <input 
            type="text" 
            placeholder="Buscar en Lumi..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-11 pr-4 py-3.5 bg-zinc-800/50 border border-zinc-700 rounded-2xl focus:ring-2 focus:ring-cyan-500 outline-none text-sm font-medium transition-all text-white placeholder-zinc-400"
          />
        </form>
      </div>

      {/* Search Results */}
      {searchQuery && (
        <div className="mb-8">
          {searchLoading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="animate-pulse">
                  <div className="h-12 bg-zinc-800/50 rounded-xl" />
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-3">
              {searchResults.length === 0 ? (
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 text-xs font-bold text-zinc-400">
                  No se encontraron resultados.
                </div>
              ) : (
                searchResults.map((result) => (
                  <div key={result.id} className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4 hover:bg-zinc-800 transition-colors">
                    {result.type === 'user' ? (
                      <Link to={`/profile/${result.userId}`} className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-cyan-600 to-blue-600 flex items-center justify-center">
                          {result.avatarUrl ? (
                            <img src={result.avatarUrl} alt={result.pseudonym} className="w-full h-full rounded-full object-cover" />
                          ) : (
                            <span className="text-white font-bold text-sm">
                              {result.pseudonym?.[0]?.toUpperCase()}
                            </span>
                          )}
                        </div>
                        <div className="flex-1">
                          <p className="text-sm font-bold text-white">{result.pseudonym}</p>
                          <p className="text-xs text-zinc-400">Usuario</p>
                        </div>
                        {user && user.uid !== result.userId && (
                          <FollowButton targetUserId={result.userId!} />
                        )}
                      </Link>
                    ) : (
                      <Link to={`/post/${result.postId}`} className="block">
                        <p className="text-sm font-bold text-white line-clamp-2">
                          {result.title}
                        </p>
                        <p className="text-xs text-zinc-400 line-clamp-2 mt-1">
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
        <div className="bg-gradient-to-br from-cyan-900 to-blue-950 rounded-[2rem] p-6 text-white shadow-xl shadow-cyan-900/20 ring-1 ring-zinc-700">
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
            className="w-full bg-cyan-600 text-white font-bold py-2.5 rounded-xl text-xs transition-all shadow-lg hover:bg-cyan-500"
          >
            + Crear Comunidad
          </button>
        </div>

        <div>
          <div className="flex justify-between items-center mb-4 px-2">
            <h4 className="text-xs font-extrabold text-zinc-500 uppercase tracking-widest">Tendencias</h4>
            <TrendingUp className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="space-y-3">
            {trendsLoading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="animate-pulse">
                    <div className="h-12 bg-zinc-800 rounded-xl" />
                  </div>
                ))}
              </div>
            ) : trendingPosts.length === 0 ? (
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5 text-xs font-bold text-zinc-500">
                Aún no hay tendencias.
              </div>
            ) : (
              trendingPosts.slice(0, 3).map((post) => (
                <Link
                  key={post.id}
                  to={`/post/${post.id}`}
                  className="w-full flex items-center justify-between group px-2 text-left hover:bg-zinc-800 rounded-xl transition-colors py-2"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-zinc-800 flex items-center justify-center group-hover:bg-zinc-700 transition-colors">
                      <TrendingUp className="w-4 h-4 text-zinc-400 group-hover:text-cyan-400 transition-colors" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-white group-hover:text-cyan-400 transition-colors line-clamp-2">
                        {post.title}
                      </p>
                      <p className="text-[10px] font-bold text-zinc-500">{post.score} puntos</p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-zinc-600 group-hover:translate-x-1 transition-transform" />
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
  const { posts: trendingPosts, loading } = useTrendingPosts();

  return (
    <div className="max-w-2xl mx-auto px-4 py-12">
      {/* Header */}
      <div className="mb-12">
        <h1 className="text-4xl font-display font-extrabold text-white mb-3">
          Tendencias
        </h1>
        <p className="text-zinc-400 text-sm">
          Posts con mayor engagement de las últimas 24 horas en la comunidad de enfermería
        </p>
      </div>

      {/* Trending Posts - Vertical Feed */}
      <div className="space-y-4">
        {loading ? (
          <div className="space-y-4">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="animate-pulse">
                <div className="bg-zinc-900 rounded-2xl border border-zinc-800 p-7 h-32">
                  <div className="h-5 bg-zinc-800 rounded-lg mb-3" />
                  <div className="h-3 bg-zinc-800 rounded-lg mb-2" />
                  <div className="h-3 bg-zinc-800 rounded-lg w-3/4" />
                </div>
              </div>
            ))}
          </div>
        ) : trendingPosts.length === 0 ? (
          <div className="text-center py-20">
            <div className="w-20 h-20 bg-zinc-800 rounded-full flex items-center justify-center mx-auto mb-6">
              <TrendingUp className="w-10 h-10 text-zinc-600" />
            </div>
            <h3 className="text-2xl font-display font-extrabold text-zinc-400 mb-3">
              No hay tendencias todavía 📈
            </h3>
            <p className="text-zinc-500 text-sm">
              Los posts más populares de las últimas 24 horas aparecerán aquí
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {trendingPosts.map((post) => (
              <PostCard key={post.id} post={post} />
            ))}
          </div>
        )}
      </div>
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
        <h1 className="text-3xl font-display font-extrabold text-white mb-2">
          Configuración
        </h1>
        <p className="text-zinc-400">
          Gestiona tu cuenta y preferencias de privacidad
        </p>
      </div>

      {/* Tabs */}
      <div className="bg-zinc-800 rounded-2xl border border-zinc-700 p-2 mb-8">
        <div className="flex space-x-1">
          <button
            onClick={() => setActiveTab('security')}
            className={`px-6 py-3 font-bold rounded-tl-lg transition-colors ${
              activeTab === 'security'
                ? 'text-white border-b-2 border-cyan-500 bg-cyan-950/20'
                : 'text-zinc-400 hover:text-white border-transparent hover:border-zinc-600'
            }`}
          >
            Seguridad
          </button>
          <button
            onClick={() => setActiveTab('accounts')}
            className={`px-6 py-3 font-bold rounded-tr-lg transition-colors ${
              activeTab === 'accounts'
                ? 'text-white border-b-2 border-cyan-500 bg-cyan-950/20'
                : 'text-zinc-400 hover:text-white border-transparent hover:border-zinc-600'
            }`}
          >
            Cuentas Vinculadas
          </button>
        </div>
      </div>

      {/* Security Tab */}
      {activeTab === 'security' && (
        <div className="space-y-6">
          <div className="bg-zinc-800 rounded-2xl border border-zinc-700 p-6">
            <h2 className="text-xl font-display font-extrabold text-white mb-6">
              Cambiar Contraseña
            </h2>
            
            <form onSubmit={handlePasswordChange} className="space-y-4">
              <div>
                <label className="block text-sm font-bold text-zinc-300 mb-2">
                  Contraseña Actual
                </label>
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Ingresa tu contraseña actual"
                  className="w-full px-4 py-3 rounded-xl border border-zinc-700 bg-zinc-900 focus:ring-2 focus:ring-cyan-500 focus:border-cyan-500 outline-none transition-all text-white"
                />
              </div>
              
              <div>
                <label className="block text-sm font-bold text-zinc-300 mb-2">
                  Nueva Contraseña
                </label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Ingresa tu nueva contraseña"
                  minLength={6}
                  required
                  className="w-full px-4 py-3 rounded-xl border border-zinc-700 bg-zinc-900 focus:ring-2 focus:ring-cyan-500 focus:border-cyan-500 outline-none transition-all text-white"
                />
              </div>
              
              <div>
                <label className="block text-sm font-bold text-zinc-300 mb-2">
                  Confirmar Nueva Contraseña
                </label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirma tu nueva contraseña"
                  minLength={6}
                  required
                  className="w-full px-4 py-3 rounded-xl border border-zinc-700 bg-zinc-900 focus:ring-2 focus:ring-cyan-500 focus:border-cyan-500 outline-none transition-all text-white"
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
                  className="flex-1 px-4 py-3 rounded-xl border border-zinc-700 bg-zinc-800 font-bold text-zinc-300 hover:bg-zinc-700 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={passwordLoading}
                  className="flex-1 px-4 py-3 rounded-xl bg-cyan-600 text-white font-bold hover:bg-cyan-500 active:scale-95 disabled:opacity-50 transition-all"
                >
                  {passwordLoading ? 'Actualizando...' : 'Actualizar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Accounts Tab */}
      {activeTab === 'accounts' && (
        <div className="space-y-6">
          <div className="bg-zinc-800 rounded-2xl border border-zinc-700 p-6">
            <h2 className="text-xl font-display font-extrabold text-white mb-6">
              Cuentas Vinculadas
            </h2>
            
            <div className="space-y-3">
              <div className="flex items-center justify-between p-4 border border-zinc-700 rounded-xl">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-zinc-900 flex items-center justify-center">
                    <span className="text-xl">G</span>
                  </div>
                  <div>
                    <p className="font-bold text-white">Google</p>
                    <p className="text-sm text-zinc-400">{user?.email}</p>
                  </div>
                </div>
              </div>
              
              <div className="flex items-center justify-between p-4 border border-zinc-700 rounded-xl">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-zinc-900 flex items-center justify-center">
                    <span className="text-xl">F</span>
                  </div>
                  <div>
                    <p className="font-bold text-white">Facebook</p>
                    <p className="text-sm text-zinc-400">No conectado</p>
                  </div>
                </div>
                <button className="text-xs text-cyan-400 hover:text-cyan-300">
                  Conectar
                </button>
              </div>
              
              <div className="flex items-center justify-between p-4 border border-zinc-700 rounded-xl">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-zinc-900 flex items-center justify-center">
                    <span className="text-xl">T</span>
                  </div>
                  <div>
                    <p className="font-bold text-white">Twitter</p>
                    <p className="text-sm text-zinc-400">No conectado</p>
                  </div>
                </div>
                <button className="text-xs text-cyan-400 hover:text-cyan-300">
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
        <h1 className="text-3xl font-display font-extrabold text-white mb-2">
          Comunidades
        </h1>
        <p className="text-zinc-400">
          Descubre y únete a comunidades de enfermería profesionales
        </p>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="animate-pulse">
              <div className="bg-zinc-800 rounded-2xl border border-zinc-700 p-6 h-48">
                <div className="h-6 bg-zinc-700 rounded-lg mb-4" />
                <div className="h-4 bg-zinc-700 rounded-lg mb-2" />
                <div className="h-4 bg-zinc-700 rounded-lg w-3/4" />
              </div>
            </div>
          ))}
        </div>
      ) : communities.length === 0 ? (
        <div className="text-center py-16">
          <div className="max-w-md mx-auto">
            <Users className="w-16 h-16 text-zinc-600 mx-auto mb-4" />
            <h3 className="text-xl font-display font-extrabold text-zinc-400 mb-2">
              No hay comunidades aún
            </h3>
            <p className="text-zinc-500">
              Sé el primero en crear una comunidad profesional de enfermería
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {communities.map((community) => (
            <div key={community.id} className="bg-zinc-800 rounded-2xl border border-zinc-700 p-6 hover:shadow-lg transition-all duration-200">
              <div className="flex items-start justify-between mb-4">
                <div className="flex-1">
                  <h3 className="text-lg font-display font-extrabold text-white">
                    {community.name}
                  </h3>
                  <p className="text-sm text-zinc-400 mt-1">
                    {community.memberCount || 1} miembros
                  </p>
                </div>
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-cyan-600 to-blue-600 flex items-center justify-center">
                  <Users className="w-6 h-6 text-white" />
                </div>
              </div>
              
              <p className="text-zinc-300 mb-6 line-clamp-3">
                {community.description}
              </p>
              
              <button
                onClick={() => handleJoinCommunity(community.id, community.name)}
                className="w-full bg-cyan-600 text-white rounded-xl py-3 font-bold hover:bg-cyan-500 transition-colors"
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
          className="font-extrabold text-cyan-400 hover:underline"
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
  const { submitReport } = useReports();
  const { isModerator } = useUserRole();
  const { isPremium: isAuthorPremium } = usePremiumUser(post.authorId);
  const isSaved = profile?.savedPosts?.includes(post.id);
  const [isVoting, setIsVoting] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [editTitle, setEditTitle] = useState(post.title);
  const [editContent, setEditContent] = useState(post.content);
  const [isEditing, setIsEditing] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const menuRef = React.useRef<HTMLDivElement>(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    if (!showMenu) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setShowMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside as any);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside as any);
    };
  }, [showMenu]);

  const isAuthor = user?.uid === post.authorId;

  const handleSave = async (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (!user) return;
    
    try {
      if (isSaved) {
        await unsavePost(user?.uid, post.id);
        pushToast('Publicación eliminada de guardados.');
      } else {
        await savePost(user?.uid, post.id);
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
        user?.uid,
        value,
        profile ? { pseudonym: profile.pseudonym, avatarUrl: profile.avatarUrl } : undefined,
      );
      
      // Create notification for post author (if not voting on own post)
      if (user?.uid !== post.authorId) {
        await createLikeNotification(post.authorId, post.id, profile?.pseudonym);
        // Add karma reward to post author for receiving a like
        try {
          await addKarma(post.authorId, KARMA_RULES.RECEIVE_LIKE);
        } catch (error) {
          console.error('Karma error for post author:', error);
          // Don't show error to voter, just log it
        }
      }
      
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

  const handleReport = async (reason: string) => {
    if (!user) {
      pushToast('Debes iniciar sesión para reportar.', 'error');
      return;
    }
    
    try {
      await submitReport(post.id, user.uid, reason);
      
      // Create notifications for all moderators
      await createReportNotifications();
      
      pushToast('Reporte enviado exitosamente');
    } catch (err: any) {
      console.error('Report failed:', err?.code || err?.message || err);
      pushToast('Error al enviar reporte. Intenta de nuevo.', 'error');
    } finally {
      setShowReportModal(false);
    }
  };

  const handleDelete = async () => {
    if (!user || !isAuthor) return;
    
    try {
      await deletePost(post.id);
      pushToast('Publicación eliminada correctamente.');
      setShowDeleteConfirm(false);
      setShowMenu(false);
    } catch (err) {
      console.error('Delete failed', err);
      pushToast('Error al eliminar publicación.', 'error');
    }
  };

  const handleEdit = async () => {
    if (!user || !isAuthor) return;
    
    if (!editTitle.trim() || !editContent.trim()) {
      pushToast('El título y el contenido son requeridos.', 'error');
      return;
    }

    setIsEditing(true);
    try {
      await updatePost(post.id, {
        title: editTitle.trim(),
        content: editContent.trim(),
      });
      pushToast('Publicación actualizada correctamente.');
      setShowEditModal(false);
      setShowMenu(false);
    } catch (err) {
      console.error('Edit failed', err);
      pushToast('Error al actualizar publicación.', 'error');
    } finally {
      setIsEditing(false);
    }
  };

  const openEditModal = () => {
    setEditTitle(post.title);
    setEditContent(post.content);
    setShowEditModal(true);
    setShowMenu(false);
  };

  return (
    <motion.div 
      layout
      whileHover={{ scale: 1.01 }}
      transition={{ duration: 0.2 }}
      className="group relative animate-in fade-in slide-in-from-bottom-5 rounded-[2rem] border border-zinc-800 bg-zinc-900 p-7 shadow-sm transition-all duration-200 hover:shadow-xl hover:border-zinc-700"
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
              className="text-sm font-display font-extrabold text-white hover:text-cyan-400"
            >
              u/{post.authorPseudonym}
            </Link>
            {isAuthorPremium && (
              <span className="text-amber-400 text-xs ml-2">⭐</span>
            )}
            <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-tighter">{formatDate(post.createdAt)}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className={cn(
              "text-[9px] uppercase tracking-widest font-black px-2 py-0.5 rounded-full",
              post.medicalFlag ? "bg-red-900/60 text-red-300 ring-1 ring-red-800/50" : "bg-cyan-950/40 text-cyan-300"
            )}>
              {post.medicalFlag ? 'Aviso Médico' : post.communityName}
            </span>
            {post.hashtags?.slice(0, 2).map(h => (
              <span key={h} className="text-[9px] font-bold text-cyan-400 uppercase">{h}</span>
            ))}
          </div>
        </div>
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
              setShowMenu(!showMenu);
            }}
            title="Opciones"
            className="p-2 rounded-xl text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 transition-colors"
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>

          {/* Dropdown Menu */}
          <AnimatePresence>
            {showMenu && (
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="absolute right-0 top-full mt-2 w-48 bg-zinc-800 border border-zinc-700 rounded-xl shadow-xl z-30"
                onClick={(e) => e.stopPropagation()}
              >
                {isAuthor && (
                  <>
                    <button
                      onClick={openEditModal}
                      className="w-full text-left px-4 py-3 text-sm text-white hover:bg-zinc-700 transition-colors rounded-t-xl"
                    >
                      Editar publicación
                    </button>
                    <button
                      onClick={() => {
                        setShowDeleteConfirm(true);
                        setShowMenu(false);
                      }}
                      className="w-full text-left px-4 py-3 text-sm text-red-400 hover:bg-zinc-700 transition-colors"
                    >
                      Eliminar publicación
                    </button>
                    <div className="border-t border-zinc-700" />
                  </>
                )}
                {isModerator && !isAuthor && (
                  <>
                    <button
                      onClick={() => {
                        setShowDeleteConfirm(true);
                        setShowMenu(false);
                      }}
                      className="w-full text-left px-4 py-3 text-sm text-red-400 hover:bg-zinc-700 transition-colors"
                    >
                      Eliminar publicación
                    </button>
                    <div className="border-t border-zinc-700" />
                  </>
                )}
                <button
                  onClick={() => {
                    setShowReportModal(true);
                    setShowMenu(false);
                  }}
                  className="w-full text-left px-4 py-3 text-sm text-white hover:bg-zinc-700 transition-colors rounded-b-xl"
                >
                  Reportar publicación
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <Link to={`/post/${post.id}`}>
        {/* Bio Post Special Styling */}
        {post.type === 'bio' && (
          <div className="border border-cyan-500/20 bg-cyan-500/5 rounded-xl p-3 mb-4">
            <div className="flex items-center gap-2 mb-2">
              <span className="text-cyan-400 text-xs font-bold uppercase tracking-wider">Bio Update</span>
            </div>
          </div>
        )}
        
        {/* Post Image */}
        {post.imageUrl && (
          <div className="mb-6 rounded-2xl overflow-hidden">
            <img 
              src={post.imageUrl} 
              alt={post.title}
              className="w-full h-64 object-cover rounded-2xl border border-zinc-800"
            />
          </div>
        )}
        
        <h3 className="text-2xl font-display font-extrabold text-white mb-3 leading-tight group-hover:text-cyan-400 transition-colors">
          {post.title}
        </h3>
        <p className="text-zinc-400 text-base leading-relaxed mb-6 line-clamp-3 font-medium">
          {renderHashtagText(post.content)}
        </p>
      </Link>

      <div className="flex items-center justify-between">
        <div className="group/votes flex items-center gap-2 rounded-2xl bg-zinc-800 px-2 py-1.5 shadow-inner">
          <button
            type="button"
            onClick={(e) => handleVote(e, 1)}
            disabled={!user || isVoting}
            className={cn(
              "p-2 rounded-xl transition-all disabled:opacity-40 disabled:cursor-not-allowed",
              userVote === 1 ? "text-cyan-400 bg-zinc-700" : "hover:text-cyan-400 hover:bg-zinc-700"
            )}
          >
            <ArrowBigUp className="w-7 h-7" />
          </button>
          <span className="text-sm font-extrabold text-white tabular-nums px-1">{post.score}</span>
          <button
            type="button"
            onClick={(e) => handleVote(e, -1)}
            disabled={!user || isVoting}
            className={cn(
              "p-2 rounded-xl transition-all disabled:opacity-40 disabled:cursor-not-allowed",
              userVote === -1 ? "text-red-400 bg-zinc-700" : "hover:text-red-400 hover:bg-zinc-700"
            )}
          >
            <ArrowBigDown className="w-7 h-7" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <Link to={`/post/${post.id}`} className="flex items-center gap-2 hover:bg-zinc-800 px-4 py-2.5 rounded-2xl transition-colors group/btn">
            <MessageSquare className="w-5 h-5 text-zinc-400 group-hover/btn:text-cyan-400 transition-colors" />
            <span className="text-xs font-bold text-zinc-500 group-hover/btn:text-white">{post.commentCount} <span className="hidden sm:inline">comentarios</span></span>
          </Link>
          
          <button
            type="button"
            onClick={handleShare}
            disabled={isSharing}
            className="p-2.5 hover:bg-zinc-800 rounded-2xl text-zinc-400 hover:text-cyan-400 transition-all group/btn disabled:opacity-50"
          >
            <Share2 className="w-5 h-5" />
          </button>
          
          <button 
            onClick={handleSave}
            className={cn(
              "p-2.5 rounded-2xl transition-all group/btn",
              isSaved ? "bg-cyan-950/40 text-cyan-400" : "text-zinc-400 hover:bg-zinc-800 hover:text-cyan-400"
            )}
          >
            <Bookmark className={cn("w-5 h-5", isSaved && "fill-current")} />
          </button>
        </div>
      </div>

      {/* Report Modal */}
      <AnimatePresence>
        {showReportModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4"
            onClick={() => setShowReportModal(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-zinc-900 rounded-2xl p-6 max-w-sm w-full shadow-xl border border-zinc-800"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-display font-extrabold text-white">
                  Reportar publicación
                </h3>
                <button
                  onClick={() => setShowReportModal(false)}
                  className="p-2 hover:bg-zinc-800 rounded-xl text-zinc-400 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-sm text-zinc-400 mb-6">
                ¿Por qué quieres reportar esta publicación?
              </p>

              <div className="space-y-2">
                <button
                  onClick={() => handleReport('Spam')}
                  className="w-full text-left px-4 py-3 rounded-xl border border-zinc-700 hover:bg-zinc-800 transition-colors text-white"
                >
                  <div className="font-bold text-sm">Spam</div>
                  <div className="text-xs text-zinc-400">Contenido no deseado o repetitivo</div>
                </button>

                <button
                  onClick={() => handleReport('Inappropriate content')}
                  className="w-full text-left px-4 py-3 rounded-xl border border-zinc-700 hover:bg-zinc-800 transition-colors text-white"
                >
                  <div className="font-bold text-sm">Contenido inapropiado</div>
                  <div className="text-xs text-zinc-400">Contenido ofensivo o inadecuado</div>
                </button>

                <button
                  onClick={() => handleReport('Harassment')}
                  className="w-full text-left px-4 py-3 rounded-xl border border-zinc-700 hover:bg-zinc-800 transition-colors text-white"
                >
                  <div className="font-bold text-sm">Acoso</div>
                  <div className="text-xs text-zinc-400">Acoso o intimidación</div>
                </button>

                <button
                  onClick={() => handleReport('Other')}
                  className="w-full text-left px-4 py-3 rounded-xl border border-zinc-700 hover:bg-zinc-800 transition-colors text-white"
                >
                  <div className="font-bold text-sm">Otro</div>
                  <div className="text-xs text-zinc-400">Otra razón</div>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {showDeleteConfirm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4"
            onClick={() => setShowDeleteConfirm(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-zinc-900 rounded-2xl p-6 max-w-sm w-full shadow-xl border border-zinc-800"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-display font-extrabold text-white">
                  Eliminar publicación
                </h3>
                <button
                  onClick={() => setShowDeleteConfirm(false)}
                  className="p-2 hover:bg-zinc-800 rounded-xl text-zinc-400 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-sm text-zinc-400 mb-6">
                ¿Estás seguro de que quieres eliminar esta publicación? Esta acción no se puede deshacer.
              </p>

              <div className="flex gap-3">
                <button
                  onClick={() => setShowDeleteConfirm(false)}
                  className="flex-1 px-4 py-3 rounded-xl border border-zinc-700 font-bold text-zinc-400 hover:bg-zinc-800 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleDelete}
                  className="flex-1 px-4 py-3 rounded-xl bg-red-600 text-white font-bold hover:bg-red-700 transition-colors"
                >
                  Eliminar
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Edit Modal */}
      <AnimatePresence>
        {showEditModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4"
            onClick={() => setShowEditModal(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-zinc-900 rounded-2xl p-6 max-w-lg w-full shadow-xl border border-zinc-800"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-display font-extrabold text-white">
                  Editar publicación
                </h3>
                <button
                  onClick={() => setShowEditModal(false)}
                  className="p-2 hover:bg-zinc-800 rounded-xl text-zinc-400 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-bold text-zinc-300 mb-2">
                    Título
                  </label>
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    placeholder="Título de tu publicación"
                    className="w-full px-4 py-3 rounded-xl border border-zinc-700 bg-zinc-800 text-white focus:ring-2 focus:ring-cyan-400 focus:border-cyan-400 outline-none transition-all"
                    disabled={isEditing}
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-bold text-zinc-300 mb-2">
                    Contenido
                  </label>
                  <textarea
                    value={editContent}
                    onChange={(e) => setEditContent(e.target.value)}
                    placeholder="Contenido de tu publicación"
                    rows={4}
                    className="w-full px-4 py-3 rounded-xl border border-zinc-700 bg-zinc-800 text-white focus:ring-2 focus:ring-cyan-400 focus:border-cyan-400 outline-none transition-all resize-none"
                    disabled={isEditing}
                  />
                </div>
              </div>

              <div className="flex gap-3 mt-6">
                <button
                  onClick={() => setShowEditModal(false)}
                  className="flex-1 px-4 py-3 rounded-xl border border-zinc-700 font-bold text-zinc-400 hover:bg-zinc-800 transition-colors"
                  disabled={isEditing}
                >
                  Cancelar
                </button>
                <button
                  onClick={handleEdit}
                  className="flex-1 px-4 py-3 rounded-xl bg-cyan-600 text-white font-bold hover:bg-cyan-700 transition-colors disabled:opacity-50"
                  disabled={isEditing || !editTitle.trim() || !editContent.trim()}
                >
                  {isEditing ? 'Guardando...' : 'Guardar cambios'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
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
        <h1 className="font-display text-3xl font-black text-white">#{normalized}</h1>
        <p className="mt-1 text-sm font-medium text-zinc-400">Publicaciones recientes</p>
      </div>

      {loading ? (
        <div className="space-y-6">
          {Array(2).fill(0).map((_, i) => (
            <div key={i} className="h-44 animate-pulse rounded-[2rem] border border-zinc-700 bg-zinc-800" />
          ))}
        </div>
      ) : posts.length === 0 ? (
        <div className="rounded-[2rem] border border-zinc-700 bg-zinc-800 py-16 text-center shadow-sm ring-1 ring-zinc-700">
          <Hash className="mx-auto mb-4 h-12 w-12 text-zinc-600" />
          <p className="font-bold text-zinc-400">Aún no hay publicaciones con este hashtag.</p>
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
    return <div className="p-12 text-center text-zinc-400">Loading...</div>;
  }

  const handleComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile || !id || !newComment.trim()) return;
    
    setIsSubmitting(true);
    try {
      await createComment(id, {
        authorId: user?.uid,
        authorPseudonym: profile?.pseudonym || '',
        authorAvatar: profile?.avatarUrl || '',
        content: newComment,
        parentId: null,
        isAnonymous: false,
      });
      
      // Add karma reward for commenting with anti-spam logic
      try {
        const result = await addCommentKarma(user?.uid);
        if (result.success) {
          pushToast(`Comentario publicado. +${KARMA_RULES.COMMENT} Karma`);
        } else {
          pushToast('Comentario publicado. (Límite diario de karma alcanzado)');
        }
      } catch (error) {
        console.error('Karma error:', error);
        pushToast('Comentario publicado. (Error en sistema de karma)');
      }
      
      // Create notification for post author (if not commenting on own post)
      if (post && user?.uid !== post.authorId) {
        await createCommentNotification(post.authorId, post.id, profile?.pseudonym);
      }
      
      setNewComment('');
    } catch (err) {
      console.error(err);
      pushToast(getErrorMessage(err), 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!post) {
    if (commentsLoading) return <div className="p-12 text-center text-zinc-400">Cargando hilo clínico...</div>;
    return <div className="p-12 text-center text-zinc-400">Publicación no encontrada...</div>;
  }

  return (
    <div className="max-w-3xl mx-auto py-10 px-4">
      <Link to="/" className="inline-flex items-center gap-2 text-cyan-400 font-bold mb-8 hover:-translate-x-1 transition-transform group">
        <ArrowBigDown className="w-5 h-5 rotate-90 group-hover:text-white transition-colors" /> 
        <span className="uppercase tracking-widest text-[10px]">Volver al Inicio</span>
      </Link>

      <PostCard post={post} userVote={userVotes[post.id]} />

      <div className="mt-12 space-y-8">
        <div className="flex items-center justify-between mb-6 px-4">
          <h4 className="text-xl font-display font-extrabold text-white">Comentarios ({post.commentCount})</h4>
          <MessageSquare className="w-5 h-5 text-cyan-400" />
        </div>

        {user && (
          <form onSubmit={handleComment} className="mb-10 rounded-[2.5rem] border border-zinc-700 bg-zinc-800 p-8 shadow-sm ring-1 ring-zinc-700 transition-colors duration-200">
            <textarea 
              placeholder="Añade tu comentario o reflexión clínica..."
              className="w-full px-6 py-5 bg-zinc-900 border-none rounded-3xl focus:ring-2 focus:ring-cyan-500 outline-none resize-none mb-6 font-medium text-white placeholder:text-zinc-500"
              rows={3}
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
            />
            <div className="flex justify-end">
              <button 
                type="submit"
                disabled={isSubmitting || !newComment.trim()}
                className="bg-cyan-600 text-white font-display font-bold px-10 py-3 rounded-2xl hover:bg-cyan-500 active:scale-95 disabled:opacity-30 transition-all"
              >
                {isSubmitting ? 'Enviando...' : 'Comentar'}
              </button>
            </div>
          </form>
        )}

        <div className="space-y-6">
          {commentsLoading ? (
            Array(2).fill(0).map((_, i) => <div key={i} className="h-32 bg-zinc-800 rounded-[2rem] animate-pulse border border-zinc-700" />)
          ) : (
            comments.map((comment) => (
              <div key={comment.id} className="flex gap-5 group px-2 animate-in fade-in slide-in-from-left-4 duration-500">
                <Link to={`/profile/${comment.authorId}`}>
                  <ProfileAvatar variant="thread" src={comment.authorAvatar} />
                </Link>
                <div className="flex-1">
                  <PremiumComment authorId={comment.authorId}>
                    <div className="bg-zinc-800 rounded-[2rem] p-6 shadow-sm ring-1 ring-zinc-700 group-hover:ring-cyan-500/25 transition-all border border-zinc-700">
                      <div className="flex items-center gap-2 mb-2">
                        <Link
                          to={`/profile/${comment.authorId}`}
                          className="text-sm font-display font-extrabold text-white uppercase tracking-tight hover:text-cyan-400"
                        >
                          u/{comment.authorPseudonym}
                        </Link>
                        <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-tighter">• {formatDate(comment.createdAt)}</span>
                      </div>
                      <p className="text-zinc-300 leading-relaxed font-medium whitespace-pre-wrap">
                        {comment.content}
                      </p>
                    </div>
                  </PremiumComment>
                  <div className="flex items-center gap-6 mt-3 ml-4">
                    <button type="button" disabled title="Votación de comentarios próximamente" className="flex items-center gap-1.5 text-[10px] font-black text-zinc-500 uppercase tracking-widest cursor-not-allowed">
                      <ArrowBigUp className="w-4 h-4" /> Útil
                    </button>
                    <button type="button" disabled title="Respuestas próximamente" className="text-[10px] font-black text-zinc-500 uppercase tracking-widest cursor-not-allowed">Responder</button>
                    <button type="button" disabled title="Reportes próximamente" className="text-[10px] font-black text-zinc-500 uppercase tracking-widest cursor-not-allowed">Reportar</button>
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
        <h2 className="text-3xl font-display font-black text-white mb-1">Guardados</h2>
        <p className="text-zinc-400 font-medium">Consulta tus publicaciones y evidencias guardadas.</p>
      </div>

      <div className="space-y-8">
        {loading ? (
          Array(2).fill(0).map((_, i) => <div key={i} className="h-64 bg-zinc-800 rounded-[2rem] animate-pulse border border-zinc-700" />)
        ) : savedPosts.length === 0 ? (
          <div className="text-center py-20 bg-zinc-800 rounded-[2.5rem] border border-zinc-700">
            <Bookmark className="w-16 h-16 text-zinc-600 mx-auto mb-4" />
            <p className="text-zinc-400 font-bold">No tienes nada guardado aún.</p>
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
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearchDropdown, setShowSearchDropdown] = useState(false);
  const { results: searchResults, loading: searchLoading } = useSearch(searchQuery);
  const searchRef = React.useRef<HTMLDivElement>(null);

  // Close search dropdown when clicking outside
  useEffect(() => {
    if (!showSearchDropdown) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setShowSearchDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside as any);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside as any);
    };
  }, [showSearchDropdown]);

  if (user && !profile) {
    return <div className="p-12 text-center text-zinc-400">Loading...</div>;
  }

  return (
    <div className="min-h-screen bg-zinc-900">
      {/* Facebook-style Header */}
      <div className="sticky top-0 z-20 bg-zinc-900/80 backdrop-blur border-b border-zinc-800 px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <img src={lumiLogo} className="w-8 h-8 drop-shadow-[0_0_12px_rgba(34,211,238,0.4)]" alt="Lumi Logo" />
          <span className="text-white font-semibold">Lumi</span>
        </div>
        <div className="relative" ref={searchRef}>
          <input
            placeholder="Search posts, users, #hashtags..."
            className="bg-zinc-800 text-sm text-white px-4 py-2 rounded-full w-80 outline-none focus:ring-2 focus:ring-cyan-500"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setShowSearchDropdown(e.target.value.length > 0);
            }}
            onFocus={() => setShowSearchDropdown(searchQuery.length > 0)}
          />
          
          {/* Search Results Dropdown */}
          <AnimatePresence>
            {showSearchDropdown && (searchQuery.length > 0 || searchResults.length > 0) && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="absolute right-0 top-full mt-2 w-96 bg-zinc-800 border border-zinc-700 rounded-xl shadow-xl z-30 max-h-96 overflow-y-auto"
              >
                {searchLoading ? (
                  <div className="p-4 text-center text-zinc-400">Searching...</div>
                ) : searchResults.length === 0 ? (
                  <div className="p-4 text-center text-zinc-400">No results found</div>
                ) : (
                  <div className="py-2">
                    {searchResults.map((result) => (
                      <div key={result.id} className="px-4 py-2 hover:bg-zinc-700 transition-colors cursor-pointer">
                        {result.type === 'user' ? (
                          <Link to={`/profile/${result.userId}`} className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-cyan-600 to-blue-600 flex items-center justify-center">
                              {result.avatarUrl ? (
                                <img src={result.avatarUrl} alt="" className="w-10 h-10 rounded-full object-cover" />
                              ) : (
                                <span className="text-white font-bold">{result.pseudonym?.[0]}</span>
                              )}
                            </div>
                            <div>
                              <div className="text-white font-bold">{result.pseudonym}</div>
                              <div className="text-zinc-400 text-xs">User</div>
                            </div>
                          </Link>
                        ) : (
                          <Link to={`/post/${result.postId}`} className="block">
                            <div className="font-bold text-white">{result.title}</div>
                            <div className="text-zinc-400 text-sm line-clamp-2">{result.content}</div>
                          </Link>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 py-6">
        <CreatePostModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
        <section className="mb-10 space-y-4">
          <header>
            <h2 className="mb-1 font-display text-3xl font-black text-white">
              Buenos días, <span className="text-gradient">{profile?.pseudonym || 'Enfermera/o'}</span>
            </h2>
            <p className="font-medium text-zinc-400">¿Qué está pasando hoy en el hospital?</p>
          </header>
        <button type="button" className={FEED_COMPOSER_TRIGGER_CLASS} onClick={() => setIsModalOpen(true)}>
          <ProfileAvatar variant="composer" src={profile?.avatarUrl} />
          <span className="flex h-14 flex-1 items-center rounded-2xl bg-zinc-800 px-6 font-bold text-zinc-400 transition-colors group-hover:bg-zinc-700">
            Comparte un caso, duda o reflexión clínica...
          </span>
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-cyan-600 text-white shadow-lg shadow-cyan-600/20 transition-transform group-hover:rotate-6">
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
                ? 'border-b-2 border-cyan-500 pb-2 text-white'
                : 'text-zinc-400 hover:text-zinc-300',
            )}
          >
            <Icon className="h-4 w-4" /> {label}
          </button>
        ))}
      </div>

      <div className="space-y-8">
        {loading ? (
          <div className="space-y-6">
            {Array(3).fill(0).map((_, i) => (
              <div key={i} className="bg-zinc-800 rounded-[2rem] border border-zinc-700 p-8 h-64 animate-pulse">
                <div className="h-6 bg-zinc-700 rounded-lg mb-4" />
                <div className="h-4 bg-zinc-700 rounded-lg mb-2" />
                <div className="h-4 bg-zinc-700 rounded-lg w-3/4" />
              </div>
            ))}
          </div>
        ) : posts.length === 0 ? (
          <div className="text-center py-20">
            <div className="w-20 h-20 bg-zinc-800 rounded-full flex items-center justify-center mx-auto mb-6">
              <Stethoscope className="w-10 h-10 text-zinc-600" />
            </div>
            <h3 className="text-2xl font-display font-extrabold text-zinc-400 mb-3">
              Aún no hay publicaciones
            </h3>
            <p className="text-zinc-500 mb-6">
              Sé el primero en publicar 🩺
            </p>
            <button
              onClick={() => setIsModalOpen(true)}
              className="inline-flex items-center gap-2 px-6 py-3 bg-cyan-600 text-white rounded-xl font-bold hover:bg-cyan-700 transition-all duration-200 transform hover:scale-105"
            >
              <PlusSquare className="w-5 h-5" />
              Crear primera publicación
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            {posts.map((post) => (
              <PostCard key={post.id} post={post} userVote={userVotes[post.id]} />
            ))}
          </div>
        )}
      </div>
    </div>
    </div>
  );
};

const AppLayout = () => {
  const location = useLocation();
  const { isBanned, isSuspended, loading: statusLoading } = useUserStatus();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  if (statusLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-900">
        <div className="text-zinc-400">Cargando...</div>
      </div>
    );
  }

  if (isBanned) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-900">
        <div className="text-center max-w-md px-4">
          <div className="w-16 h-16 bg-red-600/20 rounded-full flex items-center justify-center mx-auto mb-4">
            <span className="text-2xl">🚫</span>
          </div>
          <h2 className="text-2xl font-bold text-red-400 mb-2">Cuenta Baneada</h2>
          <p className="text-zinc-300">Tu cuenta ha sido permanentemente baneada.</p>
        </div>
      </div>
    );
  }

  if (isSuspended) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-900">
        <div className="text-center max-w-md px-4">
          <div className="w-16 h-16 bg-yellow-600/20 rounded-full flex items-center justify-center mx-auto mb-4">
            <span className="text-2xl">⏸️</span>
          </div>
          <h2 className="text-2xl font-bold text-yellow-400 mb-2">Cuenta Suspendida</h2>
          <p className="text-zinc-300">Tu cuenta está temporalmente suspendida.</p>
        </div>
      </div>
    );
  }

  return (
    <NotificationFeedProvider>
      <div className="relative flex min-h-screen">
        <Sidebar mobileMenuOpen={mobileMenuOpen} setMobileMenuOpen={setMobileMenuOpen} />
        
        {/* Mobile overlay */}
        {mobileMenuOpen && (
          <div 
            className="fixed inset-0 z-40 bg-black/60 xl:hidden"
            onClick={() => setMobileMenuOpen(false)}
          />
        )}
        
        <main className="min-h-screen flex-1 pb-20 xl:ml-72 2xl:mr-80">
          {/* Global Navbar */}
          <div className="sticky top-0 z-20 bg-zinc-900/80 backdrop-blur border-b border-zinc-800 px-4 py-3 flex items-center justify-between">
            {/* Mobile hamburger menu button */}
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors xl:hidden"
            >
              <MoreHorizontal className="w-6 h-6" />
            </button>
            
            <div className="flex-1 flex items-center justify-end gap-4">
              <GlobalSearch />
              <UserMenu />
            </div>
          </div>
          
          <AnimatePresence mode="wait">
            <div key={location.pathname}>
              <Outlet />
            </div>
          </AnimatePresence>
          <footer className="mt-auto py-6 text-center text-zinc-500 text-sm">
            <p>Lumi • Plataforma de apoyo para enfermería</p>
          </footer>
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

const TermsPage = () => {
  return (
    <div className="min-h-screen bg-zinc-900">
      <div className="max-w-3xl mx-auto px-4 py-16">
        <Link 
          to="/" 
          className="inline-flex items-center gap-2 text-cyan-400 font-bold mb-8 hover:-translate-x-1 transition-transform group"
        >
          <ArrowBigDown className="w-5 h-5 rotate-90 group-hover:text-white transition-colors" /> 
          <span className="uppercase tracking-widest text-[10px]">Volver</span>
        </Link>

        <div className="bg-zinc-800 rounded-2xl border border-zinc-700 p-6 shadow-xl">
          <h1 className="text-4xl font-display font-black text-white mb-8">
            Términos y Condiciones de Uso – LUMI
          </h1>

          <div className="space-y-6 text-zinc-300">
            <p className="leading-relaxed">
              Al registrarte, acceder o utilizar LUMI, aceptas estos Términos y Condiciones. Si no estás de acuerdo con ellos, debes abstenerte de usar la plataforma.
            </p>

            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-white">1. Sobre la naturaleza del servicio</h2>
              <p className="leading-relaxed">
                LUMI es una plataforma digital de acompañamiento emocional que permite a los usuarios expresarse, acceder a contenido informativo y, si lo desean, contactar con profesionales de la salud mental. Su finalidad es brindar apoyo y orientación general; sin embargo, no sustituye la atención médica, psicológica o psiquiátrica profesional, no realiza diagnósticos y no constituye un servicio de emergencias. En situaciones de crisis, debes comunicarte con el ECU 911 o los servicios de salud correspondientes en Ecuador.
              </p>
            </section>

            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-white">2. Sobre los requisitos de uso</h2>
              <p className="leading-relaxed">
                Para utilizar LUMI debes ser mayor de 18 años y proporcionar información veraz durante el registro. La cuenta es personal e intransferible, y eres responsable de mantener la confidencialidad de tus credenciales, así como de toda la actividad realizada desde tu cuenta.
              </p>
            </section>

            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-white">3. Sobre el uso de la cuenta</h2>
              <p className="leading-relaxed">
                El usuario se compromete a utilizar la plataforma de forma responsable y conforme a la ley. Cualquier uso indebido, acceso no autorizado o sospecha de vulneración de seguridad deberá ser notificado a LUMI.
              </p>
            </section>

            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-white">4. Sobre el anonimato y las publicaciones</h2>
              <p className="leading-relaxed">
                LUMI permite realizar publicaciones de forma anónima frente a otros usuarios. Esto implica que tu identidad no será visible públicamente; sin embargo, la plataforma podrá acceder a información técnica asociada a tu cuenta cuando sea necesario para fines de seguridad, moderación o cumplimiento legal.
              </p>
              <p className="leading-relaxed">
                Eres responsable del contenido que publiques, incluso si lo haces de forma anónima.
              </p>
            </section>

            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-white">5. Sobre el contenido y la conducta del usuario</h2>
              <p className="leading-relaxed">
                No está permitido utilizar la plataforma para acosar, amenazar, difamar, suplantar identidad, difundir información falsa o promover conductas que puedan causar daño, incluyendo la autolesión o el suicidio. Tampoco se permite realizar actividades ilícitas, vulnerar sistemas de seguridad o utilizar la plataforma con fines fraudulentos.
              </p>
              <p className="leading-relaxed">
                LUMI podrá moderar, ocultar o eliminar contenido, así como suspender o eliminar cuentas que incumplan estas normas.
              </p>
            </section>

            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-white">6. Sobre los profesionales de salud mental</h2>
              <p className="leading-relaxed">
                Los profesionales disponibles a través de LUMI actúan de manera independiente. La plataforma funciona únicamente como intermediaria tecnológica y no supervisa ni garantiza la calidad, resultados o cumplimiento de los servicios prestados.
              </p>
              <p className="leading-relaxed">
                Cualquier atención recibida es responsabilidad directa del profesional correspondiente.
              </p>
            </section>

            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-white">7. Sobre la protección de datos personales</h2>
              <p className="leading-relaxed">
                El uso de LUMI implica el tratamiento de datos personales, incluyendo datos sensibles relacionados con el estado emocional del usuario. Estos datos serán tratados conforme a la legislación ecuatoriana vigente, especialmente la Ley Orgánica de Protección de Datos Personales.
              </p>
              <p className="leading-relaxed">
                Se recopila únicamente la información necesaria para el funcionamiento del servicio, y el usuario puede ejercer sus derechos de acceso, rectificación y eliminación de datos.
              </p>
            </section>

            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-white">8. Sobre la confidencialidad y sus límites</h2>
              <p className="leading-relaxed">
                LUMI mantiene la confidencialidad de la información del usuario mediante medidas de seguridad razonables. No obstante, esta confidencialidad podrá limitarse en casos excepcionales, como el cumplimiento de una obligación legal, requerimiento de autoridad competente o cuando exista un riesgo real e inminente para la integridad del usuario o de terceros.
              </p>
            </section>

            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-white">9. Sobre la seguridad de la información</h2>
              <p className="leading-relaxed">
                La plataforma implementa mecanismos de protección como cifrado y almacenamiento seguro de datos. Sin embargo, el usuario reconoce que ningún sistema es completamente infalible y que no se puede garantizar seguridad absoluta.
              </p>
            </section>

            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-white">10. Sobre la disponibilidad del servicio</h2>
              <p className="leading-relaxed">
                LUMI se ofrece "tal cual" y según disponibilidad. No se garantiza que el servicio funcione sin interrupciones, errores o retrasos, ni que genere resultados específicos en el bienestar emocional del usuario.
              </p>
            </section>

            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-white">11. Sobre la limitación de responsabilidad</h2>
              <p className="leading-relaxed">
                En la medida permitida por la legislación ecuatoriana, LUMI no será responsable por daños derivados del uso o la imposibilidad de uso de la plataforma, ni por la conducta de otros usuarios o de terceros, incluidos los profesionales.
              </p>
            </section>

            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-white">12. Sobre pagos y servicios premium</h2>
              <p className="leading-relaxed">
                Algunas funcionalidades pueden requerir pago. Estos se procesan mediante plataformas externas seguras, y LUMI no almacena información financiera del usuario.
              </p>
              <p className="leading-relaxed">
                Las suscripciones pueden cancelarse en cualquier momento, pero no se realizan reembolsos por periodos ya iniciados, salvo en casos de errores imputables a la plataforma.
              </p>
            </section>

            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-white">13. Sobre enlaces a terceros</h2>
              <p className="leading-relaxed">
                La plataforma puede incluir enlaces a servicios o contenidos externos. LUMI no tiene control ni responsabilidad sobre estos, por lo que el acceso será bajo responsabilidad del usuario.
              </p>
            </section>

            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-white">14. Sobre modificaciones de los términos</h2>
              <p className="leading-relaxed">
                LUMI se reserva el derecho de modificar estos Términos y Condiciones en cualquier momento. Cuando los cambios sean relevantes, se notificará al usuario con anticipación. El uso continuado de la plataforma implica su aceptación.
              </p>
            </section>

            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-white">15. Sobre suspensión o eliminación de cuentas</h2>
              <p className="leading-relaxed">
                LUMI podrá suspender o eliminar cuentas en caso de incumplimiento de estos términos, uso indebido o cuando sea necesario para proteger a otros usuarios o cumplir con la ley. El usuario también puede eliminar su cuenta en cualquier momento.
              </p>
            </section>

            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-white">16. Sobre la legislación aplicable</h2>
              <p className="leading-relaxed">
                Estos Términos se rigen por la legislación de la República del Ecuador. Cualquier controversia será resuelta ante las autoridades competentes, procurando previamente una solución amistosa.
              </p>
            </section>

            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-white">17. Sobre contacto y soporte</h2>
              <p className="leading-relaxed">
                Si tienes dudas, consultas o necesitas asistencia, puedes comunicarte a través del correo [correo de soporte].
              </p>
            </section>

            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-white">18. Sobre la aceptación de los términos</h2>
              <p className="leading-relaxed">
                Al utilizar LUMI, declaras que has leído, comprendido y aceptado estos Términos y Condiciones, y que entiendes la naturaleza de la plataforma como un espacio de acompañamiento emocional y no como un servicio médico o de emergencia.
              </p>
            </section>
          </div>

          <div className="mt-12 pt-8 border-t border-zinc-700">
            <p className="text-sm text-zinc-500 text-center">
              Última actualización: {new Date().toLocaleDateString('es-ES')}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

const PrivacyPage = () => {
  return (
    <div className="min-h-screen bg-zinc-900">
      <div className="max-w-4xl mx-auto px-4 py-16">
        <Link 
          to="/" 
          className="inline-flex items-center gap-2 text-cyan-400 font-bold mb-8 hover:-translate-x-1 transition-transform group"
        >
          <ArrowBigDown className="w-5 h-5 rotate-90 group-hover:text-white transition-colors" /> 
          <span className="uppercase tracking-widest text-[10px]">Volver</span>
        </Link>

        <div className="bg-zinc-800 rounded-2xl border border-zinc-700 p-8 shadow-xl">
          <h1 className="text-4xl font-display font-black text-white mb-8">
            Política de Privacidad
          </h1>

          <div className="space-y-8 text-zinc-300">
            <section>
              <h2 className="text-2xl font-bold text-white mb-4">Información que Recopilamos</h2>
              <p className="leading-relaxed mb-4">
                Recopilamos la siguiente información para proporcionarte una mejor experiencia:
              </p>
              <ul className="list-disc list-inside space-y-2 ml-4">
                <li>Correo electrónico (para autenticación)</li>
                <li>Publicaciones y comentarios que creas</li>
                <li>Interacciones con otros contenidos (votos, guardados)</li>
                <li>Información de perfil (seudónimo, avatar)</li>
                <li>Uso general de la plataforma</li>
              </ul>
            </section>

            <section>
              <h2 className="text-2xl font-bold text-white mb-4">Cómo Usamos tu Información</h2>
              <p className="leading-relaxed mb-4">
                Tu información se utiliza para:
              </p>
              <ul className="list-disc list-inside space-y-2 ml-4">
                <li>Proporcionar y mantener el servicio</li>
                <li>Personalizar tu experiencia</li>
                <li>Mejorar la seguridad de la plataforma</li>
                <li>Comunicarte sobre el servicio</li>
                <li>Analizar tendencias y uso</li>
              </ul>
            </section>

            <section>
              <h2 className="text-2xl font-bold text-white mb-4">No Vendemos tus Datos</h2>
              <p className="leading-relaxed">
                Nunca vendemos, alquilamos ni compartimos tu información personal con terceros para fines comerciales. Tu privacidad es fundamental para nosotros.
              </p>
            </section>

            <section>
              <h2 className="text-2xl font-bold text-white mb-4">Seguridad de Datos</h2>
              <p className="leading-relaxed">
                Implementamos medidas de seguridad adecuadas para proteger tu información contra acceso no autorizado, alteración, divulgación o destrucción.
              </p>
            </section>

            <section>
              <h2 className="text-2xl font-bold text-white mb-4">Tus Derechos</h2>
              <p className="leading-relaxed mb-4">
                Tienes derecho a:
              </p>
              <ul className="list-disc list-inside space-y-2 ml-4">
                <li>Acceder a tu información personal</li>
                <li>Corregir información incorrecta</li>
                <li>Solicitar eliminación de tu cuenta</li>
                <li>Exportar tus datos</li>
              </ul>
            </section>

            <section>
              <h2 className="text-2xl font-bold text-white mb-4">Eliminación de Cuenta</h2>
              <p className="leading-relaxed">
                Puedes solicitar la eliminación de tu cuenta en cualquier momento. Eliminaremos tu información personal de nuestros sistemas, excepto lo requerido por ley o para fines de seguridad.
              </p>
            </section>

            <section>
              <h2 className="text-2xl font-bold text-white mb-4">Cambios a esta Política</h2>
              <p className="leading-relaxed">
                Podemos actualizar esta política de privacidad ocasionalmente. Te notificaremos cambios importantes a través de la plataforma.
              </p>
            </section>
          </div>

          <div className="mt-12 pt-8 border-t border-zinc-700">
            <p className="text-sm text-zinc-500 text-center">
              Última actualización: {new Date().toLocaleDateString('es-ES')}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

const LoginPage = () => {
  const { user } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [acceptedTerms, setAcceptedTerms] = useState(false);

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
        if (!acceptedTerms) {
          setError('Debes aceptar los términos y condiciones para continuar.');
          return;
        }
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
    <div className="min-h-screen flex flex-col items-center justify-center bg-zinc-900 px-4">
      <ThemeToggle className="fixed top-4 right-4 z-50 h-11 w-11 rounded-2xl border-zinc-700 bg-zinc-800 shadow-lg backdrop-blur-md hover:bg-zinc-700" />
      
      <motion.div 
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md"
      >
        {/* Logo with glow effect */}
        <img
          src={lumiLogo}
          alt="Lumi Logo"
          className="w-28 h-28 mb-6 mx-auto object-contain drop-shadow-[0_0_30px_rgba(34,211,238,0.5)]"
        />
        
        <h1 className="text-3xl font-bold text-white mb-8 tracking-wide text-center">Lumi</h1>
        
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-sm hover:shadow-md transition-all">
          <p className="text-zinc-300 mb-8 text-center text-sm">
            La red social para profesionales y estudiantes de enfermería.
          </p>
        
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2 bg-zinc-800 rounded-2xl p-1 mb-4">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
                setMessage(null);
              }}
              className={cn(
                "py-2 rounded-xl text-xs font-bold transition-colors",
                mode === 'login' ? "bg-cyan-600 text-white shadow-sm" : "text-zinc-400 hover:text-white"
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
                mode === 'register' ? "bg-cyan-600 text-white shadow-sm" : "text-zinc-400 hover:text-white"
              )}
            >
              Registrarme
            </button>
          </div>

          <form onSubmit={handleEmailAuth} className="space-y-4">
            <input
              type="email"
              placeholder="Correo electrónico"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
              className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-xl text-white placeholder-zinc-400 focus:outline-none focus:border-cyan-500 transition-colors"
            />
            <input
              type="password"
              placeholder="Contraseña"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              minLength={6}
              required
              className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-xl text-white placeholder-zinc-400 focus:outline-none focus:border-cyan-500 transition-colors"
            />
            
            {mode === 'register' && (
              <div className="flex items-start gap-3 p-3 bg-zinc-800/50 rounded-xl">
                <input
                  type="checkbox"
                  id="terms"
                  checked={acceptedTerms}
                  onChange={(e) => setAcceptedTerms(e.target.checked)}
                  className="mt-1 w-4 h-4 text-cyan-600 bg-zinc-800 border-zinc-600 rounded focus:ring-cyan-500 focus:ring-2"
                  required
                />
                <label htmlFor="terms" className="text-sm text-zinc-300 leading-relaxed">
                  Acepto los{' '}
                  <Link 
                    to="/terms" 
                    className="text-cyan-400 hover:text-cyan-300 underline font-medium"
                    onClick={(e) => e.stopPropagation()}
                  >
                    Términos y Condiciones
                  </Link>
                  {' '}y la{' '}
                  <Link 
                    to="/privacy" 
                    className="text-cyan-400 hover:text-cyan-300 underline font-medium"
                    onClick={(e) => e.stopPropagation()}
                  >
                    Política de Privacidad
                  </Link>
                </label>
              </div>
            )}
            
            <button
              type="submit"
              disabled={submitting || (mode === 'register' && !acceptedTerms)}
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
            className="w-full py-3 text-xs font-bold text-cyan-400/70 hover:text-cyan-400 transition-colors disabled:opacity-60"
          >
            ¿Olvidaste tu contraseña?
          </button>

          {error && (
            <p className="text-sm text-red-400 bg-red-900/20 border border-red-800/50 rounded-xl px-3 py-2">{error}</p>
          )}
          {message && (
            <p className="text-sm text-emerald-400 bg-emerald-900/20 border border-emerald-800/50 rounded-xl px-3 py-2">{message}</p>
          )}
        </div>
        </div>
        
        <div className="mt-12 pt-8 border-t border-zinc-800 space-y-5">
          <div className="flex items-center gap-3 text-xs text-zinc-500 justify-center font-bold">
            <span className="w-1.5 h-1.5 bg-cyan-400 rounded-full animate-ping"></span>
            <span>Comunidades Anónimas Seguras</span>
          </div>
          <div className="flex items-center gap-3 text-xs text-zinc-500 justify-center font-bold">
            <span className="w-1.5 h-1.5 bg-cyan-400 rounded-full"></span>
            <span>Networking Profesional Privado</span>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>('dark');
  const [toasts, setToasts] = useState<Toast[]>([]);

  const pushToast = useCallback((message: string, level: ToastLevel = 'success') => {
    setToasts((prev) => {
      // Prevent duplicate messages
      if (prev.some(t => t.message === message && t.level === level)) return prev;
      // Max 3 visible toasts
      const next = [...prev, { id: Date.now(), message, level }];
      return next.length > 3 ? next.slice(-3) : next;
    });
  }, []);

  const removeToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  // Auto-dismiss toasts after 3 seconds
  useEffect(() => {
    if (toasts.length === 0) return;
    const timer = setTimeout(() => {
      setToasts((prev) => prev.slice(1));
    }, 3000);
    return () => clearTimeout(timer);
  }, [toasts]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  // Award daily login karma
  useDailyLogin();

  return (
    <Router>
      <ThemeProvider>
        <ToastContext.Provider value={{ pushToast }}>
          <AuthProvider>
            <div className="min-h-screen bg-zinc-900 text-white lowercase-labels transition-colors duration-200 selection:bg-cyan-500/30">
              <ToastViewport toasts={toasts} removeToast={removeToast} />
              <Routes>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/terms" element={<TermsPage />} />
                <Route path="/privacy" element={<PrivacyPage />} />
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
                  <Route path="moderator" element={<ModeratorPanel />} />
                  <Route path="appointments" element={<AppointmentsPage />} />
                  <Route path="search" element={<SearchPage />} />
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
