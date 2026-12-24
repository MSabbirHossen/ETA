"use client";

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { AuthPage, authButton, authField } from '../../../components/auth/AuthPage';
import { Notice } from '../../../components/ui/Notice';
import { useAuth } from '../../../context/AuthContext';
import { useI18n } from '../../../i18n';

export default function ForgotPasswordPage() {
  const { sendPasswordReset } = useAuth();
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setWorking(true);
    setError(null);
    try {
      await sendPasswordReset(email.trim());
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('site.didNotWork'));
    }
    setWorking(false);
  };

  return (
    <AuthPage
      title={t(sent ? 'site.resetSent' : 'auth.forgotPasswordTitle')}
      text={sent ? undefined : t('auth.forgotPasswordSubtitle')}
      footer={<Link href="/login" className="font-semibold text-accent hover:underline">{t('auth.backToLogin')}</Link>}
    >
      {error && <Notice type="error">{error}</Notice>}
      {sent ? (
        <p role="status">{t('site.resetSentText', { email })}</p>
      ) : (
        <form onSubmit={submit} className="space-y-5">
          <label className="block text-sm font-medium">
            {t('auth.email')}
            <input type="email" required dir="ltr" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className={authField} />
          </label>
          <button type="submit" disabled={working} className={authButton}>{t(working ? 'common.loading' : 'auth.sendResetEmail')}</button>
        </form>
      )}
    </AuthPage>
  );
}
