import * as T from 'three'
import { ground } from './biomes.js'
import { canopy, random } from './life.js'
import { clamp } from './transect.js'

export function makeShower(parent) {
  const rng = random(772)
  const streaks = Array.from({ length: 132 }, (_, i) => {
    const tree = i >= 68 ? canopy[i % canopy.length] : null
    const x = tree ? tree[0] + (rng() - 0.5) * 1.9 : (rng() - 0.5) * 19.6
    const z = tree ? tree[1] + (rng() - 0.5) * 1.5 : (rng() - 0.5) * 9
    return { x, z, tree, phase: rng(), trigger: rng() }
  })
  const position = new T.BufferAttribute(
    new Float32Array(streaks.length * 6),
    3,
  )
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', position)
  const material = new T.LineBasicMaterial({
    color: '#d9f8e7',
    transparent: true,
    opacity: 0.74,
    depthWrite: false,
  })
  const mesh = new T.LineSegments(geometry, material)
  mesh.frustumCulled = false
  parent.add(mesh)

  return (state, time, cut, touch) => {
    const shaken = touch.w * (1 - clamp(touch.z / 1.8))
    mesh.visible = state.rain > 0.02 || state.drip > 0.02 || shaken > 0.01
    if (!mesh.visible) return
    streaks.forEach(({ x, z, tree, phase, trigger }, i) => {
      const nearby =
        shaken * Math.exp(-Math.hypot(x - touch.x, z - touch.y) * 0.44)
      const strength = tree
        ? state.drip + nearby * (0.21 + 0.88 * state.drip)
        : state.rain
      const land = ground('jungle', x, z) + 0.04
      const ceiling = tree
        ? ground('jungle', tree[0], tree[1]) + tree[2] - 0.13
        : 5.85
      const t =
        (phase +
          time * (tree ? 0.77 : 1.9) +
          (nearby > 0.03 ? touch.z * 0.55 : 0)) %
        1
      const y = ceiling - (ceiling - land) * t * t
      const span =
        trigger < strength && (!cut || z < 0.19) ? (tree ? 0.19 : 0.34) : 0
      position.setXYZ(i * 2, x, y, z)
      position.setXYZ(i * 2 + 1, x + 0.047, y + span, z)
      if (!span) position.setXYZ(i * 2 + 1, x, y, z)
    })
    position.needsUpdate = true
  }
}
