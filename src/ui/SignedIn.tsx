'use client';

import dynamic from 'next/dynamic';

// Split at a client boundary so the public page never has to load chat or camera code.
export default dynamic(() => import('./App'));
