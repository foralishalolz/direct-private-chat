import { copyFileSync, mkdirSync, readdirSync } from 'node:fs';
const dest = 'public/portrait-v1',
  src = 'node_modules/@mediapipe/selfie_segmentation';
mkdirSync(dest, { recursive: true });
for (const file of readdirSync(src))
  if (/\.(?:wasm|js|binarypb|tflite|data)$/.test(file)) copyFileSync(src + '/' + file, dest + '/' + file);
