export type View = { x: number; y: number; z: number }
export type Frame = { x: number; y: number; w: number; h: number }
export type Link = { parent: number; slot: number }
export const home: View = { x: 0, y: 0, z: 1 }
export const unit: Frame = { x: 0, y: 0, w: 1, h: 1 }
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n))

// Relative grid coordinates stay stable as the tree grows. Prefer a free
// cell directly outward from the tapped node, then adjacent angles.
export function layoutTree(links: Link[], slots: number[][][], active: number, solo: boolean) {
  const cells = [{ x: 0, y: 0 }]
  const busy = new Set(['0,0'])
  for (const { parent, slot } of links) {
    const origin = cells[parent],
      [x, y] = slots[parent][slot],
      [cx, cy] = slots[parent][0]
    const dx = x - cx,
      dy = y - cy
    const angle = dx || dy ? Math.atan2(dy, dx) : 0
    const dir =
      Math.abs(dx) * 1.6 < Math.abs(dy)
        ? Math.sign(dy) * 2
        : Math.abs(dy) * 1.6 < Math.abs(dx)
          ? dx > 0
            ? 0
            : 4
          : Math.round((angle * 4) / Math.PI)
    outer: for (let distance = 1; ; distance++) {
      for (const offset of [0, 1, -1, 2, -2]) {
        const a = ((dir + offset) * Math.PI) / 4
        const col = origin.x + distance * Math.round(Math.cos(a)),
          row = origin.y + distance * Math.round(Math.sin(a))
        const key = col + ',' + row
        if (busy.has(key)) continue
        cells.push({ x: col, y: row })
        busy.add(key)
        break outer
      }
    }
  }
  const cur = cells[active],
    parent = active ? cells[links[active - 1].parent] : cur
  const sx = Math.sign(cur.x - parent.x),
    sy = Math.sign(cur.y - parent.y)
  const side = cells.some((c) => c.x !== cur.x && Math.abs(c.x - cur.x) === 1 && Math.abs(c.y - cur.y) <= 1)
  const above = cells.some((c) => c.y !== cur.y && Math.abs(c.y - cur.y) === 1 && Math.abs(c.x - cur.x) <= 1)
  const frames = cells.map((c, i) => {
    if (solo) return unit
    const w = i === active ? (side ? 0.72 : 1) : 0.235,
      h = i === active ? (above ? 0.72 : 1) : 0.23
    return {
      x: 0.5 + 0.135 * sx + (c.x - cur.x) * 0.51 - w / 2,
      y: 0.5 + 0.13 * sy + (c.y - cur.y) * 0.505 - h / 2,
      w,
      h,
    }
  })
  const left = Math.min(0, ...frames.map((f) => f.x)),
    top = Math.min(0, ...frames.map((f) => f.y))
  const bounds = {
    x: left,
    y: top,
    w: Math.max(1, ...frames.map((f) => f.x + f.w)) - left,
    h: Math.max(1, ...frames.map((f) => f.y + f.h)) - top,
  }
  return { frames, bounds }
}
export function fitPath(b: Frame): View {
  const z = 1 / Math.max(b.w, b.h)
  return { z, x: (0.5 - b.x - b.w / 2) * z, y: (0.5 - b.y - b.h / 2) * z }
}
export function bound(cam: View, b: Frame): View {
  const z = clamp(cam.z, Math.min(0.42, fitPath(b).z), 4)
  const room = Math.max(0.21, (z - 1) / 2 + 0.26)
  return {
    z,
    x: clamp(cam.x, -room - (b.x + b.w - 1) * z, room - b.x * z),
    y: clamp(cam.y, -room - (b.y + b.h - 1) * z, room - b.y * z),
  }
}
export function zoomAt(c: View, factor: number, px: number, py: number, b: Frame, dx = 0, dy = 0) {
  const z = clamp(c.z * factor, Math.min(0.42, fitPath(b).z), 4)
  return bound({ z, x: px - ((px - c.x) * z) / c.z + dx, y: py - ((py - c.y) * z) / c.z + dy }, b)
}
