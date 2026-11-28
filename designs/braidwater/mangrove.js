import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { estuary } from './estuary.js'
import { gsap } from 'gsap'
import { dice, seedOf } from './currents.js'

const V = (x, y, z) => new T.Vector3(x, y, z),
  TAU = Math.PI * 2
function stem(points, base, tip, parts) {
  const curve = new T.CatmullRomCurve3(points),
    steps = 14,
    sides = 10,
    f = curve.computeFrenetFrames(steps, false),
    pos = [],
    indices = [],
    tint = []
  for (let i = 0; i <= steps; i++) {
    const t = i / steps,
      p = curve.getPointAt(t),
      r = base * (1 - t) + tip * t
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * TAU,
        flute = r * (1 + 0.07 * Math.cos(3 * a + 4 * t))
      const v = p
        .clone()
        .addScaledVector(f.normals[i], Math.cos(a) * flute)
        .addScaledVector(f.binormals[i], Math.sin(a) * flute)
      pos.push(v.x, v.y, v.z)
      const light = 0.64 + 0.32 * (0.5 + 0.5 * Math.sin(a * 5 + 3 * t)) + 0.04 * Math.sin(a + 4 * t)
      tint.push(light, light * 0.96, light * 0.91)
      if (i < steps) {
        const k = i * sides + j,
          l = i * sides + ((j + 1) % sides)
        indices.push(k, l, l + sides, k, l + sides, k + sides)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  parts.push(g)
}
function batched(parts, material) {
  const geometry = mergeGeometries(parts)
  for (const p of parts) p.dispose()
  material.vertexColors = true
  return new T.Mesh(geometry, material)
}
function plant(id, young = false) {
  const rng = dice(seedOf(id)),
    bark = [],
    stilt = [],
    pos = [],
    color = [],
    group = new T.Group()
  const lean = (rng() - 0.5) * 0.8
  function leaf(p, a, len) {
    const dir = V(Math.cos(a), 0.18 + rng() * 0.72, Math.sin(a)),
      across = V(-dir.z, 0.07, dir.x).multiplyScalar(len * 0.22)
    const tip = p.clone().addScaledVector(dir, len)
    tip.y -= len * 0.33
    const mid = p.clone().lerp(tip, 0.5)
    mid.y += len * 0.16
    const cl = new T.Color(
      ['#284d40', '#486949', '#80904c', '#526f4c', '#789457', '#718340'][Math.floor(rng() * 6)],
    )
    let last = [p, p, p]
    for (let i = 1; i <= 6; i++) {
      const t = i / 6,
        arch = Math.sin(Math.PI * t),
        line = p.clone().lerp(tip, t)
      line.y += arch * len * 0.14
      const spread = Math.pow(arch, 0.8) * (1 + 0.18 * t),
        next = [
          line.clone().addScaledVector(across, -spread),
          line.clone().add(V(0, arch * len * 0.04, 0)),
          line.clone().addScaledVector(across, spread),
        ]
      for (let j = 0; j < 2; j++)
        for (const tri of [
          [last[j], next[j], next[j + 1]],
          [last[j], next[j + 1], last[j + 1]],
        ]) {
          const k = j ? 0.84 : 1
          for (const v of tri) {
            pos.push(v.x, v.y, v.z)
            color.push(cl.r * k, cl.g * k, cl.b * k)
          }
        }
      last = next
    }
  }
  function crown(p, a, length, depth) {
    const q = p
      .clone()
      .add(V(Math.cos(a) * length, length * (0.52 + rng() * 0.6), Math.sin(a) * length))
    const mid = p
      .clone()
      .lerp(q, 0.47)
      .add(V(-Math.sin(a) * 0.19, 0.09, Math.cos(a) * 0.17))
    stem([p, mid, q], (depth + 1) * 0.031 + 0.008, 0.011 + depth * 0.016, bark)
    if (depth) {
      crown(q, a - 0.55 - rng() * 0.63, length * 0.69, depth - 1)
      crown(q, a + 0.4 + rng() * 0.83, length * 0.71, depth - 1)
      if (depth === 2) crown(mid, a + 2.1, length * 0.64, depth - 1)
    } else {
      for (let j = 0; j < (young ? 6 : 14); j++) {
        const origin = mid.clone().lerp(q, j / (young ? 5 : 13))
        leaf(
          origin,
          a + (j % 2 ? -1 : 1) * (0.45 + rng() * 1.3),
          young ? 0.72 + rng() * 0.25 : 0.3 + rng() * 0.44,
        )
      }
    }
  }
  const hub = V(lean, young ? 1.55 : 1.85, 0.06)
  stem(
    [V(0.1, -0.38, 0.02), V(-0.2, 0.65, 0.06), hub, V(lean + 0.18, 2.25, -0.08)],
    young ? 0.075 : 0.22,
    young ? 0.035 : 0.09,
    bark,
  )
  const n = young ? 5 : 15
  for (let i = 0; i < n; i++) {
    const a = (TAU * (i + rng() * 0.38)) / n,
      r = (young ? 0.65 : 1.28) + rng() * 0.83
    const top = V(lean * (0.4 + rng() * 0.65), 0.88 + rng() * 1.15, -0.08)
    const knee = V(Math.cos(a) * r * 0.66, top.y * 0.73, Math.sin(a) * r * 0.66),
      foot = V(Math.cos(a) * r, -0.27, Math.sin(a) * r)
    stem(
      [top, knee, V(foot.x * 0.97, 0.25, foot.z * 0.97), foot],
      young ? 0.043 : 0.087,
      0.021,
      stilt,
    )
    if (!young && i % 2 === 0)
      stem(
        [
          knee,
          knee
            .clone()
            .lerp(foot, 0.58)
            .add(V(0.11, 0.05, 0.21)),
          foot.clone().add(V(0.2, -0.03, 0.24)),
        ],
        0.052,
        0.013,
        stilt,
      )
  }
  for (let i = 0; i < (young ? 3 : 10); i++)
    crown(
      hub.clone().add(V(0, rng() * 0.36, 0)),
      i * 2.399 + rng() * 0.42,
      young ? 0.61 : 1 + rng() * 0.63,
      young ? 0 : 2,
    )
  group.add(
    batched(bark, new T.MeshStandardMaterial({ color: 0x635745, roughness: 0.89 })),
    batched(stilt, new T.MeshStandardMaterial({ color: 0x78513e, roughness: 0.84 })),
  )
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(color, 3))
  g.computeVertexNormals()
  const leaves = new T.Mesh(
    g,
    new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.69 }),
  )
  group.add(leaves)
  group.userData.leaves = leaves
  return group
}
function seed() {
  const profile = [
    [0, -0.58],
    [0.037, -0.52],
    [0.055, -0.21],
    [0.047, 0.07],
    [0.074, 0.16],
    [0.105, 0.19],
    [0.085, 0.31],
    [0.015, 0.35],
  ]
  const g = new T.LatheGeometry(
    profile.map(([r, h]) => new T.Vector2(r, h)),
    18,
  )
  return new T.Mesh(g, new T.MeshStandardMaterial({ color: 0xb66737, roughness: 0.48 }))
}
function ring(x, z, r, alpha) {
  const mesh = new T.Mesh(
    new T.RingGeometry(r, r + 0.012, 80),
    new T.MeshBasicMaterial({
      color: 0xedffeb,
      transparent: true,
      opacity: alpha,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  )
  mesh.rotation.x = -Math.PI / 2
  mesh.position.set(x, 0.012, z)
  return mesh
}
function clear(group) {
  group.traverse((o) => {
    o.geometry?.dispose()
    o.material?.dispose()
  })
  group.clear()
}

export function makeMangrove(canvas, project, reduced) {
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'low-power',
  })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75))
  renderer.outputColorSpace = T.SRGBColorSpace
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.13
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(32, 1, 0.1, 140)
  scene.fog = new T.FogExp2(0xd2decb, 0.012)
  const tide = estuary(scene)
  scene.add(new T.HemisphereLight(0xffeed0, 0xb3d2c3, 2.35))
  const sun = new T.DirectionalLight(0xffdc9b, 2.7)
  sun.position.set(-6, 9, -3)
  scene.add(sun)
  const fill = new T.DirectionalLight(0xfff3df, 0.93)
  fill.position.set(1, 4, 6)
  scene.add(fill)
  const bed = new T.Group(),
    trees = new T.Group()
  scene.add(bed, trees)
  const rng = dice(789)
  const verts = [],
    shades = []
  for (let i = 0; i < 2700; i++) {
    const x = (rng() - 0.5) * 65,
      z = (rng() - 0.5) * 38,
      r = 0.04 + rng() * 0.45
    verts.push(x, 0.006, z, x + r, 0.006, z + 0.004, x + r * 1.56, 0.006, z + 0.014)
    const col = new T.Color(rng() > 0.4 ? '#e9edce' : '#accabc')
    for (let j = 0; j < 3; j++) shades.push(col.r, col.g, col.b)
  }
  const water = new T.BufferGeometry()
  water.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
  water.setAttribute('color', new T.Float32BufferAttribute(shades, 3))
  bed.add(
    new T.Mesh(
      water,
      new T.MeshBasicMaterial({
        vertexColors: true,
        side: T.DoubleSide,
        transparent: true,
        opacity: 0.66,
        depthWrite: false,
      }),
    ),
  )
  let angle = 0.12,
    tilt = 0,
    active = true,
    anim,
    turn,
    pins = [],
    kids = [],
    trunks = [],
    request = 0
  function render() {
    if (!active || !canvas.clientWidth) return
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      dpr = renderer.getPixelRatio()
    if (Math.abs(w * dpr - canvas.width) > 1 || Math.abs(h * dpr - canvas.height) > 1)
      renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    const dist = Math.max(15.8, 23.5 / camera.aspect)
    camera.position.set(Math.sin(angle) * dist, 4.1 + tilt, Math.cos(angle) * dist)
    camera.lookAt(0, 2.47, 0)
    tide.material.uniforms.time.value = reduced.matches
      ? 0
      : (anim?.time() || 0) * 0.48 + angle * 0.52
    renderer.render(scene, camera)
    project(
      pins.map((p) => {
        const v = p.pos.clone().project(camera)
        return { ...p, x: 50 * (1 + v.x), y: 50 * (1 - v.y) }
      }),
    )
  }
  function queue() {
    if (!request)
      request = requestAnimationFrame(() => {
        request = 0
        render()
      })
  }
  function set(focus, partner, children) {
    anim?.progress(1).kill()
    turn?.kill()
    clear(trees)
    pins = []
    kids = []
    trunks = []
    active = true
    tilt = 0
    function add(p, x, z, s, role) {
      const small = role === 'Child',
        g = plant(p.id, small)
      g.position.set(x, 0, z)
      g.scale.setScalar(s)
      trees.add(g)
      for (let i = 0; i < 3; i++)
        trees.add(ring(x, z, (small ? 0.25 : 1.26) + i * 0.21, 0.64 - i * 0.13))
      // Broken, low-contrast shadows at the surface tie each set of stilts to the tidal flat.
      const shadow = new T.Mesh(
        new T.CircleGeometry(1, 56),
        new T.MeshBasicMaterial({
          color: 0x466858,
          transparent: true,
          opacity: 0.11,
          depthWrite: false,
        }),
      )
      shadow.rotation.x = -Math.PI / 2
      shadow.position.set(x + 0.12, 0.0, z)
      shadow.scale.set(s * 2.7, s * 1.55, 1)
      trees.add(shadow)
      pins.push({ person: p, role, pos: V(x, small ? 0.16 : 0.87, z + 0.25) })
      return { id: p.id, g, s }
    }
    trunks.push(add(focus, partner ? -2.35 : 0, -0.5, 1, 'Root'))
    if (partner) {
      trunks.push(add(partner, 2.35, -0.5, 0.92, 'Cross'))
      const wood = []
      stem(
        [V(-2.3, 1.6, -0.48), V(-1.5, 2.55, -0.4), V(-0.3, 2.88, -0.38), V(0.21, 2.8, -0.4)],
        0.1,
        0.028,
        wood,
      )
      stem(
        [V(2.3, 1.7, -0.48), V(1.47, 2.54, -0.3), V(0.57, 2.73, -0.36), V(-0.08, 2.8, -0.4)],
        0.09,
        0.025,
        wood,
      )
      trees.add(batched(wood, new T.MeshStandardMaterial({ color: 0x735942, roughness: 0.75 })))
    }
    children.forEach((p, i) =>
      kids.push(
        add(
          p,
          (i - (children.length - 1) / 2) * 1.5,
          1.6 + Math.abs(i - (children.length - 1) / 2) * 0.18,
          0.32,
          'Child',
        ),
      ),
    )
    render()
  }
  function grow(id, birth = true) {
    anim?.progress(1).kill()
    const item = (birth ? kids : trunks).find((p) => p.id === id)
    if (!item || reduced.matches) {
      render()
      return
    }
    const { g, s } = item
    g.scale.setScalar(0.001)
    const leaf = g.userData.leaves
    leaf.visible = false
    anim = gsap.timeline({ onUpdate: queue, onComplete: render })
    if (birth) {
      const fruit = seed(),
        to = g.position
      fruit.position.set(0, 2.55, -0.33)
      fruit.scale.setScalar(0.001)
      trees.add(fruit)
      anim
        .to(fruit.scale, { x: 1.4, y: 1.4, z: 1.4, duration: 0.64, ease: 'sine.out' })
        .to(fruit.rotation, { z: 0.18, duration: 0.22, yoyo: true, repeat: 1 })
        .to(fruit.position, { x: to.x, y: 0.57, z: to.z, duration: 0.65, ease: 'power2.in' })
      const splash = ring(to.x, to.z, 0.2, 0.9)
      splash.visible = false
      trees.add(splash)
      anim
        .set(splash, { visible: true })
        .to(splash.scale, { x: 6, y: 6, duration: 0.75, ease: 'power2.out' })
        .to(splash.material, { opacity: 0, duration: 0.75 }, '<')
        .to(fruit.scale, { x: 0.09, y: 0.1, z: 0.09, duration: 0.4 }, '<')
        .call(() => {
          trees.remove(fruit, splash)
          fruit.geometry.dispose()
          fruit.material.dispose()
          splash.geometry.dispose()
          splash.material.dispose()
        })
    }
    anim
      .to(g.scale, { x: s * 0.55, y: s, z: s * 0.55, duration: 1, ease: 'power2.out' })
      .set(leaf, { visible: true })
      .fromTo(leaf.scale, { x: 0.02, z: 0.02 }, { x: 1, z: 1, duration: 0.7, ease: 'sine.out' })
      .to(g.scale, { x: s, z: s, duration: 0.7 }, '<')
  }
  return {
    set,
    grow,
    resize: queue,
    rotate(by, smooth = true) {
      turn?.kill()
      if (!smooth || reduced.matches) {
        angle += by
        render()
        return
      }
      const a = { v: angle }
      turn = gsap.to(a, {
        v: angle + by,
        duration: 0.53,
        ease: 'power2.out',
        onUpdate() {
          angle = a.v
          queue()
        },
      })
    },
    stop() {
      anim?.progress(1)
      turn?.progress(1)
    },
    hide() {
      anim?.progress(1)
      turn?.kill()
      active = false
    },
  }
}
