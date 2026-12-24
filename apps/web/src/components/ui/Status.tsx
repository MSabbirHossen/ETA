import { label } from '../../lib/labels';

const OK = /^(active|paid|published|graded|completed|issued|approved|verified|present|passed|enrolled|corrected|live|accepted|success)$/;
const WARN = /^(pending|partially_paid|under_review|teacher_reviewed|admin_approved|late|waitlisted|documents_requested|in_progress|submitted|upcoming|scheduled|expiring)$/;
const BAD = /^(overdue|rejected|revoked|cancelled|absent|failed|void|suspended|expired|disabled|withdrawn)$/;

interface StatusProps {
  value?: string | null;
  /** Shown instead of the readable form of the stored value */
  text?: string;
}

export function Status({ value, text }: StatusProps) {
  const key = (value ?? '').toLowerCase().replace(/-/g, '_');
  const tone = OK.test(key)
    ? 'bg-ok-soft text-ok'
    : WARN.test(key)
      ? 'bg-warn-soft text-warn'
      : BAD.test(key)
        ? 'bg-bad-soft text-bad'
        : 'bg-raised text-ink-2';
  return (
    <span className={`inline-block whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium ${tone}`}>
      {text ?? label(value)}
    </span>
  );
}
