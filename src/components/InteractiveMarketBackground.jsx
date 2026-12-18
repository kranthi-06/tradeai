import { useEffect, useRef } from 'react'

export default function InteractiveMarketBackground({ isDark = true }) {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

    let rafId = 0
    let width = window.innerWidth
    let height = window.innerHeight
    let dpr = Math.min(window.devicePixelRatio || 1, 2)

    const pointer = {
      x: width * 0.55,
      y: height * 0.35,
      targetX: width * 0.55,
      targetY: height * 0.35,
      active: false,
    }
    let scrollY = window.scrollY || 0

    // Seed faint ambient candlestick silhouettes for depth
    const candles = Array.from({ length: 18 }, (_, i) => ({
      xFrac: (i + 0.5) / 18 + (Math.sin(i * 3.1) * 0.018),
      yFrac: 0.14 + ((i * 37) % 72) / 100,
      bodyH: 10 + ((i * 19) % 24),
      wickTop: 5 + ((i * 11) % 12),
      wickBot: 5 + ((i * 13) % 12),
      bull: i % 3 !== 1,
      drift: 0.12 + (i % 5) * 0.04,
      phase: i * 1.17,
    }))

    // Live-feeling telemetry signal lines (price & neural traces)
    const traces = [
      { baseY: 0.24, amp: 26, freq: 0.0026, speed: 0.00055, phase: 0.2, width: 1.35, kind: 'bull' },
      { baseY: 0.52, amp: 34, freq: 0.0021, speed: -0.00042, phase: 1.8, width: 1.15, kind: 'accent' },
      { baseY: 0.78, amp: 24, freq: 0.0030, speed: 0.00048, phase: 3.4, width: 1.1, kind: 'bear' },
      { baseY: 0.38, amp: 18, freq: 0.0036, speed: -0.00035, phase: 4.9, width: 0.9, kind: 'neutral' },
    ]

    const resize = () => {
      width = window.innerWidth
      height = window.innerHeight
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    const handlePointerMove = (e) => {
      pointer.targetX = e.clientX
      pointer.targetY = e.clientY
      pointer.active = true
    }

    const handlePointerLeave = () => {
      pointer.active = false
    }

    const handleScroll = () => {
      scrollY = window.scrollY || 0
    }

    resize()
    window.addEventListener('resize', resize)
    window.addEventListener('pointermove', handlePointerMove, { passive: true })
    window.addEventListener('pointerleave', handlePointerLeave)
    window.addEventListener('scroll', handleScroll, { passive: true })

    const palette = isDark
      ? {
          gridLine: 'rgba(148, 163, 184, 0.055)',
          gridMajor: 'rgba(148, 163, 184, 0.09)',
          crosshair: 'rgba(0, 208, 132, 0.16)',
          nodeGlow: 'rgba(0, 208, 132, 0.28)',
          bull: 'rgba(0, 208, 132, 0.22)',
          bullPulse: 'rgba(0, 208, 132, 0.75)',
          bear: 'rgba(255, 77, 106, 0.18)',
          bearPulse: 'rgba(255, 77, 106, 0.65)',
          accent: 'rgba(56, 189, 248, 0.16)',
          accentPulse: 'rgba(56, 189, 248, 0.65)',
          neutral: 'rgba(148, 163, 184, 0.11)',
          neutralPulse: 'rgba(203, 213, 225, 0.45)',
          candleBull: 'rgba(0, 208, 132, 0.10)',
          candleBear: 'rgba(255, 77, 106, 0.085)',
          readout: 'rgba(148, 163, 184, 0.42)',
        }
      : {
          gridLine: 'rgba(15, 23, 42, 0.045)',
          gridMajor: 'rgba(15, 23, 42, 0.075)',
          crosshair: 'rgba(0, 153, 99, 0.18)',
          nodeGlow: 'rgba(0, 153, 99, 0.24)',
          bull: 'rgba(0, 153, 99, 0.18)',
          bullPulse: 'rgba(0, 153, 99, 0.62)',
          bear: 'rgba(225, 29, 72, 0.14)',
          bearPulse: 'rgba(225, 29, 72, 0.52)',
          accent: 'rgba(2, 132, 199, 0.14)',
          accentPulse: 'rgba(2, 132, 199, 0.55)',
          neutral: 'rgba(71, 85, 105, 0.1)',
          neutralPulse: 'rgba(71, 85, 105, 0.35)',
          candleBull: 'rgba(0, 153, 99, 0.09)',
          candleBear: 'rgba(225, 29, 72, 0.075)',
          readout: 'rgba(51, 65, 85, 0.45)',
        }

    const traceColors = {
      bull: [palette.bull, palette.bullPulse],
      bear: [palette.bear, palette.bearPulse],
      accent: [palette.accent, palette.accentPulse],
      neutral: [palette.neutral, palette.neutralPulse],
    }

    const drawFrame = (now) => {
      // Smooth cursor easing
      pointer.x += (pointer.targetX - pointer.x) * 0.08
      pointer.y += (pointer.targetY - pointer.y) * 0.08

      ctx.clearRect(0, 0, width, height)

      // 1. Subtle coordinate trading grid with scroll parallax
      const cell = width < 640 ? 48 : 64
      const offsetY = -((scrollY * 0.18) % cell)

      ctx.lineWidth = 1
      ctx.beginPath()
      for (let x = 0; x <= width; x += cell) {
        ctx.moveTo(x + 0.5, 0)
        ctx.lineTo(x + 0.5, height)
      }
      for (let y = offsetY; y <= height; y += cell) {
        ctx.moveTo(0, y + 0.5)
        ctx.lineTo(width, y + 0.5)
      }
      ctx.strokeStyle = palette.gridLine
      ctx.stroke()

      // Highlight grid intersections near the pointer
      if (pointer.active) {
        const radius = 190
        const startX = Math.floor((pointer.x - radius) / cell) * cell
        const startY = Math.floor((pointer.y - radius - offsetY) / cell) * cell + offsetY
        for (let gx = startX; gx <= pointer.x + radius; gx += cell) {
          for (let gy = startY; gy <= pointer.y + radius; gy += cell) {
            const dist = Math.hypot(gx - pointer.x, gy - pointer.y)
            if (dist < radius) {
              const alpha = (1 - dist / radius) * 0.75
              ctx.fillStyle = isDark
                ? `rgba(0, 208, 132, ${0.28 * alpha})`
                : `rgba(0, 153, 99, ${0.24 * alpha})`
              ctx.beginPath()
              ctx.arc(gx, gy, 1.8 + alpha * 1.4, 0, Math.PI * 2)
              ctx.fill()
            }
          }
        }
      }

      // 2. Faint drifting ambient candlesticks
      for (const c of candles) {
        const x = c.xFrac * width
        const driftOffset = prefersReduced ? 0 : Math.sin(now * 0.00035 * c.drift + c.phase) * 16
        const parallaxY = ((scrollY * 0.08 * (c.bull ? 1 : -0.6)) % (height * 0.25))
        const y = c.yFrac * height + driftOffset - parallaxY
        const color = c.bull ? palette.candleBull : palette.candleBear

        ctx.strokeStyle = color
        ctx.fillStyle = color
        ctx.lineWidth = 1.2
        ctx.beginPath()
        ctx.moveTo(x, y - c.wickTop)
        ctx.lineTo(x, y + c.bodyH + c.wickBot)
        ctx.stroke()

        ctx.fillRect(x - 3.5, y, 7, c.bodyH)
      }

      // 3. Interactive neural / market telemetry traces with sliding pulses
      const step = width < 640 ? 22 : 18
      for (const t of traces) {
        const [lineColor, pulseColor] = traceColors[t.kind]
        const baseY = t.baseY * height - ((scrollY * 0.05) % 90)
        const tTime = prefersReduced ? 0 : now * t.speed

        ctx.beginPath()
        ctx.strokeStyle = lineColor
        ctx.lineWidth = t.width

        const pts = []
        for (let x = -step; x <= width + step; x += step) {
          const wave =
            Math.sin(x * t.freq + tTime * 2.2 + t.phase) * t.amp +
            Math.sin(x * t.freq * 2.3 - tTime * 1.4 + t.phase) * (t.amp * 0.35)

          let bend = 0
          if (pointer.active) {
            const dx = x - pointer.x
            const dy = baseY + wave - pointer.y
            const dist = Math.hypot(dx, dy)
            if (dist < 220) {
              const force = (1 - dist / 220)
              bend = Math.sign(dy || 1) * force * force * 24
            }
          }
          const y = baseY + wave + bend
          pts.push({ x, y })
          if (x === -step) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        ctx.stroke()

        // Sliding signal node along trace
        if (!prefersReduced && pts.length > 2) {
          const progress = ((now * (0.00009 + Math.abs(t.speed) * 0.14) + t.phase) % 1)
          const idx = Math.floor(progress * (pts.length - 1))
          const p = pts[idx]
          ctx.fillStyle = pulseColor
          ctx.beginPath()
          ctx.arc(p.x, p.y, 2.6, 0, Math.PI * 2)
          ctx.fill()

          ctx.strokeStyle = lineColor
          ctx.lineWidth = 1
          ctx.beginPath()
          ctx.arc(p.x, p.y, 7.5, 0, Math.PI * 2)
          ctx.stroke()
        }
      }

      // 4. Subtle institutional cursor crosshair guide lines
      if (pointer.active) {
        const len = 130
        const gx = ctx.createLinearGradient(pointer.x - len, pointer.y, pointer.x + len, pointer.y)
        gx.addColorStop(0, 'rgba(0, 208, 132, 0)')
        gx.addColorStop(0.5, palette.crosshair)
        gx.addColorStop(1, 'rgba(0, 208, 132, 0)')

        ctx.strokeStyle = gx
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(pointer.x - len, pointer.y + 0.5)
        ctx.lineTo(pointer.x + len, pointer.y + 0.5)
        ctx.stroke()

        const gy = ctx.createLinearGradient(pointer.x, pointer.y - len, pointer.x, pointer.y + len)
        gy.addColorStop(0, 'rgba(0, 208, 132, 0)')
        gy.addColorStop(0.5, palette.crosshair)
        gy.addColorStop(1, 'rgba(0, 208, 132, 0)')

        ctx.strokeStyle = gy
        ctx.beginPath()
        ctx.moveTo(pointer.x + 0.5, pointer.y - len)
        ctx.lineTo(pointer.x + 0.5, pointer.y + len)
        ctx.stroke()

        // Tiny faint coordinate readout near cursor
        const priceProxy = (1280 - (pointer.y / Math.max(height, 1)) * 90).toFixed(2)
        const idxProxy = String(Math.max(1, Math.round((pointer.x / Math.max(width, 1)) * 375))).padStart(3, '0')
        ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace'
        ctx.fillStyle = palette.readout
        ctx.fillText(`NSE ${priceProxy} · T${idxProxy}`, pointer.x + 12, pointer.y - 10)
      }

      if (!prefersReduced) {
        rafId = window.requestAnimationFrame(drawFrame)
      }
    }

    rafId = window.requestAnimationFrame(drawFrame)

    return () => {
      window.cancelAnimationFrame(rafId)
      window.removeEventListener('resize', resize)
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerleave', handlePointerLeave)
      window.removeEventListener('scroll', handleScroll)
    }
  }, [isDark])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        width: '100vw',
        height: '100vh',
        pointerEvents: 'none',
        zIndex: 0,
      }}
    />
  )
}
