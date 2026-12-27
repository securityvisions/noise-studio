import { useRef, useState, useEffect, useLayoutEffect } from 'react'
import type { PointerEvent, RefObject } from 'react'
import { bound, zoomAt, home, type View, type Frame } from './viewport'

export function useCamera(
  el: RefObject<HTMLElement | null>,
  bounds: Frame,
  inspecting: boolean,
  disabled: boolean,
) {
  const [view, show] = useState<View>(home)
  const current = useRef(home)
  const target = useRef(home)
  const frame = useRef(0)
  const [boost, magnify] = useState(1)
  useEffect(() => {
    magnify(1)
  }, [inspecting])
  const stopped = () => matchMedia('(prefers-reduced-motion: reduce)').matches
  const set = (c: View) => {
    current.current = c
    show(c)
  }
  function tick() {
    frame.current = 0
    const t = target.current,
      c = current.current
    if (Math.max(Math.abs(t.x - c.x), Math.abs(t.y - c.y), Math.abs(t.z - c.z)) < 0.00025 || stopped()) {
      set(t)
      return
    }
    set({ x: c.x + (t.x - c.x) * 0.24, y: c.y + (t.y - c.y) * 0.24, z: c.z + (t.z - c.z) * 0.24 })
    frame.current = requestAnimationFrame(tick)
  }
  function fly(c: View = home, instant = false) {
    target.current = c
    if (instant) {
      cancelAnimationFrame(frame.current)
      frame.current = 0
      set(c)
    } else if (!frame.current) frame.current = requestAnimationFrame(tick)
  }
  useLayoutEffect(() => () => cancelAnimationFrame(frame.current), [])
  const points = useRef(new Map<number, number[]>())
  const dragged = useRef(false)
  function zoom(factor: number, x = 0, y = 0, dx = 0, dy = 0, direct = false) {
    if (disabled) return
    if (inspecting) {
      magnify((n) => Math.max(1, Math.min(1.65, n * factor)))
      return
    }
    fly(zoomAt(target.current, factor, x, y, bounds, dx, dy), direct)
  }
  useEffect(() => {
    const layer = el.current!
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const r = layer.getBoundingClientRect()
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? r.height : 1)
      const factor = Math.exp(Math.max(-0.32, Math.min(0.32, -dy * (e.ctrlKey ? 0.007 : 0.00155))))
      zoom(factor, (e.clientX - r.left) / r.width - 0.5, (e.clientY - r.top) / r.height - 0.5)
    }
    layer.addEventListener('wheel', wheel, { passive: false })
    return () => layer.removeEventListener('wheel', wheel)
  }, [bounds.x, bounds.y, bounds.w, bounds.h, inspecting, disabled])
  function down(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || disabled) return
    const pts = points.current
    if (!pts.size) dragged.current = false
    if (pts.size >= 2) return
    pts.set(e.pointerId, [e.clientX, e.clientY])
    if (pts.size === 2) dragged.current = true
    const handle = (e.target as Element).closest('button') || e.currentTarget
    handle.setPointerCapture(e.pointerId)
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const pts = points.current,
      prev = pts.get(e.pointerId)
    if (!prev || disabled) return
    const dx = e.clientX - prev[0],
      dy = e.clientY - prev[1]
    if (!dragged.current && Math.hypot(dx, dy) < 5) return
    dragged.current = true
    const r = e.currentTarget.getBoundingClientRect()
    pts.set(e.pointerId, [e.clientX, e.clientY])
    if (pts.size === 2) {
      const other = Array.from(pts).find(([id]) => id !== e.pointerId)![1]
      const d0 = Math.hypot(prev[0] - other[0], prev[1] - other[1])
      const d1 = Math.hypot(e.clientX - other[0], e.clientY - other[1])
      if (d0 > 2)
        zoom(
          d1 / d0,
          ((prev[0] + other[0]) / 2 - r.left) / r.width - 0.5,
          ((prev[1] + other[1]) / 2 - r.top) / r.height - 0.5,
          dx / 2 / r.width,
          dy / 2 / r.height,
          true,
        )
    } else if (!inspecting) {
      const t = target.current
      fly(bound({ ...t, x: t.x + dx / r.width, y: t.y + dy / r.height }, bounds), true)
    }
  }
  const release = (e: PointerEvent) => {
    points.current.delete(e.pointerId)
  }
  return {
    view,
    fly,
    target,
    zoom,
    boost,
    magnify,
    events: {
      onPointerDown: down,
      onPointerMove: move,
      onPointerCancel: release,
      onPointerUp: release,
      onLostPointerCapture: release,
      onClickCapture(e: React.MouseEvent) {
        if (dragged.current && e.detail) {
          e.stopPropagation()
          e.preventDefault()
        }
      },
    },
  }
}
