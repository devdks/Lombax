import * as T from 'three'
import { random } from './life.js'
import {
  vents,
  hexRadius,
  pitch,
  sectionZ,
  basaltCell,
  swellHeight,
  localResponse,
} from './bellows.js'

const tau = Math.PI * 2
const floorY = -2.55
const seaColor = new T.Color('#307782'),
  shallows = new T.Color('#80d2be')
const white = new T.Color('#f5f2d9')
const stone = new T.Color(),
  paint = new T.Color()

// Trim the boundary columns themselves so the open cave has a solid roof,
// a floor and an actual opening along the section plane.
function trim(points, axis, limit, sign) {
  const clipped = []
  for (let i = 0; i < points.length; i++) {
    const a = points[i],
      b = points[(i + 1) % points.length]
    const da = sign * (a[axis] - limit),
      db = sign * (b[axis] - limit)
    if (da >= 0) clipped.push(a)
    if (da < 0 !== db < 0) {
      const t = da / (da - db)
      clipped.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
    }
  }
  return clipped
}

function columns(edge) {
  const pos = [],
    colors = []
  function vertex(p, h, color) {
    pos.push(p[0], h, p[1])
    colors.push(color.r, color.g, color.b)
  }
  function prism(poly, lo, hi, cap, wall, grain) {
    if (hi <= lo) return
    for (let j = 1; j < poly.length - 1; j++) {
      for (const p of [poly[0], poly[j + 1], poly[j]]) vertex(p, hi, cap)
      for (const p of [poly[0], poly[j], poly[j + 1]]) vertex(p, lo, wall)
    }
    for (let j = 0; j < poly.length; j++) {
      const a = poly[j],
        b = poly[(j + 1) % poly.length]
      const light = 0.88 + 0.09 * Math.cos(j * 1.2 + grain)
      const bands = [
        [lo, 0.67],
        [lo + (hi - lo) * 0.37, 0.81],
        [hi - 0.045, 1],
        [hi, 1.16],
      ]
      for (let k = 1; k < bands.length; k++) {
        const [y0, l0] = bands[k - 1],
          [y1, l1] = bands[k]
        for (const [p, y, l] of [
          [a, y0, l0],
          [a, y1, l1],
          [b, y1, l1],
          [a, y0, l0],
          [b, y1, l1],
          [b, y0, l0],
        ]) {
          vertex(p, y, paint.copy(wall).multiplyScalar(light * l))
        }
      }
    }
  }
  for (let row = -7; row <= 7; row++)
    for (let col = -12; col <= 12; col++) {
      const c = basaltCell(col, row)
      let poly = Array.from({ length: 6 }, (_, i) => {
        const a = (tau * (i + 0.5)) / 6
        return [c.x + Math.cos(a) * hexRadius, c.z + Math.sin(a) * hexRadius]
      })
      for (const [axis, limit, sign] of [
        [0, -11, 1],
        [0, 11, -1],
        [1, -5.3, 1],
        [1, edge, -1],
      ])
        poly = trim(poly, axis, limit, sign)
      if (poly.length < 3) continue
      const wall = new T.Color(c.top < 0 ? '#486568' : '#596367')
      wall.offsetHSL(c.grain * 0.025, c.grain * 0.04, c.grain * 0.05)
      const moss =
        Math.sin(c.x * 0.8 + c.z * 1.2) +
        Math.cos(c.z * 1.7 - c.x * 0.32) +
        c.grain
      stone
        .set(
          c.top > 0.6 && moss > 0.35
            ? moss > 1.35
              ? '#c68746'
              : '#a8a46c'
            : '#83978c',
        )
        .offsetHSL(0, 0, c.grain * 0.055)
      if (c.cave) {
        prism(poly, floorY, c.floor, wall, wall, c.grain)
        if (c.vent < 0) prism(poly, c.roof, c.top, stone, wall, c.grain)
      } else prism(poly, floorY, c.top, stone, wall, c.grain)
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.computeVertexNormals()
  const material = new T.MeshLambertMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    emissive: '#273234',
  })
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 rockSite; varying float cap;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nrockSite=position; cap=abs(normal.y);',
      )
    shader.fragmentShader =
      'varying vec3 rockSite; varying float cap;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      vec3 p=rockSite;
      float weathering=sin(p.x*2.7+p.z*1.8+sin(p.z*4.2))+sin(p.z*3.1+p.x*1.9)+.37*sin(p.x*8.3-p.z*9.2);
      float lichen=smoothstep(.35,1.2,weathering)*smoothstep(-.1,1.1,p.y);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.37,.32,.13),lichen*cap*.54);
      float salt=smoothstep(1.42,1.84,sin(p.x*16.+p.z*7.)+cos(p.z*12.-p.x*8.))*cap;
      diffuseColor.rgb+=salt*.05;
      float joint=p.y*4.1+.28*sin(p.x*.93+p.z*.77)+.07*sin(p.x*3.);
      float ledge=1.-smoothstep(.018,.065+fwidth(joint),abs(fract(joint)-.5));
      float fissure=sin((p.x+p.z*.74)*17.+.9*sin(p.y*3.6+p.x));
      diffuseColor.rgb*=1.-.16*(1.-cap)*smoothstep(.74,.99,fissure);
      diffuseColor.rgb+=vec3(.115,.094,.077)*ledge*(1.-cap);
      diffuseColor.rgb*=.95+.075*sin(p.x*52.+p.z*30.+p.y*39.);
      `,
      )
  }
  return new T.Mesh(g, material)
}

function meadow(parent, clip, bend) {
  const rng = random(311),
    meshes = [],
    patches = []
  // A colony of low sea pinks takes root in the joints above the spray line.
  const stems = [],
    heads = [],
    leaves = []
  const matrix = new T.Object3D()
  function place(list, x, y, z, sx, sy, sz, lean = 0) {
    matrix.position.set(x, y, z)
    matrix.scale.set(sx, sy, sz)
    matrix.rotation.z = lean
    matrix.updateMatrix()
    list.push(matrix.matrix.clone())
  }
  for (let row = -6; row <= 6; row++)
    for (let col = -6; col <= 11; col++) {
      const c = basaltCell(col, row)
      if (
        c.vent >= 0 ||
        c.top < 1.1 ||
        Math.abs(c.z) > 4.9 ||
        Math.abs(c.x) > 10.5 ||
        Math.sin(c.x * 0.8 + c.z * 1.2) +
          Math.cos(c.z * 1.7 - c.x * 0.32) +
          c.grain <
          0.5 ||
        rng() > 0.7
      )
        continue
      patches.push(c)
      for (let i = 0; i < 10; i++) {
        const a = rng() * tau,
          r = 0.34 * rng(),
          x = c.x + Math.cos(a) * r,
          z = c.z + Math.sin(a) * r
        place(
          leaves,
          x,
          c.top + 0.08,
          z,
          0.085,
          0.12 + rng() * 0.13,
          0.09,
          Math.cos(a) * 0.55,
        )
        if (i > 4) continue
        const h = 0.28 + rng() * 0.32
        place(stems, x + 0.04, c.top + h / 2, z, 0.018, h, 0.018, -0.15)
        place(heads, x + 0.08, c.top + h, z, 0.077 + rng() * 0.04, 0.072, 0.084)
      }
    }
  const bud = new T.IcosahedronGeometry(1, 0)
  for (const [g, list, color] of [
    [bud, leaves, '#627c52'],
    [new T.CylinderGeometry(1, 1, 1, 4), stems, '#99a372'],
    [bud, heads, '#f6a2ac'],
  ]) {
    const mesh = new T.InstancedMesh(
      g,
      new T.MeshLambertMaterial({ color, clippingPlanes: [clip] }),
      list.length,
    )
    mesh.material.onBeforeCompile = (shader) => {
      shader.uniforms.bend = bend
      shader.vertexShader =
        'uniform vec4 bend;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
        vec3 pivot=instanceMatrix[3].xyz;
        float lean=bend.w*(1.-smoothstep(.1,.95,distance(pivot.xz,bend.xy)));
        transformed+=inverse(mat3(instanceMatrix))*vec3(.24,-.1,.035)*lean;`,
        )
    }
    meshes.push(mesh)
    list.forEach((m, i) => mesh.setMatrixAt(i, m))
    parent.add(mesh)
  }
  return { meshes, patches }
}

export function makeHeadland(parent, clip) {
  const rocks = [5.3, sectionZ].map(columns)
  const bend = { value: new T.Vector4() }
  const flowers = meadow(parent, clip, bend)
  // A horizontal grid and a skirt expose the same moving waterline on the cut.
  const seaGeo = new T.PlaneGeometry(22, 10.6, 100, 36).rotateX(-Math.PI / 2)
  const waterPos = seaGeo.attributes.position
  const seaColors = new T.Float32BufferAttribute(
    new Float32Array(waterPos.count * 3),
    3,
  )
  seaGeo.setAttribute('color', seaColors)
  const water = new T.Mesh(
    seaGeo,
    new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }),
  )
  const clock = { value: 0 },
    swellPhase = { value: 0 },
    crestX = { value: 0 }
  water.material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { seaClock: clock, swellPhase, crestX })
    shader.vertexShader =
      'varying vec3 seaSite;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nseaSite=position;',
      )
    shader.fragmentShader =
      'varying vec3 seaSite; uniform float seaClock,swellPhase,crestX;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      vec2 p=seaSite.xz;
      float reach=1.-smoothstep(.22,.36,swellPhase);
      float crest=p.x-crestX+.17*sin(p.y*1.3);
      float wave=p.x*9.+1.9*sin(p.y*1.8+p.x*.4)+.8*cos(p.y*4.-seaClock*.52)-seaClock*1.3;
      float filament=1.-smoothstep(.055,.3+fwidth(wave),abs(sin(wave)));
      float breaks=smoothstep(-.3,1.15,cos(p.y*4.+p.x*.55)+sin(p.y*2.-p.x*.7));
      diffuseColor.rgb+=vec3(.2,.29,.25)*filament*breaks;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.94,.98,.85),reach*(1.-smoothstep(.03,.22,abs(crest+.08*sin(p.y*4.1))))*.86);
      `,
      )
  }
  const seaFace = new T.MeshBasicMaterial({
    vertexColors: true,
    side: T.DoubleSide,
  })
  function waterFace(geometry, segments) {
    const colors = []
    for (let i = 0; i < geometry.attributes.position.count; i++) {
      const depth = Math.floor(i / (segments + 1))
      paint.set(['#bce7d4', '#529f9b', '#357782', '#234f61'][depth])
      colors.push(paint.r, paint.g, paint.b)
    }
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    return new T.Mesh(geometry, seaFace)
  }
  const faceDepths = [0, 0.06, 0.48, 1]
  const skirt = waterFace(new T.PlaneGeometry(22, 1, 100, 3), 100)
  const wing = waterFace(new T.PlaneGeometry(1, 1, 36, 3), 36)
  const lid = new T.Mesh(
    new T.CylinderGeometry(0.49, 0.52, 0.22, 6),
    new T.MeshLambertMaterial({ color: '#ae8859', clippingPlanes: [clip] }),
  )
  const lipY = vents.map((x) => basaltCell(Math.round(x / pitch), 0).top)
  const streams = vents.map(() => {
    const geometry = new T.CylinderGeometry(0.11, 0.22, 1, 8, 12, true)
    geometry.translate(0, 0.5, 0)
    const mesh = new T.Mesh(
      geometry,
      new T.MeshBasicMaterial({
        color: '#a3e8df',
        side: T.DoubleSide,
        clippingPlanes: [clip],
        transparent: true,
        opacity: 0.8,
        depthWrite: false,
      }),
    )
    mesh.userData.rest = geometry.attributes.position.array.slice()
    mesh.frustumCulled = false
    parent.add(mesh)
    return mesh
  })
  const mistGeo = new T.IcosahedronGeometry(1, 0)
  const spray = new T.InstancedMesh(
    mistGeo,
    new T.MeshBasicMaterial({ color: '#d6ffef', clippingPlanes: [clip] }),
    220,
  )
  spray.boundingSphere = new T.Sphere(new T.Vector3(3, 2, 0), 8)
  const flecks = new T.InstancedMesh(mistGeo, new T.MeshBasicMaterial(), 28)
  spray.frustumCulled = flecks.frustumCulled = false
  const rng = random(229),
    seeds = Array.from({ length: 110 }, () => [
      rng(),
      rng() * tau,
      rng(),
      rng(),
    ])
  const pose = new T.Object3D()
  let event = null,
    current,
    edge,
    rock
  parent.add(...rocks, water, skirt, wing, lid, spray, flecks)
  function drop(mesh, i, x, y, z, sx, sy, sz) {
    pose.position.set(x, y, z)
    pose.scale.set(sx, sy, sz)
    pose.updateMatrix()
    mesh.setMatrixAt(i, pose.matrix)
  }
  function draw(state, t, dt, cut, still) {
    current = state.swell
    clock.value = t
    swellPhase.value = current.phase
    crestX.value = current.front
    bend.value.w = 0
    edge = cut ? sectionZ : 5.3
    rock = rocks[Number(cut)]
    rocks.forEach((m) => (m.visible = m === rock))
    const span = edge + 5.3
    for (let i = 0; i < waterPos.count; i++) {
      const x = waterPos.getX(i),
        z = -5.3 + (Math.floor(i / 101) * span) / 36
      const y = swellHeight(x, z, current)
      waterPos.setXYZ(i, x, y, z)
      const crest = Math.max(0, (y + 0.53) * 2.2)
      const lace =
        Math.sin(x * 4.2 + z * 0.76 - t * 0.55 + Math.sin(z * 1.7)) +
        Math.cos(z * 2.2 + x * 1.56)
      const foam = x < -4.1 ? Math.min(1, crest * (0.75 + lace * 0.22)) : 0
      paint
        .copy(seaColor)
        .lerp(
          shallows,
          Math.min(
            0.92,
            0.24 +
              0.17 * Math.sin(x * 0.76 + z * 0.43) +
              0.32 * crest +
              0.1 * lace,
          ),
        )
        .lerp(white, foam)
      seaColors.setXYZ(i, paint.r, paint.g, paint.b)
    }
    waterPos.needsUpdate = seaColors.needsUpdate = true
    const sp = skirt.geometry.attributes.position
    // Recess the skirt into the rock so its face occludes water outside caves.
    for (let i = 0; i < sp.count; i++) {
      const x = sp.getX(i),
        y = swellHeight(x, edge, current)
      sp.setXYZ(
        i,
        x,
        T.MathUtils.lerp(y, -2.49, faceDepths[Math.floor(i / 101)]),
        edge - 0.012,
      )
    }
    sp.needsUpdate = true
    const side = wing.geometry.attributes.position
    for (let i = 0; i < side.count; i++) {
      const z = -5.3 + ((i % 37) * span) / 36,
        y = swellHeight(-11, z, current)
      side.setXYZ(
        i,
        -10.993,
        T.MathUtils.lerp(y, -2.49, faceDepths[Math.floor(i / 37)]),
        z,
      )
    }
    side.needsUpdate = true
    // A sliding basalt plug exposes the inland throat, even between swells.
    lid.position.set(vents[1] + current.opening * 0.98, lipY[1] + 0.06, 0)
    let n = 0
    for (const [k, strength] of current.jets.entries()) {
      const stream = streams[k]
      stream.visible = strength >= 0.006
      if (strength < 0.006) continue
      const split =
        event?.kind === 'spray' && Math.abs(event.x - vents[k]) < 1
          ? 1.1 * (still ? 0.72 : Math.max(0, 1 - event.age / 2.35))
          : 0
      const pos = stream.geometry.attributes.position,
        rest = stream.userData.rest
      for (let i = 0; i < pos.count; i++) {
        const u = rest[i * 3 + 1]
        const width = (0.72 + 0.28 * Math.sin(u * 9 - t * 6)) * (1 + split * u)
        pos.setXYZ(
          i,
          rest[i * 3] * width + u * u * (0.28 + 0.12 * Math.sin(u * 8 + t * 3)),
          u * (lipY[k] + 0.6 + strength * 3.2),
          rest[i * 3 + 2] * width,
        )
      }
      pos.needsUpdate = true
      stream.position.set(vents[k], -0.53, -0.035)
      for (const [offset, a, width, size] of seeds) {
        const age = (offset + t * (0.8 + size * 0.3)) % 1
        const spread =
          (0.12 + (0.94 + split) * age) * Math.sqrt(strength) * width
        const x = vents[k] + Math.cos(a) * spread + age * age * 0.74
        const z = Math.sin(a) * spread
        if (z > edge) continue
        const head = lipY[k] + 0.23 + strength * (3.3 + size * 1.5)
        const y = -0.4 + (head + 0.4) * 4 * age * (1 - age)
        const r = 0.044 + 0.064 * (1 - age) * width
        drop(spray, n++, x, y, z, r, r * (2.2 - age), r)
      }
    }
    spray.count = n
    spray.instanceMatrix.needsUpdate = true
    flecks.count = 0
    if (event) {
      event.age += dt
      if (event.age >= 2.35) event = null
      else {
        const age = still ? 0.31 : event.age / 2.35
        const { x, y, z, kind } = event
        if (kind === 'petals')
          bend.value.set(x, z, 0, Math.cos(age * 10) * Math.exp(-age * 4))
        const liquid = ['ripple', 'foam', 'spray'].includes(kind)
        const radius =
          kind === 'ripple'
            ? age * 1.45
            : Math.sqrt(age) * (liquid ? 1.4 : 0.78)
        flecks.material.color.set(
          kind === 'petals' ? '#ffadb7' : liquid ? '#f1fff5' : '#f1d39e',
        )
        for (let i = 0; i < 28; i++) {
          const a = (i * tau) / 28,
            dx = x + Math.cos(a) * radius,
            dz = z + Math.sin(a) * radius
          if (dz > edge || dz < -5.3 || Math.abs(dx) > 11) continue
          const rise =
            kind === 'ripple'
              ? 0
              : Math.sin(Math.PI * age) *
                (0.22 + seeds[i][0] * (liquid ? 0.89 : 0.38))
          const base = ['ripple', 'foam'].includes(kind)
            ? swellHeight(dx, dz, current)
            : y
          const r = (kind === 'ripple' ? 0.08 : 0.092) * (1 - age)
          drop(
            flecks,
            flecks.count++,
            dx,
            base + 0.04 + rise,
            dz,
            r,
            r * 0.72,
            r,
          )
        }
        flecks.instanceMatrix.needsUpdate = true
      }
    }
    if (cut && current.phase >= 0.24 && current.phase < 0.41)
      return [-1.6, -0.45, edge, 'Sea cave']
    const k = current.jets[1] > 0.15 ? 1 : 0
    if (current.phase < 0.24)
      return [
        current.front,
        swellHeight(current.front, 0, current),
        0,
        'Incoming crest',
      ]
    return [vents[k], lipY[k] + 0.12, 0, k ? 'Inland vent' : 'Seaward vent']
  }
  function disturb(ray) {
    if (!current) return ''
    const k = current.opening > 0.85 ? 1 : 0
    let x = vents[k],
      y = lipY[k],
      z = 0,
      target = 'jet',
      strength = current.jets[k]
    if (ray) {
      // Raycast the visible faces and the plume before classifying the landing.
      const hits = ray.intersectObjects(
        [rock, water, skirt, wing, lid, spray, ...flowers.meshes],
        false,
      )
      const hit = hits.find((h) => h.point.z <= edge + 0.015)
      if (!hit) return ''
      const p = parent.worldToLocal(hit.point.clone())
      ;({ x, y, z } = p)
      const vent = vents.findIndex((v) => Math.hypot(x - v, z) < 0.76)
      if (hit.object === spray) {
        strength =
          current.jets[Math.abs(x - vents[0]) < Math.abs(x - vents[1]) ? 0 : 1]
      } else if (
        vent >= 0 &&
        (y > lipY[vent] - 0.4 || current.jets[vent] > 0.1)
      ) {
        target = 'jet'
        strength = current.jets[vent]
      } else if (
        hit.object === water ||
        hit.object === skirt ||
        hit.object === wing
      ) {
        target = 'water'
        strength = swellHeight(x, z, current) + 0.68
        y = swellHeight(x, z, current)
      } else {
        const inFlowers =
          flowers.meshes.includes(hit.object) ||
          flowers.patches.some(
            (c) =>
              Math.abs(y - c.top) < 0.3 && Math.hypot(x - c.x, z - c.z) < 0.5,
          )
        target = inFlowers ? 'flowers' : 'rock'
      }
    }
    const [kind, message] = localResponse(target, strength)
    event = { x, y, z: Math.min(z, edge - 0.008), age: 0, kind }
    return message
  }
  return {
    draw,
    disturb,
    light(night) {
      water.material.color.setRGB(
        1 - night * 0.65,
        1 - night * 0.5,
        1 - night * 0.28,
      )
      seaFace.color.copy(water.material.color)
    },
    get settling() {
      return !!event
    },
  }
}
