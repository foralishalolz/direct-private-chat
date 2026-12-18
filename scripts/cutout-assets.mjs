import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';

const dir = 'public/cutout-v1';
mkdirSync(dir, { recursive: true });
for (const file of ['ort.wasm.min.mjs', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']) {
  copyFileSync('node_modules/onnxruntime-web/dist/' + file, dir + '/' + file);
}
const model = dir + '/u2netp.onnx';
const sha = '309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8';
const verified = (bytes) => createHash('sha256').update(bytes).digest('hex') === sha;
if (!existsSync(model) || !verified(readFileSync(model))) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetch('https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx', {
        signal: AbortSignal.timeout(45000),
      });
      if (!response.ok) throw Error('Model download failed with status ' + response.status);
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (!verified(bytes)) throw Error('U2Netp checksum mismatch');
      writeFileSync(model, bytes);
      break;
    } catch (err) {
      if (attempt === 3) throw err;
      await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
    }
  }
}
console.log('Cutout worker assets ready');
