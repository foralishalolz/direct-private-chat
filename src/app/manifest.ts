import type { MetadataRoute } from 'next';
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'bitchat',
    short_name: 'bitchat',
    description: 'Messages, moments and calls.',
    start_url: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#ffffff',
    icons: [
      { src: '/app-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/app-512.png', sizes: '512x512', type: 'image/png' },
    ],
  };
}
