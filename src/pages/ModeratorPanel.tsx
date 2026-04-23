import React, { useState, useEffect } from 'react';
import { collection, query, where, orderBy, onSnapshot, doc, getDoc, deleteDoc, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useUserRole } from '../hooks/useUserRole';
import { useToast } from '../hooks/useToast';
import { motion, AnimatePresence } from 'motion/react';
import { ShieldCheck, Trash2, Check, X, AlertCircle, Clock, User } from 'lucide-react';

interface Report {
  id: string;
  postId: string;
  reason: string;
  reportedBy: string;
  createdAt: any;
  status: 'pending' | 'resolved';
  post?: {
    id: string;
    title: string;
    content: string;
    authorPseudonym: string;
    authorId: string;
  };
}

const ModeratorPanel: React.FC = () => {
  const { isModerator, loading: roleLoading } = useUserRole();
  const { pushToast } = useToast();
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  useEffect(() => {
    if (!isModerator) return;

    const q = query(
      collection(db, 'reports'),
      where('status', '==', 'pending'),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, async (snapshot) => {
      const reportsData: Report[] = [];
      
      for (const docSnapshot of snapshot.docs) {
        const reportData = docSnapshot.data() as Omit<Report, 'id' | 'post'>;
        
        // Fetch post details
        let post = undefined;
        try {
          const postDoc = await getDoc(doc(db, 'posts', reportData.postId));
          if (postDoc.exists()) {
            post = {
              id: postDoc.id,
              ...postDoc.data()
            } as Report['post'];
          }
        } catch (error) {
          console.error('Error fetching post:', error);
        }

        reportsData.push({
          id: docSnapshot.id,
          ...reportData,
          post,
        });
      }
      
      setReports(reportsData);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [isModerator]);

  const handleDeletePost = async (report: Report) => {
    if (!report.post) return;
    
    setActionLoading(report.id);
    try {
      await deleteDoc(doc(db, 'posts', report.post.id));
      await updateDoc(doc(db, 'reports', report.id), { status: 'resolved' });
      pushToast('Publicación eliminada y reporte resuelto');
    } catch (error) {
      pushToast('Error al eliminar publicación', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const handleResolveReport = async (reportId: string, keepPost: boolean = false) => {
    setActionLoading(reportId);
    try {
      await updateDoc(doc(db, 'reports', reportId), { status: 'resolved' });
      pushToast(keepPost ? 'Reporte descartado' : 'Reporte resuelto');
    } catch (error) {
      pushToast('Error al resolver reporte', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const handleBanUser = async (userId: string) => {
    if (!window.confirm('Ban this user permanently?')) return;
    
    setActionLoading(`ban-${userId}`);
    try {
      await updateDoc(doc(db, 'users', userId), { status: 'banned' });
      pushToast('Usuario baneado permanentemente');
    } catch (error) {
      pushToast('Error al banear usuario', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const handleSuspendUser = async (userId: string) => {
    if (!window.confirm('Suspend this user?')) return;
    
    setActionLoading(`suspend-${userId}`);
    try {
      await updateDoc(doc(db, 'users', userId), { status: 'suspended' });
      pushToast('Usuario suspendido');
    } catch (error) {
      pushToast('Error al suspender usuario', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  if (roleLoading) {
    return (
      <div className="min-h-screen bg-zinc-900 flex items-center justify-center">
        <div className="text-zinc-400">Cargando...</div>
      </div>
    );
  }

  if (!isModerator) {
    return (
      <div className="min-h-screen bg-zinc-900 flex items-center justify-center">
        <div className="text-center">
          <ShieldCheck className="w-16 h-16 text-zinc-700 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-zinc-400 mb-2">Acceso Restringido</h2>
          <p className="text-zinc-500">Esta página está disponible solo para moderadores</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-900">
      <div className="max-w-6xl mx-auto px-4 py-8">
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-2">
            <ShieldCheck className="w-8 h-8 text-cyan-400" />
            <h1 className="text-3xl font-display font-extrabold text-white">Panel de Moderación</h1>
          </div>
          <p className="text-zinc-400">Revisa y gestiona los reportes de la comunidad</p>
        </div>

        <div className="mb-6">
          <div className="flex items-center gap-4 text-sm">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-orange-400" />
              <span className="text-zinc-300">{reports.length} reportes pendientes</span>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="space-y-4">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="bg-zinc-800 rounded-2xl border border-zinc-700 p-6 animate-pulse">
                <div className="h-4 bg-zinc-700 rounded mb-3" />
                <div className="h-3 bg-zinc-700 rounded w-3/4 mb-2" />
                <div className="h-3 bg-zinc-700 rounded w-1/2" />
              </div>
            ))}
          </div>
        ) : reports.length === 0 ? (
          <div className="text-center py-20">
            <ShieldCheck className="w-16 h-16 text-zinc-700 mx-auto mb-4" />
            <h3 className="text-xl font-bold text-zinc-400 mb-2">No hay reportes pendientes</h3>
            <p className="text-zinc-500">La comunidad está tranquila por ahora</p>
          </div>
        ) : (
          <div className="space-y-4">
            <AnimatePresence>
              {reports.map((report) => (
                <motion.div
                  key={report.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -20 }}
                  className="bg-zinc-800 rounded-2xl border border-zinc-700 p-6"
                >
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-2">
                        <AlertCircle className="w-4 h-4 text-orange-400" />
                        <span className="text-sm font-bold text-orange-400 uppercase tracking-wider">
                          {report.reason}
                        </span>
                      </div>
                      
                      {report.post && (
                        <div className="mb-3">
                          <h4 className="text-white font-bold mb-1">{report.post.title}</h4>
                          <p className="text-zinc-400 text-sm line-clamp-2">{report.post.content}</p>
                          <p className="text-zinc-500 text-xs mt-1">
                            Por: {report.post.authorPseudonym}
                          </p>
                        </div>
                      )}
                      
                      <div className="flex items-center gap-2 text-xs text-zinc-500">
                        <Clock className="w-3 h-3" />
                        <span>
                          {new Date(report.createdAt?.toDate?.() || report.createdAt).toLocaleDateString('es-ES', {
                            day: 'numeric',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                        </span>
                      </div>
                    </div>
                  </div>

                  {report.post && (
                    <div className="mb-4 p-3 bg-zinc-900/50 rounded-xl border border-zinc-700">
                      <div className="flex items-center gap-2 mb-2">
                        <User className="w-4 h-4 text-zinc-400" />
                        <span className="text-xs font-bold text-zinc-400 uppercase tracking-wider">
                          👤 User Moderation Actions
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleBanUser(report.post.authorId)}
                          disabled={actionLoading === `ban-${report.post.authorId}`}
                          className="flex items-center gap-1 px-2 py-1 text-xs text-red-400 hover:text-red-300 hover:bg-zinc-800 rounded transition-colors disabled:opacity-50"
                        >
                          🔴 Ban User
                        </button>
                        <button
                          onClick={() => handleSuspendUser(report.post.authorId)}
                          disabled={actionLoading === `suspend-${report.post.authorId}`}
                          className="flex items-center gap-1 px-2 py-1 text-xs text-yellow-400 hover:text-yellow-300 hover:bg-zinc-800 rounded transition-colors disabled:opacity-50"
                        >
                          🟡 Suspend User
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex items-center gap-3 pt-4 border-t border-zinc-700">
                    <button
                      onClick={() => handleDeletePost(report)}
                      disabled={actionLoading === report.id || !report.post}
                      className="flex items-center gap-2 px-3 py-2 bg-red-600 text-white rounded-lg text-sm font-bold hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                      {actionLoading === report.id ? 'Eliminando...' : 'Eliminar Post'}
                    </button>
                    
                    <button
                      onClick={() => handleResolveReport(report.id, true)}
                      disabled={actionLoading === report.id}
                      className="flex items-center gap-2 px-3 py-2 bg-zinc-700 text-white rounded-lg text-sm font-bold hover:bg-zinc-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                      <X className="w-4 h-4" />
                      Descartar
                    </button>
                    
                    <button
                      onClick={() => handleResolveReport(report.id)}
                      disabled={actionLoading === report.id}
                      className="flex items-center gap-2 px-3 py-2 bg-green-600 text-white rounded-lg text-sm font-bold hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                      <Check className="w-4 h-4" />
                      Resolver
                    </button>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>
    </div>
  );
};

export default ModeratorPanel;
