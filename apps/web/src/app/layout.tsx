import type { Metadata, Viewport } from 'next';
import './globals.css';
import { AppShell } from '@/components/AppShell';

export const metadata: Metadata = {
  title: 'Potai — Buy, Bid, Property & Services | Zambia',
  description:
    'Potai (Buy in Kaonde) — Zambia’s verified AI-powered marketplace for products, auctions, real estate, land, and local services across Solwezi, Manyama, and Kalumbila.',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Potai',
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: '/logo-mark.svg',
    shortcut: '/logo-mark.svg',
    apple: '/logo-mark.svg',
  },
};

export const viewport: Viewport = {
  themeColor: '#198A00',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
