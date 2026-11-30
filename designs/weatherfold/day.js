import { clamp, frontAt, plants } from './transect.js'

export const secondsPerHour = 3
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

// A repeatable field model. Seasonal thaw is a separate control from the
// surface frost cycle, so a cold night never resets summer to spring.
export function sampleDay(id, hours, preview, season) {
  const hour = hours % 24
  const dark = 1 - smooth(4.2, 7, hour) + smooth(17.7, 20.4, hour)
  const fog = preview ?? clamp((hour - 4.5) / 4)
  const intake = plants.map(({ x }) => {
    const reach = 4.5 + (x + 10) / 5
    const age = preview === null ? hour - reach : (frontAt(fog) - x) / 4
    const blades = smooth(-0.35, 0.35, age) * (1 - smooth(0.65, 2.15, age))
    const damp = smooth(0.16, 1.1, age) * (1 - smooth(1.7, 6.5, age))
    const uptake = smooth(1, 3.8, age) * (1 - smooth(6.2, 10, age))
    return { blades, damp, uptake }
  })
  const flood = ((hour - 3.6) * Math.PI) / 6
  const tide =
    preview ?? 0.5 - 0.46 * Math.cos(flood) + 0.035 * Math.cos(flood / 2)
  const frost = 1 - smooth(6.5, 11.8, hour) + smooth(18, 23, hour)
  return {
    hour,
    dark,
    intake,
    frost,
    progress: id === 'namib' ? fog : id === 'mangrove' ? tide : season,
    fogOpacity:
      preview === null
        ? smooth(3.8, 4.75, hour) * (1 - smooth(7.7, 8.65, hour))
        : 1 - smooth(0.91, 1, fog),
    ebb: preview === null && Math.sin(flood) < 0,
  }
}

export function observeDay(id, state, cut) {
  const { progress: p, hour, frost, intake, ebb } = state
  if (id === 'namib') {
    if (intake.some((tussock) => tussock.uptake > 0.22))
      return cut
        ? [
            'Roots taking up water',
            'Pale traces move inward as the damp patches shrink around the roots.',
          ]
        : [
            'Water uptake',
            'Damp sand fades as the grass takes up water and the dune dries in the sun.',
          ]
    if (intake.some((tussock) => tussock.blades > 0.08))
      return [
        'Fog on the grass',
        'Beads form on the blades, run down the stems and darken the sand.',
      ]
    if (hour >= 3.8 && hour < 5.3)
      return [
        'Before the fog',
        'A bank of Atlantic fog is gathering at the coastal edge.',
      ]
    if (hour > 17 || hour < 3.8)
      return [
        'Night on the dune',
        'The grass stirs in the dark. Another fog bank arrives before dawn.',
      ]
    return ['Dry sand', 'The warm dune has dried around the tussocks.']
  }
  if (id === 'mangrove') {
    if (p < 0.3)
      return [
        'Low tide',
        'The mud is exposed. Juvenile fish gather in the creek.',
      ]
    if (p > 0.8)
      return [
        'High tide',
        'The school fans out beneath the flooded prop roots.',
      ]
    return ebb
      ? ['Ebb tide', 'The fish retreat toward the creek as the shallows drain.']
      : ['Flood tide', 'Young fish follow the rising water toward the roots.']
  }
  if (frost > 0.67)
    return cut
      ? [
          'Frost above, peat below',
          'The night cools the skin of the hollow. The deeper seasonal layers keep their shape.',
        ]
      : [
          'Night frost',
          'A pale crust gathers around the hollow and across the grasses.',
        ]
  if (frost > 0.16)
    return [
      hour < 12 ? 'Frost lifting' : 'Frost forming',
      'The pale surface changes first around the edge of the hollow.',
    ]
  if (p < 0.17)
    return ['Spring snow', 'Snow still covers the hollow through the warmest part of the day.']
  return cut
    ? [
        'Summer active layer',
        'The thawed peat sits above ice-rich ground that limits drainage.',
      ]
    : [
        'Afternoon meltwater',
        'Liquid water lies open in the hollow while the sedges move in the breeze.',
      ]
}
