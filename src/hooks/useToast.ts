import React, { useContext } from 'react';

type ToastLevel = 'success' | 'error';
type Toast = { id: number; message: string; level: ToastLevel };
type ToastContextType = { pushToast: (message: string, level?: ToastLevel) => void };

const ToastContext = React.createContext<ToastContextType>({ pushToast: () => {} });

export const useToast = () => useContext(ToastContext);
export { ToastContext };
export type { ToastLevel, Toast, ToastContextType };
