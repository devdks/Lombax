import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { random } from './life.js'
import {
  flowers,
  surface,
  halfSpan,
  floor,
  roof,
  visitFlower,
  respond,
} from './vesper.js'
import { paintWalker, loopPoints } from './vesper-ink.js'

const back = -5.3,
  front = 5.3,
  section = 0.2,
  base = -2.55
const tau = 2 * Math.PI

// Each strip meets its neighbour along a shared sampled boundary. Pulling
// the front away exposes the floor, vaulted roof and back of a real recess.
function grid(nx, ny, position) {
  const vertices = [],
    indices = [],
    uv = []
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++) {
      const u = i / nx,
        v = j / ny
      vertices.push(...position(u, v))
      uv.push(u, v)
      if (i && j) {
        const k = vertices.length / 3 - 1
        indices.push(k - nx - 2, k - 1, k, k - nx - 2, k, k - nx - 1)
      }
    }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

function earthMaterial() {
  const material = new T.MeshLambertMaterial({ side: T.DoubleSide })
  material.onBeforeCompile = (s) => {
    s.vertexShader =
      'varying vec3 site; varying float lid;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n site=position; lid=normal.y;',
      )
    s.fragmentShader =
      'varying vec3 site; varying float lid;\n' +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      vec3 p=site;
      float curl=sin(p.x*.91+p.z*.64)+.51*sin(p.x*2.7-p.z*1.7);
      float grain=fract(sin(dot(floor(p*47.), vec3(12.59,78.07,42.31)))*43758.55);
      float bed=p.y*2.7+curl*.37+.7*sin(p.x*.35+p.y*.55)+.055*sin(p.x*4.);
      vec3 rock=mix(vec3(.073,.054,.093),vec3(.23,.18,.21),.5+.5*cos(bed*4.3));
      rock+=vec3(.091,.080,.083)*smoothstep(.88,.96,fract(bed));
      float skin=p.y+curl*.13+.11*sin(p.z*3.4);
      rock=mix(rock,vec3(.105,.18,.15),smoothstep(.1,.85,skin)*.8);
      float hummock=sin(p.x*1.47+.71*sin(p.z*2.))*.44+cos(p.z*1.9+p.x*.47)*.33;
      vec3 moss=mix(vec3(.053,.133,.122),vec3(.23,.34,.21),smoothstep(-.44,.52,hummock));
      float threads=abs(sin(p.x*3.5+1.6*sin(p.z*2.4)+curl));
      moss+=vec3(.065,.072,.036)*(1.-smoothstep(.015,.095,threads));
      moss+=vec3(.055,.078,.044)*smoothstep(.87,.99,grain);
      float ring=min(min(length((p.xz-vec2(-5.8,.07))*vec2(.8,1.)),length((p.xz-vec2(-.35,.05))*vec2(.77,1.))),length((p.xz-vec2(5.4,.09))*vec2(.85,1.)));
      moss=mix(moss,vec3(.16,.10,.13),.71*(1.-smoothstep(.65,1.95,ring)));
      diffuseColor.rgb=mix(rock,moss,smoothstep(.35,.76,lid)*smoothstep(.18,.67,p.y));
      diffuseColor.rgb*=.91+.14*grain;`,
      )
  }
  return material
}

function terrain(edge, cut, mat) {
  const solid = new T.Group()
  function add(nx, ny, fn, material = mat) {
    solid.add(new T.Mesh(grid(nx, ny, fn), material))
  }
  add(116, 44, (u, v) => {
    const z = back + v * (edge - back),
      x = (2 * u - 1) * halfSpan(z)
    return [x, surface(x, z), z]
  })
  for (const sign of [-1, 1])
    add(50, 1, (u, v) => {
      const z = back + u * (edge - back),
        x = sign * halfSpan(z)
      return [x, T.MathUtils.lerp(surface(x, z), base, v), z]
    })
  function face(z, upper, lower, material) {
    add(
      116,
      1,
      (u, v) => {
        const x = (2 * u - 1) * halfSpan(z)
        return [x, T.MathUtils.lerp(upper(x), lower(x), v), z]
      },
      material,
    )
  }
  face(
    back,
    (x) => surface(x, back),
    () => base,
  )
  if (cut) {
    const shade = new T.MeshBasicMaterial({
      color: '#514051',
      side: T.DoubleSide,
    })
    shade.onBeforeCompile = (s) => {
      s.vertexShader =
        'varying vec2 wall;\n' +
        s.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nwall=position.xy;',
        )
      s.fragmentShader =
        'varying vec2 wall;\n' +
        s.fragmentShader.replace(
          '#include <color_fragment>',
          `#include <color_fragment>
        float band=wall.y*5.7+.51*cos(wall.x*1.14)+.13*sin(wall.x*4.);
        float gouge=sin(band*4.+cos(wall.x*2.7));
        float vein=smoothstep(.78,.97,gouge)*smoothstep(.1,.77,sin(wall.x*1.2+band*.2));
        diffuseColor.rgb*=.49+.12*cos(band)+.53*vein;`,
        )
    }
    const arch = (x) =>
      T.MathUtils.lerp(
        roof(x),
        floor(x),
        T.MathUtils.smoothstep(Math.abs(x), 9.0, 10.1),
      )
    face(edge, (x) => surface(x, edge), arch)
    face(edge, floor, () => base)
    for (const [height, rise] of [
      [arch, -0.13],
      [floor, 0.16],
    ])
      add(116, 1, (u, v) => {
        const x = (2 * u - 1) * halfSpan(edge)
        return [x, height(x) + rise * v, edge - 1.8 * v]
      })
    add(
      116,
      1,
      (u, v) => {
        const x = (2 * u - 1) * halfSpan(edge)
        return [
          x,
          T.MathUtils.lerp(arch(x) - 0.13, floor(x) + 0.16, v),
          edge - 1.8,
        ]
      },
      shade,
    )
  } else
    face(
      edge,
      (x) => surface(x, edge),
      () => base,
    )
  add(2, 20, (u, v) => {
    const z = back + v * (edge - back)
    return [(2 * u - 1) * halfSpan(z), base, z]
  })
  return solid
}

// A thorn wood frames the open strip of moss. Tapered limbs, hanging lichen
// and small clumps of sedge are batched into one static vertex-coloured mesh.
function woodland(clip) {
  const rng = random(82961),
    bits = []
  const a = new T.Vector3(),
    b = new T.Vector3(),
    axis = new T.Vector3(0, 1, 0)
  function twig(start, end, r0, r1, tone) {
    a.fromArray(start)
    b.fromArray(end)
    const delta = b.clone().sub(a)
    const g = new T.CylinderGeometry(
      r1,
      r0,
      delta.length(),
      5,
      1,
      true,
    ).toNonIndexed()
    g.applyQuaternion(
      new T.Quaternion().setFromUnitVectors(axis, delta.normalize()),
    )
    g.translate(...a.add(b).multiplyScalar(0.5).toArray())
    const c = new T.Color(tone),
      colors = []
    for (let k = 0; k < g.attributes.position.count; k++)
      colors.push(c.r, c.g, c.b)
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    bits.push(g)
  }
  function branch(p, length, angle, depth, dz) {
    const tangent = angle + (rng() - 0.5) * 0.8
    const q = [
      p[0] + Math.sin(tangent) * length,
      p[1] + Math.cos(tangent) * length,
      p[2] + dz * length,
    ]
    const bend = (rng() - 0.5) * length * 0.45
    const elbow = [
      (p[0] + q[0]) * 0.5 + bend,
      (p[1] + q[1]) * 0.5,
      (p[2] + q[2]) * 0.5 - bend * 0.41,
    ]
    const tone = ['#a8b2a1', '#9a9f91', '#827c80', '#655762', '#514554'][depth]
    const thick = 0.018 + depth * depth * 0.018
    twig(p, elbow, thick, thick * 0.74, tone)
    twig(elbow, q, thick * 0.75, thick * 0.56, tone)
    if (depth === 0) return
    branch(
      q,
      length * (0.65 + rng() * 0.17),
      tangent + 0.39 + rng() * 0.7,
      depth - 1,
      dz * 0.6 + rng() * 0.13,
    )
    branch(
      q,
      length * (0.58 + rng() * 0.26),
      tangent - 0.34 - rng() * 0.7,
      depth - 1,
      dz * 0.7 - rng() * 0.13,
    )
    if (depth === 2 && rng() < 0.65) {
      for (let j = 0; j < 3; j++) {
        const h = 0.35 + rng() * 0.8,
          x = q[0] + (j - 1) * 0.065
        twig(
          [x, q[1], q[2]],
          [x + 0.09, q[1] - h, q[2] + 0.04],
          0.034,
          0.009,
          '#97a797',
        )
      }
    }
  }
  for (const [x, z, len, lean] of [
    [-7.5, -2.95, 1.36, -0.17],
    [-4.5, -4.05, 0.82, 0.1],
    [2.5, -4.15, 0.97, -0.22],
    [7.1, -3.65, 1.27, 0.23],
    [8.65, -2.45, 0.71, 0.42],
  ]) {
    const y = surface(x, z)
    branch([x, y - 0.08, z], len, lean, 4, 0.12)
    for (let k = 0; k < 5; k++) {
      const az = rng() * tau,
        dx = x + Math.sin(az) * 0.8,
        dz = z + Math.cos(az) * 0.8
      twig([x, y + 0.29, z], [dx, surface(dx, dz), dz], 0.13, 0.016, '#524956')
    }
  }
  for (let i = 0; i < 235; i++) {
    const z = -4.7 + rng() * 9.4,
      x = (rng() * 2 - 1) * (halfSpan(z) - 0.5)
    for (let j = 0; j < 4; j++) {
      const y = surface(x, z),
        angle = rng() * tau,
        s = 0.15 + rng() * 0.34
      twig(
        [x, y - 0.05, z],
        [x + Math.sin(angle) * s, y + s, z + Math.cos(angle) * s],
        s * 0.095,
        0.005,
        ['#6c967d', '#adc59e', '#9a9d77', '#547f75'][j],
      )
    }
  }
  // Pale shelf fungi cluster on hummocks. Their recurved, fluted caps pick
  // up the same ivory light as the large flowers.
  for (const [cx, cz] of [
    [-7.5, 1.8],
    [-3.4, -1.7],
    [1.8, 2.4],
    [7.5, -0.35],
    [-1.9, 3.8],
    [5.3, -2.5],
  ]) {
    for (let i = 0; i < 13; i++) {
      const x = cx + (rng() - 0.5) * 1.6,
        z = cz + (rng() - 0.5) * 0.95,
        y = surface(x, z)
      const size = 0.32 + rng() * 0.65,
        h = size * 0.58,
        rad = size * 0.28
      twig(
        [x, y - 0.03, z],
        [x + 0.07, y + h, z],
        size * 0.047,
        size * 0.038,
        '#c7b9a2',
      )
      const cap = grid(13, 5, (u, v) => {
        const az = u * tau,
          r = (0.015 + v * 0.985) * rad * (1 + 0.09 * Math.sin(az * 5))
        return [
          x + 0.07 + Math.sin(az) * r,
          y +
            h +
            rad * (0.45 * Math.cos(v * Math.PI) + 0.14 * Math.sin(az * 5) * v),
          z + Math.cos(az) * r,
        ]
      }).toNonIndexed()
      const color = new T.Color(i % 3 ? '#d3b39f' : '#a98491'),
        colors = []
      for (let k = 0; k < cap.attributes.position.count; k++)
        colors.push(color.r, color.g, color.b)
      cap.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
      bits.push(cap)
    }
  }
  const merged = mergeGeometries(bits)
  bits.forEach((g) => g.dispose())
  return new T.Mesh(
    merged,
    new T.MeshLambertMaterial({
      vertexColors: true,
      clippingPlanes: [clip],
      side: T.DoubleSide,
    }),
  )
}

function bladeTexture(outside) {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 256
  const c = canvas.getContext('2d')
  const wash = c.createLinearGradient(0, 256, 96, 0)
  const colors = outside
    ? ['#5b364f', '#ac667f', '#dab1af']
    : ['#769b99', '#cadfcb', '#fff2d6']
  colors.forEach((color, i) => wash.addColorStop(i / 2, color))
  c.fillStyle = wash
  c.fillRect(0, 0, 128, 256)
  c.strokeStyle = outside ? '#dda9a3' : '#81a9a0'
  for (let i = 0; i < 13; i++) {
    for (const sign of [-1, 1]) {
      const y = 42 + i * 16
      c.beginPath()
      c.moveTo(64, y + 26)
      c.bezierCurveTo(
        64 + sign * 21,
        y + 12,
        64 + sign * 39,
        y + 6,
        64 + sign * 68,
        y - 27,
      )
      c.lineWidth = i % 3 ? 1 : 2
      c.stroke()
    }
  }
  c.fillStyle = outside ? '#683e58' : '#99b9a2'
  c.beginPath()
  c.ellipse(64, 85, 19, 30, 0, 0, tau)
  c.fill()
  c.fillStyle = outside ? '#c29b91' : '#675569'
  c.beginPath()
  c.ellipse(64, 85, 10, 19, 0, 0, tau)
  c.fill()
  c.fillStyle = '#e9d8ae'
  c.beginPath()
  c.ellipse(63, 80, 2.4, 6, 0, 0, tau)
  c.fill()
  c.fillRect(63, 113, 2, 143)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  return map
}

function bladeGeometry() {
  return grid(8, 16, (u, v) => {
    const width =
      0.025 + 0.61 * Math.sin(v * Math.PI) ** 0.79 * (0.67 + 0.38 * v)
    const across = u * 2 - 1
    return [
      width * across,
      0.33 * Math.sin(v * Math.PI) +
        0.27 * v * v -
        0.17 * across * across * Math.sin(v * Math.PI),
      v * 1.76 + 0.035 * across * Math.sin(v * tau),
    ]
  })
}

function groveFlowers(parent) {
  const blade = bladeGeometry()
  // The parametric grid runs from the hinge toward +z and has upward normals.
  const inner = new T.MeshLambertMaterial({
    map: bladeTexture(false),
    emissive: '#303530',
    side: T.FrontSide,
  })
  const outer = new T.MeshLambertMaterial({
    map: bladeTexture(true),
    emissive: '#311c28',
    side: T.BackSide,
  })
  const stalk = new T.MeshLambertMaterial({ color: '#96aa8e' })
  const coreMat = new T.MeshLambertMaterial({
    color: '#89546b',
    emissive: '#351728',
  })
  const pearl = new T.MeshBasicMaterial({ color: '#efd7a7' })
  const sphere = new T.SphereGeometry(1, 12, 8)
  return flowers.map((f, i) => {
    const top = surface(f.x, f.z),
      tip = floor(f.x) + 1.67
    const group = new T.Group(),
      blades = []
    group.position.set(f.x, top, f.z)
    group.scale.setScalar(f.size)
    group.userData.flower = i
    const stem = new T.Mesh(new T.CylinderGeometry(0.13, 0.22, 0.79, 9), stalk)
    stem.position.y = 0.35
    group.add(stem)
    const head = new T.Group()
    head.position.y = 0.72
    group.add(head)
    for (let j = 0; j < 9; j++) {
      const spoke = new T.Group(),
        hinge = new T.Group()
      spoke.rotation.y = (j * tau) / 9 + i * 0.52
      spoke.add(hinge)
      head.add(spoke)
      hinge.add(new T.Mesh(blade, inner), new T.Mesh(blade, outer))
      hinge.scale.setScalar(0.92 + 0.08 * Math.sin(j * 2.1))
      blades.push(hinge)
    }
    const heart = new T.Mesh(sphere, coreMat)
    heart.scale.set(0.39, 0.26, 0.39)
    heart.position.y = 0.12
    head.add(heart)
    for (let j = 0; j < 11; j++) {
      const bead = new T.Mesh(sphere, pearl),
        a = j * 2.399
      bead.position.set(
        Math.sin(a) * 0.28,
        0.34 - 0.008 * j,
        Math.cos(a) * 0.28,
      )
      bead.scale.set(0.041, 0.112, 0.041)
      head.add(bead)
    }
    parent.add(group)
    return { ...f, top, tip, group, head, blades }
  })
}

// A rectangular box puts the tallest tree at the near rim as well as the
// far rim. Retain the actual distribution of heights when fitting the view.
function framingEnvelope(solid, wood, sites) {
  const cells = new Map(),
    p = new T.Vector3()
  function include(x, y, z) {
    const key = Math.floor(x / 2) + '/' + Math.floor(z / 2)
    if (!cells.has(key)) cells.set(key, new T.Box3())
    cells.get(key).expandByPoint(p.set(x, y, z))
  }
  for (const mesh of [...solid.children, wood]) {
    const position = mesh.geometry.attributes.position
    for (let i = 0; i < position.count; i++)
      include(position.getX(i), position.getY(i), position.getZ(i))
  }
  for (const f of sites)
    for (const dx of [-2, 2])
      for (const dz of [-2, 2])
        include(f.x + dx * f.size, f.top + 2.8 * f.size, f.z + dz * f.size)
  const points = []
  for (const { min, max } of cells.values())
    for (const x of [min.x, max.x])
      for (const z of [min.z, max.z])
        for (const y of [min.y, max.y + 0.53])
          points.push(new T.Vector3(x, y, z))
  return points
}

export function makeGrove(parent, clip) {
  const earth = earthMaterial(),
    solids = [terrain(front, false, earth), terrain(section, true, earth)]
  const wood = woodland(clip)
  parent.add(...solids, wood)
  const sites = groveFlowers(parent)
  const interior = new T.Group()
  parent.add(interior)
  const canvas = document.createElement('canvas')
  canvas.width = 448
  canvas.height = 256
  const ink = canvas.getContext('2d'),
    map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.generateMipmaps = false
  map.minFilter = T.LinearFilter
  const walker = new T.Mesh(
    new T.PlaneGeometry(3.55, 2.02),
    new T.MeshBasicMaterial({
      map,
      transparent: true,
      side: T.DoubleSide,
      depthWrite: false,
    }),
  )
  interior.add(walker)
  const roots = sites.map(() => {
    const mesh = new T.Mesh(
      grid(6, 24, () => [0, 0, 0]),
      new T.MeshBasicMaterial({ color: '#e4a397', side: T.DoubleSide }),
    )
    mesh.frustumCulled = false
    interior.add(mesh)
    return mesh
  })
  const spores = new T.InstancedMesh(
    new T.IcosahedronGeometry(0.052, 0),
    new T.MeshBasicMaterial({ color: '#efdfb9' }),
    24,
  )
  spores.frustumCulled = false
  spores.count = 0
  parent.add(spores)
  const pose = new T.Object3D()
  let pass,
    event,
    cut,
    lastInk,
    lastRoots = []
  function drawInterior() {
    const { x, direction } = pass
    const stride = x * direction * 3
    const tuck = event?.target === 'walker' ? event.kick : 0
    const frame = [
      Math.round(stride * 12),
      direction,
      Math.round(tuck * 24),
    ].join('/')
    if (frame !== lastInk) {
      lastInk = frame
      ink.setTransform(1, 0, 0, 1, 0, 0)
      ink.clearRect(0, 0, 448, 256)
      ink.setTransform(
        448 / 3.55,
        0,
        0,
        -256 / 2.02,
        (448 * 3.13) / 3.55,
        (256 * 1.92) / 2.02,
      )
      ink.save()
      const ends = [-9.7, 9.7].map((end) => (end - x) * direction)
      ink.beginPath()
      ink.rect(Math.min(...ends), 0, 19.4, 2.1)
      ink.clip()
      paintWalker(ink, stride, tuck)
      ink.restore()
      map.needsUpdate = true
    }
    walker.position.set(x - direction * 1.355, floor(x) + 0.91, section - 0.065)
    walker.scale.x = direction
    sites.forEach((f, i) => {
      const pull = pass.crowns[i].pull
      roots[i].material.color.setRGB(
        0.77 + 0.23 * pull,
        0.37 + 0.42 * pull,
        0.33 + 0.18 * pull,
      )
      const offset = (pass.x - f.x) * pull
      if (lastRoots[i] === offset) return
      lastRoots[i] = offset
      const points = loopPoints(i, f, pass).map(
        ([rx, y]) =>
          new T.Vector3(
            rx,
            y,
            y > roof(f.x) ? section + 0.018 : section - 0.018,
          ),
      )
      const curve = new T.CatmullRomCurve3(points)
      const pos = roots[i].geometry.attributes.position
      for (let j = 0; j <= 24; j++) {
        const u = j / 24,
          p = curve.getPoint(u),
          tangent = curve.getTangent(u)
        const r = 0.045 + 0.028 * Math.sin(Math.PI * u) ** 2
        for (let k = 0; k <= 6; k++) {
          const a = (k * tau) / 6,
            d = r * Math.cos(a)
          pos.setXYZ(
            j * 7 + k,
            p.x + tangent.y * d,
            p.y - tangent.x * d,
            p.z + Math.sin(a) * r,
          )
        }
      }
      pos.needsUpdate = true
      roots[i].geometry.computeBoundingSphere()
    })
  }
  return {
    envelope: framingEnvelope(solids[0], wood, sites),
    draw(state, t, dt, sectionOpen, still) {
      pass = state.passage
      cut = sectionOpen
      solids[0].visible = !cut
      solids[1].visible = interior.visible = cut
      if (event) {
        event.age += dt
        if (event.age >= 1.8) event = null
        else event.kick = still ? 0.9 : (1 - event.age / 1.8) ** 1.35
      }
      sites.forEach((f, i) => {
        const kick = event?.target === i ? event.kick : 0
        const fold = Math.max(pass.crowns[i].fold, kick * 0.91)
        f.head.rotation.z = kick * 0.34
        f.blades.forEach((hinge, j) => {
          hinge.rotation.x = -(0.13 + 0.11 * Math.sin(j * 2.1) + fold * 1.16)
        })
      })
      if (cut) drawInterior()
      spores.count = 0
      if (event?.target === 'soil') {
        const age = still ? 0.45 : event.age / 1.8
        for (let j = 0; j < 24; j++) {
          const a = j * 2.4,
            r = Math.sqrt(age) * (0.2 + (j % 7) * 0.11)
          const x = event.p.x + Math.cos(a) * r,
            z = event.p.z + Math.sin(a) * r
          if (
            Math.abs(x) > halfSpan(z) ||
            z < back ||
            z > (cut ? section : front) + 0.06
          )
            continue
          pose.position.set(
            x,
            event.p.y + 0.09 + Math.sin(age * Math.PI) * (0.19 + (j % 5) * 0.1),
            z,
          )
          pose.scale.setScalar(1 - age)
          pose.updateMatrix()
          spores.setMatrixAt(spores.count++, pose.matrix)
        }
        spores.instanceMatrix.needsUpdate = true
      }
      return [0, 0, 0, '']
    },
    disturb(ray) {
      if (!pass) return ''
      let target = visitFlower(pass),
        p
      if (ray) {
        const candidates = [
          solids[Number(cut)],
          wood,
          ...sites.map((f) => f.group),
        ]
        if (cut) candidates.push(walker, ...roots)
        const hits = ray.intersectObjects(candidates, true)
        const hit = hits.find((h) => {
          if (h.object === wood && h.point.z > (cut ? section : front))
            return false
          if (h.object !== walker) return true
          const px = Math.min(447, Math.max(0, Math.floor(h.uv.x * 448)))
          const py = Math.min(255, Math.max(0, Math.floor((1 - h.uv.y) * 256)))
          return ink.getImageData(px, py, 1, 1).data[3] > 45
        })
        if (!hit) return ''
        p = parent.worldToLocal(hit.point.clone())
        let part = hit.object
        while (part && part.userData.flower === undefined) part = part.parent
        const root = roots.indexOf(hit.object)
        target =
          part?.userData.flower ??
          (root >= 0 ? root : hit.object === walker ? 'walker' : 'soil')
      }
      event = { target, p, age: 0, kick: 1 }
      return respond(target, pass)
    },
    get settling() {
      return !!event
    },
  }
}
