import type { MetadataRoute } from 'next';
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'bitchat',
    short_name: 'bitchat',
    description: 'Messages, moments and calls.',
    start_url: '/',
    display: 'standalone',
    background_color: '#100e1d',
    theme_color: '#100e1d',
    icons: [
      { src: '/app-192.png?v=253', sizes: '192x192', type: 'image/png' },
      { src: '/app-512.png?v=253', sizes: '512x512', type: 'image/png' },
    ],
  };
}
