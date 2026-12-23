// Use a single exposure adjustment for all channels. The curve lifts deep
// shadows without clipping bright windows or turning pure black into gray.
export function shadowCurve(mean: number, extreme = false) {
  const strength = Math.min(1, Math.max(0, (115 - mean) / 87));
  if (!strength) return;
  const gain = 1 + (extreme ? 6.5 : 2.8) * strength;
  return Uint8ClampedArray.from({ length: 256 }, (_, i) => (gain * i) / (1 + ((gain - 1) * i) / 255));
}

export function liftShadows(ctx: CanvasRenderingContext2D, extreme = false, warm = false) {
  const { width, height } = ctx.canvas;
  const image = ctx.getImageData(0, 0, width, height);
  const pixels = image.data;
  let total = 0,
    samples = 0;
  // Meter the middle of the actual photo, ignoring the display surround.
  const step = Math.max(1, Math.floor(Math.min(width, height) / 48));
  for (let y = Math.floor(height / 6); y < (height * 5) / 6; y += step) {
    for (let x = Math.floor(width / 6); x < (width * 5) / 6; x += step) {
      const i = (width * y + x) * 4;
      total += 0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2];
      samples++;
    }
  }
  const curve = shadowCurve(total / samples, extreme);
  if (!curve && !warm) return;
  // Give the sensor's auto white balance a gentle warm bias without clipping highlights.
  const lut = curve ?? Uint8ClampedArray.from({ length: 256 }, (_, i) => i);
  const red = warm ? lut.map((v) => v + 0.22 * v * (1 - v / 255)) : lut;
  const blue = warm ? lut.map((v) => v * 0.87) : lut;
  for (let i = 0; i < pixels.length; i += 4) {
    pixels[i] = red[pixels[i]];
    pixels[i + 1] = lut[pixels[i + 1]];
    pixels[i + 2] = blue[pixels[i + 2]];
  }
  ctx.putImageData(image, 0, 0);
}
