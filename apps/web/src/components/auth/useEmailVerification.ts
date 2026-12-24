import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n';

/** Shared by the banner and the full-page prompt */
export function useEmailVerification() {
  const { sendVerificationEmail, confirmEmailVerified } = useAuth();
  const { t } = useI18n();
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (action: () => Promise<string | null>) => {
    setBusy(true);
    setMessage(null);
    try {
      setMessage(await action());
    } catch (error: unknown) {
      setMessage(error instanceof Error ? error.message : t('site.errorTitle'));
    } finally {
      setBusy(false);
    }
  };

  return {
    message,
    busy,
    resend: () =>
      run(async () => {
        await sendVerificationEmail();
        return t('site.verifySent');
      }),
    confirm: () => run(async () => ((await confirmEmailVerified()) ? null : t('site.verifyNotYet'))),
  };
}
