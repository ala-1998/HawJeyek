import { create } from 'zustand';
import { me } from '../api/auth.api';
import type { User } from '../api/types';

interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isInitializing: boolean;
  initialize: () => Promise<void>;
  login: (user: User, token: string) => void;
  logout: () => void;
}

function isAdminUser(value: unknown): value is User {
  if (typeof value !== 'object' || value === null) return false;

  const user = value as Record<string, unknown>;
  return (
    typeof user._id === 'string' &&
    typeof user.name === 'string' &&
    typeof user.email === 'string' &&
    typeof user.phone === 'string' &&
    user.role === 'admin' &&
    typeof user.createdAt === 'string'
  );
}

function readStoredUser(): User | null {
  const storedUser = localStorage.getItem('admin_user');
  if (!storedUser) return null;

  try {
    const user: unknown = JSON.parse(storedUser);
    if (isAdminUser(user)) return user;
  } catch (error) {
    console.error('Impossible de lire la session administrateur enregistrée.', error);
  }

  localStorage.removeItem('admin_user');
  return null;
}

const storedToken = localStorage.getItem('admin_token');
const storedUser = readStoredUser();
let initializationPromise: Promise<void> | null = null;

export const useAuthStore = create<AuthState>((set, get) => ({
  user: storedUser,
  token: storedToken,
  isAuthenticated: Boolean(storedToken && storedUser),
  isInitializing: true,
  initialize: () => {
    if (initializationPromise) return initializationPromise;

    initializationPromise = (async () => {
      const { token, user } = get();

      if (!token) {
        set({ isAuthenticated: false, isInitializing: false });
        return;
      }

      if (user) {
        set({
          isAuthenticated: user.role === 'admin',
          isInitializing: false,
        });
        return;
      }

      try {
        const restoredUser = await me();
        if (get().token !== token || !get().isInitializing) return;

        if (restoredUser.role !== 'admin') {
          get().logout();
          return;
        }

        localStorage.setItem('admin_user', JSON.stringify(restoredUser));
        set({
          user: restoredUser,
          isAuthenticated: true,
          isInitializing: false,
        });
      } catch (error) {
        console.error('Impossible de restaurer la session administrateur.', error);
        if (get().token === token) {
          set({
            user: null,
            isAuthenticated: false,
            isInitializing: false,
          });
        }
      }
    })().finally(() => {
      initializationPromise = null;
    });

    return initializationPromise;
  },
  login: (user, token) => {
    localStorage.setItem('admin_user', JSON.stringify(user));
    localStorage.setItem('admin_token', token);
    set({
      user,
      token,
      isAuthenticated: user.role === 'admin',
      isInitializing: false,
    });
  },
  logout: () => {
    localStorage.removeItem('admin_user');
    localStorage.removeItem('admin_token');
    set({
      user: null,
      token: null,
      isAuthenticated: false,
      isInitializing: false,
    });
  },
}));