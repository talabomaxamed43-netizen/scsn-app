import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User as FirebaseUser } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase.ts';
import { apiFetch } from '../lib/api.ts';
import { Lang, translations, TranslationKey } from '../i18n/translations.ts';

export type UserRole = 'super_admin' | 'photographer' | 'customer' | 'support_admin';

export interface AppUser {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  role: UserRole;
  status: string;
  preferredLang: Lang;
  avatarUrl: string | null;
}

export interface PhotographerTenant {
  id: number;
  userId: number;
  studioName: string;
  slug: string;
  phone: string | null;
  city: string | null;
  country: string | null;
  storageUsedBytes: number;
  storageLimitBytes: number;
  accountStatus: string;
}

interface AuthContextValue {
  firebaseUser: FirebaseUser | null;
  appUser: AppUser | null;
  photographerTenant: PhotographerTenant | null;
  availableTenants: Array<{ id: number; studioName: string; accountStatus: string }>;
  selectedTenantId: number | null;
  setSelectedTenantId: (id: number | null) => void;
  unreadNotifications: number;
  stripeConfigured: boolean;
  loading: boolean;
  authError: string | null;
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (key: TranslationKey) => string;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [appUser, setAppUser] = useState<AppUser | null>(null);
  const [photographerTenant, setPhotographerTenant] = useState<PhotographerTenant | null>(null);
  const [availableTenants, setAvailableTenants] = useState<
    Array<{ id: number; studioName: string; accountStatus: string }>
  >([]);
  const [selectedTenantId, setSelectedTenantId] = useState<number | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [stripeConfigured, setStripeConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [lang, setLangState] = useState<Lang>('en');

  const fetchProfile = useCallback(async (tenantOverride?: number | null) => {
    try {
      setAuthError(null);
      const data = await apiFetch('/api/me', {
        tenantId: tenantOverride ?? selectedTenantId,
      });
      setAppUser(data.user);
      setPhotographerTenant(data.photographerTenant);
      setAvailableTenants(data.availableTenants || []);
      setUnreadNotifications(data.unreadNotifications || 0);
      setStripeConfigured(Boolean(data.stripeConfigured));
      if (data.user?.preferredLang === 'so' || data.user?.preferredLang === 'en') {
        setLangState(data.user.preferredLang);
      }
      if (!selectedTenantId && data.photographerTenant?.id) {
        setSelectedTenantId(data.photographerTenant.id);
      }
    } catch (err: any) {
      setAuthError(err.message || 'Failed to authenticate session.');
    }
  }, [selectedTenantId]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (fbUser) {
        await fetchProfile();
      } else {
        setAppUser(null);
        setPhotographerTenant(null);
        setAvailableTenants([]);
      }
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const handleSetSelectedTenantId = useCallback(
    async (id: number | null) => {
      setSelectedTenantId(id);
      if (auth.currentUser) {
        await fetchProfile(id);
      }
    },
    [fetchProfile]
  );

  const setLang = useCallback(
    async (newLang: Lang) => {
      setLangState(newLang);
      if (auth.currentUser) {
        try {
          await apiFetch('/api/me/preferences', {
            method: 'PATCH',
            body: JSON.stringify({ preferredLang: newLang }),
          });
        } catch {
          // Ignore silent preference sync error
        }
      }
    },
    []
  );

  const t = useCallback(
    (key: TranslationKey): string => {
      return translations[lang][key] || translations.en[key] || key;
    },
    [lang]
  );

  const loginWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err: any) {
      setAuthError(err.message || 'Google sign-in failed.');
    }
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth);
    setAppUser(null);
    setPhotographerTenant(null);
    setSelectedTenantId(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        appUser,
        photographerTenant,
        availableTenants,
        selectedTenantId,
        setSelectedTenantId: handleSetSelectedTenantId,
        unreadNotifications,
        stripeConfigured,
        loading,
        authError,
        lang,
        setLang,
        t,
        loginWithGoogle,
        logout,
        refreshProfile: () => fetchProfile(),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
