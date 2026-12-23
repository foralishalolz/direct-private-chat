// Original interface symbols on a common 24 pt grid. Use the same ref,
// accessible name and stroke API as the rest of the icon set.
import { createLucideIcon } from 'lucide-react';
const draw = (name: string, ...paths: string[]) =>
  createLucideIcon(
    name,
    paths.map((d, index) => ['path', { d, key: String(index) }]),
  );

export const Camera = draw(
  'camera',
  'M7.4 5.8 8.56 4c.32-.45.69-.69 1.36-.69h4.16c.64 0 1.04.24 1.36.69l1.16 1.8h2.5c2.1 0 3 1.12 3 3.02v8.68c0 1.95-1 3.05-3 3.05H4.9c-2 0-3-1.1-3-3.05V8.82c0-1.9.9-3.02 3-3.02Z',
  'M16.33 12.98a4.33 4.33 0 1 1-8.66 0 4.33 4.33 0 1 1 8.66 0ZM18.82 8.87h.05',
);
export const Search = draw('search', 'M16.9 9.9a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM15.12 15.12l6.1 6.1');
export const Mic = draw(
  'mic',
  'M8.86 5.25a3.14 3.14 0 0 1 6.28 0v6a3.14 3.14 0 0 1-6.28 0Z',
  'M5.5 10.2v.85a6.5 6.5 0 0 0 13 0v-.85M12 17.6v4.2m-3.13 0h6.26',
);
export const Bell = draw(
  'bell',
  'M6.02 8.23a5.98 5.98 0 0 1 11.96 0c0 5.33 2.37 5.44 2.37 7.45 0 .97-.69 1.49-1.65 1.49H5.3c-.96 0-1.65-.52-1.65-1.49 0-2.01 2.37-2.12 2.37-7.45ZM9.52 20.12q2.48 3.38 4.96 0',
);
export const Heart = draw(
  'heart',
  'M12 21.23C9.97 19.88 2 14.38 2 8.32 2 4.95 4.35 2.8 7.42 2.8c2.06 0 3.75 1.18 4.58 2.91.83-1.73 2.52-2.91 4.58-2.91C19.65 2.8 22 4.95 22 8.32c0 6.06-7.97 11.56-10 12.91Z',
);
export const Bookmark = draw(
  'bookmark',
  'M5.16 5.1c0-1.9 1-2.7 2.8-2.7h8.08c1.8 0 2.8.8 2.8 2.7v15.7q0 1.27-1.08.52L12 17.37l-5.76 3.95q-1.08.75-1.08-.52Z',
);
export const Share = draw(
  'share',
  'M12 14V2m-4.1 4.1L12 2l4.1 4.1',
  'M8 9H6.5C4.7 9 4 9.8 4 11.6v7.5c0 1.8.7 2.6 2.5 2.6h11c1.8 0 2.5-.8 2.5-2.6v-7.5C20 9.8 19.3 9 17.5 9H16',
);
export const Send = createLucideIcon('send', [
  [
    'path',
    {
      key: 'plane',
      fill: 'currentColor',
      stroke: 'none',
      d: 'M3.7 8.4 18.9 2.9c1.7-.6 2.9.6 2.3 2.3L15.7 20.4c-.61 1.69-2.78 1.82-3.59.22l-2.43-4.87a3 3 0 0 0-1.34-1.34l-4.86-2.43C1.88 11.18 2 9 3.7 8.4Z',
    },
  ],
  [
    'path',
    {
      key: 'fold',
      fill: '#90ceff',
      fillOpacity: '.25',
      stroke: 'none',
      d: 'M9.1 14.99 20.89 3.36c.5.43.6 1.03.31 1.84L15.7 20.4c-.61 1.69-2.78 1.82-3.59.22l-2.43-4.87a3 3 0 0 0-.58-.76Z',
    },
  ],
]);
export const Menu = draw('menu', 'M3 5.75h18M3 12h18M3 18.25h18');
export const Plus = draw('plus', 'M12 3.8v16.4M3.8 12h16.4');
export const X = draw('x', 'M5.6 5.6 18.4 18.4M5.6 18.4 18.4 5.6');
export const Smile = draw(
  'smile',
  'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM8.5 9.38v.82m7-.82v.82M7.97 14q4.03 5.44 8.06 0',
);
export const AudioLines = draw(
  'audio-lines',
  'M2.6 10.2v3.6m3.77-7v10.4m3.75-14v17.6m3.76-12.5v7.4m3.75-10.5v13.6m3.77-9v4.4',
);
export const MessageSquare = draw(
  'message-square',
  'M21.85 11.45c0 4.84-4.36 8.47-9.85 8.47-.95 0-1.95-.12-2.82-.35-1.34.96-3.12 1.72-5.23 1.78.95-1.02 1.58-2.14 1.78-3.37-2.33-1.6-3.58-3.99-3.58-6.53C2.15 6.57 6.6 3 12 3s9.85 3.57 9.85 8.45Z',
);
export const UserRoundPlus = draw(
  'user-round-plus',
  'M13.7 7.35a4.13 4.13 0 1 1-8.26 0 4.13 4.13 0 1 1 8.26 0Z',
  'M14.9 15.41c-1.56-.78-3.4-1.1-5.33-1.1-4.21 0-7.86 1.78-7.86 5.28 0 .79.36 1.23 1.4 1.23h12.36M19.1 7.7v6.68m-3.34-3.34h6.68',
);
export const Archive = draw(
  'archive',
  'M3.8 8.15v10.23q0 2.52 2.48 2.52h11.44q2.48 0 2.48-2.52V8.15M3.5 3.15h17q1.35 0 1.35 1.35v2.14q0 1.35-1.35 1.35h-17q-1.35 0-1.35-1.35V4.5q0-1.35 1.35-1.35ZM9.43 12.15h5.14',
);
export const Grid3X3 = createLucideIcon(
  'grid-3x3',
  Array.from({ length: 9 }, (_, i) => [
    'rect',
    {
      x: 2.35 + (i % 3) * 6.88,
      y: 2.35 + Math.floor(i / 3) * 6.88,
      width: 5.54,
      height: 5.54,
      rx: 1.24,
      fill: 'currentColor',
      stroke: 'none',
      key: String(i),
    },
  ]),
);
