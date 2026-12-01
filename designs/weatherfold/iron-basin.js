import * as T from 'three'
import { random } from './life.js'
import {
  seams,
  siftcups,
  feedingCup,
  surface,
  halfSpan,
  seamHeight,
  passLandmark,
  disturbanceMessage,
} from './needlewake.js'

const section = 0.2
const front = 5.3
const tau = 2 * Math.PI

// Sample both the lid and its perimeter from the same wind-cut terrace.
function terrace(edge, material) {
  const positions = [],
    indices = []
  function vertex(x, y, z) {
    positions.push(x, y, z)
    return positions.length / 3 - 1
  }
  const nx = 116,
    nz = 48
  const rim = []
  for (let j = 0; j <= nz; j++) {
    const z = -front + ((edge + front) * j) / nz
    for (let i = 0; i <= nx; i++) {
      const x = ((2 * i) / nx - 1) * halfSpan(z)
      const k = vertex(x, surface(x, z), z)
      if (i && j) indices.push(k - nx - 2, k - 1, k, k - nx - 2, k, k - nx - 1)
    }
  }
  for (let i = 0; i <= nx; i++) rim.push(i)
  for (let j = 1; j <= nz; j++) rim.push(j * (nx + 1) + nx)
  for (let i = nx - 1; i >= 0; i--) rim.push(nz * (nx + 1) + i)
  for (let j = nz - 1; j > 0; j--) rim.push(j * (nx + 1))
  const wall = rim.map((k) => {
    const [x, y, z] = positions.slice(k * 3, k * 3 + 3)
    return [vertex(x, y, z), vertex(x, -2.55, z)]
  })
  const base = vertex(0, -2.55, 0)
  wall.forEach(([a, b], i) => {
    const [c, d] = wall[(i + 1) % wall.length]
    indices.push(a, c, b, c, d, b, base, b, d)
  })
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return new T.Mesh(g, material)
}

function regolith() {
  const mat = new T.MeshLambertMaterial({
    side: T.DoubleSide,
    emissive: 0x160c17,
  })
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 site; varying float lid;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n site=position; lid=abs(normal.y);',
      )
    shader.fragmentShader =
      'varying vec3 site; varying float lid;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 p=site;
        float ripple=p.z*12.+p.x*2.7+1.6*sin(p.x*1.35+.7*p.z)+1.4*cos(p.z*.93-p.x*.47);
        float fault=smoothstep(-.05,.05,p.x-3.1+.54*p.y+.23*p.z);
        float strata=p.y*3.1+.36*sin(p.x*.62+p.z*.47)+.4*sin(p.x*.25-p.z*.7)+.82*fault;
        float layer=fract(strata+.06*sin(p.x*2.2));
        vec3 rock=mix(vec3(.104,.052,.082),vec3(.39,.17,.14),.5+.5*sin(strata*2.8));
        rock=mix(rock,vec3(.68,.42,.29),smoothstep(.77,.85,layer)*(1.-smoothstep(.90,.99,layer))*.8);
        rock*=.74+.26*smoothstep(-2.1,-.4,p.y);
        float drift=.5+.5*sin(p.z*.91+p.x*.39+cos(p.x*.65));
        vec3 sand=mix(vec3(.32,.106,.102),vec3(.74,.39,.255),drift);
        sand+=vec3(.15,.095,.075)*smoothstep(.52,.98,cos(ripple));
        float fleck=fract(sin(dot(floor(p.xz*32.),vec2(12.9898,78.233)))*43758.5453);
        sand+=vec3(.115,.078,.057)*smoothstep(.88,.97,fleck);
        float bowl=length(vec2((p.x-.4)/2.05,(p.z-2.75)/1.42));
        sand=mix(sand,vec3(.235,.13,.19), .55*(1.-smoothstep(.2,1.,bowl)));
        float banks=min(abs(abs(p.x+4.7)-2.65),abs(abs(p.x-4.65)-2.15));
        sand=mix(sand,vec3(.16,.18,.23),.74*exp(-banks*banks*1.4-p.z*p.z*.48));
        float scree=smoothstep(.68,1.25,p.y)*(.5+.5*sin(p.z*4.5+p.x*2.+cos(p.x*4.)));
        sand=mix(sand,vec3(.31,.17,.19),scree*.47);
        diffuseColor.rgb=mix(rock,sand,smoothstep(.35,.76,lid));
        diffuseColor.rgb*=.95+.05*sin(p.x*58.+sin(p.z*63.)*3.+p.y*48.);`,
      )
  }
  return mat
}

// Each band is a continuous piece of ore on the newly exposed face.
function makeVein(index) {
  const geom = new T.PlaneGeometry(1, 1, 72, 5)
  const pos = geom.attributes.position
  const colors = new T.Float32BufferAttribute(
    new Float32Array(pos.count * 3),
    3,
  )
  const palette = [
    '#553839',
    '#dd9b71',
    '#24535a',
    '#86bdb0',
    '#446b6a',
    '#382a39',
  ].map((c) => new T.Color(c))
  for (let k = 0; k < pos.count; k++) {
    const row = Math.floor(k / 73),
      c = palette[row]
    const grain = 0.87 + 0.13 * Math.cos(k * 1.78)
    colors.setXYZ(k, c.r * grain, c.g * grain, c.b * grain)
  }
  geom.setAttribute('color', colors)
  const mat = new T.MeshBasicMaterial({
    side: T.DoubleSide,
    vertexColors: true,
  })
  const mesh = new T.Mesh(geom, mat)
  mesh.frustumCulled = false
  let previous
  return {
    mesh,
    update(setting, pull) {
      mat.color.setScalar(0.78 + 0.46 * pull)
      if (previous === setting) return
      previous = setting
      for (let k = 0; k < pos.count; k++) {
        const u = (k % 73) / 36 - 1,
          row = Math.floor(k / 73)
        const thickness =
          (0.04 + 0.41 * (1 - u * u) ** 0.43) *
          (0.87 + 0.13 * Math.sin(u * 19 + index))
        const x = seams[index].x + seams[index].span * u
        pos.setXYZ(
          k,
          x,
          seamHeight(index, u, setting) +
            ((2.4 - row) * thickness) / 5 +
            0.035 * Math.sin(u * 41),
          section + 0.014,
        )
      }
      pos.needsUpdate = true
    },
  }
}

function makeDust(i, clip, rng) {
  const seam = seams[i]
  const colors = ['#ffe7ac', '#d0f9e7', '#f2bf75', '#8bb7b6', '#f3d9bd'].map(
    (c) => new T.Color(c),
  )
  const grains = []
  // Nested chains fan out in three dimensions. At rest the same grains
  // lie along the bed, so their mass survives both ends of a passage.
  for (let strand = 0; strand < 87; strand++) {
    const across = rng() * 2 - 1,
      family = rng(),
      count = 22 + Math.floor(rng() * 12)
    const span = seam.span * (0.65 + 0.37 * family)
    const height =
      seam.height * (0.45 + 0.56 * family) * (1 - 0.24 * across ** 2)
    for (let j = 0; j < count; j++) {
      const a = (Math.PI * (j + 0.45 + rng() * 0.16)) / count
      const x = seam.x + span * Math.cos(a) + 0.11 * across
      const z =
        across * (0.8 + 0.77 * Math.sin(a)) + 0.07 * Math.sin(a * 7 + across)
      const size = 0.034 + rng() * 0.041
      grains.push({
        x,
        z,
        base: surface(x, z) + size * 0.76 + rng() * 0.046,
        rise: height * Math.sin(a),
        slope: -height * Math.cos(a),
        run: span * Math.sin(a),
        size,
        color: colors[(strand + Math.floor(rng() * 2)) % colors.length],
      })
    }
  }
  const geo = new T.OctahedronGeometry(1, 0)
  const mat = new T.MeshBasicMaterial({ clippingPlanes: [clip] })
  const mesh = new T.InstancedMesh(geo, mat, grains.length)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.boundingSphere = new T.Sphere(new T.Vector3(seam.x, 2, 0), 5.6)
  grains.forEach((g, k) => mesh.setColorAt(k, g.color))
  const pose = new T.Object3D()
  let previousLift
  function update(lift, disturbance) {
    mat.color.setRGB(0.24 + 0.76 * lift, 0.24 + 0.76 * lift, 0.29 + 0.71 * lift)
    if (!disturbance && previousLift === lift) return
    previousLift = disturbance ? null : lift
    for (let k = 0; k < grains.length; k++) {
      const g = grains[k]
      const y = g.base + g.rise * lift
      let dx = 0,
        dz = 0,
        dy = 0
      if (disturbance) {
        const d = Math.hypot(
          g.x - disturbance.x,
          g.z - disturbance.z,
          y - disturbance.y,
        )
        const kick = disturbance.strength * Math.max(0, 1 - d / 1.65) ** 2
        dx = Math.sign(g.x - disturbance.x) * kick * 0.73
        dz = Math.sign(g.z - disturbance.z) * kick * 0.48
        dy = kick * (disturbance.loft ? -0.62 : 0.52)
      }
      pose.position.set(g.x + dx, Math.max(g.base, y + dy), g.z + dz)
      pose.rotation.z = Math.atan2(g.slope * lift, g.run)
      pose.scale.set(
        g.size * (1.24 + lift * 0.92),
        g.size * (0.8 - 0.3 * lift),
        g.size * 0.72,
      )
      pose.updateMatrix()
      mesh.setMatrixAt(k, pose.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  }
  const grainPosition = new T.Vector3()
  function pick(ray, edge, nearest) {
    // The small spaces between neighbouring grains are part of the same
    // touch target. Only accept visible grains in front of the solid terrain.
    const instances = mesh.instanceMatrix.array
    for (let k = 0; k < mesh.count; k++) {
      grainPosition.fromArray(instances, k * 16 + 12)
      if (grainPosition.z > edge) continue
      grainPosition.applyMatrix4(mesh.matrixWorld)
      const depth = ray.origin.distanceTo(grainPosition)
      if (
        depth >= nearest.distance ||
        ray.distanceSqToPoint(grainPosition) > 0.18 ** 2
      )
        continue
      nearest.distance = depth
      nearest.point = grainPosition.clone()
      nearest.grain = true
    }
  }
  return { mesh, update, pick }
}

function moonlet() {
  const group = new T.Group()
  const g = new T.IcosahedronGeometry(0.83, 4)
  const p = g.attributes.position,
    colors = []
  const ochre = new T.Color('#e3bba0'),
    iron = new T.Color('#524754')
  const c = new T.Color()
  for (let k = 0; k < p.count; k++) {
    const x = p.getX(k),
      y = p.getY(k),
      z = p.getZ(k)
    const band =
      Math.sin(y * 17 + x * 3 + 2 * Math.cos(z * 5)) +
      Math.cos(z * 9 + y * 5) * 0.51
    const scale =
      1 + 0.025 * Math.sin(x * 11 + y * 7) * Math.sin(z * 12 - y * 3)
    p.setXYZ(k, x * scale * 1.21, y * scale, z * scale * 0.9)
    c.copy(iron).lerp(ochre, 0.26 + 0.6 * (0.5 + 0.5 * Math.tanh(band * 1.7)))
    colors.push(c.r, c.g, c.b)
  }
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.computeVertexNormals()
  const material = new T.MeshLambertMaterial({ vertexColors: true })
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 lunarNormal;\n' +
      shader.vertexShader.replace(
        '#include <beginnormal_vertex>',
        '#include <beginnormal_vertex>\n lunarNormal=normalize(mat3(modelMatrix)*normal);',
      )
    shader.fragmentShader =
      'varying vec3 lunarNormal;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        '#include <color_fragment>\n float sunward=dot(normalize(lunarNormal),normalize(vec3(-.84,.5,-.15))); diffuseColor.rgb*=mix(vec3(.29,.30,.42),vec3(1.48,1.25,1.04),smoothstep(-.09,.21,sunward));',
      )
  }
  group.add(new T.Mesh(g, material))
  const chip = new T.IcosahedronGeometry(1, 0),
    chipMat = new T.MeshLambertMaterial({ color: '#d9af95' })
  for (const [x, y, z, s] of [
    [-1.25, 0.25, 0, 0.13],
    [-1.59, 0.34, -0.1, 0.07],
    [1.22, -0.32, 0.08, 0.105],
  ]) {
    const m = new T.Mesh(chip, chipMat)
    m.position.set(x, y, z)
    m.scale.set(s * 1.48, s, s * 0.8)
    group.add(m)
  }
  return group
}

// Fractured ejecta plates and their chips collect along the back scarp.
function ejecta(clip, rng) {
  const geo = new T.IcosahedronGeometry(1, 0)
  const mat = new T.MeshLambertMaterial({
    flatShading: true,
    clippingPlanes: [clip],
  })
  const mesh = new T.InstancedMesh(geo, mat, 430)
  const pose = new T.Object3D(),
    color = new T.Color()
  const sites = [
    [-8.75, -3.44, 1.4],
    [-6.94, -3.72, 0.66],
    [-2.63, -3.5, 0.75],
    [2.37, -3.2, 1.68],
    [6.79, -3.74, 1.04],
    [8.49, -3.53, 0.61],
  ]
  for (let i = 0; i < mesh.count; i++) {
    const site = sites[i % sites.length],
      plate = i < 72
    const x = plate ? site[0] + (rng() - 0.5) * 1.57 : (rng() - 0.5) * 19.4
    const z = plate ? site[1] + (rng() - 0.5) * 1.08 : (rng() - 0.5) * 9.4
    const size = plate
      ? (0.19 + 0.68 * rng() ** 2) * site[2]
      : 0.046 + 0.16 * rng() ** 3
    pose.position.set(x, surface(x, z) + size * (plate ? 0.37 : 0.13), z)
    pose.scale.set(
      size * (0.6 + rng() * 0.52),
      size * (plate ? 1.62 : 0.71),
      size * (0.31 + rng() * 0.45),
    )
    pose.rotation.set(0.15 + rng() * 0.4, rng() + 0.29, -0.44 - rng() * 0.48)
    pose.updateMatrix()
    mesh.setMatrixAt(i, pose.matrix)
    color
      .set(plate ? '#966e69' : '#9d796e')
      .offsetHSL(rng() * 0.018, 0, (rng() - 0.5) * 0.24)
    mesh.setColorAt(i, color)
  }
  return mesh
}

function makeSiftcups(clip) {
  // Creased blades share a basal hinge. Their pale midribs become visible
  // as the cup spreads to intercept the descending filings.
  const blade = new T.BufferGeometry()
  blade.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [
        0, 0, 0, -0.16, 0.42, 0.04, 0, 0.39, 0.13, 0.16, 0.42, 0.04, 0, 0.89,
        0.24,
      ],
      3,
    ),
  )
  const colors = ['#335853', '#77b4a0', '#ecce95', '#539f8c', '#acdcca'].map(
    (c) => new T.Color(c),
  )
  blade.setAttribute(
    'color',
    new T.Float32BufferAttribute(
      colors.flatMap((c) => c.toArray()),
      3,
    ),
  )
  blade.setIndex([0, 2, 1, 0, 3, 2, 1, 2, 4, 2, 3, 4])
  blade.computeVertexNormals()
  const mesh = new T.InstancedMesh(
    blade,
    new T.MeshLambertMaterial({
      side: T.DoubleSide,
      vertexColors: true,
      clippingPlanes: [clip],
    }),
    siftcups.length * 7,
  )
  mesh.frustumCulled = false
  const pose = new T.Object3D()
  pose.rotation.order = 'YXZ'
  const roots = siftcups.map((c) => surface(c.x, c.z))
  function update(pass, event) {
    siftcups.forEach((cup, i) => {
      const fold = event?.cup === i ? event.strength : 0
      const spread =
        (0.33 + pass.beds[cup.bed].opening * 0.94) * (1 - fold * 0.96)
      for (let j = 0; j < 7; j++) {
        const a = (tau * j) / 7 + i * 1.14
        pose.position.set(
          cup.x + 0.04 * Math.sin(a),
          roots[i] - 0.025,
          cup.z + 0.04 * Math.cos(a),
        )
        pose.rotation.set(spread + (j % 3) * 0.07, a, 0)
        pose.scale.setScalar(cup.size * (1 + 0.12 * Math.sin(a * 2.7)))
        pose.updateMatrix()
        mesh.setMatrixAt(i * 7 + j, pose.matrix)
      }
    })
    mesh.instanceMatrix.needsUpdate = true
    // Raycasting needs the envelope of both folded and open leaves.
    mesh.boundingSphere ??= new T.Sphere(new T.Vector3(0, 1, 0), 10)
  }
  const bowl = new T.Sphere(),
    intersection = new T.Vector3()
  function pick(ray, edge, pass, nearest) {
    // The hollow between the seven leaves belongs to the same cup.
    siftcups.forEach((cup, i) => {
      if (cup.z > edge) return
      bowl.center
        .set(cup.x, roots[i] + 0.41 * cup.size, cup.z)
        .applyMatrix4(mesh.matrixWorld)
      bowl.radius = cup.size * (0.26 + 0.26 * pass.beds[cup.bed].opening)
      if (!ray.intersectSphere(bowl, intersection)) return
      const depth = ray.origin.distanceTo(intersection)
      if (depth >= nearest.distance) return
      nearest.distance = depth
      nearest.point = intersection.clone()
      nearest.cup = i
    })
  }
  return { mesh, update, pick }
}

export function makeBasin(parent, clip) {
  const groundMaterial = regolith(),
    rocks = [front, section].map((edge) => terrace(edge, groundMaterial))
  const veins = seams.map((_, i) => makeVein(i))
  const rng = random(847),
    beds = seams.map((_, i) => makeDust(i, clip, rng))
  const debris = ejecta(clip, rng)
  const cups = makeSiftcups(clip)
  const moon = moonlet()
  const grit = new T.InstancedMesh(
    new T.OctahedronGeometry(1),
    new T.MeshBasicMaterial({ color: '#e4c59f' }),
    30,
  )
  grit.frustumCulled = false
  grit.count = 0
  const pose = new T.Object3D()
  parent.add(
    ...rocks,
    ...veins.map((v) => v.mesh),
    ...beds.map((b) => b.mesh),
    debris,
    cups.mesh,
    moon,
    grit,
  )
  let pass, edge, rock, event
  return {
    draw(state, t, dt, cut, still) {
      pass = state.pass
      edge = cut ? section : front
      rock = rocks[Number(cut)]
      rocks.forEach((m) => {
        m.visible = m === rock
      })
      moon.position.fromArray(pass.moon)
      moon.rotation.set(0.14, pass.phase * tau, -0.28)
      if (event) {
        event.age += dt
        if (event.age >= 2.4) event = null
        else
          event.strength = still
            ? 0.91
            : Math.cos(((event.age / 2.4) * Math.PI) / 2) ** 2
      }
      beds.forEach((b, i) => {
        b.update(pass.beds[i].lift, event?.cup === undefined ? event : null)
        veins[i].mesh.visible = cut
        if (cut) veins[i].update(pass.setting, pass.beds[i].pull)
      })
      cups.update(pass, event)
      grit.count = 0
      if (event && !event.loft && event.cup === undefined) {
        const age = still ? 0.32 : event.age / 2.4
        for (let i = 0; i < 30; i++) {
          const a = i * 2.39996,
            r = (0.22 + (0.77 * (i % 9)) / 8) * Math.sqrt(age)
          const x = event.x + Math.cos(a) * r,
            z = event.z + Math.sin(a) * r
          if (z > edge + 0.035 || z < -front || Math.abs(x) > halfSpan(z))
            continue
          const y = event.face
            ? event.y + 0.23 * Math.sin(a) * r
            : Math.max(surface(x, z), event.y)
          pose.position.set(
            x,
            y + 0.06 + (event.face ? 0 : 0.38) * Math.sin(Math.PI * age),
            event.face ? edge + 0.038 : z,
          )
          pose.scale.setScalar(0.061 * (1 - age))
          pose.updateMatrix()
          grit.setMatrixAt(grit.count++, pose.matrix)
        }
        grit.instanceMatrix.needsUpdate = true
      }
      return passLandmark(pass, cut)
    },
    disturb(ray) {
      if (!pass) return ''
      const i = pass.phase < 0.41 ? 0 : 1
      let x = seams[i].x,
        z = -0.06,
        y = surface(x, z) + seams[i].height * pass.beds[i].lift
      let loft = pass.beds[i].lift > 0.23,
        face = false
      let cup
      if (ray) {
        const hits = ray.intersectObjects(
          [
            rock,
            debris,
            cups.mesh,
            ...veins.filter((v) => v.mesh.visible).map((v) => v.mesh),
          ],
          false,
        )
        const hit = hits.find((h) => h.point.z <= edge + 0.04)
        const nearest = {
          distance: hit?.distance ?? Infinity,
          point: hit?.point.clone(),
          grain: false,
          cup:
            hit?.object === cups.mesh
              ? Math.floor(hit.instanceId / 7)
              : undefined,
        }
        cups.pick(ray.ray, edge, pass, nearest)
        for (const bed of beds) bed.pick(ray.ray, edge, nearest)
        if (!nearest.point) return ''
        const p = parent.worldToLocal(nearest.point)
        ;({ x, y, z } = p)
        loft = nearest.grain && y > surface(x, z) + 0.24
        face = y < surface(x, z) - 0.15
        if (!nearest.grain) cup = nearest.cup
      } else {
        const feeding = feedingCup(pass)
        if (feeding >= 0) cup = feeding
      }
      event = { x, y, z, age: 0, strength: 1, loft, face, cup }
      if (cup !== undefined)
        return 'The siftcup folds its leaves, then opens again.'
      return disturbanceMessage(loft, face)
    },
    get settling() {
      return !!event
    },
  }
}
