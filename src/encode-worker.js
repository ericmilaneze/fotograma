import { GIFEncoder, quantize, applyPalette } from "gifenc";

// Fully composited frames may contain more than one GIF palette.
function indexed(f, transparent, paletteLimit) {
  const rgba = f.data.data;
  const palette = transparent ? [[0, 0, 0]] : [],
    map = new Map();
  const indices = new Uint8Array(f.pixels.length);
  for (let i = 0; i < indices.length; i++) {
    const key = f.pixels[i];
    if (!key) continue;
    if (!map.has(key)) {
      if (palette.length === paletteLimit) {
        const colors = quantize(
          rgba,
          transparent ? paletteLimit - 1 : paletteLimit,
        );
        const approx = applyPalette(rgba, colors);
        if (transparent) {
          colors.unshift([0, 0, 0]);
          for (let j = 0; j < approx.length; j++)
            approx[j] = f.pixels[j] ? approx[j] + 1 : 0;
        }
        return { indices: approx, palette: colors, transparent };
      }
      map.set(key, palette.length);
      palette.push(Array.from(rgba.subarray(4 * i, 4 * i + 3)));
    }
    indices[i] = map.get(key);
  }
  if (palette.length === 1) palette.push([0, 0, 0]);
  return { indices, palette, transparent };
}

const gif = GIFEncoder();
self.onmessage = ({
  data: { data, delay, repeat, needsAlpha, paletteLimit, last },
}) => {
  const frame = { data, pixels: new Uint32Array(data.data.buffer) };
  const { indices, palette, transparent } = indexed(
    frame,
    needsAlpha,
    paletteLimit,
  );
  gif.writeFrame(indices, data.width, data.height, {
    palette,
    transparent,
    dispose: 2,
    delay,
    repeat,
  });
  if (!last) {
    self.postMessage(gif.bytesView().byteLength);
    return;
  }
  gif.finish();
  const bytes = gif.bytesView();
  self.postMessage(bytes, [bytes.buffer]);
};
