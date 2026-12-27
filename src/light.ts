import type { Frame } from './viewport'

// Coordinates are relative to the map plane, before camera projection.
// The soft pool contracts on sparse branches, while the hub stays put.
export function sourceFrame(frame: Frame, slots: number[][], count: number): Frame {
  const [cx, cy] = slots[0] ?? [50, 50]
  const nodes = slots.slice(0, count)
  const spread = (axis: number, center: number) =>
    Math.max(0, ...nodes.map((node) => Math.abs(node[axis] - center))) / 50
  return {
    x: frame.x + (frame.w * cx) / 100,
    y: frame.y + (frame.h * cy) / 100,
    w: frame.w * (0.76 + 0.3 * spread(0, cx)),
    h: frame.h * (0.84 + 0.23 * spread(1, cy)),
  }
}

// One small continuous texture. Its outer pixels are transparent, so the
// map can move past the viewport edge without revealing the texture bounds.
// The palette and intensity never depend on the number of ancestors.
export function paintLight(pixels: Uint8ClampedArray, w: number, h: number, phase = 0) {
  const wave = Math.sin(phase),
    swell = Math.sin(phase * 1.37),
    tide = Math.sin(phase * 0.71)
  let i = 0
  for (let row = 0; row < h; row++) {
    const y = (2 * row) / (h - 1) - 1
    for (let col = 0; col < w; col++) {
      const x = (2 * col) / (w - 1) - 1
      const u = x - 0.052 * Math.sin(6 * y + phase) - 0.036 * tide
      const v = y + 0.096 * Math.sin(3.9 * x + phase * 0.8) + 0.03 * Math.sin(9 * x - phase)
      const r = u * u + v * v
      const sky = Math.exp(-4.1 * r)
      const blue = Math.exp(-10 * u * u - 12 * v * v)
      const ice = Math.exp(-41 * (u + 0.13 + 0.055 * swell) ** 2 - 25 * (v - 0.065 * wave) ** 2)
      const violet = Math.exp(-24 * (u - 0.2 + 0.056 * tide) ** 2 - 19 * (v + 0.08 * swell) ** 2)
      // Premix with the night colour, then fade the low-energy tail.
      const t = Math.max(0, Math.min(1, (1 - Math.max(Math.abs(x), Math.abs(y))) * 3))
      pixels[i++] = 3 + 8 * sky + 12 * blue + 10 * ice + 74 * violet
      pixels[i++] = 4 + 19 * sky + 43 * blue + 101 * ice + 8 * violet
      pixels[i++] = 9 + 65 * sky + 127 * blue + 66 * ice + 99 * violet
      pixels[i++] = 255 * t * t * (3 - 2 * t)
    }
  }
}
