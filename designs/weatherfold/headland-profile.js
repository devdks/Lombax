import {
  basaltCell,
  localResponse,
  pitch,
  swellHeight,
  vents,
} from './bellows.js'

// The middle row is the same longitudinal slice exposed by the 3D cut.
export function makeHeadlandProfile(ctx) {
  let impulse,
    targets = []
  function draw(w, h, state, cut, t, dt, still) {
    const s = Math.min(w / 24, h / 10.8),
      sx = (x) => w / 2 + x * s,
      sy = (y) => h / 2 + (1.9 - y) * s
    const swell = state.swell
    targets = []
    const rect = (x0, y0, x1, y1, color) => {
      ctx.fillStyle = color
      ctx.fillRect(sx(x0), sy(y1), (x1 - x0) * s, (y1 - y0) * s)
    }
    const mark = (x0, y0, x1, y1, kind, strength) =>
      targets.push({
        left: sx(x0),
        right: sx(x1),
        top: sy(y1),
        bottom: sy(y0),
        kind,
        strength,
      })
    ctx.clearRect(0, 0, w, h)
    for (let x = -11; x < 11; x += 0.09) {
      const y = swellHeight(x, 0, swell)
      rect(x, -2.55, x + 0.09, y, '#377c82')
      rect(x, y - 0.075, x + 0.09, y, y > -0.35 ? '#f4f1d6' : '#9dd9ca')
      mark(x, -2.55, x + 0.09, y, 'water', y + 0.68)
    }
    const blocks = (x, half, lo, hi, c, top) => {
      if (hi <= lo) return
      const left = Math.max(-11, x - half),
        right = Math.min(11, x + half)
      rect(left, lo, right, hi, c)
      rect(left, hi - 0.085, right, hi, top)
      rect(left, lo, left + 0.043, hi, '#37484c')
      mark(left, lo, right, hi, 'rock', 0)
    }
    for (let i = -11; i <= 11; i++) {
      const c = basaltCell(i, 0)
      const color = c.grain > 0 ? '#6f8080' : '#53696c'
      if (c.top < -0.7) continue
      const top = c.grain > 0.35 ? '#c69869' : '#9da58b'
      if (cut && c.cave) {
        blocks(c.x, pitch / 2, -2.55, c.floor, color, top)
        if (c.vent < 0) blocks(c.x, pitch / 2, c.roof, c.top, color, top)
      } else if (c.vent < 0) blocks(c.x, pitch / 2, -2.55, c.top, color, top)
      if (c.top > 1 && c.vent < 0 && i % 3 === 1) {
        for (let j = -1; j < 2; j++) {
          const x = c.x + j * 0.17
          rect(x, c.top, x + 0.04, c.top + 0.36, '#b2b98a')
          ctx.beginPath()
          ctx.arc(sx(x), sy(c.top + 0.36), s * 0.11, 0, Math.PI * 2)
          ctx.fillStyle = '#f0a4b3'
          ctx.fill()
        }
        mark(c.x - 0.35, c.top, c.x + 0.35, c.top + 0.5, 'flowers', 0)
      }
    }
    for (const [k, x] of vents.entries()) {
      const lip = basaltCell(Math.round(x / pitch), 0).top,
        jet = swell.jets[k]
      if (k === 1) {
        const px = x + swell.opening * 0.98
        rect(px - 0.46, lip - 0.025, px + 0.46, lip + 0.18, '#ba9869')
      }
      if (jet > 0.01) {
        const base = cut ? -0.5 : lip
        for (let i = 0; i < 39; i++) {
          const a = (i * 0.618 + t * 0.8) % 1
          const y = base + (lip + jet * 4 + 0.2 - base) * 4 * a * (1 - a)
          const xx = x + Math.sin(i * 1.7) * a * jet * 0.62
          rect(xx - 0.035, y - 0.08, xx + 0.045, y + 0.06, '#d2f4e9')
        }
      }
      mark(
        x - 0.52,
        cut ? -0.4 : lip - 0.24,
        x + 0.52,
        lip + 0.36 + jet * 4,
        'jet',
        jet,
      )
    }
    if (impulse) {
      impulse.age += dt
      if (impulse.age >= 2.35) {
        impulse = null
        return
      }
      const a = still ? 0.31 : impulse.age / 2.35
      ctx.save()
      ctx.globalAlpha = 1 - a
      ctx.strokeStyle = impulse.kind === 'petals' ? '#ffd5da' : '#fff4d7'
      ctx.beginPath()
      if (impulse.kind === 'ripple')
        ctx.ellipse(
          impulse.x,
          impulse.y,
          2 + s * a * 1.4,
          1 + s * a * 0.21,
          0,
          0,
          Math.PI * 2,
        )
      else
        for (let i = 0; i < 12; i++) {
          const x = impulse.x + Math.cos(i * 2.4) * s * (0.08 + a),
            y = impulse.y - Math.sin(a * Math.PI) * s * (0.1 + (i % 5) * 0.1)
          ctx.moveTo(x, y)
          ctx.lineTo(x + s * 0.085, y - s * 0.05)
        }
      ctx.stroke()
      ctx.restore()
    }
  }
  function disturb(x, y) {
    const hit =
      x === undefined
        ? targets.filter((t) => t.kind === 'jet')[0]
        : targets.findLast(
            (t) => x >= t.left && x <= t.right && y >= t.top && y <= t.bottom,
          )
    if (!hit) return ''
    const [kind, message] = localResponse(hit.kind, hit.strength)
    impulse = {
      kind,
      age: 0,
      x: x ?? (hit.left + hit.right) / 2,
      y: y ?? hit.top,
    }
    return message
  }
  return {
    draw,
    disturb,
    reset() {
      impulse = null
      targets = []
    },
    get settling() {
      return !!impulse
    },
  }
}
