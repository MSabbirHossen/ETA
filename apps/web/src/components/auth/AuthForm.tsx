"use client";

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n';
import { safeRedirect } from '../../lib/safe-redirect';
import { Notice } from '../ui/Notice';
import { AuthPage, GoogleButton, authButton, authField } from './AuthPage';

/** Signing in and creating an account ask for almost the same, so they share one form. */
export function AuthForm({ isNew = false }: { isNew?: boolean }) {
  const router = useRouter();
  const redirect = safeRedirect(useSearchParams().get('redirect'));
  const { login, signup, loginWithGoogle } = useAuth();
  const { t } = useI18n();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);

  const run = async (action: () => Promise<unknown>) => {
    setError(null);
    setWorking(true);
    try {
      await action();
      router.push(redirect);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('site.didNotWork'));
      setWorking(false);
    }
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void run(() => (isNew ? signup(name.trim(), email.trim(), password) : login(email.trim(), password)));
  };

  return (
    <AuthPage
      title={t(isNew ? 'auth.registerTitle' : 'auth.loginTitle')}
      text={t(isNew ? 'auth.registerSubtitle' : 'auth.loginSubtitle')}
      footer={
        <>
          {t(isNew ? 'auth.alreadyHaveAccount' : 'auth.noAccount')}{' '}
          <Link href={`${isNew ? '/login' : '/register'}?redirect=${encodeURIComponent(redirect)}`} className="font-semibold text-accent hover:underline">
            {t(isNew ? 'auth.signInHere' : 'auth.registerHere')}
          </Link>
        </>
      }
    >
      {error && <Notice type="error">{error}</Notice>}
      <GoogleButton onClick={() => run(loginWithGoogle)} disabled={working} />
      <form onSubmit={submit} className="space-y-5">
        {isNew && (
          <label className="block text-sm font-medium">
            {t('auth.fullName')}
            <input required minLength={2} maxLength={100} dir="auto" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} className={authField} />
          </label>
        )}
        <label className="block text-sm font-medium">
          {t('auth.email')}
          <input type="email" required dir="ltr" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className={authField} />
        </label>
        <div>
          <label htmlFor="password" className="block text-sm font-medium">{t('auth.password')}</label>
          <input
            id="password"
            type={visible ? 'text' : 'password'}
            required
            minLength={isNew ? 8 : undefined}
            dir="ltr"
            autoComplete={isNew ? 'new-password' : 'current-password'}
            aria-describedby={isNew ? 'password-hint' : undefined}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className={authField}
          />
          {isNew && <p id="password-hint" className="mt-1 text-sm text-ink-3">{t('site.passwordHint')}</p>}
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-sm">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={visible} onChange={(event) => setVisible(event.target.checked)} className="h-4 w-4 accent-(--brand)" />
              {t('site.showPassword')}
            </label>
            {!isNew && <Link href="/forgot-password" className="font-medium text-accent hover:underline">{t('auth.forgotPassword')}</Link>}
          </div>
        </div>
        <button type="submit" disabled={working} className={authButton}>
          {t(working ? 'common.loading' : isNew ? 'auth.createAccountButton' : 'auth.signInButton')}
        </button>
      </form>
    </AuthPage>
  );
}
