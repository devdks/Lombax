import { dateAt, dateLabel, days, money } from './plan.js'

const palette = {
  grid: '#355448', zero: '#8fa193', labels: '#becbc0',
  planned: '#f5e9c9', trial: '#c4e6a1', short: '#ffac8c', muted: '#b3b39c',
}
const compact = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact' })
const tickLabel = value => Math.abs(value) < 100_000 ? money(value) : compact.format(value / 100).replace('-', '−')

function scale(values, tickCount) {
  const low = Math.min(0, ...values)
  const high = Math.max(100, ...values)
  const rough = (high - low) / tickCount
  const magnitude = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 2.5, 5, 10].find(factor => factor * magnitude >= rough) * magnitude
  return { low: Math.min(-step / 2, low - step * .25), high: Math.ceil(high / step) * step, step }
}

function trace(series, x, y) {
  const points = [{ x: x(0), y: y(series.opening) }]
  for (const event of series.events) {
    points.push({ x: x(event.x), y: points.at(-1).y })
    points.push({ x: x(event.x), y: y(event.balance) })
  }
  points.push({ x: x(days), y: points.at(-1).y })
  return points
}

function drawLine(ctx, points) {
  ctx.beginPath()
  points.forEach(({ x, y }, index) => {
    if (index === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  })
}

function hatch(ctx, points, zero, right, bottom) {
  ctx.save()
  ctx.beginPath()
  ctx.rect(points[0].x, zero, right - points[0].x, bottom - zero)
  ctx.clip()
  drawLine(ctx, points)
  ctx.lineTo(right, zero)
  ctx.lineTo(points[0].x, zero)
  ctx.closePath()
  ctx.fillStyle = '#ff926438'
  ctx.fill()
  ctx.clip()
  ctx.strokeStyle = '#ffa48368'
  ctx.lineWidth = 1
  ctx.beginPath()
  for (let x = points[0].x; x < right + bottom - zero; x += 7) {
    ctx.moveTo(x, zero)
    ctx.lineTo(x - (bottom - zero), bottom)
  }
  ctx.stroke()
  ctx.restore()
}

function strokeBalance(ctx, points, zero, above, below, dashed = false) {
  const colors = ctx.createLinearGradient(0, 0, 0, ctx.canvas.clientHeight)
  const boundary = (zero + .5) / ctx.canvas.clientHeight
  colors.addColorStop(boundary, above)
  colors.addColorStop(boundary, below)
  ctx.strokeStyle = colors
  ctx.lineWidth = dashed ? 2 : 2.5
  ctx.setLineDash(dashed ? [5, 4] : [])
  drawLine(ctx, points)
  ctx.stroke()
  ctx.setLineDash([])
}

export function drawChart(canvas, start, original, trial) {
  const w = canvas.clientWidth
  const h = canvas.clientHeight
  if (!w || !h) return
  const dpr = Math.min(devicePixelRatio || 1, 3)
  canvas.width = Math.round(w * dpr)
  canvas.height = Math.round(h * dpr)
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0)

  const balances = [original, trial].filter(Boolean).flatMap(series => [series.opening, ...series.events.map(event => event.balance)])
  const short = h < 155
  const limits = scale(balances, short ? 2 : 4)
  const narrow = w < 590
  const left = narrow ? 46 : 64
  const right = w - (narrow ? 6 : 12)
  const top = short ? 20 : 24
  const bottom = h - (short ? 26 : 36)
  const x = day => left + day * (right - left) / days
  const y = balance => top + (limits.high - balance) * (bottom - top) / (limits.high - limits.low)
  const zero = y(0)

  ctx.font = `${narrow ? 11 : 12}px 'Courier New', monospace`
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'right'
  ctx.lineWidth = 1
  for (let tick = Math.ceil(limits.low / limits.step) * limits.step; tick <= limits.high; tick += limits.step) {
    ctx.strokeStyle = tick === 0 ? palette.zero : palette.grid
    ctx.fillStyle = tick === 0 ? palette.planned : palette.labels
    ctx.setLineDash(tick === 0 ? [4, 4] : [])
    ctx.beginPath()
    ctx.moveTo(left, y(tick))
    ctx.lineTo(right, y(tick))
    ctx.stroke()
    ctx.fillText(tickLabel(tick || 0), left - 8, y(tick))
  }
  ctx.setLineDash([])
  ctx.textAlign = 'center'
  ctx.strokeStyle = palette.grid
  ctx.fillStyle = palette.labels
  const interval = w < 415 ? 4 : narrow ? 2 : 1
  for (let day = 0; day <= days; day += 1) {
    ctx.beginPath()
    ctx.moveTo(x(day), top)
    ctx.lineTo(x(day), bottom)
    ctx.stroke()
    if (day < days && day % interval === 0) {
      const date = dateAt(start, day)
      const label = interval > 1 || day === 0 || day % 4 === 0 || date.getUTCDate() === 1 ? dateLabel(start, day) : String(date.getUTCDate())
      ctx.fillText(label, Math.max(left + 15, x(day + .5)), bottom + (short ? 14 : 19))
    }
  }

  const baseline = trace(original, x, y)
  if (original.lowest.cents < 0) hatch(ctx, baseline, zero, right, bottom)
  strokeBalance(ctx, baseline, zero, trial ? palette.muted : palette.planned, palette.short)
  if (trial) strokeBalance(ctx, trace(trial, x, y), zero, palette.trial, palette.short, true)

  const deposit = original.events.find(event => event.kind === 'deposit')
  if (deposit) {
    const name = deposit.label.length > 19 ? `${deposit.label.slice(0, 18)}…` : deposit.label
    const label = `${name} +${tickLabel(deposit.cents)}`
    const point = x(deposit.x)
    const labelWidth = ctx.measureText(label).width
    const labelX = Math.max(left + labelWidth / 2, Math.min(point, right - labelWidth / 2))
    ctx.fillStyle = '#132e25'
    ctx.fillRect(labelX - labelWidth / 2 - 4, 3, labelWidth + 8, 15)
    ctx.fillStyle = palette.trial
    ctx.fillText(label, labelX, 10)
    ctx.strokeStyle = '#9eb491a0'
    ctx.setLineDash([2, 4])
    ctx.beginPath()
    ctx.moveTo(point, top)
    ctx.lineTo(point, y(deposit.balance))
    ctx.stroke()
    ctx.setLineDash([])
    ctx.beginPath()
    ctx.arc(point, y(deposit.balance), 3.5, 0, Math.PI * 2)
    ctx.fill()
  }
}
