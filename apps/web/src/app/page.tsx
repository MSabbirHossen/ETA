import type { Metadata } from 'next';
import { HomePage } from '../components/home/HomePage';

export const metadata: Metadata = {
  title: { absolute: 'Exploratory Training Academy (ETA)' },
  alternates: { canonical: '/' },
};

export default function Page() {
  return <HomePage />;
}
