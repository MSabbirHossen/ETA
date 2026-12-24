"use client";

import React, { useEffect, type ReactNode } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import { ETALoader } from '../brand/ETALoader';
import { UserRole, type Permission } from '@eta/types';
import Link from 'next/link';
import { useI18n } from '../../i18n';
import { MessageScreen, primaryAction, secondaryAction } from '../layout/MessageScreen';
import { ROLE_KEYS } from '../../lib/labels';
import { useEmailVerification } from './useEmailVerification';

export interface ProtectedRouteProps {
  children: ReactNode;
  allowedRoles?: UserRole[];
  requiredPermissions?: Permission[];
  redirectTo?: string;
}

function VerifyEmailScreen() {
  const { firebaseUser, logout } = useAuth();
  const { t } = useI18n();
  const { message, busy, resend, confirm } = useEmailVerification();

  return (
    <MessageScreen
      title={t('site.verifyTitle')}
      text={
        <>
          <p>{t('site.verifyText', { email: firebaseUser?.email ?? '' })}</p>
          {message && (
            <p role="status" className="mt-3 font-semibold text-ink">
              {message}
            </p>
          )}
        </>
      }
    >
      <button type="button" disabled={busy} onClick={confirm} className={primaryAction}>
        {t('site.verifyDone')}
      </button>
      <button type="button" disabled={busy} onClick={resend} className={secondaryAction}>
        {t('site.verifyResend')}
      </button>
      <button type="button" onClick={() => logout()} className={secondaryAction}>
        {t('nav.signOut')}
      </button>
    </MessageScreen>
  );
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  allowedRoles,
  requiredPermissions,
  redirectTo = '/login',
}) => {
  const {
    user,
    activeRole,
    permissions,
    status,
    errorMessage,
    needsEmailVerification,
    refreshProfile,
    switchRole,
    logout,
  } = useAuth();
  const { t } = useI18n();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (status === 'unauthenticated') {
      const destination = `${redirectTo}?redirect=${encodeURIComponent(pathname)}`;
      router.push(destination);
    }
  }, [status, router, redirectTo, pathname]);

  if (status === 'loading') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-canvas">
        <ETALoader
          size="lg"
          label={t('site.loadingAccount')}
        />
      </div>
    );
  }

  if (status === 'error') {
    return needsEmailVerification ? (
      <VerifyEmailScreen />
    ) : (
      <MessageScreen title={t('site.accountFailed')} text={errorMessage}>
        <button type="button" onClick={() => refreshProfile()} className={primaryAction}>
          {t('site.tryAgain')}
        </button>
        <button type="button" onClick={() => logout()} className={secondaryAction}>
          {t('nav.signOut')}
        </button>
      </MessageScreen>
    );
  }

  if (status === 'unauthenticated') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-canvas">
        <ETALoader size="md" label={t('common.loading')} />
      </div>
    );
  }

  // Check role restriction
  const isSuperAdmin =
    activeRole === UserRole.SUPER_ADMIN || user?.roles.includes(UserRole.SUPER_ADMIN);

  if (allowedRoles && allowedRoles.length > 0 && !isSuperAdmin) {
    const isRoleAllowed = allowedRoles.includes(activeRole);

    if (!isRoleAllowed) {
      const switchableRole = user?.roles.find((role) => allowedRoles.includes(role));

      return (
        <MessageScreen
          title={t('site.noAccessTitle')}
          text={t('site.noAccessText', { role: t(ROLE_KEYS[activeRole]) })}
        >
          {switchableRole && (
            <button type="button" onClick={() => switchRole(switchableRole)} className={primaryAction}>
              {t('site.switchTo', { role: t(ROLE_KEYS[switchableRole]) })}
            </button>
          )}
          <Link href="/" className={secondaryAction}>
            {t('site.goHome')}
          </Link>
        </MessageScreen>
      );
    }
  }

  // Check granular permissions
  if (requiredPermissions && requiredPermissions.length > 0 && !isSuperAdmin) {
    const hasAll = requiredPermissions.every((p) => permissions.includes(p));

    if (!hasAll) {
      return (
        <MessageScreen
          title={t('site.noAccessTitle')}
          text={t('site.noAccessText', { role: t(ROLE_KEYS[activeRole]) })}
        >
          <Link href="/" className={primaryAction}>
            {t('site.goHome')}
          </Link>
        </MessageScreen>
      );
    }
  }

  return <>{children}</>;
};
