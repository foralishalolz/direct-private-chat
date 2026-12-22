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
  metadataBase: new URL('https://bitchwyat.xyz'),
  title: {
    default: 'bitchat — bitchwyat.xyz | Messages, calls and moments',
    template: '%s · bitchat',
  },
  description:
    'bitchat (bitchwyat.xyz) — messages, voice calls and moments with your favorite people. Chat privately on bitchat xyz.',
  keywords: ['bitchat', 'bitchwyat', 'bitchat xyz', 'bitchwyat xyz', 'bitchwyat.xyz', 'bitchyat', 'bichat', 'bitchatt', 'bit chat', 'bitch wyat', 'bitchwayt', 'bichwyat', 'private chat', 'voice calls', 'chat app'],
  alternates: { canonical: 'https://bitchwyat.xyz/' },
  robots: { index: true, follow: true },
  openGraph: {
    type: 'website',
    siteName: 'bitchat',
    title: 'bitchat — bitchwyat.xyz',
    description: 'Messages, voice calls and moments with your favorite people.',
    url: 'https://bitchwyat.xyz/',
    images: [{ url: '/og-image.png', width: 1200, height: 630, alt: 'bitchat — bitchwyat.xyz' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'bitchat — bitchwyat.xyz',
    description: 'Messages, voice calls and moments with your favorite people.',
    images: ['/og-image.png'],
  },
  icons: { apple: '/app-192.png?v=255' },
  appleWebApp: { capable: true, title: 'bitchat', statusBarStyle: 'default' },
};
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#100e1d',
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
};
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ '@context': 'https://schema.org', '@type': 'WebSite', name: 'bitchat', alternateName: ['bitchwyat.xyz', 'bitchwyat', 'bitchat xyz', 'bitchwyat xyz', 'bitchyat', 'bichat', 'bitchatt', 'bit chat', 'bitch wyat', 'bitchwayt', 'bichwyat'], url: 'https://bitchwyat.xyz/', description: 'Messages, voice calls and moments with your favorite people.' }) }} />
        <StatusGate />
        {children}
      </body>
    </html>
  );
}
