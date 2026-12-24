"use client";

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { UserRole, type IUser, type SupportedLanguage } from '@eta/types';
import { Page } from '../../components/layout/Page';
import { Dialog } from '../../components/ui/Dialog';
import { Notice, type NoticeMessage } from '../../components/ui/Notice';
import { PageHeading } from '../../components/ui/PageHeading';
import { Status } from '../../components/ui/Status';
import { useAuth } from '../../context/AuthContext';
import { useI18n, type SupportedLocale } from '../../i18n';
import type { SiteTranslations } from '../../i18n/dictionaries/site';
import { apiClient } from '../../lib/api-client';
import { label, ROLE_KEYS } from '../../lib/labels';

const field = 'mt-1 w-full rounded-lg border border-line-strong bg-field px-3 py-2 text-base font-normal disabled:opacity-60';

const RELATIONSHIPS: Array<{ value: string; name: keyof SiteTranslations }> = [
  { value: 'MOTHER', name: 'mother' },
  { value: 'FATHER', name: 'father' },
  { value: 'PARENT', name: 'parent' },
  { value: 'LEGAL_GUARDIAN', name: 'legalGuardian' },
  { value: 'OTHER', name: 'relative' },
];

function timeZones(current: string) {
  const all = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [];
  return all.includes(current) ? all : [current, ...all];
}

function Details({ user }: { user: IUser }) {
  const { t, setLocale } = useI18n();
  const { activeRole, updateProfile, switchRole } = useAuth();
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone ?? '');
  const [language, setLanguage] = useState<SupportedLanguage>(user.preferredLanguage ?? 'en');
  const [timezone, setTimezone] = useState(user.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone);
  const [working, setWorking] = useState(false);
  const [notice, setNotice] = useState<NoticeMessage | null>(null);

  const run = async (action: () => Promise<void>) => {
    setWorking(true);
    setNotice(null);
    try {
      await action();
    } catch (err) {
      setNotice({ type: 'error', text: (err as Error).message });
    }
    setWorking(false);
  };
  const save = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      await updateProfile({ name: name.trim(), phone: phone.trim() || null, preferredLanguage: language, timezone });
      await setLocale(language as SupportedLocale);
      setNotice({ type: 'success', text: t('site.savedDone') });
    });
  };

  return (
    <form onSubmit={save} className="grid max-w-3xl gap-5 sm:grid-cols-2">
      {notice && <div className="sm:col-span-2"><Notice type={notice.type}>{notice.text}</Notice></div>}
      <label className="block text-sm font-medium">
        {t('site.fullName')}
        <input required minLength={2} maxLength={100} dir="auto" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} className={field} />
      </label>
      <label className="block text-sm font-medium">
        {t('site.email')}
        <input type="email" dir="ltr" disabled value={user.email} className={field} />
      </label>
      <label className="block text-sm font-medium">
        {t('site.phone')}
        <input type="tel" dir="ltr" autoComplete="tel" maxLength={30} value={phone} onChange={(event) => setPhone(event.target.value)} className={field} />
      </label>
      <label className="block text-sm font-medium">
        {t('site.language')}
        <select value={language} onChange={(event) => setLanguage(event.target.value as SupportedLanguage)} className={field}>
          <option value="en" lang="en">English</option>
          <option value="bn" lang="bn">বাংলা</option>
          <option value="ar" lang="ar">العربية</option>
        </select>
      </label>
      <label className="block text-sm font-medium">
        {t('site.timeZone')}
        <select dir="ltr" value={timezone} onChange={(event) => setTimezone(event.target.value)} className={field}>
          {timeZones(timezone).map((zone) => <option key={zone} value={zone}>{zone.replace(/_/g, ' ')}</option>)}
        </select>
      </label>
      {user.roles.length > 1 && (
        <label className="block text-sm font-medium">
          {t('site.yourRoles')}
          <select value={activeRole} disabled={working} onChange={(event) => run(() => switchRole(event.target.value as UserRole))} className={field}>
            {user.roles.map((role) => <option key={role} value={role}>{t(ROLE_KEYS[role])}</option>)}
          </select>
        </label>
      )}
      <div className="sm:col-span-2">
        <button type="submit" disabled={working} className="btn-brand-primary rounded-lg px-5 py-2.5 disabled:opacity-50">{t('site.save')}</button>
      </div>
    </form>
  );
}

interface GuardianLink {
  _id: string;
  guardianId: { name?: string; email?: string } | string | null;
  relationship: string;
  status: string;
  verified: boolean;
}

function Guardians({ studentId }: { studentId: string }) {
  const { t } = useI18n();
  const [links, setLinks] = useState<GuardianLink[]>([]);
  const [email, setEmail] = useState('');
  const [relationship, setRelationship] = useState('PARENT');
  const [removing, setRemoving] = useState<GuardianLink | null>(null);
  const [working, setWorking] = useState(false);
  const [notice, setNotice] = useState<NoticeMessage | null>(null);

  const load = useCallback(() => apiClient.get<GuardianLink[]>('/guardians/links').then((list) => list ?? []), []);
  useEffect(() => {
    let active = true;
    load()
      .then((list) => active && setLinks(list))
      .catch((err: Error) => active && setNotice({ type: 'error', text: err.message }));
    return () => {
      active = false;
    };
  }, [load]);

  const run = async (action: () => Promise<void>) => {
    setWorking(true);
    setNotice(null);
    try {
      await action();
      setLinks(await load());
    } catch (err) {
      setNotice({ type: 'error', text: (err as Error).message });
    }
    setWorking(false);
  };
  const add = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      await apiClient.post('/guardians/links', { guardianEmail: email.trim().toLowerCase(), studentId, relationship, isPrimary: links.length === 0 });
      setEmail('');
      setNotice({ type: 'success', text: t('site.guardianAdded') });
    });
  };
  const nameOf = (link: GuardianLink) =>
    (link.guardianId && typeof link.guardianId === 'object' && (link.guardianId.name || link.guardianId.email)) || t('site.guardians');
  const relation = (value: string) => {
    const known = RELATIONSHIPS.find((item) => item.value === value.toUpperCase());
    return known ? t(`site.${known.name}`) : label(value);
  };

  return (
    <section className="max-w-3xl space-y-4 border-t border-line pt-8">
      <div>
        <h2 className="text-lg font-semibold">{t('site.guardians')}</h2>
        <p className="mt-1 text-sm text-ink-2">{t('site.guardiansText')}</p>
      </div>
      {notice && <Notice type={notice.type}>{notice.text}</Notice>}
      {links.length > 0 && (
        <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
          {links.map((link) => (
            <li key={link._id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
              <p>
                <bdi className="block font-semibold">{nameOf(link)}</bdi>
                <span className="text-sm text-ink-2">{relation(link.relationship)}</span>
              </p>
              <div className="flex items-center gap-3">
                <Status value={link.verified ? 'verified' : 'pending'} text={link.verified ? t('site.verified') : t('site.waitingOffice')} />
                <button type="button" onClick={() => setRemoving(link)} aria-label={`${t('site.remove')}: ${nameOf(link)}`} className="rounded-lg px-2 py-1.5 text-sm font-semibold text-bad hover:bg-bad-soft">
                  {t('site.remove')}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={add} className="grid gap-4 sm:grid-cols-[1fr_12rem_auto] sm:items-end">
        <label className="block text-sm font-medium">
          {t('site.guardianEmail')}
          <input type="email" required dir="ltr" value={email} onChange={(event) => setEmail(event.target.value)} className={field} />
        </label>
        <label className="block text-sm font-medium">
          {t('site.relationship')}
          <select value={relationship} onChange={(event) => setRelationship(event.target.value)} className={field}>
            {RELATIONSHIPS.map((item) => <option key={item.value} value={item.value}>{t(`site.${item.name}`)}</option>)}
          </select>
        </label>
        <button type="submit" disabled={working} className="rounded-lg border border-line-strong px-4 py-2.5 font-semibold hover:bg-raised disabled:opacity-50">{t('site.addGuardian')}</button>
      </form>
      {removing && (
        <Dialog title={t('site.removeGuardianTitle')} onClose={() => setRemoving(null)}>
          <p>{t('site.removeGuardianText', { name: nameOf(removing) })}</p>
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" onClick={() => setRemoving(null)} className="rounded-lg border border-line-strong px-4 py-2 text-sm font-semibold hover:bg-raised">{t('site.cancel')}</button>
            <button
              type="button"
              disabled={working}
              onClick={() =>
                run(async () => {
                  await apiClient.delete(`/guardians/links/${removing._id}`);
                }).then(() => setRemoving(null))
              }
              className="rounded-lg bg-bad-solid px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {t('site.remove')}
            </button>
          </div>
        </Dialog>
      )}
    </section>
  );
}

function Profile() {
  const { t } = useI18n();
  const { user, activeRole } = useAuth();
  if (!user) return null;
  return (
    <>
      <PageHeading title={t('site.profile')} description={t('site.profileText')} />
      <Details key={user._id} user={user} />
      {activeRole === UserRole.STUDENT && <Guardians studentId={user._id} />}
    </>
  );
}

export default function ProfilePage() {
  return (
    <Page roles={Object.values(UserRole)}>
      <Profile />
    </Page>
  );
}
