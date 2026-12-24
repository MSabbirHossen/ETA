import { CertificateCheck } from '../../../../components/certificates/CertificateCheck';

export default async function CertificateResultPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const value = decodeURIComponent(code);
  return <CertificateCheck key={value} code={value} />;
}
