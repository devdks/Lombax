import * as T from 'three'
import {
  ground,
  waterLevel,
  waterLevels,
  tideLevel,
  schoolX,
} from './biomes.js'
import { plants, frontAt, clamp } from './transect.js'
import { materials } from './materials.js'
import { plantSite, roots, random, canopy } from './life.js'
import { makeShower } from './shower.js'
import { makeReefLife, reefShoal } from './reef.js'
import { makeFrogs, makeNocturnalReef } from './fauna.js'
import { makeHeadland } from './headland.js'
import { makeBasin } from './iron-basin.js'
import { makeGrove } from './vesper-grove.js'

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
  const [low, rise] = waterLevels[id]
  const material = new T.ShaderMaterial({
    uniforms,
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    vertexShader: `attribute float burial;uniform float progress;varying vec2 st;varying float depth;
    void main(){vec3 p=position;float top=${low.toFixed(3)}+${rise.toFixed(3)}*progress;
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
  return (state, t, cut) => {
    const front = frontAt(state.progress)
    for (const { s, dx, z, rise } of sprites) {
      const x = Math.max(
        -9.45,
        Math.min(9.45, front + dx + 0.1 * Math.sin(t * 0.59 + z)),
      )
      s.visible = state.fogOpacity > 0.01 && (!cut || z < cutEdge)
      s.position.set(x, ground('namib', x, z) + rise, z)
      s.material.opacity = 0.71 * state.fogOpacity
    }
    for (const [i, { plant, beads }] of dew.entries()) {
      const { blades } = state.intake[i]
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
  return (state, t, cut, touch, scatter) => {
    const p = state.progress
    for (const { body, dx, dy, dz } of fish) {
      const spread = 1 + 0.35 * p
      const flee = scatter
        ? Math.sin(Math.PI * clamp(touch.z / 3.5) ** 0.55) * 2.2
        : 0
      const x =
        schoolX(p) +
        dx * (spread + flee) -
        flee * 0.36 +
        0.24 * Math.sin(t * 1.2 + dx * 7)
      const z = cut ? 0.25 + dz * 0.11 : dz * (1 + p + flee)
      const bed = ground('mangrove', x, z),
        level = tideLevel(p)
      body.position.set(
        x,
        Math.min(level - 0.027, Math.max(bed + 0.055, level - 0.17 - dy)),
        z,
      )
      body.visible = bed < level - 0.05
      body.rotation.y = state.ebb ? Math.PI : 0
      body.scale.setScalar(cut ? 1.35 : 0.9 + p * 0.3)
    }
  }
}

function windblownSand(parent) {
  const rng = random(103)
  const grains = Array.from({ length: 88 }, () => [
    rng() * Math.PI * 2,
    rng(),
    rng(),
  ])
  const position = new T.BufferAttribute(new Float32Array(grains.length * 3), 3)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', position)
  const material = new T.PointsMaterial({
    color: '#f6d7a1',
    size: 0.084,
    transparent: true,
    depthWrite: false,
  })
  const mist = new T.Points(geometry, material)
  mist.frustumCulled = false
  parent.add(mist)
  return (touch, edge) => {
    mist.visible = touch.w > 0
    if (!mist.visible) return
    const age = touch.z
    material.opacity = 0.76 * (1 - clamp(age / 2.6))
    grains.forEach(([bearing, spread, lift], i) => {
      const sweep = (0.3 + spread * 1.45) * age
      const x = touch.x + Math.cos(bearing) * sweep + age * 0.28
      const z = touch.y + Math.sin(bearing) * sweep
      const y =
        ground('namib', x, z) +
        0.03 +
        Math.sin(Math.PI * clamp(age / 2.6)) * lift * 0.52
      position.setXYZ(
        i,
        x,
        y,
        Math.abs(x) < halfWidth && z > -frontEdge && z < edge ? z : 200,
      )
    })
    position.needsUpdate = true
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
    wildlife,
    animals = [],
    cut = false,
    progress = 0,
    state,
    topMesh,
    drawRoots,
    scatter = false,
    touchAge = 0,
    gust,
    siteRelief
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
    program?.uniforms.shade.value.dispose()
    program?.water.dispose()
    scene.remove(world)
  }
  function choose(key) {
    release()
    id = key
    world = new T.Group()
    scene.add(world)
    siteRelief =
      key === 'vesper'
        ? makeGrove(world, clip)
        : key === 'needlewake'
          ? makeBasin(world, clip)
          : key === 'bellows'
            ? makeHeadland(world, clip)
            : null
    if (siteRelief) {
      program = null
      resize()
      return
    }
    program = materials(id)
    const top = topography(id)
    topMesh = new T.Mesh(top, program.terrain)
    world.add(topMesh)
    if (waterLevels[id]) world.add(new T.Mesh(top, program.water))
    walls = [frontEdge, cutEdge].map(
      (z) => new T.Mesh(wall(id, z), program.face),
    )
    world.add(...walls)
    waterFaces = waterLevels[id]
      ? [frontEdge, cutEdge].map((z) => tideWindow(id, z, program.uniforms))
      : []
    for (const face of waterFaces) world.add(face)
    program.uniforms.shade = {
      value: plantSite(world, id, clip, program.uniforms),
    }
    fans = new T.Group()
    world.add(fans)
    drawRoots = id === 'namib' ? roots(fans) : null
    gust = id === 'namib' ? windblownSand(world) : null
    scatter = false
    animals = []
    wildlife =
      id === 'jungle'
        ? makeFrogs(world)
        : id === 'reef'
          ? makeNocturnalReef(world)
          : null
    effects =
      id === 'namib'
        ? fogBank(world)
        : id === 'mangrove'
          ? school(world)
          : id === 'jungle'
            ? makeShower(world)
            : id === 'reef'
              ? makeReefLife(world)
              : () => {}
    light(isNight)
    resize()
  }
  function light(night) {
    isNight = night
    siteRelief?.light?.(night)
    if (program) program.uniforms.night.value = Number(night)
    ambient.color.copy(dayAmbient).lerp(nightAmbient, night)
    ambient.intensity = 1.48 - 0.84 * night
    sun.color.copy(daySun).lerp(nightSun, night)
    sun.intensity = 2 - 0.73 * night
    sun.position.set(-12 + 24 * night, 14 - 5 * night, -6)
  }
  const dayAmbient = new T.Color(0xfff2d8),
    nightAmbient = new T.Color(0xaac6f2)
  const daySun = new T.Color(0xffeed5),
    nightSun = new T.Color(0xd5e6ff)
  function set(p, section, daily) {
    progress = p
    cut = section
    state = daily
    if (siteRelief) {
      clip.constant = cut ? cutEdge : frontEdge
      return
    }
    program.uniforms.progress.value = p
    program.uniforms.frost.value = id === 'tundra' ? daily.frost : 0
    program.uniforms.moisture.value.set(
      ...daily.intake.map((plant) => plant.damp),
    )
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
    const tilt = siteRelief ? 0.49 + compact * 0.08 : 0.66 + compact * 0.16
    camera.position
      .set(
        Math.sin(yaw) * Math.cos(tilt),
        Math.sin(tilt),
        Math.cos(yaw) * Math.cos(tilt),
      )
      .multiplyScalar(38)
    world.scale.x =
      id === 'needlewake' || id === 'vesper' ? 1.12 : 1.12 - 0.48 * compact
    camera.lookAt(0, 0, 0)
    camera.updateMatrixWorld()
    // Fit the entire specimen, including its plinth and tallest canopy, at
    // every allowed angle. Keeping this envelope through a cut preserves scale.
    const bound = new T.Box2(),
      corner = new T.Vector3()
    const crown =
      {
        mangrove: 4.65,
        namib: 4.05,
        jungle: 6.75,
        reef: 3.6,
        bellows: 7.1,
        needlewake: 7.15,
      }[id] ?? 2.05
    function projectCorner(x, y, z) {
      corner
        .set(x * world.scale.x, y, z)
        .applyMatrix4(camera.matrixWorldInverse)
      bound.expandByPoint(new T.Vector2(corner.x, corner.y))
    }
    if (siteRelief?.envelope) {
      for (const p of siteRelief.envelope) projectCorner(p.x, p.y, p.z)
    } else {
      for (const x of [-halfWidth, halfWidth])
        for (const z of [-frontEdge, frontEdge])
          for (const y of [baseHeight, crown]) projectCorner(x, y, z)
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
  function draw(t, dt, still) {
    if (siteRelief) {
      const [x, y, z, label] = siteRelief.draw(state, t, dt, cut, still)
      pin.set(x * world.scale.x, y, z).project(camera)
      onPin(((pin.x + 1) * width) / 2, ((1 - pin.y) * height) / 2, label)
      renderer.render(scene, camera)
      return
    }
    const touch = program.uniforms.disturbance.value
    if (touch.w) {
      touchAge += dt
      touch.z = still ? 0.6 : touchAge
      if (touchAge > 3.6) touch.w = 0
    }
    program.uniforms.time.value = t
    effects(state, t, cut, touch, scatter && (!still || id === 'reef'))
    animals = wildlife?.(state, t, cut ? cutEdge : frontEdge, touch) ?? []
    gust?.(touch, cut ? cutEdge : frontEdge)
    if (cut) drawRoots?.(state.intake, t)
    let x, z, y, label
    if (id === 'namib') {
      const chosen =
        progress < 0.37 ? plants[0] : progress < 0.7 ? plants[1] : plants[2]
      x = chosen.x
      z = cut ? 0.2 : 0
      y = ground(id, x, z) + (cut ? -0.46 : chosen.size * 1.22)
      label = cut
        ? state.intake[plants.indexOf(chosen)].damp > 0.2
          ? 'Damp root fan'
          : 'Dry root fan'
        : chosen.name
    } else if (id === 'mangrove') {
      x = cut ? schoolX(progress) : -1.6
      z = cut ? 0.26 : 0
      y = cut ? tideLevel(progress) - 0.35 : ground(id, x, 0) + 1.06
      label = cut ? 'Juvenile school' : 'Prop roots'
    } else if (!cut && animals.length) {
      const lobster =
        id === 'reef' && Math.floor(t / 5) % 2
          ? animals.find((spot) => spot.name === 'Spiny lobster')
          : null
      ;({ x, y, z, name: label } = lobster ?? animals[0])
    } else if (id === 'reef') {
      const school = reefShoal(state)
      x = cut ? 3 : school.x
      z = cut ? cutEdge : school.z
      y = cut ? ground(id, x, z) - 0.6 : school.y
      label = cut
        ? 'Carbonate rubble'
        : state.feeding > 0.45
          ? 'Feeding shoal'
          : 'Coral shelter'
    } else if (id === 'jungle') {
      x = cut ? 0 : -4.1
      z = cut ? cutEdge : -1.1
      y = cut ? waterLevel(id, progress) : ground(id, x, z) + 4.7
      label = cut ? 'Ravine runoff' : 'Drip canopy'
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
  const canopyHit = new T.Sphere(),
    crownPoint = new T.Vector3()
  const ray = new T.Raycaster(),
    screen = new T.Vector2(),
    hit = new T.Vector3()
  const waterPlane = new T.Plane(new T.Vector3(0, 1, 0), 0)
  function disturb(u, v, still) {
    if (siteRelief) {
      if (u === undefined) return siteRelief.disturb()
      ray.setFromCamera(screen.set(u * 2 - 1, 1 - v * 2), camera)
      return siteRelief.disturb(ray)
    }
    const reefCenter = id === 'reef' ? reefShoal(state) : null
    let x =
        id === 'mangrove'
          ? schoolX(progress)
          : id === 'tundra'
            ? -0.6
            : id === 'jungle'
              ? -4.1
              : (reefCenter?.x ?? 0.3),
      z = -0.05,
      wet = false
    const level = waterLevels[id] ? waterLevel(id, progress) : 0
    const hasWater = !!waterLevels[id] && (id !== 'tundra' || progress >= 0.17)
    const inside = (x, z) =>
      Math.abs(x) <= halfWidth &&
      z >= -frontEdge &&
      z <= (cut ? cutEdge : frontEdge)
    let foliage = id === 'jungle' && u === undefined
    let animal = u === undefined ? animals[0] : null
    if (u !== undefined) {
      ray.setFromCamera(screen.set(u * 2 - 1, 1 - v * 2), camera)
      waterPlane.constant = -level
      const surface = ray
        .intersectObject(topMesh)
        .find(({ point }) => inside(point.x / world.scale.x, point.z))
      const water = hasWater && ray.ray.intersectPlane(waterPlane, hit)
      const wx = hit.x / world.scale.x,
        wz = hit.z
      wet =
        !!water &&
        inside(wx, wz) &&
        ground(id, wx, wz) < level &&
        (!surface || ray.ray.origin.distanceTo(hit) < surface.distance)
      const tree =
        id === 'jungle' &&
        canopy.find(([cx, cz, h]) => {
          if (cut && cz > cutEdge) return false
          canopyHit.center.set(
            cx * world.scale.x,
            ground(id, cx, cz) + h - 0.18,
            cz,
          )
          canopyHit.radius = h * 0.28
          return (
            ray.ray.intersectSphere(canopyHit, crownPoint) &&
            (!surface ||
              ray.ray.origin.distanceTo(crownPoint) < surface.distance) &&
            (!wet ||
              ray.ray.origin.distanceTo(crownPoint) <
                ray.ray.origin.distanceTo(hit))
          )
        })
      const shoalHit =
        reefCenter &&
        state.reefNight < 0.4 &&
        ray.ray.distanceSqToPoint(
          crownPoint.set(
            reefCenter.x * world.scale.x,
            reefCenter.y,
            reefCenter.z,
          ),
        ) < 0.78
      let nearest = 0.29
      for (const spot of animals) {
        const distance = ray.ray.distanceSqToPoint(
          crownPoint.set(spot.x * world.scale.x, spot.y, spot.z),
        )
        if (distance >= nearest) continue
        nearest = distance
        animal = spot
      }
      if (animal) {
        ;({ x, z } = animal)
        foliage = false
        wet = false
      } else if (shoalHit) {
        x = reefCenter.x
        z = reefCenter.z
      } else if (tree) {
        ;[x, z] = tree
        foliage = true
        wet = false
      } else if (wet) {
        x = wx
        z = wz
      } else if (surface) {
        x = surface.point.x / world.scale.x
        z = surface.point.z
      } else if (cut) {
        const face = ray.intersectObject(walls[1])[0]
        if (!face) return ''
        x = face.point.x / world.scale.x
        z = face.point.z
      } else return ''
    } else if (animal) {
      ;({ x, z } = animal)
      foliage = false
    } else wet = hasWater && ground(id, x, z) < level
    if (!animal && !foliage)
      animal = animals.find((spot) => Math.hypot(spot.x - x, spot.z - z) < 0.74)
    scatter =
      (id === 'mangrove' && wet && Math.hypot(x - schoolX(progress), z) < 4) ||
      (id === 'reef' &&
        (!!animal ||
          (state.reefNight < 0.4 &&
            Math.hypot(x - reefCenter.x, z - reefCenter.z) < 1.45)))
    touchAge = 0
    program.uniforms.disturbance.value.set(x, z, still ? 0.6 : 0, 1)
    if (id === 'namib') return 'A gust ruffles the sand and nearby grass.'
    if (animal?.name === 'Bank frog')
      return 'The frog ducks into cover. Give it a moment to come back out.'
    if (animal?.name === 'Cardinalfish')
      return 'Cardinalfish drop toward the coral, then rise again.'
    if (animal?.name === 'Spiny lobster')
      return 'The lobster backs away, then carries on across the rubble.'
    if (id === 'reef')
      return scatter
        ? 'The fish dive into the coral, then return to the water above it.'
        : 'A puff of sand drifts away in the current.'
    if (id === 'jungle')
      return foliage
        ? state.drip > 0.07 || state.rain > 0.07
          ? 'The canopy shakes loose a burst of trapped drops.'
          : 'The canopy shifts and settles.'
        : wet
          ? 'Ripples travel down the ravine.'
          : 'The ferns stir and the forest floor settles.'
    if (id === 'mangrove')
      return scatter
        ? 'The fish scatter, then find one another again.'
        : wet
          ? 'Ripples spread across the creek.'
          : 'A loose patch of mud shivers and settles.'
    if (state.frost > 0.48)
      return wet
        ? 'The ice skin breaks into a widening ring.'
        : 'A patch of frost lifts in the breeze.'
    return wet
      ? 'Ripples cross the meltwater.'
      : 'The sedges bend and spring back.'
  }
  return {
    choose,
    set,
    resize,
    draw,
    turn,
    light,
    disturb,
    get settling() {
      return siteRelief?.settling || !!program?.uniforms.disturbance.value.w
    },
  }
}
