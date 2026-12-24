"use client";

import Link from 'next/link';
import { MessageScreen, primaryAction, secondaryAction } from '../../components/layout/MessageScreen';
import { getNavigation } from '../../components/layout/navigation';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n';
import { ROLE_KEYS } from '../../lib/labels';

export default function UnauthorizedPage() {
  const { t } = useI18n();
  const { user, activeRole, switchRole } = useAuth();
  const otherRoles = user?.roles.filter((role) => role !== activeRole) ?? [];

  return (
    <MessageScreen
      title={t('site.noAccessTitle')}
      text={activeRole ? t('site.noAccessText', { role: t(ROLE_KEYS[activeRole]) }) : t('site.membersOnly')}
    >
      <Link href={activeRole ? getNavigation(activeRole).home : '/login'} className={primaryAction}>
        {activeRole ? t('site.goHome') : t('nav.signIn')}
      </Link>
      {otherRoles.map((role) => (
        <button key={role} type="button" onClick={() => switchRole(role)} className={secondaryAction}>
          {t(ROLE_KEYS[role])}
        </button>
      ))}
    </MessageScreen>
  );
}
