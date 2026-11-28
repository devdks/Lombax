import { year, isPresent, now } from './family.js'

export function seedOf(s) {
  let h = 2166136261
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return h >>> 0
}
export function dice(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
const blend = (a, b, t) => a + (b - a) * t
const soft = (t) => {
  t = Math.max(0, Math.min(1, t))
  return t * t * (3 - 2 * t)
}
function hash(x, y) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263)
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}
function noise(x, y) {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    a = soft(x - ix),
    b = soft(y - iy)
  return blend(
    blend(hash(ix, iy), hash(ix + 1, iy), a),
    blend(hash(ix, iy + 1), hash(ix + 1, iy + 1), a),
    b,
  )
}
function relief(x, y, seed) {
  const u = x + 1.32 * noise(x * 0.88 + seed, y * 0.96) - 0.64,
    v = y + 1.35 * noise(x * 0.71, y * 0.83 + seed) - 0.64
  return noise(u, v) * 0.7 + 0.23 * noise(u * 2 + 0.5, v * 2) + 0.07 * noise(u * 4.8, v * 4.8)
}
function seabed(w, h, seed) {
  const plate = document.createElement('canvas')
  plate.width = Math.round(w)
  plate.height = Math.round(h)
  const c = plate.getContext('2d'),
    im = c.createImageData(plate.width, plate.height),
    a = im.data,
    r = dice(seed),
    key = seed % 97
  const scale = Math.max(235, w * 0.28),
    pitch = 1 / scale
  for (let y = 0; y < plate.height; y++)
    for (let x = 0; x < plate.width; x++) {
      const v = relief(x * pitch * 1.1, y * pitch * 1.45, key),
        inner = soft((v - 0.38) * 3.4)
      const band = v * 69,
        edge = Math.min(band % 1, 1 - (band % 1)),
        line = Math.exp(-edge * edge * 95) * (v > 0.33 ? 0.85 : 0.26)
      const tide = Math.exp(-Math.pow((v - 0.52) * 8, 2)),
        grain = (r() - 0.5) * 7
      const i = (y * plate.width + x) * 4
      a[i] = 6 + inner * 8 + line * 9 + tide * 2 + grain
      a[i + 1] = 25 + inner * 22 + line * 20 + tide * 10 + grain
      a[i + 2] = 34 + inner * 23 + line * 18 + tide * 10 + grain
      a[i + 3] = 255
    }
  c.putImageData(im, 0, 0)
  return plate
}

export function bounds(people) {
  const years = people.flatMap((p) => [year(p.born), year(p.died)]).filter((v) => v !== null)
  const lo = Math.floor(Math.min(...years, now - 10) / 10) * 10
  return [lo, Math.max(now, ...years)]
}
const palettes = {
  home: ['#265767', '#4b8a93', '#78ada9', '#b5d6bd', '#e3e7ba'],
  focus: ['#406986', '#5ea2be', '#8bced9', '#c6f1de', '#f7ffd9'],
  cross: ['#8e5248', '#bf715e', '#e79377', '#ffc093', '#ffd6b2'],
}
export function makeCurrents(canvas) {
  const c = canvas.getContext('2d')
  let artwork,
    land,
    landKey,
    paths = [],
    layout = [],
    range,
    dim
  function prepare(book, people, focus, all, chosenYear) {
    const r = canvas.getBoundingClientRect(),
      w = Math.round(r.width),
      h = Math.round(r.height)
    if (!w || !h) return []
    const ratio = Math.min(devicePixelRatio || 1, 2)
    canvas.width = Math.round(w * ratio)
    canvas.height = Math.round(h * ratio)
    dim = { w, h, ratio }
    range = bounds(all)
    const pad = w < 600 ? 22 : Math.max(38, w * 0.045),
      right = w - pad
    const xFor = (yr) => pad + ((right - pad) * (yr - range[0])) / (range[1] - range[0])
    const fromX = (x) => range[0] + ((x - pad) * (range[1] - range[0])) / (right - pad)
    const sorted = [...people].sort((a, b) => (year(a.born) ?? now) - (year(b.born) ?? now))
    const byId = new Map(),
      top = h * 0.12,
      bottom = h * 0.9
    // Keep each household together along one bank before opening the next fork.
    const order = [],
      seen = new Set(),
      included = new Set(sorted.map((p) => p.id))
    function visit(id) {
      if (seen.has(id) || !included.has(id)) return
      const group = [
        id,
        ...book.pairs
          .filter((e) => e.includes(id))
          .map((e) => e.find((key) => key !== id))
          .filter((key) => included.has(key) && !seen.has(key)),
      ]
      for (const key of group) {
        if (!seen.has(key)) {
          seen.add(key)
          order.push(key)
        }
      }
      for (const [parent, child] of book.descent) if (group.includes(parent)) visit(child)
    }
    for (const p of sorted) visit(p.id)
    const lane = (i) => top + ((bottom - top) * (order.indexOf(sorted[i].id) + 0.5)) / sorted.length
    const amp = Math.min(h * 0.12, 64)
    sorted.forEach((person, i) => {
      const phase = (seedOf(person.id) % 200) / 57
      const wave = (x) =>
        amp *
        (0.82 * Math.sin((x / w) * 7.9 - 0.22) + 0.39 * Math.sin((x / w) * 12.5 + phase * 0.38))
      const start = year(person.born),
        stop = year(person.died) ?? range[1]
      const x0 = xFor(start ?? range[0]),
        x1 = xFor(Math.max(start ?? range[0], stop))
      const parents = book.descent
        .filter((edge) => edge[1] === person.id)
        .map(([id]) => byId.get(id))
        .filter(Boolean)
      const source = parents.length ? parents[0].at(x0) : lane(i) + wave(x0)
      const length = Math.min(w * 0.19, Math.max(12, (x1 - x0) * 0.6))
      const at = (x) => blend(source, lane(i) + wave(x), soft((x - x0) / length))
      byId.set(person.id, {
        person,
        x0,
        x1,
        at,
        parents: parents.map((p) => p.person.id),
        phase,
        missing: start === null,
      })
    })
    paths = [...byId.values()]
    const key = w + '-' + h + '-' + focus.family
    if (landKey !== key) {
      land = seabed(w, h, seedOf(focus.family))
      landKey = key
    }
    artwork = document.createElement('canvas')
    artwork.width = canvas.width
    artwork.height = canvas.height
    const g = artwork.getContext('2d')
    g.scale(ratio, ratio)
    g.drawImage(land, 0, 0, w, h)
    g.lineJoin = 'round'
    g.lineCap = 'round'
    for (const p of paths) {
      const rng = dice(seedOf(p.person.id)),
        external = p.person.family !== focus.family,
        selected = p.person.id === focus.id
      const cols = palettes[selected ? 'focus' : external ? 'cross' : 'home']
      const width = Math.min(48, (h / (sorted.length + 1)) * 0.57) * (selected ? 1.19 : 1),
        dx = p.x1 - p.x0
      const count = Math.max(22, Math.ceil(dx / 3)),
        phase = p.phase
      const samples = Array.from({ length: count + 1 }, (_, i) => {
        const t = i / count,
          x = p.x0 + t * dx
        const birth = soft(t / 0.14),
          end = p.person.died ? soft((1 - t) / 0.27) : soft((1 - t) / 0.105)
        const swell = 0.72 + 0.21 * Math.sin(9 * t + phase) + 0.12 * Math.sin(17 * t - phase)
        return { t, x, y: p.at(x), r: width * (0.025 + 0.975 * birth * end) * swell }
      })
      const profile = (s, f) => {
        const fold = Math.sin((Math.PI * (f + 1)) / 2)
        const eddy =
          0.3 * Math.sin(11 * s.t + phase + f * 2.8) + 0.16 * Math.sin(22 * s.t - phase + f * 4)
        return s.y + s.r * (f + fold * eddy)
      }
      const fill = (low, high, color) => {
        g.beginPath()
        samples.forEach((s, i) =>
          i ? g.lineTo(s.x, profile(s, low)) : g.moveTo(s.x, profile(s, low)),
        )
        for (let i = count; i >= 0; i--) g.lineTo(samples[i].x, profile(samples[i], high))
        g.closePath()
        g.fillStyle = color
        g.fill()
      }
      const inks = external
        ? ['#9c594a', '#c07556', '#f0ac78', '#ffcc91', '#c67759', '#eaa576', '#864d47']
        : selected
          ? ['#619c85', '#afdc92', '#e1f7a7', '#a4dfac', '#77c7b0', '#479c95', '#245f70']
          : ['#24595f', '#487e77', '#71a895', '#a4c9a6', '#81b6a0', '#56918e', '#32686e']
      fill(-1, 1, inks[0])
      const cuts = [-1, -0.78, -0.55, -0.21, 0.08, 0.43, 0.72, 1]
      for (let j = 0; j < inks.length; j++) fill(cuts[j], cuts[j + 1], inks[j])
      for (let j = 0; j < 63; j++) {
        const f = rng() * 2 - 1,
          start = Math.floor(rng() * count * 0.42),
          stop = count - Math.floor(rng() * count * 0.33)
        g.beginPath()
        for (let i = start; i <= stop; i++) {
          const s = samples[i],
            grain = 0.037 * Math.sin(s.t * (32 + j * 0.27) + j) * Math.sin(Math.PI * s.t)
          const y = profile(s, f + grain)
          i === start ? g.moveTo(s.x, y) : g.lineTo(s.x, y)
        }
        g.strokeStyle = j % 4 === 0 ? '#143e48' : cols[3]
        g.globalAlpha = 0.19 + rng() * 0.43
        g.lineWidth = 0.35 + rng() * 0.66
        g.stroke()
      }
      g.globalAlpha = 1
      if (p.parents.length > 1) {
        const other = byId.get(p.parents[1]),
          x = p.x0,
          y = other.at(x),
          end = Math.min(p.x1, x + w * 0.07)
        g.setLineDash([2, 3])
        g.lineWidth = 1.45
        g.strokeStyle = '#f6bc92'
        g.beginPath()
        g.moveTo(x, y)
        g.bezierCurveTo(end, y, x, p.at(end), end, p.at(end))
        g.stroke()
        g.setLineDash([])
      }
      const tip = p.x0,
        tipY = p.at(tip)
      g.beginPath()
      g.arc(tip, tipY, 3.1, 0, Math.PI * 2)
      g.fillStyle = cols[4]
      g.fill()
    }
    // A partner can be recorded long before a child. Keep that crossing visible.
    for (const [a, b] of book.pairs) {
      const p = byId.get(a),
        q = byId.get(b)
      if (!p || !q) continue
      const end = Math.min(p.x1, q.x1),
        start = Math.max(p.x0, q.x0)
      if (end <= start) continue
      const x = blend(start, end, 0.53),
        dy = q.at(x) - p.at(x)
      g.setLineDash([2, 5])
      g.strokeStyle = '#fbb996aa'
      g.lineWidth = 1
      g.beginPath()
      g.moveTo(x, p.at(x))
      g.bezierCurveTo(x + 12, p.at(x) + dy * 0.3, x - 12, q.at(x) - dy * 0.3, x, q.at(x))
      g.stroke()
      g.setLineDash([])
    }
    layout = paths.map((p, i) => {
      const gap = p.x1 - p.x0,
        pos = i % 3 === 0 ? 0.43 : i % 3 === 1 ? 0.67 : 0.79
      const x =
        w < 600
          ? Math.max(65, Math.min(w - 67, p.x0 + gap * pos))
          : Math.max(72, Math.min(w - 78, p.x0 + gap * pos))
      return {
        person: p.person,
        x,
        y: p.at(Math.min(p.x1, Math.max(x, p.x0))) - 13,
        attachX: Math.min(p.x1, Math.max(x, p.x0)),
        origin: xFor,
        fromX,
      }
    })
    // Nameplates float just off their own channels. Leave room for neighboring lives.
    const minGap = w < 600 ? 34 : 38,
      labelWidth = w < 600 ? 138 : 172
    const placed = []
    for (const p of [...layout].sort((a, b) => a.y - b.y)) {
      for (const other of placed)
        if (Math.abs(p.x - other.x) < labelWidth && Math.abs(p.y - other.y) < minGap)
          p.y = other.y + minGap
      p.y = Math.min(h - 13, p.y)
      placed.push(p)
      const attachY = byId.get(p.person.id).at(p.attachX)
      g.beginPath()
      g.moveTo(p.x, p.y)
      g.lineTo(p.attachX, attachY)
      g.lineWidth = 0.8
      g.strokeStyle = '#d5e9c6aa'
      g.stroke()
    }
    draw(chosenYear)
    return layout.map((p) => ({ ...p, x: (p.x / w) * 100, y: (p.y / h) * 100 }))
  }
  function draw(yr) {
    if (!artwork) return 0
    const { w, h, ratio } = dim
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.drawImage(artwork, 0, 0)
    c.scale(ratio, ratio)
    const x = layout[0]?.origin(yr) ?? 0
    c.fillStyle = '#06182422'
    c.fillRect(x, 0, w - x, h)
    for (const p of paths) {
      if (!isPresent(p.person, yr) || x < p.x0 || x > p.x1) continue
      const y = p.at(x)
      c.beginPath()
      c.arc(x, y, 5, 0, Math.PI * 2)
      c.fillStyle = '#ecffad'
      c.fill()
      c.strokeStyle = '#133c3d'
      c.lineWidth = 1.5
      c.stroke()
    }
    return (100 * x) / w
  }
  function trace(yr, id, t) {
    draw(yr)
    const p = paths.find((p) => p.person.id === id)
    if (!p) return
    const x = blend(p.x0, p.x1, t),
      y = p.at(x)
    c.save()
    c.globalAlpha = Math.min(1, t * 12, (1 - t) * 9)
    c.strokeStyle = '#ecffbc'
    c.lineWidth = 2
    c.beginPath()
    for (let j = 0; j <= 20; j++) {
      const xx = Math.max(p.x0, x - 32 + j * 1.6)
      j ? c.lineTo(xx, p.at(xx)) : c.moveTo(xx, p.at(xx))
    }
    c.stroke()
    c.beginPath()
    c.arc(x, y, 4.4, 0, Math.PI * 2)
    c.fillStyle = '#efffbd'
    c.fill()
    c.restore()
  }
  return { prepare, draw, trace, yearAt: (x) => Math.round(layout[0]?.fromX(x) ?? now) }
}
