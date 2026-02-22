import { create } from 'zustand';
import { api } from '@/lib/api';

interface User {
  id: string;
  email: string;
  name: string;
  role: string;
  organizationId: string | null;
  phone: string | null;
}

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  setUser: (user: User | null) => void;
}

// Restore persisted auth on init
function getPersistedAuth(): { user: User | null; token: string | null } {
  try {
    const token = localStorage.getItem('driver_token');
    const userJson = localStorage.getItem('driver_user');
    if (token && userJson) {
      const user = JSON.parse(userJson) as User;
      return { user, token };
    }
  } catch {
    // Corrupted localStorage — clear it
    localStorage.removeItem('driver_token');
    localStorage.removeItem('driver_user');
  }
  return { user: null, token: null };
}

const persisted = getPersistedAuth();
if (persisted.token) {
  api.setToken(persisted.token);
}

export const useAuthStore = create<AuthState>((set) => ({
  user: persisted.user,
  isAuthenticated: !!persisted.token,

  login: async (email: string, password: string) => {
    const response = await api.post<{ accessToken: string; user: User }>('/auth/login', {
      email,
      password,
    });
    api.setToken(response.accessToken);
    localStorage.setItem('driver_token', response.accessToken);
    localStorage.setItem('driver_user', JSON.stringify(response.user));
    set({ user: response.user, isAuthenticated: true });
  },

  logout: () => {
    api.setToken(null);
    localStorage.removeItem('driver_token');
    localStorage.removeItem('driver_user');
    set({ user: null, isAuthenticated: false });
  },

  setUser: (user: User | null) => {
    if (user) {
      localStorage.setItem('driver_user', JSON.stringify(user));
    } else {
      localStorage.removeItem('driver_user');
    }
    set({ user, isAuthenticated: !!user });
  },
}));
