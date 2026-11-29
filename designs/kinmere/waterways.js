// The plan is in river coordinates. Positive x always points downstream.
export const extent = { x: 12, z: 5.4 }
export const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n))
export function ease(a, b, value) {
  const t = clamp((value - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
const mainBed = (x) =>
  0.92 + 0.35 * Math.sin(0.69 * x) + 0.14 * Math.sin(1.25 * x)
export function waterways(focus, mate, children) {
  const routes = []
  const fork = children.length > 0
  const pool = !!mate
  const add = (person, from, to, width, center, labelX) =>
    routes.push({ person, from, to, width, center, labelX })
  add(focus, -extent.x, pool || fork ? 2.25 : extent.x, 0.53, mainBed, -8.1)
  if (mate) {
    add(
      mate,
      -extent.x,
      2.1,
      0.46,
      (x) =>
        mainBed(x) -
        1.48 -
        (1 - ease(-10, -4.7, x)) * (2.5 + 0.3 * Math.cos(x)),
      -7.2,
    )
  }
  children.forEach((child, i) => {
    // Fill the outer banks first. Opening a later outlet leaves earlier courses intact.
    const divisions = 2 ** Math.floor(Math.log2(Math.max(1, i - 1)))
    const fraction = i < 2 ? i : (i - 1 - divisions + 0.5) / divisions
    const dest = -3.5 + 7 * fraction
    const start = pool ? 1.9 : 1.75
    add(
      child,
      start,
      extent.x,
      Math.min(0.31, 2 / children.length),
      (x) =>
        (pool ? 0.05 : mainBed(start)) +
        dest * ease(start, 7, x) +
        0.27 * Math.sin((x - start) * 0.86 + fraction) * ease(start, 4.4, x),
      8.6,
    )
  })
  return { routes, pool }
}
export function scoreRoute(route, x, z) {
  if (x < route.from || x > route.to) return 8
  return (
    Math.abs(z - route.center(x)) - route.width * (1 + 0.12 * Math.sin(x * 1.8))
  )
}
export function scoreLake(x, z) {
  const dx = (x - 1.95) / 2.3,
    dz = (z - 0.09) / 1.82
  const theta = Math.atan2(dz, dx)
  return (
    (Math.hypot(dx, dz) -
      1 -
      0.07 * Math.sin(3 * theta + 0.5) -
      0.045 * Math.cos(5 * theta)) *
    1.82
  )
}
