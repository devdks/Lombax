import lake from './lake.webp'
import portraitLake from './lake-portrait.webp'

// One turn against the stars takes 23 h 56 min 4 s.
export const rotation = minutes => minutes * 360 / 1436.07
const turn = Math.PI * 2

// Follow the two painted skylines in source pixels so light stops at the ridges.
const landscapes = {
  wide: {
    url: lake,
    ridge: 'M0 0 H1942 V334 L1905 331 1878 352 1846 356 1799 379 1750 407 1693 402 1660 387 1640 390 1606 376 1580 380 1550 398 1512 412 1485 410 1452 427 1422 456 1380 463 1334 460 1312 464 1284 459 1252 480 1205 494 1153 486 1091 492 1061 493 1031 486 990 495 940 492 885 500 860 491 843 480 822 467 793 462 756 440 720 445 673 405 650 414 630 402 579 417 554 385 532 367 487 348 460 317 439 304 405 301 370 279 339 234 286 210 237 239 199 255 170 244 140 270 109 273 68 257 51 171 33 115 0 170 Z',
  },
  tall: {
    url: portraitLake,
    ridge: 'M0 0 H941 V918 L901 975 874 960 846 982 835 980 814 994 782 979 756 999 737 996 710 1019 665 1025 613 1055 556 1047 512 1055 485 1048 452 1059 425 1050 392 1021 363 1016 339 1028 310 997 267 977 240 941 182 893 124 927 93 940 57 945 28 850 0 894 Z',
  },
}

function starsFor(width, height) {
  // A repeatable sky keeps each star on its own track while scrubbing.
  let seed = 12
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const stars = []
  const radius = Math.max(width * .73, height * .49)
  const scale = Math.min(1.35, Math.max(.76, width / 1400))
  const colors = ['#d3e2ff', '#7daeff', '#e7edff', '#ffe1bc', '#96caff', '#fffafa', '#ffad70']
  const count = Math.min(5200, 3300 * radius / 1000)
  for (let i = 0; i < count; i++) {
    const r = Math.pow(random(), .7) * radius
    if (r < 16) continue
    const light = Math.pow(random(), 3)
    stars.push({
      r, angle: random() * turn,
      size: (.42 + light * .93) * scale,
      alpha: .12 + light * .85,
      color: colors[Math.floor(random() * colors.length)],
    })
  }
  return stars
}

function drawTrail(ctx, star, sweep, bounds) {
  const { angle, r, color, size, alpha } = star
  const head = angle - sweep
  const x = r * Math.cos(head)
  const y = r * Math.sin(head)
  // The maximum bow of an arc away from its chord is its sagitta.
  const startX = r * Math.cos(angle)
  const startY = r * Math.sin(angle)
  const margin = 8 + r * (1 - Math.cos(sweep / 2))
  if (Math.max(x, startX) < bounds.left - margin || Math.min(x, startX) > bounds.right + margin ||
      Math.max(y, startY) < bounds.top - margin || Math.min(y, startY) > bounds.bottom + margin) return
  if (sweep > 0) {
    ctx.lineWidth = size
    if (alpha < .35) {
      ctx.globalAlpha = alpha * .46
      ctx.strokeStyle = color
    } else {
      ctx.globalAlpha = alpha * .85
      const trail = ctx.createLinearGradient(startX, startY, x, y)
      trail.addColorStop(0, color + '24')
      trail.addColorStop(.8, color + 'c0')
      trail.addColorStop(1, color)
      ctx.strokeStyle = trail
    }
    ctx.beginPath()
    ctx.arc(0, 0, r, head, angle)
    ctx.stroke()
  }
  if (alpha > .92) glow(ctx, x, y, size * 5, color + '67')
  ctx.globalAlpha = Math.min(1, alpha * 1.4)
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(x, y, size * .96, 0, turn)
  ctx.fill()
}

function glow(ctx, x, y, radius, center) {
  const light = ctx.createRadialGradient(x, y, 0, x, y, radius)
  light.addColorStop(0, center)
  light.addColorStop(1, 'rgba(125,170,255,0)')
  ctx.fillStyle = light
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
}

export function createSky(canvas, source, save) {
  const ctx = canvas.getContext('2d', { alpha: false })
  const background = document.createElement('canvas')
  const base = background.getContext('2d')
  let stars, clip, poleX, poleY, ratio, current, minutes, bounds
  const image = new Image()

  function layout() {
    const w = canvas.clientWidth
    const h = canvas.clientHeight
    const tall = w <= h * 1.04
    const landscape = tall ? landscapes.tall : landscapes.wide
    if (current !== landscape) {
      save.disabled = true
      current = landscape
      image.src = current.url
    }
    if (!image.complete || !image.naturalWidth) return
    const width = tall ? w : Math.max(w, h * 1.32)
    const height = tall ? h : Math.min(width * image.height / image.width, h * .79)
    const left = (w - width) * .64
    const top = tall ? 0 : h * .86 - height
    ratio = Math.min(Math.max(1.25, devicePixelRatio), 3600 / Math.max(w, h))
    canvas.width = background.width = Math.round(w * ratio)
    canvas.height = background.height = Math.round(h * ratio)
    base.setTransform(ratio, 0, 0, ratio, 0, 0)
    base.fillStyle = '#050b1b'
    base.fillRect(0, 0, w, h)
    if (tall) {
      base.drawImage(image, left, top, width, height)
    } else {
      base.drawImage(image, 0, 0, image.width, 1, left, 0, width, top + 1)
      const shore = Math.floor(image.height * .8)
      const water = top + height * .8
      base.drawImage(image, 0, 0, image.width, shore, left, top, width, water - top + 1)
      base.drawImage(image, 0, shore, image.width, image.height - shore, left, water, width, h - water)
    }
    const shade = base.createLinearGradient(0, 0, 0, h)
    shade.addColorStop(0, '#020820cc')
    shade.addColorStop(.46, '#08133c28')
    shade.addColorStop(.67, 'transparent')
    shade.addColorStop(.76, '#050b1b44')
    shade.addColorStop(1, '#050b1bd9')
    base.fillStyle = shade
    base.fillRect(0, 0, w, h)
    clip = new Path2D()
    clip.addPath(new Path2D(current.ridge),
      new DOMMatrix().translate(left, top).scale(width / image.width, height / image.height))
    if (top) clip.rect(0, 0, w, top + 1)
    stars = starsFor(w, h)
    base.save()
    base.clip(clip)
    // Fine-grained sky texture beneath the brighter tracks.
    base.fillStyle = '#d1dfff'
    for (const star of stars) {
      base.globalAlpha = star.alpha * .54
      base.fillRect(star.angle / turn * w, star.r % (h * .65), star.size, star.size)
    }
    base.restore()
    poleX = w * (tall ? .48 : .59)
    poleY = h * (tall ? .365 : .29)
    bounds = { left: -poleX, top: -poleY, right: w - poleX, bottom: h * .65 - poleY }
    render(minutes)
    save.disabled = false
  }

  function render(value) {
    minutes = value
    if (!stars) return
    const sweep = rotation(value) * turn / 360
    ctx.drawImage(background, 0, 0)
    ctx.save()
    ctx.scale(ratio, ratio)
    ctx.clip(clip)
    ctx.translate(poleX, poleY)
    ctx.globalCompositeOperation = 'lighter'
    for (const star of stars) drawTrail(ctx, star, sweep, bounds)
    ctx.globalAlpha = 1
    // Polaris lies just off the pole. Its short track stays inside the locator.
    const x = 5 * Math.cos(-sweep)
    const y = 5 * Math.sin(-sweep)
    glow(ctx, x, y, 27, '#689dff33')
    glow(ctx, x, y, 9, '#e4efff99')
    glow(ctx, x, y, 3, '#ffffff')
    ctx.translate(x, y)
    ctx.fillStyle = '#ffffffeb'
    ctx.fill(new Path2D('M0 -12 Q.6 0 9 0 Q.6 0 0 12 Q-.6 0 -9 0 Q-.6 0 0 -12'))
    ctx.restore()
    source.style.left = (poleX + x) + 'px'
    source.style.top = (poleY + y) + 'px'
  }

  image.onload = layout
  new ResizeObserver(layout).observe(canvas)
  return render
}
