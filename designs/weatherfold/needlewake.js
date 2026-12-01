// The moon, dust and cut face share a section through the two iron seams.
import { clamp } from './transect.js'

export const orbitHours = 6
export const seams = [
  { x: -4.7, span: 2.85, height: 3.65, peak: 0.235 },
  { x: 4.65, span: 2.35, height: 3.1, peak: 0.435 },
]
// Siftcups grow just outside the sand beds, where the collapsing chains land.
export const siftcups = seams.flatMap(({ x, span }, bed) =>
  [
    [-1, -1.12, 0.91],
    [1, -0.82, 1],
    [-1, 0.95, 0.72],
    [1, 1.34, 0.81],
  ].map(([side, z, size]) => ({
    bed,
    x: x + side * (span + 0.35),
    z,
    size,
  })),
)
const tau = 2 * Math.PI
const impacts = [
  // centre X/Z, elliptical radii, excavation depth
  [0.4, 2.75, 2.05, 1.42, 0.51],
  [-8.35, 1.85, 0.94, 0.76, 0.32],
  [7.95, -2.13, 1.18, 0.92, 0.44],
  [-1.4, -1.85, 0.7, 0.54, 0.27],
  [1.73, 3.98, 0.46, 0.38, 0.15],
  [6.9, 3.3, 0.73, 0.6, 0.21],
]
const smooth = (v) => {
  const t = clamp(v)
  return t * t * (3 - 2 * t)
}
export function surface(x, z) {
  const back = Math.exp(-((z + 3.59 + 0.47 * Math.sin(x * 0.77)) ** 2) / 1.94)
  const spur =
    0.5 +
    0.31 * Math.sin(x * 0.64 - 0.65) +
    0.19 * Math.cos(x * 1.14 + z * 0.43)
  const scarp = back * (0.47 + 2.25 * spur * spur)
  let h =
    0.46 +
    0.17 * Math.sin(x * 0.81 + z * 0.46) +
    0.11 * Math.sin(z * 1.7 - x * 0.35) +
    scarp +
    0.085 * Math.sin(scarp * 21) * Math.min(1, scarp)
  for (const [cx, cz, rx, rz, depth] of impacts) {
    const r2 = ((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2
    if (r2 > 3) continue
    const r = Math.sqrt(r2)
    h +=
      depth * (0.76 * Math.exp(-((r - 1) ** 2) / 0.035) - Math.exp(-r2 * 2.7))
  }
  return h
}
export const halfSpan = (z) => 11 - 1.65 * (Math.abs(z) / 5.3) ** 4
export const burial = (i, setting) => (i ? 0.14 + 1.27 * setting : 0.18)
// A U-shaped mineral vein meets the two dust banks at its upturned ends.
export function seamHeight(i, u, setting) {
  const { x, span } = seams[i]
  return surface(x + u * span, 0.2) - burial(i, setting) - (1 - u * u) * 1.25
}
export function passAt(hours, setting) {
  const lap = Math.floor(hours / orbitHours)
  const phase = hours / orbitHours - lap
  const orbit = tau * (phase - 0.34)
  const moon = [
    8.35 * Math.sin(orbit),
    5.95 - 0.36 * Math.cos(orbit),
    -3.08 + 1.32 * Math.cos(orbit),
  ]
  const strength = 0.92 + 0.08 * Math.cos(lap * 1.81)
  const beds = seams.map(({ peak }, i) => {
    const offset = phase - peak
    const pull = smooth((offset + 0.205) / 0.18) * (1 - smooth(offset / 0.18))
    // Grains need time to assemble, and retain their chains briefly on descent.
    const chains =
      smooth((offset + 0.135) / 0.19) * (1 - smooth((offset - 0.065) / 0.21))
    const coupling = strength * (1 - (i ? 0.88 * setting : 0))
    const opening =
      smooth((offset - 0.07) / 0.12) * (1 - smooth((offset - 0.27) / 0.11))
    return {
      pull: pull * coupling,
      lift: chains * coupling,
      opening: opening * coupling,
    }
  })
  return { lap, phase, moon, beds, setting }
}
export function passLandmark(pass, cut) {
  const cup = feedingCup(pass)
  if (cup >= 0) {
    const { x, z } = siftcups[cup]
    return [x, surface(x, z) + 0.45, z, 'Feeding siftcup']
  }
  const i = pass.phase < 0.41 ? 0 : 1
  const bed = pass.beds[i],
    seam = seams[i]
  if (cut && bed.pull > 0.12)
    return [
      seam.x,
      seamHeight(i, 0, pass.setting),
      0.22,
      i ? 'Eastern seam' : 'Western seam',
    ]
  return [
    seam.x,
    surface(seam.x, 0) + seam.height * bed.lift * 0.9 + 0.07,
    0,
    bed.lift > 0.48 ? 'Dust bridge' : 'Iron sand',
  ]
}
export function feedingCup(pass) {
  return pass.phase >= 0.59 && pass.phase < 0.72 && pass.beds[1].opening > 0.22
    ? siftcups.findIndex((c) => c.bed === 1 && c.z < 0)
    : -1
}
export function describePass(pass, cut) {
  if (pass.phase < 0.17)
    return [
      'First pull',
      cut
        ? 'The western seam catches the pull first. Watch the sand above its two tips.'
        : 'The little moon approaches. Two banks of iron sand stir on the western flat.',
    ]
  if (pass.phase < 0.41)
    return [
      'Western bridge',
      'Grains stand end to end. The chains meet in an arch above the buried iron.',
    ]
  if (pass.phase < 0.59)
    return pass.setting > 0.68
      ? [
          'A buried field',
          'The western arch falls. The deeper eastern seam can only raise a low comb.',
        ]
      : [
          'Eastern bridge',
          'The west lets go as the second seam gathers its own arch of sand.',
        ]
  if (pass.phase < 0.72)
    return [
      'Ironfall',
      'The last chains fall. Siftcups open their leaves to catch iron at the edge of the bed.',
    ]
  return [
    'Quiet orbit',
    'The sand rests flat while the moon rounds the far side of its orbit.',
  ]
}
export function nextPassStage(hours) {
  const phase = (hours / orbitHours) % 1
  const stop = [0.1, 0.3, 0.5, 0.66, 0.83].find((v) => v > phase + 0.001) ?? 1.1
  return (Math.floor(hours / orbitHours) + stop) * orbitHours
}
export function disturbanceMessage(loft, face) {
  if (loft) return 'The chains part around your touch, then draw together.'
  if (face) return 'A few mineral flakes loosen on the exposed face.'
  return 'Loose filings hop above the sand and settle.'
}
