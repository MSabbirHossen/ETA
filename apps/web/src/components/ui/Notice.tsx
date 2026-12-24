import type { ReactNode } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';

export interface NoticeMessage {
  type: 'success' | 'error';
  text: string;
}

interface NoticeProps {
  type: 'success' | 'error';
  children: ReactNode;
  onRetry?: () => void;
}

export function Notice({ type, children, onRetry }: NoticeProps) {
  const isError = type === 'error';
  const Icon = isError ? AlertCircle : CheckCircle2;
  return (
    <div
      role={isError ? 'alert' : 'status'}
      className={`flex items-start gap-2.5 rounded-lg border p-3.5 text-sm ${
        isError ? 'border-bad-line bg-bad-soft text-bad' : 'border-ok-line bg-ok-soft text-ok'
      }`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">{children}</div>
      {onRetry && (
        <button type="button" onClick={onRetry} className="shrink-0 font-semibold underline">
          Try again
        </button>
      )}
    </div>
  );
}
