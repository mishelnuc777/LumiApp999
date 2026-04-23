import React, { useState, useEffect } from 'react';
import { collection, addDoc, query, where, orderBy, onSnapshot, deleteDoc, doc, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { usePremium } from '../hooks/usePremium';
import { addKarma, KARMA_RULES } from '../utils/karma';
import { motion, AnimatePresence } from 'motion/react';
import { Calendar, Clock, User, Trash2, Star, Copy, CheckCircle } from 'lucide-react';

// Hospital list for realistic assignment
const hospitals = [
  "Seattle Grace Hospital",
  "Grey Sloan Memorial",
  "Sacred Heart Hospital",
  "Princeton-Plainsboro",
  "County General Hospital",
  "St. Jude Medical Center",
  "Mayo Clinic",
  "Johns Hopkins Hospital",
  "Cleveland Clinic",
  "Massachusetts General"
];

// Generate random voucher code
const generateVoucher = () => {
  return "LUMI-" + Math.random().toString(36).substring(2, 8).toUpperCase();
};

// Pick random hospital
const getRandomHospital = () => {
  return hospitals[Math.floor(Math.random() * hospitals.length)];
};

interface Appointment {
  id: string;
  userId: string;
  date: string;
  time: string;
  type: 'psychological' | 'medical';
  hospital: string;
  location: string;
  voucherCode: string;
  createdAt: any;
}

const AppointmentsPage: React.FC = () => {
  const { user } = useAuth();
  const { pushToast } = useToast();
  const { isPremium } = usePremium();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [type, setType] = useState<'psychological' | 'medical'>('psychological');
  const [showConfirmationModal, setShowConfirmationModal] = useState(false);
  const [confirmedAppointment, setConfirmedAppointment] = useState<Appointment | null>(null);
  const [copiedVoucher, setCopiedVoucher] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;

    const q = query(
      collection(db, 'appointments'),
      where('userId', '==', user?.uid),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const appointmentsData: Appointment[] = [];
      snapshot.forEach((doc) => {
        appointmentsData.push({
          id: doc.id,
          ...doc.data()
        } as Appointment);
      });
      setAppointments(appointmentsData);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !date || !time) return;

    setSubmitting(true);
    try {
      // Generate appointment details
      const hospital = getRandomHospital();
      const location = "Quito, Ecuador";
      const voucherCode = generateVoucher();

      const docRef = await addDoc(collection(db, 'appointments'), {
        userId: user?.uid,
        date,
        time,
        type,
        hospital,
        location,
        voucherCode,
        createdAt: serverTimestamp()
      });

      // Get the created appointment with ID
      const newAppointment: Appointment = {
        id: docRef.id,
        userId: user?.uid,
        date,
        time,
        type,
        hospital,
        location,
        voucherCode,
        createdAt: new Date()
      };

      // Add karma reward for creating appointment with error handling
      try {
        await addKarma(user?.uid, KARMA_RULES.CREATE_APPOINTMENT);
      } catch (error) {
        console.error('Karma error:', error);
      }

      // Clear form
      setDate('');
      setTime('');
      setType('psychological');

      // Show confirmation modal
      setConfirmedAppointment(newAppointment);
      setShowConfirmationModal(true);
    } catch (error) {
      pushToast('Error al agendar cita', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('¿Eliminar esta cita?')) return;
    
    try {
      await deleteDoc(doc(db, 'appointments', id));
      pushToast('Cita eliminada');
    } catch (error) {
      pushToast('Error al eliminar cita', 'error');
    }
  };

  const handleCopyVoucher = async (voucherCode: string) => {
    try {
      await navigator.clipboard.writeText(voucherCode);
      setCopiedVoucher(voucherCode);
      pushToast('Voucher copied to clipboard');
      
      // Reset copied state after 2 seconds
      setTimeout(() => setCopiedVoucher(null), 2000);
    } catch (error) {
      pushToast('Failed to copy voucher', 'error');
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('es-ES', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  };

  const getTypeLabel = (type: 'psychological' | 'medical') => {
    return type === 'psychological' ? 'Psicológica' : 'Médica';
  };

  const getTypeColor = (type: 'psychological' | 'medical') => {
    return type === 'psychological' ? 'text-cyan-400' : 'text-green-400';
  };

  if (!user) {
    return (
      <div className="min-h-screen bg-zinc-900 flex items-center justify-center">
        <div className="text-zinc-400">Inicia sesión para ver tus citas</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-900">
      <div className="max-w-4xl mx-auto px-4 py-8">
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-2">
            <Calendar className="w-8 h-8 text-cyan-400" />
            <h1 className="text-3xl font-display font-extrabold text-white">Mis Citas</h1>
          </div>
          <p className="text-zinc-400">Agenda tus sesiones de apoyo</p>
        </div>

        {/* Premium hint */}
        <div className="mb-6 bg-gradient-to-r from-amber-600/20 to-orange-600/20 border border-amber-600/30 rounded-2xl p-4">
          <div className="flex items-center gap-3">
            <Star className="w-5 h-5 text-amber-400" />
            <p className="text-amber-400 text-sm">
              {isPremium ? 'You have priority scheduling' : 'Los usuarios premium obtienen programación prioritaria'}
            </p>
          </div>
        </div>

        {/* Appointment Form */}
        <div className="bg-zinc-800 rounded-2xl border border-zinc-700 p-6 mb-8">
          <h2 className="text-xl font-bold text-white mb-6">Agendar Nueva Cita</h2>
          
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-zinc-300 mb-2">
                <Calendar className="inline w-4 h-4 mr-2" />
                Fecha
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                min={new Date().toISOString().split('T')[0]}
                className="w-full px-4 py-3 bg-zinc-900 border border-zinc-700 rounded-xl text-white focus:border-cyan-400 focus:outline-none transition-colors"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-zinc-300 mb-2">
                <Clock className="inline w-4 h-4 mr-2" />
                Hora
              </label>
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="w-full px-4 py-3 bg-zinc-900 border border-zinc-700 rounded-xl text-white focus:border-cyan-400 focus:outline-none transition-colors"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-zinc-300 mb-2">
                <User className="inline w-4 h-4 mr-2" />
                Tipo de Cita
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as 'psychological' | 'medical')}
                className="w-full px-4 py-3 bg-zinc-900 border border-zinc-700 rounded-xl text-white focus:border-cyan-400 focus:outline-none transition-colors"
              >
                <option value="psychological">Psicológica</option>
                <option value="medical">Médica</option>
              </select>
            </div>

            <button
              type="submit"
              disabled={submitting || !date || !time}
              className="w-full px-6 py-3 bg-cyan-600 text-white rounded-xl font-bold hover:bg-cyan-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {submitting ? 'Scheduling...' : 'Schedule Appointment'}
            </button>
          </form>
        </div>

        {/* Appointments List */}
        <div>
          <h2 className="text-xl font-bold text-white mb-6">Tus Citas Agendadas</h2>
          
          {loading ? (
            <div className="space-y-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="bg-zinc-800 rounded-2xl border border-zinc-700 p-6 animate-pulse">
                  <div className="h-4 bg-zinc-700 rounded mb-3" />
                  <div className="h-3 bg-zinc-700 rounded w-3/4 mb-2" />
                  <div className="h-3 bg-zinc-700 rounded w-1/2" />
                </div>
              ))}
            </div>
          ) : appointments.length === 0 ? (
            <div className="text-center py-20">
              <Calendar className="w-16 h-16 text-zinc-700 mx-auto mb-4" />
              <h3 className="text-xl font-bold text-zinc-400 mb-2">No tienes citas agendadas</h3>
              <p className="text-zinc-500">Agenda tu primera cita usando el formulario</p>
            </div>
          ) : (
            <div className="space-y-4">
              <AnimatePresence>
                {appointments.map((appointment) => (
                  <motion.div
                    key={appointment.id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -20 }}
                    className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4"
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-2">
                          <span className={`text-sm font-bold uppercase tracking-wider ${getTypeColor(appointment.type)}`}>
                            {getTypeLabel(appointment.type)}
                          </span>
                        </div>
                        
                        <div className="space-y-2">
                          <div className="flex items-center gap-2 text-zinc-300">
                            <Calendar className="w-4 h-4" />
                            <span>{formatDate(appointment.date)}</span>
                          </div>
                          
                          <div className="flex items-center gap-2 text-zinc-300">
                            <Clock className="w-4 h-4" />
                            <span>{appointment.time}</span>
                          </div>
                          
                          <div className="flex items-center gap-2 text-zinc-300">
                            <User className="w-4 h-4" />
                            <span>{appointment.hospital}</span>
                          </div>
                          
                          <div className="flex items-center gap-2 text-zinc-300">
                            <span className="text-xs">📍</span>
                            <span className="text-sm">{appointment.location}</span>
                          </div>
                          
                          <div className="flex items-center gap-2">
                            <span className="text-cyan-400 text-xs font-mono">{appointment.voucherCode}</span>
                            <button
                              onClick={() => handleCopyVoucher(appointment.voucherCode)}
                              className="text-cyan-400 hover:text-cyan-300 transition-colors"
                            >
                              {copiedVoucher === appointment.voucherCode ? (
                                <CheckCircle className="w-4 h-4" />
                              ) : (
                                <Copy className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                      
                      <button
                        onClick={() => handleDelete(appointment.id)}
                        className="p-2 text-zinc-400 hover:text-red-400 hover:bg-zinc-800 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          )}
        </div>
      </div>
      
      {/* Confirmation Modal */}
      <AnimatePresence>
        {showConfirmationModal && confirmedAppointment && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-60 flex items-center justify-center bg-black/50 backdrop-blur-sm"
            onClick={() => setShowConfirmationModal(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-md mx-4 bg-zinc-900 rounded-2xl border border-zinc-700 p-6 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="text-center mb-6">
                <div className="w-16 h-16 bg-green-600/20 rounded-full flex items-center justify-center mx-auto mb-4">
                  <CheckCircle className="w-8 h-8 text-green-400" />
                </div>
                <h2 className="text-2xl font-display font-extrabold text-white mb-2">
                  Appointment Confirmed
                </h2>
                <p className="text-zinc-400">
                  Your appointment has been scheduled successfully.
                </p>
              </div>

              <div className="bg-zinc-800 rounded-xl p-4 mb-6">
                <div className="space-y-3 text-sm">
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Hospital:</span>
                    <span className="text-white font-medium">{confirmedAppointment.hospital}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Location:</span>
                    <span className="text-white font-medium">{confirmedAppointment.location}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Date:</span>
                    <span className="text-white font-medium">{formatDate(confirmedAppointment.date)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Time:</span>
                    <span className="text-white font-medium">{confirmedAppointment.time}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Type:</span>
                    <span className={`font-medium ${getTypeColor(confirmedAppointment.type)}`}>
                      {getTypeLabel(confirmedAppointment.type)}
                    </span>
                  </div>
                  <div className="pt-3 border-t border-zinc-700">
                    <div className="flex items-center justify-between">
                      <span className="text-zinc-400">Voucher Code:</span>
                      <div className="flex items-center gap-2">
                        <span className="text-cyan-400 font-mono font-bold">
                          {confirmedAppointment.voucherCode}
                        </span>
                        <button
                          onClick={() => handleCopyVoucher(confirmedAppointment.voucherCode)}
                          className="text-cyan-400 hover:text-cyan-300 transition-colors"
                        >
                          {copiedVoucher === confirmedAppointment.voucherCode ? (
                            <CheckCircle className="w-4 h-4" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <button
                  onClick={() => setShowConfirmationModal(false)}
                  className="w-full px-4 py-3 bg-cyan-600 text-white rounded-xl font-bold hover:bg-cyan-700 transition-colors"
                >
                  Got it
                </button>
                
                <button
                  onClick={() => setShowConfirmationModal(false)}
                  className="w-full px-4 py-3 bg-zinc-800 text-zinc-400 rounded-xl font-bold hover:bg-zinc-700 transition-colors"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default AppointmentsPage;
