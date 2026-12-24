import { redirect } from 'next/navigation';
import { CertificateCheck } from '../../../components/certificates/CertificateCheck';

export default async function CertificateVerifyPage({ searchParams }: { searchParams: Promise<{ code?: string | string[]; id?: string | string[] }> }) {
  const { code, id } = await searchParams;
  const value = [code ?? id].flat()[0]?.trim();
  if (value) redirect(`/certificate/verify/${encodeURIComponent(value)}`);
  return <CertificateCheck />;
}
