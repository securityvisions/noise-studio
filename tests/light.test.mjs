import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sourceFrame, paintLight } from '../src/light.ts'
import { unit, layoutTree } from '../src/viewport.ts'

test('empty catalog has a valid frame while loading', () => {
  const f = sourceFrame(unit, [], 0)
  assert.deepEqual([f.x, f.y], [0.5, 0.5])
  assert.ok(f.w > 0 && f.h > 0)
})
test('only the active hub and occupied slots affect the light footprint', () => {
  const slots = [
    [50, 47],
    [40, 34],
    [90, 84],
  ]
  for (const portrait of [true, false])
    for (const solo of [true, false])
      for (let depth = 0; depth <= 5; depth++) {
        const links = Array.from({ length: depth }, (_, i) => ({ parent: i, slot: 1 }))
        const active = layoutTree(
          links,
          Array.from({ length: depth + 1 }, () => [[50, 47], portrait ? [50, 84] : [84, 47]]),
          depth,
          solo,
        ).frames[depth]
        const light = sourceFrame(active, slots, 2)
        const full = sourceFrame(active, slots, 3)
        assert.deepEqual(light, sourceFrame(active, slots.slice(0, 2), 2))
        assert.equal(light.x, active.x + active.w * 0.5)
        assert.equal(light.y, active.y + active.h * 0.47)
        assert.ok(full.w > light.w && full.h > light.h)
        assert.ok(light.w > 0 && light.h > 0)
      }
})
test('light edges are transparent, without jumps in colour or brightness', () => {
  const w = 384,
    h = 320
  const bytes = new Uint8ClampedArray(w * h * 4)
  paintLight(bytes, w, h)
  const at = (x, y) => (y * w + x) * 4
  const mid = at(w / 2, h / 2)
  assert.ok(bytes[mid + 2] > 180 && bytes[mid + 3] === 255)
  let maxChange = 0
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = at(x, y)
      if (!x || !y || x === w - 1 || y === h - 1) assert.equal(bytes[i + 3], 0)
      for (let k = 0; k < 4; k++) {
        if (x) maxChange = Math.max(maxChange, Math.abs(bytes[i + k] - bytes[i - 4 + k]))
        if (y) maxChange = Math.max(maxChange, Math.abs(bytes[i + k] - bytes[i - 4 * w + k]))
      }
    }
  }
  assert.ok(maxChange <= 9, 'largest step = ' + maxChange)
})

test('ambient light moves internally without moving its anchor', () => {
  const a = new Uint8ClampedArray(192 * 160 * 4),
    b = a.slice()
  paintLight(a, 192, 160, 0)
  paintLight(b, 192, 160, 1.4)
  assert.ok(a.filter((v, i) => Math.abs(v - b[i]) > 16).length > 1000)
  for (let i = 3; i < a.length; i += 4) assert.equal(a[i], b[i])
})
