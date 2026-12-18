import '@fontsource/pacifico/latin-400.css';
import '@fontsource/space-grotesk/latin-500.css';
import '@fontsource/bebas-neue/latin-400.css';
import '@fontsource/caveat/latin-600.css';
import '@fontsource/fredoka/latin-500.css';
import '@fontsource/orbitron/latin-600.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import '@fontsource/courgette/latin-400.css';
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
  icons: { apple: '/app-192.png?v=245' },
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
