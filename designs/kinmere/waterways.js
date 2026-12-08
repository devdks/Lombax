// The plan is in river coordinates. Positive x always points downstream.
export const extent = { x: 12, z: 5.4 }
export const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n))
export function ease(a, b, value) {
  const t = clamp((value - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
const mainBed = (x) =>
  0.92 + 0.35 * Math.sin(0.69 * x) + 0.14 * Math.sin(1.25 * x)

// Fill opposite banks first, then bisect gaps without moving older outlets.
function outletFraction(index) {
  if (index < 2) return index
  const divisions = 2 ** Math.floor(Math.log2(index - 1))
  return (index - 1 - divisions + 0.5) / divisions
}

// Keep the original courses and lake dimensions for a single recorded pair.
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
    const fraction = outletFraction(i)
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
  const junctions = mate
    ? [{ mate, children, paired: true, x: 1.95, z: 0.09, rx: 2.3, rz: 1.82 }]
    : []
  for (const route of routes.slice(1)) route.junction = junctions[0]
  return { routes, junctions }
}

export function familyWaterways({ focus, groups, solo }) {
  if (!groups.length) return waterways(focus, null, solo)
  if (groups.length === 1 && groups[0].paired && !solo.length)
    return waterways(focus, groups[0].mate, groups[0].children)

  // Each inlet comes from the far bank. Outlets leave along the near bank
  // before the next junction, so a child never flows into another union.
  const reaches = solo.length ? [...groups, { children: solo }] : groups
  const spacing = 18 / reaches.length
  const trunk = (x) => mainBed(x) - 0.92
  const routes = [
    {
      person: focus,
      from: -extent.x,
      to: extent.x,
      width: 0.48,
      center: trunk,
      labelX: -10,
    },
  ]
  const junctions = []
  reaches.forEach((group, i) => {
    const x = -9 + (i + 0.5) * spacing
    const z = trunk(x)
    const reach = Math.min(6, spacing * 0.66)
    let junction
    if (group.mate) {
      junction = {
        ...group,
        x,
        z,
        rx: Math.min(1.98, spacing * 0.32),
        rz: 1.57,
      }
      junctions.push(junction)
      routes.push({
        person: group.mate,
        junction,
        from: x - reach,
        to: x,
        width: Math.min(0.43, spacing * 0.13),
        center: (t) => z - (z + extent.z + 0.8) * (1 - ease(x - reach, x, t)),
        labelX: x - reach * 0.49,
      })
    }
    group.children.forEach((person, index) => {
      // Fan out from the lake shore. Unpaired branches start on the trunk.
      const fraction = 1 - outletFraction(index)
      const start =
        x - (junction?.paired ? junction.rx * 0.4 * (1 - fraction) : 0)
      const end = x + reach * (0.28 + 0.66 * fraction)
      routes.push({
        person,
        junction,
        from: start,
        to: end,
        width: Math.min(0.31, (reach * 0.19) / group.children.length),
        center: (t) => z + (extent.z + 0.8 - z) * ease(start, end, t),
        labelX: start + (end - start) * 0.58,
      })
    })
  })
  for (const route of routes.slice(1)) route.bankExit = true
  return { routes, junctions }
}
export function scoreRoute(route, x, z) {
  if (route.bankExit) {
    // Fade the terrain away from an off-slab endpoint instead of cutting a
    // vertical wall there. Widen steep reaches across x to keep a visible bed.
    const t = clamp(x, route.from, route.to)
    const slope = (route.center(t + 0.05) - route.center(t - 0.05)) / 0.1
    const width = route.width * Math.min(3.6, Math.hypot(1, slope))
    return (
      Math.hypot(x - t, z - route.center(t)) -
      width * (1 + 0.12 * Math.sin(t * 1.8))
    )
  }
  if (x < route.from || x > route.to) return 8
  return (
    Math.abs(z - route.center(x)) - route.width * (1 + 0.12 * Math.sin(x * 1.8))
  )
}
export function scoreLake(x, z, lake) {
  const dx = (x - lake.x) / lake.rx,
    dz = (z - lake.z) / lake.rz
  const theta = Math.atan2(dz, dx)
  return (
    (Math.hypot(dx, dz) -
      1 -
      0.07 * Math.sin(3 * theta + 0.5) -
      0.045 * Math.cos(5 * theta)) *
    lake.rz
  )
}
