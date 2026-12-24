import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { Anek_Bangla, Anek_Latin, Readex_Pro } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "../context/AuthContext";
import {
  I18nProvider,
  DEFAULT_LOCALE,
  LOCALE_COOKIE_NAME,
  isSupportedLocale,
  getLocaleDirection,
  type SupportedLocale,
} from "../i18n";
import { InstallBanner } from "../components/pwa/InstallBanner";
import { ServiceWorkerRegister } from "../components/pwa/ServiceWorkerRegister";
import { THEME_SCRIPT } from "../lib/theme";

// Anek's Latin and Bangla are drawn as one family, so mixed text stays even
const anekLatin = Anek_Latin({ subsets: ["latin"], variable: "--font-anek-latin", display: "swap" });
const anekBangla = Anek_Bangla({ subsets: ["bengali"], variable: "--font-anek-bangla", display: "swap", preload: false });
const readex = Readex_Pro({ subsets: ["arabic"], variable: "--font-readex", display: "swap", preload: false });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'),
  title: {
    default: "Exploratory Training Academy (ETA)",
    template: "%s | ETA",
  },
  description: "Courses, admissions and certificate checks at Exploratory Training Academy.",
  openGraph: {
    type: "website",
    siteName: "Exploratory Training Academy",
    images: ["/brand/png/eta-logo-light.png"],
  },
  icons: {
    icon: [
      { url: "/favicons/favicon.ico", sizes: "any" },
      { url: "/favicons/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicons/favicon-16x16.png", sizes: "16x16", type: "image/png" },
    ],
    apple: "/favicons/apple-touch-icon.png",
  },
  manifest: "/site.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "ETA",
  },
};

export const viewport: Viewport = {
  themeColor: "#073C84",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const rawLocale = cookieStore.get(LOCALE_COOKIE_NAME)?.value;
  const initialLocale: SupportedLocale = isSupportedLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;
  const initialDirection = getLocaleDirection(initialLocale);

  return (
    <html
      lang={initialLocale}
      dir={initialDirection}
      className={`h-full antialiased ${anekLatin.variable} ${anekBangla.variable} ${readex.variable}`}
      suppressHydrationWarning
    >
      <body suppressHydrationWarning className="flex min-h-full flex-col bg-canvas text-ink">
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <AuthProvider>
          <I18nProvider initialLocale={initialLocale}>
            <ServiceWorkerRegister />
            <InstallBanner />
            {children}
          </I18nProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
