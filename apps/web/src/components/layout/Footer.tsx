"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import type { ISiteSettings } from '@eta/types';
import { ETALogo } from '../brand/ETALogo';
import { useI18n } from '../../i18n';
import { apiClient } from '../../lib/api-client';
import type { NavLink } from './navigation';

const STUDY: NavLink[] = [
  { label: 'courses', href: '/courses' },
  { label: 'applyForAdmission', href: '/admissions/apply' },
  { label: 'calendar', href: '/calendar' },
  { label: 'resources', href: '/resources' },
  { label: 'blog', href: '/blog' },
];
const HELP: NavLink[] = [
  { label: 'announcements', href: '/announcements' },
  { label: 'checkCertificate', href: '/certificate/verify' },
  { label: 'myApplications', href: '/admissions/my-applications' },
  { label: 'developer', href: '/developer' },
];
const SOCIAL_NAMES: Record<string, string> = {
  facebook: 'Facebook',
  instagram: 'Instagram',
  youtube: 'YouTube',
  linkedin: 'LinkedIn',
  twitter: 'X',
  github: 'GitHub',
};

// Kept between pages so moving around the site does not fetch it again
let cachedSettings: ISiteSettings | null = null;

export const Footer: React.FC<{ siteSettings?: ISiteSettings | null }> = ({ siteSettings }) => {
  const { t } = useI18n();
  const [loaded, setLoaded] = useState<ISiteSettings | null>(cachedSettings);

  useEffect(() => {
    if (siteSettings !== undefined || cachedSettings) return;
    apiClient
      .get<ISiteSettings>('/cms/public/site', { requiresAuth: false })
      .then((result) => {
        cachedSettings = result;
        setLoaded(result);
      })
      .catch(() => {
        // The footer still works without contact details
      });
  }, [siteSettings]);

  const settings = siteSettings ?? loaded;
  const social = Object.entries(settings?.socialLinks ?? {}).filter(
    ([name, url]) => SOCIAL_NAMES[name] && typeof url === 'string' && url.startsWith('https://')
  ) as [string, string][];
  const hasContact = Boolean(
    settings?.contactEmail || settings?.contactPhone || settings?.address || settings?.workingHours
  );

  const column = (title: string, links: NavLink[]) => (
    <div>
      <h2 className="font-semibold text-ink">{title}</h2>
      <ul className="mt-3 space-y-1">
        {links.map((link) => (
          <li key={link.href}>
            <Link href={link.href} className="inline-block py-1 hover:text-ink hover:underline">
              {t(`site.${link.label}`)}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <footer className="mt-auto w-full border-t border-line bg-surface text-sm text-ink-2 print:hidden">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-[2fr_1fr_1fr_1.4fr] lg:px-8">
        <div className="max-w-sm">
          <ETALogo height={40} />
          {settings?.aboutText && <p className="bidi-auto mt-4">{settings.aboutText}</p>}
          {social.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1">
              {social.map(([name, url]) => (
                <li key={name}>
                  <a href={url} target="_blank" rel="noopener noreferrer" className="inline-block py-1 text-accent hover:underline">
                    {SOCIAL_NAMES[name]}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
        {column(t('site.study'), STUDY)}
        {column(t('site.help'), HELP)}
        {hasContact && (
          <div>
            <h2 className="font-semibold text-ink">{t('site.contact')}</h2>
            <address className="mt-3 space-y-2 not-italic">
              {settings?.address && <p className="bidi-auto">{settings.address}</p>}
              {settings?.contactEmail && (
                <p>
                  <a href={`mailto:${settings.contactEmail}`} className="break-all text-accent hover:underline">
                    {settings.contactEmail}
                  </a>
                </p>
              )}
              {settings?.contactPhone && (
                <p>
                  <a href={`tel:${settings.contactPhone.replace(/[^+\d]/g, '')}`} className="bidi-ltr text-accent hover:underline">
                    {settings.contactPhone}
                  </a>
                </p>
              )}
              {settings?.workingHours && <p className="bidi-auto">{settings.workingHours}</p>}
            </address>
          </div>
        )}
      </div>
      <p className="mx-auto max-w-7xl border-t border-line px-4 py-5 text-ink-3 sm:px-6 lg:px-8">
        {settings?.copyrightText || `© ${new Date().getFullYear()} ${t('nav.brand')}. ${t('site.allRightsReserved')}`}
      </p>
    </footer>
  );
};
