"use client";

import { useState, type ReactNode } from 'react';
import { useI18n } from '../../i18n';
import { Dialog } from './Dialog';
import { Notice } from './Notice';

export interface Confirmation {
  title: string;
  body: ReactNode;
  confirmLabel: string;
  /** Red button for actions that remove something */
  destructive?: boolean;
  onConfirm: () => Promise<void>;
}

export function ConfirmDialog({ title, body, confirmLabel, destructive, onConfirm, onClose }: Confirmation & { onClose: () => void }) {
  const { t } = useI18n();
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirm = async () => {
    setWorking(true);
    setError(null);
    try {
      await onConfirm();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('site.didNotWork'));
      setWorking(false);
    }
  };

  return (
    <Dialog title={title} onClose={onClose}>
      <div className="space-y-5">
        <div className="text-sm text-ink-2">{body}</div>
        {error && <Notice type="error">{error}</Notice>}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-line-strong px-4 py-2 text-sm font-semibold hover:bg-raised"
          >
            {t('site.cancel')}
          </button>
          <button
            type="button"
            onClick={confirm}
            disabled={working}
            className={`rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 ${
              destructive ? 'bg-bad-solid' : 'btn-brand-primary'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </Dialog>
  );
}
