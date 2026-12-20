import type { MetadataRoute } from 'next';

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: 'https://bitchwyat.xyz/',
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 1,
    },
    { url: 'https://bitchwyat.xyz/about', lastModified: new Date(), changeFrequency: 'monthly', priority: 0.8 },
  ];
}
