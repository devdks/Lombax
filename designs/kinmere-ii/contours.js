// Contour lines fade into the margins of the sheet.
const ns = 'http://www.w3.org/2000/svg'
const ink = document.createElementNS(ns, 'svg')
ink.setAttribute('viewBox', '0 0 1440 900')
ink.setAttribute('preserveAspectRatio', 'none')
ink.setAttribute('aria-hidden', 'true')
ink.classList.add('contours')
for (const [x, y, phase] of [
  [-85, 610, 0],
  [1460, 265, 1.9],
  [740, -250, 2],
]) {
  for (let i = 0; i < 34; i++) {
    const path = document.createElementNS(ns, 'path')
    let d = ''
    for (let n = 0; n <= 360; n++) {
      const a = (n * Math.PI) / 180
      const r =
        (40 + i * 12) *
        (1 +
          0.14 * Math.sin(a * 3 + phase) +
          0.055 * Math.cos(a * 8 + phase + i * 0.11) +
          0.02 * Math.sin(a * 13 + i * 0.08))
      d +=
        (n ? 'L' : 'M') +
        Math.round(x + r * Math.cos(a)) +
        ' ' +
        Math.round(y + 1.23 * r * Math.sin(a))
    }
    path.setAttribute('d', d)
    path.setAttribute('opacity', (1 - i / 34) * (i % 5 === 0 ? 0.34 : 0.19))
    ink.append(path)
  }
}
document.body.prepend(ink)
