import type { ReactNode } from 'react';

const glyphs: Record<string, ReactNode> = {
  flame: (
    <path
      fillRule="evenodd"
      d="M12.6 1.1c.25 4.9-5.4 6.7-4.5 11.2-1.1-.68-2-2-2.22-3.59C1 15.7 4.66 23 12 23c7.33 0 11-6.87 7.06-14.38C17.39 5.46 14.98 3.1 12.6 1.1Zm-.11 11c.2 2.46-3.78 3.6-3.78 6.63a3.3 3.3 0 1 0 6.59.06c0-2.13-1.5-5.08-2.81-6.69Z"
    />
  ),
  arrowUp: (
    <path
      d="M12 20V4M5.3 10.8 12 4l6.7 6.8"
      stroke="currentColor"
      strokeWidth="2.65"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  plus: (
    <path d="M12 3.6v16.8M3.6 12h16.8" stroke="currentColor" strokeWidth="2.35" fill="none" strokeLinecap="round" />
  ),
  more: (
    <g>
      <circle cx="4.8" cy="12" r="2.15" />
      <circle cx="12" cy="12" r="2.15" />
      <circle cx="19.2" cy="12" r="2.15" />
    </g>
  ),
  smile: (
    <g>
      <circle cx="12" cy="12" r="9.55" stroke="currentColor" strokeWidth="1.85" fill="none" />
      <ellipse cx="8.65" cy="10" rx="1.15" ry="1.55" />
      <ellipse cx="15.35" cy="10" rx="1.15" ry="1.55" />
      <path d="M7.9 14.3q4.1 5.1 8.2 0" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" />
    </g>
  ),
  addPerson: (
    <g>
      <circle cx="9" cy="7.2" r="4.2" />
      <path d="M1 19.2c0-3.3 3.7-6.1 8-6.1s8 2.8 8 6.1q0 1.5-2 1.5H3q-2 0-2-1.5Z" />
      <path d="M19.3 6v6.4m-3.2-3.2h6.4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </g>
  ),
  notification: (
    <g fill="currentColor">
      <path d="M10.3 3.15a1.7 1.7 0 0 1 3.4 0c3.09.77 5.2 3.31 5.2 7.29 0 1.92.31 3.39 1.33 4.76l.98 1.36c.81 1.15.17 2.37-1.17 2.37H3.96c-1.37 0-2.01-1.22-1.17-2.37l.96-1.36c1.05-1.37 1.35-2.84 1.35-4.76 0-3.98 2.11-6.52 5.2-7.29Z" />
      <path d="M9.16 20.23a2.88 2.88 0 0 0 5.68 0H9.16Z" />
    </g>
  ),
  silent: (
    <g fill="currentColor">
      <path d="M7.03 5.01c.78-.88 1.92-1.53 3.27-1.86a1.7 1.7 0 0 1 3.4 0c3.09.77 5.2 3.31 5.2 7.29 0 1.68.24 3.01 1.01 4.23ZM5.23 8.89c-.23 2.43-.05 4.54-1.48 6.31l-.96 1.36c-.84 1.15-.2 2.37 1.17 2.37h11.3Zm3.93 11.34a2.88 2.88 0 0 0 5.68 0Z" />
      <path d="m2.8 2.8 18.4 18.4" stroke="currentColor" strokeWidth="2.15" strokeLinecap="round" />
    </g>
  ),
  trash: (
    <path
      fillRule="evenodd"
      d="M9.4 1.5A2.4 2.4 0 0 0 7 3.9v.55H3.04a1.02 1.02 0 0 0 0 2.04h17.92a1.02 1.02 0 1 0 0-2.04H17V3.9a2.4 2.4 0 0 0-2.4-2.4H9.4Zm-.6 2.95V4c0-.42.28-.68.7-.68h5c.42 0 .7.26.7.68v.45H8.8Zm-4.48 3.4.88 12.03c.13 1.79 1.06 2.66 2.83 2.66h7.94c1.77 0 2.7-.87 2.83-2.66l.88-12.03H4.32Zm3.83 2.32a.69.69 0 0 1 .73.66l.38 8.17a.69.69 0 0 1-1.38.08l-.38-8.19a.69.69 0 0 1 .65-.72Zm3.85 0a.69.69 0 0 1 .69.69v8.2a.69.69 0 0 1-1.38 0v-8.2a.69.69 0 0 1 .69-.69Zm3.86 0a.69.69 0 0 1 .65.72l-.39 8.19a.69.69 0 0 1-1.38-.08l.39-8.17a.69.69 0 0 1 .73-.66Z"
    />
  ),
  playpad: (
    <path
      fillRule="evenodd"
      d="M6.71 4.45C3.43 4.45 2.4 7.63 1.27 12.7.33 16.97.66 19.69 3.23 19.69c2.69 0 3.88-3.19 5.65-3.19h6.24c1.77 0 2.96 3.19 5.65 3.19 2.57 0 2.9-2.72 1.96-6.99-1.13-5.07-2.16-8.25-5.44-8.25-2.46 0-2.55.69-5.29.69s-2.83-.69-5.29-.69Zm-.54 3.83a.8.8 0 0 1 1.6 0v1.46h1.46a.8.8 0 0 1 0 1.6H7.77v1.46a.8.8 0 1 1-1.6 0v-1.46H4.71a.8.8 0 0 1 0-1.6h1.46V8.28Zm10.1 3.49a1.2 1.2 0 1 1-2.4 0 1.2 1.2 0 1 1 2.4 0Zm3.04-2.61a1.2 1.2 0 1 1-2.4 0 1.2 1.2 0 1 1 2.4 0Z"
    />
  ),
  filter: (
    <path
      d="M2.6 6.25h18.8M5.7 12h12.6M9.1 17.75h5.8"
      stroke="currentColor"
      strokeWidth="2.15"
      strokeLinecap="round"
      fill="none"
    />
  ),
  compose: (
    <>
      <path
        d="M12.1 4H6.3Q3 4 3 7.4v10.3Q3 21 6.3 21h10.3Q20 21 20 17.7v-6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.85"
        strokeLinecap="round"
      />
      <path d="M8.1 15.55l1.06-3.16 8.8-8.8 2.47 2.46-8.81 8.8-3.15 1.08q-.54.13-.37-.38ZM18.8 2.74l1.08-1.08q.93-.94 1.88 0l.56.58q.98.94.03 1.87L21.26 5.2z" />
    </>
  ),
  moon: (
    <path d="M20.87 15.27c.63-.33 1.15.16.87.91A10.38 10.38 0 1 1 8.06 2.19c.78-.32 1.29.2.96.89A9.25 9.25 0 0 0 20.87 15.27Z" />
  ),
  search: (
    <g fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
      <circle cx="10.15" cy="10.1" r="7.05" />
      <path d="M15.4 15.35 21 21" />
    </g>
  ),
  mic: (
    <>
      <rect x="8.35" y="1" width="7.3" height="13.85" rx="3.65" />
      <path
        d="M5.15 10.8v.7a6.85 6.85 0 0 0 13.7 0v-.7M12 18.7v3.6M9.05 22.4h5.9"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.85"
        strokeLinecap="round"
      />
    </>
  ),
  Messages: (
    <path d="M12 2.4C5.5 2.4.55 6.59.55 11.83c0 2.93 1.69 5.66 4.39 7.37-.33 1.1-1.28 2.34-2.31 3.15-.43.35-.28.76.22.73 2.82-.21 5.25-1.21 6.51-2.07.87.16 1.75.23 2.64.23 6.44 0 11.45-4.2 11.45-9.41C23.45 6.59 18.44 2.4 12 2.4Z" />
  ),
  Moments: (
    <>
      <path
        fillRule="evenodd"
        d="M7.9 1.8h8.2c4.13 0 6.1 1.97 6.1 6.1v8.2c0 4.13-1.97 6.1-6.1 6.1H7.9c-4.13 0-6.1-1.97-6.1-6.1V7.9c0-4.13 1.97-6.1 6.1-6.1Zm2.05 6.62c-.63-.37-1.28-.03-1.28.68v5.85c0 .73.7 1.04 1.29.71l5.54-3.07c.57-.33.57-.98 0-1.3Z"
      />
      <circle cx="17.9" cy="6" r="1.3" fill="var(--dock-cut, white)" />
    </>
  ),
  Phone: (
    <path d="M4.44 1.56C5.67.44 6.89.78 7.72 1.94l2.37 3.67c.68 1.07.49 1.92-.3 2.75L8.32 9.78c-.37.37-.36.81-.15 1.21 1.04 2.03 2.97 3.95 4.93 4.91.43.21.85.21 1.22-.17l1.41-1.47c.81-.81 1.67-.96 2.72-.31l3.66 2.38c1.23.84 1.47 2.05.41 3.32l-1.15 1.4c-1.4 1.65-3.12 2.22-5.34 1.52-6.46-2.01-12.76-8.35-14.64-14.65C.71 5.71 1.2 4.09 2.97 2.7Z" />
  ),
  Profile: (
    <path
      fillRule="evenodd"
      d="M12 1a11 11 0 1 0 0 22 11 11 0 0 0 0-22Zm0 4.46c2 0 3.5 1.67 3.5 3.7 0 2.13-1.55 3.81-3.5 3.81s-3.5-1.68-3.5-3.81c0-2.03 1.52-3.7 3.5-3.7ZM5.6 18.4c.8-2.5 3.32-3.94 6.4-3.94s5.6 1.44 6.4 3.94a9.04 9.04 0 0 1-12.8 0Z"
    />
  ),
  wave: (
    <path
      d="M2 10v4M6 7v10M10 2v20M14 5v14M18 8v8M22 10v4"
      stroke="currentColor"
      strokeWidth="2.25"
      strokeLinecap="round"
      fill="none"
    />
  ),
  heart: <path d="M12 22C9 19.5 1 14.3 1 7.9a5.86 5.86 0 0 1 11-2.7 5.86 5.86 0 0 1 11 2.7c0 6.4-8 11.6-11 14.1Z" />,
  back: (
    <path
      d="M15.3 4 7.1 12l8.2 8"
      stroke="currentColor"
      strokeWidth="2.65"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  right: (
    <path
      d="m8.8 4.5 7.5 7.5-7.5 7.5"
      stroke="currentColor"
      strokeWidth="3.25"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  share: (
    <path
      d="M21.7 2.8 2 4.3l7.92 6.8 2.46 10.13 9.32-18.43-11.78 8.3"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  comment: (
    <path
      d="M12 2.3a9.64 9.64 0 1 0 4.95 17.9l4.79 1.55-1.55-4.68A9.65 9.65 0 0 0 12 2.3Z"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinejoin="round"
    />
  ),
};
export function Icon({ name, size = 24, className = '' }: { name: string; size?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} fill="currentColor" aria-hidden="true" viewBox="0 0 24 24">
      {glyphs[name]}
    </svg>
  );
}

export const Bin = ({ size = 21, className = '' }: { size?: number; className?: string }) => (
  <Icon name="trash" size={size} className={className} />
);
export const AlertIcon = ({ size = 22, muted = false }: { size?: number; muted?: boolean }) => (
  <Icon name={muted ? 'silent' : 'notification'} size={size} />
);
