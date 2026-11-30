import * as T from 'three'
import { ground } from './biomes.js'
import { random } from './life.js'
import { clamp } from './transect.js'

export function reefShoal(state) {
  return {
    x: 3.55 - state.feeding * state.current * 3.2,
    z: -0.78 + 0.44 * state.feeding,
    y: 0.52 + 1.02 * state.feeding,
  }
}

export function makeReefLife(parent) {
  const rng = random(273)
  const bodyShape = new T.SphereGeometry(1, 7, 5)
  const tailShape = new T.ConeGeometry(1, 1, 3).rotateZ(-Math.PI / 2)
  const silver = new T.MeshLambertMaterial({
    color: '#a7ecca',
    emissive: '#164144',
    flatShading: true,
  })
  const tailColor = new T.MeshLambertMaterial({
    color: '#53c1b6',
    emissive: '#194642',
  })
  const shoal = Array.from({ length: 24 }, (_, i) => {
    const fish = new T.Group()
    const body = new T.Mesh(bodyShape, silver),
      tail = new T.Mesh(tailShape, tailColor)
    body.scale.set(0.17, 0.079, 0.039)
    tail.scale.set(0.07, 0.117, 0.065)
    tail.position.x = -0.182
    fish.add(body, tail)
    parent.add(fish)
    return {
      fish,
      i,
      tail,
      dx: rng() - 0.5,
      dy: rng(),
      dz: rng() - 0.5,
      phase: rng() * 6.28,
    }
  })
  const flecks = Array.from({ length: 162 }, () => [rng(), rng(), rng(), rng()])
  const position = new T.BufferAttribute(new Float32Array(flecks.length * 3), 3)
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', position)
  const color = new T.PointsMaterial({
    color: '#b4f5e3',
    size: 0.064,
    transparent: true,
    depthWrite: false,
    opacity: 0.56,
  })
  const particles = new T.Points(geo, color)
  particles.frustumCulled = false
  parent.add(particles)
  let travel = 0,
    last = 0

  return (state, time, cut, touch, scatter) => {
    const center = reefShoal(state)
    const retreat =
      scatter && touch.w ? Math.sin(Math.PI * clamp(touch.z / 3.6) ** 0.48) : 0
    const face = state.current >= 0 ? Math.PI : 0
    for (const { fish, i, tail, dx, dy, dz, phase } of shoal) {
      const active = state.feeding * (1 - retreat)
      const pulse = Math.sin(time * 2.5 + phase)
      const dart = Math.max(0, pulse) ** 9 * active * 0.42
      const x =
        T.MathUtils.lerp(center.x, 3.55, retreat) +
        dx * (1.0 + active * 2.8) +
        dart * Math.cos(face)
      const z = center.z + dz * (0.78 + active * 0.83) - retreat * 0.33
      const y = Math.max(
        ground('reef', x, z) + 0.08,
        0.42 + active * (0.4 + dy * 1.38) + pulse * 0.13 - retreat * 0.44,
      )
      fish.position.set(x, y, z)
      fish.visible = state.reefNight < 0.3 + i * 0.028 && (!cut || z < 0.2)
      fish.rotation.y = face + Math.sin(time * 1.1 + phase) * 0.37
      tail.rotation.y = Math.sin(time * 15 + phase) * 0.53
    }
    travel = (travel + (time - last) * state.current * 0.31) % 1
    last = time
    color.opacity = 0.24 + Math.abs(state.current) * 0.28
    flecks.forEach(([u, v, depth, phase], i) => {
      let x, z, y
      if (i < 108) {
        x = ((((u + travel) % 1) + 1) % 1) * 20 - 10
        z = -4.5 + v * 9
        y = 0.24 + depth * 2.65 + Math.sin(time + phase * 7) * 0.11
      } else {
        const radius = touch.z * (0.2 + v * 0.61)
        x =
          touch.x + Math.cos(u * 6.28) * radius + state.current * touch.z * 0.48
        z = touch.y + Math.sin(u * 6.28) * radius * 0.57
        y =
          ground('reef', x, z) +
          0.078 +
          Math.sin(Math.PI * clamp(touch.z / 3.65)) * depth * 0.73
        if (!touch.w || scatter) z = 200
      }
      if (Math.abs(x) > 10.75 || z > (cut ? 0.19 : 5) || z < -5) z = 200
      position.setXYZ(i, x, y, z)
    })
    position.needsUpdate = true
  }
}
