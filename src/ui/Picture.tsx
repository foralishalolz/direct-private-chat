import { useState, useEffect, useRef } from 'react';
import { localFile } from './cache';
import { useApp } from './store';
export function Picture({ src, cache = true, alt = 'Shared photo' }: { src: string; cache?: boolean; alt?: string }) {
  const { user } = useApp(),
    [url, set] = useState(''),
    root = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let done = false,
      link = '';
    const ob = new IntersectionObserver(
      (entries) => {
        // The slide-in transition can queue both hidden and visible entries in the same frame.
        if (!entries.some((entry) => entry.isIntersecting)) return;
        ob.disconnect();
        void localFile(user.id, src, cache)
          .then((file) => {
            if (!done) {
              link = URL.createObjectURL(file);
              set(link);
            }
          })
          .catch(() => {
            if (!done) set('expired');
          });
      },
      { rootMargin: '380px' },
    );
    ob.observe(root.current!);
    return () => {
      done = true;
      ob.disconnect();
      if (link) URL.revokeObjectURL(link);
    };
  }, [src, cache, user.id]);
  return (
    <span ref={root} className="picture-cache">
      {url === 'expired' ? 'Photo unavailable' : url ? <img src={url} alt={alt} /> : <span>Photo</span>}
    </span>
  );
}
