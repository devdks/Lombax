import { clamp } from './transect.js'

// Each passage crosses the same three hanging loops, in alternating order.
// Distance since contact drives the tug, the delayed fold and its recovery.
export const flowers = [
  { x: -5.8, z: 0.07, size: 0.96, name: 'West crown' },
  { x: -0.35, z: 0.05, size: 1.17, name: 'Middle crown' },
  { x: 5.4, z: 0.09, size: 0.91, name: 'East crown' },
]
export const passageHours = 6
// Leave room for the tail to clear the end of the visible gallery before
// the animal turns. Every crown has also reopened by then.
const reach = 13.45
const smooth = (t) => clamp(t) ** 2 * (3 - 2 * clamp(t))
export const roof = (x) => 0.19 + 0.16 * Math.cos(x * 0.73)
export const floor = (x) => -2.02 + 0.1 * Math.sin(x * 0.72)
export const surface = (x, z) =>
  0.87 +
  0.21 * Math.cos(x * 0.92 + z * 0.45) +
  0.17 * Math.sin(z * 1.31 - x * 0.44) +
  0.98 * Math.exp(-((z + 3.8) ** 2) / 1.7) * (0.68 + 0.32 * Math.sin(x * 1.21))
export const halfSpan = (z) => 10.7 - 0.09 * z * z + 0.2 * Math.cos(z)

export function passageAt(hours) {
  const lap = Math.floor(hours / passageHours)
  const phase = hours / passageHours - lap
  const direction = lap % 2 ? -1 : 1
  const x = -direction * reach * Math.cos(phase * Math.PI)
  const strength = 0.88 + 0.12 * Math.cos(lap * 1.93)
  const crowns = flowers.map((flower) => {
    const distance = (x - flower.x) * direction
    const pull =
      smooth(distance / 1.12) * (1 - smooth((distance - 1.12) / 0.32))
    const fold =
      strength *
      smooth((distance - 0.14) / 0.98) *
      (1 - smooth((distance - 1.58) / (2.9 * strength)))
    return { pull, fold }
  })
  return { lap, phase, direction, x, crowns }
}

export function nextVesperStage(hours) {
  const { lap, phase, direction } = passageAt(hours)
  const stages = flowers
    .flatMap(({ x }) =>
      [0, 1.05, 2.45].map(
        (offset) => Math.acos(-(x * direction + offset) / reach) / Math.PI,
      ),
    )
    .sort((a, b) => a - b)
  const next = stages.find((stage) => stage > phase + 0.001)
  return next === undefined
    ? (lap + 1.03) * passageHours
    : (lap + next) * passageHours
}

export function visitFlower(pass) {
  return flowers.reduce(
    (best, flower, i) =>
      Math.abs(flower.x - pass.x) < Math.abs(flowers[best].x - pass.x)
        ? i
        : best,
    0,
  )
}

export function respond(target, pass) {
  if (target === 'walker') return 'The little mask dips under its collar.'
  if (target === 'soil') return 'A few pale flecks lift where you touched.'
  return pass.crowns[target].fold > 0.4
    ? 'The closed crown tips to one side.'
    : 'The pale blades draw together under your touch.'
}

export function describeClearing(pass, cut) {
  const i = visitFlower(pass),
    flower = flowers[i].name.toLowerCase()
  const folded = pass.crowns.findIndex((c) => c.fold > 0.38)
  const view =
    folded < 0
      ? 'Three ivory crowns spread their blades over the moss.'
      : 'The ' +
        flowers[folded].name.toLowerCase() +
        ' has drawn its blades upright. Its wine-coloured backs are visible.'
  if (!cut) return view
  if (pass.crowns[i].pull > 0.2)
    return (
      'Below the ' +
      flower +
      ', a horn pulls the hanging loop sideways. ' +
      view
    )
  return Math.abs(pass.x) < 9.7
    ? 'A masked animal walks below the three hanging loops. ' + view
    : 'Three loops hang from the crowns into a dark passage. ' + view
}
