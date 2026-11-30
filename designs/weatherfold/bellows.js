// Bellows Reach is a fictional basalt headland. Both views sample this section.
export const vents = [0, 5.82]
export const swellHours = 6
export const sectionZ = 0.2
const clamp = (v) => Math.max(0, Math.min(1, v))
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}

export function swellAt(hours, opening) {
  const cycle = Math.floor(hours / swellHours)
  const phase = hours / swellHours - cycle
  const force = 0.83 + 0.14 * Math.sin(cycle * 2.13 + 0.3)
  const pulse = (a, b, c, d) => smooth(a, b, phase) * (1 - smooth(c, d, phase))
  const charge = pulse(0.19, 0.44, 0.5, 0.8) * force
  const mainJet = pulse(0.41, 0.49, 0.53, 0.68) * force * (1 - 0.48 * opening)
  const innerJet = pulse(0.44, 0.54, 0.58, 0.72) * force * opening
  const front = -11 + 7 * smooth(0, 0.27, phase)
  return { phase, force, opening, front, charge, jets: [mainJet, innerJet] }
}

export function describeSwell({ phase, opening }, cut) {
  if (phase < 0.24)
    return [
      'Swell approaching',
      'A white crest runs in from the left toward the foot of the basalt.',
    ]
  if (phase < 0.41)
    return [
      'Water enters the cave',
      cut
        ? 'Follow the rising water beneath the roof. Both chimneys are still quiet.'
        : 'The crest vanishes under the cliff. Open the headland to follow it.',
    ]
  if (phase < 0.68)
    return [
      'The headland exhales',
      opening === 0
        ? 'The inland vent is shut. The seaward chimney throws the whole plume.'
        : opening > 0.95
          ? 'Both vents are open. The inland plume follows the first a moment later.'
          : 'Spray rises at the seaward chimney first. The inland opening shares the surge.',
    ]
  return [
    'Backwash',
    'The spray falls and water slips out of the cave before the next swell.',
  ]
}

export function nextSwellStage(hours) {
  const cycle = Math.floor(hours / swellHours)
  const phase = hours / swellHours - cycle
  const next =
    phase < 0.24 ? 0.34 : phase < 0.41 ? 0.54 : phase < 0.68 ? 0.82 : 1.11
  return (cycle + next) * swellHours
}

export const hexRadius = 0.56
export const pitch = Math.sqrt(3) * hexRadius
export function basaltCell(col, row) {
  const x = (col + (Math.abs(row) % 2) / 2) * pitch
  const z = row * hexRadius * 1.5
  const grain = (Math.sin(col * 71.3 + row * 31.7 + 8.2) * 4371.7) % 1
  const coast = -4.8 + 0.75 * Math.sin(z * 0.98) - 0.34 * z
  const rise = smooth(coast - 1.6, coast + 0.5, x)
  const tor = Math.exp(-((x - 5.5) ** 2 / 12 + (z + 3.3) ** 2 / 2.7))
  const stack = Math.exp(-((x + 7.4) ** 2 / 1.6 + (z + 3.8) ** 2 / 1.25))
  const top =
    -1.65 +
    rise * (3.25 + 0.28 * Math.sin(x * 0.63 - z * 0.86)) +
    2.05 * tor +
    3.75 * stack +
    grain * (0.12 + 0.22 * rise)
  const cave = Math.abs(z) < 1.2 && x < vents[1] + 0.45 && top > -1
  const vent = row === 0 ? vents.findIndex((v) => Math.abs(x - v) < 0.4) : -1
  return {
    x,
    z,
    top,
    grain,
    cave,
    vent,
    floor: -1.68 + 0.09 * Math.sin(x),
    roof: 0.32 + 0.19 * Math.cos(x * 0.83),
  }
}

export function swellHeight(x, z, swell) {
  const ridge = x - swell.front + 0.17 * Math.sin(z * 1.3)
  const breaker =
    Math.exp((-ridge * ridge) / 0.48) * (1 - smooth(0.22, 0.36, swell.phase))
  const reach = smooth(0.18, 0.49, swell.phase) * 12 - 5.5
  return (
    -0.68 +
    0.76 * swell.force * breaker +
    0.78 *
      swell.charge *
      (1 - smooth(reach - 1.2, reach + 1, x)) *
      smooth(-7, -4, x)
  )
}

export function localResponse(target, strength) {
  if (target === 'jet')
    return strength > 0.09
      ? ['spray', 'The plume breaks into a fan of spray.']
      : ['grit', 'Salt grains skip across the quiet vent lip.']
  if (target === 'water')
    return strength > 0.1
      ? ['foam', 'Foam scatters across the incoming crest.']
      : ['ripple', 'A small ring spreads across the water.']
  return target === 'flowers'
    ? ['petals', 'The sea pinks bow and shake loose a few petals.']
    : ['grit', 'A few grains of salt skitter over the basalt.']
}
