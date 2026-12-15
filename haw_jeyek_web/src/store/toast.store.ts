import { create } from 'zustand';

export type ToastKind = 'success' | 'error';

export interface ToastMessage {
  id: number;
  message: string;
  kind: ToastKind;
}

interface ToastState {
  toasts: ToastMessage[];
  show: (message: string, kind?: ToastKind) => void;
  dismiss: (id: number) => void;
}

let nextToastId = 0;

export const useToastStore = create<ToastState>((set) => ({
  toasts: [],
  show: (message, kind = 'success') => {
    nextToastId += 1;
    set((state) => ({
      toasts: [...state.toasts, { id: nextToastId, message, kind }],
    }));
  },
  dismiss: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((toast) => toast.id !== id),
    })),
}));
