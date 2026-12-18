// Only the 320 px preview and its mask cross the worker boundary.
import { env, InferenceSession, Tensor } from './cutout-v1/ort.wasm.min.mjs';
const assets = new URL('./cutout-v1/', self.location.href).href;
env.wasm.wasmPaths = assets;
env.wasm.numThreads = 1;
env.wasm.proxy = false;
env.logLevel = 'error';
let session;
self.onmessage = async ({ data: pixels }) => {
  try {
    if (!session) {
      session = await InferenceSession.create(assets + 'u2netp.onnx', {
        executionProviders: ['wasm'],
        graphOptimizationLevel: 'all',
      });
    }
    self.postMessage('ready');
    const n = 320 * 320;
    const input = new Float32Array(n * 3);
    const means = [0.485, 0.456, 0.406],
      std = [0.229, 0.224, 0.225];
    for (let c = 0; c < 3; c++) {
      for (let p = 0; p < n; p++) input[c * n + p] = (pixels[p * 4 + c] / 255 - means[c]) / std[c];
    }
    const output = session.outputNames[0];
    const result = await session.run({ [session.inputNames[0]]: new Tensor('float32', input, [1, 3, 320, 320]) }, [
      output,
    ]);
    const confidence = result[output].data;
    const mask = new Uint8ClampedArray(n);
    let count = 0;
    for (let i = 0; i < n; i++) {
      const t = Math.max(0, Math.min(1, (confidence[i] - 0.14) / 0.72));
      mask[i] = 255 * t * t * (3 - 2 * t);
      if (mask[i] > 127) count++;
    }
    if (count < 48 || count > n * 0.997) self.postMessage('empty');
    else self.postMessage(mask, [mask.buffer]);
  } catch {
    self.postMessage('error');
  }
};
