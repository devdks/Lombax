const tau = Math.PI * 2

function random(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

const rand = random(163275)
const stars = Array.from({ length: 165 }, () => ({
  x: rand(), y: rand(), size: rand(), light: rand(), phase: rand() * tau,
}))
const streams = Array.from({ length: 8 }, (_, index) => {
  const next = random(24 + index * 39)
  return Array.from({ length: 145 }, () => ({
    age: next(), spread: (next() * 2 - 1) * next(), size: next(), speed: .27 + next() * .49,
    phase: next() * tau, light: next(),
  }))
})
const meteors = [
  [.43, .34, 7.4, .62, 89],
  [.86, .58, 8.6, 2.7, 126],
  [.72, .28, 10.1, 3.6, 97],
  [.97, .79, 9.2, 4.5, 68],
  [.39, .88, 12.6, 4.8, 60],
]

function tint(hex, alpha) {
  return hex + Math.round(alpha * 255).toString(16).padStart(2, '0')
}

function hotLight(hex) {
  const channels = [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16))
  return '#' + channels.map(channel => Math.round(channel + (255 - channel) * .62).toString(16)).join('')
}

export function createDust(canvas, plasmaCanvas) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const plasma = plasmaCanvas.getContext('2d')
  let width = 0
  let height = 0
  const palettes = new Map()

  function palette(color) {
    if (!palettes.has(color)) {
      const glow = document.createElement('canvas')
      glow.width = glow.height = 64
      const bloom = glow.getContext('2d')
      const gradient = bloom.createRadialGradient(32, 32, 0, 32, 32, 32)
      gradient.addColorStop(0, tint(color, .67))
      gradient.addColorStop(.36, tint(color, .43))
      gradient.addColorStop(.72, tint(color, .10))
      gradient.addColorStop(1, tint(color, 0))
      bloom.fillStyle = gradient
      bloom.fillRect(0, 0, 64, 64)
      palettes.set(color, { hot: hotLight(color), glow })
    }
    return palettes.get(color)
  }

  function resize(w, h) {
    const ratio = Math.min(window.devicePixelRatio || 1, 1.65)
    width = w
    height = h
    canvas.width = Math.round(w * ratio)
    canvas.height = Math.round(h * ratio)
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    if (plasma) {
      plasmaCanvas.width = canvas.width
      plasmaCanvas.height = canvas.height
      plasma.setTransform(ratio, 0, 0, ratio, 0, 0)
    }
  }

  // Three concentric survey lines follow the curve of the planet.
  function drawChart() {
    ctx.save()
    ctx.translate(width * 1.17, height * 2.16)
    const ink = '#c9e6ff'
    ctx.lineWidth = .75
    for (const [i, radius] of [1.70, 1.84, 2.27].entries()) {
      const rx = width * radius * .85
      const ry = height * radius
      ctx.strokeStyle = tint(ink, i === 1 ? .15 : .095)
      ctx.setLineDash(i === 0 ? [2, 6] : [])
      ctx.beginPath()
      ctx.ellipse(0, 0, rx, ry, 0, 3.86, 4.73)
      ctx.stroke()
      ctx.setLineDash([])
      for (let j = 0; j < 66; j++) {
        const angle = 3.99 + j * .011
        const x = Math.cos(angle) * rx
        const y = Math.sin(angle) * ry
        if (j % 26 === 7) {
          ctx.fillStyle = tint(ink, .7)
          ctx.beginPath()
          ctx.arc(x, y, 2, 0, tau)
          ctx.fill()
        }
        if (i !== 1 || j % 26 > 14) continue
        const size = j % 5 === 0 ? 8 : 3
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(x + Math.cos(angle) * size, y + Math.sin(angle) * size)
        ctx.stroke()
      }
    }
    ctx.restore()
  }

  function drawSky({ time, lookX, lookY }) {
    const driftX = lookX * 11
    const driftY = lookY * 8
    ctx.fillStyle = '#e3e6ff'
    for (const star of stars) {
      const x = star.x * width + driftX * star.size
      const y = ((star.y * height + driftY) % height + height) % height
      const light = .10 + star.light * (.41 + .16 * Math.sin(time * 1.2 + star.phase))
      const size = .45 + star.size ** 3 * 1.36
      ctx.globalAlpha = light
      ctx.fillRect(x, y, size, size)
      if (star.size > .974) {
        ctx.globalAlpha = light * .35
        ctx.fillRect(x - 3, y + size / 2, 7, .65)
        ctx.fillRect(x + size / 2, y - 3, .65, 7)
      }
    }
    ctx.globalAlpha = 1

    for (const [x, y, period, offset, length] of meteors) {
      const t = ((time + offset) % period) / period
      if (t > .32) continue
      const age = t / .32
      const headX = x * width - age * width * .21
      const headY = y * height + age * height * .24
      const fade = Math.sin(Math.PI * age) * .7
      const gradient = ctx.createLinearGradient(headX, headY, headX + length, headY - length * .54)
      gradient.addColorStop(0, tint('#d4dcff', fade))
      gradient.addColorStop(.23, tint('#92a3ff', fade * .44))
      gradient.addColorStop(1, '#778eff00')
      ctx.strokeStyle = gradient
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(headX, headY)
      ctx.lineTo(headX + length, headY - length * .54)
      ctx.stroke()
    }
  }

  // Paint a diffuse dust fan and the straighter ion stream in local coordinates.
  // Cache the light field per color. Only the gas and individual grains move each frame.
  function tail(color, slot) {
    const colors = palette(color)
    if (colors.tail) return colors.tail
    const sheet = document.createElement('canvas')
    sheet.width = 720
    sheet.height = 360
    const paint = sheet.getContext('2d')
    const pixels = paint.createImageData(sheet.width, sheet.height)
    const rgb = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16) / 255)
    const next = random(634 + slot)
    const strands = Array.from({ length: 512 }, () => next())
    const bell = x => Math.exp(-x * x)
    for (let i = 0; i < sheet.width; i++) {
      const x = i / sheet.width
      const spread = .017 + x * .097
      const bend = (.16 + slot * .023) * x ** 1.5
      const ionY = -.032 * x + x * Math.sin(x * 22 + slot) * .004
      for (let j = 0; j < sheet.height; j++) {
        const y = (j - sheet.height / 2) / sheet.width
        const dustY = (y - bend) / spread
        const ray = 240 + dustY * 52 + Math.sin(x * 17 + y * 42) * 1.4
        const band = strands[Math.floor(ray) & 511]
        const grain = .82 + next() * .32
        const dust = bell(dustY) * (.55 + .26 * band + .13 * Math.sin(ray * .34))
          + .22 * bell(dustY * .48)
        const ion = (y - ionY) / (.006 + x * .012)
        const gas = .74 * bell(ion) + .56 * bell(ion * .38) + .32 * bell(ion * .14)
        const density = grain * (1 - x) ** 2 * Math.min(1, x * 32, (0.25 - Math.abs(y)) * 18)
        const p = (j * sheet.width + i) * 4
        for (let k = 0; k < 3; k++) {
          const light = dust * rgb[k] * 1.25 + gas * (.30 + rgb[k] * .7)
          pixels.data[p + k] = 255 * Math.min(1, light * density)
        }
        // Unpremultiply so black space stays transparent over the star field.
        const alpha = Math.max(pixels.data[p], pixels.data[p + 1], pixels.data[p + 2])
        if (alpha) {
          pixels.data[p + 3] = alpha
          for (let k = 0; k < 3; k++) pixels.data[p + k] *= 255 / alpha
        }
      }
    }
    paint.putImageData(pixels, 0, 0)
    colors.tail = sheet
    return sheet
  }

  function drawComet(project, time) {
    const { x, y, r, color, heading, index, alpha, speed, slot } = project
    const clock = time * .8 + index * 2.7
    const span = r * (5.65 + (slot % 3) * .32) * (1 + speed * .22)
    const { hot, glow } = palette(color)
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(heading)
    ctx.globalCompositeOperation = 'lighter'
    ctx.globalAlpha = alpha
    const trail = tail(color, slot)
    ctx.drawImage(trail, 0, -span * .25, span, span * .5)
    ctx.globalAlpha = alpha * .28
    ctx.rotate(Math.sin(clock) * .022)
    ctx.drawImage(trail, 0, -span * .32, span, span * .64)
    ctx.globalAlpha = alpha * .34
    ctx.drawImage(glow, -r * 1.5, -r * 1.65, r * 3.9, r * 3.3)
    ctx.globalAlpha = alpha
    ctx.drawImage(glow, -r * .84, -r, r * 2.25, r * 2)
    const coma = ctx.createRadialGradient(0, 0, 0, 0, 0, r * .98)
    coma.addColorStop(0, '#ffffff')
    coma.addColorStop(.24, tint(hot, .96))
    coma.addColorStop(.46, tint(color, .5))
    coma.addColorStop(.72, tint(color, .12))
    coma.addColorStop(1, tint(color, 0))
    ctx.fillStyle = coma
    ctx.fillRect(-r, -r, r * 2, r * 2)

    for (const grain of streams[index % streams.length]) {
      const age = (grain.age + time * grain.speed * .34) % 1
      const u = age * span
      const v = grain.spread * r * (.58 + age * 1.8) + span * .16 * age ** 1.65
        + r * Math.sin(grain.phase + clock + age * 5) * .12
      const size = (.36 + grain.size ** 3 * 1.12) * (1 - age * .44)
      ctx.globalAlpha = alpha * (1 - age) ** 1.5 * (.3 + grain.light * .68)
      ctx.fillStyle = grain.light > .5 ? hot : color
      ctx.fillRect(u, v, size * 1.25, size)
    }
    ctx.restore()

    if (!plasma) return
    plasma.save()
    plasma.translate(x, y)
    plasma.rotate(heading)
    plasma.globalAlpha = alpha
    const veil = plasma.createRadialGradient(-r * .3, 0, 0, -r * .3, 0, r * .64)
    veil.addColorStop(0, tint(hot, .88))
    veil.addColorStop(.46, tint(color, .46))
    veil.addColorStop(1, tint(color, 0))
    plasma.fillStyle = veil
    plasma.fillRect(-r, -r, r * 2, r * 2)
    plasma.restore()
  }

  function draw(projects, config) {
    ctx.clearRect(0, 0, width, height)
    plasma?.clearRect(0, 0, width, height)
    drawChart()
    drawSky(config)
    for (const project of projects) {
      if (project.visible) drawComet(project, config.time)
    }
  }

  return { resize, draw }
}
