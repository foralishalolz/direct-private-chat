import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '@fontsource-variable/inter/opsz.css';
import '@fontsource/noto-color-emoji';
import '@fontsource/playfair-display/latin-500.css';
import '@fontsource/dancing-script/latin-600.css';
import '@fontsource/nunito/latin-700.css';
import '@fontsource/archivo-black/latin-400.css';
import './globals.css';
import StatusGate from '@/ui/StatusGate';

export const metadata: Metadata = {
  title: 'bitchat',
  description: 'Messages, calls and moments with your favorite people.',
  icons: { apple: '/app-192.png' },
  appleWebApp: { capable: true, title: 'bitchat', statusBarStyle: 'default' },
};
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#050307',
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
};
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <StatusGate />
        {children}
      </body>
    </html>
  );
}
