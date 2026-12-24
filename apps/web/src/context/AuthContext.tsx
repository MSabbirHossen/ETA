"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  type ReactNode,
} from 'react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  signOut as firebaseSignOut,
  sendPasswordResetEmail,
  sendEmailVerification,
  updateProfile as updateFirebaseProfile,
  type User as FirebaseUser,
} from 'firebase/auth';
import { auth } from '../lib/firebase';
import { apiClient, ApiClientError } from '../lib/api-client';
import {
  UserRole,
  UserStatus,
  Permission,
  type IUser,
  type UpdateProfileDto,
  type AuthMeResponseData,
} from '@eta/types';
import { getPermissionsForRole } from '@eta/config';
import { toValidObjectId } from '@eta/utils';
import { describeAuthError } from '../lib/auth-errors';
import { clearSavedLessons } from '../lib/saved-lessons';

export type AuthStatus = 'loading' | 'unauthenticated' | 'authenticated' | 'error';

export interface AuthContextType {
  user: IUser | null;
  firebaseUser: FirebaseUser | null;
  activeRole: UserRole;
  permissions: Permission[];
  status: AuthStatus;
  errorMessage: string | null;
  login: (email: string, pass: string) => Promise<void>;
  signup: (name: string, email: string, pass: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  /** True when the signed-in person still has to open the link in their email */
  needsEmailVerification: boolean;
  sendVerificationEmail: () => Promise<void>;
  /** Checks again after the link was opened; resolves to whether it worked */
  confirmEmailVerified: () => Promise<boolean>;
  switchRole: (role: UserRole) => Promise<void>;
  updateProfile: (dto: UpdateProfileDto) => Promise<void>;
  hasPermission: (permission: Permission) => boolean;
  hasRole: (role: UserRole) => boolean;
  getIdToken: () => Promise<string | null>;
  refreshProfile: () => Promise<void>;
}

declare global {
  interface Window {
    __ETA_TEST_AUTH__?: {
      user: IUser;
      permissions: Permission[];
    };
  }
}

/** Lets browser tests sign in without Firebase. Never true in a production build. */
const isE2EAuthAllowed =
  process.env.NODE_ENV !== 'production' &&
  process.env.NEXT_PUBLIC_ENABLE_E2E_AUTH === 'true';

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [needsEmailVerification, setNeedsEmailVerification] = useState(false);
  const [user, setUser] = useState<IUser | null>(null);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const activeRole: UserRole = user?.activeRole ?? UserRole.VISITOR;

  /**
   * Syncs the authenticated Firebase user with the MongoDB application record
   */
  const syncWithBackend = useCallback(async (fbUser: FirebaseUser, displayName?: string) => {
    try {
      const token = await fbUser.getIdToken();
      const data = await apiClient.post<AuthMeResponseData>(
        '/auth/sync',
        {
          name: displayName || fbUser.displayName || fbUser.email?.split('@')[0],
          avatarUrl: fbUser.photoURL || null,
        },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      setUser(data.user);
      setPermissions(data.permissions);
      setStatus('authenticated');
      setErrorMessage(null);
    } catch (err: unknown) {
      console.warn('Backend sync failed:', err);
      const message = describeAuthError(err, 'Your account could not be loaded. Try again.');

      // Resilient fallback in development mode if backend API is unreachable or DB is connecting
      if (process.env.NODE_ENV === 'development' && err instanceof ApiClientError && err.statusCode === 0) {
        console.warn('[dev] Using fallback user profile from Firebase auth session for:', fbUser.email);
        const fallbackUser: IUser = {
          _id: toValidObjectId(fbUser.uid),
          firebaseUid: fbUser.uid,
          email: fbUser.email || '',
          name: displayName || fbUser.displayName || fbUser.email?.split('@')[0] || 'ETA User',
          phone: null,
          avatarUrl: fbUser.photoURL || null,
          roles: [UserRole.STUDENT],
          activeRole: UserRole.STUDENT,
          status: UserStatus.ACTIVE,
          preferredLanguage: 'en',
          timezone: 'UTC',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        setUser(fallbackUser);
        setPermissions([...getPermissionsForRole(UserRole.STUDENT)]);
        setStatus('authenticated');
        setErrorMessage(null);
        return;
      }

      setErrorMessage(message);
      setStatus('error');
    }
  }, []);

  /**
   * Firebase Auth listener
   */
  useEffect(() => {
    // Browser tests put a signed-in person here
    if (isE2EAuthAllowed && window.__ETA_TEST_AUTH__) {
      setUser(window.__ETA_TEST_AUTH__.user);
      setPermissions(window.__ETA_TEST_AUTH__.permissions ?? []);
      setStatus('authenticated');
      return;
    }

    if (!auth) {
      setStatus('unauthenticated');
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      setNeedsEmailVerification(Boolean(fbUser && !fbUser.emailVerified));
      if (!fbUser) {
        setUser(null);
        setPermissions([]);
        setStatus('unauthenticated');
        setErrorMessage(null);
      } else {
        await syncWithBackend(fbUser);
      }
    });

    return () => unsubscribe();
  }, [syncWithBackend]);

  const login = async (email: string, pass: string) => {
    if (!auth) {
      const msg = 'Signing in is not available right now. Contact the academy office.';
      setErrorMessage(msg);
      setStatus('unauthenticated');
      throw new Error(msg);
    }
    setStatus('loading');
    setErrorMessage(null);
    try {
      const cred = await signInWithEmailAndPassword(auth, email, pass);
      await syncWithBackend(cred.user);
    } catch (err: unknown) {
      const message = describeAuthError(err, 'You could not be signed in. Try again.');
      setErrorMessage(message);
      setStatus('unauthenticated');
      throw new Error(message, { cause: err });
    }
  };

  const signup = async (name: string, email: string, pass: string) => {
    if (!auth) {
      const msg = 'Signing in is not available right now. Contact the academy office.';
      setErrorMessage(msg);
      setStatus('unauthenticated');
      throw new Error(msg);
    }
    setStatus('loading');
    setErrorMessage(null);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, pass);
      if (name.trim()) {
        await updateFirebaseProfile(cred.user, { displayName: name.trim() });
      }
      setNeedsEmailVerification(!cred.user.emailVerified);
      // The account works without this email; the person can ask for it again
      await sendEmailVerification(cred.user).catch(() => undefined);
      await syncWithBackend(cred.user, name.trim());
    } catch (err: unknown) {
      const message = describeAuthError(err, 'Your account could not be created. Try again.');
      setErrorMessage(message);
      setStatus('unauthenticated');
      throw new Error(message, { cause: err });
    }
  };

  const loginWithGoogle = async () => {
    if (!auth) {
      const msg = 'Signing in is not available right now. Contact the academy office.';
      setErrorMessage(msg);
      setStatus('unauthenticated');
      throw new Error(msg);
    }
    setStatus('loading');
    setErrorMessage(null);
    try {
      const provider = new GoogleAuthProvider();
      const cred = await signInWithPopup(auth, provider);
      await syncWithBackend(cred.user);
    } catch (err: unknown) {
      const message = describeAuthError(err, 'Google sign-in did not finish. Try again.');
      setErrorMessage(message);
      setStatus('unauthenticated');
      throw new Error(message, { cause: err });
    }
  };

  const logout = async () => {
    setStatus('loading');
    try {
      clearSavedLessons();

      if (isE2EAuthAllowed && typeof window !== 'undefined' && window.__ETA_TEST_AUTH__) {
        delete window.__ETA_TEST_AUTH__;
      }

      if (auth) {
        await firebaseSignOut(auth);
      }
      setUser(null);
      setPermissions([]);
      setStatus('unauthenticated');
    } catch (err: unknown) {
      console.error('Logout error:', err);
    }
  };

  const sendPasswordReset = async (email: string) => {
    if (!auth) {
      throw new Error('Signing in is not available right now. Contact the academy office.');
    }
    try {
      await sendPasswordResetEmail(auth, email);
    } catch (err: unknown) {
      // Do not reveal whether an address has an account
      if ((err as { code?: string }).code === 'auth/user-not-found') return;
      throw new Error(describeAuthError(err, 'The email could not be sent. Try again.'), { cause: err });
    }
  };

  const sendVerificationEmail = async () => {
    if (!auth?.currentUser) return;
    try {
      await sendEmailVerification(auth.currentUser);
    } catch (err: unknown) {
      throw new Error(describeAuthError(err, 'The email could not be sent. Try again.'), { cause: err });
    }
  };

  const confirmEmailVerified = async (): Promise<boolean> => {
    const current = auth?.currentUser;
    if (!current) return false;
    await current.reload();
    if (!current.emailVerified) return false;
    // The API reads the verified flag from the token, so fetch a new one
    await current.getIdToken(true);
    setNeedsEmailVerification(false);
    await syncWithBackend(current);
    return true;
  };

  const switchRole = async (newRole: UserRole) => {
    if (!user) return;
    const data = await apiClient.post<AuthMeResponseData>('/auth/switch-role', {
      role: newRole,
    });
    setUser(data.user);
    setPermissions(data.permissions);
  };

  const updateProfile = async (dto: UpdateProfileDto) => {
    if (!user) return;
    const updated = await apiClient.patch<IUser>('/users/profile', dto);
    setUser(updated);
  };

  const refreshProfile = async () => {
    if (!auth?.currentUser) return;
    // Also recovers from a failed first load, unlike reading the profile alone
    await syncWithBackend(auth.currentUser);
  };

  const hasPermission = (permission: Permission): boolean => {
    if (activeRole === UserRole.SUPER_ADMIN || user?.roles.includes(UserRole.SUPER_ADMIN)) {
      return true;
    }
    return permissions.includes(permission);
  };

  const hasRole = (role: UserRole): boolean => {
    if (!user) return role === UserRole.VISITOR;
    return user.roles.includes(role) || user.activeRole === role;
  };

  const getIdToken = async (): Promise<string | null> => {
    if (!auth?.currentUser) return null;
    return auth.currentUser.getIdToken();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        firebaseUser,
        activeRole,
        permissions,
        status,
        errorMessage,
        login,
        signup,
        loginWithGoogle,
        logout,
        sendPasswordReset,
        needsEmailVerification,
        sendVerificationEmail,
        confirmEmailVerified,
        switchRole,
        updateProfile,
        hasPermission,
        hasRole,
        getIdToken,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
