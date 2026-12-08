import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from 'react';
import type { Profile } from '@/lib/types';
import { auth, profiles, getToken, setToken, clearToken, subscribeToRealtime } from '@/lib/api';

const AUTH_KEY = 'facetoface_auth';

type AuthContextType = {
  session: { token: string } | null;
  user: { id: string; phone: string | null } | null;
  profile: Profile | null;
  loading: boolean;
  isAuthenticated: boolean;
  isDemo: boolean;
  signUp: (data: {
    display_name: string;
    phone: string;
    password: string;
    account_type: 'adult' | 'youth';
    youth_details?: { birth_date: string; guardian_name: string; guardian_phone: string };
    is_private: boolean;
    official_id_type: string;
    official_id_number: string;
    official_id_photo: string;
  }) => Promise<{ error: string | null }>;
  signIn: (phone: string, password: string) => Promise<{ error: string | null }>;
  resetPassword: (phone: string) => Promise<{ error: string | null }>;
  demoLogin: (displayName?: string) => void;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updatePresence: (isActive: boolean) => Promise<void>;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<{ token: string } | null>(null);
  const [user, setUser] = useState<{ id: string; phone: string | null } | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => localStorage.getItem(AUTH_KEY) === 'true');
  const [isDemo, setIsDemo] = useState<boolean>(() => localStorage.getItem('facetoface_demo') === 'true');

  const fetchProfile = useCallback(async (userId: string) => {
    const { data, error } = await profiles.get(userId);
    if (error || !data) {
      console.error('Error fetching profile:', error);
      return;
    }
    if (data.profile) setProfile(data.profile as Profile);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (user) await fetchProfile(user.id);
  }, [user, fetchProfile]);

  const updatePresence = useCallback(async (isActive: boolean) => {
    if (!user) return;
    await profiles.updatePresence(isActive);
  }, [user]);

  useEffect(() => {
    const storedDemo = localStorage.getItem('facetoface_demo') === 'true';
    if (storedDemo) {
      const name = localStorage.getItem('facetoface_demo_name') || 'Usuario Demo';
      demoLogin(name);
      return;
    }

    const token = getToken();
    if (token) {
      (async () => {
        const { data, error } = await auth.verify();
        if (error || !data?.user) {
          clearToken();
          setIsAuthenticated(false);
          localStorage.removeItem(AUTH_KEY);
          setLoading(false);
          return;
        }
        setSession({ token });
        setUser(data.user);
        setIsAuthenticated(true);
        localStorage.setItem(AUTH_KEY, 'true');
        if (data.profile) setProfile(data.profile as Profile);
        else await fetchProfile(data.user.id);
        await profiles.updatePresence(true);
        setLoading(false);
      })();
    } else {
      setIsAuthenticated(false);
      localStorage.removeItem(AUTH_KEY);
      setLoading(false);
    }
  }, [fetchProfile]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) updatePresence(false);
      else updatePresence(true);
    };
    const handleBeforeUnload = () => updatePresence(false);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [updatePresence]);

  useEffect(() => {
    if (!user) return;
    const interval = setInterval(() => {
      if (!document.hidden) updatePresence(true);
    }, 30000);
    return () => clearInterval(interval);
  }, [user, updatePresence]);

  const signUp = async (data: {
    display_name: string;
    phone: string;
    password: string;
    account_type: 'adult' | 'youth';
    youth_details?: { birth_date: string; guardian_name: string; guardian_phone: string };
    is_private: boolean;
    official_id_type: string;
    official_id_number: string;
    official_id_photo: string;
  }) => {
    const { data: result, error: apiError } = await auth.signUp(data);
    if (apiError) return { error: apiError };
    if (result?.token) {
      setToken(result.token);
      setSession({ token: result.token });
      setUser(result.user);
      setIsAuthenticated(true);
      localStorage.setItem(AUTH_KEY, 'true');
      await fetchProfile(result.user.id);
    }
    return { error: null };
  };

  const signIn = async (phone: string, password: string) => {
    const { data: result, error: apiError } = await auth.signIn(phone, password);
    if (apiError) return { error: apiError };
    if (result?.token) {
      setToken(result.token);
      setSession({ token: result.token });
      setUser(result.user);
      setIsAuthenticated(true);
      localStorage.setItem(AUTH_KEY, 'true');
      await fetchProfile(result.user.id);
      await profiles.updatePresence(true);
    }
    return { error: null };
  };

  const resetPassword = async (phone: string) => {
    const { error } = await auth.resetPassword(phone);
    if (error) return { error };
    return { error: null };
  };

  const demoLogin = (displayName?: string) => {
    const name = displayName?.trim() || 'Usuario Demo';
    const mockUser = {
      id: 'demo-user-id',
      phone: null,
    };
    const mockProfile: Profile = {
      id: 'demo-user-id',
      display_name: name,
      avatar_url: '',
      cover_url: '',
      bio: 'Esta es una cuenta de demostración para probar la navegación.',
      phone: '',
      account_type: 'adult',
      is_active: true,
      is_admin: false,
      is_verified_merchant: false,
      verified_at: null,
      is_private: false,
      last_seen: new Date().toISOString(),
      created_at: new Date().toISOString(),
    };
    setUser(mockUser);
    setProfile(mockProfile);
    setIsDemo(true);
    setIsAuthenticated(true);
    localStorage.setItem(AUTH_KEY, 'true');
    localStorage.setItem('facetoface_demo', 'true');
    localStorage.setItem('facetoface_demo_name', name);
    setLoading(false);
  };

  const signOut = async () => {
    await updatePresence(false);
    clearToken();
    localStorage.removeItem(AUTH_KEY);
    localStorage.removeItem('facetoface_demo');
    localStorage.removeItem('facetoface_demo_name');
    setIsAuthenticated(false);
    setIsDemo(false);
    setUser(null);
    setProfile(null);
    setSession(null);
  };

  return (
    <AuthContext.Provider value={{ session, user, profile, loading, isAuthenticated, isDemo, signUp, signIn, resetPassword, demoLogin, signOut, refreshProfile, updatePresence }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
