import { clamp, frontAt, plants } from './transect.js'
import { swellAt, describeSwell } from './bellows.js'
import { passAt, describePass } from './needlewake.js'
import { passageAt } from './vesper.js'

export const secondsPerHour = 3
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
const mix = (a, b, t) => a + (b - a) * t

// Each biome samples a different sequence of bounded weather conditions.
// The two frequencies keep the sequence from alternating in a short loop.
function weather(day, phase) {
  return (
    0.5 +
    0.32 * Math.sin(day * 1.71 + phase) +
    0.18 * Math.sin(day * 0.77 + phase * 1.68)
  )
}

// A repeatable field model. Seasonal thaw is a separate control from the
// surface frost cycle, so a cold night never resets summer to spring.
export function sampleDay(id, hours, preview, season, reefLight = null) {
  const hour = hours % 24
  const day = Math.floor(hours / 24)
  const dark = 1 - smooth(4.2, 7, hour) + smooth(17.7, 20.4, hour)
  if (id === 'vesper') {
    const passage = passageAt(hours)
    return { hour, dark: 0.32, progress: passage.phase, passage }
  }
  if (id === 'needlewake')
    return { hour, dark: 0.12, progress: season, pass: passAt(hours, season) }
  if (id === 'bellows')
    return { hour, dark, progress: season, swell: swellAt(hours, season) }
  const fogWeather = weather(day, 1.58)
  const density = preview === null ? mix(0.38, 1, fogWeather) : 1
  const fogTime = preview === null ? hour - mix(0.28, -0.28, fogWeather) : hour
  const fog = preview ?? clamp((fogTime - 4.5) / 4)
  const intake = plants.map(({ x }) => {
    const reach = 4.5 + (x + 10) / 5
    const age = preview === null ? fogTime - reach : (frontAt(fog) - x) / 4
    const blades =
      density * smooth(-0.35, 0.35, age) * (1 - smooth(0.65, 2.15, age))
    const damp =
      density *
      smooth(0.16, 1.1, age) *
      (1 - smooth(1.7, mix(5.4, 7.1, density), age))
    const uptake = density * smooth(1, 3.8, age) * (1 - smooth(6.2, 10, age))
    return { blades, damp, uptake }
  })
  const flood = ((hour - 3.6) * Math.PI) / 6
  // Ease the high-water reach across midnight without stepping the waterline.
  const tideDay = Math.floor((hours - 22) / 24)
  const tideWeather = mix(
    weather(tideDay, -0.55),
    weather(tideDay + 1, -0.55),
    smooth(22, 26, hours - tideDay * 24),
  )
  const tidePhase = (1 - Math.cos(flood)) / 2
  const highWater = mix(0.77, 0.978, tideWeather) + 0.021 * Math.sin(flood / 2)
  const tide = preview ?? mix(0.045, highWater, tidePhase)
  // Evening and the following dawn belong to the same night.
  const frostStrength = mix(0.43, 1, weather(day + Number(hour >= 12), 2.16))
  const frost =
    frostStrength *
    (1 -
      smooth(6.5, mix(9.5, 12.6, frostStrength), hour) +
      smooth(18, 23, hour))
  const storm = weather(day, 3.4)
  const showerAge =
    preview === null ? hour - mix(13.15, 12.05, storm) : preview * 5
  const rain =
    mix(0.56, 1, storm) *
    smooth(0, 0.44, showerAge) *
    (1 - smooth(1.65, 2.5, showerAge))
  const drip =
    mix(0.48, 1, storm) *
    smooth(0.46, 1.7, showerAge) *
    (1 - smooth(3.15, 6.1, showerAge))
  const runoff =
    mix(0.53, 1, storm) *
    smooth(0.85, 4.2, showerAge) *
    (1 - smooth(5.1, 9.85, showerAge))
  const frogs =
    mix(0.76, 1, storm) *
    smooth(2.55, 3.65, showerAge) *
    (1 - smooth(6.8, 9.3, showerAge))
  const current =
    preview ??
    Math.sin(((hours - 7.8) * Math.PI) / 6) *
      mix(0.61, 0.99, weather(hours / 24, 2.7))
  const reefDark = reefLight ?? dark
  const reefNight = smooth(0.48, 0.92, reefDark)
  const feeding = smooth(0.22, 0.6, Math.abs(current)) * (1 - reefNight)
  return {
    hour,
    dark,
    intake,
    frost,
    frostStrength,
    density,
    tidePhase,
    highWater,
    rain,
    current,
    feeding,
    drip,
    showerAge,
    frogs,
    reefNight,
    progress:
      { namib: fog, mangrove: tide, jungle: runoff, reef: Math.abs(current) }[
        id
      ] ?? season,
    fogOpacity:
      preview === null
        ? density *
          smooth(3.8, 4.75, fogTime) *
          (1 - smooth(7.7, mix(8.25, 8.85, density), fogTime))
        : 1 - smooth(0.91, 1, fog),
    ebb: preview === null && Math.sin(flood) < 0,
  }
}

export function observeDay(id, state, cut) {
  if (id === 'vesper')
    return cut
      ? ['Inside the hollow', 'Follow the three crowns down through the moss.']
      : ['The evening watch', 'From the old thorn to the far bank, all three are in sight.']
  if (id === 'needlewake') return describePass(state.pass, cut)
  if (id === 'bellows') return describeSwell(state.swell, cut)
  const { progress: p, hour, frost, frostStrength, intake, ebb } = state
  if (id === 'reef') {
    if (state.reefNight > 0.38)
      return [
        'Night shift',
        'Cardinalfish leave the coral to feed. Watch the spiny lobster cross the rubble below.',
      ]
    if (state.feeding > 0.45)
      return [
        'Feeding in the current',
        'Damselfish hold near the shelter and dart out to intercept drifting plankton.',
      ]
    return cut
      ? [
          'Beneath the reef',
          'Pale carbonate rubble forms the ledge beneath the living coral.',
        ]
      : [
          'Between currents',
          'The shoal hovers close to the branches as the flow slackens or turns.',
        ]
  }
  if (id === 'jungle') {
    if (state.rain > 0.14)
      return [
        'Afternoon shower',
        'The canopy catches rain while smaller drops pass through gaps in the leaves.',
      ]
    if (state.frogs > 0.3)
      return cut
        ? [
            'Calls above the ravine',
            'Frogs gather along the wet banks while water drains through the cut channel.',
          ]
        : [
            'After the rain',
            'Frogs hop out onto the wet banks. Tap near one and it ducks back into cover.',
          ]
    if (state.drip > 0.15)
      return [
        'Throughfall',
        'Large drops keep falling from the leaves. The ravine rises after the shower.',
      ]
    if (p > 0.16)
      return cut
        ? [
            'Ravine draining',
            'Water recedes and exposes the wet litter and soil along the cut bank.',
          ]
        : [
            'Runoff below',
            'Follow the bright current through the ravine as the forest drains.',
          ]
    return state.dark > 0.5
      ? [
          'Forest after dark',
          'Moist leaf litter glints beside the quiet ravine.',
        ]
      : ['Between showers', 'Watch for the next cloudburst above the canopy.']
  }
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
        state.density > 0.75
          ? 'Thick fog beads on the blades and soaks the sand beneath the grass.'
          : 'A thinner fog leaves scattered beads and smaller damp patches.',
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
    if (state.tidePhase > 0.85)
      return [
        'High tide',
        state.highWater > 0.88
          ? 'Water reaches farther up the bank and the school fans out beneath the roots.'
          : 'The lower high tide leaves more mud exposed, and the school stays close to the creek.',
      ]
    return ebb
      ? ['Ebb tide', 'The fish retreat toward the creek as the shallows drain.']
      : ['Flood tide', 'Young fish follow the rising water toward the roots.']
  }
  if (frost > frostStrength * 0.67)
    return cut
      ? [
          'Frost above, peat below',
          'Frost gathers at the surface. The deeper seasonal layers keep their shape.',
        ]
      : [
          'Night frost',
          frostStrength > 0.72
            ? 'A broad white crust spreads around the hollow and lingers after sunrise.'
            : 'A light dusting settles at the rim of the hollow and melts sooner in the morning.',
        ]
  if (frost > 0.16)
    return [
      hour < 12 ? 'Frost lifting' : 'Frost forming',
      'The pale surface changes first around the edge of the hollow.',
    ]
  if (p < 0.17)
    return [
      'Spring snow',
      'Snow still covers the hollow through the warmest part of the day.',
    ]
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
