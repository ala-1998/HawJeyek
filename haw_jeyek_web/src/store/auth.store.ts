import { create } from 'zustand';

export interface AuthUser {
  _id?: string;
  id?: string;
  name: string;
  email: string;
  phone?: string | null;
  role: string;
  avatar?: string;
  size?: 'S' | 'M' | 'L' | 'XL' | 'XXL';
}

interface AuthState {
  token: string | null;
  user: AuthUser | null;
  isAuthenticated: boolean;
  login: (token: string, user: AuthUser) => void;
  updateUser: (user: Partial<AuthUser>) => void;
  logout: () => void;
}

function isAuthUser(value: unknown): value is AuthUser {
  if (typeof value !== 'object' || value === null) return false;

  const user = value as Record<string, unknown>;
  return (
    typeof user.name === 'string' &&
    typeof user.email === 'string' &&
    (typeof user.phone === 'string' ||
      user.phone === null ||
      user.phone === undefined) &&
    typeof user.role === 'string'
  );
}

function readStoredUser(): AuthUser | null {
  const storedUser = localStorage.getItem('client_user');
  if (!storedUser) return null;

  try {
    const user: unknown = JSON.parse(storedUser);
    if (isAuthUser(user)) return user;
  } catch (error) {
    console.error('Impossible de lire les informations utilisateur enregistrées.', error);
  }

  localStorage.removeItem('client_user');
  return null;
}

const storedToken = localStorage.getItem('client_token');

export const useAuthStore = create<AuthState>((set) => ({
  token: storedToken,
  user: readStoredUser(),
  isAuthenticated: Boolean(storedToken),
  login: (token, user) => {
    localStorage.setItem('client_token', token);
    localStorage.setItem('client_user', JSON.stringify(user));
    set({ token, user, isAuthenticated: true });
  },
  updateUser: (updates) => {
    set((state) => {
      if (!state.user) return state;
      const user = { ...state.user, ...updates };
      localStorage.setItem('client_user', JSON.stringify(user));
      return { user };
    });
  },
  logout: () => {
    localStorage.removeItem('client_token');
    localStorage.removeItem('client_user');
    set({ token: null, user: null, isAuthenticated: false });
  },
}));
