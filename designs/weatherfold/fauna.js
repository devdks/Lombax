import * as T from 'three'
import { ground, waterLevel } from './biomes.js'
import { clamp } from './transect.js'
import { random } from './life.js'

const TAU = Math.PI * 2

function lump(parent, shape, material, position, size) {
  const mesh = new T.Mesh(shape, material)
  mesh.position.set(...position)
  mesh.scale.set(...size)
  parent.add(mesh)
  return mesh
}

function limb(parent, shape, material, a, b, radius) {
  const from = new T.Vector3(...a),
    to = new T.Vector3(...b)
  const center = from.clone().lerp(to, 0.5)
  const vector = to.sub(from)
  const mesh = lump(parent, shape, material, center.toArray(), [
    radius,
    vector.length(),
    radius,
  ])
  mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), vector.normalize())
  return mesh
}

function alarm(touch, x, z, radius) {
  return (
    touch.w *
    clamp(1 - Math.hypot(touch.x - x, touch.y - z) / radius) *
    (1 - clamp((touch.z - 1.05) / 2.5))
  )
}

export const frogBanks = [
  [3.25, -0.65],
  [-2.85, -0.4],
  [3.4, -2.7],
  [-2.95, 2.25],
]
const frogThresholds = [0.27, 0.37, 0.56, 0.72]

export function makeFrogs(parent) {
  const oval = new T.SphereGeometry(1, 7, 5)
  const ringShape = new T.RingGeometry(0.88, 1, 28).rotateX(-Math.PI / 2)
  const skin = new T.MeshLambertMaterial({
    color: '#90c65b',
    emissive: '#243b13',
    flatShading: true,
  })
  const thigh = new T.MeshLambertMaterial({
    color: '#53772d',
    emissive: '#162c0e',
    flatShading: true,
  })
  const throat = new T.MeshLambertMaterial({
    color: '#e4df8f',
    emissive: '#433916',
  })
  const eye = new T.MeshBasicMaterial({ color: '#f9ca72' })
  const pupil = new T.MeshBasicMaterial({ color: '#36271c' })
  const frogs = frogBanks.map(([x, z], i) => {
    const frog = new T.Group()
    parent.add(frog)
    lump(frog, oval, skin, [-0.12, 0.18, 0], [0.31, 0.2, 0.23])
    lump(frog, oval, skin, [0.16, 0.23, 0], [0.24, 0.16, 0.22])
    const sac = lump(frog, oval, throat, [0.29, 0.145, 0], [0.15, 0.095, 0.16])
    for (const sign of [-1, 1]) {
      const back = lump(
        frog,
        oval,
        thigh,
        [-0.21, 0.105, sign * 0.19],
        [0.2, 0.115, 0.116],
      )
      back.rotation.y = sign * 0.36
      lump(frog, oval, throat, [0.12, 0.055, sign * 0.18], [0.13, 0.043, 0.064])
      lump(frog, oval, eye, [0.21, 0.354, sign * 0.133], [0.076, 0.067, 0.067])
      lump(frog, oval, pupil, [0.252, 0.37, sign * 0.167], [0.04, 0.041, 0.032])
    }
    const ring = new T.Mesh(
      ringShape,
      new T.MeshBasicMaterial({
        color: '#cce883',
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
      }),
    )
    parent.add(ring)
    return { x, z, i, frog, sac, ring }
  })
  return (state, time, edge, touch) => {
    const spots = []
    for (const { x, z, i, frog, sac, ring } of frogs) {
      const startled = alarm(touch, x, z, 2.2)
      const cycle = (time * 0.52 + i * 0.37) % 1
      const step = clamp((cycle - 0.12) / 0.22)
      const hop = Math.sin(Math.PI * step) * 0.26
      const call = clamp(Math.sin(time * 4.1 + i * 2.6)) * (1 - startled)
      const nx =
        x + Math.sign(x) * (0.33 * Math.cos(time * 1.1 + i) + startled * 0.68)
      const nz = z + 0.23 * Math.sin(time * 1.24 + i)
      const y =
        Math.max(
          ground('jungle', nx, nz),
          waterLevel('jungle', state.progress),
        ) + 0.08
      frog.visible = state.frogs > frogThresholds[i] && nz + 0.36 < edge
      frog.position.set(nx, y + hop * (1 - startled), nz)
      frog.rotation.y = (x > 0 ? Math.PI : 0) + 0.22 * Math.sin(time + i)
      frog.scale.setScalar(1 - startled * 0.52)
      sac.scale.y = 0.095 + call * 0.065
      ring.visible = frog.visible && call > 0.56 && startled < 0.15
      ring.position.set(nx, y + 0.015, nz)
      ring.scale.setScalar(0.29 + call * 0.48)
      ring.material.opacity = call * 0.28
      if (frog.visible)
        spots.push({
          x: nx,
          z: nz,
          y: frog.position.y + 0.31,
          name: 'Bank frog',
        })
    }
    return spots
  }
}

export function makeNocturnalReef(parent) {
  const rng = random(626)
  const oval = new T.SphereGeometry(1, 7, 5)
  const joint = new T.CylinderGeometry(0.65, 1, 1, 5)
  const fin = new T.ConeGeometry(1, 1, 3).rotateZ(-Math.PI / 2)
  const copper = new T.MeshLambertMaterial({
    color: '#e5a070',
    emissive: '#552829',
    flatShading: true,
  })
  const red = new T.MeshLambertMaterial({
    color: '#b95759',
    emissive: '#442027',
    flatShading: true,
  })
  const onyx = new T.MeshBasicMaterial({ color: '#2e233c' })
  const ivory = new T.MeshLambertMaterial({
    color: '#f6ce86',
    emissive: '#412830',
  })
  const fish = Array.from({ length: 12 }, (_, i) => {
    const body = new T.Group()
    parent.add(body)
    lump(body, oval, copper, [0, 0, 0], [0.2, 0.112, 0.056])
    const tail = lump(body, fin, red, [-0.208, 0, 0], [0.075, 0.151, 0.066])
    for (const side of [-1, 1]) {
      lump(
        body,
        oval,
        onyx,
        [0.122, 0.036, 0.043 * side],
        [0.036, 0.032, 0.018],
      )
      lump(body, oval, ivory, [0.13, 0.05, 0.051 * side], [0.015, 0.013, 0.015])
    }
    return { body, tail, i, phase: rng() * TAU }
  })
  const lobster = new T.Group()
  lobster.scale.setScalar(1.18)
  parent.add(lobster)
  lump(lobster, oval, red, [0, 0.12, 0], [0.32, 0.15, 0.16])
  for (let i = 0; i < 5; i++)
    lump(
      lobster,
      oval,
      i % 2 ? red : copper,
      [-0.22 - i * 0.078, 0.105 - i * 0.014, 0],
      [0.1, 0.09, 0.145 - i * 0.01],
    )
  const legs = []
  for (const sign of [-1, 1]) {
    lump(lobster, oval, onyx, [0.25, 0.23, sign * 0.095], [0.036, 0.045, 0.033])
    for (let i = 0; i < 5; i++) {
      const leg = new T.Group()
      lobster.add(leg)
      leg.position.set(0.18 - i * 0.083, 0.095, 0)
      limb(
        leg,
        joint,
        red,
        [0, 0, sign * 0.1],
        [0.045, 0.04, sign * 0.25],
        0.038,
      )
      limb(
        leg,
        joint,
        copper,
        [0.045, 0.04, sign * 0.25],
        [-0.045, -0.09, sign * 0.4],
        0.027,
      )
      legs.push({ leg, i, sign })
    }
    limb(
      lobster,
      joint,
      ivory,
      [0.24, 0.19, sign * 0.08],
      [0.63, 0.39, sign * 0.22],
      0.025,
    )
    limb(
      lobster,
      joint,
      copper,
      [0.63, 0.39, sign * 0.22],
      [1.15, 0.5, sign * 0.35],
      0.018,
    )
  }
  return (state, time, edge, touch) => {
    const spots = []
    const night = state.reefNight
    for (const { i, body, tail, phase } of fish) {
      const swim = time * 0.42 + phase
      const x = -3.9 + Math.sin(swim) * (1.3 + night * 2.1) + (i % 3) * 0.48
      const z = -1.36 + Math.sin(swim * 0.7 + i) * 0.9
      const retreat = alarm(touch, x, z, 1.65)
      const y = Math.max(
        ground('reef', x, z) + 0.15,
        0.41 + night * (0.52 + 0.52 * Math.sin(phase + 1)) - 0.6 * retreat,
      )
      body.position.set(x, y, z)
      body.visible = night > 0.32 + (i % 4) * 0.12 && z + 0.2 < edge
      body.rotation.y =
        (Math.cos(swim) > 0 ? 0 : Math.PI) + 0.15 * Math.sin(swim)
      tail.rotation.y = Math.sin(time * 10 + phase) * 0.42
      if (body.visible && i % 3 === 0)
        spots.push({ x, y, z, name: 'Cardinalfish' })
    }
    const walk = time * 0.47 + 0.4
    const x = -1.9 + 1.65 * Math.sin(walk)
    const z = -0.67 + 0.53 * Math.cos(walk)
    const retreat = alarm(touch, x, z, 2.25)
    const nx = x - 0.72 * retreat * Math.sign(Math.cos(walk))
    const y = ground('reef', nx, z) + 0.076
    lobster.position.set(nx, y, z)
    lobster.rotation.y =
      Math.atan2(0.53 * Math.sin(walk), 1.65 * Math.cos(walk)) + 0.46 * retreat
    lobster.visible = night > 0.6 && z + 0.5 < edge
    for (const { leg, i, sign } of legs)
      leg.rotation.y =
        sign * Math.sin(time * 9 + i * 1.4) * 0.26 * (1 - retreat)
    if (lobster.visible)
      spots.push({ x: nx, y: y + 0.25, z, name: 'Spiny lobster' })
    return spots
  }
}
