import { useLayoutEffect, useRef, useEffect, useState } from 'react'
import type { Frame, View } from './viewport'
import { paintLight } from './light'

type Props = { source: Frame; camera: View; inspecting: boolean; art: number }
const pct = (n: number) => n * 100 + '%'

export default function MapLight({ source, camera, inspecting, art }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const canvas = ref.current!
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const texture = ctx.createImageData(canvas.width, canvas.height)
    const reduce = matchMedia('(prefers-reduced-motion: reduce)')
    let animation = 0,
      last = -Infinity
    function draw(now: number) {
      if (document.hidden) return
      if (now - last >= 1000 / 26) {
        paintLight(texture.data, texture.width, texture.height, reduce.matches ? 0 : now * 0.00091)
        ctx!.putImageData(texture, 0, 0)
        last = now
      }
      if (!reduce.matches) animation = requestAnimationFrame(draw)
    }
    const resume = () => {
      cancelAnimationFrame(animation)
      last = -Infinity
      draw(performance.now())
    }
    resume()
    reduce.addEventListener('change', resume)
    document.addEventListener('visibilitychange', resume)
    return () => {
      cancelAnimationFrame(animation)
      reduce.removeEventListener('change', resume)
      document.removeEventListener('visibilitychange', resume)
    }
  }, [])
  const [tint, setTint] = useState(0)
  useEffect(() => {
    if (!art) {
      setTint(0)
      return
    }
    const image = new Image()
    image.onload = () => {
      const tile = document.createElement('canvas')
      tile.width = tile.height = 16
      const ctx = tile.getContext('2d')
      if (!ctx) return
      ctx.drawImage(image, 0, 0, 16, 16)
      const rgba = ctx.getImageData(0, 0, 16, 16).data
      let warmth = 0,
        weight = 0
      for (let i = 0; i < rgba.length; i += 4) {
        warmth += (rgba[i] - rgba[i + 1]) * rgba[i + 3]
        weight += rgba[i + 3]
      }
      // Bias cooler glass toward cyan and warmer metal toward violet,
      // keeping both ends in the same blue palette.
      setTint(Math.tanh(warmth / (Math.max(1, weight) * 55)))
    }
    image.src = '/thumb/' + art + '.png'
    return () => {
      image.onload = null
    }
  }, [art])
  // Camera changes track the nodes immediately. Only a change of branch
  // eases the position of the source within that plane.
  const { x, y, z } = camera
  return (
    <div className={'map-light' + (inspecting ? ' inspecting' : '')} aria-hidden>
      <div className="light-window">
        <div
          className="light-plane"
          style={{ transform: 'translate(' + pct(x) + ',' + pct(y) + ') scale(' + z + ')' }}
        >
          <div
            className="light-source"
            style={{
              left: pct(source.x),
              top: pct(source.y),
              width: pct(source.w),
              height: pct(source.h),
            }}
          >
            <div
              className="light-radius"
              style={{ transform: 'scale(' + (inspecting ? 1 : 1 / Math.pow(Math.max(1, z), 0.54)) + ')' }}
            >
              <canvas
                style={{ filter: 'hue-rotate(' + tint * 11 + 'deg)', rotate: tint * 5 + 'deg' }}
                ref={ref}
                width="192"
                height="160"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
