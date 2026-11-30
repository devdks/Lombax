import * as T from 'three'
import { ground } from './biomes.js'
import { plants } from './transect.js'

export function random(seed) {
  return () => {
    seed = (1664525 * seed + 1013904223) >>> 0
    return seed / 4294967296
  }
}

export const canopy = [
  [-7.5, -2.8, 3.6],
  [-4.1, -1.1, 4.65],
  [-1.8, -3.9, 3.6],
  [2.8, -2.8, 4.35],
  [6, -3.5, 4.5],
  [8.5, -0.7, 3.45],
  [-8.4, 2.1, 2.75],
  [-5.8, 3.4, 2.85],
  [4.8, 2.5, 2.75],
  [8.3, 3.35, 3.05],
  [7.8, -4.2, 2.8],
]

// Build the small repeated forms in batches. All grass blades, seed heads,
// stones and branches keep their own colour and orientation in one landscape.
function batches(parent, clip, weather) {
  const shapes = {
    stone: new T.IcosahedronGeometry(1, 0),
    crown: new T.IcosahedronGeometry(1, 1),
    stem: new T.CylinderGeometry(0.67, 1, 1, 5),
    blade: new T.ConeGeometry(1, 1, 3),
    head: new T.SphereGeometry(1, 5, 4),
  }
  const parts = Object.fromEntries(Object.keys(shapes).map((k) => [k, []]))
  const dummy = new T.Object3D(),
    up = new T.Vector3(0, 1, 0),
    direction = new T.Vector3()
  let anchor = null
  function item(kind, x, y, z, sx, sy, sz, color, yaw = 0) {
    dummy.position.set(x, y, z)
    dummy.rotation.set(0, yaw, 0)
    dummy.scale.set(sx, sy, sz)
    dummy.updateMatrix()
    parts[kind].push([dummy.matrix.clone(), color, anchor])
  }
  function join(kind, a, b, radius, color, width = radius) {
    direction.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const length = direction.length()
    dummy.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2)
    dummy.quaternion.setFromUnitVectors(up, direction.normalize())
    dummy.scale.set(radius, length, width)
    dummy.updateMatrix()
    parts[kind].push([dummy.matrix.clone(), color, anchor])
  }
  function finish() {
    for (const [kind, geometry] of Object.entries(shapes)) {
      const records = parts[kind]
      if (!records.length) {
        geometry.dispose()
        continue
      }
      const material = new T.MeshLambertMaterial({
        flatShading: true,
        side: T.DoubleSide,
        clippingPlanes: [clip],
      })
      const pivots = records.flatMap(([, , root]) =>
        root ? [...root, 1] : [0, 0, 0, 0],
      )
      geometry.setAttribute(
        'windRoot',
        new T.InstancedBufferAttribute(new Float32Array(pivots), 4),
      )
      material.onBeforeCompile = (shader) => {
        shader.uniforms.weatherTime = weather.time
        shader.uniforms.weatherTouch = weather.disturbance
        shader.vertexShader =
          `
          attribute vec4 windRoot;
          uniform float weatherTime;
          uniform vec4 weatherTouch;
        ` +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            `
          #include <begin_vertex>
          vec3 point=(instanceMatrix*vec4(position,1.)).xyz;
          float lift=clamp(point.y-windRoot.y,0.,2.4);
          float gust=sin(weatherTime*2.1+windRoot.x*.81+windRoot.z*.66);
          float dist=distance(windRoot.xz,weatherTouch.xy);
          float touch=sin(weatherTouch.z*13.-dist*.72)*exp(-dist*.7)
            * (1.-smoothstep(.1,2.3,weatherTouch.z))*weatherTouch.w;
          vec3 bend=vec3(gust*.026+touch*.32,0.,gust*.013-touch*.12);
          transformed+=inverse(mat3(instanceMatrix))*bend*lift*lift*windRoot.w;
        `,
          )
      }
      const mesh = new T.InstancedMesh(geometry, material, records.length)
      records.forEach(([matrix, color], i) => {
        mesh.setMatrixAt(i, matrix)
        mesh.setColorAt(i, new T.Color(color))
      })
      parent.add(mesh)
    }
  }
  return {
    item,
    join,
    finish,
    root(value) {
      anchor = value
    },
  }
}

export function plantSite(parent, id, clip, weather) {
  const rng = random(173),
    b = batches(parent, clip, weather),
    yAt = (x, z) => ground(id, x, z)
  const sheet = document.createElement('canvas')
  sheet.width = sheet.height = 1024
  const ctx = sheet.getContext('2d')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, 1024, 1024)
  ctx.translate(512, 512)
  ctx.scale(16, 16)
  function shadow(x, z, s) {
    ctx.save()
    ctx.translate(x + s * 0.43, z + s * 0.22)
    ctx.rotate(0.35)
    ctx.scale(s * 1.17, s * 0.56)
    const fade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
    fade.addColorStop(0, '#564137')
    fade.addColorStop(0.55, '#806d5a')
    fade.addColorStop(1, '#ffffff00')
    ctx.fillStyle = fade
    ctx.fillRect(-1, -1, 2, 2)
    ctx.restore()
  }
  const pick = (arr) => arr[Math.floor(rng() * arr.length)]
  function grass(x, z, size, showHeads) {
    shadow(x, z, size * 0.94)
    const y = yAt(x, z) - 0.06
    b.root([x, y, z])
    const count = Math.round(14 + size * 18)
    const sedge = id === 'tundra'
    const palette = sedge
      ? ['#737855', '#989457', '#97734c', '#6c704e']
      : ['#a8a259', '#828042', '#c4b66a', '#76794d', '#c1ad59']
    for (let i = 0; i < count; i++) {
      const a = rng() * Math.PI * 2,
        lean = (0.18 + rng() * 0.62) * size,
        h = (0.5 + rng() * 0.9) * size
      const dx = Math.cos(a),
        dz = Math.sin(a)
      const base = [x + dx * lean * 0.2, y, z + dz * lean * 0.2]
      const elbow = [
        base[0] + dx * lean * 0.42,
        y + h * 0.72,
        base[2] + dz * lean * 0.42,
      ]
      const tip = [
        elbow[0] + dx * lean * 0.74 + 0.08 * size,
        y + h * (0.76 + rng() * 0.23),
        elbow[2] + dz * lean * 0.74,
      ]
      const color = pick(palette),
        radius = size * (0.019 + rng() * 0.026)
      b.join('stem', base, elbow, radius, color)
      b.join('blade', elbow, tip, radius * 1.3, color)
      if (showHeads && i % 4 === 0) {
        const apex = [
          tip[0] + dx * 0.1 * size,
          y + h * 1.34,
          tip[2] + dz * 0.06 * size,
        ]
        b.join('stem', elbow, apex, 0.009 * size, color)
        if (sedge)
          b.item(
            'head',
            ...apex,
            0.085 * size,
            0.105 * size,
            0.075 * size,
            '#eee8cc',
            a,
          )
        else
          b.join(
            'head',
            apex,
            [
              apex[0] + dx * 0.11 * size,
              apex[1] + 0.23 * size,
              apex[2] + dz * 0.11 * size,
            ],
            0.038 * size,
            '#dfc482',
          )
      }
    }
  }
  function tree(x, z, s) {
    b.root([x, yAt(x, z) + 1.7 * s, z])
    shadow(x, z, s * 1.75)
    const y = yAt(x, z),
      origin = [x, y + 1.16 * s, z]
    for (let i = 0; i < 8; i++) {
      const a = i * 0.79 + rng() * 0.4,
        dx = Math.cos(a) * s,
        dz = Math.sin(a) * s
      const bend = [x + dx * 0.64, y + 0.96 * s, z + dz * 0.64]
      const end = [
        x + dx * 1.03,
        yAt(x + dx * 1.03, z + dz * 1.03) - 0.16,
        z + dz * 1.03,
      ]
      b.join('stem', bend, origin, 0.083 * s, '#796044')
      b.join('stem', end, bend, 0.066 * s, '#675741')
      if (i % 2 === 0) {
        const toe = [
          end[0] + dz * 0.33,
          yAt(end[0] + dz * 0.33, end[2] - dx * 0.3) - 0.04,
          end[2] - dx * 0.3,
        ]
        b.join('stem', toe, bend, 0.04 * s, '#70674c')
      }
    }
    b.join('stem', origin, [x + 0.12 * s, y + 2.17 * s, z], 0.17 * s, '#68563a')
    for (let i = 0; i < 6; i++) {
      const a = i * 1.22 + rng() * 0.55,
        r = (0.3 + rng() * 0.53) * s
      const pos = [
        x + Math.cos(a) * r,
        y + (2.15 + rng() * 0.59) * s,
        z + Math.sin(a) * r,
      ]
      b.join('stem', [x + 0.07 * s, y + 1.65 * s, z], pos, 0.09 * s, '#775f45')
      b.item(
        'crown',
        ...pos,
        (0.61 + rng() * 0.31) * s,
        (0.39 + rng() * 0.22) * s,
        0.7 * s,
        pick(['#45704f', '#73915b', '#567e54', '#94a46b']),
        a,
      )
      for (let j = 0; j < 4; j++) {
        const phi = a + j * 1.57
        b.item(
          'stone',
          pos[0] + Math.cos(phi) * s * 0.56,
          pos[1] + s * (0.05 + rng() * 0.24),
          pos[2] + Math.sin(phi) * s * 0.51,
          s * 0.35,
          s * 0.17,
          s * 0.3,
          pick(['#88a166', '#6d9157', '#79985d']),
          phi,
        )
      }
    }
  }
  function rainforestTree(x, z, height) {
    const y = yAt(x, z)
    const top = [x + 0.15, y + height, z - 0.13]
    const fork = [x - 0.2, y + height * 0.66, z + 0.1]
    shadow(x, z, height * 0.78)
    b.root([x, y + height * 0.54, z])
    b.join('stem', [x, y - 0.15, z], fork, height * 0.055, '#715337')
    b.join('stem', fork, top, height * 0.036, '#796440')
    const greens = ['#437d36', '#649745', '#779b40', '#30592e', '#215b41']
    for (let branch = 0; branch < 8; branch++) {
      const a = branch * 2.4,
        dx = Math.cos(a),
        dz = Math.sin(a)
      const span = height * (0.12 + rng() * 0.2)
      const crown = [x + dx * span, top[1] - rng() * 0.7, z + dz * span]
      b.join('stem', fork, crown, 0.065, '#527044')
      b.item(
        'crown',
        ...crown,
        span * 0.7,
        0.35 + span * 0.19,
        span * 0.6,
        pick(greens),
        a,
      )
      for (let i = 0; i < 5; i++) {
        const phi = a + i * 1.3
        b.item(
          'stone',
          crown[0] + Math.cos(phi) * 0.47,
          crown[1] + 0.24,
          crown[2] + Math.sin(phi) * 0.44,
          0.48,
          0.11,
          0.24,
          pick(greens),
          phi,
        )
      }
      if (branch % 2 === 0) {
        const base = [x + dx * 0.18, y + height * 0.23, z + dz * 0.18]
        const foot = [
          x + dx * 0.75,
          yAt(x + dx * 0.75, z + dz * 0.75),
          z + dz * 0.75,
        ]
        b.join('blade', base, foot, 0.12, '#7d6648', 0.22)
      }
    }
  }
  function fern(x, z, size) {
    const y = yAt(x, z)
    b.root([x, y, z])
    for (let stem = 0; stem < 7; stem++) {
      const a = stem * 0.9 + rng() * 0.3,
        dx = Math.cos(a),
        dz = Math.sin(a)
      const arc = (t) => [
        x + dx * t * size,
        y + Math.sin(t * 2.2) * size * 0.69,
        z + dz * t * size,
      ]
      b.join('stem', arc(0), arc(0.6), 0.025, '#7c9b42')
      b.join('stem', arc(0.6), arc(1), 0.016, '#8d9f43')
      for (let i = 2; i <= 6; i++) {
        const p = arc(i / 7)
        for (const sign of [-1, 1])
          b.item(
            'stone',
            p[0] + dz * sign * 0.1 * size,
            p[1],
            p[2] - dx * sign * 0.1 * size,
            0.2 * size,
            0.03 * size,
            0.09 * size,
            '#6d9e45',
            a + sign * 0.7,
          )
      }
    }
  }
  function coral(x, z, size, style) {
    const y = yAt(x, z)
    shadow(x, z, size)
    b.root(style === 'fan' ? [x, y, z] : null)
    if (style === 'fan') {
      const yaw = rng() * 2.1 - 0.8
      const plane = (dx, dy) => [
        x + Math.cos(yaw) * dx * size,
        y + dy * size,
        z + Math.sin(yaw) * dx * size,
      ]
      const red = pick(['#c36571', '#c98280', '#d18487', '#ad637f'])
      for (let i = -6; i <= 6; i++) {
        const spread = i * 0.14,
          rise = 0.78 + (1 - Math.abs(spread)) * 0.52
        b.join(
          'stem',
          plane(0, 0),
          plane(spread * 0.54, rise * 0.48),
          0.048 * size,
          red,
        )
        b.join(
          'stem',
          plane(spread * 0.54, rise * 0.48),
          plane(spread, rise),
          0.037 * size,
          red,
        )
        for (let j = 1; j < 5; j++) {
          const t = j / 5
          b.join(
            'stem',
            plane(spread * t, rise * t),
            plane(spread * t + 0.16, rise * t + 0.16),
            0.021 * size,
            red,
          )
        }
      }
    } else if (style === 'table') {
      const blue = pick(['#60a69c', '#7aaeb4', '#61988d'])
      for (let i = 0; i < 8; i++) {
        const angle = i * 2.4,
          dx = Math.cos(angle) * size,
          dz = Math.sin(angle) * size
        b.join(
          'stem',
          [x, y, z],
          [x + dx * 0.58, y + size * 0.72, z + dz * 0.58],
          0.1 * size,
          blue,
        )
        b.item(
          'crown',
          x + dx * 0.61,
          y + size * 0.78,
          z + dz * 0.61,
          0.54 * size,
          0.1 * size,
          0.39 * size,
          blue,
          angle,
        )
      }
    } else {
      const peach = pick([
        '#d98e74',
        '#daaa7b',
        '#d18581',
        '#a96281',
        '#f2b481',
      ])
      for (let i = 0; i < 10; i++) {
        const angle = i * 2.4,
          spread = (0.2 + rng() * 0.48) * size,
          h = (0.52 + rng() * 0.75) * size
        const dx = Math.cos(angle) * spread,
          dz = Math.sin(angle) * spread
        const joint = [x + dx * 0.76, y + h * 0.48, z + dz * 0.76]
        const end = [x + dx, y + h, z + dz]
        b.join(
          'stem',
          [x + dx * 0.13, y, z + dz * 0.13],
          joint,
          0.13 * size,
          peach,
        )
        b.join('stem', joint, end, 0.087 * size, peach)
        b.join(
          'stem',
          joint,
          [end[0] + dz * 0.47, end[1] - 0.13 * size, end[2] - dx * 0.47],
          0.061 * size,
          peach,
        )
        b.item('head', ...end, 0.09 * size, 0.11 * size, 0.09 * size, '#f0bd99')
      }
    }
  }
  if (id === 'reef') {
    for (const placement of [
      [3.6, -0.8, 1.46, 'branch'],
      [-3.5, -1.4, 1.18, 'table'],
      [6.3, -2.7, 1.27, 'fan'],
      [-6.9, 1, 1.25, 'fan'],
      [8.2, 2.7, 1.21, 'branch'],
      [-6.6, 3.25, 0.9, 'table'],
    ])
      coral(...placement)
    for (let i = 0; i < 63; i++) {
      const x = (rng() - 0.5) * 20,
        z = (rng() - 0.5) * 9
      if (Math.abs(x) > 2.4 && yAt(x, z) > -0.64)
        coral(x, z, 0.22 + rng() * 0.6, pick(['branch', 'table', 'fan']))
    }
  }
  if (id === 'jungle') {
    canopy.forEach((tree) => rainforestTree(...tree))
    for (let i = 0; i < 47; i++) {
      const x = (rng() - 0.5) * 19,
        z = (rng() - 0.5) * 9
      if (yAt(x, z) > 0.33) fern(x, z, 0.29 + rng() * 0.52)
    }
  }
  if (id === 'namib') plants.forEach((p) => grass(p.x, 0, p.size * 1.45, true))
  if (id === 'mangrove')
    [
      [-1.6, -0.8, 1.28],
      [1.1, -2.9, 0.93],
      [2.8, -2.25, 1.1],
      [5, -1.45, 0.95],
      [8.9, -0.6, 1.22],
      [-9.7, -4, 0.91],
    ].forEach((p) => tree(...p))
  if (id === 'tundra')
    [
      [-3.5, 0, 0.69],
      [3.2, -0.3, 0.78],
      [5.3, 1, 0.63],
    ].forEach((p) => grass(...p, true))
  for (
    let i = 0;
    id !== 'jungle' && id !== 'reef' && i < (id === 'mangrove' ? 54 : 95);
    i++
  ) {
    const x = (rng() - 0.5) * 20,
      z = (rng() - 0.5) * 9
    if (Math.abs(z) < 1.7 && Math.abs(x) < 8.5) continue
    if (id === 'mangrove') {
      if (yAt(x, z) > 0.33 && (z < -2 || x > 5 || x < -7))
        tree(x, z, 0.3 + rng() * 0.42)
    } else if (id === 'tundra') {
      if (yAt(x, z) > -0.22) grass(x, z, 0.2 + rng() * 0.4, true)
    } else if (rng() > 0.27) grass(x, z, 0.13 + rng() * 0.4, rng() > 0.62)
  }
  for (let i = 0; i < 84; i++) {
    b.root(null)
    const x = (rng() - 0.5) * 21,
      z = (rng() - 0.5) * 10,
      s = (0.05 + rng() ** 3 * 0.48) * (id === 'namib' ? 0.55 : 1)
    const colors =
      id === 'tundra'
        ? ['#7d7574', '#8b8584', '#525860', '#a4a297']
        : id === 'namib'
          ? ['#9e694d', '#a47a57', '#765644']
          : ['#6b6854', '#818466']
    b.item(
      'stone',
      x,
      yAt(x, z) + s * 0.09,
      z,
      s * 1.35,
      s * 0.58,
      s,
      pick(colors),
      rng() * 6,
    )
  }
  b.finish()
  const shade = new T.CanvasTexture(sheet)
  shade.flipY = false
  return shade
}

export function roots(parent) {
  const rng = random(918)
  const flow = plants.map((plant) => {
    const points = []
    const paths = []
    for (let i = 0; i < 22; i++) {
      const side = i % 2 ? 1 : -1,
        reach = (0.22 + rng() * 1.32) * plant.size
      let prev = [plant.x, ground('namib', plant.x, 0.2) - 0.025, 0.22]
      const path = [prev]
      for (let j = 1; j <= 6; j++) {
        const t = j / 6,
          x = plant.x + side * reach * t
        const y =
          ground('namib', x, 0.2) -
          (0.13 + reach * 0.21) * Math.sin(t * 1.65) -
          0.13 * t +
          rng() * 0.045
        const here = [x, y, 0.22]
        path.push(here)
        points.push(...prev, ...here)
        if (j % 2 === 0)
          points.push(
            ...here,
            x + side * (0.09 + rng() * 0.16),
            y - 0.13 - rng() * 0.16,
            0.22,
          )
        prev = here
      }
      if (i % 3 === 0) paths.push(path)
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    const fan = new T.LineSegments(
      geo,
      new T.LineBasicMaterial({ color: '#f1c18b' }),
    )
    parent.add(fan)
    const position = new T.BufferAttribute(
      new Float32Array(paths.length * 3),
      3,
    )
    const drops = new T.BufferGeometry()
    drops.setAttribute('position', position)
    const light = new T.PointsMaterial({
      color: '#b8ffee',
      size: 0.13,
      transparent: true,
      depthWrite: false,
    })
    const traces = new T.Points(drops, light)
    traces.frustumCulled = false
    parent.add(traces)
    return (intake, time) => {
      traces.visible = intake.uptake > 0.12
      light.opacity = intake.uptake
      if (!traces.visible) return
      paths.forEach((path, i) => {
        const step = (1 - ((time * 0.57 + i * 0.37) % 1)) * 5.99
        const index = Math.floor(step),
          t = step - index
        const a = path[index],
          b = path[index + 1]
        position.setXYZ(
          i,
          a[0] + (b[0] - a[0]) * t,
          a[1] + (b[1] - a[1]) * t,
          0.23,
        )
      })
      position.needsUpdate = true
    }
  })
  return (intake, time) => flow.forEach((draw, i) => draw(intake[i], time))
}
