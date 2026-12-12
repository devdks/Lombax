import { now, year } from './book.js'
import { ease, clamp } from '../kinmere/waterways.js'

const darkMode = () => document.documentElement.dataset.mode === 'dark'
const night = [
  '#a8bdcc',
  '#f4b994',
  '#88dfd9',
  '#c4a7ce',
  '#dfcf8c',
  '#9ab9ee',
  '#e8acbd',
]
const colors = [
  '#266860',
  '#a54d27',
  '#116b82',
  '#78544b',
  '#937018',
  '#345680',
  '#9c4353',
]
export function limits(people) {
  const dates = people
    .flatMap((p) => [year(p.born), year(p.died) ?? now])
    .filter(Number.isFinite)
  return [
    Math.floor(Math.min(...dates, now - 1) / 5) * 5,
    Math.max(...dates, now),
  ]
}
export function layout(book, people, focus, all, width, height) {
  const [min, max] = limits(all)
  const left = width < 600 ? 89 : 147,
    right = width < 600 ? 12 : 28
  const xAt = (date) =>
    left + ((width - left - right) * (date - min)) / (max - min)
  const padding = width < 600 ? 40 : 44
  const row = (i) =>
    padding + ((height - 2 * padding) * (i + 0.5)) / Math.max(people.length, 1)
  const lines = people.map((person, i) => ({
    person,
    i,
    x0: xAt(year(person.born)),
    x1: xAt(year(person.died) ?? now),
    color: (darkMode() ? night : colors)[i % colors.length],
    y: row(i),
  }))
  // A single overpass keeps row changes local. Pick two overlapping lives with no recorded edge.
  const edges = [...book.descent, ...book.pairs]
  let crossing
  for (let i = 1; i < lines.length; i++) {
    const a = lines[i - 1],
      b = lines[i]
    if (
      edges.some(
        (edge) => edge.includes(a.person.id) && edge.includes(b.person.id),
      )
    )
      continue
    const start = Math.max(a.x0, b.x0),
      end = Math.min(a.x1, b.x1)
    if (end - start < (width - left - right) * 0.23) continue
    crossing = {
      a,
      b,
      start: start + (end - start) * 0.22,
      end: start + (end - start) * 0.63,
    }
    break
  }
  for (const line of lines) {
    line.yAt = (x) => {
      const c = crossing
      if (!c || (line !== c.a && line !== c.b)) return line.y
      const other = line === c.a ? c.b : c.a
      return line.y + (other.y - line.y) * ease(c.start, c.end, x)
    }
  }
  const joints = book.descent
    .filter(([a, b]) => a === focus.id || b === focus.id)
    .map(([a, b]) => [
      lines.find((l) => l.person.id === a),
      lines.find((l) => l.person.id === b),
    ])
    .filter(([a, b]) => a && b && a.x0 <= b.x0 && a.x1 >= b.x0)
  return { lines, joints, crossing, min, max, left, right, xAt, width, height }
}

export function chronology(canvas) {
  const ctx = canvas.getContext('2d')
  let plan, selected, paper
  function stroke(line, color, weight) {
    ctx.beginPath()
    ctx.moveTo(line.x0, line.yAt(line.x0))
    for (let x = line.x0 + 2; x < line.x1; x += 2) ctx.lineTo(x, line.yAt(x))
    ctx.lineTo(line.x1, line.yAt(line.x1))
    ctx.strokeStyle = color
    ctx.lineWidth = weight
    ctx.stroke()
  }
  function ring(x, y, r, color) {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fillStyle = paper
    ctx.fill()
    ctx.lineWidth = 1.7
    ctx.strokeStyle = color
    ctx.stroke()
  }
  function draw(date) {
    if (!plan) return
    const { width: w, height: h, lines, joints, min, max, xAt, left } = plan
    const dark = darkMode()
    paper = dark ? '#1e1e28' : '#f7f4e9'
    const birth = dark ? '#ffc498' : '#ad562f'
    const dpr = canvas.width / w
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, w, h)
    ctx.lineCap = 'round'
    for (let date = Math.ceil(min / 10) * 10; date <= max; date += 10) {
      const x = xAt(date)
      ctx.fillStyle = dark ? '#c5af9333' : '#234d4426'
      ctx.fillRect(x, 20, 1, h - 40)
      if (w > 650 || date % 30 === 0) {
        ctx.font = '10px monospace'
        ctx.fillStyle = dark ? '#c1bdba' : '#51665e'
        ctx.textAlign = 'center'
        ctx.fillText(date, x, 15)
      }
    }
    for (const l of lines) {
      ctx.setLineDash([1, 4])
      ctx.strokeStyle = dark ? '#c1bdba77' : '#627a7077'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(left - 2, l.y)
      ctx.lineTo(l.x0, l.y)
      ctx.stroke()
      ctx.setLineDash([])
    }
    // The vertical birth link passes underneath every life. Only recorded endpoints carry rings.
    for (const [parent, child] of joints) {
      const x = child.x0
      ctx.beginPath()
      ctx.moveTo(x, parent.yAt(x))
      ctx.lineTo(x, child.yAt(x))
      ctx.strokeStyle = birth
      ctx.lineWidth = 1.3
      ctx.setLineDash([3, 3])
      ctx.stroke()
      ctx.setLineDash([])
    }
    const ordered = lines
      .filter((l) => l.person.id !== selected)
      .concat(lines.filter((l) => l.person.id === selected))
    for (const l of ordered) {
      const active = l.person.id === selected
      stroke(l, paper, active ? 10 : 8)
      if (dark) {
        ctx.shadowColor = l.color
        ctx.shadowBlur = active ? 10 : 4
      }
      stroke(l, l.color, active ? 3.5 : 2)
      ctx.shadowBlur = 0
      ctx.fillStyle = l.color
      ctx.beginPath()
      ctx.arc(l.x0, l.yAt(l.x0), 2.7, 0, Math.PI * 2)
      ctx.fill()
      const ey = l.yAt(l.x1)
      if (l.person.died) ring(l.x1, ey, 3, l.color)
      else {
        ctx.beginPath()
        ctx.moveTo(l.x1 - 4, ey - 3)
        ctx.lineTo(l.x1, ey)
        ctx.lineTo(l.x1 - 4, ey + 3)
        ctx.lineWidth = 1.5
        ctx.strokeStyle = l.color
        ctx.stroke()
      }
    }
    for (const [p, c] of joints) {
      ring(c.x0, p.yAt(c.x0), 4, birth)
      ring(c.x0, c.yAt(c.x0), 4, birth)
    }
    const x = xAt(date)
    for (const l of lines)
      if (x >= l.x0 && x <= l.x1) {
        ctx.beginPath()
        ctx.arc(x, l.yAt(x), 2.1, 0, Math.PI * 2)
        ctx.fillStyle = '#fff6e4'
        ctx.fill()
      }
    ctx.fillStyle = birth
    ctx.beginPath()
    ctx.moveTo(x - 4, h - 8)
    ctx.lineTo(x, h - 15)
    ctx.lineTo(x + 4, h - 8)
    ctx.fill()
    return (x / w) * 100
  }
  return {
    prepare(book, people, focus, all) {
      const w = canvas.clientWidth,
        h = canvas.clientHeight,
        dpr = Math.min(devicePixelRatio, 2)
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      selected = focus.id
      plan = layout(book, people, focus, all, w, h)
      return plan.lines.map((l) => ({
        person: l.person,
        y: (l.y / h) * 100,
        color: l.color,
      }))
    },
    yearAt(x) {
      return Math.round(
        plan.min +
          clamp((x - plan.left) / (plan.width - plan.left - plan.right), 0, 1) *
            (plan.max - plan.min),
      )
    },
    personAt(x, y) {
      const candidates = plan.lines.filter(
        (l) => x >= l.x0 - 3 && x <= l.x1 + 3 && Math.abs(y - l.yAt(x)) <= 8,
      )
      return (
        candidates.find((l) => l.person.id === selected)?.person ||
        candidates.at(-1)?.person
      )
    },

    draw,
  }
}
