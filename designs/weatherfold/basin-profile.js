import {
  seams,
  siftcups,
  feedingCup,
  surface,
  seamHeight,
  disturbanceMessage,
} from './needlewake.js'

// Flat elevation of the same two beds for browsers without WebGL.
export function makeBasinProfile(ctx) {
  let scale, cx, cy, pass, cut, event
  const top = (x) => surface(x, 0.2)
  function trace(x0, x1, fn) {
    ctx.beginPath()
    ctx.moveTo(x0, fn(x0))
    for (let i = 1; i <= 128; i++) {
      const x = x0 + ((x1 - x0) * i) / 128
      ctx.lineTo(x, fn(x))
    }
  }
  function arch(i, u, family) {
    const s = seams[i],
      x = s.x + s.span * family * Math.cos(u)
    const y =
      top(x) + 0.09 + s.height * family * Math.sin(u) * pass.beds[i].lift
    const d =
      event && event.cup === undefined
        ? Math.hypot(x - event.x, y - event.y)
        : 9
    return [
      x +
        Math.sign(x - (event?.x ?? x)) *
          0.59 *
          Math.max(0, 1 - d / 1.5) *
          (event?.kick ?? 0),
      y,
    ]
  }
  return {
    draw(w, h, state, section, dt, still) {
      pass = state.pass
      cut = section
      scale = Math.min(w / 24.9, h / 11.2)
      cx = w / 2
      cy = h / 2 + scale * 1.94
      if (event) {
        event.age += dt
        if (event.age >= 2.4) event = null
        else
          event.kick = still
            ? 0.9
            : Math.cos(((event.age / 2.4) * Math.PI) / 2) ** 2
      }
      ctx.clearRect(0, 0, w, h)
      ctx.save()
      ctx.translate(cx, cy)
      ctx.scale(scale, -scale)
      trace(-11, 11, (x) => surface(x, -3.5))
      ctx.lineTo(11, -1)
      ctx.lineTo(-11, -1)
      ctx.fillStyle = '#956461'
      ctx.fill()
      trace(-11, 11, top)
      ctx.lineTo(11, -2.55)
      ctx.lineTo(-11, -2.55)
      ctx.closePath()
      ctx.fillStyle = cut ? '#684648' : '#ad7865'
      ctx.fill()
      ctx.save()
      ctx.clip()
      for (let j = 0; j < 20; j++) {
        trace(
          -11,
          11,
          (x) => 0.7 - j * 0.19 + 0.16 * Math.sin(x * 0.76 + j * 0.21),
        )
        ctx.strokeStyle = ['#a96a5e', '#805856', '#ba8570', '#71494e'][j % 4]
        ctx.lineWidth = 0.035 + (j % 3) * 0.016
        ctx.stroke()
      }
      if (cut)
        seams.forEach((s, i) => {
          trace(s.x - s.span, s.x + s.span, (x) =>
            seamHeight(i, (x - s.x) / s.span, pass.setting),
          )
          for (const [color, width] of [
            ['#443947', 0.44],
            ['#bc9581', 0.32],
            ['#538084', 0.24],
            ['#a6dbca', 0.074],
          ]) {
            ctx.strokeStyle = color
            ctx.lineWidth = width
            ctx.stroke()
          }
        })
      ctx.restore()
      seams.forEach((s, i) => {
        for (let j = 0; j < 17; j++) {
          const family = 0.56 + (0.44 * j) / 16
          for (let k = 0; k < 33; k++) {
            const [x, y] = arch(i, (Math.PI * (k + 0.3)) / 33, family)
            ctx.fillStyle = ['#ffe2a1', '#96beba', '#f0c894'][j % 3]
            ctx.fillRect(x - 0.04, y - 0.026, 0.078, 0.072)
          }
        }
      })
      siftcups.forEach((cup, i) => {
        if (cup.z > 0) return
        const base = top(cup.x),
          fold = event?.cup === i ? event.kick : 0
        const spread =
          (0.33 + pass.beds[cup.bed].opening * 0.94) * (1 - fold * 0.96)
        for (let j = -2; j <= 2; j++) {
          const angle = (spread * j) / 2,
            dx = Math.sin(angle) * cup.size * 0.85,
            dy = Math.cos(angle) * cup.size * 0.85
          ctx.beginPath()
          ctx.moveTo(cup.x, base)
          ctx.lineTo(cup.x + dx * 0.43 - 0.105, base + dy * 0.57)
          ctx.lineTo(cup.x + dx, base + dy)
          ctx.lineTo(cup.x + dx * 0.43 + 0.105, base + dy * 0.57)
          ctx.fillStyle = j % 2 ? '#8bbdaa' : '#58a18e'
          ctx.fill()
        }
      })
      const [mx, my] = pass.moon
      ctx.save()
      ctx.translate(mx, my)
      ctx.rotate(-0.27)
      ctx.beginPath()
      ctx.ellipse(0, 0, 1, 0.79, 0, 0, Math.PI * 2)
      ctx.clip()
      ctx.fillStyle = '#e3b593'
      ctx.fillRect(-1, -1, 2, 2)
      for (let j = 0; j < 7; j++) {
        trace(
          -1,
          1,
          (x) => 0.8 - j * 0.27 - 0.25 * x + 0.13 * Math.cos(x * 4 + j * 0.4),
        )
        ctx.strokeStyle = '#896969'
        ctx.lineWidth = 0.15
        ctx.stroke()
      }
      ctx.restore()
      if (event && !event.loft && event.cup === undefined) {
        ctx.fillStyle = '#ffe2ad'
        for (let j = 0; j < 14; j++) {
          const a = j * 2.4
          ctx.fillRect(
            event.x + 0.63 * Math.cos(a) * event.kick,
            event.y + 0.38 * Math.abs(Math.sin(a)) * event.kick,
            0.06,
            0.06,
          )
        }
      }
      ctx.restore()
    },
    disturb(px, py) {
      if (!pass) return ''
      let i = pass.phase < 0.41 ? 0 : 1,
        x = seams[i].x,
        y = top(x) + seams[i].height * pass.beds[i].lift + 0.09
      let cup = feedingCup(pass)
      if (px !== undefined) {
        x = (px - cx) / scale
        y = (cy - py) / scale
        if (Math.abs(x) > 11 || y < -2.55) return ''
        cup = siftcups.findIndex(
          (c) =>
            c.z < 0 &&
            Math.abs(x - c.x) < 0.36 &&
            y >= top(c.x) &&
            y <= top(c.x) + c.size,
        )
        if (cup < 0 && y > top(x) + 0.16) {
          const match = seams.some((s, k) => {
            for (let j = 0; j < 17; j++) {
              const family = 0.56 + (0.44 * j) / 16,
                u = (x - s.x) / (s.span * family)
              if (
                Math.abs(u) <= 1 &&
                Math.abs(arch(k, Math.acos(u), family)[1] - y) < 0.2
              )
                return true
            }
            return false
          })
          if (!match) return ''
        }
      }
      if (cup >= 0) {
        event = { x, y, loft: false, age: 0, kick: 1, cup }
        return 'The siftcup folds its leaves, then opens again.'
      }
      const loft =
        px === undefined ? pass.beds[i].lift > 0.23 : y > top(x) + 0.24
      event = { x, y, loft, age: 0, kick: 1 }
      return disturbanceMessage(loft, cut && y < top(x) - 0.15)
    },
    reset() {
      pass = event = null
    },
    get settling() {
      return !!event
    },
  }
}
