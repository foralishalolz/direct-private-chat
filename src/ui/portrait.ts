import type { SelfieSegmentation } from '@mediapipe/selfie_segmentation';

const path = '/portrait-v1/';
let ready: Promise<void> | undefined;
function load() {
  if (!ready)
    ready = new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = path + 'selfie_segmentation.js';
      script.onload = () => resolve();
      script.onerror = () => {
        ready = undefined;
        reject(Error('Portrait unavailable'));
      };
      document.head.appendChild(script);
    });
  return ready;
}

// Process a reduced preview for segmentation and composite against the original at export resolution.
export async function portrait(image: ImageBitmap) {
  await load();
  const Engine = (window as typeof window & { SelfieSegmentation: typeof SelfieSegmentation }).SelfieSegmentation;
  const tool = new Engine({ locateFile: (name) => path + name });
  tool.setOptions({ modelSelection: 0 });
  const source = document.createElement('canvas'),
    cutout = document.createElement('canvas'),
    output = document.createElement('canvas');
  const w = image.width,
    h = image.height,
    k = Math.min(1, 640 / Math.max(w, h));
  source.width = Math.max(1, Math.round(w * k));
  source.height = Math.max(1, Math.round(h * k));
  source.getContext('2d')!.drawImage(image, 0, 0, source.width, source.height);
  cutout.width = output.width = w;
  cutout.height = output.height = h;
  const c = cutout.getContext('2d')!,
    b = output.getContext('2d')!;
  let found = false,
    processed = false;
  tool.onResults(({ segmentationMask }) => {
    const preview = source.getContext('2d')!;
    preview.clearRect(0, 0, source.width, source.height);
    preview.drawImage(segmentationMask, 0, 0, source.width, source.height);
    const pixels = preview.getImageData(0, 0, source.width, source.height).data;
    let count = 0;
    for (let n = 3; n < pixels.length; n += 4) if (pixels[n] > 153) count++;
    processed = true;
    found = count > source.width * source.height * 0.002;
    c.drawImage(segmentationMask, 0, 0, w, h);
  });
  try {
    await tool.send({ image: source });
    if (!processed) throw Error('Portrait unavailable');
    if (!found) throw Error('No person detected');
    c.globalCompositeOperation = 'source-in';
    c.drawImage(image, 0, 0);
    if ('filter' in b) {
      b.filter = 'blur(' + Math.max(4, w * 0.012) + 'px)';
      b.drawImage(image, -w * 0.045, -h * 0.045, w * 1.09, h * 1.09);
      b.filter = 'none';
    } else {
      source.width = 48;
      source.height = Math.max(1, Math.round((48 * h) / w));
      source.getContext('2d')!.drawImage(image, 0, 0, source.width, source.height);
      output.getContext('2d')!.drawImage(source, 0, 0, w, h);
    }
    b.drawImage(cutout, 0, 0);
    return await createImageBitmap(output);
  } finally {
    await tool.close();
  }
}
