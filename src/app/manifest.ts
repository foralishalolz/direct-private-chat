import type { MetadataRoute } from 'next';
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'bitchat',
    short_name: 'bitchat',
    description: 'Messages, moments and calls.',
    start_url: '/',
    display: 'standalone',
    background_color: '#050307',
    theme_color: '#050307',
    icons: [
      { src: '/app-192.png?v=248', sizes: '192x192', type: 'image/png' },
      { src: '/app-512.png?v=248', sizes: '512x512', type: 'image/png' },
    ],
  };
}
