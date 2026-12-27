import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile, stat } from 'node:fs/promises'
import { branchCount, groupMap, inside, locate } from '../src/layout.ts'
import { iranIds, genre } from '../src/data.ts'

test('every input has one reachable leaf and each view has at most eleven objects', () => {
  const genres = Array.from({ length: 6291 }, (_, i) => ({
    id: i,
    name: i % 3 ? 'rock' : 'other',
    top: (i * 43) % 22649,
    left: (i * 17) % 1501,
    weight: i % 160,
  }))
  const roots = groupMap(genres),
    seen = []
  function visit(g, depth) {
    assert.ok(depth <= 6)
    if (g.indexes.length === 1) {
      assert.equal(branchCount(g, genres), 0)
      seen.push(g.anchor)
      return
    }
    const next = inside(g, genres)
    assert.equal(branchCount(g, genres), next.length - 1)
    assert.ok(next.length <= 11)
    next.forEach((group) => visit(group, depth + 1))
  }
  roots.forEach((g) => visit(g, 1))
  assert.deepEqual(
    seen.sort((a, b) => a - b),
    genres.map((g) => g.id),
  )
  for (const i of [0, 3, 48, 3314, 6225]) {
    const leaf = locate(i, roots, genres).at(-1)
    assert.ok((leaf ? inside(leaf, genres) : roots).some((g) => g.indexes.length === 1 && g.anchor === i))
  }
})

test('each Persian genre has distinct artwork and every model has its HD render', async () => {
  const arts = iranIds.map((id) => genre({ id, name: 'persian' }, 'fa').art)
  assert.equal(new Set(arts).size, 16)
  for (let i = 0; i < 27; i++) {
    const png = await readFile('public/sculpt/' + i + '.png')
    assert.equal(png.readUInt32BE(16), 1080)
    assert.equal(png.readUInt32BE(20), 1080)
    assert.ok((await stat(i ? 'public/sculpt/' + i + '.mp4' : 'public/noise/disc-hd.mp4')).size > 10000)
  }
})

import { zoomAt, home, layoutTree, fitPath, unit } from '../src/viewport.ts'
test('zoom preserves the map coordinate under the pointer and reverses cleanly', () => {
  for (const vertical of [false, true]) {
    const p = { x: 0.31, y: -0.24 }
    const after = zoomAt(home, 1.45, p.x, p.y, unit)
    assert.ok(Math.abs((p.x - after.x) / after.z - p.x) < 1e-9)
    assert.ok(Math.abs((p.y - after.y) / after.z - p.y) < 1e-9)
    const inverse = zoomAt(after, 1 / 1.45, p.x, p.y, unit)
    assert.ok(Math.abs(inverse.x) + Math.abs(inverse.y) + Math.abs(inverse.z - 1) < 1e-9)
  }
})

test('directions, collision avoidance, solo and overview framing', () => {
  const slots = [
    [50, 47],
    [34, 81],
    [24, 48],
    [76, 45],
    [64, 16],
    [34, 81],
  ]
  const links = [1, 2, 3, 4, 5].map((slot) => ({ parent: 0, slot }))
  const { frames, bounds } = layoutTree(links, [slots], 0, false)
  const [root, down, left, right, up] = frames
  const x = (f) => f.x + f.w / 2,
    y = (f) => f.y + f.h / 2
  assert.ok(y(down) > y(root) && x(down) === x(root))
  assert.ok(x(left) < x(root) && x(right) > x(root) && y(up) < y(root))
  assert.deepEqual(layoutTree(links, [slots], 1, true).frames[1], unit)
  const fit = fitPath(bounds)
  for (const [i, f] of frames.entries()) {
    assert.ok(
      !frames
        .slice(i + 1)
        .some((t) => t.x < f.x + f.w && f.x < t.x + t.w && t.y < f.y + f.h && f.y < t.y + t.h),
    )
    for (const [pos, size] of [
      ['x', 'w'],
      ['y', 'h'],
    ]) {
      const start = (f[pos] - 0.5) * fit.z + 0.5 + fit[pos]
      assert.ok(start >= -1e-8 && start + f[size] * fit.z <= 1.000001)
    }
  }
})
test('Iranian hip hop expands to real subgenres with a reversible path', () => {
  const names = [
    'persian pop',
    'classic persian pop',
    'persian hip hop',
    'persian melodic rap',
    'persian drill',
    'persian electronic',
  ]
  const data = names.map((name, i) => ({
    id: [832, 1948, 1649, 3101, 3952, 2811][i],
    name,
    left: i,
    top: i,
    weight: 10,
  }))
  const roots = groupMap(data)
  assert.deepEqual(
    locate(3, roots, data).map((g) => g.anchor),
    [0, 2],
  )
  assert.deepEqual(
    locate(1, roots, data).map((g) => g.anchor),
    [0],
  )
})
