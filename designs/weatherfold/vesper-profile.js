import {
  flowers,
  surface,
  roof,
  floor,
  visitFlower,
  respond,
} from './vesper.js'
import { paintWalker, loopPoints } from './vesper-ink.js'

// An elevation drawn from the same ground, root anchors and horn position.
export function makeVesperProfile(c) {
  const sites = flowers.map((f) => ({
    ...f,
    top: surface(f.x, f.z),
    tip: floor(f.x) + 1.67,
  }))
  let scale, cx, cy, pass, cut, event
  const outlines = []
  const inkProbe = document.createElement('canvas')
  inkProbe.width = inkProbe.height = 1
  const probe = inkProbe.getContext('2d', { willReadFrequently: true })
  function ribbon(upper, lower, color) {
    c.beginPath()
    for (let i = 0; i <= 96; i++) {
      const x = (i / 48 - 1) * 10.85
      if (i) c.lineTo(x, upper(x))
      else c.moveTo(x, upper(x))
    }
    for (let i = 96; i >= 0; i--) {
      const x = (i / 48 - 1) * 10.85
      c.lineTo(x, lower(x))
    }
    c.closePath()
    c.fillStyle = color
    c.fill()
  }
  function walker() {
    c.save()
    c.translate(pass.x, floor(pass.x))
    c.scale(pass.direction, 1)
    paintWalker(
      c,
      pass.x * pass.direction * 3,
      event?.target === 'walker' ? event.kick : 0,
    )
    c.restore()
  }
  function crown(f, i) {
    const fold = pass.crowns[i].fold
    const kick = event?.target === i ? event.kick : 0
    const close = Math.max(fold, kick * 0.9)
    c.save()
    c.translate(f.x, f.top)
    c.scale(f.size, f.size)
    c.rotate(kick * 0.32)
    const silhouette = new Path2D()
    c.fillStyle = '#bac8aa'
    const stem = new Path2D()
    stem.rect(-0.09, 0, 0.18, 0.73)
    c.fill(stem)
    silhouette.addPath(stem, c.getTransform())
    c.translate(0, 0.68)
    for (let j = -3; j <= 3; j++) {
      const a = (j / 3) * (1.5 - close * 1.21)
      c.save()
      c.rotate(a)
      c.scale(1, 1.49 + Math.abs(j) * 0.09)
      const blade = new Path2D()
      blade.moveTo(0, 0)
      blade.bezierCurveTo(-0.44, 0.27, -0.32, 0.68, 0, 1)
      blade.bezierCurveTo(0.27, 0.68, 0.39, 0.31, 0, 0)
      silhouette.addPath(blade, c.getTransform())
      c.fillStyle =
        close > 0.6
          ? ['#ab6879', '#99586e'][Math.abs(j) % 2]
          : ['#d4e4cb', '#acd3c4'][Math.abs(j) % 2]
      c.fill(blade)
      c.strokeStyle = '#526669'
      c.lineWidth = 0.025
      c.stroke(blade)
      c.fillStyle = '#724f68'
      c.beginPath()
      c.ellipse(0, 0.58, 0.1, 0.15, 0, 0, 2 * Math.PI)
      c.fill()
      c.restore()
    }
    c.restore()
    outlines[i] = silhouette
  }
  return {
    draw(w, h, state, section, dt, still) {
      pass = state.passage
      cut = section
      if (event) {
        event.age += dt
        event.kick = still ? 0.9 : Math.max(0, 1 - event.age / 1.8) ** 1.3
        if (event.age >= 1.8) event = null
      }
      scale = Math.min(w / 24.5, h / 8.3)
      cx = w / 2
      cy = h / 2 + scale * 0.78
      c.clearRect(0, 0, w, h)
      c.save()
      c.translate(cx, cy)
      c.scale(scale, -scale)
      const top = (x) => surface(x, 0.2)
      ribbon((x) => surface(x, -3.4), top, '#537069')
      ribbon(top, () => -2.55, '#453f55')
      for (let j = 0; j < 11; j++) {
        const seam = (x) =>
          -2.35 + j * 0.25 + 0.09 * Math.cos(x * 1.35 + j * 0.13)
        ribbon(seam, (x) => seam(x) - 0.035, '#706272')
      }
      if (cut) {
        ribbon(roof, floor, '#241e31')
        c.save()
        c.clip()
        c.beginPath()
        c.rect(-9.7, -2.55, 19.4, 3.2)
        c.clip()
        walker()
        c.restore()
        sites.forEach((f, i) => {
          const points = loopPoints(i, f, pass)
          c.beginPath()
          points.forEach(([x, y], j) => (j ? c.lineTo(x, y) : c.moveTo(x, y)))
          c.lineWidth = 0.074
          c.strokeStyle = pass.crowns[i].pull > 0.55 ? '#ffe4ba' : '#f1a199'
          c.stroke()
        })
      }
      ribbon(top, (x) => top(x) - 0.14, '#9ab9a0')
      sites.forEach(crown)
      if (event?.target === 'soil') {
        c.fillStyle = '#e9dcb6'
        for (let i = 0; i < 13; i++) {
          const a = i * 2.4
          c.fillRect(
            event.x + Math.cos(a) * event.kick * 0.65,
            event.y + Math.abs(Math.sin(a)) * event.kick * 0.5,
            0.07,
            0.07,
          )
        }
      }
      c.restore()
    },
    disturb(px, py) {
      if (!pass) return ''
      let target = visitFlower(pass),
        x,
        y
      if (px !== undefined) {
        x = (px - cx) / scale
        y = (cy - py) / scale
        if (Math.abs(x) > 10.85 || y < -2.55) return ''
        const ratio = c.getTransform().a
        probe.resetTransform()
        target = outlines.findIndex((path) =>
          probe.isPointInPath(path, px * ratio, py * ratio),
        )
        if (target < 0 && cut) {
          target = sites.findIndex((f, i) => {
            const points = loopPoints(i, f, pass)
            return points.slice(1).some(([bx, by], j) => {
              const [ax, ay] = points[j],
                dx = bx - ax,
                dy = by - ay
              const t = Math.max(
                0,
                Math.min(
                  1,
                  ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy),
                ),
              )
              return Math.hypot(x - ax - t * dx, y - ay - t * dy) < 0.1
            })
          })
        }
        if (target < 0) {
          if (y > Math.max(surface(x, -3.4), surface(x, 0.2))) return ''
          target = 'soil'
          if (cut && Math.abs(x) < 9.7 && y < roof(x) && y > floor(x)) {
            probe.clearRect(0, 0, 1, 1)
            probe.setTransform(
              scale,
              0,
              0,
              -scale,
              0.5 - scale * (x - pass.x) * pass.direction,
              0.5 + scale * (y - floor(pass.x)),
            )
            paintWalker(
              probe,
              pass.x * pass.direction * 3,
              event?.target === 'walker' ? event.kick : 0,
            )
            if (probe.getImageData(0, 0, 1, 1).data[3] > 45) target = 'walker'
          }
        }
      }
      event = { target, x, y, age: 0, kick: 1 }
      return respond(target, pass)
    },
    reset() {
      pass = event = null
    },
    get settling() {
      return !!event
    },
  }
}
