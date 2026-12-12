import { clamp, ease, extent, familyWaterways } from '../kinmere/waterways.js'

// The family planner owns the order and spacing of the mouths. Within that
// space a course may double back in x, so measure distance along its bed.
function bend(route, i, plan) {
  const { from, to, bankExit, junction } = route
  const inlet = route.person === junction?.mate
  const trunk = i === 0
  const across = plan.routes.some((r) => r.bankExit)
  const width = trunk ? 0.65 : inlet ? 0.52 : plan.wide ? 0.36 : 0.41

  const { sin, PI } = Math
  const wave = (x) =>
    0.75 * sin(x * 0.74 + 0.6) +
    0.34 * sin(x * 1.18 - 0.4) +
    0.13 * Math.cos(x * 1.94 + 0.9)
  const trunkShift = (x) => wave(x) * (plan.wide ? 0.57 : 0.88)
  const fork = bankExit && !junction?.paired
  const start = route.center(from) + (fork && !inlet ? trunkShift(from) : 0)
  const end = route.center(to) + (fork && inlet ? trunkShift(to) : 0)
  if (!bankExit) {
    return {
      width,
      at(t) {
        const x = from + (to - from) * t
        // Paired inlets move together before they meet. After a fork each
        // child gets a distinct bend once the banks have separated.
        const offset = across
          ? trunkShift(x) +
            (trunk && !plan.wide
              ? 0.88 * ease(6, 9, x) * sin(x * 1.25 + 0.3)
              : 0)
          : trunk || inlet
            ? wave(x) * (to === extent.x ? 1.15 : 0.69) +
              (inlet ? 0.35 * sin(x * 1.42) * ease(0.9, 0.2, t) : 0)
            : (0.68 * sin(x * 0.99 + i * 1.8) + 0.31 * sin(x * 1.75)) *
              ease(0, 0.35, t)
        return [x, route.center(x) + offset]
      },
    }
  }
  const span = to - from
  const reach = Math.min(1, span / 4)
  // Wide sibling fans share the same lateral motion. This keeps the
  // intervening sand bars intact, even at the tightest inside bends.
  return {
    width,
    at(t) {
      const z = start + (end - start) * t
      const phase = inlet
        ? junction.x * 0.34
        : plan.wide
          ? (junction?.x || 0) * 0.17
          : 0.41 * i
      const swing = sin(t * PI) * sin(t * PI * 2.35 + phase)
      const offset =
        plan.wide && !inlet ? 0.57 * swing : (0.3 + 0.59 * reach) * swing
      const x = from + span * (0.57 * t + 0.43 * ease(0, 1, t)) + offset
      return [x, z]
    },
  }
}

export function riverPlan(kin) {
  const plan = familyWaterways(kin)
  const cells = new Map()
  const key = (x, z) => Math.floor(x) * 32 + Math.floor(z)
  plan.routes.forEach((route, i) => {
    const { at, width } = bend(route, i, plan)
    const steps = Math.ceil(
      (route.to - route.from + (route.bankExit ? 6 : 0)) * 6,
    )
    // A co-parent's junction lies on the bent trunk. It has no lake.
    if (route.person === route.junction?.mate && !route.junction.paired)
      route.junction.z = at(1)[1]
    let [x, z] = at(0),
      distance = 0
    const fraction = (route.labelX - route.from) / (route.to - route.from)
    ;[route.labelX, route.labelZ] = at(
      route.bankExit
        ? route.person === route.junction?.mate
          ? 0.4
          : 0.69
        : fraction,
    )
    for (let n = 1; n <= steps; n++) {
      const [u, v] = at(n / steps)
      const dx = u - x,
        dz = v - z,
        len = Math.hypot(dx, dz)
      const segment = { x, z, dx: dx / len, dz: dz / len, len, distance }
      // Only examine nearby reaches while sampling the mesh or hit testing.
      for (let a = Math.floor(x) - 3; a <= Math.floor(x) + 3; a++)
        for (let b = Math.floor(z) - 3; b <= Math.floor(z) + 3; b++) {
          const cell = key(a, b)
          if (!cells.has(cell)) cells.set(cell, new Map())
          const routes = cells.get(cell)
          if (!routes.has(route)) routes.set(route, [])
          routes.get(route).push(segment)
        }
      x = u
      z = v
      distance += len
    }
    route.width = width
  })
  // Each lookup returns the local tangent frame of the nearest segment
  // per channel, for continuous ripples at a steady speed through the bends.
  plan.sample = (x, z, visit) => {
    const cell = cells.get(key(x, z))
    if (!cell) return
    for (const [route, segments] of cell) {
      let min = 9,
        along = 0,
        sign = 1
      for (const s of segments) {
        const dx = x - s.x,
          dz = z - s.z
        const t = clamp(dx * s.dx + dz * s.dz, 0, s.len)
        const r2 = (dx - s.dx * t) ** 2 + (dz - s.dz * t) ** 2
        if (r2 >= min) continue
        min = r2
        sign = dx * s.dz > dz * s.dx ? -1 : 1
        along = s.distance + t
      }
      const d = Math.sqrt(min)
      const width =
        route.width *
        (1 + 0.11 * Math.sin(along * 1.85) + 0.055 * Math.cos(along * 3.1))
      visit(route, d - width, along, (sign * d) / width)
    }
  }
  return plan
}
