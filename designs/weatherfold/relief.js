import * as T from 'three'
import { ground, tideLevel, schoolX } from './biomes.js'
import { plants, frontAt, harvest, clamp } from './transect.js'
import { materials } from './materials.js'
import { plantSite, roots, random } from './life.js'

const halfWidth = 11,
  frontEdge = 5.3,
  cutEdge = 0.2,
  baseHeight = -2.55
function topography(id) {
  const g = new T.PlaneGeometry(halfWidth * 2, frontEdge * 2, 246, 118).rotateX(
    -Math.PI / 2,
  )
  const pos = g.attributes.position
  for (let i = 0; i < pos.count; i++)
    pos.setY(i, ground(id, pos.getX(i), pos.getZ(i)))
  g.computeVertexNormals()
  return g
}

function wall(id, front, water = false) {
  const vertices = [],
    depths = [],
    indices = []
  const corners = [
    [-halfWidth, front],
    [halfWidth, front],
    [halfWidth, -frontEdge],
    [-halfWidth, -frontEdge],
  ]
  for (let side = 0; side < 4; side++) {
    const [ax, az] = corners[side],
      [bx, bz] = corners[(side + 1) % 4]
    const count = Math.ceil(Math.hypot(bx - ax, bz - az) * 13)
    for (let i = 0; i <= count; i++) {
      const t = i / count,
        x = ax + (bx - ax) * t,
        z = az + (bz - az) * t
      const h = ground(id, x, z),
        n = depths.length
      vertices.push(x, h, z, x, water ? h : baseHeight, z)
      depths.push(0, water ? 1 : h - baseHeight)
      if (i) indices.push(n - 2, n - 1, n, n, n - 1, n + 1)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  g.setAttribute('burial', new T.Float32BufferAttribute(depths, 1))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

function tideWindow(id, z, uniforms) {
  const geometry = wall(id, z, true)
  const material = new T.ShaderMaterial({
    uniforms,
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    vertexShader: `attribute float burial;uniform float progress;varying vec2 st;varying float depth;
    void main(){vec3 p=position;float top=${id === 'mangrove' ? '-.72+progress*1.99' : '-.54+.59*progress'};
    p.y=mix(position.y,max(position.y,top),burial);p.z+=.012;st=p.xy;depth=top-p.y;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader: `uniform float night;varying vec2 st;varying float depth;void main(){
    vec3 c=mix(vec3(.55,.82,.75),vec3(.13,.40,.43),smoothstep(.015,.94,depth));
    c+=.035*sin(st.x*4.+st.y*17.);gl_FragColor=vec4(mix(c,c*vec3(.48,.67,.87),night),.81);}`,
  })
  return new T.Mesh(geometry, material)
}

function fogBank(parent) {
  const rng = random(51),
    sheet = document.createElement('canvas')
  sheet.width = 192
  sheet.height = 96
  const c = sheet.getContext('2d')
  for (let i = 0; i < 48; i++) {
    const x = 24 + rng() * 144,
      y = 31 + rng() * 33,
      r = 11 + rng() * 17
    const fade = c.createRadialGradient(x, y, 0, x, y, r)
    fade.addColorStop(0, 'rgba(243,241,216,.25)')
    fade.addColorStop(1, 'rgba(224,238,230,0)')
    c.fillStyle = fade
    c.fillRect(x - r, y - r, r * 2, r * 2)
  }
  const texture = new T.CanvasTexture(sheet)
  texture.colorSpace = T.SRGBColorSpace
  const sprites = []
  for (let i = 0; i < 28; i++) {
    const material = new T.SpriteMaterial({
      map: texture,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    })
    const s = new T.Sprite(material)
    const dx = (rng() - 0.5) * 2.9,
      z = (rng() - 0.54) * 8.6,
      rise = 0.25 + rng() * 0.8,
      scale = 1.6 + rng() * 2.2
    s.scale.set(scale * 1.55, scale * 0.58, 1)
    parent.add(s)
    sprites.push({ s, dx, z, rise })
  }
  const geo = new T.SphereGeometry(0.044, 6, 4),
    mat = new T.MeshBasicMaterial({ color: '#d9f5e5' })
  const dew = plants.map((plant) => {
    const beads = []
    for (let i = 0; i < 15; i++) {
      const bead = new T.Mesh(geo, mat)
      parent.add(bead)
      beads.push({
        bead,
        dx: (rng() - 0.5) * 0.95,
        dz: (rng() - 0.5) * 0.65,
        phase: rng(),
      })
    }
    return { plant, beads }
  })
  return (p, t, cut) => {
    const front = frontAt(p)
    for (const { s, dx, z, rise } of sprites) {
      const x = Math.max(
        -9.45,
        Math.min(9.45, front + dx + 0.1 * Math.sin(t * 0.59 + z)),
      )
      s.visible = !cut || z < cutEdge
      s.position.set(x, ground('namib', x, z) + rise, z)
      s.material.opacity = 0.71 * (1 - 0.6 * clamp((p - 0.87) / 0.13))
    }
    for (const { plant, beads } of dew) {
      const { blades } = harvest(plant.x, p)
      for (const { bead, dx, dz, phase } of beads) {
        const slide = 1 - ((t * 0.32 + phase) % 1)
        bead.visible = phase < blades && (!cut || dz < cutEdge)
        bead.position.set(
          plant.x + dx * slide,
          ground('namib', plant.x, 0) + 0.1 + slide * plant.size * 1.7,
          dz * slide,
        )
      }
    }
  }
}

function school(parent) {
  const rng = random(902),
    group = new T.Group()
  parent.add(group)
  const shape = new T.SphereGeometry(1, 6, 4),
    tailShape = new T.ConeGeometry(1, 1, 3).rotateZ(-Math.PI / 2)
  const bright = new T.MeshBasicMaterial({ color: '#e0ebcc' }),
    fin = new T.MeshBasicMaterial({ color: '#c8ac72' })
  const fish = []
  for (let i = 0; i < 16; i++) {
    const body = new T.Group(),
      torso = new T.Mesh(shape, bright),
      tail = new T.Mesh(tailShape, fin)
    torso.scale.set(0.105, 0.037, 0.034)
    tail.scale.set(0.072, 0.088, 0.044)
    tail.position.x = -0.109
    body.add(torso, tail)
    group.add(body)
    fish.push({
      body,
      dx: (rng() - 0.5) * 1.65,
      dy: rng() * 0.47,
      dz: (rng() - 0.5) * 0.5,
    })
  }
  return (p, t, cut) => {
    for (const { body, dx, dy, dz } of fish) {
      const x = schoolX(p) + dx + 0.14 * Math.sin(t * 0.8 + dx * 7)
      const z = cut ? 0.25 + dz * 0.11 : dz
      const bed = ground('mangrove', x, z),
        level = tideLevel(p)
      body.position.set(
        x,
        Math.min(level - 0.027, Math.max(bed + 0.055, level - 0.17 - dy)),
        z,
      )
      body.scale.setScalar(cut ? 1.35 : 1)
    }
  }
}

export function makeRelief(canvas, onPin) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'low-power',
  })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6))
  renderer.localClippingEnabled = true
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 160)
  const clip = new T.Plane(new T.Vector3(0, 0, -1), frontEdge)
  renderer.setClearColor(0, 0)
  const ambient = new T.HemisphereLight(0xfff2d8, 0x826f69, 1.48)
  scene.add(ambient)
  const sun = new T.DirectionalLight(0xffeed5, 2.0)
  sun.position.set(-12, 14, -6)
  scene.add(sun)
  let world,
    id,
    program,
    walls,
    waterFaces,
    fans,
    effects,
    cut = false,
    progress = 0
  let width,
    height,
    angleStep = -1,
    isNight = false

  function release() {
    if (!world) return
    const dispose = new Set()
    world.traverse((obj) => {
      if (obj.isInstancedMesh) dispose.add(obj)
      if (obj.geometry) dispose.add(obj.geometry)
      if (obj.material) {
        dispose.add(obj.material)
        if (obj.material.map) dispose.add(obj.material.map)
      }
    })
    for (const thing of dispose) thing.dispose()
    program.uniforms.shade.value.dispose()
    program.water.dispose()
    scene.remove(world)
  }
  function choose(key) {
    release()
    id = key
    world = new T.Group()
    scene.add(world)
    program = materials(id)
    const top = topography(id)
    world.add(new T.Mesh(top, program.terrain))
    if (id !== 'namib') world.add(new T.Mesh(top, program.water))
    walls = [frontEdge, cutEdge].map(
      (z) => new T.Mesh(wall(id, z), program.face),
    )
    world.add(...walls)
    waterFaces =
      id === 'namib'
        ? []
        : [frontEdge, cutEdge].map((z) => tideWindow(id, z, program.uniforms))
    for (const face of waterFaces) world.add(face)
    program.uniforms.shade = { value: plantSite(world, id, clip) }
    fans = new T.Group()
    world.add(fans)
    if (id === 'namib') roots(fans)
    effects =
      id === 'namib'
        ? fogBank(world)
        : id === 'mangrove'
          ? school(world)
          : () => {}
    set(progress, cut)
    light(isNight)
    resize()
  }
  function light(night) {
    isNight = night
    program.uniforms.night.value = Number(night)
    ambient.color.set(night ? 0xaac6f2 : 0xfff2d8)
    ambient.intensity = night ? 0.64 : 1.48
    sun.color.set(night ? 0xd5e6ff : 0xffeed5)
    sun.intensity = night ? 1.27 : 2
    sun.position.set(night ? 12 : -12, night ? 9 : 14, -6)
  }
  function set(p, section) {
    progress = p
    cut = section
    if (!program) return
    program.uniforms.progress.value = p
    clip.constant = program.uniforms.edge.value = cut ? cutEdge : frontEdge
    fans.visible = cut
    walls.forEach((m, i) => {
      m.visible = i === Number(cut)
    })
    waterFaces.forEach((m, i) => {
      m.visible = i === Number(cut) && (id !== 'tundra' || p >= 0.17)
    })
  }
  function resize() {
    width = canvas.clientWidth
    height = canvas.clientHeight
    const aspect = width / height
    const compact = clamp((780 - width) / 420)
    const yaw = angleStep * 0.145
    const tilt = 0.66 + compact * 0.16
    camera.position
      .set(
        Math.sin(yaw) * Math.cos(tilt),
        Math.sin(tilt),
        Math.cos(yaw) * Math.cos(tilt),
      )
      .multiplyScalar(38)
    world.scale.x = 1.12 - 0.48 * compact
    camera.lookAt(0, 0, 0)
    camera.updateMatrixWorld()
    // Fit the entire specimen, including its plinth and tallest canopy, at
    // every allowed angle. Keeping this envelope through a cut preserves scale.
    const bound = new T.Box2(),
      corner = new T.Vector3()
    const crown = id === 'mangrove' ? 4.65 : id === 'namib' ? 4.05 : 2.05
    for (const x of [-halfWidth, halfWidth])
      for (const z of [-frontEdge, frontEdge]) {
        for (const y of [baseHeight, crown]) {
          corner
            .set(x * world.scale.x, y, z)
            .applyMatrix4(camera.matrixWorldInverse)
          bound.expandByPoint(new T.Vector2(corner.x, corner.y))
        }
      }
    const center = bound.getCenter(new T.Vector2()),
      size = bound.getSize(new T.Vector2())
    const halfH = Math.max(size.y / 0.93, size.x / (0.87 * aspect)) / 2
    camera.left = center.x - halfH * aspect
    camera.right = center.x + halfH * aspect
    camera.top = center.y + halfH
    camera.bottom = center.y - halfH
    camera.updateProjectionMatrix()
    renderer.setSize(width, height, false)
  }
  const pin = new T.Vector3()
  function draw(t) {
    program.uniforms.time.value = t
    effects(progress, t, cut)
    let x, z, y, label
    if (id === 'namib') {
      const chosen =
        progress < 0.37 ? plants[0] : progress < 0.7 ? plants[1] : plants[2]
      x = chosen.x
      z = cut ? 0.2 : 0
      y = ground(id, x, z) + (cut ? -0.46 : chosen.size * 1.22)
      label = cut
        ? harvest(x, progress).roots > 0.2
          ? 'Damp root fan'
          : 'Dry root fan'
        : chosen.name
    } else if (id === 'mangrove') {
      x = cut ? schoolX(progress) : -1.6
      z = cut ? 0.26 : 0
      y = cut ? tideLevel(progress) - 0.35 : ground(id, x, 0) + 1.06
      label = cut ? 'Juvenile school' : 'Prop roots'
    } else {
      x = cut ? 1.4 : -0.5
      z = cut ? 0.2 : 0
      y = cut
        ? ground(id, x, z) - 0.2 - progress * 1.25
        : Math.max(ground(id, x, z), -0.52 + progress * 0.59)
      label = cut
        ? 'Thaw boundary'
        : progress < 0.3
          ? 'Snow hollow'
          : 'Meltwater hollow'
    }
    pin.set(x * world.scale.x, y, z).project(camera)
    onPin(((pin.x + 1) * width) / 2, ((1 - pin.y) * height) / 2, label)
    renderer.render(scene, camera)
  }
  function turn(delta) {
    angleStep = Math.max(-4, Math.min(4, angleStep + delta))
    resize()
  }
  return { choose, set, resize, draw, turn, light }
}
