import React from 'react';
import Link from 'next/link';
import { ETALogo } from '../brand/ETALogo';

/** A full page with one message and what to do next */
export function MessageScreen({ title, text, children }: { title: string; text: React.ReactNode; children?: React.ReactNode }) {
  return (
    <main id="content" className="flex min-h-screen flex-col items-start justify-center bg-canvas px-6 py-12">
      <div className="mx-auto w-full max-w-lg">
        <Link href="/" className="inline-block">
          <ETALogo height={40} priority />
        </Link>
        <h1 className="mt-10 text-3xl font-bold text-ink">{title}</h1>
        <div className="mt-3 text-base leading-relaxed text-ink-2">{text}</div>
        {children && <div className="mt-8 flex flex-wrap gap-3">{children}</div>}
      </div>
    </main>
  );
}

export const primaryAction = 'btn-brand-primary inline-flex min-h-11 items-center rounded-lg px-5 disabled:opacity-60';
export const secondaryAction =
  'inline-flex min-h-11 items-center rounded-lg border border-line-strong px-5 font-semibold text-ink hover:bg-raised disabled:opacity-60';
