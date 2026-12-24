"use client";

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Bell, Check, ChevronDown, LogOut, Menu, MessageSquare, Search, UserRound, X } from 'lucide-react';
import { UserRole, type INotification } from '@eta/types';
import { ETALogo } from '../brand/ETALogo';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n';
import { apiClient } from '../../lib/api-client';
import { LanguageSelector } from './LanguageSelector';
import { ThemeToggle } from './ThemeToggle';
import { VerifyEmailBanner } from '../auth/VerifyEmailBanner';
import { getNavigation, type NavLink } from './navigation';
import { ROLE_KEYS } from '../../lib/labels';
import { usePopover } from './usePopover';


const iconButton =
  'relative flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-ink-2 hover:bg-raised hover:text-ink';
const menuPanel = 'absolute end-0 top-full z-50 mt-2 rounded-xl border border-line bg-surface p-2 shadow-xl';
const menuItem =
  'flex min-h-10 w-full items-center gap-3 rounded-lg px-3 py-2 text-start text-sm text-ink hover:bg-raised';

function useInbox(enabled: boolean) {
  const [notifications, setNotifications] = useState<INotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [unreadMessages, setUnreadMessages] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const load = async () => {
      // A hidden tab does not need fresh counts
      if (document.hidden) return;
      try {
        const [count, inbox, messages] = await Promise.all([
          apiClient.get<{ unreadCount: number }>('/notifications/unread-count'),
          apiClient.get<{ notifications: INotification[] }>('/notifications?limit=5'),
          apiClient.get<{ unreadCount: number }>('/messages/unread-count'),
        ]);
        if (!active) return;
        setUnread(count?.unreadCount ?? 0);
        setNotifications(inbox?.notifications ?? []);
        setUnreadMessages(messages?.unreadCount ?? 0);
      } catch {
        // Counts are extra information; the inbox page reports its own errors
      }
    };
    void load();
    const timer = setInterval(load, 60_000);
    document.addEventListener('visibilitychange', load);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', load);
    };
  }, [enabled]);

  const markRead = async (id: string) => {
    try {
      await apiClient.patch(`/notifications/${id}/read`);
      setNotifications((list) => list.map((n) => (n._id === id ? { ...n, readAt: new Date() } : n)));
      setUnread((count) => Math.max(0, count - 1));
    } catch {
      // It stays unread and can be marked again
    }
  };

  return { notifications, unread, unreadMessages, markRead };
}

function CountBadge({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <span className="absolute end-0.5 top-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-bad-solid px-1 text-[11px] font-semibold leading-none text-white">
      {count > 99 ? '99+' : count}
    </span>
  );
}

export const Header: React.FC = () => {
  const router = useRouter();
  const pathname = usePathname();
  const { user, activeRole, status, logout, switchRole } = useAuth();
  const { t, formatDate } = useI18n();
  const signedIn = status === 'authenticated' && user !== null;
  const nav = getNavigation(signedIn ? activeRole : UserRole.VISITOR);
  const inbox = useInbox(signedIn);

  const moreRef = useRef<HTMLDivElement>(null);
  const more = usePopover(moreRef);
  const alertsRef = useRef<HTMLDivElement>(null);
  const alerts = usePopover(alertsRef);
  const accountRef = useRef<HTMLDivElement>(null);
  const account = usePopover(accountRef);
  const mobileRef = useRef<HTMLDivElement>(null);
  const mobile = usePopover(mobileRef);
  const [switching, setSwitching] = useState(false);

  // Close every menu after moving to another page
  const [shownPath, setShownPath] = useState(pathname);
  if (shownPath !== pathname) {
    setShownPath(pathname);
    more.close();
    alerts.close();
    account.close();
    mobile.close();
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        router.push('/search');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [router]);

  const isCurrent = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  const changeRole = async (role: UserRole) => {
    setSwitching(true);
    try {
      await switchRole(role);
      account.close();
      router.push(getNavigation(role).home);
    } finally {
      setSwitching(false);
    }
  };

  const signOut = async () => {
    account.close();
    await logout();
    router.push('/');
  };

  const mobileLink = (link: NavLink) => (
    <li key={link.href}>
      <Link
        href={link.href}
        aria-current={isCurrent(link.href) ? 'page' : undefined}
        className={`flex min-h-11 items-center rounded-lg px-3 text-base ${
          isCurrent(link.href) ? 'bg-brand-soft font-semibold text-accent' : 'text-ink hover:bg-raised'
        }`}
      >
        {t(`site.${link.label}`)}
      </Link>
    </li>
  );

  return (
    <header className="sticky top-0 z-40 w-full border-b border-line bg-surface text-ink print:hidden">
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-brand focus:px-4 focus:py-2 focus:text-white"
      >
        {t('site.skipToContent')}
      </a>
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-2 px-4 sm:px-6 lg:gap-6 lg:px-8">
        <Link href="/" className="shrink-0 rounded-lg">
          <ETALogo height={30} className="sm:hidden" priority />
          <ETALogo height={38} className="max-sm:hidden" priority />
        </Link>

        <nav aria-label={t('site.mainNavigation')} className="hidden min-w-0 items-center gap-1 lg:flex">
          {nav.main.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={isCurrent(link.href) ? 'page' : undefined}
              className={`whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium ${
                isCurrent(link.href) ? 'bg-brand-soft text-accent' : 'text-ink-2 hover:bg-raised hover:text-ink'
              }`}
            >
              {t(`site.${link.label}`)}
            </Link>
          ))}
          <div className="relative" ref={moreRef}>
            <button
              type="button"
              onClick={more.toggle}
              aria-expanded={more.open}
              className="flex items-center gap-1 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium text-ink-2 hover:bg-raised hover:text-ink"
            >
              {t('site.more')}
              <ChevronDown className={`h-4 w-4 transition-transform ${more.open ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
            {more.open && (
              <ul className={`${menuPanel} w-60`}>
                {nav.more.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href} onClick={more.close} className={menuItem}>
                      {t(`site.${link.label}`)}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </nav>

        <div className="ms-auto flex items-center gap-0.5 sm:gap-1">
          <Link href="/search" aria-label={t('nav.search')} title={t('nav.search')} className={`${iconButton} max-sm:hidden`}>
            <Search className="h-5 w-5" aria-hidden="true" />
          </Link>
          <LanguageSelector />
          <ThemeToggle className={`${iconButton} max-lg:hidden`} />

          {signedIn && (
            <>
              <Link href="/messages" aria-label={t('site.messages')} title={t('site.messages')} className={`${iconButton} max-sm:hidden`}>
                <MessageSquare className="h-5 w-5" aria-hidden="true" />
                <CountBadge count={inbox.unreadMessages} />
              </Link>

              <div className="relative max-sm:static" ref={alertsRef}>
                <button
                  type="button"
                  onClick={alerts.toggle}
                  aria-expanded={alerts.open}
                  aria-label={t('nav.notifications')}
                  className={iconButton}
                >
                  <Bell className="h-5 w-5" aria-hidden="true" />
                  <CountBadge count={inbox.unread} />
                </button>
                {alerts.open && (
                  <div className={`${menuPanel} w-88 max-sm:inset-x-3 max-sm:w-auto`}>
                    <div className="flex items-center justify-between px-3 py-2">
                      <span className="font-semibold">{t('nav.notifications')}</span>
                      <Link href="/notifications" onClick={alerts.close} className="text-sm text-accent hover:underline">
                        {t('common.viewAll')}
                      </Link>
                    </div>
                    {inbox.notifications.length === 0 ? (
                      <p className="px-3 pb-4 pt-2 text-sm text-ink-3">{t('notifications.empty')}</p>
                    ) : (
                      <ul className="max-h-96 divide-y divide-line overflow-y-auto">
                        {inbox.notifications.map((item) => (
                          <li key={item._id} className="flex gap-2 px-3 py-3 text-sm">
                            <div className="min-w-0 flex-1">
                              <p className={`bidi-auto ${item.readAt ? 'text-ink-2' : 'font-semibold'}`}>
                                {item.actionUrl ? (
                                  <Link href={item.actionUrl} onClick={alerts.close} className="hover:underline">
                                    {item.title}
                                  </Link>
                                ) : (
                                  item.title
                                )}
                              </p>
                              <p className="bidi-auto line-clamp-2 text-ink-2">{item.body}</p>
                              <p className="mt-1 text-xs text-ink-3">{formatDate(item.createdAt)}</p>
                            </div>
                            {!item.readAt && (
                              <button
                                type="button"
                                onClick={() => inbox.markRead(item._id)}
                                aria-label={t('site.markRead')}
                                title={t('site.markRead')}
                                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-3 hover:bg-raised hover:text-ink"
                              >
                                <Check className="h-4 w-4" aria-hidden="true" />
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              <div className="relative max-sm:static" ref={accountRef}>
                <button
                  type="button"
                  onClick={account.toggle}
                  aria-expanded={account.open}
                  aria-label={`${t('site.account')}: ${user.name}`}
                  className="flex h-10 w-10 items-center justify-center rounded-lg hover:bg-raised"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand text-sm font-semibold text-white">
                    {user.name.charAt(0).toUpperCase()}
                  </span>
                </button>
                {account.open && (
                  <div className={`${menuPanel} w-72 max-sm:inset-x-3 max-sm:w-auto`}>
                    <div className="border-b border-line px-3 pb-3 pt-2">
                      <p className="bidi-auto truncate font-semibold">{user.name}</p>
                      <p className="truncate text-sm text-ink-3">{user.email}</p>
                      <p className="mt-1 text-sm text-ink-2">{t(ROLE_KEYS[activeRole])}</p>
                    </div>
                    {user.roles.length > 1 && (
                      <div className="border-b border-line py-2">
                        <p className="px-3 py-1 text-sm text-ink-3">{t('nav.switchActiveRole')}</p>
                        {user.roles.map((role) => (
                          <button
                            key={role}
                            type="button"
                            disabled={switching || role === activeRole}
                            onClick={() => changeRole(role)}
                            className={menuItem}
                          >
                            <span className="flex-1">{t(ROLE_KEYS[role])}</span>
                            {role === activeRole && <Check className="h-4 w-4 text-accent" aria-hidden="true" />}
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="pt-2">
                      <Link href="/profile" onClick={account.close} className={menuItem}>
                        <UserRound className="h-4 w-4 text-ink-3" aria-hidden="true" />
                        {t('nav.profileSettings')}
                      </Link>
                      <button type="button" onClick={signOut} className={menuItem}>
                        <LogOut className="h-4 w-4 text-ink-3" aria-hidden="true" />
                        {t('nav.signOut')}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

          {status === 'unauthenticated' && (
            <>
              <Link href="/login" className="max-[22rem]:hidden whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold text-accent hover:bg-raised">
                {t('nav.signIn')}
              </Link>
              <Link href="/register" className="btn-brand-primary whitespace-nowrap rounded-lg px-4 py-2 text-sm max-md:hidden">
                {t('nav.register')}
              </Link>
            </>
          )}

          <div className="lg:hidden" ref={mobileRef}>
            <button
              type="button"
              onClick={mobile.toggle}
              aria-expanded={mobile.open}
              aria-label={t(mobile.open ? 'site.closeMenu' : 'site.menu')}
              className={iconButton}
            >
              {mobile.open ? <X className="h-6 w-6" aria-hidden="true" /> : <Menu className="h-6 w-6" aria-hidden="true" />}
            </button>
            {mobile.open && (
              <nav
                aria-label={t('site.mainNavigation')}
                className="absolute inset-x-0 top-full max-h-[calc(100dvh-4rem)] overflow-y-auto border-b border-line bg-surface px-4 pb-6 pt-3 shadow-xl sm:px-6"
              >
                <ul className="grid gap-1 sm:grid-cols-2">
                  {nav.main.map(mobileLink)}
                  {nav.more.map(mobileLink)}
                  {signedIn && mobileLink({ label: 'messages', href: '/messages' })}
                </ul>
                <div className="mt-3 grid gap-1 border-t border-line pt-3 sm:grid-cols-2">
                  <Link href="/search" className="flex min-h-11 items-center gap-3 rounded-lg px-3 hover:bg-raised">
                    <Search className="h-5 w-5" aria-hidden="true" />
                    {t('nav.search')}
                  </Link>
                  <ThemeToggle withLabel className="flex min-h-11 items-center gap-3 rounded-lg px-3 hover:bg-raised" />
                </div>
                {status === 'unauthenticated' && (
                  <div className="mt-3 grid gap-2 md:hidden">
                    <Link href="/login" className="rounded-lg border border-line-strong px-4 py-3 text-center font-semibold hover:bg-raised min-[22rem]:hidden">
                      {t('nav.signIn')}
                    </Link>
                    <Link href="/register" className="btn-brand-primary rounded-lg px-4 py-3 text-center">
                      {t('nav.register')}
                    </Link>
                  </div>
                )}
              </nav>
            )}
          </div>
        </div>
      </div>
      <VerifyEmailBanner />
    </header>
  );
};
