"use client";

import { useState, type ReactNode } from 'react';
import { Download } from 'lucide-react';
import { downloadFile } from '../../lib/api-client';

interface DownloadButtonProps {
  endpoint: string;
  filename: string;
  children: ReactNode;
  className?: string;
}

export function DownloadButton({ endpoint, filename, children, className }: DownloadButtonProps) {
  const [state, setState] = useState<'idle' | 'working' | 'failed'>('idle');

  const download = async () => {
    setState('working');
    try {
      await downloadFile(endpoint, filename);
      setState('idle');
    } catch {
      setState('failed');
    }
  };

  return (
    <button
      type="button"
      onClick={download}
      disabled={state === 'working'}
      className={
        className ??
        'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1.5 text-sm font-semibold text-accent hover:bg-raised disabled:opacity-50'
      }
    >
      <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span role={state === 'failed' ? 'alert' : undefined}>
        {state === 'working' ? 'Downloading' : state === 'failed' ? 'Failed, try again' : children}
      </span>
    </button>
  );
}
