import type { CSSProperties } from 'react';
export function track(value: number, min: number, max: number): CSSProperties {
  return { '--percent': Math.min(100, Math.max(0, ((value - min) * 100) / (max - min || 1))) + '%' } as CSSProperties;
}
